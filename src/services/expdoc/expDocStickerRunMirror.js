/**
 * The server's carton sticker runs, mirrored in memory for the export rules that still run in the
 * browser and read `db.stickerRuns` synchronously: the shipments' document sets, the reports and the
 * templates' use (Export Docs Phase 3). expDocStore lays it over every load and never saves it; a run
 * the server just made lands here at once (mirrorPutStickerRun), as the invoices' mirror does.
 *
 * - It holds the runs at the user's branches (GET /export-docs/sticker-runs/search, a page at a time,
 *   newest first, at most MAX_RUNS of them) as the readers hold a run (stickerRunApi.fromApi), oldest
 *   first, without the layout a run froze.
 * - Fresh for 30 s; concurrent syncs share one request; a forced sync reloads now. A failed refresh
 *   keeps the last good copy, of the same working branch only, and is not asked again for a few
 *   seconds. Never throws.
 * - A refresh never drops a run a command put meanwhile: runs are never changed or deleted, so a
 *   run put during a refresh is only one the refresh may have missed.
 * - Asked only by a user holding a view right the endpoint accepts. A new session or working branch
 *   starts it empty.
 */
import { searchApiStickerRuns } from './stickerRunApi';
import { EXPDOC_MODULE } from '../../utils/expDocConstants';
import { hasPermission } from '../../utils/permissions';

/** The keys the API lets read the runs; someone holding none never asks. */
const READ_KEYS = [EXPDOC_MODULE.SHIPMENTS, EXPDOC_MODULE.PACKING_LIST, EXPDOC_MODULE.TEMPLATES, EXPDOC_MODULE.STICKERS];

const TTL_MS = 30 * 1000;
const RETRY_MS = 5 * 1000;
// Every document read waits on a sync, so a hung API is given up on quickly
const QUIET = { silent: true, timeout: 10000 };
const PAGE = 500;
/** The most runs held: the newest, which is what every reader that counts them shows first. */
export const MAX_RUNS = 10000;

const empty = () => ({ at: 0, branch: null, rows: new Map(), failedAt: 0 });
let state = empty();
let pending = null;
// Bumped by every clear, so a refresh that started before a logout cannot put its rows back
let epoch = 0;
// The runs a command put while a refresh was in flight
let touched = null;

/** The working branch, as axiosInstance sends it: a refresh is per branch. */
const workingBranch = () => {
  try {
    return localStorage.getItem('activeBranchId') || 'all';
  } catch {
    return 'all';
  }
};

const refresh = async () => {
  const started = epoch;
  const branch = workingBranch();
  touched = new Map();
  try {
    const newestFirst = [];
    for (let page = 0; page * PAGE < MAX_RUNS; page += 1) {
      // One page after another: each says whether there is a next
      const found = await searchApiStickerRuns({ page, size: PAGE }, QUIET);
      if (started !== epoch) return;
      const content = found.content || [];
      newestFirst.push(...content);
      if (found.last !== false || !content.length) break;
    }
    // Held oldest first, as every load reads them; a run put meanwhile is newer than any read
    const rows = new Map(newestFirst.reverse().map((run) => [run.id, run]));
    touched.forEach((run, id) => rows.set(id, run));
    state = { at: Date.now(), branch, rows, failedAt: 0 };
  } finally {
    touched = null;
  }
};

/**
 * Makes the mirror fresh: within 30 s, or now when `force`d. Never throws: when the API cannot be
 * reached the modules read the last good copy.
 */
export const syncStickerRunMirror = async ({ force = false } = {}) => {
  if (!READ_KEYS.some((key) => hasPermission(key, 'view'))) return;
  // One request at a time; whoever waited checks again once it lands
  while (pending) await pending;
  if (!force && Date.now() - state.failedAt < RETRY_MS) return;
  const stale = force || Date.now() - state.at >= TTL_MS || state.branch !== workingBranch();
  if (!stale) return;
  pending = refresh()
    .catch(() => {
      // The last good copy stands for its own branch only: after a branch change nothing is shown
      state = state.branch === workingBranch()
        ? { ...state, failedAt: Date.now() } : { ...empty(), failedAt: Date.now() };
    })
    .finally(() => { pending = null; });
  await pending;
};

/** What loadDb() lays over `db.stickerRuns`, oldest first: copies, so a module can never edit the mirror. */
export const mirroredStickerRuns = () => [...state.rows.values()].map((run) => structuredClone(run));

/**
 * A run the server just made, held as a listed run is: without the layout it froze, which no reader of
 * the mirror needs. Returned as given.
 */
export const mirrorPutStickerRun = (run) => {
  if (run?.id != null) {
    const row = { ...run, templateSnapshot: null };
    state.rows.set(run.id, row);
    touched?.set(run.id, row);
  }
  return run;
};

export const clearStickerRunMirror = () => {
  epoch += 1;
  state = empty();
};

// A new session, or the server refusing the working branch, starts the mirror empty.
if (typeof window !== 'undefined') {
  window.addEventListener('authChange', clearStickerRunMirror);
  window.addEventListener('erp:branch-reset', clearStickerRunMirror);
}
