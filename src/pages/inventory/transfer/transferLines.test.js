/**
 * A reopened draft's lines carry the ids of the count-sheet rows they came from (U244); the picker's
 * rows carry what was typed and picked, and keep their identity otherwise (U252).
 *   npx vitest run src/pages/inventory/transfer/transferLines.test.js
 */
import { describe, test, expect } from 'vitest';
import { savedLineRowId, pickerRows } from './transferLines';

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

describe('pickerRows', () => {
  const rollA = { rowId: 'F-1', inStockQty: 10 };
  const rollB = { rowId: 'F-2', inStockQty: 20 };
  const rollC = { rowId: 'F-3', inStockQty: 30 };

  test('a row nobody typed in or picked is the same object', () => {
    const rows = pickerRows([rollA, rollB], {}, new Set());
    expect(rows[0]).toBe(rollA);
    expect(rows[1]).toBe(rollB);
  });

  test('a typed quantity and a picked row are carried on the row', () => {
    const rows = pickerRows([rollA, rollB, rollC], { 'F-1': 4 }, new Set(['F-2']));
    expect(rows[0]).toEqual({ ...rollA, pickQty: 4, picked: false });
    expect(rows[1]).toEqual({ ...rollB, pickQty: undefined, picked: true });
    expect(rows[2]).toBe(rollC);
  });

  test('a cleared quantity stays on the row as null, so the input falls back to what is available', () => {
    const [row] = pickerRows([rollA], { 'F-1': null }, new Set());
    expect(row.pickQty).toBeNull();
    expect(row.pickQty ?? row.inStockQty).toBe(10);
  });
});
