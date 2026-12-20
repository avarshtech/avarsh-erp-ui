import { describe, expect, test } from 'vitest';
import { buyerIdsOf, fromFormValues, toFormValues } from './woDocSettingsModel';

describe('work order document settings model', () => {
  test('maps become rows and back, dropping blank rows', () => {
    const form = toFormValues({ fabricAllowanceByRole: { 'Main fabric': 3 }, ruleSeverities: { 'VAL-20': 'OFF' } });
    expect(form.fabricAllowanceByRole).toEqual([{ key: 'Main fabric', pct: 3 }]);
    expect(form.trimAllowanceByClassification).toEqual([]);

    const back = fromFormValues({
      ...form,
      fabricAllowanceByRole: [...form.fabricAllowanceByRole, { key: '', pct: 2 }, { key: 'Lining', pct: null }],
      ruleSeverities: { 'VAL-20': 'OFF', 'VAL-21': undefined },
      quantityBasis: 'PRODUCTION',
    });
    expect(back.fabricAllowanceByRole).toEqual({ 'Main fabric': 3 });
    expect(back.trimAllowanceByClassification).toEqual({});
    expect(back.ruleSeverities).toEqual({ 'VAL-20': 'OFF' });
    expect(back.quantityBasis).toBe('PRODUCTION');
  });

  test('a buyer override sends blanks as null so the company value carries through', () => {
    const back = fromFormValues({
      quantityBasis: undefined, cellLayout: 'LARGE', checkStep: false, bomConsumptionRoles: [],
      fabricAllowanceByRole: [], ruleSeverities: {}, preparedLabel: '  ',
    }, { buyer: true });
    expect(back).toEqual({
      quantityBasis: null, cellLayout: 'LARGE', checkStep: false, bomConsumptionRoles: null,
      fabricAllowanceByRole: null, trimAllowanceByClassification: null, ruleSeverities: null, preparedLabel: null,
    });
  });

  test('buyer ids come from the BUYER: scope keys', () => {
    expect(buyerIdsOf({ DEFAULT: {}, 'BUYER:12': {}, 'BUYER:x': {}, 'BUYER:3': {} })).toEqual([12, 3]);
  });
});
