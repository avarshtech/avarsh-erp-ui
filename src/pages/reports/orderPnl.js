/**
 * The Order Profit & Loss standard report (STD_ORDER_PNL, API FinanceDataSources) read as statements:
 * revenue, each cost head, profit — per order and for the orders on screen together.
 * Every rupee figure arrives as a number in INR, excluding GST.
 */

export const ORDER_PNL_CODE = 'STD_ORDER_PNL';

/** The cost heads, in statement order: [field, label, group]. */
export const COST_HEADS = [
  ['fabric_cost', 'Fabric', 'Materials'],
  ['trims_cost', 'Trims', 'Materials'],
  ['other_material_cost', 'Packing & other materials', 'Materials'],
  ['cutting_cost', 'Cutting', 'Making'],
  ['sewing_cost', 'Sewing', 'Making'],
  ['finishing_cost', 'Finishing', 'Making'],
  ['job_work_cost', 'Job work', 'Making'],
  ['overhead_cost', 'Factory & admin, per costing', 'Overheads'],
  ['commission_cost', 'Agent commission', 'Overheads'],
];

const num = (value) => (value == null || value === '' ? 0 : Number(value));

/** One order's statement: its revenue, each cost head with its share of revenue, the cost, the profit. */
export function statementOf(row) {
  const revenue = num(row.revenue_inr);
  const share = (amount) => (revenue > 0 ? (amount * 100) / revenue : null);
  const lines = COST_HEADS.map(([key, label, group]) => ({ key, label, group, amount: num(row[key]), share: share(num(row[key])) }));
  const totalCost = num(row.total_cost);
  const profit = row.profit_inr == null ? revenue - totalCost : num(row.profit_inr);
  return {
    revenue,
    lines,
    totalCost,
    profit,
    margin: row.margin_pct == null ? share(profit) : num(row.margin_pct),
    plannedMargin: row.planned_margin_pct == null ? null : num(row.planned_margin_pct),
  };
}

/** The orders on screen together: revenue, cost, profit, the margin on the total, how many lost money. */
export function totalsOf(rows) {
  const revenue = rows.reduce((sum, r) => sum + num(r.revenue_inr), 0);
  const cost = rows.reduce((sum, r) => sum + num(r.total_cost), 0);
  const profit = revenue - cost;
  return {
    orders: rows.length,
    revenue,
    cost,
    profit,
    margin: revenue > 0 ? (profit * 100) / revenue : null,
    lossMaking: rows.filter((r) => num(r.revenue_inr) - num(r.total_cost) < 0).length,
  };
}

/** Is an order still running up cost (nothing invoiced, or its making not yet booked)? Its margin is provisional. */
export const isProvisional = (row) => row.revenue_basis !== 'Invoiced';
