/**
 * The API's export invoices, mirrored in memory for the export rules that still run in the browser
 * and read `db.invoices` synchronously: the reports, the dashboard, the notifications, the shipments'
 * document counts and the templates' use. Groundwork for the switch (Export Docs Phase 2): until then
 * no module reads it, and the invoices stay the web app's documents. From the switch, expDocStore lays
 * it over every load and never saves it, and every invoice action goes to the API, its answer landing
 * here at once (mirrorPutInvoice) — as the packing lists' mirror does (expDocPlMirror).
 *
 * - It holds every invoice at the user's branches (GET /export-docs/invoices/mirror) as the server's
 *   mirror rows carry it: the stored values, no lines. An action's answer, a whole invoice, is held
 *   the same way, so a module reads the same names whichever way an invoice came.
 * - Fresh for 30 s; concurrent syncs share one request; a forced sync reloads now. A failed refresh
 *   keeps the last good copy and is not asked again for a few seconds. Never throws.
 * - A refresh never puts back an older copy of an invoice an action answered with meanwhile.
 * - Asked only by a user holding a view right the endpoint accepts. A new session or working branch
 *   starts it empty.
 */
import { getApiInvoiceMirror } from './invoiceApi';
import { EXPDOC_MODULE } from '../../utils/expDocConstants';
import { hasPermission } from '../../utils/permissions';

/** The keys the API lets read the mirror; someone holding none never asks. */
const READ_KEYS = [EXPDOC_MODULE.SHIPMENTS, EXPDOC_MODULE.PACKING_LIST, EXPDOC_MODULE.INVOICE, EXPDOC_MODULE.STICKERS];

const TTL_MS = 30 * 1000;
const RETRY_MS = 5 * 1000;
// Every document read waits on a sync, so a hung API is given up on quickly
const QUIET = { silent: true, timeout: 10000 };

/** A mirror row's fields (the API's InvoiceMirrorDTO): what the browser modules read of an invoice. */
const FIELDS = [
  'id', 'invoiceNo', 'provisionalNo', 'revision', 'status', 'version', 'shipmentId', 'shipmentNo', 'branchId',
  'buyerId', 'buyerName', 'invoiceDate', 'currency', 'fxRate', 'fxSource', 'totals', 'igst', 'templateId',
  'templateVersion', 'templateOverride', 'acknowledgements', 'createdAt', 'createdBy', 'updatedAt', 'finalSnapshot',
  'exportedAt', 'exportedBy', 'supersededByInvoiceId', 'isStale',
];

const pick = (from, keys) => (from ? Object.fromEntries(keys.map((k) => [k, from[k] ?? null])) : null);

/** An invoice as a mirror row carries it: the stored totals and IGST, the final snapshot's stamp only. */
const shaped = (inv) => ({
  ...pick(inv, FIELDS),
  totals: pick(inv.totals, ['linesTotal', 'netTotal', 'quantity']),
  igst: pick(inv.igst, ['taxableInr', 'igstValue', 'totalTaxableInr']),
  finalSnapshot: pick(inv.finalSnapshot, ['at', 'by']),
  acknowledgements: inv.acknowledgements ?? [],
  isStale: Boolean(inv.isStale),
});

const empty = () => ({ at: 0, branch: null, rows: new Map(), failedAt: 0 });
let state = empty();
let pending = null;
// Bumped by every clear, so a refresh that started before a logout cannot put its rows back
let epoch = 0;
// The invoices an action put or removed while a refresh was in flight: what it answered is newer
let touched = null;

/** The working branch, as axiosInstance sends it: a refresh is per branch. */
const workingBranch = () => {
  try {
    return localStorage.getItem('activeBranchId') || 'all';
  } catch {
    return 'all';
  }
};

const refresh = async () => {
  const started = epoch;
  const branch = workingBranch();
  touched = new Set();
  try {
    const invoices = await getApiInvoiceMirror(QUIET);
    if (started !== epoch) return;
    const rows = new Map(invoices.map((inv) => [inv.id, shaped(inv)]));
    // An action that answered meanwhile holds the newer copy, or deleted the invoice
    touched.forEach((id) => {
      const held = state.rows.get(id);
      const fetched = rows.get(id);
      if (!held) rows.delete(id);
      else if (!fetched || Number(held.version) >= Number(fetched.version)) rows.set(id, held);
    });
    state = { at: Date.now(), branch, rows, failedAt: 0 };
  } finally {
    touched = null;
  }
};

/**
 * Makes the mirror fresh: within 30 s, or now when `force`d (after an action that changed invoices the
 * answer does not hold). Never throws: when the API cannot be reached the modules read the last good copy.
 */
export const syncInvoiceMirror = async ({ force = false } = {}) => {
  if (!READ_KEYS.some((key) => hasPermission(key, 'view'))) return;
  // One request at a time; whoever waited checks again once it lands
  while (pending) await pending;
  if (!force && Date.now() - state.failedAt < RETRY_MS) return;
  const stale = force || Date.now() - state.at >= TTL_MS || state.branch !== workingBranch();
  if (!stale) return;
  pending = refresh()
    .catch(() => { state.failedAt = Date.now(); })
    .finally(() => { pending = null; });
  await pending;
};

/** What loadDb() will lay over `db.invoices`, oldest first: copies, so a module can never edit the mirror. */
export const mirroredInvoices = () => [...state.rows.values()].map((inv) => structuredClone(inv));

/** An invoice the API just answered with (any command, read or lifecycle action); returned as given. */
export const mirrorPutInvoice = (inv) => {
  if (inv?.id != null) {
    state.rows.set(inv.id, shaped(inv));
    touched?.add(inv.id);
  }
  return inv;
};

/** An invoice the API deleted. */
export const mirrorRemoveInvoice = (id) => {
  state.rows.delete(Number(id));
  touched?.add(Number(id));
};

export const clearInvoiceMirror = () => {
  epoch += 1;
  state = empty();
};

// A new session, or the server refusing the working branch, starts the mirror empty.
if (typeof window !== 'undefined') {
  window.addEventListener('authChange', clearInvoiceMirror);
  window.addEventListener('erp:branch-reset', clearInvoiceMirror);
}
