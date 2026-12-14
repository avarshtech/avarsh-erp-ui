import { describe, it, expect } from 'vitest';
import { convertQuantity } from './uomConversions';

describe('convertQuantity', () => {
  it('restates kilograms in grams (the AI answers knits in kgs, rows keep GMS)', () => {
    expect(convertQuantity(0.1363, 'kgs', 'GMS')).toBeCloseTo(136.3);
  });

  it('treats spellings of one unit as the same unit', () => {
    expect(convertQuantity(0.25, 'kgs', 'KG')).toBe(0.25);
    expect(convertQuantity(1.2, 'meters', 'MTR')).toBe(1.2);
  });

  it('restates metres in yards', () => {
    expect(convertQuantity(1.2, 'meters', 'YDS')).toBeCloseTo(1.3123, 4);
  });

  it('cannot convert a mass to a length, or an unknown unit', () => {
    expect(convertQuantity(1, 'kg', 'm')).toBeNull();
    expect(convertQuantity(1, 'kg', 'bale')).toBeNull();
    expect(convertQuantity('x', 'kg', 'g')).toBeNull();
  });
});
