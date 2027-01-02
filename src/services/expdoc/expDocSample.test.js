// Node-only: the template preview's sample document, and the open shipments it reads for its header (Export Docs
// Phase 8). The sample cartons are dated from today, so the day is fixed. They are pinned whole in
// expDocSampleEntries.golden.json, written in step E from the retired browser store's expDocMockData.js, and each
// distinct sample is pinned whole against them: the preview prints what it printed before.
//   npx vitest run src/services/expdoc/expDocSample.test.js
import {
  describe, test, expect, vi, beforeEach, afterAll,
} from 'vitest';
import { readFileSync } from 'node:fs';

const api = vi.hoisted(() => ({ searchApiShipments: vi.fn() }));
const user = vi.hoisted(() => ({ viewable: new Set(), branch: null }));

vi.mock('./shipmentApi.js', () => api);
vi.mock('../../utils/permissions.js', () => ({
  hasPermission: (key, operation) => operation === 'view' && user.viewable.has(key),
}));

vi.stubGlobal('localStorage', {
  getItem: (key) => (key === 'activeBranchId' ? user.branch : null),
  removeItem: () => {},
});
// Where the app announces a new session and a branch reset
vi.stubGlobal('window', new EventTarget());

const NOW = new Date(2026, 5, 15, 12, 0, 0);
vi.useFakeTimers({ toFake: ['Date'] });
vi.setSystemTime(NOW);

const sample = await import('./expDocSample.js');
const { buildSampleEntries } = await import('./expDocSampleEntries.js');

/** The sample cartons as the retired browser store built them on NOW. */
const GOLDEN = JSON.parse(readFileSync(new URL('./expDocSampleEntries.golden.json', import.meta.url), 'utf8'));
const goldenEntry = (buyerCode) => GOLDEN.find((e) => e.buyerCode === buyerCode);
/** A sample's carton rows: its entry's groups, each naming the entry it came from. */
const rowsFrom = (entry) => entry.groups.map((g) => ({ ...g, sourceEntryId: entry.id, sourceEntryNo: entry.packingNo }));

/** Frozen all the way down, so code that changed a shipment or template it was given would fail here. */
const frozen = (value) => {
  Object.values(value).forEach((v) => { if (v && typeof v === 'object') frozen(v); });
  return Object.freeze(value);
};

const JOMO_OPEN = frozen({
  id: 5,
  shipmentNo: 'SHP/26-27/1005',
  status: 'OPEN',
  buyerId: 7,
  buyerName: 'JOMO BV',
  consignee: { name: 'JOMO BV', lines: ['Keizersgracht 1', 'Amsterdam'] },
  notify: null,
  orders: [{ orderId: 1, orderNo: 'SG/26-27/1042' }],
  containerNos: ['MSCU1234567'],
});
const JOMO_LATER = frozen({
  id: 6, shipmentNo: 'SHP/26-27/1006', status: 'OPEN', buyerId: 7, buyerName: 'JOMO BV', orders: [], containerNos: [],
});
const VGT_OPEN = frozen({
  id: 8,
  shipmentNo: 'SHP/26-27/1008',
  status: 'OPEN',
  buyerId: 11,
  buyerName: 'Van Gennip Textiles BV',
  orders: [{ orderId: 4, orderNo: 'SG/26-27/1055' }],
  containerNos: [],
});
const OTHER_OPEN = frozen({
  id: 9, shipmentNo: 'SHP/26-27/1009', status: 'OPEN', buyerId: 12, buyerName: 'Nordic Kids AB', orders: [], containerNos: [],
});

const JOMO_TEMPLATE = frozen({
  id: 31, version: 2, docType: 'PACKING_LIST', buyerId: 7, buyerCode: 'JOMO', buyerName: 'JOMO BV',
});
const VGT_TEMPLATE = frozen({
  id: 40, version: 1, docType: 'PACKING_LIST', buyerId: 11, buyerCode: 'VGT-NL', buyerName: 'Van Gennip Textiles BV',
});
const NEW_BUYER_TEMPLATE = frozen({
  id: 50, version: 3, docType: 'INVOICE', buyerId: 99, buyerCode: 'ZARA', buyerName: 'Zara SA',
});
// What the import review previews (TemplatePrintPreview): no id, version or buyer id
const REVIEW_TEMPLATE = frozen({ docType: 'PACKING_LIST', buyerName: 'JOMO BV', buyerCode: 'JOMO' });
const STICKER_TEMPLATE = frozen({
  id: 60, version: 1, docType: 'STICKER', buyerId: 13, buyerCode: 'PRENATAL', buyerName: 'Prénatal Moeder en Kind BV',
});

const MENS = ['M', 'L', 'XL', 'XXL', 'XXXL'];
const KIDS_EU = ['74', '80', '86', '92', '98', '104', '110', '116', '122', '128', '134', '140'];
const BABY = ['50/56', '62/68', '74/80', '86/92'];

/** Each carton row as [section, packing type, first carton, last carton, colour]. */
const rowsOf = (pl) => pl.sections.flatMap((section) => section.rows
  .map((r) => [section.key, r.packingType, r.cartonFrom, r.cartonTo, r.colorName]));

/** The API's page of shipments. */
const page = (...rows) => ({ content: rows, totalElements: rows.length, totalPages: 1, size: 200, number: 0 });

beforeEach(() => {
  vi.setSystemTime(NOW);
  api.searchApiShipments.mockReset();
  user.viewable = new Set(['export-shipments']);
  user.branch = '3';
  sample.clearOpenShipments();
});

afterAll(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the sample document', () => {
  test('the sample cartons are the retired browser store\'s, field for field, the ones the preview never prints included',
    () => {
      // As the preview takes them: a JSON copy
      expect(JSON.parse(JSON.stringify(buildSampleEntries()))).toStrictEqual(GOLDEN);
      expect(GOLDEN.map((e) => [e.id, e.packingNo, e.buyerCode])).toEqual([
        [1, 'CPK/26-27/1001', 'JOMO'], [2, 'CPK/26-27/1002', 'VGT'], [3, 'CPK/26-27/1003', 'PRENATAL'],
      ]);
    });

  test('a buyer\'s template: that buyer\'s cartons, headed by the buyer\'s first open shipment', () => {
    const s = sample.buildTemplateSample(JOMO_TEMPLATE, [OTHER_OPEN, JOMO_OPEN, JOMO_LATER]);

    expect(rowsOf(s.pl)).toEqual([
      ['MAIN', 'SOLID', 1, 47, 'Navy'],
      ['MAIN', 'RATIO', 48, 57, 'Flame Scarlet 18-1662 TCX'],
      ['MAIN', 'MIXED', 58, 60, null],
      ['EXTRA', 'EXTRA', 61, 61, 'Navy'],
    ]);
    const jomo = goldenEntry('JOMO');
    const rows = rowsFrom(jomo);
    expect(s).toStrictEqual({
      docType: 'PACKING_LIST',
      template: JOMO_TEMPLATE,
      pl: {
        id: 0,
        plNo: 'PKL/SAMPLE/0001',
        plDate: '2026-06-15',
        status: 'DRAFT',
        buyerCode: 'JOMO',
        buyerName: 'JOMO BV',
        shipmentNo: 'SHP/26-27/1005',
        shipmentId: 5,
        sizes: MENS,
        orderNos: ['SG/26-27/1042'],
        orderBreakdown: jomo.orderBreakdown,
        sections: [
          { key: 'MAIN', title: 'Main cartons', order: 0, rows: rows.slice(0, 3) },
          { key: 'EXTRA', title: 'Extra cartons', order: 1, rows: rows.slice(3) },
        ],
        finalSnapshot: null,
        template: JOMO_TEMPLATE,
        templateId: 31,
        templateVersion: 2,
      },
      shipment: { ...JOMO_OPEN, orderNos: ['SG/26-27/1042'], containerCount: 1 },
      entry: { garmentName: "Men's Slim Fit Polo", compositionText: '95% COTTON 5% ELASTANE', orderNo: 'SG/26-27/1042' },
      empty: false,
    });
    expect(jomo.orderBreakdown).toHaveLength(7);
  });

  test('a template whose buyer code the samples lack: the cartons matched on the buyer\'s name', () => {
    const s = sample.buildTemplateSample(VGT_TEMPLATE, [JOMO_OPEN, VGT_OPEN]);

    expect(rowsOf(s.pl)).toEqual([
      ['MAIN', 'SOLID', 1, 300, 'Ecru'],
      ['MAIN', 'SOLID', 301, 600, 'Ecru'],
      ['MAIN', 'SOLID', 601, 860, 'Dusty Rose'],
      ['MAIN', 'SOLID', 861, 900, 'Dusty Rose'],
    ]);
    const vgt = goldenEntry('VGT');
    expect(s).toStrictEqual({
      docType: 'PACKING_LIST',
      template: VGT_TEMPLATE,
      pl: {
        id: 0,
        plNo: 'PKL/SAMPLE/0001',
        plDate: '2026-06-15',
        status: 'DRAFT',
        buyerCode: 'VGT',
        buyerName: 'Van Gennip Textiles BV',
        shipmentNo: 'SHP/26-27/1008',
        shipmentId: 8,
        sizes: KIDS_EU,
        orderNos: ['SG/26-27/1055'],
        orderBreakdown: vgt.orderBreakdown,
        sections: [{ key: 'MAIN', title: 'Main cartons', order: 0, rows: rowsFrom(vgt) }],
        finalSnapshot: null,
        template: VGT_TEMPLATE,
        templateId: 40,
        templateVersion: 1,
      },
      shipment: {
        ...VGT_OPEN, consignee: null, notify: null, orderNos: ['SG/26-27/1055'], containerCount: 0,
      },
      entry: { garmentName: "Girls' Printed Tee", compositionText: vgt.compositionText, orderNo: 'SG/26-27/1055' },
      empty: false,
    });
  });

  test('a buyer the samples lack: the first sample buyer\'s cartons, headed by that buyer\'s shipment if one is open',
    () => {
      const without = sample.buildTemplateSample(NEW_BUYER_TEMPLATE, [OTHER_OPEN]);
      expect(without).toMatchObject({ docType: 'INVOICE', empty: false });
      expect(without.pl).toMatchObject({ buyerCode: 'JOMO', shipmentNo: null, shipmentId: null, templateId: 50 });
      // No shipment: the preview prints dashes
      expect(without.shipment).toBeNull();

      expect(sample.buildTemplateSample(NEW_BUYER_TEMPLATE, [OTHER_OPEN, JOMO_LATER]).pl.shipmentNo)
        .toBe('SHP/26-27/1006');
    });

  test('a template under import review, without a buyer id: the shipment is matched on the sample buyer\'s name', () => {
    const s = sample.buildTemplateSample(REVIEW_TEMPLATE, [OTHER_OPEN, JOMO_OPEN]);

    expect(s.pl).toMatchObject({ buyerCode: 'JOMO', shipmentNo: 'SHP/26-27/1005', shipmentId: 5 });
    expect(s.pl.templateId).toBeUndefined();
    expect(s.pl.templateVersion).toBeUndefined();
  });

  test('a sticker template also gets the style and season its cartons print', () => {
    const s = sample.buildTemplateSample(STICKER_TEMPLATE, []);

    expect(rowsOf(s.pl)).toEqual([
      ['MAIN', 'MPB', 1, 24, 'White'],
      ['MAIN', 'SOLID', 25, 36, 'Soft Blue'],
    ]);
    const prenatal = goldenEntry('PRENATAL');
    expect(s).toStrictEqual({
      docType: 'STICKER',
      template: STICKER_TEMPLATE,
      pl: {
        id: 0,
        plNo: 'PKL/SAMPLE/0001',
        plDate: '2026-06-15',
        status: 'DRAFT',
        buyerCode: 'PRENATAL',
        buyerName: prenatal.buyerName,
        shipmentNo: null,
        shipmentId: null,
        sizes: BABY,
        orderNos: ['SG/26-27/1061'],
        orderBreakdown: prenatal.orderBreakdown,
        sections: [{ key: 'MAIN', title: 'Main cartons', order: 0, rows: rowsFrom(prenatal) }],
        finalSnapshot: null,
        template: STICKER_TEMPLATE,
        templateId: 60,
        templateVersion: 1,
      },
      shipment: null,
      entry: { garmentName: 'Baby 3-pack Bodysuit', compositionText: '100% COTTON INTERLOCK', orderNo: 'SG/26-27/1061' },
      styleByEntry: {
        3: {
          styleNo: 'ST-2026-0588', garmentName: 'Baby 3-pack Bodysuit', compositionText: '100% COTTON INTERLOCK', season: 'SS27',
        },
      },
      empty: false,
    });
  });

  test('a sample is the caller\'s to change: the next one is as before', () => {
    const first = sample.buildTemplateSample(JOMO_TEMPLATE, [JOMO_OPEN]);
    first.pl.sizes.push('XS');
    first.pl.sections[0].rows[0].cartonTo = 999;
    first.pl.orderBreakdown.length = 0;
    first.shipment.orderNos.push('SG/26-27/9999');
    first.template.docType = 'INVOICE';

    const second = sample.buildTemplateSample(JOMO_TEMPLATE, [JOMO_OPEN]);
    expect(second.pl.sizes).toEqual(MENS);
    expect(second.pl.sections[0].rows[0].cartonTo).toBe(47);
    expect(second.pl.orderBreakdown).toHaveLength(7);
    expect(second.shipment.orderNos).toEqual(['SG/26-27/1042']);
    expect(second.template.docType).toBe('PACKING_LIST');
  });
});

describe('the open shipments the preview reads', () => {
  test('someone with view on no export document (templates aside) asks nothing and gets none', async () => {
    user.viewable = new Set(['export-templates']);

    expect(await sample.openShipmentsForSample()).toEqual([]);
    expect(api.searchApiShipments).not.toHaveBeenCalled();
  });

  test.each(['export-shipments', 'export-packing-list', 'export-invoice', 'export-stickers'])(
    'view on %s reads the OPEN shipments, quietly and briefly, in the API\'s order',
    async (key) => {
      user.viewable = new Set([key]);
      api.searchApiShipments.mockResolvedValue(page(JOMO_LATER, JOMO_OPEN));

      expect(await sample.openShipmentsForSample()).toEqual([JOMO_LATER, JOMO_OPEN]);
      expect(api.searchApiShipments).toHaveBeenCalledWith({ status: 'OPEN', size: 200 }, { silent: true, timeout: 10000 });
    },
  );

  test('one read serves everyone for 30 s, and those asking while it runs share it', async () => {
    api.searchApiShipments.mockResolvedValue(page(JOMO_OPEN));

    expect(await Promise.all([sample.openShipmentsForSample(), sample.openShipmentsForSample()]))
      .toEqual([[JOMO_OPEN], [JOMO_OPEN]]);
    vi.setSystemTime(NOW.getTime() + 29_999);
    await sample.openShipmentsForSample();
    expect(api.searchApiShipments).toHaveBeenCalledTimes(1);

    vi.setSystemTime(NOW.getTime() + 30_000);
    await sample.openShipmentsForSample();
    expect(api.searchApiShipments).toHaveBeenCalledTimes(2);
  });

  test('another working branch reads its own', async () => {
    api.searchApiShipments.mockResolvedValueOnce(page(JOMO_OPEN)).mockResolvedValueOnce(page(VGT_OPEN));

    expect(await sample.openShipmentsForSample()).toEqual([JOMO_OPEN]);
    user.branch = '4';
    expect(await sample.openShipmentsForSample()).toEqual([VGT_OPEN]);
    expect(api.searchApiShipments).toHaveBeenCalledTimes(2);
  });

  test('a failed read is no error: none to start with, and no new try for 5 s', async () => {
    api.searchApiShipments.mockRejectedValue(new Error('timeout of 10000ms exceeded'));

    await expect(sample.openShipmentsForSample()).resolves.toEqual([]);
    vi.setSystemTime(NOW.getTime() + 4_999);
    await expect(sample.openShipmentsForSample()).resolves.toEqual([]);
    expect(api.searchApiShipments).toHaveBeenCalledTimes(1);

    vi.setSystemTime(NOW.getTime() + 5_000);
    api.searchApiShipments.mockResolvedValue(page(JOMO_OPEN));
    await expect(sample.openShipmentsForSample()).resolves.toEqual([JOMO_OPEN]);
  });

  test('after a good read, a failed one answers the last good rows of the same branch, and none of another', async () => {
    api.searchApiShipments.mockResolvedValueOnce(page(JOMO_OPEN));
    await sample.openShipmentsForSample();

    vi.setSystemTime(NOW.getTime() + 30_000);
    api.searchApiShipments.mockRejectedValue(new Error('Network Error'));
    expect(await sample.openShipmentsForSample()).toEqual([JOMO_OPEN]);

    user.branch = '4';
    expect(await sample.openShipmentsForSample()).toEqual([]);
  });

  test('what it answers is the caller\'s to change: the next answer is as read', async () => {
    api.searchApiShipments.mockResolvedValue(page(JOMO_OPEN));

    const first = await sample.openShipmentsForSample();
    first[0].status = 'CLOSED';
    first[0].orders.push({ orderId: 2, orderNo: 'SG/26-27/9999' });

    expect(await sample.openShipmentsForSample()).toEqual([JOMO_OPEN]);
    expect(api.searchApiShipments).toHaveBeenCalledTimes(1);
  });

  test('a new session or a branch reset forgets what was read, and a read under way then keeps nothing', async () => {
    api.searchApiShipments.mockResolvedValue(page(JOMO_OPEN));
    await sample.openShipmentsForSample();
    window.dispatchEvent(new Event('authChange'));
    await sample.openShipmentsForSample();
    expect(api.searchApiShipments).toHaveBeenCalledTimes(2);

    let land;
    api.searchApiShipments.mockReturnValueOnce(new Promise((resolve) => { land = resolve; }));
    window.dispatchEvent(new Event('erp:branch-reset'));
    const underWay = sample.openShipmentsForSample();
    expect(api.searchApiShipments).toHaveBeenCalledTimes(3);
    window.dispatchEvent(new Event('authChange'));
    land(page(OTHER_OPEN));

    // The previous user's read reaches nobody, and the next one asks again
    expect(await underWay).toEqual([]);
    expect(await sample.openShipmentsForSample()).toEqual([JOMO_OPEN]);
    expect(api.searchApiShipments).toHaveBeenCalledTimes(4);
  });

  test('a write that may change the open shipments has the next caller read them again at once, and only once',
    async () => {
      api.searchApiShipments.mockResolvedValueOnce(page(JOMO_OPEN)).mockResolvedValueOnce(page(JOMO_OPEN, JOMO_LATER));

      expect(await sample.openShipmentsForSample()).toEqual([JOMO_OPEN]);
      sample.openShipmentsChanged();
      expect(api.searchApiShipments).toHaveBeenCalledTimes(1);
      expect(await sample.openShipmentsForSample()).toEqual([JOMO_OPEN, JOMO_LATER]);
      expect(await sample.openShipmentsForSample()).toEqual([JOMO_OPEN, JOMO_LATER]);
      expect(api.searchApiShipments).toHaveBeenCalledTimes(2);
    });

  test('a read under way at such a write still answers its callers, and the next caller reads again', async () => {
    let land;
    api.searchApiShipments
      .mockReturnValueOnce(new Promise((resolve) => { land = resolve; }))
      .mockResolvedValueOnce(page(JOMO_LATER));

    const underWay = sample.openShipmentsForSample();
    expect(api.searchApiShipments).toHaveBeenCalledTimes(1);
    sample.openShipmentsChanged();
    land(page(JOMO_OPEN));

    expect(await underWay).toEqual([JOMO_OPEN]);
    expect(await sample.openShipmentsForSample()).toEqual([JOMO_LATER]);
    expect(api.searchApiShipments).toHaveBeenCalledTimes(2);
  });

  test('a write after a failed read does not wait out the 5 s: the next caller tries again', async () => {
    api.searchApiShipments.mockRejectedValueOnce(new Error('Network Error')).mockResolvedValueOnce(page(JOMO_OPEN));

    expect(await sample.openShipmentsForSample()).toEqual([]);
    sample.openShipmentsChanged();
    expect(await sample.openShipmentsForSample()).toEqual([JOMO_OPEN]);
    expect(api.searchApiShipments).toHaveBeenCalledTimes(2);
  });
});
