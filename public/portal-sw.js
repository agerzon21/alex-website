// The client portal's service worker (src/portal/push.ts registers it for /portal only, when a client turns notifications on). Like public/admin-sw.js, for the client's own devices.
// It only shows notifications (server/client-push.ts) and opens the portal where one points. No fetch handler: nothing is cached, every page and answer comes from the network as before.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

/** Only a place inside the portal: "#", "#messages", "#changes/4". */
const place = (v) => (typeof v === 'string' && /^#[\w/-]{0,80}$/.test(v) ? v : '#');
const words = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = {}; }
  const tag = /^[\w-]{1,60}$/.test(d.tag || '') ? d.tag : '';
  // Safari ends the permission of a page that gets a push and shows nothing, so something is always shown.
  e.waitUntil(self.registration.showNotification(words(d.title, 120) || 'News in your project', {
    body: words(d.body, 240), icon: '/icon-192.png', data: { go: place(d.go) }, ...(tag && { tag, renotify: d.renotify !== false }),
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const go = place(e.notification.data && e.notification.data.go);
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const open = all.find((c) => ['/portal', '/login'].includes(new URL(c.url).pathname));
    if (open) { await open.focus().catch(() => {}); open.postMessage({ go }); return; }
    await self.clients.openWindow(`/portal${go === '#' ? '' : go}`);
  })());
});
