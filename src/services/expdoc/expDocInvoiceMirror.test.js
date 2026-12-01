// Node-only: the export-invoice mirror against a stubbed API — what it holds and under which names
// (an action's whole invoice held as a mirror row), who may ask, its 30 s freshness per working branch,
// a forced reload, a failed refresh, a new session or a refused branch, and an action's answer never
// lost to a refresh that was already in flight.
//   npx vitest run src/services/expdoc/expDocInvoiceMirror.test.js
import {
  describe, test, expect, vi, beforeEach, afterEach,
} from 'vitest';

const api = vi.hoisted(() => ({ mirror: vi.fn() }));
const perms = vi.hoisted(() => ({ granted: new Set() }));
const storage = vi.hoisted(() => new Map());

vi.mock('./invoiceApi.js', () => ({ getApiInvoiceMirror: (...a) => api.mirror(...a) }));
vi.mock('../../utils/permissions.js', () => ({
  hasPermission: (key, op) => perms.granted.has(`${key}:${op}`),
}));

// The browser the mirror runs in: the window that says a session or a branch ended, and the stored working branch
const browser = new EventTarget();
vi.stubGlobal('window', browser);
vi.stubGlobal('localStorage', { getItem: (key) => storage.get(key) ?? null });

const {
  syncInvoiceMirror, mirroredInvoices, mirrorPutInvoice, mirrorRemoveInvoice, clearInvoiceMirror,
} = await import('./expDocInvoiceMirror.js');

/** An invoice as GET /invoices/mirror returns it (InvoiceMirrorDTO, its times stamped by invoiceApi). */
const row = (id, extra = {}) => ({
  id,
  invoiceNo: null,
  provisionalNo: `DRAFT-00${id}`,
  revision: 0,
  status: 'DRAFT',
  version: 1,
  shipmentId: 7,
  shipmentNo: 'SHP/26-27/1007',
  branchId: 1,
  buyerId: 4,
  buyerName: 'Kinder Mode GmbH',
  invoiceDate: '2026-12-01',
  currency: 'EUR',
  fxRate: 89.35,
  fxSource: 'CUSTOMS',
  totals: { linesTotal: 3600, netTotal: 3600, quantity: 400 },
  igst: { taxableInr: 321660, igstValue: 38599.2, totalTaxableInr: 360259.2 },
  templateId: null,
  templateVersion: null,
  templateOverride: null,
  acknowledgements: [],
  createdAt: '2026-12-01 10:05',
  createdBy: 'Asha Raman',
  updatedAt: '2026-12-01 10:05',
  finalSnapshot: null,
  exportedAt: null,
  exportedBy: null,
  supersededByInvoiceId: null,
  isStale: false,
  ...extra,
});

/** The same invoice as a command answers with it (InvoiceDTO): its lines, findings, template and whole snapshot. */
const whole = (id, extra = {}) => ({
  ...row(id),
  totals: {
    linesTotal: 3600, discount: 0, discountPercent: 0, freight: 0, insurance: 0, other: 0, netTotal: 3600, quantity: 400,
  },
  igst: {
    fxRate: 89.35, taxableInr: 321660, igstRatePct: 12, igstValue: 38599.2, totalTaxableInr: 360259.2,
  },
  lines: [{ id: 400, quantity: 400, rate: 9, sourceAtoms: [{ rowId: '11:a', qty: 50 }] }],
  annexes: [],
  packingListRefs: [{ plId: 21, plNo: 'PKL/26-27/1021', live: true }],
  panelFindings: { findings: [], canProceed: true },
  templateSnapshot: { templateCode: 'STD-INVOICE' },
  template: { templateCode: 'STD-INVOICE' },
  finaliseBlockers: [],
  editable: true,
  canFinalise: true,
  ...extra,
});

/** A response the test answers when it chooses. */
const deferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};

let now = 1_700_000_000_000;

beforeEach(() => {
  clearInvoiceMirror();
  api.mirror.mockReset();
  perms.granted = new Set(['export-invoice:view']);
  storage.clear();
  now += 60 * 60 * 1000;
  vi.spyOn(Date, 'now').mockImplementation(() => now);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('what it holds', () => {
  test('every invoice the API returns, quietly asked, as its mirror rows carry it', async () => {
    api.mirror.mockResolvedValue([row(77), row(78, { status: 'FINAL', invoiceNo: 'EXP/26-27/1061', version: 4 })]);
    await syncInvoiceMirror();

    expect(api.mirror).toHaveBeenCalledWith({ silent: true, timeout: 10000 });
    expect(mirroredInvoices()).toEqual([row(77), row(78, { status: 'FINAL', invoiceNo: 'EXP/26-27/1061', version: 4 })]);
  });

  test('an action\'s whole invoice is held as a mirror row: no lines, the stored totals and IGST, the snapshot\'s stamp', async () => {
    const finalSnapshot = { at: '2026-12-01 10:05', by: 'Asha Raman', templateId: null, payload: { invoiceNo: 'EXP/26-27/1061' } };
    const answered = whole(77, { status: 'FINAL', invoiceNo: 'EXP/26-27/1061', version: 3, finalSnapshot });

    expect(mirrorPutInvoice(answered)).toBe(answered);
    expect(mirroredInvoices()).toEqual([row(77, {
      status: 'FINAL', invoiceNo: 'EXP/26-27/1061', version: 3, finalSnapshot: { at: '2026-12-01 10:05', by: 'Asha Raman' },
    })]);
  });

  test('an invoice under LUT has no IGST; a missing value reads as none', async () => {
    mirrorPutInvoice(whole(77, { igst: null, acknowledgements: undefined, exportedBy: undefined }));
    expect(mirroredInvoices()[0]).toMatchObject({ igst: null, acknowledgements: [], exportedBy: null });
  });

  test('copies: a module that changes what it read changes nothing held', async () => {
    api.mirror.mockResolvedValue([row(77)]);
    await syncInvoiceMirror();
    const [read] = mirroredInvoices();
    read.status = 'CANCELLED';
    read.totals.netTotal = 0;
    expect(mirroredInvoices()[0]).toMatchObject({ status: 'DRAFT', totals: { netTotal: 3600 } });
  });
});

describe('who asks, and how often', () => {
  test.each(['export-shipments', 'export-packing-list', 'export-invoice', 'export-stickers'])(
    'a user holding %s:view asks',
    async (key) => {
      perms.granted = new Set([`${key}:view`]);
      api.mirror.mockResolvedValue([row(77)]);
      await syncInvoiceMirror();
      expect(api.mirror).toHaveBeenCalledTimes(1);
    },
  );

  test('someone holding no export view right never asks', async () => {
    perms.granted = new Set(['production-packing:view', 'export-templates:view', 'export-invoice:update']);
    await syncInvoiceMirror({ force: true });
    expect(api.mirror).not.toHaveBeenCalled();
    expect(mirroredInvoices()).toEqual([]);
  });

  test('fresh for 30 s; after that, or forced, it reloads', async () => {
    api.mirror.mockResolvedValue([row(77)]);
    await syncInvoiceMirror();
    await syncInvoiceMirror();
    expect(api.mirror).toHaveBeenCalledTimes(1);

    await syncInvoiceMirror({ force: true });
    expect(api.mirror).toHaveBeenCalledTimes(2);

    now += 31 * 1000;
    await syncInvoiceMirror();
    expect(api.mirror).toHaveBeenCalledTimes(3);
  });

  test('concurrent syncs share one request', async () => {
    const answer = deferred();
    api.mirror.mockReturnValue(answer.promise);
    const a = syncInvoiceMirror();
    const b = syncInvoiceMirror();
    answer.resolve([row(77)]);
    await Promise.all([a, b]);
    expect(api.mirror).toHaveBeenCalledTimes(1);
    expect(mirroredInvoices()).toHaveLength(1);
  });

  test('never throws: a failed refresh keeps the last good copy and is not asked again for a few seconds', async () => {
    api.mirror.mockResolvedValueOnce([row(77)]);
    await syncInvoiceMirror();
    now += 31 * 1000;
    api.mirror.mockRejectedValueOnce(new Error('offline'));
    await expect(syncInvoiceMirror()).resolves.toBeUndefined();
    expect(mirroredInvoices().map((inv) => inv.id)).toEqual([77]);

    await syncInvoiceMirror();
    expect(api.mirror).toHaveBeenCalledTimes(2);
    now += 6 * 1000;
    api.mirror.mockResolvedValueOnce([row(77), row(78)]);
    await syncInvoiceMirror();
    expect(mirroredInvoices().map((inv) => inv.id)).toEqual([77, 78]);
  });
});

describe('per working branch', () => {
  test('another working branch reloads at once, inside the 30 s', async () => {
    storage.set('activeBranchId', '1');
    api.mirror.mockResolvedValueOnce([row(77)]);
    await syncInvoiceMirror();
    await syncInvoiceMirror();
    expect(api.mirror).toHaveBeenCalledTimes(1);

    storage.set('activeBranchId', '2');
    api.mirror.mockResolvedValueOnce([row(90, { branchId: 2 })]);
    await syncInvoiceMirror();
    expect(api.mirror).toHaveBeenCalledTimes(2);
    expect(mirroredInvoices().map((inv) => inv.id)).toEqual([90]);
  });

  test.each(['erp:branch-reset', 'authChange'])('%s starts it empty', async (event) => {
    api.mirror.mockResolvedValue([row(77)]);
    await syncInvoiceMirror();
    expect(mirroredInvoices()).toHaveLength(1);

    browser.dispatchEvent(new Event(event));
    expect(mirroredInvoices()).toEqual([]);
    await syncInvoiceMirror();
    expect(api.mirror).toHaveBeenCalledTimes(2);
  });
});

describe('an action\'s answer', () => {
  test('lands at once, and goes when deleted', async () => {
    api.mirror.mockResolvedValue([row(77)]);
    await syncInvoiceMirror();
    mirrorPutInvoice(whole(77, { status: 'FINAL', invoiceNo: 'EXP/26-27/1061', version: 2 }));
    mirrorPutInvoice(whole(78));
    expect(mirroredInvoices().map((inv) => [inv.id, inv.status])).toEqual([[77, 'FINAL'], [78, 'DRAFT']]);

    mirrorRemoveInvoice('78');
    expect(mirroredInvoices().map((inv) => inv.id)).toEqual([77]);
  });

  test('is never undone by a refresh that was in flight: newer copies kept, a deleted invoice stays gone', async () => {
    const answer = deferred();
    api.mirror.mockReturnValue(answer.promise);
    const refreshing = syncInvoiceMirror();

    mirrorPutInvoice(whole(77, { status: 'FINAL', invoiceNo: 'EXP/26-27/1061', version: 5 }));
    mirrorPutInvoice(whole(79, { version: 1 }));
    mirrorRemoveInvoice(78);
    // The refresh read the invoices before those actions
    answer.resolve([row(77, { version: 4 }), row(78, { version: 1 })]);
    await refreshing;

    expect(mirroredInvoices().map((inv) => [inv.id, inv.status, inv.version])).toEqual([[77, 'FINAL', 5], [79, 'DRAFT', 1]]);
  });

  test('an invoice another user changed after the action is read as the server has it', async () => {
    const answer = deferred();
    api.mirror.mockReturnValue(answer.promise);
    const refreshing = syncInvoiceMirror();
    mirrorPutInvoice(whole(77, { version: 5 }));
    answer.resolve([row(77, { status: 'FINAL', invoiceNo: 'EXP/26-27/1061', version: 6 })]);
    await refreshing;
    expect(mirroredInvoices()[0]).toMatchObject({ status: 'FINAL', version: 6 });
  });

  test('an answer without an id holds nothing', () => {
    expect(mirrorPutInvoice(undefined)).toBeUndefined();
    expect(mirrorPutInvoice('')).toBe('');
    expect(mirroredInvoices()).toEqual([]);
  });
});

describe('a new session', () => {
  test('starts empty, and a refresh begun before it puts nothing back', async () => {
    api.mirror.mockResolvedValueOnce([row(77)]);
    await syncInvoiceMirror();
    const answer = deferred();
    api.mirror.mockReturnValueOnce(answer.promise);
    const refreshing = syncInvoiceMirror({ force: true });
    clearInvoiceMirror();
    expect(mirroredInvoices()).toEqual([]);
    answer.resolve([row(77), row(78)]);
    await refreshing;
    expect(mirroredInvoices()).toEqual([]);
  });
});
