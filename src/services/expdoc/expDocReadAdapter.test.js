// Node-only: the server's Export Docs dashboard card and document set in the shape the screens read — the
// tiles, each table's rows and total, every row's route, the contract's names and the browser's both read,
// and an empty answer read as empty.
//   npx vitest run src/services/expdoc/expDocReadAdapter.test.js
import { describe, test, expect } from 'vitest';
import {
  dashboardCard, documentSet, documentRoute, shipmentRoute,
} from './expDocReadAdapter.js';

describe('the dashboard card', () => {
  const card = {
    draftDocuments: 3,
    shipmentsAtRisk: 1,
    readiness: {
      total: 14,
      rows: [{
        shipmentId: 4, shipmentNo: 'SHP/26-27/1004', buyerName: 'JOMO BV', etd: '2026-12-05', daysToEtd: 2,
        packed: true, packingLists: 2, packingListsFinal: 1, invoices: 0, invoicesFinal: 0, readinessPct: 50, atRisk: true,
      }],
    },
    pending: {
      total: 3,
      rows: [
        { docType: 'PACKING_LIST', id: 11, docNo: 'PKL/26-27/1003', status: 'DRAFT', waitingOn: 'Asha Raman' },
        { docType: 'INVOICE', id: 21, docNo: 'DRAFT-0007', status: 'DRAFT', waitingOn: 'Asha Raman' },
      ],
    },
  };

  test('the two tiles are the drafts and the shipments at risk', () => {
    expect(dashboardCard(card).quickStats).toEqual({ inDraft: 3, shipmentsAtRisk: 1 });
  });

  test('each readiness row is its shipment\'s, with its percentage and its route; the total stands beside the rows', () => {
    const { readiness, readinessTotal } = dashboardCard(card);
    expect(readinessTotal).toBe(14);
    expect(readiness).toEqual([expect.objectContaining({
      id: 4, shipmentNo: 'SHP/26-27/1004', readinessPercent: 50, atRisk: true, route: '/export-docs/shipments/edit/4',
    })]);
  });

  test('each pending document is named as the card names it, and opens its own screen', () => {
    const { pending, pendingTotal } = dashboardCard(card);
    expect(pendingTotal).toBe(3);
    expect(pending.map((r) => [r.kind, r.route])).toEqual([
      ['PACKING_LIST', '/export-docs/packing-lists/edit/11'],
      ['EXPORT_INVOICE', '/export-docs/invoices/edit/21'],
    ]);
    expect(pending[0]).toMatchObject({ id: 11, docNo: 'PKL/26-27/1003', waitingOn: 'Asha Raman' });
  });

  test('the names the browser\'s own card used are read too', () => {
    const shaped = dashboardCard({
      readiness: { rows: [{ id: 5, shipmentNo: 'SHP/26-27/1005', readinessPercent: 75 }] },
      pending: { rows: [{ kind: 'EXPORT_INVOICE', id: 22, docNo: 'EXP/26-27/1001' }] },
    });
    expect(shaped.readiness[0]).toMatchObject({ id: 5, readinessPercent: 75, route: '/export-docs/shipments/edit/5' });
    expect(shaped.pending[0]).toMatchObject({ kind: 'EXPORT_INVOICE', route: '/export-docs/invoices/edit/22' });
    // Without totals, a table counts its own rows
    expect(shaped.readinessTotal).toBe(1);
    expect(shaped.pendingTotal).toBe(1);
  });

  test('an empty answer is an empty card', () => {
    expect(dashboardCard(null)).toEqual({
      quickStats: { inDraft: 0, shipmentsAtRisk: 0 }, readiness: [], readinessTotal: 0, pending: [], pendingTotal: 0,
    });
  });
});

describe('the document set', () => {
  const set = {
    shipment: {
      id: 4, shipmentNo: 'SHP/26-27/1004', orders: [{ orderNo: 'ORD/0001' }], portOfLoading: 'Chennai', portOfLoadingLabel: 'Chennai (INMAA1)',
    },
    packingLists: [{ id: 11, docNo: 'PKL/26-27/1003', revision: 1, status: 'FINAL', isReady: true }],
    invoices: [{ id: 21, docNo: 'DRAFT-0007', status: 'DRAFT', isReady: false }],
    stickerRuns: [{ id: 71, docNo: 'STK/26-27/1001', plId: 11 }, { id: 72, docNo: 'STK/26-27/1002', plId: null }],
    counts: { packingLists: 1, invoices: 1, stickerRuns: 2 },
    readyToSend: 1,
    notReady: [{ docNo: 'DRAFT-0007', status: 'DRAFT' }],
    complete: false,
  };

  test('every document carries its group\'s kind and its route; a run whose list is gone opens the console', () => {
    const shaped = documentSet(set);
    expect([...shaped.packingLists, ...shaped.invoices, ...shaped.stickerRuns].map((d) => [d.kind, d.route])).toEqual([
      ['PACKING_LIST', '/export-docs/packing-lists/edit/11'],
      ['EXPORT_INVOICE', '/export-docs/invoices/edit/21'],
      ['STICKER_RUN', '/export-docs/stickers/11'],
      ['STICKER_RUN', '/export-docs/stickers'],
    ]);
    expect(shaped.packingLists[0]).toMatchObject({ docNo: 'PKL/26-27/1003', revision: 1, isReady: true });
  });

  test('the counts and readiness are the server\'s; the shipment is held as every screen holds one', () => {
    const shaped = documentSet(set);
    expect(shaped).toMatchObject({
      counts: { packingLists: 1, invoices: 1, stickerRuns: 2 }, readyToSend: 1, notReady: [{ docNo: 'DRAFT-0007', status: 'DRAFT' }], complete: false,
    });
    expect(shaped.shipment).toMatchObject({ id: 4, shipmentNo: 'SHP/26-27/1004', orderNos: ['ORD/0001'], portOfLoading: 'Chennai (INMAA1)' });
  });

  test('a set with nothing in it reads as empty, and not ready', () => {
    expect(documentSet({ shipment: { id: 5 } })).toMatchObject({
      packingLists: [],
      invoices: [],
      stickerRuns: [],
      counts: { packingLists: 0, invoices: 0, stickerRuns: 0 },
      readyToSend: 0,
      notReady: [],
      complete: false,
    });
  });
});

describe('the routes', () => {
  test('a shipment, and each kind of document', () => {
    expect(shipmentRoute(9)).toBe('/export-docs/shipments/edit/9');
    expect(documentRoute('PACKING_LIST', 1)).toBe('/export-docs/packing-lists/edit/1');
    expect(documentRoute('EXPORT_INVOICE', 2)).toBe('/export-docs/invoices/edit/2');
    expect(documentRoute('STICKER_RUN', 3, 1)).toBe('/export-docs/stickers/1');
    expect(documentRoute('SOMETHING_ELSE', 4)).toBeNull();
  });
});
