/**
 * A transfer line is keyed by the id of the count-sheet row it was picked from, so the row and the
 * line on the transfer are one key: the row reads Update, and picking it again replaces the line.
 * The ids are the API's (StockAdjustmentService.adjustableItems): F-<roll id> for a fabric roll,
 * A-<item id>-<size>-<colour> for an accessories variant, a blank size or colour written as ''.
 */

/** Blank, whitespace-only and missing are one "no variant" value, as the API treats them. */
const variantPart = (v) => (v == null || String(v).trim() === '' ? '' : v);

/** The count-sheet row id of a line saved on a transfer. */
export const savedLineRowId = (line) => (line.lineType === 'FABRIC'
  ? `F-${line.fabricStockId}`
  : `A-${line.itemId}-${variantPart(line.size)}-${variantPart(line.color)}`);

/**
 * The picker's rows: each count-sheet row with the quantity typed for it (`pickQty`, absent when none)
 * and whether it is already on the transfer (`picked`). A row with neither is returned as it is, so
 * the table re-renders only the rows an edit touched (U252).
 */
export const pickerRows = (candidates, pickQty, pickedKeys) => candidates.map((c) => {
  const typed = pickQty[c.rowId];
  const picked = pickedKeys.has(c.rowId);
  return typed === undefined && !picked ? c : { ...c, pickQty: typed, picked };
});
