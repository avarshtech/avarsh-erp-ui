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

// Letter sizes smallest to largest, with the usual spellings of each.
const LETTER_RANK = [
  ['XXXXS', '4XS'], ['XXXS', '3XS'], ['XXS', '2XS'], ['XS'], ['S'], ['M'], ['L'], ['XL'],
  ['XXL', '2XL'], ['XXXL', '3XL'], ['XXXXL', '4XL'], ['XXXXXL', '5XL'], ['6XL'], ['7XL'], ['8XL'],
].reduce((acc, names, rank) => { names.forEach((n) => { acc[n] = rank; }); return acc; }, {});

/**
 * Sizes in garment order when no preset says otherwise: letter sizes smallest to largest, then
 * numeric sizes (28, 30 … or 2-3Y, 4-5Y) by their number, then anything else as it came.
 * Stable, so sizes it cannot place keep their relative order.
 */
export const sortSizesCanonical = (sizes = []) => {
  const keyOf = (s, i) => {
    const t = String(s).trim().toUpperCase();
    if (LETTER_RANK[t] != null) return [0, LETTER_RANK[t], i];
    const n = parseFloat(t);
    if (Number.isFinite(n)) return [1, n, i];
    return [2, 0, i];
  };
  return sizes
    .map((s, i) => ({ s, k: keyOf(s, i) }))
    .sort((a, b) => a.k[0] - b.k[0] || a.k[1] - b.k[1] || a.k[2] - b.k[2])
    .map((x) => x.s);
};

/**
 * One order line's sizes (its sizes list and size-price keys) in display order. The size map comes
 * back from a jsonb column, whose keys are shortest-first (L, M, S, XL, XS, XXL), so its own key
 * order means nothing.
 * Order by the line's size preset when it is known, with any size the preset lacks after it;
 * otherwise by sortSizesCanonical.
 */
export const orderLineSizes = (line, presets = []) => {
  const seen = new Set();
  const add = (s) => { if (s != null && s !== '') seen.add(s); };
  (line?.sizes || []).forEach(add);
  Object.keys(line?.sizePrices || {}).forEach(add);
  const all = [...seen];
  const presetId = line?.sizePresetId ?? line?.sizePreset;
  const preset = (presets || []).find((p) => p.id === presetId);
  if (preset?.sizes?.length) {
    const inPreset = preset.sizes.filter((s) => seen.has(s));
    const extras = sortSizesCanonical(all.filter((s) => !preset.sizes.includes(s)));
    return [...inPreset, ...extras];
  }
  return sortSizesCanonical(all);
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
