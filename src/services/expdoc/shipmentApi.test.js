// Node-only: the shipments REST client's Export Docs Phase 6 reads against a stubbed axios — the document set's
// path, `silent` and stamped rows, and the server's document counts passing through to the screens' shape.
//   npx vitest run src/services/expdoc/shipmentApi.test.js
import {
  describe, test, expect, vi, beforeEach,
} from 'vitest';

const http = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock('../core/axiosInstance.js', () => ({ default: http }));

const shipments = await import('./shipmentApi.js');

const answer = (data) => Promise.resolve({ data });

beforeEach(() => {
  http.get.mockReset();
});

describe('the document set', () => {
  test('asks the shipment\'s documents, silent when told to, with each document\'s date-times stamped', async () => {
    http.get.mockReturnValue(answer({
      shipment: { id: 4, shipmentNo: 'SHP/26-27/1004' },
      packingLists: [{ id: 11, plNo: 'PKL/26-27/1003', status: 'FINAL', finalisedAt: '2026-12-02T10:05:12' }],
      invoices: [{ id: 21, invoiceNo: 'EXP/26-27/1001', status: 'DRAFT', invoiceDate: '2026-12-02' }],
      stickerRuns: [{ id: 71, runNo: 'STK/26-27/1001', generatedAt: '2026-12-02T11:00:00' }],
      readyToSend: 1,
      complete: false,
    }));
    const set = await shipments.getApiShipmentDocuments(4, { silent: true });
    expect(http.get).toHaveBeenCalledWith('/export-docs/shipments/4/documents', { silent: true });
    expect(set.packingLists[0].finalisedAt).toBe('2026-12-02 10:05');
    expect(set.invoices[0].invoiceDate).toBe('2026-12-02');
    expect(set.stickerRuns[0].generatedAt).toBe('2026-12-02 11:00');
    expect(set.shipment).toEqual({ id: 4, shipmentNo: 'SHP/26-27/1004' });
    expect(set.readyToSend).toBe(1);
    expect(set.complete).toBe(false);
  });

  test('a set with nothing in it reads as empty lists', async () => {
    http.get.mockReturnValue(answer({ shipment: { id: 5 } }));
    const set = await shipments.getApiShipmentDocuments(5);
    expect(http.get).toHaveBeenCalledWith('/export-docs/shipments/5/documents', { silent: false });
    expect(set).toMatchObject({ packingLists: [], invoices: [], stickerRuns: [] });
  });
});

describe('the server\'s document counts', () => {
  test('pass through to the screens\' shape on the register and on one shipment', async () => {
    http.get.mockReturnValue(answer({
      content: [{ id: 4, shipmentNo: 'SHP/26-27/1004', packingListCount: 2, invoiceCount: 1 }],
      totalElements: 1,
    }));
    const page = await shipments.searchApiShipments({});
    expect(page.content[0]).toMatchObject({ packingListCount: 2, invoiceCount: 1 });

    http.get.mockReturnValue(answer({ id: 4, shipmentNo: 'SHP/26-27/1004', packingListCount: 0, invoiceCount: 0 }));
    expect(await shipments.getApiShipment(4)).toMatchObject({ packingListCount: 0, invoiceCount: 0 });
  });
});
