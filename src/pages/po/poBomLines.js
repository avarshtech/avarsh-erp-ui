/**
 * Supplier PO lines raised from BOM lines. Pure.
 */
import { poLineAmount } from '../../utils/poAmounts';

const sourcesKey = (line) => (line.bomLineSources || [])
  .map((s) => `${s.bomId}:${s.lineId}`)
  .sort()
  .join(',');

/**
 * What a BOM line on the PO stands for. A Combined PO merges BOM lines of the same item, variant
 * and purchase unit into one PO line; any other PO has one line per BOM line and variant (a
 * per-size BOM line is split into one PO line per size variant, all citing the same source).
 */
export const bomPoLineIdentity = (line, isCombined) => (isCombined
  ? `${line.itemId}|${line.variantId ?? 'null'}|${(line.uom || '').trim().toLowerCase()}`
  : `${sourcesKey(line)}|${line.variantId ?? 'null'}`);

/**
 * The lines after "Select BOM Lines" is confirmed. `fresh` holds a newly built line for every
 * ticked BOM line, so a line already on the PO keeps what was typed on it (its id, price, GST %,
 * quantity, description and fabric stages) and only takes the BOM's figure and sources from the
 * fresh build. A merged Combined line whose sources changed takes the new BOM total, as its old
 * quantity was for other sources. Ticked lines not yet on the PO are added; unticked ones drop.
 */
export const mergeBomPoLines = (prev, fresh, isCombined) => {
  const existing = new Map();
  (prev || []).forEach((line) => {
    if (!line.bomLineSources?.length) return;
    const id = bomPoLineIdentity(line, isCombined);
    if (!existing.has(id)) existing.set(id, line);
  });
  return fresh.map((line) => {
    const kept = existing.get(bomPoLineIdentity(line, isCombined));
    if (!kept) return line;
    existing.delete(bomPoLineIdentity(line, isCombined));
    const sameSources = sourcesKey(kept) === sourcesKey(line);
    const qty = sameSources ? kept.qty : line.qty;
    return {
      ...kept,
      bomLineSources: line.bomLineSources,
      _bomQty: line._bomQty,
      _fromBom: true,
      qty,
      amount: poLineAmount(parseFloat(qty) || 0, parseFloat(kept.unitPrice) || 0, parseFloat(kept.gstPercent) || 0),
    };
  });
};
