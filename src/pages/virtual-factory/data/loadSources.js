import { hasModuleAccess } from '../../../utils/permissions';

const canRead = (source) => [].concat(source.perm).some((key) => hasModuleAccess(key));

/** The most a source may take, its chained reads together; past it the source reads as 'error' for this round. */
export const SOURCE_DEADLINE_MS = 30000;

const withDeadline = (promise, ms) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('Took too long to answer')), ms);
  promise.then((value) => { clearTimeout(timer); resolve(value); }, (error) => { clearTimeout(timer); reject(error); });
});

/**
 * Reads the given sources in parallel. A source the user may not open is 'locked' (its keys are
 * removed); one that fails is 'error' (its last good data stays, marked stale); a module still on
 * mock data reads as 'demo'. A source that takes longer than its deadline is 'error' for this round. `onSettled`,
 * when given, hears each source as it finishes (the floor shows how far its first reading has got). Returns a patch
 * so the caller merges it into the latest copy.
 */
export const loadSources = async (sources, ctx, { onSettled, deadlineMs = SOURCE_DEADLINE_MS } = {}) => {
  const results = await Promise.all(sources.map(async (source) => {
    let result;
    if (!canRead(source)) result = { source, state: 'locked' };
    else {
      try {
        result = { source, state: source.demo ? 'demo' : 'ok', value: await withDeadline(Promise.resolve(source.load(ctx)), deadlineMs) };
      } catch (error) {
        result = { source, state: 'error', error: error?.errorMessage || error?.message || 'Could not load' };
      }
    }
    onSettled?.(result);
    return result;
  }));

  const patch = {};
  const removed = [];
  const states = {};
  results.forEach(({ source, state, value, error }) => {
    states[source.id] = { state, label: source.label, error: error || null, at: ctx.at };
    if (state === 'locked') removed.push(...source.keys);
    if (state === 'ok' || state === 'demo') Object.assign(patch, value);
  });
  return { patch, removed, states };
};
