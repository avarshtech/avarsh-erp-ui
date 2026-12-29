import { afterEach, describe, expect, it, vi } from 'vitest';

// The precache and routing set-up needs the real worker scope; only the listeners are under test.
vi.mock('workbox-precaching', () => ({
  precacheAndRoute: vi.fn(),
  cleanupOutdatedCaches: vi.fn(),
  createHandlerBoundToURL: vi.fn(),
}));
vi.mock('workbox-routing', () => ({ registerRoute: vi.fn(), NavigationRoute: class {} }));
vi.mock('workbox-strategies', () => ({ NetworkFirst: class {}, NetworkOnly: class {} }));
vi.mock('workbox-expiration', () => ({ ExpirationPlugin: class {} }));
vi.mock('workbox-cacheable-response', () => ({ CacheableResponsePlugin: class {} }));

/** Load sw.js into a stub worker scope and return what its `activate` step waits for. */
const activate = async ({ visibilityState, showNotification }) => {
  const listeners = {};
  vi.stubGlobal('self', {
    addEventListener: (type, fn) => { listeners[type] = fn; },
    clients: { matchAll: async () => [{ visibilityState, postMessage: vi.fn() }] },
    registration: { showNotification },
    Notification: { permission: 'granted' },
  });
  vi.resetModules();
  await import('./sw.js');

  let waitedFor;
  listeners.activate({ waitUntil: (promise) => { waitedFor = promise; } });
  return Promise.race([
    waitedFor.then(() => 'activated'),
    new Promise((resolve) => setTimeout(() => resolve('still waiting'), 200)),
  ]);
};

afterEach(() => vi.unstubAllGlobals());

describe('service worker activation', () => {
  // The browser holds every page load until activation ends, and Chrome settles showNotification()
  // only after that: waiting for it froze the sign-in page for five minutes after a deploy.
  it('does not wait for the update notification to settle', async () => {
    const showNotification = vi.fn(() => new Promise(() => {}));

    expect(await activate({ visibilityState: 'hidden', showNotification })).toBe('activated');
    expect(showNotification).toHaveBeenCalledWith('Avarsh ERP Updated', expect.anything());
  });

  it('still activates when the notification is refused', async () => {
    const showNotification = vi.fn(() => Promise.reject(new TypeError('No notification permission')));

    expect(await activate({ visibilityState: 'hidden', showNotification })).toBe('activated');
  });
});
