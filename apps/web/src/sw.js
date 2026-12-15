/* global self */
// iAdult service worker: offline app shell + push notifications with Done / Snooze buttons.
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';

precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();
// Opening any page while offline gets the app shell; API calls are never answered from here.
registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html'), { denylist: [/^\/api\//] }));

// A new version waits until the page asks for it (the "Update app" button), then takes over.
self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let msg = { title: 'iAdult', body: '', data: {} };
  try {
    msg = { ...msg, ...event.data.json() };
  } catch {
    // keep the defaults
  }
  const reminder = Array.isArray(msg.data && msg.data.actions);
  event.waitUntil(
    self.registration.showNotification(msg.title, {
      body: msg.body,
      data: msg.data,
      icon: '/icon-192.png',
      badge: '/favicon-32.png',
      tag: msg.data && msg.data.itemId ? `item-${msg.data.itemId}` : undefined,
      // iPhone ignores action buttons: tapping the notification opens the item, where Done and Snooze are too.
      actions: reminder
        ? [
            { action: 'done', title: 'Done' },
            { action: 'snooze1d', title: 'Snooze 1 day' },
            { action: 'snooze1w', title: 'Snooze 1 week' },
          ]
        : [],
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const itemId = event.notification.data && event.notification.data.itemId;
  if (itemId && ['done', 'snooze1d', 'snooze1w'].includes(event.action)) {
    event.waitUntil(
      fetch(`/api/items/${itemId}/reminder-action`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json', 'x-api-version': '1' },
        body: JSON.stringify({ action: event.action }),
      }),
    );
    return;
  }
  const url = itemId ? `/item/${itemId}` : '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const open = list[0];
      if (open) return open.navigate(url).then((c) => c && c.focus());
      return self.clients.openWindow(url);
    }),
  );
});
