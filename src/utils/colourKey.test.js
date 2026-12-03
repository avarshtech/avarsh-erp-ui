// Node-only: the key two colour names are matched on: a Pantone code, a PMS number, or the name in lower case with
// its spaces collapsed.
//   npx vitest run src/utils/colourKey.test.js
import { describe, test, expect } from 'vitest';
import { colourKey } from './colourKey';
// Export Docs Phase 8, step D only: the function this one replaces. E deletes this import, and the comparison below,
// with expDocMockCommon.
import { colourKey as replacedColourKey } from '../services/expdoc/expDocMockCommon';

const CASES = [
  // A Pantone code wins, wherever it sits in the name
  ['Classic Blue 19-4052', '19-4052'],
  ['19-4052', '19-4052'],
  ['Flame Scarlet 18-1662 TCX', '18-1662'],
  // Else a PMS number, in any case and spacing
  ['PMS 286', 'pms286'],
  ['Navy pms286c', 'pms286'],
  // Else the name, in lower case with its spaces collapsed
  ['  Dusty   Rose ', 'dusty rose'],
  ['NAVY', 'navy'],
  ['Dusty\tRose', 'dusty rose'],
  // No name, no key
  ['', ''],
  ['   ', ''],
  [null, ''],
  [undefined, ''],
];

describe('colourKey', () => {
  test.each(CASES)('%j → %j', (name, key) => {
    expect(colourKey(name)).toBe(key);
  });

  test('two spellings of one colour share a key; two colours do not', () => {
    expect(colourKey('Classic Blue 19-4052')).toBe(colourKey('19-4052 TCX'));
    expect(colourKey('Navy')).not.toBe(colourKey('Navy Blue'));
  });
});

describe('Export Docs Phase 8, step D only (E deletes this with expDocMockCommon)', () => {
  test.each(CASES)('%j: the key the function it replaces gives', (name) => {
    expect(colourKey(name)).toBe(replacedColourKey(name));
  });
});
