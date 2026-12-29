/**
 * The cutting dashboard's Fabric Utilization tile (finding U272, UI audit). The dashboard now sends the floor's
 * figure over its approved Cut POs (fabricUtilizationPct), in the unit with the most fabric opened
 * (fabricUtilizationUom: kilograms and metres are never added up), and how many Cut POs it covers
 * (fabricUtilizationCutPos). An API without those fields leaves the tile on one Cut PO's reconciliation, as before.
 */

/** True when the dashboard answer carries the floor's figure, even as null (nothing opened yet). */
export const hasFloorUtilization = (dash) => dash != null && Object.prototype.hasOwnProperty.call(dash, 'fabricUtilizationPct');

/**
 * The tile's title and value: the floor's figure with its unit and how many Cut POs it covers; '—' with the plain
 * title when no fabric is opened. Without the floor's figure, the one Cut PO's (`legacy`: its number and %), as before.
 */
export const fabricUtilizationTile = (dash, legacy = {}) => {
  if (hasFloorUtilization(dash)) {
    const pct = dash.fabricUtilizationPct;
    if (pct == null) return { title: 'Fabric Utilization', value: '—' };
    const count = Number(dash.fabricUtilizationCutPos) || 0;
    const unit = dash.fabricUtilizationUom ? ` (${dash.fabricUtilizationUom})` : '';
    return { title: `Fabric Utilization${unit} · across ${count} Cut PO${count === 1 ? '' : 's'}`, value: `${pct}%` };
  }
  return {
    title: legacy.cutPoNo ? `Fabric Utilization · ${legacy.cutPoNo}` : 'Fabric Utilization',
    value: legacy.pct != null ? `${legacy.pct}%` : '—',
  };
};
