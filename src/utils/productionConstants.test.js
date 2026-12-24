import { describe, expect, it } from 'vitest';
import { allowanceNote, computePlannedQty, isOverAuthorized, orderPlannedTotal, planAllowance } from './productionConstants';
import vectors from './allowance-plan-vectors.json';

describe('planAllowance (rounded up once per colour, as the server does)', () => {
  // The same file as the API's src/test/resources/production/allowance-plan-vectors.json
  it.each(vectors)('$name', ({ allowancePercent, rows }) => {
    expect(planAllowance(rows, allowancePercent)).toEqual(rows.map((r) => r.planned));
  });

  it('plans each row at its own allowance when none is given', () => {
    const rows = [{ color: 'Navy', orderQty: 50, allowancePercent: 5 }, { color: 'Navy', orderQty: 50, allowancePercent: 3 }];
    // 52.5 and 51.5: 104 pieces for the colour, and the first of two equal fractions takes the odd one
    expect(planAllowance(rows)).toEqual([53, 51]);
  });

  it('never plans a size below its order, nor a colour above its own rounding', () => {
    for (let pct = 0; pct <= 50; pct += 0.5) {
      const rows = [17, 50, 100, 3, 0, 241].map((orderQty) => ({ color: 'Navy', orderQty }));
      const planned = planAllowance(rows, pct);
      planned.forEach((qty, i) => {
        expect(qty).toBeGreaterThanOrEqual(rows[i].orderQty);
        expect(qty).toBeLessThanOrEqual(computePlannedQty(rows[i].orderQty, pct));
      });
      expect(planned.reduce((t, q) => t + q, 0)).toBe(computePlannedQty(411, pct));
    }
  });
});

describe('computePlannedQty (one cell\'s order qty plus allowance, rounded up as the server does)', () => {
  it('adds no piece where binary floats would (10% of 100, 90 and 200)', () => {
    expect(computePlannedQty(100, 10)).toBe(110);
    expect(computePlannedQty(90, 10)).toBe(99);
    expect(computePlannedQty(200, 10)).toBe(220);
  });

  it('rounds a part piece up', () => {
    expect(computePlannedQty(3, 2.5)).toBe(4);
    expect(computePlannedQty(1000, 3)).toBe(1030);
    expect(computePlannedQty(1001, 3)).toBe(1032);
  });

  it('handles decimal allowances without drift', () => {
    expect(computePlannedQty(1000, 3.3)).toBe(1033);
    expect(computePlannedQty(1000, 0.1)).toBe(1001);
    expect(computePlannedQty(700, 7)).toBe(749);
  });

  it('treats a blank allowance or quantity as zero', () => {
    expect(computePlannedQty(500, null)).toBe(500);
    expect(computePlannedQty(undefined, 5)).toBe(0);
  });
});

describe('allowanceNote (an edited PO whose allowance is not the order default)', () => {
  it('states both allowances and claims no change', () => {
    const note = allowanceNote({ stored: 5, live: 3 });
    expect(note).toContain("This PO's allowance is 5%");
    expect(note).toContain("the order's default is now 3%");
    expect(note).not.toMatch(/changed from/);
  });

  it('reads a blank order default as 0%', () => {
    expect(allowanceNote({ stored: 2, live: null })).toContain("the order's default is now 0%");
  });
});

describe('over-authorization (U146: planned quantities against the order planned with allowance)', () => {
  const items = [{ orderQty: 600, allowancePercent: 3 }, { orderQty: 400, allowancePercent: 3 }];

  it('plans the order row by row at the given allowance, else each row\'s own', () => {
    expect(orderPlannedTotal(items, 5)).toBe(630 + 420);
    expect(orderPlannedTotal(items)).toBe(618 + 412);
    expect(orderPlannedTotal([], 3)).toBeNull();
    expect(orderPlannedTotal(undefined, 3)).toBeNull();
  });

  it('does not flag a full-order PO planned with the allowance', () => {
    const coverage = { orderQty: 1000, authorizedQty: 0 };
    expect(isOverAuthorized(coverage, 1030, orderPlannedTotal(items, 3))).toBe(false);
    expect(isOverAuthorized(coverage, 1031, orderPlannedTotal(items, 3))).toBe(true);
  });

  it('counts the sibling POs and falls back to the order quantity when the rows are unknown', () => {
    expect(isOverAuthorized({ orderQty: 1000, authorizedQty: 618 }, 413, 1030)).toBe(true);
    expect(isOverAuthorized({ orderQty: 1000, authorizedQty: 0 }, 1030, null)).toBe(true);
    expect(isOverAuthorized(null, 5000, null)).toBe(false);
  });
});
