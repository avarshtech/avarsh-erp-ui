/**
 * What an export invoice form's edits change, as the API saves them: the header whole (PUT
 * /invoices/{id}), then the line rates (/rate-override, with one reason), then the HS codes
 * (/hs-codes). The form keeps its edits as a draft over the invoice it read; Save compares the
 * two, so only what changed is sent, and each part only when something in it changed.
 */

/** The fields the header save sends whole (the API's InvoiceRequests.Header). */
export const HEADER_FIELDS = [
  'invoiceDate', 'buyerOrderNo', 'buyerOrderDate', 'incoterm', 'incotermPlace', 'paymentTerms',
  'countryOfFinalDestination', 'reference', 'igstRatePct', 'charges', 'totalsOverride',
];

const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const text = (v) => String(v ?? '').trim();
const rateOf = (v) => (v === null || v === undefined || v === '' ? null : Number(v));

/**
 * `{ header, rates, hsCodes }` for the edits in `draft` over `inv`: whether any header field
 * changed; the main lines whose rate changed (`{ lineId, rate }`, a rate cleared going back to the
 * order's); and those whose HS code changed (`{ lineId, hsCode }`, a blank one cleared).
 */
export const invoiceEdits = (inv, draft = {}) => {
  const header = HEADER_FIELDS.some((k) => k in draft && !same(draft[k], inv?.[k]));
  const before = new Map((inv?.lines || []).map((l) => [l.id, l]));
  const lines = (draft.lines || []).filter((l) => before.has(l.id));
  const rates = lines
    .filter((l) => rateOf(l.rate) !== rateOf(before.get(l.id).rate))
    .map((l) => ({ lineId: l.id, rate: rateOf(l.rate) }));
  const hsCodes = lines
    .filter((l) => text(l.hsCode) !== text(before.get(l.id).hsCode))
    .map((l) => ({ lineId: l.id, hsCode: text(l.hsCode) || null }));
  return { header, rates, hsCodes };
};
