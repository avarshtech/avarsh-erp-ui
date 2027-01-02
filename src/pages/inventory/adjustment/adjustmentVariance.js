/**
 * Stock adjustment variance, per unit. One count can hold buttons in pcs and elastic in m; the API's
 * total adds them into one number under the first line's unit (-50 pcs + 20 m = "-30 pcs"), so the
 * screens add each unit up on its own (U242).
 */

const addTo = (totals, uom, qty) => {
  const key = uom || '';
  totals.set(key, (totals.get(key) || 0) + qty);
};

/**
 * An adjustment's net variance per unit, `[{ uom, qty }]` in the order the units first appear. Without
 * lines it falls back to the adjustment's own total and unit.
 */
export const varianceByUnit = (adjustment) => {
  const items = adjustment?.items || [];
  if (items.length === 0) {
    if (adjustment?.totalVarianceQty == null) return [];
    return [{ uom: adjustment.uom || '', qty: Number(adjustment.totalVarianceQty) || 0 }];
  }
  const totals = new Map();
  items.forEach((it) => addTo(totals, it.uom || adjustment.uom, Number(it.variance) || 0));
  return [...totals].map(([uom, qty]) => ({ uom, qty }));
};

/** The size of many adjustments' variances per unit: each adjustment's net variance per unit, unsigned, added up. */
export const absVarianceByUnit = (adjustments = []) => {
  const totals = new Map();
  adjustments.forEach((a) => varianceByUnit(a).forEach(({ uom, qty }) => addTo(totals, uom, Math.abs(qty))));
  return [...totals].map(([uom, qty]) => ({ uom, qty }));
};
