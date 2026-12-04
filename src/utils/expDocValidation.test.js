// Node-only: Carton Packing's own check of one entry, as CartonPackingForm runs it on every change to the cartons
// (PRD §14). The server runs the whole catalogue (erp-purchase exportdoc/validation).
//   npx vitest run src/utils/expDocValidation.test.js
import { describe, test, expect } from 'vitest';
import { validate } from './expDocValidation.js';
import { PHASE } from './expDocConstants.js';

const entry = (...rows) => ({ pl: { sections: [{ key: 'MAIN', rows }] } });
const group = (id, from, to, over = {}) => ({
  id, cartonFrom: from, cartonTo: to, packingType: 'SOLID', colorName: 'Navy', sizeQty: { M: 10, L: 20 }, ...over,
});

describe("Carton Packing's check of one entry", () => {
  test('V-06: an incomplete or backward range, a carton with no pieces and a missing pack count are errors', () => {
    const { errors, canProceed } = validate(entry(
      group('a', null, 15),
      group('b', 30, 25),
      group('c', 40, 49, { sizeQty: {} }),
      group('d', 50, 59, { packingType: 'RATIO', sizeQty: null, ratio: { M: 1, L: 2 }, assortmentsPerCarton: null }),
    ), { phase: PHASE.SAVE });
    expect(errors.map((f) => [f.code, f.message])).toEqual([
      ['V-06', 'Cartons ?-15: the carton range is incomplete.'],
      ['V-06', 'Cartons 30-25: the "to" carton is before the "from" carton.'],
      ['V-06', 'Cartons 40-49: pieces per carton works out to zero.'],
      ['V-06', 'Cartons 50-59: pieces per carton works out to zero.'],
      ['V-06', 'Cartons 50-59: ratio cartons need assortments per carton.'],
    ]);
    expect(canProceed).toBe(false);
  });

  test('V-06: pieces are whole numbers, never negative', () => {
    const { errors } = validate(entry(group('a', 1, 10, { sizeQty: { M: 10, L: -2, XL: 2.5 } })), { phase: PHASE.EDIT });
    expect(errors.map((f) => f.message)).toEqual([
      'Cartons 1-10: size L has a negative quantity.',
      'Cartons 1-10: size XL has a fractional quantity; pieces must be whole numbers.',
    ]);
  });

  test('V-07 warns at the SAVE phase, never at EDIT, when a carton weighs less gross than net, and does not block', () => {
    const rows = [group('a', 1, 10, { netWeightKg: 12.48, grossWeightKg: 12 })];
    expect(validate(entry(...rows), { phase: PHASE.EDIT }).findings).toEqual([]);
    const save = validate(entry(...rows), { phase: PHASE.SAVE });
    expect(save.warnings.map((f) => f.message)).toEqual(['Cartons 1-10: gross 12 kg is below net 12.48 kg.']);
    expect(save.canProceed).toBe(true);
  });
});
