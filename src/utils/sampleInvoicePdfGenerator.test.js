// The printed sample / commercial invoice carries the amounts the system records: each line
// rounded half-up to 2 decimals, and a total that is the sum of the printed lines (U340).
//   npx vitest run src/utils/sampleInvoicePdfGenerator.test.js
import { describe, test, expect } from 'vitest';
import { buildSampleInvoiceHtml } from './sampleInvoicePdfGenerator';

const PROFILE = { exporterBlock: 'Exporter', bankBlock: 'Bank', extra: {} };

const invoice = (lines) => ({
  invoiceType: 'COMMERCIAL', invoiceNo: 'EXSG/1', currency: 'USD', lines,
});

/** The text of every right-aligned cell, in order: per line its quantity, rate and amount, then the totals row. */
const rightCells = (html) => [...html.matchAll(/text-align:right;(?:font-weight:700;)?">([^<]*)</g)].map((m) => m[1]);

describe('sample invoice print', () => {
  test('a half-cent line prints rounded up, as the declared value records it', () => {
    const html = buildSampleInvoiceHtml(invoice([{ description: 'TEE', quantity: 1, rate: 2.675, uom: 'PCS' }]), PROFILE);
    // quantity, rate, amount, then the totals row: its label, quantity and value
    expect(rightCells(html)).toEqual(['1', '2.675', '2.68', 'Total', '1 PCS', '2.68']);
  });

  test('the printed line amounts add up to the printed total', () => {
    const line = { description: 'TEE', quantity: 1, rate: 2.675, uom: 'PCS' };
    const html = buildSampleInvoiceHtml(invoice([line, { ...line }, { ...line }]), PROFILE);
    const cells = rightCells(html);
    expect(cells.slice(0, 9)).toEqual(['1', '2.675', '2.68', '1', '2.675', '2.68', '1', '2.675', '2.68']);
    expect(cells.slice(9)).toEqual(['Total', '3 PCS', '8.04']);
  });

  test('a two-decimal rate prints as before', () => {
    const html = buildSampleInvoiceHtml(invoice([{ description: 'TEE', quantity: 12, rate: 2.5, uom: 'PCS' }]), PROFILE);
    expect(rightCells(html)).toEqual(['12', '2.50', '30.00', 'Total', '12 PCS', '30.00']);
  });
});
