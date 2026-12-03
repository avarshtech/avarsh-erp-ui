// Node-only: the export document store — the template preview's sample cartons and the API's shipments laid over
// every load from their mirror, never written. It keeps nothing else: the packing lists, invoices, sticker runs and
// Carton Packing entries are the server's to read (Export Docs Phase 6), and the export masters it once loaded and
// seeded are retired (Export Docs Phase 7).
//   npx vitest run src/services/expdoc/expDocStore.test.js
import {
  describe, test, expect, vi, beforeEach,
} from 'vitest';

const mirror = vi.hoisted(() => ({ shipments: [] }));

vi.mock('./expDocShipmentMirror.js', () => ({ mirroredShipments: () => mirror.shipments.map((s) => ({ ...s })) }));

/** The keys the store removes from the browser's storage as it loads. */
const removedKeys = [];
vi.stubGlobal('localStorage', { removeItem: (key) => removedKeys.push(key) });

const store = await import('./expDocStore.js');

beforeEach(() => {
  mirror.shipments = [];
});

describe('what a load holds', () => {
  test('the template preview\'s sample cartons and the mirrored shipments, and nothing else', () => {
    mirror.shipments = [{ id: 4, shipmentNo: 'SHP/26-27/1004' }];

    const db = store.loadDb();
    expect(Object.keys(db).sort()).toEqual(['sampleEntries', 'shipments']);
    expect(db.shipments).toEqual(mirror.shipments);
    expect(db.sampleEntries.length).toBeGreaterThan(0);
  });

  test('a module that changes them writes nothing: the next load is as before', () => {
    mirror.shipments = [{ id: 4, shipmentNo: 'SHP/26-27/1004', status: 'OPEN' }];

    const db = store.loadDb();
    db.shipments[0].status = 'CLOSED';
    db.sampleEntries.length = 0;

    const after = store.loadDb();
    expect(after.shipments).toEqual([{ id: 4, shipmentNo: 'SHP/26-27/1004', status: 'OPEN' }]);
    expect(after.sampleEntries.length).toBeGreaterThan(0);
  });
});

describe('the export masters it once kept', () => {
  test('are retired (Phase 7): no masters in a load, and nothing that loads, seeds or clears them', () => {
    expect(store.loadDb()).not.toHaveProperty('masters');
    expect(Object.keys(store)).toEqual(['loadDb']);
  });
});

describe('the notifications this browser once kept', () => {
  test('are the server\'s since Export Docs Phase 5: none is loaded, and their key is removed as the store loads', () => {
    expect(store.loadDb()).not.toHaveProperty('notifications');
    expect(store.loadDb()).not.toHaveProperty('dismissedNotifications');
    expect(removedKeys).toEqual(['avarsh.expdoc.notifications.v1']);
  });
});
