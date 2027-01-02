// Node-only: the range helpers Carton Packing's "Pack as plan" uses (owner, 2026-10-09). The plan matching itself is
// the server's (erp-purchase exportdoc/rules/PlanMatch).
//   npx vitest run src/utils/expDocPlanMatch.test.js
import { describe, test, expect } from 'vitest';
import { rowsToPack, subtractRanges } from './expDocPlanMatch.js';

const plan = (id, from, to, over = {}) => ({
  id, cartonFrom: from, cartonTo: to, packingType: 'SOLID', colorName: 'Navy', sizeQty: { M: 10 }, buyerPoNo: 'PO-A', poKey: 'A', ...over,
});

describe('packing to the buyer plan', () => {
  test('Carton Packing fills the planned contents with the buyer numbers', () => {
    let n = 0;
    const out = rowsToPack(plan('p1', 1, 40), [{ from: 21, to: 40 }], () => `t${(n += 1)}`);
    expect(out).toEqual([expect.objectContaining({ id: 't1', cartonFrom: 21, cartonTo: 40, buyerPoNo: 'PO-A', colorName: 'Navy' })]);
  });

  test('subtracting ranges leaves what is not covered', () => {
    expect(subtractRanges([{ from: 1, to: 20 }], [{ from: 5, to: 8 }, { from: 15, to: 30 }]))
      .toEqual([{ from: 1, to: 4 }, { from: 9, to: 14 }]);
  });
});
