/**
 * The posted-batch banner's figures (U254).
 *   npx vitest run src/pages/inventory/opening-stock/postedBatchSummary.test.js
 */
import { describe, test, expect } from 'vitest';
import postedBatchSummary from './postedBatchSummary';

describe('postedBatchSummary', () => {
  test('groups the figures and gives the value in rupees', () => {
    expect(postedBatchSummary({ totalRows: 12, totalQuantity: '125000.0000', totalValue: '125000.0000' }))
      .toBe('This batch has been posted to stock. 12 row(s), total qty 1,25,000, total value ₹1,25,000.00.');
  });

  test('a quantity keeps the decimals it carries, up to three', () => {
    expect(postedBatchSummary({ totalRows: 3, totalQuantity: '1234.5670', totalValue: '99.5' }))
      .toBe('This batch has been posted to stock. 3 row(s), total qty 1,234.567, total value ₹99.50.');
  });

  test('missing totals read as zero', () => {
    expect(postedBatchSummary(null))
      .toBe('This batch has been posted to stock. 0 row(s), total qty 0, total value ₹0.00.');
  });
});
