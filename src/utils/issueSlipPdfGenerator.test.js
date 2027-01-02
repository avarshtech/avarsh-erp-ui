/**
 * The accessories issue slip's item rows: the HTML the print window receives. No browser: the print
 * window is a stub that keeps what is written to it.
 *   npx vitest run src/utils/issueSlipPdfGenerator.test.js
 */
import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import { generateAccessoriesIssueSlipPdf } from './issueSlipPdfGenerator';

let written;
beforeEach(() => {
  written = '';
  vi.useFakeTimers();
  vi.stubGlobal('window', { open: () => ({ document: { write: (h) => { written += h; }, close() {} }, print() {} }) });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

const print = (item) => generateAccessoriesIssueSlipPdf(
  { issueNumber: 'ISS/1', items: [{ description: 'Button 18L', issuedQty: 150, uom: 'pcs', ...item }] },
  { organisation: { name: 'Org' } },
).then(() => written.replace(/\s+/g, ' '));

describe('accessories issue slip rows', () => {
  // U225: a bulk issue stores no BOM quantity; the slip printed 0 and no item code.
  test('a line without a BOM quantity prints a dash, and its item code', async () => {
    const html = await print({ itemCode: 'BTN-18', bomQty: null });
    expect(html).toContain('<span class="pill">BTN-18</span>');
    expect(html).toContain('<td class="num">—</td>');
  });

  test('a line with a BOM quantity prints it, and the variant code before the item code', async () => {
    const html = await print({ itemCode: 'BTN-18', variantCode: 'BTN-18-BLK', bomQty: 200 });
    expect(html).toContain('<span class="pill">BTN-18-BLK</span>');
    expect(html).toContain('<td class="num">200</td>');
  });
});
