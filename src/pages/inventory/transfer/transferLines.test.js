/**
 * A reopened draft's lines carry the ids of the count-sheet rows they came from (U244).
 *   npx vitest run src/pages/inventory/transfer/transferLines.test.js
 */
import { describe, test, expect } from 'vitest';
import { savedLineRowId } from './transferLines';

describe('savedLineRowId', () => {
  test('a fabric line is its roll', () => {
    expect(savedLineRowId({ lineType: 'FABRIC', fabricStockId: 42, itemId: 7, color: 'Navy' })).toBe('F-42');
  });

  test('an accessories line is its item, size and colour', () => {
    expect(savedLineRowId({ lineType: 'ACCESSORIES', itemId: 7, size: 'M', color: 'Black' })).toBe('A-7-M-Black');
  });

  test('a missing or blank size or colour is written as nothing, as the count sheet writes it', () => {
    expect(savedLineRowId({ lineType: 'ACCESSORIES', itemId: 7, size: null, color: undefined })).toBe('A-7--');
    expect(savedLineRowId({ lineType: 'ACCESSORIES', itemId: 7, size: '', color: '  ' })).toBe('A-7--');
    expect(savedLineRowId({ lineType: 'ACCESSORIES', itemId: 7, size: 'XL', color: '' })).toBe('A-7-XL-');
  });
});
