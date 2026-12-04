/**
 * What Carton Packing reads off an order (GET /orders/{id}): its sizes in size-preset order,
 * and its buyer POs. Pure.
 *
 * The packing lists read an order on the server now (erp-purchase exportdoc/packinglist/assembly/OrderMetas); the
 * browser's copy of the ordered-quantity breakdown was retired after Export Docs Phase 8, and the cases the
 * server's port was proven with stay in the API's parity fixtures (orderSizes.retired.json).
 */

const text = (v) => (v == null || String(v).trim() === '' ? null : String(v).trim());

/** Sizes in preset order — the persisted quantity maps are unordered. */
export const resolveOrderSizes = (order, presets = []) => {
  const fromLines = new Set();
  (order?.orderLines || []).forEach((l) => {
    Object.keys(l.sizePrices || {}).forEach((s) => fromLines.add(s));
    // Some orders carry no size prices, only colour-wise quantities.
    (l.colorRows || []).forEach((cr) => Object.keys(cr.quantities || {}).forEach((s) => fromLines.add(s)));
  });
  const presetId = (order?.orderLines || [])[0]?.sizePresetId;
  const preset = (presets || []).find((p) => p.id === presetId);
  if (preset?.sizes?.length) {
    const ordered = preset.sizes.filter((s) => fromLines.has(s));
    // Anything on the order but absent from the preset still has to appear.
    const extras = [...fromLines].filter((s) => !preset.sizes.includes(s));
    return [...ordered, ...extras];
  }
  return [...fromLines];
};

/** The order's buyer POs, one per PO number and destination, in line order. */
export const orderPosOf = (order) => {
  const out = [];
  (order?.orderLines || []).forEach((line) => {
    const buyerPoNo = text(line.buyerPoNo);
    if (!buyerPoNo) return;
    const destination = text(line.destination);
    if (!out.some((p) => p.buyerPoNo === buyerPoNo && p.destination === destination)) {
      out.push({ buyerPoNo, destination, dispatchDate: line.dispatchDate ?? null });
    }
  });
  return out;
};
