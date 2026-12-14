import { describe, expect, it } from 'vitest';
import { incompleteRowMessage, rowComplete, rowEntered } from './incompleteRows';

const FIELDS = [
  { key: 'size', label: 'size' },
  { key: 'serialNo', label: 'serial', optional: true },
  { key: 'partId', label: 'part' },
  { key: 'reason', label: 'damage reason' },
  { key: 'pieces', label: 'pieces', filled: (v) => Number(v) > 0 },
];

const full = { size: 'M', serialNo: 'B-3', partId: 7, reason: 'HOLE', pieces: 2 };
const blank = { size: null, serialNo: '', partId: null, reason: null, pieces: null };

describe('incompleteRowMessage', () => {
  it('passes complete rows and leaves blank rows out', () => {
    expect(incompleteRowMessage([full, blank, { ...full, serialNo: '' }], FIELDS)).toBeNull();
    expect(incompleteRowMessage([], FIELDS)).toBeNull();
    expect(incompleteRowMessage(undefined, FIELDS)).toBeNull();
  });

  it('names the first half-filled row and the one cell it lacks', () => {
    const rows = [full, full, { ...full, reason: null }];
    expect(incompleteRowMessage(rows, FIELDS)).toBe('Row 3 is missing the damage reason');
  });

  it('lists every missing cell, joined with "and"', () => {
    expect(incompleteRowMessage([{ ...blank, size: 'L' }], FIELDS))
      .toBe('Row 1 is missing the part, damage reason and pieces');
    expect(incompleteRowMessage([{ ...full, size: null, pieces: null }], FIELDS))
      .toBe('Row 1 is missing the size and pieces');
  });

  it('treats a zero quantity as not entered, and whitespace as blank', () => {
    expect(incompleteRowMessage([{ ...full, pieces: 0 }], FIELDS)).toBe('Row 1 is missing the pieces');
    expect(incompleteRowMessage([{ ...blank, serialNo: '   ', pieces: 0 }], FIELDS)).toBeNull();
  });

  it('counts a value in an optional cell as an entered row', () => {
    expect(incompleteRowMessage([{ ...blank, serialNo: 'B-9' }], FIELDS))
      .toBe('Row 1 is missing the size, part, damage reason and pieces');
  });
});

describe('rowEntered / rowComplete', () => {
  it('tell blank, partial and complete rows apart', () => {
    expect(rowEntered(blank, FIELDS)).toBe(false);
    expect(rowEntered({ ...blank, size: 'S' }, FIELDS)).toBe(true);
    expect(rowComplete({ ...blank, size: 'S' }, FIELDS)).toBe(false);
    expect(rowComplete({ ...full, serialNo: null }, FIELDS)).toBe(true);
  });
});
