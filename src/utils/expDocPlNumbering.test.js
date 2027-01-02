// Node-only: carton numbers are unique only inside a numbering group (owner, 2026-10-09/10). The server numbers the
// cartons (erp-purchase exportdoc/rules/PlNumbering); the browser groups the rows it is given.
//   npx vitest run src/utils/expDocPlNumbering.test.js
import { describe, test, expect } from 'vitest';
import { rowsByGroup } from './expDocPlNumbering.js';
import { validate } from './expDocValidation.js';
import { PHASE } from './expDocConstants.js';

// A row as a packing list holds it: the entry's own numbers, its order and buyer PO
const row = (id, orderId, poKey, buyerPoNo, from, to, entryId, packingDate) => ({
  id, orderId, poKey, buyerPoNo, cartonFrom: from, cartonTo: to, sourceEntryId: entryId, packingDate,
  packingType: 'SOLID', sizeQty: { M: 10 },
});

describe('the carton-number rules run per numbering group', () => {
  const pl = (rows) => ({ id: 1, plNo: 'PKL/1', sections: [{ key: 'MAIN', rows }] });
  const v02 = (rows) => validate({ pl: pl(rows) }, { phase: PHASE.SAVE }).findings.filter((f) => f.code === 'V-02');

  test('rows by numbering group, each in carton order; rows without a group are one group', () => {
    const groups = rowsByGroup([
      { id: 'b', numberGroup: 'po:PO-A', cartonFrom: 11 }, { id: 'x', cartonFrom: 3 }, { id: 'a', numberGroup: 'po:PO-A', cartonFrom: 1 },
    ]);
    expect([...groups].map(([group, rows]) => [group, rows.map((r) => r.id)])).toEqual([['po:PO-A', ['a', 'b']], ['_', ['x']]]);
  });

  test('V-02: two POs that both start at 1 do not overlap; two rows of one PO do', () => {
    // Rows as the server numbers them under "Restart for each buyer PO": each PO is a group of its own
    const a = { ...row('a', 1, 'A', 'PO-A', 1, 10, 10, '2026-10-01'), numberGroup: 'po:PO-A' };
    const b = { ...row('b', 1, 'B', 'PO-B', 1, 10, 11, '2026-10-01'), numberGroup: 'po:PO-B' };
    expect(v02([a, b])).toHaveLength(0);
    expect(v02([a, { ...a, id: 'a2', cartonFrom: 5, cartonTo: 12 }])).toHaveLength(1);
    // Carton Packing's own check of one entry (no groups) still sees a clash
    const entryRows = [row('x', 1, null, null, 1, 10, 10), row('y', 1, null, null, 5, 12, 10)];
    expect(v02(entryRows)).toHaveLength(1);
  });
});
