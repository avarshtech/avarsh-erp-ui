/**
 * Whether a referred-back or rejected Supplier PO about to be re-submitted differs from the version last
 * submitted. Pure.
 *
 * `current` is the payload the form would send; `snapshot` is the API's version snapshot (a
 * PurchaseOrderDTO as it stood at the last submit). Every field the buyer can change on the form is
 * compared: the header (supplier, PO and delivery dates, T&C, delivery branch, remarks, PO type, the
 * orders it names) and each line (item, variant, description, quantity, unit price, GST % and its fabric
 * stages). Before, GST %, T&C, the PO date, the branch and the stages were not, so a PO that changed only
 * those counted as unchanged (U166).
 */

export const text = (v) => String(v ?? '');
export const num = (v) => Number(v ?? 0) || 0;

/** A date as YYYY-MM-DD, whether the snapshot holds it as text or as [y, m, d]. */
export const day = (v) => {
  if (Array.isArray(v)) {
    const [y, m, d] = v;
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }
  return v ? String(v).slice(0, 10) : '';
};

/** A line's GST %: the CGST and SGST halves, or the IGST, whichever it carries. */
export const gstPercent = (line) => num(line.cgst) + num(line.sgst) + num(line.igst);

const orderIds = (po) => (po.orderReferences || []).map((r) => text(r?.orderId)).sort().join(',');

/** The stages a buyer plans (name and target date); completions are recorded on the view, not here. */
const stagePlan = (line) => JSON.stringify((line.processingStages || []).map((s) => [text(s?.stageName), day(s?.completionDate)]));

const HEADER_TEXT = ['supplierId', 'termsConditionsId', 'deliveryBranchId', 'remarks', 'poType'];
const HEADER_DATES = ['poDate', 'deliveryDate'];
const LINE_TEXT = ['itemId', 'variantId', 'description'];
const LINE_NUMBERS = ['quantity', 'unitPrice'];

const lineChanged = (c, s) => LINE_TEXT.some((f) => text(c[f]) !== text(s[f]))
  || LINE_NUMBERS.some((f) => num(c[f]) !== num(s[f]))
  || gstPercent(c) !== gstPercent(s)
  || stagePlan(c) !== stagePlan(s);

export const poChangedSinceSnapshot = (current, snapshot) => {
  if (!snapshot) return true;
  if (HEADER_TEXT.some((f) => text(current[f]) !== text(snapshot[f]))) return true;
  if (HEADER_DATES.some((f) => day(current[f]) !== day(snapshot[f]))) return true;
  if (orderIds(current) !== orderIds(snapshot)) return true;
  const currentLines = current.lineItems || [];
  const snapshotLines = snapshot.lineItems || [];
  if (currentLines.length !== snapshotLines.length) return true;
  return currentLines.some((line, i) => lineChanged(line, snapshotLines[i]));
};
