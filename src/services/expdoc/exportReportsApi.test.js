// Node-only: the Export Docs reports REST client against a stubbed axios — each report's path, the filters
// it sends (its own, those given only) and its page, the date-times stamped as the screens show them, the
// extras passed through, `silent`, and a refusal carrying the backend's text and code.
//   npx vitest run src/services/expdoc/exportReportsApi.test.js
import {
  describe, test, expect, vi, beforeEach,
} from 'vitest';

const http = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock('../core/axiosInstance.js', () => ({ default: http }));

const reports = await import('./exportReportsApi.js');
const { stamp, stampTimes, stampLists } = await import('./expDocApiTimes.js');

const answer = (data) => Promise.resolve({ data });

beforeEach(() => {
  http.get.mockReset();
  http.get.mockReturnValue(answer({ content: [], totalElements: 0, page: 0, size: 15 }));
});

describe('each report', () => {
  test.each([
    ['getApiPackingStatusReport', 'packing-status',
      { search: 'JOMO', orderNo: 'ORD/0001', docType: 'INVOICE' }, { search: 'JOMO', orderNo: 'ORD/0001' }],
    ['getApiDocumentsReport', 'documents',
      { search: 'PKL', docType: 'INVOICE', shipmentId: 4, orderNo: 'ORD/0001' }, { search: 'PKL', docType: 'INVOICE', shipmentId: 4 }],
    ['getApiInvoiceRegister', 'invoice-register', { search: 'EXP', fy: '26-27', gapsOnly: true }, { search: 'EXP', fy: '26-27' }],
    ['getApiVarianceReport', 'variance',
      { search: 'S1', outsideToleranceOnly: true, docType: 'X' }, { search: 'S1', outsideToleranceOnly: true }],
    ['getApiCartonMaster', 'carton-master', { shipmentId: 4, search: 'typed' }, { shipmentId: 4 }],
    ['getApiTemplateCoverage', 'template-coverage', { search: 'H&M', gapsOnly: true }, { search: 'H&M', gapsOnly: true }],
    ['getApiProductivityReport', 'productivity', { search: 'Asha', shipmentId: 4 }, { search: 'Asha' }],
  ])('%s asks /export-docs/reports/%s for its own filters only, and the page', async (fn, path, given, sent) => {
    await reports[fn]({ ...given, page: 2, size: 15 });
    expect(http.get).toHaveBeenCalledWith(`/export-docs/reports/${path}`, {
      params: { ...sent, page: 2, size: 15 }, silent: false,
    });
  });

  test('a filter left empty is not sent, and the page defaults to the first of 15 rows', async () => {
    await reports.getApiDocumentsReport({ search: '', docType: null, shipmentId: undefined });
    expect(http.get).toHaveBeenCalledWith('/export-docs/reports/documents', { params: { page: 0, size: 15 }, silent: false });
  });

  test('the order screen\'s card asks for the whole order, 500 rows, without the global toast', async () => {
    await reports.getApiPackingStatusReport({ orderNo: 'ORD/0001', size: 500 }, { silent: true });
    expect(http.get).toHaveBeenCalledWith('/export-docs/reports/packing-status', {
      params: { orderNo: 'ORD/0001', page: 0, size: 500 }, silent: true,
    });
  });
});

describe('what comes back', () => {
  test('rows have their date-times stamped as the screens show them; dates and numbers stay as they are', async () => {
    http.get.mockReturnValue(answer({
      content: [{
        docNo: 'PKL/26-27/1003', finalisedAt: '2026-12-02T10:05:12.345', exportedAt: null, invoiceDate: '2026-12-01', pieces: 40,
      }],
      totalElements: 1,
    }));
    const page = await reports.getApiDocumentsReport();
    expect(page.content).toEqual([{
      docNo: 'PKL/26-27/1003', finalisedAt: '2026-12-02 10:05', exportedAt: null, invoiceDate: '2026-12-01', pieces: 40,
    }]);
    expect(page.totalElements).toBe(1);
  });

  test('a report\'s extras pass through, and an alert\'s rows are stamped too', async () => {
    http.get.mockReturnValue(answer({
      content: [],
      totalElements: 0,
      gaps: [{ fy: '26-27', after: 1004, before: 1007, missing: 2 }],
      seriesIsGapless: false,
      overrides: [{ docNo: 'EXP/26-27/1001', updatedAt: '2026-11-30T18:40:00' }],
      shipmentNo: 'SHP/26-27/1004',
      cartonRangeLabel: '1–120',
    }));
    const page = await reports.getApiInvoiceRegister();
    expect(page.gaps).toEqual([{ fy: '26-27', after: 1004, before: 1007, missing: 2 }]);
    expect(page.seriesIsGapless).toBe(false);
    expect(page.overrides).toEqual([{ docNo: 'EXP/26-27/1001', updatedAt: '2026-11-30 18:40' }]);
    expect(page.shipmentNo).toBe('SHP/26-27/1004');
    expect(page.cartonRangeLabel).toBe('1–120');
  });

  test('a refusal carries the backend\'s text and code', async () => {
    const refusal = Object.assign(new Error('Request failed with status code 403'), {
      errorMessage: 'You do not have view access to export-invoice',
      response: { data: { error: 'ACCESS_DENIED' } },
    });
    http.get.mockReturnValue(Promise.reject(refusal));
    await expect(reports.getApiInvoiceRegister()).rejects.toMatchObject({
      message: 'You do not have view access to export-invoice', code: 'ACCESS_DENIED',
    });
  });
});

describe('the date-time stamp', () => {
  test('stamps an ISO date-time to minutes, and leaves a date, a blank and anything else alone', () => {
    expect(stamp('2026-12-02T10:05:12.345678')).toBe('2026-12-02 10:05');
    expect(stamp('2026-12-02T10:05')).toBe('2026-12-02 10:05');
    expect(stamp('2026-12-02')).toBe('2026-12-02');
    expect(stamp('')).toBe('');
    expect(stamp(null)).toBeNull();
    expect(stamp(12)).toBe(12);
  });

  test('stamps a row\'s own values only, and leaves what is not a row alone', () => {
    const nested = { at: '2026-12-02T10:05:00' };
    expect(stampTimes({ at: '2026-12-02T10:05:00', nested })).toEqual({ at: '2026-12-02 10:05', nested });
    expect(stampTimes(null)).toBeNull();
    expect(stampTimes([1])).toEqual([1]);
    expect(stampLists(null)).toBeNull();
  });
});
