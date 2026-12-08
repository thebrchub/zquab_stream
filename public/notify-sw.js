// Shows notifications for messages pushed while the site is closed or in the
// background. Every message carries a kind (the websocket message type), what
// it shows (title, body, tag: a newer message with the same tag replaces the
// older one) and ids; routeFor turns it into a page. A visible window gets the
// message instead (postMessage), so nothing pops up over a page the person is
// looking at.

// The only place a push kind (same strings as the websocket message types)
// becomes a page of the app. Add a line here when a new kind is pushed.
const ROUTES = {
  stream_ending_soon: () => '/creator/dashboard',
  stream_auto_ended: () => '/creator/dashboard',
  stream_expired: () => '/creator/dashboard',
  creator_live: (d) => (d.streamId ? `/live/${encodeURIComponent(d.streamId)}` : '/'),
  chat_message: (d) => (d.roomId ? `/chat/${encodeURIComponent(d.roomId)}` : '/'),
  friend_accepted: (d) => (d.roomId ? `/chat/${encodeURIComponent(d.roomId)}` : '/'),
  friend_request: () => '/',
  creator_application_approved: () => '/profile',
  creator_application_rejected: () => '/profile',
  purchase_completed: () => '/wallet/history',
  announcement: () => '/',
};

const routeFor = (data) => (ROUTES[data.kind] ? ROUTES[data.kind](data) : '/');

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    return;
  }
  const data = payload.data || payload;
  if (!data.title) return;
  data.link = routeFor(data);

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const visible = windows.filter((client) => client.visibilityState === 'visible');
      if (visible.length > 0) {
        visible.forEach((client) => client.postMessage({ type: 'push', data }));
        return;
      }
      await self.registration.showNotification(data.title, {
        body: data.body || '',
        icon: data.icon || '/logo.webp',
        image: data.image || undefined,
        tag: data.tag || undefined,
        data: { link: data.link },
      });
    })(),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.link) || '/', self.location.origin);
  if (target.origin !== self.location.origin) return;

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of windows) {
        if ('focus' in client) {
          await client.focus();
          if ('navigate' in client) await client.navigate(target.href);
          return;
        }
      }
      await self.clients.openWindow(target.href);
    })(),
  );
});
