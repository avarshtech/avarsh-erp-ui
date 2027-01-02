/**
 * The GRN print's tax: the HTML the print window receives, for a GRN against a PO as the API returns it
 * (PurchaseOrderDTO has no IGST flag; each PO line carries sgst/cgst/igst percentages). No browser: the
 * print window is a stub that keeps what is written to it.
 *   npx vitest run src/utils/grnPdfGenerator.test.js
 */
import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import { generateGRNPdf } from './grnPdfGenerator';

let written;
beforeEach(() => {
  written = '';
  vi.useFakeTimers();
  vi.stubGlobal('window', { open: () => ({ document: { write: (h) => { written += h; }, close() {} }, print() {} }) });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

const grn = { grnNumber: 'GRN/1', grnType: 'Trims', poId: 7, lineItems: [{ poLineItemId: 11, receivingQty: 10, rate: 100, uom: 'PCS', description: 'Zip' }] };
const print = (tax) => generateGRNPdf(grn, {
  organisation: { name: 'Org' },
  supplier: { name: 'Supplier' },
  po: { id: 7, poNumber: 'PO/1', lineItems: [{ id: 11, unitPrice: 100, ...tax }] },
}).then(() => written.replace(/\s+/g, ' '));

describe('GRN print tax', () => {
  // Same defect as the PO print (U121): IGST lines printed under CGST / SGST at 0%.
  test('a GRN against an inter-state PO prints IGST columns, rate and breakup', async () => {
    const html = await print({ sgst: 0, cgst: 0, igst: 5 });
    expect(html).toContain('<th>IGST %</th><th>IGST Amt</th>');
    expect(html).toContain('<td class="num">5.00%</td> <td class="num">50.00</td>');
    expect(html).toContain('<td>IGST @ 5%</td>');
    expect(html).not.toContain('<th>CGST %</th>');
  });

  test('a GRN against an intra-state PO still prints CGST and SGST', async () => {
    const html = await print({ sgst: 2.5, cgst: 2.5, igst: 0 });
    expect(html).toContain('<th>CGST %</th><th>CGST Amt</th><th>SGST %</th><th>SGST Amt</th>');
    expect(html).toContain('<td>GST @ 5%</td>');
    expect(html).not.toContain('IGST');
  });
});

describe('GRN print window', () => {
  const options = { organisation: { name: 'Org' }, supplier: { name: 'Supplier' }, po: { id: 7, lineItems: [{ id: 11, unitPrice: 100 }] } };

  // U247: a blocked pop-up only logged to the console, and a loaded window printed twice.
  test('a blocked pop-up resolves to false, so the screen can say so', async () => {
    vi.stubGlobal('window', { open: () => null });
    expect(await generateGRNPdf(grn, options)).toBe(false);
  });

  test('the window prints once, after it has loaded', async () => {
    let prints = 0;
    const win = { document: { write() {}, close() {} }, print: () => { prints += 1; } };
    vi.stubGlobal('window', { open: () => win });
    expect(await generateGRNPdf(grn, options)).toBe(true);
    win.onload();
    vi.runAllTimers();
    expect(prints).toBe(1);
  });
});

describe('GRN print quantity total', () => {
  const printLines = (lineItems) => generateGRNPdf({ grnNumber: 'GRN/2', grnType: 'Trims', poId: 7, lineItems }, {
    organisation: { name: 'Org' },
    supplier: { name: 'Supplier' },
    po: { id: 7, lineItems: lineItems.map((li) => ({ id: li.poLineItemId, unitPrice: 10 })) },
  }).then(() => written.replace(/\s+/g, ' '));

  // U247: kg, m and pcs were summed under the first line's unit.
  test('lines in different units are totalled per unit, never added together', async () => {
    const html = await printLines([
      { poLineItemId: 1, receivingQty: 10, uom: 'KG', description: 'Tape' },
      { poLineItemId: 2, receivingQty: 5, uom: 'MTR', description: 'Lace' },
      { poLineItemId: 3, receivingQty: 2.5, uom: 'KG', description: 'Thread' },
    ]);
    expect(html).toContain('<div class="gt-qty">12.50 KG · 5.00 MTR</div>');
  });

  test('lines in one unit read as one total, as before', async () => {
    const html = await printLines([
      { poLineItemId: 1, receivingQty: 10, uom: 'PCS', description: 'Zip' },
      { poLineItemId: 2, receivingQty: 15, uom: 'PCS', description: 'Button' },
    ]);
    expect(html).toContain('<div class="gt-qty">25.00 PCS</div>');
  });

  test('the unit is escaped', async () => {
    const html = await printLines([{ poLineItemId: 1, receivingQty: 1, uom: 'PCS<b>', description: 'Zip' }]);
    expect(html).toContain('1.00 PCS&lt;b&gt;</div>');
    expect(html).not.toContain('PCS<b>');
  });
});
