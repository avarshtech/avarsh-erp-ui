// The Virtual Factory's source reader: a slow or failing source marks its own zone, and never holds the floor.
//   npx vitest run src/pages/virtual-factory/data/loadSources.test.js
import { afterEach, describe, expect, test, vi } from 'vitest';
import { loadSources } from './loadSources';

// Hoisted above the imports by vitest
vi.mock('../../../utils/permissions', () => ({ hasModuleAccess: (key) => key !== 'hidden' }));

const source = (id, load, extra = {}) => ({ id, label: id, perm: 'orders', keys: [id], load, ...extra });

describe('loadSources', () => {
  afterEach(() => vi.useRealTimers());

  test('a source past its deadline reads as error, and the others still arrive', async () => {
    vi.useFakeTimers();
    const settled = [];
    const pending = loadSources([
      source('orders', async () => ({ orders: [1] })),
      source('cutting', () => new Promise(() => {})),
    ], { at: 'now' }, { deadlineMs: 1000, onSettled: (r) => settled.push(r.source.id) });
    await vi.advanceTimersByTimeAsync(1000);
    const result = await pending;

    expect(result.patch).toEqual({ orders: [1] });
    expect(result.states.orders.state).toBe('ok');
    expect(result.states.cutting).toMatchObject({ state: 'error', error: 'Took too long to answer' });
    expect(settled).toEqual(['orders', 'cutting']);
  });

  test('a failing source is error with its message; a locked one removes its keys', async () => {
    const result = await loadSources([
      source('grns', async () => { throw new Error('502'); }),
      source('secret', async () => ({ secret: 1 }), { perm: 'hidden' }),
    ], { at: 'now' });

    expect(result.states.grns).toMatchObject({ state: 'error', error: '502' });
    expect(result.states.secret.state).toBe('locked');
    expect(result.removed).toEqual(['secret']);
    expect(result.patch).toEqual({});
  });
});
