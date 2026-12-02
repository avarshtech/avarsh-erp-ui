/**
 * The Export Documentation document store: the export masters (HS codes, buyer commercial profiles,
 * the exporter's extras, tenant config), kept by the API (/export-docs/documents, expDocDocumentApi)
 * as one SETTINGS document and held here in memory for the modules that still run in the browser
 * (expDocMock*.js: the reports, the dashboard, the document set, the notifications).
 *
 * Those modules read one `db` object synchronously — `loadDb()` — and stay as they were. Everything
 * else in it is the API's own records, held in in-memory mirrors laid over every load and never
 * saved: shipments, packing lists (since Export Docs Phase 1), invoices (Phase 2), carton sticker runs
 * (Phase 3) and Carton Packing entries (expDocShipmentMirror, expDocPlMirror, expDocInvoiceMirror,
 * expDocStickerRunMirror, expDocPackingMirror). The copies the web app once saved as documents —
 * packing lists, invoices, sticker runs and its audit lines — are archived on the server, and are
 * neither read nor written here.
 *
 * - `syncDocuments()` loads the masters, fresh within 30 s; a forced sync always reloads. Never
 *   throws: the modules read the last good copy.
 * - No masters on the API yet: the first user who may write them saves the seed (seedSettings).
 * - `saveDb(db)` keeps only what is this browser's: the notifications, which carry a reader's
 *   read/dismissed state (localStorage). The masters and the mirrors are never written here.
 */
import { buildSampleEntries, buildSeedMasters } from './expDocMockData';
import { mirroredShipments } from './expDocShipmentMirror';
import { mirroredPackingEntries } from './expDocPackingMirror';
import { mirroredPackingLists } from './expDocPlMirror';
import { mirroredInvoices } from './expDocInvoiceMirror';
import { mirroredStickerRuns } from './expDocStickerRunMirror';
import { listDocuments, saveDocuments, DOCUMENT_KIND } from './expDocDocumentApi';
import { EXPDOC_MODULE } from '../../utils/expDocConstants';
import { hasPermission } from '../../utils/permissions';

const SETTINGS_KEY = 'settings';
const TTL_MS = 30 * 1000;
const RETRY_MS = 5 * 1000;
const NOTIFICATIONS_KEY = 'avarsh.expdoc.notifications.v1';
/** The screens whose users read documents; anyone else never asks. */
const READ_KEYS = [EXPDOC_MODULE.PACKING_LIST, EXPDOC_MODULE.INVOICE, EXPDOC_MODULE.STICKERS];

const clone = (v) => JSON.parse(JSON.stringify(v));

let masters = buildSeedMasters();
/** Whether the API holds the masters: they were loaded, or this user seeded them. */
let mastersSaved = false;
let syncedAt = 0;
let failedAt = 0;
// Bumped by every clear, so a load that started before a logout cannot put its masters back
let epoch = 0;
let queue = Promise.resolve();
let local = null;
let sampleEntries = null;

// ── Load ────────────────────────────────────────────────────────────────────

const canRead = () => READ_KEYS.some((key) => hasPermission(key, 'view'));

/** The masters the API returned, a key they lack (added since they were seeded) read from the seed. */
const adopt = (list) => {
  const saved = (list || []).find((doc) => doc.kind === DOCUMENT_KIND.SETTINGS);
  masters = saved ? { ...buildSeedMasters(), ...clone(saved.body) } : buildSeedMasters();
  mastersSaved = Boolean(saved);
};

/**
 * No masters on the API yet: the first user who may write them saves the seed, so every
 * user prints the same HS codes and buyer terms. Anyone else reads the seed from memory.
 */
const seedSettings = async () => {
  if (mastersSaved || !hasPermission(EXPDOC_MODULE.INVOICE, 'update')) return;
  try {
    const [saved] = await saveDocuments({
      upserts: [{ key: SETTINGS_KEY, kind: DOCUMENT_KIND.SETTINGS, version: null, body: masters }],
    }, { silent: true });
    if (saved) mastersSaved = true;
  } catch {
    // Someone else seeded them first, or the API refused: the next load reads theirs
  }
};

const load = async ({ silent }) => {
  const started = epoch;
  const list = await listDocuments([DOCUMENT_KIND.SETTINGS], { silent });
  if (started !== epoch) return;
  adopt(list || []);
  syncedAt = Date.now();
  await seedSettings();
};

/** One load at a time. */
const exclusive = (fn) => {
  const run = queue.then(fn, fn);
  queue = run.catch(() => {});
  return run;
};

/**
 * Makes the masters fresh (30 s) for a read, or reloads them now (`force`). Never throws: when the
 * API cannot be reached the modules read the last good copy.
 */
export const syncDocuments = ({ force = false } = {}) => exclusive(async () => {
  if (!canRead()) return;
  if (!force && (Date.now() - syncedAt < TTL_MS || Date.now() - failedAt < RETRY_MS)) return;
  try {
    await load({ silent: true });
    failedAt = 0;
  } catch (e) {
    failedAt = Date.now();
    throw e;
  }
}).catch(() => {});

// ── The db the modules read ─────────────────────────────────────────────────

const loadLocal = () => {
  if (local) return local;
  let stored = null;
  try {
    stored = JSON.parse(localStorage.getItem(NOTIFICATIONS_KEY) || 'null');
  } catch { /* none kept, or storage unavailable */ }
  local = { notifications: stored?.notifications || [], dismissedNotifications: stored?.dismissedNotifications || {} };
  return local;
};

const saveLocal = (db) => {
  local = {
    notifications: clone(db.notifications || []),
    dismissedNotifications: clone(db.dismissedNotifications || {}),
  };
  try {
    localStorage.setItem(NOTIFICATIONS_KEY, JSON.stringify(local));
  } catch { /* kept in memory for this session */ }
};

/** A fresh copy of everything, so a module can change it freely: only its notifications are kept (saveDb). */
export const loadDb = () => {
  const { notifications, dismissedNotifications } = loadLocal();
  if (!sampleEntries) sampleEntries = buildSampleEntries();
  return {
    masters: clone(masters),
    notifications: clone(notifications),
    dismissedNotifications: clone(dismissedNotifications),
    sampleEntries: clone(sampleEntries),
    shipments: mirroredShipments(),
    packingLists: mirroredPackingLists(),
    invoices: mirroredInvoices(),
    stickerRuns: mirroredStickerRuns(),
    packingEntries: mirroredPackingEntries(),
  };
};

/** Keeps the notifications `db` holds, in this browser; the masters and the mirrors are never written here. */
export const saveDb = (db) => {
  saveLocal(db);
};

/** Forgets the masters: a new session starts from the seed and loads its own. */
export const clearDocuments = () => {
  epoch += 1;
  masters = buildSeedMasters();
  mastersSaved = false;
  syncedAt = 0;
  failedAt = 0;
};

if (typeof window !== 'undefined') {
  window.addEventListener('authChange', clearDocuments);
}
