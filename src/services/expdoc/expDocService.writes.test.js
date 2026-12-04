// Node-only: the facade's writes that may change the open shipments — a shipment saved, reopened or deleted, and a
// packing list's lifecycle — against stubbed clients. Each sends what it sent before, answers as the server does (a
// shipment decorated), reads no shipment, and once it succeeds has the template preview read the open shipments
// again (Export Docs Phase 8); a refused one leaves the preview's read alone. And the preview's sample: the template
// laid over the open shipments read now.
//   npx vitest run src/services/expdoc/expDocService.writes.test.js
import {
  describe, test, expect, vi, beforeEach,
} from 'vitest';

const shipments = vi.hoisted(() => ({
  createApiShipment: vi.fn(),
  updateApiShipment: vi.fn(),
  reopenApiShipment: vi.fn(),
  deleteApiShipment: vi.fn(),
  getApiShipment: vi.fn(),
  searchApiShipments: vi.fn(),
}));
const pl = vi.hoisted(() => ({
  finaliseApiPackingList: vi.fn(),
  releaseApiPackingList: vi.fn(),
  cancelApiPackingList: vi.fn(),
  reviseApiPackingList: vi.fn(),
  deleteApiPackingList: vi.fn(),
}));
const preview = vi.hoisted(() => ({
  buildTemplateSample: vi.fn(), openShipmentsForSample: vi.fn(), openShipmentsChanged: vi.fn(),
}));

vi.mock('./shipmentApi.js', () => shipments);
vi.mock('./packingListApi.js', () => pl);
vi.mock('./expDocSample.js', () => preview);
// What the rest of the facade leans on, kept out of the run
vi.mock('./invoiceApi.js', () => ({}));
vi.mock('./stickerRunApi.js', () => ({}));
vi.mock('./exportReportsApi.js', () => ({}));
vi.mock('./expDocDashboardApi.js', () => ({}));
vi.mock('./expDocReadAdapter.js', () => ({}));
vi.mock('./expDocTemplateStore.js', () => ({}));
vi.mock('./expDocTemplateBridge.js', () => ({ listTemplateCandidates: vi.fn(), findNewerTemplateRevision: vi.fn() }));
vi.mock('./expDocStickerTemplates.js', () => ({ resolveStickerTemplate: vi.fn() }));
vi.mock('./exportTemplateAiApi.js', () => ({
  extractTemplate: vi.fn(), templateAiErrorMessage: vi.fn(), isAiNotConfigured: vi.fn(), isNotATemplateDocument: vi.fn(),
}));

const facade = await import('./expDocService.js');

/** The server's refusal, as the clients hand it on. */
const refusal = () => Object.assign(new Error('The record changed since you opened it.'), { code: 'CONFLICT' });

beforeEach(() => {
  [...Object.values(shipments), ...Object.values(pl), ...Object.values(preview)].forEach((fn) => fn.mockReset());
});

describe('a shipment saved, reopened or deleted', () => {
  test('create, update and reopen send what they did, answer the shipment decorated, and have the preview read again',
    async () => {
      shipments.createApiShipment.mockResolvedValue({
        id: 5, orders: [{ orderId: 1, orderNo: 'SG/26-27/1042' }], containerNos: ['MSCU1234567'],
      });
      expect(await facade.createShipment({ buyerId: 7 })).toEqual({
        id: 5,
        orders: [{ orderId: 1, orderNo: 'SG/26-27/1042' }],
        containerNos: ['MSCU1234567'],
        consignee: null,
        notify: null,
        orderNos: ['SG/26-27/1042'],
        containerCount: 1,
      });
      expect(shipments.createApiShipment).toHaveBeenCalledWith({ buyerId: 7 });
      expect(preview.openShipmentsChanged).toHaveBeenCalledTimes(1);

      shipments.updateApiShipment.mockResolvedValue({ id: 5, version: 2 });
      expect(await facade.updateShipment(5, { buyerId: 7, version: 1 })).toMatchObject({ id: 5, version: 2, orderNos: [] });
      expect(shipments.updateApiShipment).toHaveBeenCalledWith(5, { buyerId: 7, version: 1 });

      shipments.reopenApiShipment.mockResolvedValue({ id: 5, version: 4, status: 'OPEN' });
      expect(await facade.reopenShipment({ id: 5, version: 3 })).toMatchObject({ id: 5, status: 'OPEN', containerCount: 0 });
      expect(shipments.reopenApiShipment).toHaveBeenCalledWith(5);

      expect(preview.openShipmentsChanged).toHaveBeenCalledTimes(3);
      expect(shipments.getApiShipment).not.toHaveBeenCalled();
      expect(shipments.searchApiShipments).not.toHaveBeenCalled();
    });

  test('a delete takes the record, answers nothing, and has the preview read again', async () => {
    shipments.deleteApiShipment.mockResolvedValue('');
    expect(await facade.deleteShipment({ id: 5, version: 3, shipmentNo: 'SHP/26-27/1005' })).toBeUndefined();
    expect(shipments.deleteApiShipment).toHaveBeenCalledWith(5, 3);
    expect(preview.openShipmentsChanged).toHaveBeenCalledTimes(1);
  });

  test('a refused write rejects with the server\'s error, and the preview keeps its read', async () => {
    const error = refusal();
    shipments.updateApiShipment.mockRejectedValue(error);
    await expect(facade.updateShipment(5, { version: 1 })).rejects.toBe(error);
    shipments.deleteApiShipment.mockRejectedValue(error);
    await expect(facade.deleteShipment({ id: 5, version: 1 })).rejects.toBe(error);
    expect(preview.openShipmentsChanged).not.toHaveBeenCalled();
  });
});

describe('a packing list\'s lifecycle', () => {
  const list = {
    id: 21, version: 3, revision: 0, shipmentId: 5, status: 'DRAFT',
  };

  test('finalise, release, cancel and revise send the list\'s version and answer as the server does', async () => {
    const final = { ...list, version: 4, status: 'FINAL' };
    pl.finaliseApiPackingList.mockResolvedValue(final);
    expect(await facade.finalisePackingList(list)).toBe(final);
    expect(pl.finaliseApiPackingList).toHaveBeenCalledWith(21, 3);

    pl.releaseApiPackingList.mockResolvedValue({ ...final, version: 5, status: 'EXPORTED' });
    await facade.markPackingListExported(final, { detail: 'Sent with the shipping bill' });
    expect(pl.releaseApiPackingList).toHaveBeenLastCalledWith(21, 4, 'Sent with the shipping bill');
    await facade.markPackingListExported(final);
    expect(pl.releaseApiPackingList).toHaveBeenLastCalledWith(21, 4, undefined);

    pl.cancelApiPackingList.mockResolvedValue({ ...list, version: 6, status: 'CANCELLED' });
    await facade.cancelPackingList({ ...final, version: 5 }, 'Buyer cancelled the order');
    expect(pl.cancelApiPackingList).toHaveBeenCalledWith(21, 5, 'Buyer cancelled the order');

    const draft = {
      id: 22, version: 0, revision: 1, shipmentId: 5, status: 'DRAFT',
    };
    pl.reviseApiPackingList.mockResolvedValue(draft);
    expect(await facade.revisePackingList({ ...final, version: 5 }, 'Buyer asked for another PO split')).toBe(draft);
    expect(pl.reviseApiPackingList).toHaveBeenCalledWith(21, 5, 'Buyer asked for another PO split');

    // One for each action that went through; none of them reads a shipment
    expect(preview.openShipmentsChanged).toHaveBeenCalledTimes(5);
    expect(shipments.getApiShipment).not.toHaveBeenCalled();
  });

  test('a delete takes the record, a draft revision\'s too, and answers nothing', async () => {
    pl.deleteApiPackingList.mockResolvedValue('');
    expect(await facade.deletePackingList({
      id: 22, version: 0, revision: 1, shipmentId: 5,
    })).toBeUndefined();
    expect(pl.deleteApiPackingList).toHaveBeenCalledWith(22, 0);
    expect(preview.openShipmentsChanged).toHaveBeenCalledTimes(1);
    expect(shipments.getApiShipment).not.toHaveBeenCalled();
  });

  test('a refused action rejects with the server\'s error, and the preview keeps its read', async () => {
    const error = refusal();
    pl.cancelApiPackingList.mockRejectedValue(error);
    await expect(facade.cancelPackingList({ ...list, version: 5 }, 'Buyer cancelled the order')).rejects.toBe(error);
    pl.deleteApiPackingList.mockRejectedValue(error);
    await expect(facade.deletePackingList(list)).rejects.toBe(error);
    expect(preview.openShipmentsChanged).not.toHaveBeenCalled();
  });
});

describe('the template preview\'s sample', () => {
  test('is the template laid over the open shipments read now, as the builder makes it', async () => {
    const template = { id: 31, docType: 'PACKING_LIST', buyerName: 'JOMO BV' };
    const open = [{ id: 5, shipmentNo: 'SHP/26-27/1005' }];
    const built = { docType: 'PACKING_LIST', empty: false };
    preview.openShipmentsForSample.mockResolvedValue(open);
    preview.buildTemplateSample.mockReturnValue(built);

    expect(await facade.getTemplateSample(template)).toBe(built);
    expect(preview.openShipmentsForSample).toHaveBeenCalledTimes(1);
    expect(preview.buildTemplateSample).toHaveBeenCalledWith(template, open);
    expect(preview.openShipmentsChanged).not.toHaveBeenCalled();
  });
});
