import { describe, it, expect } from 'vitest';
import { mergeBomPoLines } from './poBomLines';

const fresh = (lineId, extra = {}) => ({
  key: `f${lineId}`, itemId: 7, variantId: 70 + lineId, uom: 'KG', qty: '100', _bomQty: '100',
  unitPrice: '', gstPercent: 0, amount: 0, description: 'Fabric', processingStages: null,
  bomLineSources: [{ bomId: 1, lineId }], _fromBom: true, ...extra,
});

describe('mergeBomPoLines (re-opening Select BOM Lines)', () => {
  it('keeps what was typed on lines still ticked, adds new ones and drops unticked ones', () => {
    const prev = [
      { ...fresh(1), id: 501, key: 'a', qty: '90', unitPrice: '250', gstPercent: 5, amount: 23625, description: 'Body fabric', processingStages: [{ stage: 'DYEING' }] },
      { ...fresh(2), id: 502, key: 'b', unitPrice: '40', gstPercent: 12 },
    ];
    const merged = mergeBomPoLines(prev, [fresh(1, { _bomQty: '110', qty: '110' }), fresh(3)], false);
    expect(merged).toHaveLength(2);
    expect(merged[0]).toMatchObject({ id: 501, key: 'a', qty: '90', unitPrice: '250', gstPercent: 5, description: 'Body fabric', _bomQty: '110' });
    expect(merged[0].processingStages).toEqual([{ stage: 'DYEING' }]);
    expect(merged[0].amount).toBe(23625);
    expect(merged[1]).toMatchObject({ key: 'f3', unitPrice: '' });
    expect(merged[1].id).toBeUndefined();
  });

  it('tells apart the size variants a per-size BOM line is split into', () => {
    const prev = [{ ...fresh(1, { variantId: 81 }), id: 1, unitPrice: '10' }, { ...fresh(1, { variantId: 82 }), id: 2, unitPrice: '11' }];
    const merged = mergeBomPoLines(prev, [fresh(1, { variantId: 82 }), fresh(1, { variantId: 81 })], false);
    expect(merged.map((l) => [l.variantId, l.id, l.unitPrice])).toEqual([[82, 2, '11'], [81, 1, '10']]);
  });

  it('a merged Combined line keeps its price; a change of sources brings the new BOM total', () => {
    const prev = [{ ...fresh(1), id: 9, qty: '95', unitPrice: '30', gstPercent: 5 }];
    const same = mergeBomPoLines(prev, [fresh(1, { variantId: 71 })], true);
    expect(same[0]).toMatchObject({ id: 9, qty: '95', unitPrice: '30' });
    const widened = mergeBomPoLines(prev, [fresh(1, { variantId: 71, qty: '160', _bomQty: '160', bomLineSources: [{ bomId: 1, lineId: 1 }, { bomId: 2, lineId: 4 }] })], true);
    expect(widened[0]).toMatchObject({ id: 9, qty: '160', unitPrice: '30', amount: 5040 });
    expect(widened[0].bomLineSources).toHaveLength(2);
  });
});
