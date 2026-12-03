// Node-only: the facade's reads that the server computes since Export Docs Phase 6, against stubbed clients —
// each report asks its endpoint with the screen's filters, page and options and syncs nothing in the browser;
// the carton master without a shipment asks nothing; the dashboard card and the document set come back in the
// shape the screens read; a shipment's document counts are the server's.
//   npx vitest run src/services/expdoc/expDocService.reads.test.js
import {
  describe, test, expect, vi, beforeEach,
} from 'vitest';

const reports = vi.hoisted(() => ({
  REPORT_PAGE_SIZE: 15,
  getApiPackingStatusReport: vi.fn(),
  getApiDocumentsReport: vi.fn(),
  getApiInvoiceRegister: vi.fn(),
  getApiVarianceReport: vi.fn(),
  getApiCartonMaster: vi.fn(),
  getApiTemplateCoverage: vi.fn(),
  getApiProductivityReport: vi.fn(),
}));
const dashboard = vi.hoisted(() => ({ getApiExpDocDashboard: vi.fn() }));
const shipments = vi.hoisted(() => ({
  searchApiShipments: vi.fn(), getApiShipment: vi.fn(), getApiShipmentDocuments: vi.fn(), createApiShipment: vi.fn(),
}));
const sync = vi.hoisted(() => ({ documents: vi.fn(), shipments: vi.fn(), mirrorPut: vi.fn((s) => s) }));

vi.mock('./exportReportsApi.js', () => reports);
vi.mock('./expDocDashboardApi.js', () => dashboard);
vi.mock('./shipmentApi.js', () => shipments);
vi.mock('./expDocStore.js', () => ({ syncDocuments: (...a) => sync.documents(...a) }));
vi.mock('./expDocShipmentMirror.js', () => ({
  syncShipmentMirror: (...a) => sync.shipments(...a), mirrorPut: (...a) => sync.mirrorPut(...a), mirrorRemove: vi.fn(),
}));
// What the rest of the facade leans on, kept out of the run
vi.mock('./packingListApi.js', () => ({}));
vi.mock('./invoiceApi.js', () => ({}));
vi.mock('./stickerRunApi.js', () => ({}));
vi.mock('./expDocMockMasters.js', () => ({}));
vi.mock('./expDocMockData.js', () => ({ buyerCodeOf: () => null }));
vi.mock('./expDocTemplateStore.js', () => ({}));
vi.mock('./expDocTemplateBridge.js', () => ({ listTemplateCandidates: vi.fn(), findNewerTemplateRevision: vi.fn() }));
vi.mock('./expDocStickerTemplates.js', () => ({ resolveStickerTemplate: vi.fn() }));
vi.mock('./exportTemplateAiApi.js', () => ({
  extractTemplate: vi.fn(), templateAiErrorMessage: vi.fn(), isAiNotConfigured: vi.fn(), isNotATemplateDocument: vi.fn(),
}));

const facade = await import('./expDocService.js');

const page = (extra = {}) => ({
  content: [{ id: 'row-1' }], totalElements: 1, page: 0, size: 15, ...extra,
});

beforeEach(() => {
  [...Object.values(reports), ...Object.values(dashboard), ...Object.values(shipments)]
    .filter((v) => typeof v === 'function').forEach((fn) => fn.mockReset());
  sync.documents.mockReset();
  sync.shipments.mockReset();
  sync.mirrorPut.mockClear();
});

describe('the reports', () => {
  test.each([
    ['packingStatusReport', 'getApiPackingStatusReport', { search: 'ORD/0001', page: 0, size: 15 }],
    ['shipmentRegisterReport', 'getApiDocumentsReport', { search: 'PKL', docType: 'INVOICE', page: 1, size: 15 }],
    ['invoiceRegisterReport', 'getApiInvoiceRegister', { search: 'EXP', page: 0, size: 15 }],
    ['varianceReport', 'getApiVarianceReport', { outsideToleranceOnly: true, page: 0, size: 15 }],
    ['cartonMasterReport', 'getApiCartonMaster', { shipmentId: 4, page: 2, size: 15 }],
    ['templateCoverageReport', 'getApiTemplateCoverage', { gapsOnly: true, page: 0, size: 15 }],
    ['productivityReport', 'getApiProductivityReport', { search: 'Asha', page: 0, size: 15 }],
  ])('%s asks %s with the screen\'s filters and page, and answers its page; nothing is synced in the browser', async (name, client, params) => {
    const answer = page({ gaps: [], seriesIsGapless: true });
    reports[client].mockResolvedValue(answer);
    expect(await facade[name](params)).toBe(answer);
    expect(reports[client]).toHaveBeenCalledWith(params, undefined);
    expect(sync.documents).not.toHaveBeenCalled();
    expect(sync.shipments).not.toHaveBeenCalled();
  });

  test('the order screen\'s card asks for the whole order, 500 rows, quietly', async () => {
    reports.getApiPackingStatusReport.mockResolvedValue(page());
    await facade.packingStatusReport({ orderNo: 'ORD/0001', size: 500 }, { silent: true });
    expect(reports.getApiPackingStatusReport).toHaveBeenCalledWith({ orderNo: 'ORD/0001', size: 500 }, { silent: true });
  });

  test('the carton master with no shipment picked yet asks nothing, and lists nothing', async () => {
    expect(await facade.cartonMasterReport({ page: 0, size: 15 })).toEqual({
      content: [], totalElements: 0, page: 0, size: 15, shipmentNo: null,
    });
    expect(await facade.cartonMasterReport({ shipmentId: '' })).toMatchObject({ content: [], size: 15 });
    expect(reports.getApiCartonMaster).not.toHaveBeenCalled();
  });
});

describe('the dashboard card', () => {
  test('is asked as the hook asks it, and comes back as the dashboard reads it', async () => {
    dashboard.getApiExpDocDashboard.mockResolvedValue({
      draftDocuments: 2,
      shipmentsAtRisk: 1,
      readiness: { total: 1, rows: [{ shipmentId: 4, shipmentNo: 'SHP/26-27/1004', readinessPct: 75 }] },
      pending: { total: 2, rows: [{ docType: 'PACKING_LIST', id: 11, docNo: 'PKL/26-27/1003' }] },
    });
    const card = await facade.getExpDocDashboard({ silent: true });
    expect(dashboard.getApiExpDocDashboard).toHaveBeenCalledWith({ silent: true });
    expect(card.quickStats).toEqual({ inDraft: 2, shipmentsAtRisk: 1 });
    expect(card.readiness[0]).toMatchObject({ id: 4, readinessPercent: 75, route: '/export-docs/shipments/edit/4' });
    expect(card.pending[0]).toMatchObject({ kind: 'PACKING_LIST', route: '/export-docs/packing-lists/edit/11' });
    expect([card.readinessTotal, card.pendingTotal]).toEqual([1, 2]);
  });
});

describe('the document set', () => {
  test('is the server\'s, each document with its kind and route', async () => {
    shipments.getApiShipmentDocuments.mockResolvedValue({
      shipment: { id: 4, shipmentNo: 'SHP/26-27/1004' },
      packingLists: [{ id: 11, docNo: 'PKL/26-27/1003', status: 'FINAL', isReady: true }],
      invoices: [],
      stickerRuns: [{ id: 71, docNo: 'STK/26-27/1001', plId: 11 }],
      counts: { packingLists: 1, invoices: 0, stickerRuns: 1 },
      readyToSend: 1,
      notReady: [],
      complete: true,
    });
    const set = await facade.getShipmentDocumentSet(4);
    expect(shipments.getApiShipmentDocuments).toHaveBeenCalledWith(4, undefined);
    expect(set.shipment).toMatchObject({ id: 4, shipmentNo: 'SHP/26-27/1004' });
    expect(set.packingLists[0]).toMatchObject({ kind: 'PACKING_LIST', route: '/export-docs/packing-lists/edit/11' });
    expect(set.stickerRuns[0]).toMatchObject({ kind: 'STICKER_RUN', route: '/export-docs/stickers/11' });
    expect(set).toMatchObject({ readyToSend: 1, complete: true });
  });
});

describe('a shipment\'s document counts', () => {
  test('are the server\'s on the register and on one shipment; the masters sync alongside', async () => {
    shipments.searchApiShipments.mockResolvedValue({
      content: [{ id: 4, shipmentNo: 'SHP/26-27/1004', packingListCount: 2, invoiceCount: 1, orders: [{ orderNo: 'ORD/0001' }] }],
      totalElements: 1,
    });
    const found = await facade.searchShipments({ search: 'SHP' });
    expect(found.content[0]).toMatchObject({ packingListCount: 2, invoiceCount: 1, orderNos: ['ORD/0001'], containerCount: 0 });
    expect(found.totalElements).toBe(1);

    shipments.getApiShipment.mockResolvedValue({ id: 4, packingListCount: 0, invoiceCount: 0 });
    expect(await facade.getShipment(4)).toMatchObject({ packingListCount: 0, invoiceCount: 0 });
    expect(sync.documents).toHaveBeenCalledTimes(2);
  });

  test('a saved shipment keeps the counts its answer carries, and lands in the mirror', async () => {
    shipments.createApiShipment.mockResolvedValue({ id: 5, packingListCount: 0, invoiceCount: 0 });
    expect(await facade.createShipment({ buyerId: 1 })).toMatchObject({ id: 5, packingListCount: 0, invoiceCount: 0 });
    expect(sync.mirrorPut).toHaveBeenCalledWith({ id: 5, packingListCount: 0, invoiceCount: 0 });
  });
});
