// Node-only: the sticker-run mirror against a stubbed API — what it holds (every page of the runs,
// newest first from the server, held oldest first), who may ask, its 30 s freshness per working
// branch, a forced reload, a failed refresh, a new session or a refused branch, and a run the
// server just made never lost to a refresh that was already in flight.
//   npx vitest run src/services/expdoc/expDocStickerRunMirror.test.js
import {
  describe, test, expect, vi, beforeEach, afterEach,
} from 'vitest';

const api = vi.hoisted(() => ({ search: vi.fn() }));
const perms = vi.hoisted(() => ({ granted: new Set() }));
const storage = vi.hoisted(() => new Map());

vi.mock('./stickerRunApi.js', () => ({ searchApiStickerRuns: (...a) => api.search(...a) }));
vi.mock('../../utils/permissions.js', () => ({
  hasPermission: (key, op) => perms.granted.has(`${key}:${op}`),
}));

// The browser the mirror runs in: the window that says a session or a branch ended, and the stored working branch
const browser = new EventTarget();
vi.stubGlobal('window', browser);
vi.stubGlobal('localStorage', { getItem: (key) => storage.get(key) ?? null });

const {
  syncStickerRunMirror, mirroredStickerRuns, mirrorPutStickerRun, clearStickerRunMirror, MAX_RUNS,
} = await import('./expDocStickerRunMirror.js');

/** A run as stickerRunApi shapes it. */
const run = (id, extra = {}) => ({
  id,
  runNo: `STK/26-27/${1000 + id}`,
  plId: 11,
  plNo: 'PKL/26-27/1003',
  shipmentId: 4,
  numberGroup: 'list',
  templateId: 31,
  prints: [{ from: 1, to: 10, reprint: false, at: '2026-12-02 10:05', by: 'Asha Raman' }],
  scope: { mode: 'ALL', from: null, to: null, group: 'list' },
  generatedBy: 'Asha Raman',
  ...extra,
});

/** A page of /search, newest first. */
const page = (runs, last = true) => Promise.resolve({ content: runs, last });

/** A response the test answers when it chooses. */
const deferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};

let now = 1_700_000_000_000;

beforeEach(() => {
  clearStickerRunMirror();
  api.search.mockReset();
  perms.granted = new Set(['export-stickers:view']);
  storage.clear();
  now += 60 * 60 * 1000;
  vi.spyOn(Date, 'now').mockImplementation(() => now);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('what it holds', () => {
  test('every page of the runs, quietly asked, held oldest first', async () => {
    api.search.mockReturnValueOnce(page([run(9), run(8)], false)).mockReturnValueOnce(page([run(7)], true));
    await syncStickerRunMirror();

    expect(api.search).toHaveBeenNthCalledWith(1, { page: 0, size: 500 }, { silent: true, timeout: 10000 });
    expect(api.search).toHaveBeenNthCalledWith(2, { page: 1, size: 500 }, { silent: true, timeout: 10000 });
    expect(mirroredStickerRuns().map((r) => r.id)).toEqual([7, 8, 9]);
  });

  test('an empty page ends the read, and the read stops at MAX_RUNS', async () => {
    api.search.mockReturnValue(page([], false));
    await syncStickerRunMirror();
    expect(api.search).toHaveBeenCalledTimes(1);

    api.search.mockReset();
    let next = 10_000_000;
    api.search.mockImplementation(() => {
      next -= 1;
      return page([run(next)], false);
    });
    await syncStickerRunMirror({ force: true });
    expect(api.search).toHaveBeenCalledTimes(MAX_RUNS / 500);
  });

  test('a run the server just made is held at once, as a listed run is: without the layout it froze', () => {
    const made = run(12, { templateSnapshot: { templateCode: 'JOMO-STK', stickerLayout: { faces: [] } } });
    expect(mirrorPutStickerRun(made)).toBe(made);
    expect(mirroredStickerRuns()).toEqual([{ ...made, templateSnapshot: null }]);
  });

  test('copies: a module that changes what it read changes nothing held', async () => {
    api.search.mockReturnValue(page([run(9)]));
    await syncStickerRunMirror();
    const [read] = mirroredStickerRuns();
    read.prints[0].to = 99;
    expect(mirroredStickerRuns()[0].prints[0].to).toBe(10);
  });
});

describe('who asks, and how often', () => {
  test.each(['export-shipments', 'export-packing-list', 'export-templates', 'export-stickers'])(
    'a user holding %s:view asks',
    async (key) => {
      perms.granted = new Set([`${key}:view`]);
      api.search.mockReturnValue(page([run(9)]));
      await syncStickerRunMirror();
      expect(api.search).toHaveBeenCalledTimes(1);
    },
  );

  test('someone holding no view right the endpoint accepts never asks', async () => {
    perms.granted = new Set(['production-packing:view', 'export-invoice:view', 'export-stickers:print']);
    await syncStickerRunMirror({ force: true });
    expect(api.search).not.toHaveBeenCalled();
    expect(mirroredStickerRuns()).toEqual([]);
  });

  test('fresh for 30 s and per working branch; after that, or forced, it reloads', async () => {
    api.search.mockReturnValue(page([run(9)]));
    await syncStickerRunMirror();
    await syncStickerRunMirror();
    expect(api.search).toHaveBeenCalledTimes(1);

    await syncStickerRunMirror({ force: true });
    expect(api.search).toHaveBeenCalledTimes(2);

    now += 31 * 1000;
    await syncStickerRunMirror();
    expect(api.search).toHaveBeenCalledTimes(3);

    storage.set('activeBranchId', '2');
    await syncStickerRunMirror();
    expect(api.search).toHaveBeenCalledTimes(4);
  });

  test('a refresh that fails after a change of working branch shows none of the old branch\'s runs', async () => {
    api.search.mockReturnValueOnce(page([run(9)]));
    await syncStickerRunMirror();
    storage.set('activeBranchId', '2');
    api.search.mockReturnValueOnce(Promise.reject(new Error('Network Error')));
    await syncStickerRunMirror();
    expect(mirroredStickerRuns()).toEqual([]);
  });

  test('concurrent syncs share one read', async () => {
    const answer = deferred();
    api.search.mockReturnValue(answer.promise);
    const a = syncStickerRunMirror();
    const b = syncStickerRunMirror();
    answer.resolve({ content: [run(9)], last: true });
    await Promise.all([a, b]);
    expect(api.search).toHaveBeenCalledTimes(1);
  });

  test('a failed refresh keeps the last good copy, never throws, and is not asked again for a few seconds', async () => {
    api.search.mockReturnValueOnce(page([run(9)]));
    await syncStickerRunMirror();
    now += 31 * 1000;
    api.search.mockReturnValueOnce(Promise.reject(new Error('Network Error')));
    await expect(syncStickerRunMirror()).resolves.toBeUndefined();
    expect(mirroredStickerRuns().map((r) => r.id)).toEqual([9]);

    // Stale, but it just failed: not asked again for a few seconds
    now += 1000;
    await syncStickerRunMirror();
    expect(api.search).toHaveBeenCalledTimes(2);
    now += 5000;
    api.search.mockReturnValueOnce(page([run(9), run(8)]));
    await syncStickerRunMirror();
    expect(api.search).toHaveBeenCalledTimes(3);
    expect(mirroredStickerRuns().map((r) => r.id)).toEqual([8, 9]);
  });
});

describe('a session or a branch that ends', () => {
  test('a new session, or a refused working branch, starts it empty', async () => {
    api.search.mockReturnValue(page([run(9)]));
    await syncStickerRunMirror();
    browser.dispatchEvent(new Event('authChange'));
    expect(mirroredStickerRuns()).toEqual([]);

    await syncStickerRunMirror();
    browser.dispatchEvent(new Event('erp:branch-reset'));
    expect(mirroredStickerRuns()).toEqual([]);
  });

  test('a refresh that started before a logout does not put its runs back', async () => {
    const answer = deferred();
    api.search.mockReturnValue(answer.promise);
    const sync = syncStickerRunMirror();
    clearStickerRunMirror();
    answer.resolve({ content: [run(9)], last: true });
    await sync;
    expect(mirroredStickerRuns()).toEqual([]);
  });

  test('a run the server made while a refresh was in flight is kept, though the refresh missed it', async () => {
    const answer = deferred();
    api.search.mockReturnValue(answer.promise);
    const sync = syncStickerRunMirror();
    mirrorPutStickerRun(run(12));
    answer.resolve({ content: [run(9)], last: true });
    await sync;
    expect(mirroredStickerRuns().map((r) => r.id)).toEqual([9, 12]);
  });
});
