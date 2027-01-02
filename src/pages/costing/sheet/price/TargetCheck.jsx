import { Alert } from 'antd';
import { useSheet } from '../CostingSheetContext';

const usd = (n) => `$${n.toFixed(2)}`;
const round2 = (n) => Math.round(n * 100) / 100;
const STILL_SAVES = 'It can still be saved and submitted.';

/**
 * The final price (USD) on show — the whole garment, or the size picked in the live panel —
 * against the target (USD): that size's own target when it has one, otherwise the sheet's. A
 * negative profit or a price below the target is a loss; it warns and never blocks.
 */
export default function TargetCheck({ view, size }) {
  const { sheet } = useSheet();
  const target = (size && Number(view.targetPrice)) || Number(sheet.commercial.targetPrice) || 0;
  const alerts = [];
  if (view.profitPct < 0) {
    alerts.push({ key: 'profit', type: 'warning', title: `Profit is ${view.profitPct}%${size ? ` for size ${size}` : ''}: this costing is at a loss. ${STILL_SAVES}` });
  }
  if (target > 0 && view.usd > 0) {
    const gap = round2(round2(view.usd) - round2(target));
    const what = size ? `Size ${size} final price` : 'Final price';
    alerts.push(gap < 0
      ? { key: 'target', type: 'warning', title: `${what} ${usd(view.usd)} is ${usd(-gap)} below the target ${usd(target)}: at a loss. ${STILL_SAVES}` }
      : { key: 'target', type: 'success', title: `${what} ${usd(view.usd)} meets the target ${usd(target)}${gap > 0 ? ` (${usd(gap)} above)` : ''}.` });
  }
  return alerts.map((a) => (
    <Alert key={a.key} style={{ marginTop: 12 }} type={a.type} showIcon title={a.title} data-testid={`target-check-${a.key}`} />
  ));
}
