/**
 * The GRN Allowance screen's rows from GET /grns/allowance-exceptions (finding U238, UI audit). The server now works
 * out the offending lines the screen used to derive from the GRN list; these map its answer to the shape the dockets
 * and line cards already render, field for field as inventoryService built them, so the screen looks the same.
 */

/** The screen's category: the API's Trims is Accessories, and any other GRN is Fabric, as adaptGRN reads them. */
const screenType = (apiType) => (apiType === 'Trims' ? 'Accessories' : 'Fabric');

/** One offending line as the line card renders it: a fabric line shows width and GSM, a trims line colour and size. */
const toLine = (grnId, type) => (line) => {
  const shared = {
    lineKey: `${type === 'Fabric' ? 'F' : 'A'}-${grnId}-${line.poLineItemId}`,
    type,
    itemCode: line.itemCode,
    description: line.description,
    uom: line.uom,
    rate: Number(line.rate) || 0,
    balance: Number(line.balance),
    receivedQty: Number(line.receivedQty),
    excessQty: Number(line.excessQty),
    overPct: Number(line.overPct),
    allowedPct: Number(line.allowedPct) || 0,
    severity: line.severity === 'high' ? 'high' : 'medium',
  };
  return type === 'Fabric'
    ? { ...shared, width: line.width, gsm: line.gsm }
    : { ...shared, color: line.color, size: line.size };
};

/** The endpoint's GRNs as the screen lists them, in the order received (newest first); a GRN with no lines is left out. */
export const toAllowanceRows = (grns) => (Array.isArray(grns) ? grns : [])
  .map((grn) => {
    const type = screenType(grn.type);
    return {
      id: grn.id,
      grnNumber: grn.grnNumber,
      grnDate: grn.grnDate,
      type,
      status: grn.status,
      poId: grn.poId,
      poNumber: grn.poNumber,
      supplier: grn.supplier,
      buyerName: grn.buyerName,
      styleNumber: grn.styleNumber,
      offendingLines: (grn.offendingLines || []).map(toLine(grn.id, type)),
    };
  })
  .filter((grn) => grn.offendingLines.length > 0);
