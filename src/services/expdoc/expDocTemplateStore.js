/**
 * Buyer document templates as the screens see them: the API's packing-list, invoice and
 * carton-sticker templates, plus the built-in standard layouts.
 *
 * Every write names the template it acts on (not just an id). Screens reach this
 * through expDocService.
 *
 * A template shows how many documents use it (`usage`): the server's count, across the
 * tenant and at every status (GET /export-docs/templates/usage, Export Docs Phase 6).
 */
import * as api from './exportTemplateApi';
import { uploadFile } from '../core/fileService';
import { TEMPLATE_STATUS } from '../../utils/expDocConstants';
import {
  SYSTEM_TEMPLATES, isSystemTemplateId, TEMPLATE_SOURCE, pickLayout,
} from '../../utils/expDocSystemTemplates';
import { diffTemplates } from '../../utils/expDocTemplateDiff';

export { getTemplateSample } from './expDocMockSamples';

const TTL_MS = 60 * 1000;
let cache = { at: 0, rows: null, pending: null };

export const invalidateTemplateCache = () => { cache = { at: 0, rows: null, pending: null }; };

/** API summaries, shared by the register and the document pickers for a minute. */
export const apiTemplateSummaries = ({ force } = {}) => {
  if (!force && cache.rows && Date.now() - cache.at < TTL_MS) return Promise.resolve(cache.rows);
  if (!force && cache.pending) return cache.pending;
  cache.pending = api.listApiTemplates()
    .then((rows) => { cache = { at: Date.now(), rows, pending: null }; return rows; })
    .catch((e) => { cache.pending = null; throw e; });
  return cache.pending;
};

/**
 * How many documents use each template revision, by template id: `{ 31: { packingLists,
 * invoices, stickerRuns, total } }`. Quiet, and none when it cannot be read: a count is not
 * worth a toast, and the template shows none.
 */
const templateUsage = () => api.getApiTemplateUsage({ silent: true })
  .then((usage) => usage || {})
  .catch(() => ({}));

/**
 * Documents keep a snapshot of their layout and a sticker run names a revision that
 * never changes, so an API template can always be retired. `usage` is the server's
 * map; a template it does not name is used by no document.
 */
const decorateApi = (t, usage = {}) => ({
  ...t,
  usage: usage[t.id] ?? {
    packingLists: 0, invoices: 0, stickerRuns: 0, total: 0,
  },
  editable: t.status === TEMPLATE_STATUS.DRAFT,
  canPublish: t.status === TEMPLATE_STATUS.DRAFT,
  canRetire: t.status === TEMPLATE_STATUS.ACTIVE,
  canDelete: t.status === TEMPLATE_STATUS.DRAFT,
});

/** A template the API answered with, and how many documents use it, read alongside. */
const withUsage = async (request) => {
  const [template, usage] = await Promise.all([request, templateUsage()]);
  return decorateApi(template, usage);
};

const write = async (fn) => {
  const out = await fn();
  invalidateTemplateCache();
  return out;
};

const clone = (v) => JSON.parse(JSON.stringify(v));

// ─── Reads ──────────────────────────────────────────────────────────────────────

export const listAllTemplates = async ({ force } = {}) => {
  const [rows, usage] = await Promise.all([apiTemplateSummaries({ force }), templateUsage()]);
  return rows.map((t) => decorateApi(t, usage));
};

/** A built-in standard layout, by its SYSTEM-* id: no document is counted against it. */
const systemTemplate = (id) => {
  const standard = Object.values(SYSTEM_TEMPLATES).find((t) => t.id === id);
  if (!standard) throw new Error(`Template ${id} not found`);
  return { ...clone(standard), versions: [], usage: { total: 0 }, editable: false };
};

/** One template, layout and all, as a document snapshots it or a comparison reads it: its use is not asked. */
export const readTemplate = async (id) => (isSystemTemplateId(id)
  ? systemTemplate(id)
  : decorateApi(await api.getApiTemplate(id)));

/** One template as its page shows it, with how many documents use it. */
export const getTemplate = async (id) => (isSystemTemplateId(id)
  ? systemTemplate(id)
  : withUsage(api.getApiTemplate(id)));

export const compareTemplates = async (idA, idB) =>
  diffTemplates(await readTemplate(idA), await readTemplate(idB));

// ─── Writes ─────────────────────────────────────────────────────────────────────
// A new template, revision or clone is used by no document yet. A write on a saved
// one reads its use again, as the screen that made it shows it.

export const createTemplate = (template) => write(async () => decorateApi(await api.createApiTemplate(template)));

/**
 * Save the reviewed templates read from one uploaded document. The file goes to
 * storage first so every template can name it as its source; if storage refuses it,
 * the templates are still saved — they are the work — and the caller says so.
 */
export const saveUploadedTemplates = (templates, file) => write(async () => {
  let stored = null;
  if (file) {
    try {
      stored = await uploadFile(file, {
        module: 'EXPORT_DOCS', entity: 'EXPORT_TEMPLATE', fileCategory: 'DOCUMENT',
        description: 'Buyer document the template was read from',
      });
    } catch (e) {
      // axiosInstance has already shown the storage error; the templates still save.
      stored = null;
      console.warn('Template source file was not stored', e?.message);
    }
  }
  const saved = await api.createApiTemplateBatch(templates, { fileId: stored?.fileId, fileName: file?.name });
  return { templates: saved.map((t) => decorateApi(t)), sourceStored: Boolean(stored) };
});

export const updateTemplate = (template) => write(() => withUsage(api.updateApiTemplate(template.id, template)));

/** A new template from any existing one, including a built-in standard layout. */
export const cloneTemplate = (source, target) => write(async () => {
  const identity = {
    templateCode: target.templateCode, name: target.name,
    buyerId: target.buyerId ?? null,
  };
  if (source.source === TEMPLATE_SOURCE.API) return decorateApi(await api.cloneApiTemplate(source.id, identity));
  // The standard layout has no API row to clone: its layout becomes a new template.
  return decorateApi(await api.createApiTemplate({ ...pickLayout(source), docType: source.docType, ...identity }));
});

export const newTemplateVersion = (template) => write(async () => decorateApi(await api.reviseApiTemplate(template.id)));

export const publishTemplate = (template, options = {}) => write(() => withUsage(api.publishApiTemplate(
  template.id, { version: template.lockVersion, effectiveFrom: options.effectiveFrom, reason: options.reason },
)));

export const retireTemplate = (template, reason) => write(() =>
  withUsage(api.retireApiTemplate(template.id, { version: template.lockVersion, reason })));

export const deleteTemplate = (template) => write(() => api.deleteApiTemplate(template.id));
