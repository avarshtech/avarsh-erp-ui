// Sample / commercial invoice money: each line half-up to 2 decimals, the total the sum of the
// rounded lines, all in decimal so a float never decides a paisa or a cent.
//   npx vitest run src/utils/sampleInvoiceAmounts.test.js
import { describe, test, expect } from 'vitest';
import {
  invoiceLineAmount, formatInvoiceLineAmount, invoiceTotal, formatInvoiceTotal, formatInvoiceRate,
} from './sampleInvoiceAmounts';

describe('line amount', () => {
  test('a half cent rounds up, where the float product would print the cent below (U340)', () => {
    // 1 × 2.675 in floating point is 2.67499…, which toFixed(2) prints as 2.67
    expect((1 * 2.675).toFixed(2)).toBe('2.67');
    expect(formatInvoiceLineAmount(1, 2.675)).toBe('2.68');
    expect(invoiceLineAmount(1, 2.675)).toBe(2.68);
  });

  test('the product is exact before it is rounded', () => {
    // 3 × 1.115 is 3.3449999… in floating point; the decimal product is 3.345
    expect(formatInvoiceLineAmount(3, 1.115)).toBe('3.35');
    expect(formatInvoiceLineAmount(10, 1.005)).toBe('10.05');
    expect(formatInvoiceLineAmount(1, 1.005)).toBe('1.01');
  });

  test('below half a cent rounds down', () => {
    expect(formatInvoiceLineAmount(1, 2.6749)).toBe('2.67');
    expect(formatInvoiceLineAmount(2, 0.0024)).toBe('0.00');
  });

  test('scale-4 rates and scale-3 quantities, as the API stores them', () => {
    expect(formatInvoiceLineAmount(2.5, 1.2345)).toBe('3.09'); // 3.08625
    expect(formatInvoiceLineAmount(0.125, 0.5)).toBe('0.06'); // 0.0625
    expect(formatInvoiceLineAmount('12.000', '2.6750')).toBe('32.10');
  });

  test('whole amounts keep two decimals', () => {
    expect(formatInvoiceLineAmount(12, 5)).toBe('60.00');
    expect(formatInvoiceLineAmount(3, 2.5)).toBe('7.50');
    expect(invoiceLineAmount(12, 5)).toBe(60);
  });

  test('a blank or non-numeric quantity or rate counts as nothing', () => {
    expect(formatInvoiceLineAmount(5, null)).toBe('0.00');
    expect(formatInvoiceLineAmount(5, '')).toBe('0.00');
    expect(formatInvoiceLineAmount(undefined, 2)).toBe('0.00');
    expect(formatInvoiceLineAmount('abc', 2)).toBe('0.00');
    expect(invoiceLineAmount(null, null)).toBe(0);
  });

  test('numbers in exponent form are read exactly', () => {
    expect(formatInvoiceLineAmount(1e3, 2.675)).toBe('2675.00');
    expect(formatInvoiceLineAmount(1, 1e-7)).toBe('0.00');
    expect(formatInvoiceLineAmount(1, '5e-3')).toBe('0.01');
  });
});

describe('invoice total', () => {
  test('is the sum of the rounded lines, so the printed lines add up to it', () => {
    const lines = [{ quantity: 1, rate: 2.675 }, { quantity: 1, rate: 2.675 }, { quantity: 1, rate: 2.675 }];
    expect(formatInvoiceTotal(lines)).toBe('8.04');
    expect(invoiceTotal(lines)).toBe(8.04);
    const printedSum = lines.reduce((s, l) => s + Number(formatInvoiceLineAmount(l.quantity, l.rate)), 0);
    expect(printedSum.toFixed(2)).toBe('8.04');
  });

  test('a line without a rate adds nothing; no lines is zero', () => {
    expect(formatInvoiceTotal([{ quantity: 4, rate: 1.25 }, { quantity: 2, rate: null }])).toBe('5.00');
    expect(formatInvoiceTotal([])).toBe('0.00');
    expect(formatInvoiceTotal(undefined)).toBe('0.00');
    expect(invoiceTotal([])).toBe(0);
  });

  test('large totals stay exact', () => {
    // (10^6 - 0.001) × (10^5 - 0.0001) = 99,999,999,800.0000001
    const lines = [{ quantity: 999999.999, rate: 99999.9999 }];
    expect(formatInvoiceTotal(lines)).toBe('99999999800.00');
    expect(formatInvoiceTotal([{ quantity: 1, rate: 12345678901.005 }])).toBe('12345678901.01');
  });
});

describe('rate as printed', () => {
  test('at least two decimals, at most the stored four', () => {
    expect(formatInvoiceRate(2.5)).toBe('2.50');
    expect(formatInvoiceRate(3)).toBe('3.00');
    expect(formatInvoiceRate(2.675)).toBe('2.675');
    expect(formatInvoiceRate('2.6750')).toBe('2.675');
    expect(formatInvoiceRate(1.2345)).toBe('1.2345');
  });

  test('more than four decimals round half-up to four', () => {
    expect(formatInvoiceRate(1.23455)).toBe('1.2346');
    expect(formatInvoiceRate(0.99999)).toBe('1.00');
  });

  test('blank is empty', () => {
    expect(formatInvoiceRate(null)).toBe('');
    expect(formatInvoiceRate('')).toBe('');
    expect(formatInvoiceRate(undefined)).toBe('');
  });
});
