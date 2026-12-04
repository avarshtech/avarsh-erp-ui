// Parity fixtures for src/utils/expDocPlNumbering.js -> erp-purchase PlNumbering (README.md).
//   npx vitest run --config scripts/expdoc-parity/vitest.config.js
//
// The browser keeps only the rows of a list by numbering group, for Carton Packing's own check. The numbering
// itself (printedRows and its helpers) was retired after Export Docs Phase 8: its cases, and the rowsByGroup cases
// whose rows it printed, stay in the API's frozen expDocPlNumbering.retired.json. Fixed data: nothing depends on
// today's date.
import { test, expect } from 'vitest';
import * as numbering from '../../src/utils/expDocPlNumbering.js';
import { writeFixtures } from './writeFixtures.js';

const { rowsByGroup } = numbering;

// A lean row: only what the grouping reads, plus an id
const lean = (id, orderId, poKey, cartonFrom, cartonTo, sourceEntryId, packingDate, extra = {}) => ({
  id, orderId, poKey, cartonFrom, cartonTo, sourceEntryId, packingDate, packingType: 'SOLID', sizeQty: { M: 10 }, ...extra,
});

const UNGROUPED = [lean('u2', 1, 'A', 30, 31, 1, null), lean('u1', 1, 'A', 1, 4, 1, null), { ...lean('g', 1, 'A', 5, 6, 1, null), numberGroup: 'po:PO-A' }];
const NO_START = [{ id: 'a', numberGroup: 'po:X', cartonFrom: 5, cartonTo: 6 }, { id: 'b', numberGroup: 'po:X', cartonFrom: null, cartonTo: 3 }, { id: 'c', numberGroup: 'po:X', cartonFrom: 0, cartonTo: 0 }];

const CASES = [
  ...[
    ['rows-without-a-group', [UNGROUPED]],
    ['missing-start-sorts-as-zero', [NO_START]],
    ['empty', [[]]],
    ['null', [null]],
  ].map(([id, args]) => ({ id: `rowsByGroup/${id}`, fn: rowsByGroup, args })),
  { id: 'rowsByGroup/null-row-throws', fn: rowsByGroup, args: [[null]], throws: true },
];

test('expDocPlNumbering parity fixtures', () => {
  const { count } = writeFixtures('expDocPlNumbering', CASES, { api: numbering });
  expect(count).toBe(CASES.length);
});
