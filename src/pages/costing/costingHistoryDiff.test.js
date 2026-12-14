import { describe, it, expect } from 'vitest';
import { ROW_SECTIONS, computeRowDiff, countChanges } from './costingHistoryDiff';

const fabric = (id, variantId, extra = {}) => ({ id, variantId, fabricType: `F${variantId}`, description: '', consumption: 1.2, uomSymbol: 'MTR', fabricPrice: 300, netCost: 360, ...extra });

describe('computeRowDiff', () => {
  it('finds no change when a save re-creates the same rows under new ids', () => {
    const prev = [fabric(11, 1), fabric(12, 2), fabric(13, 3)];
    const curr = [fabric(21, 1), fabric(22, 2), fabric(23, 3)];
    const d = computeRowDiff(prev, curr, ROW_SECTIONS.fabric);
    expect(d.hasChanges).toBe(false);
    expect(d.changeCount).toBe(0);
  });

  it('reports removed and added rows as such', () => {
    const d = computeRowDiff([fabric(11, 1), fabric(12, 2)], [fabric(21, 1), fabric(22, 3)], ROW_SECTIONS.fabric);
    expect(d.removed.map((r) => r.variantId)).toEqual([2]);
    expect(d.added.map((r) => r.variantId)).toEqual([3]);
    expect(d.changeCount).toBe(2);
  });

  it('compares each row with its own earlier self, UOM included', () => {
    const d = computeRowDiff([fabric(11, 1), fabric(12, 2)], [fabric(21, 1), fabric(22, 2, { uomSymbol: 'YDS', fabricPrice: 280 })], ROW_SECTIONS.fabric);
    const modified = d.matched.filter((m) => m.changedFields.length);
    expect(modified).toHaveLength(1);
    expect(modified[0].curr.variantId).toBe(2);
    expect(modified[0].changedFields).toEqual(['uomSymbol', 'fabricPrice']);
  });

  it('tells repeated rows apart by their order', () => {
    const prev = [fabric(1, 5, { sizes: 'S' }), fabric(2, 5, { sizes: 'S' })];
    const curr = [fabric(3, 5, { sizes: 'S' }), fabric(4, 5, { sizes: 'S', consumption: 1.4 })];
    const d = computeRowDiff(prev, curr, ROW_SECTIONS.fabric);
    expect(d.matched.map((m) => m.key)).toEqual(['v5|s', 'v5|s#2']);
    expect(d.changeCount).toBe(1);
  });
});

describe('countChanges (the version badge)', () => {
  it('is zero for a sheet submitted and approved unchanged', () => {
    const snap = (base) => ({ costingId: 'CST/1', fabricRows: [fabric(base + 1, 1), fabric(base + 2, 2), fabric(base + 3, 3)], manufacturingRows: [{ id: base + 9, processId: 4, process: 'Stitching', cost: 20 }] });
    expect(countChanges(snap(10), snap(20), [{ key: 'costingId', type: 'text' }], [])).toBe(0);
  });
});
