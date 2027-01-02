// Parity fixtures for src/utils/expDocPlanMatch.js -> erp-purchase PlanMatch (README.md).
//   npx vitest run --config scripts/expdoc-parity/vitest.config.js
//
// The browser keeps the range helpers Carton Packing's "Pack as plan" uses: a buyer's plan for JOMO's PO-884213
// (Rotterdam) in the buyer's carton numbers, the ranges still to pack, and the rows that pack them. The matching
// itself (contentDiff, matchPlan, planChip) was retired after Export Docs Phase 8: its cases, and the rangesText
// cases whose ranges it worked out, stay in the API's frozen expDocPlanMatch.retired.json.
import { test, expect } from 'vitest';
import * as planMatch from '../../src/utils/expDocPlanMatch.js';
import { writeFixtures } from './writeFixtures.js';

const { subtractRanges, rangesText } = planMatch;

// The browser's rowsToPack takes an id generator; a function is not data, so a fixture passes the prefix of a
// counter ("t" gives t1, t2 ...) and this adapter builds it before the real call. The Java test builds the same.
const rowsToPack = function rowsToPack(planRow, ranges, idPrefix) {
  let n = 0;
  return planMatch.rowsToPack(planRow, ranges, () => `${idPrefix}${(n += 1)}`);
};
const API = { ...planMatch, rowsToPack };

const SEP = String.fromCharCode(0x241f); // the PO key separator, as expDocPoKeys.js has it
const K_RTM = `PO-884213${SEP}Rotterdam`;

const NAVY = { packingType: 'SOLID', colorName: 'Navy', sizeQty: { M: 10, L: 20, XL: 30 } };
const MIXED = {
  packingType: 'MIXED', colorName: null,
  mixedRows: [{ colorName: 'Navy', sizeQty: { M: 5, L: 5 } }, { colorName: 'Flame Scarlet 18-1662 TCX', sizeQty: { M: 3, L: 2 } }],
};

/** A row of the buyer's plan, as expDocPlPlan.applyPlan keeps it. */
const plan = (id, from, to, contents = NAVY, extra = {}) => ({
  id, sectionKey: 'MAIN', ...contents, cartonFrom: from, cartonTo: to, buyerPoNo: 'PO-884213', destination: 'Rotterdam',
  danNo: null, netWeightKg: 12.48, grossWeightKg: 13.5, lengthCm: 60, breadthCm: 40, heightCm: 35, poKey: K_RTM, notShipping: null,
  ...extra,
});
const NOT_SHIPPING = { notShipping: { reason: 'Buyer cut the PO by 20 cartons' } };

/** A row of the packing list, numbered as it prints. */
const packed = (id, from, to, contents = NAVY, extra = {}) => ({
  id, sectionKey: 'MAIN', ...contents, cartonFrom: from, cartonTo: to, ownFrom: from, ownTo: to, numberGroup: 'list',
  orderId: 1042, orderNo: 'SG/26-27/1042', poKey: K_RTM, buyerPoNo: 'PO-884213', destination: 'Rotterdam', styleNo: 'ST-2026-0441',
  sourceEntryId: 101, sourceEntryNo: 'CPK/26-27/101', packingDate: '2026-10-01', completionFlag: true, ...extra,
});

// ─── subtractRanges ───────────────────────────────────────────────────────────────
const r = (from, to) => ({ from, to });
const SUBTRACT_CASES = [
  ['two-cuts', [[r(1, 20)], [r(5, 8), r(15, 30)]]],
  ['nothing-cut', [[r(1, 20)], []]],
  ['all-cut', [[r(1, 20)], [r(1, 20)]]],
  ['cut-wider', [[r(5, 10)], [r(1, 30)]]],
  ['touching-is-not-cut', [[r(1, 10)], [r(11, 20)]]],
  ['first-carton', [[r(1, 10)], [r(1, 1)]]],
  ['last-carton', [[r(1, 10)], [r(10, 10)]]],
  ['middle-carton', [[r(1, 10)], [r(5, 5)]]],
  ['unsorted-overlapping-sides-merged', [[r(10, 20), r(1, 12), r(30, 35)], [r(33, 40), r(2, 3), r(3, 4)]]],
  ['several-ranges-several-cuts', [[r(1, 10), r(20, 30), r(40, 50)], [r(5, 25), r(45, 45)]]],
  ['unsound-ranges-left-out', [[r(1, 10), r(9, 4), { from: null, to: 5 }, null], [r(3, 3), r(8, 2), { from: 6 }]]],
  ['row-ranges-lose-their-rows', [[{ from: 1, to: 10, rowId: 'a', row: packed('a', 1, 10) }], [{ from: 4, to: 6, rowId: 'b', row: packed('b', 4, 6) }]]],
  ['below-one-kept', [[r(-3, 2)], [r(0, 0)]]],
  ['near-int-max', [[r(2147483600, 2147483647)], [r(2147483647, 2147483647), r(2147483600, 2147483600)]]],
  ['null-a', [null, [r(1, 2)]]],
  ['null-b', [[r(4, 6), r(1, 2)], null]],
].map(([id, args]) => ({ id: `subtractRanges/${id}`, fn: subtractRanges, args }));

// ─── rowsToPack ───────────────────────────────────────────────────────────────────
const TO_PACK_CASES = [
  ['one-range', [plan('p1', 1, 40), [r(21, 40)], 't']],
  ['ids-in-range-order', [plan('p1', 1, 40), [r(1, 5), r(8, 8), r(20, 30)], 'pack-']],
  ['no-ranges', [plan('p1', 1, 40), [], 't']],
  ['not-shipping-and-po-key-not-carried', [plan('p4', 61, 80, NAVY, NOT_SHIPPING), [r(61, 80)], 'n']],
  ['mixed-plan-row', [plan('p3', 48, 60, MIXED, { articleNos: { M: 'ART-1', L: 'ART-2' } }), [r(56, 60)], 'm']],
  ['ranges-as-given', [plan('p1', 1, 40), [r(30, 21), r(5, 5), r(1, 10), r(1, 10)], 'g']],
  ['complete-plan-row-is-not-complete', [plan('p1', 1, 40, NAVY, { completionFlag: true, remarks: 'as per buyer PL' }), [r(1, 2)], 'c']],
  ['null-plan-row-gives-bare-rows', [null, [r(1, 2)], 'x']],
  ['null-id-prefix', [plan('p1', 1, 40), [r(1, 2)], null]],
].map(([id, args]) => ({ id: `rowsToPack/${id}`, fn: rowsToPack, args }));
TO_PACK_CASES.push({ id: 'rowsToPack/null-ranges-throws', fn: rowsToPack, args: [plan('p1', 1, 40), null, 't'], throws: true });

// ─── rangesText ───────────────────────────────────────────────────────────────────
const TEXT_CASES = [
  ['unsorted-overlapping', [[r(60, 63), r(1, 47), r(40, 50), r(52, 52)]]],
  ['single-carton', [[r(7, 7)]]],
  ['empty', [[]]],
  ['null', [null]],
].map(([id, args]) => ({ id: `rangesText/${id}`, fn: rangesText, args }));

const CASES = [...SUBTRACT_CASES, ...TO_PACK_CASES, ...TEXT_CASES];

test('expDocPlanMatch parity fixtures', () => {
  const { count } = writeFixtures('expDocPlanMatch', CASES, { api: API });
  expect(count).toBe(CASES.length);
});
