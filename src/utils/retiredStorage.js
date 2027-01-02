/**
 * Browser storage keys no part of the app reads any more. They are removed at start-up, so they do not stay in
 * browsers for good:
 * - `avarsh.expdoc.mockStore.v1`: the Export Docs store of the release-2026-10 preview. Its documents were never
 *   imported into the server (49bf568), and are not wanted: Export Docs started fresh.
 * - `avarsh.expdoc.notifications.v1`: the Export Docs notifications this browser kept until the server sent them
 *   (Export Docs Phase 5).
 */
export const RETIRED_STORAGE_KEYS = Object.freeze(['avarsh.expdoc.mockStore.v1', 'avarsh.expdoc.notifications.v1']);

/** Removes every retired key. Storage the browser will not give holds none of them, so a refusal is no error. */
export const clearRetiredStorage = () => {
  RETIRED_STORAGE_KEYS.forEach((key) => {
    try {
      globalThis.localStorage?.removeItem(key);
    } catch {
      // Storage refused (blocked cookies, a locked-down browser): nothing of ours is in it either
    }
  });
};
