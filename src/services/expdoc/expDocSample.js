/**
 * The template preview's sample document (§10.3): any template — sticker, packing list or invoice, saved or still
 * under review — laid over the sample cartons (expDocSampleEntries), so what the admin sees is a real document in
 * their layout. An open shipment of the template's buyer, read from the API, fills the header; without one the
 * preview prints dashes.
 *
 * Export Docs Phase 8 builds it here, from the open shipments read directly, in place of the browser store and its
 * shipment mirror. Nothing is kept but the last read, and only for 30 s.
 */
import dayjs from 'dayjs';
import { buildSampleEntries } from './expDocSampleEntries';
import { decorateShipment } from './shipmentAdapter';
import { searchApiShipments } from './shipmentApi';
import { DOC_TYPE, EXPDOC_MODULE, SHIPMENT_STATUS } from '../../utils/expDocConstants';
import { hasPermission } from '../../utils/permissions';

/** A deep copy, so nothing done to a sample reaches the template it came from. */
const clone = (v) => JSON.parse(JSON.stringify(v));

/** The style a sticker prints for one packing entry (`style.*`), and its cartons' season. */
const entryStyle = (entry) => ({
  styleNo: entry?.styleNo ?? null,
  garmentName: entry?.garmentName ?? null,
  compositionText: entry?.compositionText ?? null,
  season: entry?.season ?? null,
});

/**
 * A sample document for previewing ANY template, built from the sample cartons rather than invented values. The
 * entry is the template's buyer's (by code, else by name), else the first; the shipment is the first of `shipments`
 * that belongs to the template's buyer or to the entry's.
 *
 * Returns the pieces; the caller renders them, because document HTML is built client-side by `expDocHtml` and this
 * service must not import it.
 */
export const buildTemplateSample = (template, shipments = []) => {
  const t = clone(template);
  // A copy: the entries share their size lists, and a caller may change what it is given
  const entries = clone(buildSampleEntries());
  const entry = entries.find((e) => e.buyerCode && e.buyerCode === t.buyerCode)
    || entries.find((e) => t.buyerName && e.buyerName === t.buyerName)
    || entries[0] || null;
  // A real shipment of the template's buyer, when one is open; the preview prints dashes without.
  const shipment = (shipments || []).find((s) => (t.buyerId != null && s.buyerId === t.buyerId)
    || (entry && s.buyerName === entry.buyerName)) || null;

  if (!entry) return { docType: t.docType, template: t, empty: true };

  const rows = (entry.groups || []).map((g) => ({
    ...clone(g), sourceEntryId: entry.id, sourceEntryNo: entry.packingNo,
  }));
  const main = rows.filter((r) => r.sectionKey !== 'EXTRA');
  const extra = rows.filter((r) => r.sectionKey === 'EXTRA');

  const samplePl = {
    id: 0,
    plNo: 'PKL/SAMPLE/0001',
    plDate: dayjs().format('YYYY-MM-DD'),
    status: 'DRAFT',
    buyerCode: entry.buyerCode,
    buyerName: entry.buyerName,
    shipmentNo: shipment?.shipmentNo || null,
    shipmentId: shipment?.id ?? null,
    sizes: entry.sizes || [],
    orderNos: [entry.orderNo].filter(Boolean),
    orderBreakdown: clone(entry.orderBreakdown || []),
    sections: [
      { key: 'MAIN', title: 'Main cartons', order: 0, rows: main },
      ...(extra.length ? [{ key: 'EXTRA', title: 'Extra cartons', order: 1, rows: extra }] : []),
    ],
    finalSnapshot: null,
    // The template under edit, not the one the document would use — that is what
    // makes this a preview of THIS draft.
    template: t,
    templateId: t.id,
    templateVersion: t.version,
  };

  return {
    docType: t.docType,
    template: t,
    pl: samplePl,
    // Decorated, so the preview prints the consignee, notify party and orders.
    shipment: shipment ? decorateShipment(shipment) : null,
    entry: { garmentName: entry.garmentName, compositionText: entry.compositionText, orderNo: entry.orderNo },
    // A sticker prints `style.*` and the season per carton, from the carton's own entry.
    ...(t.docType === DOC_TYPE.STICKER ? { styleByEntry: { [entry.id]: entryStyle(entry) } } : {}),
    empty: false,
  };
};

// ─── The open shipments ─────────────────────────────────────────────────────────

/** The keys the API lets read a shipment; someone holding none never asks. */
const READ_KEYS = [EXPDOC_MODULE.SHIPMENTS, EXPDOC_MODULE.PACKING_LIST, EXPDOC_MODULE.INVOICE, EXPDOC_MODULE.STICKERS];

const TTL_MS = 30 * 1000;
const RETRY_MS = 5 * 1000;
const PAGE_SIZE = 200;
// The preview waits on this read, so a hung API is given up on quickly, and quietly: it manages without a shipment
const QUIET = { silent: true, timeout: 10000 };

/** The working branch, as axiosInstance sends it: what is open differs per branch. */
const workingBranch = () => {
  try {
    return localStorage.getItem('activeBranchId') || 'all';
  } catch {
    return 'all';
  }
};

const empty = () => ({
  branch: null, at: 0, failedAt: 0, rows: [],
});
let last = empty();
let pending = null;
// Bumped by every clear, so a read that started before a sign-out cannot keep its rows
let epoch = 0;
// Bumped by every write that may change the open shipments: a read that started before one still answers its
// callers, but is not kept as fresh
let changes = 0;

const read = async () => {
  const started = epoch;
  const seen = changes;
  const branch = workingBranch();
  try {
    const page = await searchApiShipments({ status: SHIPMENT_STATUS.OPEN, size: PAGE_SIZE }, QUIET);
    if (started === epoch) {
      last = {
        branch, at: seen === changes ? Date.now() : 0, failedAt: 0, rows: page.content || [],
      };
    }
  } catch {
    // The last good rows stay for their own branch; another branch's are never answered
    if (started === epoch) {
      last = last.branch === branch ? { ...last, failedAt: Date.now() } : { ...empty(), branch, failedAt: Date.now() };
    }
  }
};

/**
 * The API's OPEN shipments at the working branch, in its order, for the preview's header. One read serves for 30 s,
 * and everyone asking while it runs shares it. Never throws: a failed read answers the last good rows of the branch,
 * else none, and is not tried again for 5 s. Someone with view on no export document asks nothing and gets none.
 */
export const openShipmentsForSample = async () => {
  if (!READ_KEYS.some((key) => hasPermission(key, 'view'))) return [];
  // One request at a time; whoever waited checks again once it lands
  while (pending) await pending;
  const branch = workingBranch();
  const now = Date.now();
  const settled = last.branch === branch && (now - last.at < TTL_MS || now - last.failedAt < RETRY_MS);
  if (!settled) {
    pending = read().finally(() => { pending = null; });
    await pending;
  }
  // Copies, so a caller's change never reaches the next answer
  return last.branch === branch ? last.rows.map((s) => structuredClone(s)) : [];
};

/** Forgets every read: a new session, or the server resetting the working branch, starts from nothing. */
export const clearOpenShipments = () => {
  epoch += 1;
  last = empty();
};

/**
 * The open shipments may have changed: a shipment was saved, reopened or deleted here, or a packing list or invoice
 * moved, for which the server may close or reopen its shipment (expDocService). The next caller reads them again, so
 * the preview shows the write at once. Nothing is asked here, and a read under way still answers its callers.
 */
export const openShipmentsChanged = () => {
  changes += 1;
  last = { ...last, at: 0, failedAt: 0 };
};

if (typeof window !== 'undefined') {
  window.addEventListener('authChange', clearOpenShipments);
  window.addEventListener('erp:branch-reset', clearOpenShipments);
}
