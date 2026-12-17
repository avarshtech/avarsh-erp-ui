// Comparison and price-trend figures compare like with like: one currency, one pricing unit (U112).
//   npx vitest run src/pages/costing/costingPriceBasis.test.js
import { describe, test, expect } from 'vitest';
import { comparableExtremes, hasMixedBasis, priceBasis, trendPricePerPiece, trendStats } from './costingPriceBasis';

describe('priceBasis', () => {
  test('is the currency and the pricing unit, with the sheet defaults for blanks', () => {
    expect(priceBasis('USD', 'DOZEN')).toBe('USD/DOZEN');
    expect(priceBasis('EUR', null)).toBe('EUR/PIECE');
    expect(priceBasis(undefined, 'PIECE')).toBe('INR/PIECE');
  });
});

describe('comparableExtremes', () => {
  const usd = priceBasis('USD', 'PIECE');
  test('marks the lowest and highest when every sheet is on the same basis', () => {
    expect(comparableExtremes([{ value: 3.5, basis: usd }, { value: 3.1, basis: usd }, { value: 4, basis: usd }]))
      .toEqual({ min: 3.1, max: 4 });
  });

  test('marks nothing across currencies: 3.10 EUR is not lower than 3.50 USD', () => {
    const entries = [{ value: 3.1, basis: priceBasis('EUR', 'PIECE') }, { value: 3.5, basis: usd }];
    expect(comparableExtremes(entries)).toBeNull();
    expect(hasMixedBasis(entries)).toBe(true);
  });

  test('marks nothing across pricing units: 42 a dozen is not higher than 5 a piece', () => {
    const entries = [{ value: 42, basis: priceBasis('USD', 'DOZEN') }, { value: 5, basis: usd }];
    expect(comparableExtremes(entries)).toBeNull();
    expect(hasMixedBasis(entries)).toBe(true);
  });

  test('marks nothing with fewer than two prices or when all are equal; blanks do not count', () => {
    expect(comparableExtremes([{ value: 3, basis: usd }, { value: null, basis: priceBasis('EUR') }])).toBeNull();
    expect(hasMixedBasis([{ value: 3, basis: usd }, { value: null, basis: priceBasis('EUR') }])).toBe(false);
    expect(comparableExtremes([{ value: 3, basis: usd }, { value: 3, basis: usd }])).toBeNull();
    expect(hasMixedBasis([{ value: 3, basis: usd }, { value: 3, basis: usd }])).toBe(false);
  });
});

describe('buyer price trend', () => {
  test('a dozen price counts as a twelfth per piece; a piece price, or one with no unit, as sent', () => {
    expect(trendPricePerPiece({ finalPriceUsd: 42, pricingUnit: 'DOZEN' })).toBe(3.5);
    expect(trendPricePerPiece({ finalPriceUsd: '5.25', pricingUnit: 'PIECE' })).toBe(5.25);
    expect(trendPricePerPiece({ finalPriceUsd: 42 })).toBe(42);
    expect(trendPricePerPiece({ finalPriceUsd: null, pricingUnit: 'DOZEN' })).toBe(0);
  });

  test('with every pricing unit known, the figures are USD per piece', () => {
    const stats = trendStats([
      { finalPriceUsd: 42, pricingUnit: 'DOZEN' }, { finalPriceUsd: 5, pricingUnit: 'PIECE' }, { finalPriceUsd: 0, pricingUnit: 'PIECE' },
    ]);
    expect(stats).toEqual({ min: 3.5, max: 5, avg: 4.25, count: 2, perPiece: true });
  });

  test('without the pricing units the figures are the prices as sent, and say so', () => {
    expect(trendStats([{ finalPriceUsd: 42 }, { finalPriceUsd: 5 }])).toMatchObject({ min: 5, max: 42, perPiece: false });
    expect(trendStats([{ finalPriceUsd: 0 }])).toBeNull();
    expect(trendStats([])).toBeNull();
  });
});
