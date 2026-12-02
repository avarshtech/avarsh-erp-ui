// Node-only: the sticker-run REST client against a stubbed axios — each endpoint's method, path,
// parameters and body (the API's fields only), a run shaped as the web app's readers hold one, every
// carton of a run read a page at a time, and a refusal carrying the backend's text and code.
//   npx vitest run src/services/expdoc/stickerRunApi.test.js
import {
  describe, test, expect, vi, beforeEach,
} from 'vitest';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));

vi.mock('../core/axiosInstance.js', () => ({ default: http }));

const stkApi = await import('./stickerRunApi.js');

const BASE = '/export-docs/sticker-runs';
const answer = (data) => Promise.resolve({ data });

/** A reprint of part of PO 4501's cartons, as the server answers it. */
const RUN = {
  id: 71,
  runNo: 'STK/26-27/1001',
  plId: 11,
  plNo: 'PKL/26-27/1003',
  plRevision: 1,
  numberGroup: 'po:4501',
  templateId: 31,
  templateCode: 'JOMO-STK',
  templateRevision: 2,
  scopeMode: 'RANGE',
  scopeFrom: 1,
  scopeTo: 15,
  cartonCount: 15,
  labelCount: 30,
  fromDraft: false,
  isReprint: true,
  reprintReason: 'Labels torn in the container',
  ranges: [{ from: 1, to: 10, reprint: true }, { from: 11, to: 15, reprint: false }],
  cartonLabel: '1–15',
  generatedAt: '2026-12-02T10:05:12.345678',
  generatedBy: 'Asha Raman',
};

const SHAPED = {
  ...RUN,
  generatedAt: '2026-12-02 10:05',
  prints: [
    {
      from: 1, to: 10, reprint: true, at: '2026-12-02 10:05', by: 'Asha Raman',
    },
    {
      from: 11, to: 15, reprint: false, at: '2026-12-02 10:05', by: 'Asha Raman',
    },
  ],
  scope: {
    mode: 'RANGE', from: 1, to: 15, group: 'po:4501',
  },
  templateVersion: 2,
};

beforeEach(() => {
  Object.values(http).forEach((fn) => {
    fn.mockReset();
    fn.mockImplementation(() => answer(RUN));
  });
});

describe('a run as the readers hold one', () => {
  test('its time stamped, its ranges also as prints with when and by whom, its scope and its layout\'s revision', () => {
    expect(stkApi.fromApi(RUN)).toEqual(SHAPED);
  });

  test('a run of all of a continuing list, with the standard layout', () => {
    const run = stkApi.fromApi({
      ...RUN, numberGroup: 'list', scopeMode: 'ALL', scopeFrom: null, scopeTo: null, templateId: null, templateRevision: 1,
    });
    expect(run.scope).toEqual({
      mode: 'ALL', from: null, to: null, group: 'list',
    });
    expect(run.templateVersion).toBe(1);
  });

  test('a run without ranges prints nothing; nothing to shape is passed through', () => {
    expect(stkApi.fromApi({ id: 1 }).prints).toEqual([]);
    expect(stkApi.fromApi(null)).toBeNull();
    expect(stkApi.fromApi('')).toBe('');
  });
});

describe('reads', () => {
  test('the runs: only the filters given, each run shaped', async () => {
    http.get.mockReturnValueOnce(answer({ content: [RUN], totalElements: 1 }));
    const page = await stkApi.searchApiStickerRuns({
      plId: 11, group: 'po:4501', page: 1, size: 50, buyerCode: 'JOMO',
    });

    expect(http.get).toHaveBeenCalledWith(`${BASE}/search`, {
      params: {
        plId: 11, group: 'po:4501', page: 1, size: 50,
      },
      silent: false,
    });
    expect(page).toEqual({ content: [SHAPED], totalElements: 1 });

    http.get.mockReturnValueOnce(answer({ totalElements: 0 }));
    expect(await stkApi.searchApiStickerRuns()).toEqual({ content: [], totalElements: 0 });
    expect(http.get).toHaveBeenLastCalledWith(`${BASE}/search`, { params: { page: 0, size: 20 }, silent: false });

    http.get.mockReturnValueOnce(answer({ content: [] }));
    await stkApi.searchApiStickerRuns({
      plNo: 'PKL/26-27/1003', group: '', shipmentId: 4, templateId: 31, branchId: 2,
    }, { silent: true });
    expect(http.get).toHaveBeenLastCalledWith(`${BASE}/search`, {
      params: {
        plNo: 'PKL/26-27/1003', shipmentId: 4, templateId: 31, branchId: 2, page: 0, size: 20,
      },
      silent: true,
    });
  });

  test('the runs per template, quietly when asked; one run, with its layout', async () => {
    http.get.mockReturnValueOnce(answer({ 31: 4 }));
    expect(await stkApi.getApiStickerTemplateUsage({ silent: true })).toEqual({ 31: 4 });
    expect(http.get).toHaveBeenCalledWith(`${BASE}/template-usage`, { silent: true });

    http.get.mockReturnValueOnce(answer({ ...RUN, templateSnapshot: { templateCode: 'JOMO-STK' } }));
    expect(await stkApi.getApiStickerRun(71)).toEqual({ ...SHAPED, templateSnapshot: { templateCode: 'JOMO-STK' } });
    expect(http.get).toHaveBeenLastCalledWith(`${BASE}/71`);
  });

  test('the pre-flight: the list, the scope, and only the options given; the faces as a repeated parameter', async () => {
    http.get.mockReturnValue(answer({ canPrint: true, needs: ['PRINT'] }));
    expect(await stkApi.getApiStickerPreflight(11)).toEqual({ canPrint: true, needs: ['PRINT'] });
    expect(http.get).toHaveBeenLastCalledWith(`${BASE}/preflight`, {
      params: { plId: 11, mode: 'ALL' },
      paramsSerializer: { indexes: null },
      silent: false,
    });

    await stkApi.getApiStickerPreflight(11, {
      scope: {
        mode: 'RANGE', from: 1, to: 40, group: 'po:4501',
      },
      templateId: 31,
      faceKeys: ['MAIN', 'SIDE'],
      printBarcodes: false,
    }, { silent: true });
    expect(http.get).toHaveBeenLastCalledWith(`${BASE}/preflight`, {
      params: {
        plId: 11, mode: 'RANGE', from: 1, to: 40, group: 'po:4501', templateId: 31, faceKeys: ['MAIN', 'SIDE'], printBarcodes: false,
      },
      paramsSerializer: { indexes: null },
      silent: true,
    });

    // No face ticked is sent as an empty value; a range's ends only for a range
    await stkApi.getApiStickerPreflight(11, { scope: { mode: 'ALL', from: 3, to: 9 }, faceKeys: [] });
    expect(http.get).toHaveBeenLastCalledWith(`${BASE}/preflight`, {
      params: { plId: 11, mode: 'ALL', faceKeys: '' },
      paramsSerializer: { indexes: null },
      silent: false,
    });
    // A range still being typed sends the end it has
    await stkApi.getApiStickerPreflight(11, { scope: { mode: 'RANGE', from: 5, to: '' } });
    expect(http.get).toHaveBeenLastCalledWith(`${BASE}/preflight`, {
      params: { plId: 11, mode: 'RANGE', from: 5 },
      paramsSerializer: { indexes: null },
      silent: false,
    });
  });

  test('a page of cartons, with the context they render in', async () => {
    const page = { cartons: [{ cartonNo: 5, season: 'SS27' }], total: 4, context: { buyer: { name: 'JOMO BV' } } };
    http.get.mockReturnValueOnce(answer(page));
    expect(await stkApi.getApiStickerCartons(11, {
      scope: {
        mode: 'RANGE', from: 5, to: 8, group: 'po:4501',
      },
      page: 1,
      size: 4,
    })).toEqual(page);
    expect(http.get).toHaveBeenCalledWith(`${BASE}/cartons`, {
      params: {
        plId: 11, mode: 'RANGE', from: 5, to: 8, group: 'po:4501', page: 1, size: 4,
      },
      silent: false,
    });

    http.get.mockReturnValueOnce(answer(page));
    await stkApi.getApiStickerCartons(11);
    expect(http.get).toHaveBeenLastCalledWith(`${BASE}/cartons`, {
      params: {
        plId: 11, mode: 'ALL', page: 0, size: 8,
      },
      silent: false,
    });
  });

  test('every carton of a run: the first page, then the rest together, in carton order, with the first page\'s context', async () => {
    const context = { buyer: { name: 'JOMO BV' } };
    http.get.mockImplementation((url, { params }) => answer({
      cartons: [{ cartonNo: params.page * 1000 + 1 }],
      total: 2500,
      context: params.page === 0 ? context : { other: true },
    }));

    const all = await stkApi.getAllApiStickerCartons(11, { scope: { mode: 'ALL', group: 'po:4501' } });

    expect(all).toEqual({
      cartons: [{ cartonNo: 1 }, { cartonNo: 1001 }, { cartonNo: 2001 }], total: 2500, context,
    });
    expect(http.get).toHaveBeenCalledTimes(3);
    [0, 1, 2].forEach((page) => expect(http.get).toHaveBeenCalledWith(`${BASE}/cartons`, {
      params: {
        plId: 11, mode: 'ALL', group: 'po:4501', page, size: stkApi.CARTON_PAGE_MAX,
      },
      silent: false,
    }));

    http.get.mockReset();
    http.get.mockReturnValueOnce(answer({ cartons: [], total: 0, context }));
    expect(await stkApi.getAllApiStickerCartons(11)).toEqual({ cartons: [], total: 0, context });
    expect(http.get).toHaveBeenCalledTimes(1);
  });
});

describe('making a run', () => {
  test('the API\'s fields only: the version read, the scope, the options, the answers and the reasons', async () => {
    const run = await stkApi.createApiStickerRun({
      plId: 11,
      plVersion: 3,
      templateId: 31,
      scope: {
        mode: 'RANGE', from: 1, to: 10, group: 'po:4501',
      },
      paper: ' A4_2UP ',
      faceKeys: ['MAIN'],
      askValues: { lot: 'L-7' },
      printBarcodes: true,
      overrideReason: '   ',
      reprintReason: ' Labels torn in the container ',
      // What the web app's own run carried, which the server works out itself
      isReprint: true,
      askLabels: { lot: 'LOT' },
      exporter: { name: 'Avarsh Exports' },
    });

    expect(http.post).toHaveBeenCalledWith(BASE, {
      plId: 11,
      plVersion: 3,
      templateId: 31,
      group: 'po:4501',
      mode: 'RANGE',
      from: 1,
      to: 10,
      paper: 'A4_2UP',
      faceKeys: ['MAIN'],
      askValues: { lot: 'L-7' },
      printBarcodes: true,
      overrideReason: null,
      reprintReason: 'Labels torn in the container',
    }, { silent: false });
    expect(run).toEqual(SHAPED);
  });

  test('the defaults: all of the list\'s first group, the standard layout, every face, the list\'s barcode default', async () => {
    await stkApi.createApiStickerRun({
      plId: 11, plVersion: 3, scope: { mode: 'ALL', from: 4, to: 9 },
    }, { silent: true });
    expect(http.post).toHaveBeenCalledWith(BASE, {
      plId: 11,
      plVersion: 3,
      templateId: null,
      group: null,
      mode: 'ALL',
      from: null,
      to: null,
      paper: null,
      faceKeys: null,
      askValues: {},
      printBarcodes: null,
      overrideReason: null,
      reprintReason: null,
    }, { silent: true });
  });
});

describe('a refusal', () => {
  test('carries the backend\'s text as its message and its error code', async () => {
    const refused = Object.assign(new Error('Request failed with status code 422'), {
      isAxiosError: true,
      errorMessage: 'Cartons 1–10 were printed before: reprinting them needs a reason of at least 10 characters',
      response: {
        status: 422,
        data: { error: 'RULE_VIOLATION', message: 'Cartons 1–10 were printed before: reprinting them needs a reason of at least 10 characters' },
      },
    });
    http.post.mockReturnValueOnce(Promise.reject(refused));
    await expect(stkApi.createApiStickerRun({ plId: 11, plVersion: 3 })).rejects.toMatchObject({
      message: 'Cartons 1–10 were printed before: reprinting them needs a reason of at least 10 characters',
      code: 'RULE_VIOLATION',
      isAxiosError: true,
    });
  });

  test('without the backend\'s text keeps axios\'s own, and no code', async () => {
    const offline = Object.assign(new Error('Network Error'), { isAxiosError: true });
    http.get.mockReturnValueOnce(Promise.reject(offline));
    const error = await stkApi.getApiStickerPreflight(11).catch((e) => e);
    expect(error.message).toBe('Network Error');
    expect(error.code).toBeUndefined();
  });
});
