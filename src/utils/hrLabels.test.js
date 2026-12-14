// HR label helpers.
//   npx vitest run src/utils/hrLabels.test.js
import { describe, test, expect } from 'vitest';
import { maskIdentifier } from './hrLabels';

describe('maskIdentifier', () => {
  test('keeps only the last four characters', () => {
    expect(maskIdentifier('123456789012')).toBe('XXXX-XXXX-9012'); // Aadhaar
    expect(maskIdentifier('ABCDE1234F')).toBe('XXXX-XXXX-234F'); // PAN
    expect(maskIdentifier('000123456789')).toBe('XXXX-XXXX-6789'); // account number
    expect(maskIdentifier(98765432101)).toBe('XXXX-XXXX-2101');
    expect(maskIdentifier('  50100123456  ')).toBe('XXXX-XXXX-3456');
  });

  test('a short value reveals nothing', () => {
    expect(maskIdentifier('1234')).toBe('XXXX');
    expect(maskIdentifier('7')).toBe('XXXX');
  });

  test('blank stays blank, so the caller placeholder shows', () => {
    expect(maskIdentifier(null)).toBeNull();
    expect(maskIdentifier(undefined)).toBeUndefined();
    expect(maskIdentifier('')).toBe('');
    expect(maskIdentifier('   ')).toBe('');
  });

  test('a value already masked comes out the same', () => {
    expect(maskIdentifier('XXXX-XXXX-9012')).toBe('XXXX-XXXX-9012');
  });
});
