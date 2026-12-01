// Node-only: the export-invoice REST client against a stubbed axios — each endpoint's method, path,
// parameters and body (the API's fields only, with the version), the times stamped as the web app
// stamps them, and a refusal carrying the backend's text and code.
//   npx vitest run src/services/expdoc/invoiceApi.test.js
import {
  describe, test, expect, vi, beforeEach,
} from 'vitest';

const http = vi.hoisted(() => ({
  get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn(),
}));

vi.mock('../core/axiosInstance.js', () => ({ default: http }));

const invApi = await import('./invoiceApi.js');

const BASE = '/export-docs/invoices';
const answer = (data) => Promise.resolve({ data });

/** The charges as a new draft carries them: each on, at 0, the discount a percentage. */
const CHARGES = {
  discount: { enabled: true, mode: 'PERCENT', value: 0 },
  freight: { enabled: true, value: 0 },
  insurance: { enabled: true, value: 0 },
  other: { enabled: true, value: 0 },
};

beforeEach(() => {
  Object.values(http).forEach((fn) => {
    fn.mockReset();
    fn.mockImplementation(() => answer({ id: 77, version: 6 }));
  });
});

describe('reads', () => {
  test('the register sends only the filters given; each row\'s time is stamped as the web app stamps it', async () => {
    http.get.mockReturnValue(answer({
      content: [{ id: 77, invoiceNo: 'EXP/26-27/1061', updatedAt: '2026-12-01T10:05:12.345678' }], totalElements: 1,
    }));
    const page = await invApi.searchApiInvoices({
      status: 'FINAL', shipmentId: 7, search: 'EXP', page: 1, size: 10, buyerCode: 'KMG',
    });

    expect(http.get).toHaveBeenCalledWith(BASE, {
      params: {
        status: 'FINAL', shipmentId: 7, search: 'EXP', page: 1, size: 10,
      },
    });
    expect(page).toMatchObject({ totalElements: 1, content: [{ id: 77, updatedAt: '2026-12-01 10:05' }] });

    await invApi.searchApiInvoices();
    expect(http.get).toHaveBeenLastCalledWith(BASE, { params: { page: 0, size: 20 } });
    await invApi.searchApiInvoices({ buyerId: 4, branchId: 2 });
    expect(http.get).toHaveBeenLastCalledWith(BASE, {
      params: {
        buyerId: 4, branchId: 2, page: 0, size: 20,
      },
    });
  });

  test('one invoice: every time it keeps stamped; stamped text, the snapshot\'s stamp and the lines left as they are', async () => {
    http.get.mockReturnValue(answer({
      id: 77,
      createdAt: '2026-11-30T09:00:00',
      updatedAt: '2026-12-01T10:05:59.9',
      finalisedAt: '2026-12-01T10:05:00',
      exportedAt: '2026-12-01 11:00',
      cancelledAt: null,
      finalSnapshot: { at: '2026-12-01 10:05', by: 'Asha Raman' },
      lines: [{ id: 400, quantity: 400, rate: 9 }],
    }));
    const inv = await invApi.getApiInvoice(77);

    expect(http.get).toHaveBeenCalledWith(`${BASE}/77`);
    expect(inv).toEqual({
      id: 77,
      createdAt: '2026-11-30 09:00',
      updatedAt: '2026-12-01 10:05',
      finalisedAt: '2026-12-01 10:05',
      exportedAt: '2026-12-01 11:00',
      cancelledAt: null,
      finalSnapshot: { at: '2026-12-01 10:05', by: 'Asha Raman' },
      lines: [{ id: 400, quantity: 400, rate: 9 }],
    });
  });

  test('revisions, and the packing lists a new invoice could take', async () => {
    http.get.mockReturnValueOnce(answer([{ id: 77, revision: 0, finalisedAt: '2026-12-01T10:05:00' }, { id: 78, revision: 1, finalisedAt: null }]));
    expect(await invApi.getApiInvoiceRevisions(77)).toEqual([
      { id: 77, revision: 0, finalisedAt: '2026-12-01 10:05' }, { id: 78, revision: 1, finalisedAt: null },
    ]);
    expect(http.get).toHaveBeenLastCalledWith(`${BASE}/77/revisions`);

    http.get.mockReturnValueOnce(answer({ content: [{ id: 21, plNo: 'PKL/26-27/1021', eligible: true }], totalElements: 1 }));
    expect(await invApi.getApiInvoiceablePls({ shipmentId: 7 })).toMatchObject({ content: [{ id: 21, eligible: true }] });
    expect(http.get).toHaveBeenLastCalledWith(`${BASE}/invoiceable-pls`, { params: { shipmentId: 7, page: 0, size: 50 } });

    await invApi.getApiInvoiceablePls();
    expect(http.get).toHaveBeenLastCalledWith(`${BASE}/invoiceable-pls`, { params: { page: 0, size: 50 } });
  });

  test('the mirror: every invoice, quietly when asked so, times stamped', async () => {
    http.get.mockReturnValueOnce(answer([{ id: 77, createdAt: '2026-11-30T09:00:00', exportedAt: null }]));
    expect(await invApi.getApiInvoiceMirror({ silent: true, timeout: 10000 }))
      .toEqual([{ id: 77, createdAt: '2026-11-30 09:00', exportedAt: null }]);
    expect(http.get).toHaveBeenLastCalledWith(`${BASE}/mirror`, { silent: true, timeout: 10000 });

    http.get.mockReturnValueOnce(answer([]));
    await invApi.getApiInvoiceMirror();
    expect(http.get).toHaveBeenLastCalledWith(`${BASE}/mirror`, { silent: false });
  });

  test('fromApi leaves what is not an invoice as it is', () => {
    expect(invApi.fromApi(null)).toBeNull();
    expect(invApi.fromApi('')).toBe('');
    expect(invApi.fromApi({ id: 77, invoiceDate: '2026-12-01' })).toEqual({ id: 77, invoiceDate: '2026-12-01' });
  });
});

describe('writes send the API\'s fields only, with the version', () => {
  test('create: the packing lists, the template and the date; never the screen\'s own fields', async () => {
    await invApi.createApiInvoice({
      plIds: [21, 22], templateId: 3, buyerCode: 'KMG', shipmentId: 7, invoiceDate: '2026-12-01',
    });
    expect(http.post).toHaveBeenLastCalledWith(BASE, { plIds: [21, 22], templateId: 3, invoiceDate: '2026-12-01' });

    await invApi.createApiInvoice({ plIds: [21] });
    expect(http.post).toHaveBeenLastCalledWith(BASE, { plIds: [21], templateId: null, invoiceDate: null });
  });

  test('the header goes whole with its version; the rest of a decorated invoice stays home', async () => {
    await invApi.updateApiInvoiceHeader(77, {
      id: 77,
      version: 4,
      invoiceDate: '2026-12-01',
      buyerOrderNo: 'ORD/INV-E2E',
      buyerOrderDate: undefined,
      incoterm: 'FOB',
      incotermPlace: 'Chennai Sea',
      paymentTerms: '60 days from B/L',
      countryOfFinalDestination: 'Germany',
      reference: '',
      igstRatePct: 12,
      charges: {
        discount: { enabled: true, mode: 'AMOUNT', value: 120 },
        freight: { enabled: false, value: 0 },
        insurance: { enabled: true, value: 35.5 },
        other: { enabled: true, value: 0 },
      },
      totalsOverride: { cartons: 21, cbm: 0.75 },
      lines: [{ id: 400 }],
      panelFindings: {},
      status: 'DRAFT',
      currency: 'EUR',
      fxRate: 89.35,
    });
    expect(http.put).toHaveBeenCalledWith(`${BASE}/77`, {
      version: 4,
      invoiceDate: '2026-12-01',
      buyerOrderNo: 'ORD/INV-E2E',
      buyerOrderDate: null,
      incoterm: 'FOB',
      incotermPlace: 'Chennai Sea',
      paymentTerms: '60 days from B/L',
      countryOfFinalDestination: 'Germany',
      reference: '',
      igstRatePct: 12,
      charges: {
        discount: { enabled: true, mode: 'AMOUNT', value: 120 },
        freight: { enabled: false, value: 0 },
        insurance: { enabled: true, value: 35.5 },
        other: { enabled: true, value: 0 },
      },
      totalsOverride: {
        cartons: 21, netWeightKg: null, grossWeightKg: null, cbm: 0.75,
      },
    });
  });

  test('every charge goes whole, as a new draft carries it when the invoice has none; no typed totals send none', async () => {
    await invApi.updateApiInvoiceHeader(77, { version: 4, invoiceDate: '2026-12-01', igstRatePct: 5, charges: {} });
    expect(http.put.mock.calls.at(-1)[1]).toMatchObject({ charges: CHARGES, totalsOverride: null });

    await invApi.updateApiInvoiceHeader(77, {
      version: 4, invoiceDate: '2026-12-01', igstRatePct: 5, charges: { discount: { enabled: false, mode: '', value: 2 } },
    });
    expect(http.put.mock.calls.at(-1)[1].charges.discount).toEqual({ enabled: false, mode: 'PERCENT', value: 2 });
  });

  test.each([
    ['override rates', () => invApi.overrideApiRates(77, 6, [{ lineId: 400, rate: 9, quantity: 400 }, { lineId: 401 }],
      'Agreed with the buyer by mail'), `${BASE}/77/rate-override`,
    { version: 6, lines: [{ lineId: 400, rate: 9 }, { lineId: 401, rate: null }], reason: 'Agreed with the buyer by mail' }],
    ['set HS codes', () => invApi.setApiHsCodes(77, 6, [{ lineId: 400, hsCode: ' 61051000 ' }, { lineId: 401, hsCode: '' }, { lineId: 402 }]),
      `${BASE}/77/hs-codes`,
      { version: 6, lines: [{ lineId: 400, hsCode: '61051000' }, { lineId: 401, hsCode: null }, { lineId: 402, hsCode: null }] }],
    ['set the rate by hand', () => invApi.overrideApiFx(77, 6, 90.5, 'Bank rate agreed for this lot'), `${BASE}/77/fx-override`,
      { version: 6, fxRate: 90.5, reason: 'Bank rate agreed for this lot' }],
    ['back to the customs rate', () => invApi.overrideApiFx(77, 6), `${BASE}/77/fx-override`,
      { version: 6, fxRate: null, reason: null }],
    ['change the template', () => invApi.changeApiInvoiceTemplate(77, 6, 14, 'The buyer sent a new layout'), `${BASE}/77/template`,
      { version: 6, templateId: 14, reason: 'The buyer sent a new layout' }],
    ['the standard layout', () => invApi.changeApiInvoiceTemplate(77, 6, null), `${BASE}/77/template`,
      { version: 6, templateId: null, reason: null }],
    ['regenerate', () => invApi.regenerateApiInvoice(77, 6), `${BASE}/77/regenerate`, { version: 6, grain: null, reason: null }],
    ['regenerate at another grain', () => invApi.regenerateApiInvoice(77, 6, {
      grain: { mode: 'PER_SIZE', label: 'Per size' }, reason: 'Customs wants a line per size',
    }), `${BASE}/77/regenerate`, { version: 6, grain: { mode: 'PER_SIZE', groupBy: null }, reason: 'Customs wants a line per size' }],
    ['regenerate grouped', () => invApi.regenerateApiInvoice(77, 6, {
      grain: { mode: 'PER_PO_STYLE', groupBy: ['buyerPoNo', 'styleNo'] }, reason: 'A line per PO and style',
    }), `${BASE}/77/regenerate`,
    { version: 6, grain: { mode: 'PER_PO_STYLE', groupBy: ['buyerPoNo', 'styleNo'] }, reason: 'A line per PO and style' }],
    ['acknowledge', () => invApi.acknowledgeApiInvoiceFinding(77, 6, { code: 'V-10', targetKey: 'V-10|INVOICE_TOTAL:cartons', message: 'm' },
      'One carton is a sample box'), `${BASE}/77/ack`,
    { version: 6, code: 'V-10', targetKey: 'V-10|INVOICE_TOTAL:cartons', reason: 'One carton is a sample box' }],
    ['finalise', () => invApi.finaliseApiInvoice(77, 6), `${BASE}/77/finalise`, { version: 6 }],
    ['release', () => invApi.releaseApiInvoice(77, 6), `${BASE}/77/release`, { version: 6, detail: null }],
    ['release, saying how', () => invApi.releaseApiInvoice(77, 6, 'Couriered to the broker'), `${BASE}/77/release`,
      { version: 6, detail: 'Couriered to the broker' }],
    ['cancel', () => invApi.cancelApiInvoice(77, 6, 'Buyer cancelled the order'), `${BASE}/77/cancel`,
      { version: 6, reason: 'Buyer cancelled the order' }],
    ['revise', () => invApi.reviseApiInvoice(77, 6, 'Buyer asked for a new reference'), `${BASE}/77/revise`,
      { version: 6, reason: 'Buyer asked for a new reference' }],
  ])('%s', async (_, send, url, body) => {
    http.post.mockReturnValueOnce(answer({ id: 77, version: 7, updatedAt: '2026-12-01T10:06:00' }));
    const inv = await send();
    expect(http.post).toHaveBeenCalledWith(url, body);
    // Every command answers with the invoice, stamped
    expect(inv).toEqual({ id: 77, version: 7, updatedAt: '2026-12-01 10:06' });
  });

  test('delete sends the version as a parameter, and answers nothing', async () => {
    http.delete.mockReturnValueOnce(answer(''));
    expect(await invApi.deleteApiInvoice(77, 4)).toBe('');
    expect(http.delete).toHaveBeenCalledWith(`${BASE}/77`, { params: { version: 4 } });
  });
});

describe('a refusal', () => {
  test('carries the backend\'s text as its message and its error code', async () => {
    const refused = Object.assign(new Error('Request failed with status code 409'), {
      isAxiosError: true,
      errorMessage: 'DRAFT-0077 cannot be finalised — 1 issue(s) still open: …',
      response: { status: 409, data: { error: 'CONFLICT', message: 'DRAFT-0077 cannot be finalised — 1 issue(s) still open: …' } },
    });
    http.post.mockReturnValueOnce(Promise.reject(refused));
    await expect(invApi.finaliseApiInvoice(77, 6)).rejects.toMatchObject({
      message: 'DRAFT-0077 cannot be finalised — 1 issue(s) still open: …', code: 'CONFLICT', isAxiosError: true,
    });
  });

  test('without the backend\'s text keeps axios\'s own, and no code', async () => {
    const offline = Object.assign(new Error('Network Error'), { isAxiosError: true });
    http.get.mockReturnValueOnce(Promise.reject(offline));
    const error = await invApi.getApiInvoice(77).catch((e) => e);
    expect(error.message).toBe('Network Error');
    expect(error.code).toBeUndefined();
  });
});
