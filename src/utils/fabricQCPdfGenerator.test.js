/**
 * The Fabric QC report's result badge: the HTML the print window receives. No browser: the print
 * window is a stub that keeps what is written to it.
 *   npx vitest run src/utils/fabricQCPdfGenerator.test.js
 */
import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import { generateFabricQCPdf } from './fabricQCPdfGenerator';

let written;
beforeEach(() => {
  written = '';
  vi.useFakeTimers();
  vi.stubGlobal('window', { open: () => ({ document: { write: (h) => { written += h; }, close() {} }, print() {} }) });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

const print = (qc) => generateFabricQCPdf({ qcNumber: 'FQC/1', rolls: [], defects: [], ...qc }, { organisation: {}, grn: {} })
  .then(() => written.replace(/\s+/g, ' '));

describe('Fabric QC result badge', () => {
  // U247: the API says 'Pass' / 'Fail', the badge compared with 'PASS' / 'FAIL', and was always amber.
  test('a Pass is green', async () => {
    expect(await print({ overallResult: 'Pass' })).toContain('background: #16a34a;');
  });

  test('a Fail is red', async () => {
    expect(await print({ overallResult: 'Fail' })).toContain('background: #dc2626;');
  });

  test('a pending result stays amber', async () => {
    expect(await print({ overallResult: 'Pending' })).toContain('background: #f59e0b;');
  });
});
