import { describe, it, expect } from 'vitest';
import { orderLineSizes, sortSizesCanonical } from './orderSizes';

describe('sortSizesCanonical', () => {
  it('puts letter sizes smallest to largest, whatever order the jsonb map gave', () => {
    expect(sortSizesCanonical(['L', 'M', 'S', 'XL', 'XS', 'XXL'])).toEqual(['XS', 'S', 'M', 'L', 'XL', 'XXL']);
  });

  it('knows the numeric spellings of the large and small sizes', () => {
    expect(sortSizesCanonical(['3XL', 'XL', '2XL', 'S'])).toEqual(['S', 'XL', '2XL', '3XL']);
  });

  it('sorts numeric and age sizes by their number', () => {
    expect(sortSizesCanonical(['32', '28', '30'])).toEqual(['28', '30', '32']);
    expect(sortSizesCanonical(['6-7Y', '2-3Y', '4-5Y'])).toEqual(['2-3Y', '4-5Y', '6-7Y']);
  });

  it('keeps sizes it cannot place in the order they came, after the known ones', () => {
    expect(sortSizesCanonical(['FREE', 'M', 'ONE', 'S'])).toEqual(['S', 'M', 'FREE', 'ONE']);
  });
});

describe('orderLineSizes', () => {
  const presets = [{ id: 7, sizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL'] }];

  it('orders a saved line by its size preset', () => {
    const line = { sizePresetId: 7, sizePrices: { L: 5, M: 5, S: 5, XL: 5, XS: 5, XXL: 5 } };
    expect(orderLineSizes(line, presets)).toEqual(['XS', 'S', 'M', 'L', 'XL', 'XXL']);
  });

  it('accepts the form line shape (sizePreset) too', () => {
    const line = { sizePreset: 7, sizePrices: { M: 1, S: 1 } };
    expect(orderLineSizes(line, presets)).toEqual(['S', 'M']);
  });

  it('appends sizes the preset lacks, in garment order', () => {
    const line = { sizePresetId: 7, sizePrices: { M: 1, '4XL': 1, S: 1, '3XL': 1 } };
    expect(orderLineSizes(line, presets)).toEqual(['S', 'M', '3XL', '4XL']);
  });

  it('falls back to garment order before the presets have loaded', () => {
    const line = { sizePresetId: 7, sizePrices: { L: 1, M: 1, S: 1, XS: 1 } };
    expect(orderLineSizes(line, [])).toEqual(['XS', 'S', 'M', 'L']);
  });

  it('returns nothing for a line with no sizes', () => {
    expect(orderLineSizes({}, presets)).toEqual([]);
    expect(orderLineSizes(null)).toEqual([]);
  });
});
