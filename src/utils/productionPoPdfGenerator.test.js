// The Cutting / Finishing PO print is written into a same-origin window, so the company address
// typed in the profile may not reach it as markup (U132), while a normal address prints as before.
//   npx vitest run src/utils/productionPoPdfGenerator.test.js
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { generateProductionPoPdf } from './productionPoPdfGenerator';
import { PO_TYPE } from './productionConstants';

const org = { current: null };
vi.mock('../services/admin/organisationService', () => ({
  getCachedOrganisation: () => org.current,
  fetchAndCacheOrganisation: async () => org.current,
}));

const XSS = '<img src=x onerror=alert(1)>';
const record = {
  cuttingPoNo: 'CPO/26-27/0007', status: 'APPROVED', orderNo: 'SG/1042', styleNo: 'ST-2201', buyer: 'Zara',
  items: [{ color: 'Navy', size: 'M', orderQty: 100, allowancePercent: 3, plannedQty: 103, ratePerPiece: 12 }],
};

let written;
beforeEach(() => {
  written = '';
  vi.stubGlobal('window', { open: () => ({ document: { write: (h) => { written += h; }, close: () => {} } }) });
});
afterEach(() => vi.unstubAllGlobals());

describe('the production PO print header', () => {
  test('an address with markup in it prints as text', async () => {
    org.current = { organisationName: 'Sristi Apparels', addressLine1: XSS, addressLine2: 'Mill Road', city: 'Tiruppur', state: XSS, pincode: '641604' };
    await generateProductionPoPdf(record, PO_TYPE.CUTTING);
    expect(written).not.toContain(XSS);
    expect(written).toContain('&lt;img src=x onerror=alert(1)&gt;, Mill Road<br>Tiruppur, &lt;img');
  });

  test('a plain address prints as it always did', async () => {
    org.current = { organisationName: 'Sristi Apparels', addressLine1: 'No. 12', addressLine2: 'Mill Road', city: 'Tiruppur', state: 'Tamil Nadu', pincode: '641604', gstin: '33ABCDE1234F1Z5' };
    await generateProductionPoPdf(record, PO_TYPE.CUTTING);
    expect(written).toContain('<div class="addr">No. 12, Mill Road<br>Tiruppur, Tamil Nadu - 641604<br>GSTIN: 33ABCDE1234F1Z5</div>');
  });
});
