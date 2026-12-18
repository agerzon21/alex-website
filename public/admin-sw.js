// The admin's service worker (src/admin/push.ts registers it for /admin only, when Alex turns notifications on).
// It only shows notifications (server/push.ts) and opens the admin where one points. No fetch handler: nothing is cached, every page and answer comes from the network as before.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

/** Only a place inside the admin: "#123", "#requests/4". */
const place = (v) => (typeof v === 'string' && /^#[\w/-]{1,80}$/.test(v) ? v : '#today');
const words = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = {}; }
  const tag = /^[\w-]{1,60}$/.test(d.tag || '') ? d.tag : '';
  // Safari ends the permission of a page that gets a push and shows nothing, so something is always shown.
  const shown = self.registration.showNotification(words(d.title, 120) || 'gerz.dev', {
    body: words(d.body, 240), icon: '/icon-192.png', data: { go: place(d.go) }, ...(tag && { tag, renotify: d.renotify !== false }),
  });
  const n = Number.isInteger(d.badge) && d.badge >= 0 && d.badge < 1000 ? d.badge : null, badge = n === null || !self.navigator.setAppBadge ? null : (n ? self.navigator.setAppBadge(n) : self.navigator.clearAppBadge()).catch(() => {});
  e.waitUntil(Promise.all([shown, badge]));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const go = place(e.notification.data && e.notification.data.go);
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const open = all.find((c) => new URL(c.url).pathname === '/admin');
    if (open) { await open.focus().catch(() => {}); open.postMessage({ go }); return; }
    await self.clients.openWindow(`/admin${go}`);
  })());
});
