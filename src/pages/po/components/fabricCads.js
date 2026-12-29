/**
 * Each fabric line's own CAD figure on a Cutting PO (finding U127). The PO keeps one figure, the main fabric's: the
 * first row's item, a line per colour, which the API applies to every line of that item without a figure of its
 * own. Any row (the rib, the collar, one colour of the body fabric) may carry its own, marked `cadOwn` and saved by
 * its BOM line as `fabricCads: [{ bomLineId, cadPerPc }]`. A missing or zero figure is no figure, as the API reads it.
 */

const itemOf = (r) => r?.itemId ?? r?.itemCode;
const hasFigure = (v) => Number(v) > 0;

/**
 * The rows after a CAD figure is typed on row `index`. The first row's is the main fabric's figure: it goes on every
 * row of that item that has no figure of its own, as the PO saves it (cadConsumptionPerPc) and the API applies it. A
 * figure typed on any other row is that row's own; cleared, the row has none, and follows the main fabric's figure
 * again (a row of its item) or its BOM figure (any other).
 */
export const withCad = (rows, index, value) => {
  if (index !== 0) {
    return rows.map((r, i) => (i === index ? { ...r, cadPerPc: value, cadOwn: hasFigure(value) } : r));
  }
  const main = itemOf(rows[0]);
  return rows.map((r, i) => {
    if (i === 0) return { ...r, cadPerPc: value, cadOwn: false };
    return main != null && !r.cadOwn && itemOf(r) === main ? { ...r, cadPerPc: value } : r;
  });
};

/**
 * What the PO saves as `fabricCads`, and what the stock read sends: every row's own figure by its BOM line. Always a
 * list: [] when no row has one, so clearing the last of a PO's figures clears them on save.
 */
export const fabricCadsOf = (rows) => (rows || [])
  .filter((r) => r?.cadOwn && r.bomLineId != null && hasFigure(r.cadPerPc))
  .map((r) => ({ bomLineId: r.bomLineId, cadPerPc: r.cadPerPc }));

/**
 * The rows with the PO's stored figures (its `fabricCads`, as GET answers them) back on their lines, each as the
 * line's own. Without any (a PO with none, or an API from before U127, which answers no such field) the rows are
 * returned as they are.
 */
export const withStoredCads = (rows, stored) => {
  const byLine = new Map((stored || [])
    .filter((c) => c?.bomLineId != null && hasFigure(c.cadPerPc))
    .map((c) => [c.bomLineId, c.cadPerPc]));
  if (!byLine.size) return rows;
  return rows.map((r) => (byLine.has(r.bomLineId) ? { ...r, cadPerPc: byLine.get(r.bomLineId), cadOwn: true } : r));
};
