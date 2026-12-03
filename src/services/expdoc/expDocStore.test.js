// Node-only: the export document store against a stubbed API — the masters loaded and seeded, the template
// preview's sample cartons, and the API's shipments laid over every load from their mirror and never written.
// The packing lists, invoices, sticker runs and Carton Packing entries are the server's to read (Export Docs
// Phase 6): the store holds none of them.
//   npx vitest run src/services/expdoc/expDocStore.test.js
import {
  describe, test, expect, vi, beforeEach,
} from 'vitest';

const api = vi.hoisted(() => ({ list: vi.fn(), save: vi.fn() }));
const perms = vi.hoisted(() => ({ granted: new Set() }));
const mirror = vi.hoisted(() => ({ shipments: [] }));

vi.mock('./expDocDocumentApi.js', () => ({
  DOCUMENT_KIND: {
    PACKING_LIST: 'PACKING_LIST', INVOICE: 'INVOICE', STICKER_RUN: 'STICKER_RUN', AUDIT: 'AUDIT', SETTINGS: 'SETTINGS',
  },
  listDocuments: (...a) => api.list(...a),
  saveDocuments: (...a) => api.save(...a),
}));
vi.mock('./expDocShipmentMirror.js', () => ({ mirroredShipments: () => mirror.shipments.map((s) => ({ ...s })) }));
vi.mock('../../utils/permissions.js', () => ({
  hasPermission: (key, op) => perms.granted.has(`${key}:${op}`),
}));

/** The keys the store removes from the browser's storage as it loads. */
const removedKeys = [];
vi.stubGlobal('localStorage', { removeItem: (key) => removedKeys.push(key) });

const {
  loadDb, syncDocuments, clearDocuments,
} = await import('./expDocStore.js');

const settings = { key: 'settings', kind: 'SETTINGS', version: 0, body: { hsCodes: [{ code: '6109' }] } };
/** Documents the web app once saved, archived on the server since their phases, read-only. */
const archived = [
  { key: '9', kind: 'PACKING_LIST', version: 2, body: { id: 9, plNo: 'PKL/26-27/1009' } },
  { key: '8', kind: 'INVOICE', version: 3, body: { id: 8, invoiceNo: 'EXP/26-27/1050' } },
  { key: '7', kind: 'STICKER_RUN', version: 0, body: { id: 7, runNo: 'STK/26-27/1004' } },
  { key: '6', kind: 'AUDIT', version: 0, body: { id: 6, entityNo: 'STK/26-27/1004' } },
];

/** The API echoes what it is sent, a version on. */
const echo = ({ upserts }) => Promise.resolve(upserts.map((u) => ({
  key: u.key, kind: u.kind, version: u.version == null ? 0 : u.version + 1, body: u.body,
})));

beforeEach(() => {
  clearDocuments();
  api.list.mockReset();
  api.save.mockReset();
  perms.granted = new Set(['export-packing-list:view', 'export-invoice:view']);
  mirror.shipments = [];
});

describe('the masters', () => {
  test('are the one kind it asks for: never the archived packing lists, invoices, sticker runs or audit lines', async () => {
    api.list.mockResolvedValue([settings]);
    await syncDocuments();
    expect(api.list.mock.calls[0][0]).toEqual(['SETTINGS']);
    expect(loadDb().masters.hsCodes).toEqual([{ code: '6109' }]);
  });

  test('a key the saved masters lack reads from the seed', async () => {
    api.list.mockResolvedValue([settings]);
    await syncDocuments();
    expect(loadDb().masters.tenantConfig).toBeDefined();
  });

  test('an archived document the API still returns is not read', async () => {
    api.list.mockResolvedValue([...archived, settings]);
    await syncDocuments();
    const db = loadDb();
    expect(db).not.toHaveProperty('packingLists');
    expect(db).not.toHaveProperty('stickerRuns');
    expect(db).not.toHaveProperty('audit');
    expect(db).not.toHaveProperty('docSeq');
  });

  test('fresh for 30 s; forced, it reloads', async () => {
    api.list.mockResolvedValue([settings]);
    await syncDocuments();
    await syncDocuments();
    expect(api.list).toHaveBeenCalledTimes(1);
    await syncDocuments({ force: true });
    expect(api.list).toHaveBeenCalledTimes(2);
  });

  test('someone who can read no document never asks, and reads the seed', async () => {
    perms.granted = new Set(['export-templates:view']);
    await syncDocuments({ force: true });
    expect(api.list).not.toHaveBeenCalled();
    expect(loadDb().masters.hsCodes.length).toBeGreaterThan(0);
  });

  test('an API that cannot be reached leaves the last good copy, and the read does not throw', async () => {
    api.list.mockResolvedValueOnce([settings]).mockRejectedValueOnce(new Error('Network Error'));
    await syncDocuments();
    await expect(syncDocuments({ force: true })).resolves.toBeUndefined();
    expect(loadDb().masters.hsCodes).toEqual([{ code: '6109' }]);
  });

  test('none on the API: the first user who may write them saves the seed once, without the demo statutory references', async () => {
    api.list.mockResolvedValue([]);
    api.save.mockImplementation(echo);
    perms.granted.add('export-invoice:update');
    await syncDocuments();

    const [{ upserts }] = api.save.mock.calls[0];
    expect(upserts).toHaveLength(1);
    expect(upserts[0]).toMatchObject({ key: 'settings', kind: 'SETTINGS', version: null });
    expect(upserts[0].body.exporterProfileExtra).not.toHaveProperty('iecNumber');
    expect(upserts[0].body.exporterProfileExtra.declarations.length).toBeGreaterThan(0);
  });

  test('anyone else reads the seed from memory and never writes it', async () => {
    api.list.mockResolvedValue([]);
    await syncDocuments();
    expect(api.save).not.toHaveBeenCalled();
    expect(loadDb().masters.hsCodes.length).toBeGreaterThan(0);
  });
});

describe('what a load holds besides the masters', () => {
  test('the template preview\'s sample cartons and the mirrored shipments, and none of the server\'s documents', async () => {
    mirror.shipments = [{ id: 4, shipmentNo: 'SHP/26-27/1004' }];
    api.list.mockResolvedValue([settings]);
    await syncDocuments();

    const db = loadDb();
    expect(Object.keys(db).sort()).toEqual(['masters', 'sampleEntries', 'shipments']);
    expect(db.shipments).toEqual(mirror.shipments);
    expect(db.sampleEntries.length).toBeGreaterThan(0);
  });

  test('a module that changes them, or the masters, writes nothing: the next load is the API\'s again', async () => {
    mirror.shipments = [{ id: 4, shipmentNo: 'SHP/26-27/1004', status: 'OPEN' }];
    api.list.mockResolvedValue([settings]);
    api.save.mockImplementation(echo);
    await syncDocuments();

    const db = loadDb();
    db.shipments[0].status = 'CLOSED';
    db.sampleEntries.length = 0;
    db.masters.hsCodes = [];

    expect(api.save).not.toHaveBeenCalled();
    const after = loadDb();
    expect(after.shipments).toEqual([{ id: 4, shipmentNo: 'SHP/26-27/1004', status: 'OPEN' }]);
    expect(after.sampleEntries.length).toBeGreaterThan(0);
    expect(after.masters.hsCodes).toEqual([{ code: '6109' }]);
  });
});

describe('the notifications this browser once kept', () => {
  test('are the server\'s since Export Docs Phase 5: none is loaded, and their key is removed as the store loads', () => {
    expect(loadDb()).not.toHaveProperty('notifications');
    expect(loadDb()).not.toHaveProperty('dismissedNotifications');
    expect(removedKeys).toEqual(['avarsh.expdoc.notifications.v1']);
  });
});
