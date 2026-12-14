import { describe, expect, it } from 'vitest';
import { allowanceNote, computePlannedQty } from './productionConstants';

describe('computePlannedQty (order qty plus allowance, rounded up as the server does)', () => {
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
