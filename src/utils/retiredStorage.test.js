// Node-only: the browser storage keys no part of the app reads any more, removed at start-up.
//   npx vitest run src/utils/retiredStorage.test.js
import {
  describe, test, expect, vi, afterEach,
} from 'vitest';
import { RETIRED_STORAGE_KEYS, clearRetiredStorage } from './retiredStorage';

/** A localStorage over a Map, so a test can see what is left in it. */
const storageWith = (entries) => {
  const items = new Map(Object.entries(entries));
  return {
    items,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => { items.set(key, String(value)); },
    removeItem: (key) => { items.delete(key); },
  };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the retired keys', () => {
  test('are the old Export Docs store and the notifications it kept', () => {
    expect(RETIRED_STORAGE_KEYS).toEqual(['avarsh.expdoc.mockStore.v1', 'avarsh.expdoc.notifications.v1']);
  });

  test('go, and nothing else does', () => {
    const storage = storageWith({
      'avarsh.expdoc.mockStore.v1': '{"packingLists":[]}',
      'avarsh.expdoc.notifications.v1': '[]',
      activeBranchId: '3',
      'avarsh.expdoc.other': 'kept',
    });
    vi.stubGlobal('localStorage', storage);

    clearRetiredStorage();

    expect([...storage.items.keys()]).toEqual(['activeBranchId', 'avarsh.expdoc.other']);
  });

  test('a browser that never had them is left as it is', () => {
    const storage = storageWith({ activeBranchId: '3' });
    vi.stubGlobal('localStorage', storage);

    clearRetiredStorage();

    expect([...storage.items.keys()]).toEqual(['activeBranchId']);
  });
});

describe('storage the browser will not give', () => {
  test('none at all is no error', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(() => clearRetiredStorage()).not.toThrow();
  });

  test('a refused removal is no error', () => {
    vi.stubGlobal('localStorage', {
      removeItem: () => { throw new DOMException('The operation is insecure.', 'SecurityError'); },
    });
    expect(() => clearRetiredStorage()).not.toThrow();
  });

  test('storage that refuses to be opened at all (blocked cookies) is no error', () => {
    const own = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get: () => { throw new DOMException('The operation is insecure.', 'SecurityError'); },
    });
    try {
      expect(() => clearRetiredStorage()).not.toThrow();
    } finally {
      if (own) Object.defineProperty(globalThis, 'localStorage', own);
      else delete globalThis.localStorage;
    }
  });
});
