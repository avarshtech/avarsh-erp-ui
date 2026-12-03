// Node-only: the template preview's sample document, and the open shipments it reads for its header (Export Docs
// Phase 8). The sample cartons are dated from today, so the day is fixed.
//   npx vitest run src/services/expdoc/expDocSample.test.js
import {
  describe, test, expect, vi, beforeEach, afterAll,
} from 'vitest';

const api = vi.hoisted(() => ({ searchApiShipments: vi.fn() }));
const user = vi.hoisted(() => ({ viewable: new Set(), branch: null }));

vi.mock('./shipmentApi.js', () => api);
vi.mock('../../utils/permissions.js', () => ({
  hasPermission: (key, operation) => operation === 'view' && user.viewable.has(key),
}));

// Export Docs Phase 8, step D only: today's preview reads its shipments through the browser store's mirror. E deletes
// this mock, and the comparisons that need it, with the store.
const mirror = vi.hoisted(() => ({ shipments: [] }));
vi.mock('./expDocShipmentMirror.js', () => ({ mirroredShipments: () => mirror.shipments.map((s) => ({ ...s })) }));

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
  mirror.shipments = [];
  sample.clearOpenShipments();
});

afterAll(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the sample document', () => {
  test('a buyer\'s template: that buyer\'s cartons, headed by the buyer\'s first open shipment', () => {
    const s = sample.buildTemplateSample(JOMO_TEMPLATE, [OTHER_OPEN, JOMO_OPEN, JOMO_LATER]);

    expect(s).toMatchObject({ docType: 'PACKING_LIST', template: JOMO_TEMPLATE, empty: false });
    expect(s.entry).toEqual({
      garmentName: "Men's Slim Fit Polo", compositionText: '95% COTTON 5% ELASTANE', orderNo: 'SG/26-27/1042',
    });
    expect(s.pl).toMatchObject({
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
      finalSnapshot: null,
      template: JOMO_TEMPLATE,
      templateId: 31,
      templateVersion: 2,
    });
    expect(s.pl.sections.map(({ key, title, order }) => [key, title, order])).toEqual([
      ['MAIN', 'Main cartons', 0],
      ['EXTRA', 'Extra cartons', 1],
    ]);
    expect(rowsOf(s.pl)).toEqual([
      ['MAIN', 'SOLID', 1, 47, 'Navy'],
      ['MAIN', 'RATIO', 48, 57, 'Flame Scarlet 18-1662 TCX'],
      ['MAIN', 'MIXED', 58, 60, null],
      ['EXTRA', 'EXTRA', 61, 61, 'Navy'],
    ]);
    expect(s.pl.sections[0].rows[0]).toMatchObject({
      danNo: 'DAN-4471',
      buyerPoNo: 'PO-884213',
      destination: 'Rotterdam',
      sizeQty: { M: 10, L: 20, XL: 30 },
      netWeightKg: 12.48,
      grossWeightKg: 13.5,
    });
    expect(s.pl.sections.flatMap((section) => section.rows).map((r) => [r.sourceEntryId, r.sourceEntryNo]))
      .toEqual(Array(4).fill([1, 'CPK/26-27/1001']));
    expect(s.pl.orderBreakdown).toHaveLength(7);
    expect(s.shipment).toEqual({ ...JOMO_OPEN, orderNos: ['SG/26-27/1042'], containerCount: 1 });
    expect(s).not.toHaveProperty('styleByEntry');
  });

  test('a template whose buyer code the samples lack: the cartons matched on the buyer\'s name', () => {
    const s = sample.buildTemplateSample(VGT_TEMPLATE, [JOMO_OPEN, VGT_OPEN]);

    expect(s.pl).toMatchObject({
      buyerCode: 'VGT',
      buyerName: 'Van Gennip Textiles BV',
      sizes: KIDS_EU,
      orderNos: ['SG/26-27/1055'],
      shipmentNo: 'SHP/26-27/1008',
      shipmentId: 8,
    });
    expect(rowsOf(s.pl)).toEqual([
      ['MAIN', 'SOLID', 1, 300, 'Ecru'],
      ['MAIN', 'SOLID', 301, 600, 'Ecru'],
      ['MAIN', 'SOLID', 601, 860, 'Dusty Rose'],
      ['MAIN', 'SOLID', 861, 900, 'Dusty Rose'],
    ]);
    expect(s.entry.garmentName).toBe("Girls' Printed Tee");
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

    expect(s.docType).toBe('STICKER');
    expect(s.pl).toMatchObject({ buyerCode: 'PRENATAL', sizes: BABY, orderNos: ['SG/26-27/1061'], shipmentNo: null });
    expect(rowsOf(s.pl)).toEqual([
      ['MAIN', 'MPB', 1, 24, 'White'],
      ['MAIN', 'SOLID', 25, 36, 'Soft Blue'],
    ]);
    expect(s.styleByEntry).toEqual({
      3: {
        styleNo: 'ST-2026-0588', garmentName: 'Baby 3-pack Bodysuit', compositionText: '100% COTTON INTERLOCK', season: 'SS27',
      },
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

// Export Docs Phase 8, step D only: today's preview (expDocMockSamples, over the store and its mirror) builds the same
// document from the same shipments. E deletes this block with them; the pins above stay.
describe('the same document as today\'s preview (step D only)', () => {
  test('the sample cartons are today\'s, field for field, the ones the preview never prints included', async () => {
    const { buildSampleEntries: todays } = await import('./expDocMockData.js');
    const { buildSampleEntries } = await import('./expDocSampleEntries.js');

    expect(buildSampleEntries()).toStrictEqual(todays());
  });

  test.each([
    ['a buyer\'s template', JOMO_TEMPLATE, [OTHER_OPEN, JOMO_OPEN, JOMO_LATER]],
    ['a buyer matched on name', VGT_TEMPLATE, [JOMO_OPEN, VGT_OPEN]],
    ['a buyer the samples lack', NEW_BUYER_TEMPLATE, [OTHER_OPEN, JOMO_LATER]],
    ['a template under import review', REVIEW_TEMPLATE, [OTHER_OPEN, JOMO_OPEN]],
    ['a sticker template', STICKER_TEMPLATE, []],
    ['no open shipment at all', JOMO_TEMPLATE, []],
  ])('%s', async (_, template, shipments) => {
    const { getTemplateSample } = await import('./expDocMockSamples.js');
    mirror.shipments = shipments;

    expect(sample.buildTemplateSample(template, shipments)).toStrictEqual(await getTemplateSample(template));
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
});
