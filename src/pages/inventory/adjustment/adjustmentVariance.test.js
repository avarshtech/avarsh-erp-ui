/**
 * Stock adjustment variance per unit.
 *   npx vitest run src/pages/inventory/adjustment/adjustmentVariance.test.js
 */
import { describe, test, expect } from 'vitest';
import { varianceByUnit, absVarianceByUnit } from './adjustmentVariance';

describe('varianceByUnit', () => {
  test('adds each unit on its own instead of mixing pcs and m', () => {
    const adj = {
      totalVarianceQty: -30, uom: 'pcs',
      items: [
        { uom: 'pcs', variance: -50 },
        { uom: 'm', variance: 20 },
        { uom: 'pcs', variance: 5 },
      ],
    };
    expect(varianceByUnit(adj)).toEqual([{ uom: 'pcs', qty: -45 }, { uom: 'm', qty: 20 }]);
  });

  test('a line without a unit takes the adjustment unit', () => {
    expect(varianceByUnit({ uom: 'kg', items: [{ variance: '1.5' }, { uom: 'kg', variance: 2 }] }))
      .toEqual([{ uom: 'kg', qty: 3.5 }]);
  });

  test('without lines it falls back to the stored total', () => {
    expect(varianceByUnit({ totalVarianceQty: -12, uom: 'm' })).toEqual([{ uom: 'm', qty: -12 }]);
    expect(varianceByUnit({})).toEqual([]);
    expect(varianceByUnit(null)).toEqual([]);
  });
});

describe('absVarianceByUnit', () => {
  test('adds the unsigned net variance of each adjustment per unit', () => {
    const list = [
      { items: [{ uom: 'pcs', variance: -50 }, { uom: 'm', variance: 20 }] },
      { items: [{ uom: 'pcs', variance: 10 }] },
      { totalVarianceQty: -4, uom: 'kg', items: [] },
    ];
    expect(absVarianceByUnit(list)).toEqual([
      { uom: 'pcs', qty: 60 },
      { uom: 'm', qty: 20 },
      { uom: 'kg', qty: 4 },
    ]);
  });

  test('nothing to add gives no units', () => {
    expect(absVarianceByUnit([])).toEqual([]);
  });
});
