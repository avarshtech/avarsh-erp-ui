// Node-only: the facade's export-invoice section against a stubbed invoice client — a draft's edits sent as
// the header, the rates (with their reason) and the HS codes, each at the version the step before answered
// with; every answer handed back as the server gave it (no browser copy is kept since Export Docs Phase 6);
// the lifecycle actions, a revision and a delete reading no shipment, and once they succeed having the template
// preview read the open shipments again (Export Docs Phase 8).
//   npx vitest run src/services/expdoc/expDocService.invoices.test.js
import {
  describe, test, expect, vi, beforeEach,
} from 'vitest';

const inv = vi.hoisted(() => ({
  searchApiInvoices: vi.fn(),
  getApiInvoice: vi.fn(),
  getApiInvoiceablePls: vi.fn(),
  createApiInvoice: vi.fn(),
  updateApiInvoiceHeader: vi.fn(),
  deleteApiInvoice: vi.fn(),
  overrideApiRates: vi.fn(),
  setApiHsCodes: vi.fn(),
  overrideApiFx: vi.fn(),
  changeApiInvoiceTemplate: vi.fn(),
  regenerateApiInvoice: vi.fn(),
  acknowledgeApiInvoiceFinding: vi.fn(),
  finaliseApiInvoice: vi.fn(),
  releaseApiInvoice: vi.fn(),
  cancelApiInvoice: vi.fn(),
  reviseApiInvoice: vi.fn(),
}));
const shipments = vi.hoisted(() => ({ getApiShipment: vi.fn() }));
const preview = vi.hoisted(() => ({
  buildTemplateSample: vi.fn(), openShipmentsForSample: vi.fn(), openShipmentsChanged: vi.fn(),
}));

vi.mock('./invoiceApi.js', () => inv);
vi.mock('./shipmentApi.js', () => ({ getApiShipment: (...a) => shipments.getApiShipment(...a) }));
// What the rest of the facade leans on, kept out of the run
vi.mock('./packingListApi.js', () => ({}));
vi.mock('./stickerRunApi.js', () => ({}));
vi.mock('./exportReportsApi.js', () => ({}));
vi.mock('./expDocDashboardApi.js', () => ({}));
vi.mock('./expDocReadAdapter.js', () => ({}));
vi.mock('./expDocTemplateStore.js', () => ({}));
vi.mock('./expDocSample.js', () => preview);
vi.mock('./expDocTemplateBridge.js', () => ({ listTemplateCandidates: vi.fn(), findNewerTemplateRevision: vi.fn() }));
vi.mock('./expDocStickerTemplates.js', () => ({ resolveStickerTemplate: vi.fn() }));
vi.mock('./shipmentAdapter.js', () => ({ optionOf: (s) => s, decorateShipment: (s) => s }));
vi.mock('./exportTemplateAiApi.js', () => ({
  extractTemplate: vi.fn(), templateAiErrorMessage: vi.fn(), isAiNotConfigured: vi.fn(), isNotATemplateDocument: vi.fn(),
}));

const facade = await import('./expDocService.js');

/** A draft as the form read it: one line, its rate and HS code, at version 3. */
const draftInvoice = (extra = {}) => ({
  id: 77,
  version: 3,
  status: 'DRAFT',
  revision: 0,
  shipmentId: 7,
  invoiceDate: '2026-12-01',
  reference: null,
  igstRatePct: 12,
  charges: { discount: { enabled: true, mode: 'PERCENT', value: 0 } },
  lines: [{ id: 400, rate: 8.8667, hsCode: '61051000' }, { id: 401, rate: 9.1, hsCode: '61051000' }],
  ...extra,
});

/** The server's answer: the invoice at the next version. */
const answer = (version, extra = {}) => Promise.resolve(draftInvoice({ version, ...extra }));

beforeEach(() => {
  Object.values(inv).forEach((fn) => fn.mockReset());
  shipments.getApiShipment.mockReset();
  shipments.getApiShipment.mockResolvedValue({ id: 7, status: 'OPEN' });
  preview.openShipmentsChanged.mockReset();
});

describe('a draft\'s edits', () => {
  test('the header alone goes whole, at the version read, and the answer is the server\'s', async () => {
    const reply = draftInvoice({ version: 4, reference: 'LC 4471' });
    inv.updateApiInvoiceHeader.mockResolvedValue(reply);
    const saved = await facade.updateInvoice(draftInvoice(), { reference: 'LC 4471' });

    expect(inv.updateApiInvoiceHeader).toHaveBeenCalledWith(77, expect.objectContaining({ version: 3, reference: 'LC 4471' }));
    expect(inv.overrideApiRates).not.toHaveBeenCalled();
    expect(inv.setApiHsCodes).not.toHaveBeenCalled();
    expect(saved).toBe(reply);
  });

  test('header, then rates with their reason, then HS codes, each at the version the step before answered with', async () => {
    inv.updateApiInvoiceHeader.mockReturnValue(answer(4));
    inv.overrideApiRates.mockReturnValue(answer(5));
    inv.setApiHsCodes.mockReturnValue(answer(6));
    const before = draftInvoice();
    const draft = {
      reference: 'LC 4471',
      lines: [{ id: 400, rate: 9, hsCode: '61051000' }, { id: 401, rate: 9.1, hsCode: '61059000' }],
    };

    const saved = await facade.updateInvoice(before, draft, { rateReason: 'Agreed with the buyer by mail' });

    expect(inv.overrideApiRates).toHaveBeenCalledWith(77, 4, [{ lineId: 400, rate: 9 }], 'Agreed with the buyer by mail');
    expect(inv.setApiHsCodes).toHaveBeenCalledWith(77, 5, [{ lineId: 401, hsCode: '61059000' }]);
    expect(saved.version).toBe(6);
  });

  test('a changed rate needs a reason; nothing changed sends nothing', async () => {
    await expect(facade.updateInvoice(draftInvoice(), { lines: [{ id: 400, rate: 9 }, { id: 401, rate: 9.1 }] }))
      .rejects.toThrow('Give a reason for the rates you changed.');
    const before = draftInvoice();
    expect(await facade.updateInvoice(before, { reference: null, lines: before.lines })).toBe(before);
    Object.values(inv).forEach((fn) => expect(fn).not.toHaveBeenCalled());
  });

  test('a step refused after another saved: the error carries the invoice as it now stands', async () => {
    inv.updateApiInvoiceHeader.mockReturnValue(answer(4, { reference: 'LC 4471' }));
    inv.overrideApiRates.mockRejectedValue(Object.assign(new Error('A rate is above 0.'), { code: 'VALIDATION_ERROR' }));

    const error = await facade.updateInvoice(draftInvoice(), {
      reference: 'LC 4471', lines: [{ id: 400, rate: 9 }, { id: 401, rate: 9.1 }],
    }, { rateReason: 'Agreed with the buyer by mail' }).catch((e) => e);

    expect(error.message).toBe('A rate is above 0.');
    expect(error.invoice).toMatchObject({ version: 4, reference: 'LC 4471' });
  });
});

describe('the commands of a draft', () => {
  test('send the invoice\'s version, and the standard layout as no template', async () => {
    inv.changeApiInvoiceTemplate.mockReturnValue(answer(4));
    await facade.changeInvoiceTemplate(draftInvoice(), 'SYSTEM-INVOICE', null);
    expect(inv.changeApiInvoiceTemplate).toHaveBeenCalledWith(77, 3, null, null);

    inv.createApiInvoice.mockReturnValue(answer(0));
    await facade.createInvoice({ plIds: [21], templateId: 'SYSTEM-INVOICE' });
    expect(inv.createApiInvoice).toHaveBeenCalledWith({ plIds: [21], templateId: null });

    inv.overrideApiFx.mockReturnValue(answer(4));
    await facade.overrideInvoiceFx(draftInvoice(), 90.5, 'Bank rate agreed for this lot');
    expect(inv.overrideApiFx).toHaveBeenCalledWith(77, 3, 90.5, 'Bank rate agreed for this lot');

    inv.regenerateApiInvoice.mockReturnValue(answer(4));
    await facade.regenerateInvoiceLines(draftInvoice(), { grain: { mode: 'PER_SIZE' }, reason: 'Customs wants a line per size' });
    expect(inv.regenerateApiInvoice).toHaveBeenCalledWith(77, 3, { grain: { mode: 'PER_SIZE' }, reason: 'Customs wants a line per size' });

    inv.acknowledgeApiInvoiceFinding.mockReturnValue(answer(4));
    const finding = { code: 'V-10', targetKey: 'V-10|INVOICE_TOTAL:cartons' };
    await facade.acknowledgeInvoiceWarning(draftInvoice(), finding, 'One carton is a sample box');
    expect(inv.acknowledgeApiInvoiceFinding).toHaveBeenCalledWith(77, 3, finding, 'One carton is a sample box');
    expect(shipments.getApiShipment).not.toHaveBeenCalled();
    // A draft's commands leave its shipment as it is
    expect(preview.openShipmentsChanged).not.toHaveBeenCalled();
  });

  test('one invoice is the server\'s answer as it is', async () => {
    const reply = draftInvoice({ version: 9 });
    inv.getApiInvoice.mockResolvedValue(reply);
    expect(await facade.getInvoice(77)).toBe(reply);
    expect(inv.getApiInvoice).toHaveBeenCalledWith(77);
  });
});

describe('the lifecycle', () => {
  test('finalise, release and cancel answer as the server does, read no shipment, and have the preview read again',
    async () => {
      inv.finaliseApiInvoice.mockReturnValue(answer(4, { status: 'FINAL', invoiceNo: 'EXP/26-27/1061' }));
      const final = await facade.changeInvoiceStatus(draftInvoice(), 'FINAL');
      expect(inv.finaliseApiInvoice).toHaveBeenCalledWith(77, 3);
      expect(final).toEqual(draftInvoice({ version: 4, status: 'FINAL', invoiceNo: 'EXP/26-27/1061' }));

      inv.releaseApiInvoice.mockReturnValue(answer(5, { status: 'EXPORTED' }));
      await facade.markInvoiceExported(final);
      expect(inv.releaseApiInvoice).toHaveBeenCalledWith(77, 4, undefined);

      inv.cancelApiInvoice.mockReturnValue(answer(6, { status: 'CANCELLED' }));
      await facade.changeInvoiceStatus({ ...final, version: 5 }, 'CANCELLED', { reason: 'Buyer cancelled the order' });
      expect(inv.cancelApiInvoice).toHaveBeenCalledWith(77, 5, 'Buyer cancelled the order');
      expect(shipments.getApiShipment).not.toHaveBeenCalled();
      expect(preview.openShipmentsChanged).toHaveBeenCalledTimes(3);

      await expect(facade.changeInvoiceStatus(draftInvoice(), 'EXPORTED')).rejects.toThrow('not moved to EXPORTED directly');
      expect(preview.openShipmentsChanged).toHaveBeenCalledTimes(3);
    });

  test('a revision answers with the new draft, reads no shipment, and has the preview read again', async () => {
    inv.reviseApiInvoice.mockReturnValue(answer(0, { id: 78, revision: 1 }));
    const draft = await facade.reviseInvoice(draftInvoice({ status: 'FINAL', version: 5 }), 'Buyer asked for a new reference');
    expect(inv.reviseApiInvoice).toHaveBeenCalledWith(77, 5, 'Buyer asked for a new reference');
    expect(draft).toMatchObject({ id: 78, revision: 1 });
    expect(shipments.getApiShipment).not.toHaveBeenCalled();
    expect(preview.openShipmentsChanged).toHaveBeenCalledTimes(1);
  });

  test('a delete by the record, a draft revision\'s too, reads no shipment, and has the preview read again', async () => {
    inv.deleteApiInvoice.mockResolvedValue('');
    await facade.deleteInvoice({ id: 77, version: 3, revision: 0, shipmentId: 7 });
    expect(inv.deleteApiInvoice).toHaveBeenCalledWith(77, 3);

    await facade.deleteInvoice({ id: 78, version: 1, revision: 1, shipmentId: 7 });
    expect(inv.deleteApiInvoice).toHaveBeenCalledWith(78, 1);
    expect(shipments.getApiShipment).not.toHaveBeenCalled();
    expect(preview.openShipmentsChanged).toHaveBeenCalledTimes(2);
  });

  test('a refused action rejects with the server\'s error, and the preview keeps its read', async () => {
    const refusal = Object.assign(new Error('A final invoice cannot be finalised again.'), { code: 'VALIDATION_ERROR' });
    inv.finaliseApiInvoice.mockRejectedValue(refusal);
    await expect(facade.changeInvoiceStatus(draftInvoice(), 'FINAL')).rejects.toBe(refusal);
    inv.deleteApiInvoice.mockRejectedValue(refusal);
    await expect(facade.deleteInvoice({ id: 77, version: 3 })).rejects.toBe(refusal);
    expect(preview.openShipmentsChanged).not.toHaveBeenCalled();
  });
});
