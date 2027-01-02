// Parity fixtures for src/utils/expDocValidation.js -> erp-purchase com.avarsh.erp.exportdoc.validation (README.md).
//   npx vitest run --config scripts/expdoc-parity/vitest.config.js
//
// The browser keeps only Carton Packing's own check of one entry (CartonPackingForm): V-02, V-06 and V-07 on the
// entry's rows, without numbering groups, plus makeTargetKey, which keys every finding. The cases here are that
// check. The rest of the catalogue, acknowledgements, and the contexts the browser's packing-list store and invoice
// screens assembled were retired after Export Docs Phase 8: their cases, the RULES catalogue among them, stay in the
// API's frozen expDocValidation.retired.json, which ValidationParityTest replays together with this file.
//
// The entry cases keep clear of three places where the server answers differently on purpose, so both sides agree
// without a pin:
//  - every entry's total gross weight is at least its total net: the server works a list's totals out from its rows
//    when none are given, and its list-level V-07 names the packing list's total (F9);
//  - overlapping ranges are neighbours only, never nested or three-way: the server reports every overlapping pair (F6);
//  - a row V-07 reports always has both carton numbers: the server prints a missing one as ? (F9, F11).
import { test, expect } from 'vitest';
import * as validation from '../../src/utils/expDocValidation.js';
import { PHASE } from '../../src/utils/expDocConstants.js';
import { writeFixtures } from './writeFixtures.js';

const { makeTargetKey, validate } = validation;

const ch = (...codes) => String.fromCharCode(...codes);
const SEP = ch(0x241f); // the PO key separator, as expDocPoKeys.js has it
const K_HAM = `PO-884250${SEP}Hamburg`;

const NAVY = {
  packingType: 'SOLID', colorName: 'Navy', sizeQty: { M: 10, L: 20, XL: 30 },
  netWeightKg: 12.48, grossWeightKg: 13.5, lengthCm: 60, breadthCm: 40, heightCm: 35,
};
const SCARLET_RATIO = {
  packingType: 'RATIO', colorName: 'Flame Scarlet 18-1662 TCX', ratio: { M: 1, L: 2, XL: 2, XXL: 1 }, assortmentsPerCarton: 4,
  netWeightKg: 9.2, grossWeightKg: 10, lengthCm: 60, breadthCm: 40, heightCm: 30,
};

/** Carton Packing's check of one entry's groups (CartonPackingForm): rows only, no numbering groups. */
const entryCtx = (groups) => ({ pl: { sections: [{ key: 'MAIN', rows: groups }] } });

/** A group of one entry as CartonPackingForm sends it: every field there, NAVY's contents unless others are given. */
const group = (id, from, to, contents = NAVY) => ({
  id, packingType: 'SOLID', cartonFrom: from, cartonTo: to, packingCode: null, danNo: null, buyerPoNo: 'PO-884213',
  destination: 'Rotterdam', styleNo: 'ST-2026-0441', colorName: null, articleNos: null, eanBySize: null, sizeQty: null,
  mixedRows: null, ratio: null, assortmentsPerCarton: null, pcsPerMpb: null, mpbPerCarton: null, netWeightKg: null,
  grossWeightKg: null, lengthCm: null, breadthCm: null, heightCm: null, remarks: null, completionFlag: true, ...contents,
});
const weights = (netWeightKg, grossWeightKg) => ({ ...NAVY, netWeightKg, grossWeightKg });

const cases = [];
/** One validate case per phase: `validate/<name>@<phase>`. */
const add = (name, ctx, phases, options = {}) => {
  phases.forEach((phase) => cases.push({ id: `validate/${name}@${phase}`, fn: validate, args: [ctx, { phase, ...options }] }));
};
const { SAVE, SUBMIT, EDIT, INVOICE_APPROVE } = PHASE;
/** CartonPackingForm checks at SAVE, on every change to the cartons. EDIT is recorded too: V-07 does not run there. */
const ENTRY = [EDIT, SAVE];

// ─── Carton Packing's own check of one entry ──────────────────────────────────────
add('carton-packing/clean', entryCtx([group('g1', 1, 47), group('g2', 48, 57, SCARLET_RATIO)]), [SAVE]);
add('carton-packing/overlap-and-missing-range', entryCtx([
  group('g1', 1, 10), group('g2', 5, 12), group('g3', null, 15), group('g4', 20, 25, { sizeQty: {} }),
]), [EDIT, SAVE]);

// ─── V-02: each range against the one before it, in carton order ─────────────────
add('entry/v02/overlap-rows-out-of-order', entryCtx([group('b', 30, 40), group('a', 1, 10), group('c', 35, 50)]), ENTRY);
add('entry/v02/chain-of-three', entryCtx([group('a', 1, 10), group('b', 5, 12), group('c', 11, 15)]), ENTRY);
add('entry/v02/one-carton-shared', entryCtx([group('a', 1, 10), group('b', 10, 20)]), ENTRY);
add('entry/v02/same-range-twice', entryCtx([group('a', 21, 30), group('b', 21, 30)]), ENTRY);

// ─── V-06: what no carton can hold ────────────────────────────────────────────────
add('entry/v06/incomplete-ranges', entryCtx([group('a', 1, 10), group('b', null, 15), group('c', 20, null), group('d', 0, 5)]), ENTRY);
add('entry/v06/to-before-from', entryCtx([group('a', 1, 10), group('b', 30, 25)]), ENTRY);
add('entry/v06/no-pieces', entryCtx([
  group('a', 1, 10, { ...NAVY, sizeQty: { M: 0, L: 0 } }), group('b', 11, 20, { ...NAVY, sizeQty: null }),
]), ENTRY);
add('entry/v06/ratio-without-assortments', entryCtx([group('a', 1, 10, { ...SCARLET_RATIO, assortmentsPerCarton: null })]), ENTRY);
add('entry/v06/mpb-without-mpb-per-carton', entryCtx([group('a', 1, 10, {
  ...NAVY, packingType: 'MPB', sizeQty: null, ratio: { M: 2, L: 2, XL: 2 }, pcsPerMpb: 6, mpbPerCarton: null,
})]), ENTRY);
add('entry/v06/negative-and-fractional-sizes', entryCtx([group('a', 1, 10, { ...NAVY, sizeQty: { M: 10, L: -2, XL: 2.5 } })]), ENTRY);

// ─── V-07: a row's gross below its net warns at SAVE; a missing weight is not compared ───
add('entry/v07/gross-below-net', entryCtx([group('a', 1, 10, weights(12.48, 12)), group('b', 11, 20, weights(10, 13.5))]), ENTRY);
add('entry/v07/missing-or-equal-weights', entryCtx([
  group('a', 1, 10, weights(12.48, null)), group('b', 11, 20, weights(null, 20)), group('c', 21, 30, weights(13.5, 13.5)),
]), ENTRY);

// ─── All three rules at once, in the catalogue's order, and validate's defaults ───
const ALL_THREE = entryCtx([group('a', 1, 10), group('b', 8, 12, weights(12.48, 12)), group('c', 13, null)]);
add('entry/all-three-rules', ALL_THREE, ENTRY);
cases.push(
  { id: 'validate/entry/no-options-is-save', fn: validate, args: [ALL_THREE] },
  { id: 'validate/entry/null-phase-runs-nothing', fn: validate, args: [ALL_THREE, { phase: null }] },
  { id: 'validate/defaults/empty-context', fn: validate, args: [{}, { phase: SUBMIT }] },
  { id: 'validate/defaults/empty-invoice-context', fn: validate, args: [{ invoice: {} }, { phase: INVOICE_APPROVE }] },
);

// ─── makeTargetKey ────────────────────────────────────────────────────────────────
const T = (type, id, label = null) => ({ type, id, label });
const KEY_CASES = [
  ['sorted', ['V-02', [T('ROW', '101:48-57'), T('ROW', '101:1-47')]]],
  ['one-number', ['V-03', [T('PL', 7, 'PKL/26-27/1007')]]],
  ['none', ['V-01', []]],
  ['left-out', ['V-01']],
  ['fraction-and-big-numbers', ['V-13', [T('PACKING_LIST', 7.5), T('PACKING_LIST', 1e21), T('PACKING_LIST', 123456789012345680000)]]],
  ['null-and-boolean-ids', ['V-12', [T('INVOICE_LINE', null), T('INVOICE_FIELD', true)]]],
  ['code-unit-order', ['V-02', [T('ROW', 'b'), T('ROW', 'B'), T('ROW', 'a10'), T('ROW', 'a9'), T('ROW', ch(0xe9)), T('ROW', '_')]]],
  ['type-before-id', ['V-12', [T('ROW', 'a'), T('DOC_FIELD', 'pl.plDate'), T('INVOICE_LINE', 2)]]],
  ['po-key-separator', ['V-20', [T('BLOCK', `1042|${K_HAM}`, 'SG/26-27/1042')]]],
  ['repeated-target', ['V-02', [T('ROW', 'a'), T('ROW', 'a')]]],
  // A type left out prints "undefined", which JSON cannot carry to the server; a null type prints "null" on both
  ['null-type', ['V-02', [{ type: null, id: 'a' }]]],
].map(([id, args]) => ({ id: `makeTargetKey/${id}`, fn: makeTargetKey, args }));
KEY_CASES.push({ id: 'makeTargetKey/null-targets-throw', fn: makeTargetKey, args: ['V-02', null], throws: true });

const CASES = [...KEY_CASES, ...cases];

test('validation parity fixtures', () => {
  const { count } = writeFixtures('expDocValidation', CASES, { api: validation });
  expect(count).toBe(CASES.length);
});
