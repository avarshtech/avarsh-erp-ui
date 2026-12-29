import { precacheAndRoute, cleanupOutdatedCaches, createHandlerBoundToURL } from 'workbox-precaching';
import { registerRoute, NavigationRoute } from 'workbox-routing';
import { NetworkFirst, NetworkOnly } from 'workbox-strategies';
import { ExpirationPlugin } from 'workbox-expiration';
import { CacheableResponsePlugin } from 'workbox-cacheable-response';

// ─── Skip Waiting (required for injectManifest strategy) ───
// When the user clicks "Restart Now", registerSW sends this message
// to the waiting SW so it activates and the page reloads.
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// ─── Update Notification (system notification bar) ───
// Fires when the NEW service worker activates (after install + skipWaiting or
// after the old SW is replaced). This is the most reliable point to show
// a system notification because:
//   1. `activate` is allowed to call showNotification() in all browsers
//   2. self.registration is fully set up at this point
//   3. We can reliably check if this is an update (not first install)
//
// For first-ever install there's no previous SW, so no notification needed.
// For updates when app is in foreground, the in-app UpdatePrompt handles it.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      const hasVisibleClient = clients.some((c) => c.visibilityState === 'visible');

      // If app is in foreground, notify via postMessage so UpdatePrompt picks it up
      if (hasVisibleClient) {
        clients.forEach((client) => {
          if (client.visibilityState === 'visible') {
            client.postMessage({ type: 'SW_UPDATED' });
          }
        });
        return;
      }

      // App is backgrounded or closed AND notification permission is granted
      // → show system notification so user knows to come back. Not returned: Chrome settles it
      // only once activation is over, so waiting here holds every page load until Chrome gives up
      // on the activation, after 5 minutes.
      if (self.Notification && self.Notification.permission === 'granted') {
        self.registration.showNotification('Avarsh ERP Updated', {
          body: 'A new version has been installed. Tap to open the latest version.',
          icon: '/icons/icon-192x192.png',
          badge: '/icons/icon-96x96.png',
          tag: 'pwa-update',
          renotify: true,
          data: { type: 'PWA_UPDATE' },
          actions: [
            { action: 'update', title: 'Open App' },
            { action: 'dismiss', title: 'Later' },
          ],
          vibrate: [200, 100, 200],
          requireInteraction: true,
        }).catch(() => { /* No notification: the new version is still in use. */ });
      }
    })
  );
});

// ─── Precache & Route (auto-injected by vite-plugin-pwa) ───
cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);

// ─── Runtime Caching: Master Data APIs ───
// The live activity feed is an EventSource under /api/v1, and a streaming
// response has no end: running it through a caching strategy means the handler
// buffers a response that never completes and holds a fetch open for the life of
// the connection. Leaving it unmatched lets the browser fetch it directly,
// outside the service worker entirely.
const isStreamingRequest = ({ url, request }) =>
  request?.headers?.get('accept') === 'text/event-stream'
  || url.pathname.includes('/activity-feed/stream');

registerRoute(
  ({ url, request }) =>
    !isStreamingRequest({ url, request })
    && url.pathname.match(
      /\/api\/v1\/(categories|sub-categories|item-types|attributes|uoms|variants|suppliers|vendors|buyers|styles|terms-conditions|payment-terms|size-presets)/
    ),
  new NetworkFirst({
    cacheName: 'erp-master-data',
    plugins: [
      new ExpirationPlugin({ maxEntries: 50, maxAgeSeconds: 60 * 60 }),
      new CacheableResponsePlugin({ statuses: [0, 200] }),
    ],
    networkTimeoutSeconds: 5,
  }),
  'GET'
);

// ─── Bill Passing: never from cache ───
// Registered before the catch-all below, because the first matching route
// wins. A supplier bill's status and net payable decide whether money moves;
// an approver reading a half-hour-old copy of either, with nothing on screen
// to say it is stale, is not a risk worth the offline convenience.
registerRoute(
  ({ url }) => url.pathname.startsWith('/api/v1/inventory/bill-passing'),
  new NetworkOnly(),
  'GET'
);

// Same reasoning for order mapping: the screen shows how much of a PO line is still
// unmapped, and every allocation is checked against that balance server-side. A
// half-hour-old balance would offer quantities that are already spoken for and then be
// refused on submit, with nothing on screen explaining why.
registerRoute(
  ({ url }) => url.pathname.startsWith('/api/v1/purchase-orders/order-mapping'),
  new NetworkOnly(),
  'GET'
);

// ─── Runtime Caching: Other API GET requests ───
// Stock balances, statuses and amounts: the live answer always wins, however slowly it
// arrives. There is no network timeout, so the cached copy is used only when the network
// actually fails (offline, where the offline banner says the data may not be current), never
// because a slow connection took longer than a few seconds. Users and roles are here, not in
// the master-data route, because an admin's change to them must show at once.
registerRoute(
  ({ url, request }) =>
    !isStreamingRequest({ url, request }) && url.pathname.startsWith('/api/v1/'),
  new NetworkFirst({
    cacheName: 'erp-api-data',
    plugins: [
      new ExpirationPlugin({ maxEntries: 100, maxAgeSeconds: 60 * 30 }),
      new CacheableResponsePlugin({ statuses: [0, 200] }),
    ],
  }),
  'GET'
);

// ─── Navigation fallback ───
const navigationHandler = createHandlerBoundToURL('/index.html');
const navigationRoute = new NavigationRoute(navigationHandler, {
  denylist: [/^\/api/],
});
registerRoute(navigationRoute);

// ─── Push Notification Handling ───

// Notification type → action buttons (matches in-app NotificationPanel exactly)
const NOTIFICATION_ACTIONS = {
  PO_APPROVAL_REQUEST: [
    { action: 'approve', title: '\u2705 Approve', icon: '/icons/action-approve.png' },
    { action: 'refer_back', title: '\u21A9\uFE0F Refer Back', icon: '/icons/action-refer-back.png' },
  ],
  ORDER_REFER_BACK_REQUEST: [
    { action: 'approve', title: '\u2705 Approve', icon: '/icons/action-approve.png' },
    { action: 'reject', title: '\u274C Reject', icon: '/icons/action-reject.png' },
  ],
  ORDER_CANCEL_REQUEST: [
    { action: 'approve', title: '\u2705 Approve Cancel', icon: '/icons/action-approve.png' },
    { action: 'reject', title: '\u274C Reject Cancel', icon: '/icons/action-reject.png' },
  ],
  COSTING_APPROVAL_REQUEST: [
    { action: 'approve', title: '\u2705 Approve', icon: '/icons/action-approve.png' },
    { action: 'revise', title: '\u270F\uFE0F Revise', icon: '/icons/action-revise.png' },
  ],
  // Non-approval types: single "View" action
  ORDER_STATUS: [
    { action: 'view', title: '\uD83D\uDCC4 View Order', icon: '/icons/action-view.png' },
  ],
  PO_UPDATE: [
    { action: 'view', title: '\uD83D\uDCC4 View PO', icon: '/icons/action-view.png' },
  ],
  COSTING_UPDATE: [
    { action: 'view', title: '\uD83D\uDCC4 View Costing', icon: '/icons/action-view.png' },
  ],
  BOM_UPDATE: [
    { action: 'view', title: '\uD83D\uDCC4 View BOM', icon: '/icons/action-view.png' },
  ],
  BOM_COMPONENTS_PENDING: [
    { action: 'view', title: '\uD83D\uDCC4 View BOM', icon: '/icons/action-view.png' },
  ],
  BOM_OVERDUE: [
    { action: 'view', title: '\uD83D\uDCC4 Create BOM', icon: '/icons/action-view.png' },
  ],
  GRN_UPDATE: [
    { action: 'view', title: '\uD83D\uDCC4 View GRN', icon: '/icons/action-view.png' },
  ],
  DEFAULT: [
    { action: 'view', title: '\uD83D\uDCC4 View', icon: '/icons/action-view.png' },
  ],
};

// Notification type → category label for grouped display
const NOTIFICATION_CATEGORY = {
  PO_APPROVAL_REQUEST: 'Purchase Order',
  PO_UPDATE: 'Purchase Order',
  ORDER_STATUS: 'Order',
  ORDER_REFER_BACK_REQUEST: 'Order',
  ORDER_CANCEL_REQUEST: 'Order',
  COSTING_APPROVAL_REQUEST: 'Costing',
  COSTING_UPDATE: 'Costing',
  BOM_UPDATE: 'BOM',
  BOM_COMPONENTS_PENDING: 'BOM',
  BOM_OVERDUE: 'BOM',
  GRN_UPDATE: 'GRN',
  EXPORT_PL_FINALISED: 'Export Docs',
  EXPORT_PL_CANCELLED: 'Export Docs',
  EXPORT_PL_REVISED: 'Export Docs',
  EXPORT_INVOICE_FINALISED: 'Export Docs',
  EXPORT_INVOICE_CANCELLED: 'Export Docs',
  EXPORT_INVOICE_REVISED: 'Export Docs',
  EXPORT_DOCS_RELEASED: 'Export Docs',
  EXPORT_ETD_REMINDER: 'Export Docs',
  EXPORT_SOURCE_STALE: 'Export Docs',
  EXPORT_SHIPMENT_CLOSE_REFUSED: 'Export Docs',
  GENERAL_ALERT: 'Alert',
};

// Vibration patterns by urgency
const VIBRATE_URGENT = [200, 100, 200, 100, 200]; // Approval requests
const VIBRATE_NORMAL = [200, 100, 200];            // Status updates
const VIBRATE_SILENT = [];                         // General alerts

function getVibrationPattern(type) {
  if (type?.includes('REQUEST')) return VIBRATE_URGENT;
  if (type?.includes('UPDATE') || type === 'ORDER_STATUS') return VIBRATE_NORMAL;
  return VIBRATE_SILENT;
}

self.addEventListener('push', (event) => {
  const data = event.data?.json() ?? {};
  const notifType = data.type || 'GENERAL_ALERT';
  const actions = NOTIFICATION_ACTIONS[notifType] || NOTIFICATION_ACTIONS.DEFAULT;
  const isApprovalRequest = notifType.includes('REQUEST');
  const category = NOTIFICATION_CATEGORY[notifType] || 'Avarsh ERP';

  // Build a professional, structured title
  // Approval requests: "PO Approval Required" / Status updates: "Order Update"
  const title = data.title || `${category} Notification`;

  // Group notifications by entity type to avoid flooding the notification bar
  // e.g., multiple PO updates collapse into the latest one
  const tag = data.tag || `erp-${notifType}-${data.entityId || data.notificationId || 'general'}`;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      const hasVisibleClient = clients.some((c) => c.visibilityState === 'visible');

      // If app is in foreground, forward to the client for in-app handling
      // and skip the system notification to avoid duplicates
      if (hasVisibleClient) {
        clients.forEach((client) => {
          if (client.visibilityState === 'visible') {
            client.postMessage({
              type: 'PUSH_RECEIVED',
              payload: data,
            });
          }
        });
        return;
      }

      // App is backgrounded or closed — show rich system notification
      return self.registration.showNotification(title, {
        body: data.body,
        icon: '/icons/icon-192x192.png',
        badge: '/icons/icon-96x96.png',
        tag,
        renotify: true,
        timestamp: data.timestamp ? new Date(data.timestamp).getTime() : Date.now(),
        data: {
          url: data.actionUrl || '/',
          notificationId: data.notificationId,
          entityType: data.entityType,
          entityId: data.entityId,
          type: notifType,
        },
        actions,
        requireInteraction: isApprovalRequest,
        vibrate: getVibrationPattern(notifType),
        silent: notifType === 'GENERAL_ALERT',
      });
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const { url, notificationId, type } = event.notification.data || {};
  const action = event.action;

  // PWA Update notification — skip waiting and open/focus the app
  if (type === 'PWA_UPDATE') {
    if (action === 'dismiss') return;
    event.waitUntil(
      self.skipWaiting().then(() => openOrFocusWindow('/'))
    );
    return;
  }

  // Any click marks the notification read. The page does it (NotificationCenter reads
  // ?notificationId=): only the page holds the access token and knows the API's host, so a
  // fetch from here went to the app's own origin without a token and never reached the API.
  const base = url || '/';

  // Actionable buttons — open page with ?action= param (same as in-app panel)
  if (['approve', 'reject', 'refer_back', 'revise'].includes(action)) {
    event.waitUntil(openOrFocusWindow(withQuery(base, { action, notificationId })));
    return;
  }

  // The body (no action button), View, or any other action — open the action URL
  event.waitUntil(openOrFocusWindow(withQuery(base, { notificationId })));
});

/** `url` with each set value of `params` appended to its query string. */
function withQuery(url, params) {
  const pairs = Object.entries(params).filter(([, value]) => value != null && value !== '');
  if (!pairs.length) return url;
  const query = pairs.map(([key, value]) => `${key}=${encodeURIComponent(value)}`).join('&');
  return `${url}${url.includes('?') ? '&' : '?'}${query}`;
}

function openOrFocusWindow(url) {
  return self.clients
    .matchAll({ type: 'window', includeUncontrolled: true })
    .then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.includes(self.location.origin) && 'focus' in client) {
          client.navigate(url);
          return client.focus();
        }
      }
      return self.clients.openWindow(url);
    });
}
