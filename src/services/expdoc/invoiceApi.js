/**
 * Export invoices REST client (/api/v1/export-docs/invoices): the server holds the invoices and runs
 * their rules (Export Docs Phase 2). Groundwork for the switch: until then no screen imports it, and
 * the invoices stay the web app's documents.
 *
 * - One function per endpoint, and every write takes the version the screen read and answers with the
 *   whole invoice (revise with the new draft revision, delete with nothing). A request body carries
 *   the API's fields only.
 * - `e.message` is the backend's text and `e.code` its error code, as the other export clients map them.
 * - The times the server keeps as date-times come back stamped as the web app stamped its own
 *   ("2026-12-01 10:05"), so the screens, the prints and the reports show them as before.
 * - `silent` keeps the global error toast off for a caller that degrades on its own: the mirror's refresh.
 */
import axiosInstance from '../core/axiosInstance';

const BASE = '/export-docs/invoices';

/** Screens read `e.message` and branch on `e.code`; axiosInstance puts the backend's text on `errorMessage`. */
const call = (request) => request.then((res) => res.data).catch((e) => {
  e.message = e.errorMessage || e.message;
  if (e.response?.data?.error) e.code = e.response.data.error;
  throw e;
});

/** Request options: `silent` for a caller that degrades on its own, `timeout` for one that must not hang. */
const quiet = ({ silent = false, timeout } = {}) => ({ silent, ...(timeout ? { timeout } : {}) });

/** "2026-12-01T10:05:12.345" -> "2026-12-01 10:05"; anything else as it is. */
const stamp = (v) => {
  const m = typeof v === 'string' ? /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(v) : null;
  return m ? `${m[1]} ${m[2]}` : v;
};

const STAMPED = ['createdAt', 'updatedAt', 'finalisedAt', 'exportedAt', 'cancelledAt'];

/** An invoice, a register or mirror row or a revision, its times stamped as the web app stamps them. */
export const fromApi = (inv) => {
  if (!inv || typeof inv !== 'object') return inv;
  const out = { ...inv };
  STAMPED.filter((k) => k in out).forEach((k) => { out[k] = stamp(out[k]); });
  return out;
};

const invoice = async (request) => fromApi(await call(request));

const textOrNull = (v) => (typeof v === 'string' ? v.trim() || null : v ?? null);

/** A charge as the header saves it: on unless switched off, at 0 when none is given (as a new draft's). */
const chargeOf = (c) => ({ enabled: c?.enabled !== false, value: c?.value ?? 0 });

/** All four charges, each whole: the server takes no charge left out. A discount is a percentage unless it says not. */
const chargesOf = (c) => ({
  discount: { enabled: c?.discount?.enabled !== false, mode: c?.discount?.mode || 'PERCENT', value: c?.discount?.value ?? 0 },
  freight: chargeOf(c?.freight),
  insurance: chargeOf(c?.insurance),
  other: chargeOf(c?.other),
});

/** The totals typed over the lists', each null when not typed; none at all when nothing is. */
const totalsOverrideOf = (t) => (t ? {
  cartons: t.cartons ?? null,
  netWeightKg: t.netWeightKg ?? null,
  grossWeightKg: t.grossWeightKg ?? null,
  cbm: t.cbm ?? null,
} : null);

// ── Reads ─────────────────────────────────────────────────────────────────────

/** The register: summaries with their stored totals, newest first. */
export const searchApiInvoices = async (p = {}) => {
  const page = await call(axiosInstance.get(BASE, {
    params: {
      ...(p.status ? { status: p.status } : {}),
      ...(p.shipmentId != null ? { shipmentId: p.shipmentId } : {}),
      ...(p.buyerId != null ? { buyerId: p.buyerId } : {}),
      ...(p.search ? { search: p.search } : {}),
      ...(p.branchId != null ? { branchId: p.branchId } : {}),
      page: p.page ?? 0,
      size: p.size ?? 20,
    },
  }));
  return { ...page, content: (page.content || []).map(fromApi) };
};

/** One invoice as the form reads it: lines, annexes, findings, its lists and their staleness. */
export const getApiInvoice = (id) => invoice(axiosInstance.get(`${BASE}/${id}`));

/** Every revision of the invoice's number, oldest first. */
export const getApiInvoiceRevisions = async (id) =>
  (await call(axiosInstance.get(`${BASE}/${id}/revisions`))).map(fromApi);

/** The final packing lists a new invoice could take, each saying whether it may and why not. */
export const getApiInvoiceablePls = (p = {}) => call(axiosInstance.get(`${BASE}/invoiceable-pls`, {
  params: {
    ...(p.shipmentId != null ? { shipmentId: p.shipmentId } : {}),
    page: p.page ?? 0,
    size: p.size ?? 50,
  },
}));

/** Every invoice at the caller's branches, its stored values only. */
export const getApiInvoiceMirror = async (options) =>
  (await call(axiosInstance.get(`${BASE}/mirror`, quiet(options)))).map(fromApi);

// ── Create, header, delete ────────────────────────────────────────────────────

/** `templateId` null is the standard layout; `invoiceDate` null is today. */
export const createApiInvoice = (p) => invoice(axiosInstance.post(BASE, {
  plIds: p.plIds || [],
  templateId: p.templateId ?? null,
  invoiceDate: p.invoiceDate ?? null,
}));

/** A draft's header, saved whole with the version it was read at: the fields an invoice owns, and nothing else. */
export const updateApiInvoiceHeader = (id, h) => invoice(axiosInstance.put(`${BASE}/${id}`, {
  version: h.version,
  invoiceDate: h.invoiceDate ?? null,
  buyerOrderNo: h.buyerOrderNo ?? null,
  buyerOrderDate: h.buyerOrderDate ?? null,
  incoterm: h.incoterm ?? null,
  incotermPlace: h.incotermPlace ?? null,
  paymentTerms: h.paymentTerms ?? null,
  countryOfFinalDestination: h.countryOfFinalDestination ?? null,
  reference: h.reference ?? null,
  igstRatePct: h.igstRatePct ?? null,
  charges: chargesOf(h.charges),
  totalsOverride: totalsOverrideOf(h.totalsOverride),
}));

export const deleteApiInvoice = (id, version) => call(axiosInstance.delete(`${BASE}/${id}`, { params: { version } }));

// ── A draft's commands ────────────────────────────────────────────────────────

/** Lines' rates overridden with one reason: `[{ lineId, rate }]`, a rate null going back to the order's. */
export const overrideApiRates = (id, version, lines, reason) => invoice(axiosInstance.post(`${BASE}/${id}/rate-override`, {
  version,
  lines: (lines || []).map((l) => ({ lineId: l.lineId, rate: l.rate ?? null })),
  reason,
}));

/** Lines' HS codes, `[{ lineId, hsCode }]`: a blank code clears the line's. */
export const setApiHsCodes = (id, version, lines) => invoice(axiosInstance.post(`${BASE}/${id}/hs-codes`, {
  version,
  lines: (lines || []).map((l) => ({ lineId: l.lineId, hsCode: textOrNull(l.hsCode) })),
}));

/** The exchange rate set by hand with a reason, or (`fxRate` null) back to the customs rate in force. */
export const overrideApiFx = (id, version, fxRate, reason) =>
  invoice(axiosInstance.post(`${BASE}/${id}/fx-override`, { version, fxRate: fxRate ?? null, reason: reason ?? null }));

/** `templateId` null is the standard layout; another template than a newer revision needs a reason. */
export const changeApiInvoiceTemplate = (id, version, templateId, reason) =>
  invoice(axiosInstance.post(`${BASE}/${id}/template`, { version, templateId: templateId ?? null, reason: reason ?? null }));

/** The lines built again from the invoice's lists; at another grain (`{ mode, groupBy }`) with a reason. */
export const regenerateApiInvoice = (id, version, { grain, reason } = {}) =>
  invoice(axiosInstance.post(`${BASE}/${id}/regenerate`, {
    version,
    grain: grain ? { mode: grain.mode, groupBy: grain.groupBy ?? null } : null,
    reason: reason ?? null,
  }));

/** A warning acknowledged: named by its rule and target, its values read again on the server. */
export const acknowledgeApiInvoiceFinding = (id, version, { code, targetKey }, reason) =>
  invoice(axiosInstance.post(`${BASE}/${id}/ack`, { version, code, targetKey, reason }));

// ── Lifecycle ─────────────────────────────────────────────────────────────────

/** A draft finalised: numbered and final at once. */
export const finaliseApiInvoice = (id, version) => invoice(axiosInstance.post(`${BASE}/${id}/finalise`, { version }));

/** A final invoice released with the export documents; `detail` says how. */
export const releaseApiInvoice = (id, version, detail) =>
  invoice(axiosInstance.post(`${BASE}/${id}/release`, { version, detail: detail ?? null }));

/** A final or released invoice cancelled with a reason: it keeps its number. */
export const cancelApiInvoice = (id, version, reason) =>
  invoice(axiosInstance.post(`${BASE}/${id}/cancel`, { version, reason }));

/** A final or released invoice revised: the answer is the new draft revision. */
export const reviseApiInvoice = (id, version, reason) =>
  invoice(axiosInstance.post(`${BASE}/${id}/revise`, { version, reason }));
