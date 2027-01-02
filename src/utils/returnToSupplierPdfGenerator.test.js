/**
 * The Return DC's returned-quantity total: the HTML the print window receives. No browser: the print
 * window is a stub that keeps what is written to it.
 *   npx vitest run src/utils/returnToSupplierPdfGenerator.test.js
 */
import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import { generateReturnDcPdf } from './returnToSupplierPdfGenerator';

let written;
beforeEach(() => {
  written = '';
  vi.useFakeTimers();
  vi.stubGlobal('window', { open: () => ({ document: { write: (h) => { written += h; }, close() {} }, print() {} }) });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

const print = (items) => generateReturnDcPdf({ returnNumber: 'RTS/1', items }, { organisation: {}, supplier: { name: 'Supplier' } })
  .then(() => written.replace(/\s+/g, ' '));

describe('Return DC quantity total', () => {
  // U247: the total summed every unit under the first line's.
  test('lines in different units are totalled per unit', async () => {
    const html = await print([
      { rejectedQty: 12.5, uom: 'KG', description: 'Fabric A' },
      { rejectedQty: 30, uom: 'MTR', description: 'Fabric B' },
    ]);
    expect(html).toContain('<div class="gt-qty">12.500 KG · 30.000 MTR</div>');
  });

  test('lines in one unit read as one total', async () => {
    const html = await print([
      { rejectedQty: 10, uom: 'PCS', description: 'Zip' },
      { rejectedQty: 5, uom: 'PCS', description: 'Zip' },
    ]);
    expect(html).toContain('<div class="gt-qty">15.000 PCS</div>');
  });
});
