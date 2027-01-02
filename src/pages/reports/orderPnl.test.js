import { describe, expect, it } from 'vitest';
import { COST_HEADS, isProvisional, statementOf, totalsOf } from './orderPnl';

const row = {
  revenue_inr: 100000, fabric_cost: 40000, trims_cost: 5000, other_material_cost: 1000, cutting_cost: 2000,
  sewing_cost: 8000, finishing_cost: 1500, job_work_cost: 0, overhead_cost: 4000, commission_cost: 3000,
  total_cost: 64500, profit_inr: 35500, margin_pct: 35.5, planned_margin_pct: 12, revenue_basis: 'Invoiced',
};

describe('order P&L statement', () => {
  it('lists every cost head in order, each with its share of revenue', () => {
    const s = statementOf(row);
    expect(s.lines.map((l) => l.key)).toEqual(COST_HEADS.map(([key]) => key));
    expect(s.lines[0]).toMatchObject({ label: 'Fabric', group: 'Materials', amount: 40000, share: 40 });
    expect(s).toMatchObject({ revenue: 100000, totalCost: 64500, profit: 35500, margin: 35.5, plannedMargin: 12 });
  });

  it('works out the profit and margin when the report leaves them out, and a loss is negative', () => {
    const s = statementOf({ revenue_inr: 50000, total_cost: 60000 });
    expect(s.profit).toBe(-10000);
    expect(s.margin).toBe(-20);
    expect(s.plannedMargin).toBeNull();
  });

  it('has no shares without revenue', () => {
    expect(statementOf({ revenue_inr: 0, fabric_cost: 10, total_cost: 10 }).lines[0].share).toBeNull();
  });
});

describe('order P&L totals', () => {
  it('adds the orders up, margin on the total, and counts the loss-makers', () => {
    const t = totalsOf([row, { revenue_inr: 50000, total_cost: 60000 }]);
    expect(t).toMatchObject({ orders: 2, revenue: 150000, cost: 124500, profit: 25500, lossMaking: 1 });
    expect(t.margin).toBeCloseTo(17, 0);
  });

  it('is empty-safe', () => {
    expect(totalsOf([])).toMatchObject({ orders: 0, revenue: 0, cost: 0, profit: 0, margin: null, lossMaking: 0 });
  });

  it('calls an order provisional until it is invoiced', () => {
    expect(isProvisional(row)).toBe(false);
    expect(isProvisional({ revenue_basis: 'Order value (not invoiced)' })).toBe(true);
  });
});
