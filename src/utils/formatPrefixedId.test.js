// The masked id inputs of the order form (costing id) and the BOM and PO screens (order no).
//   npx vitest run src/utils/formatPrefixedId.test.js
import { describe, expect, test } from 'vitest';
import { formatPrefixedId } from './inputHelpers';

const cst = (raw, prev) => formatPrefixedId(raw, prev, 'CST/');
const sg = (raw, prev) => formatPrefixedId(raw, prev, 'SG/');

describe('formatPrefixedId', () => {
  test('typing digit by digit puts the separators in', () => {
    let value = 'CST/';
    for (const d of '26271070') value = cst(value + d, value);
    expect(value).toBe('CST/26-27/1070');
  });

  test('a filled or pasted id without its prefix keeps every digit', () => {
    expect(cst('26-27/1070', 'CST/')).toBe('CST/26-27/1070');
    expect(sg('26-27/1060', 'SG/26-27/1001')).toBe('SG/26-27/1060');
  });

  test('a full id filled or pasted with its prefix stays as it is', () => {
    expect(cst('CST/26-27/1070', 'CST/')).toBe('CST/26-27/1070');
    expect(cst('CST/CST/26-27/1070', 'CST/')).toBe('CST/26-27/1070');
  });

  test('a digit typed over a selected id starts a new one', () => {
    expect(sg('2', 'SG/26-27/1060')).toBe('SG/2');
  });

  test('backspacing a separator removes the digit before it; emptying keeps the prefix', () => {
    expect(cst('CST/26', 'CST/26-')).toBe('CST/2');
    expect(cst('CST/26-27', 'CST/26-27/')).toBe('CST/26-2');
    expect(cst('CST', 'CST/')).toBe('CST/');
    expect(sg('', 'SG/2')).toBe('SG/');
  });
});
