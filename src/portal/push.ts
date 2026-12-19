import { AS, call } from './api';

/**
 * The portal as an app on a client's Home Screen (public/portal.webmanifest), and notifications on their own devices (public/portal-sw.js, server/client-push.ts). Like the admin's (src/admin/push.ts), with its own scope, worker and list on the server.
 * The server says whether notifications exist at all: GET portal/push answers 404 until the keys are in Vercel, and then nothing here shows.
 */
const nav = navigator as Navigator & { standalone?: boolean };
export const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const ANDROID = /Android/.test(navigator.userAgent);
/** Opened from the Home Screen. On an iPhone, only then can a web page get notifications (iOS 16.4 and later). */
export const STANDALONE = matchMedia('(display-mode: standalone)').matches || !!nav.standalone;
const CAN = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export interface PushPage { ready: true; key: string; on: boolean }
/** How this device stands. `home`: an iPhone in Safari, which first needs the portal on its Home Screen. */
export type Here = 'home' | 'none' | 'blocked' | 'off' | 'on';

/** Kept apart from the portal's own "portal:" keys, which go when somebody signs out: these say nothing about anybody. */
const keep = (k: string, v?: string) => { try { if (v === undefined) return localStorage.getItem(k) ?? ''; if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch { /* private mode */ } return ''; };
const ID = 'gerz.portal.device', SENT = 'gerz.portal.sent', HINT = 'gerz.portal.hint';
/** A name this browser keeps for itself, so it has one row on the server and never two. */
export const deviceId = () => { let d = keep(ID); if (!/^[\w-]{16,64}$/.test(d)) { d = Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) => b.toString(16).padStart(2, '0')).join(''); keep(ID, d); } return d; };
const deviceName = () => {
  const u = navigator.userAgent, what = /iPhone/.test(u) ? 'iPhone' : IOS ? 'iPad' : ANDROID ? 'Android phone' : /Mac/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows computer' : 'Computer';
  return STANDALONE ? `${what}, from the Home Screen` : what;
};
const zone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone ?? ''; } catch { return ''; } };
const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const keyOf = (s: PushSubscription) => { const k = s.options?.applicationServerKey; return k ? btoa(String.fromCharCode(...new Uint8Array(k))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : ''; };
const registration = () => (CAN ? navigator.serviceWorker.getRegistration('/portal') : Promise.resolve(undefined));

/** What the server says, or null when notifications don't exist (no keys yet), or Alex looks from the admin. */
export const pushPage = (): Promise<PushPage | null> => (AS ? Promise.resolve(null) : call<PushPage>(`push?device=${deviceId()}`).catch(() => null));
export async function here(p: PushPage | null): Promise<Here> {
  if (IOS && !STANDALONE) return 'home';
  if (!CAN) return 'none';
  if (Notification.permission === 'denied') return 'blocked';
  const sub = await (await registration())?.pushManager.getSubscription().catch(() => null);
  return sub && Notification.permission === 'granted' && p?.on && (!keyOf(sub) || keyOf(sub) === p.key) ? 'on' : 'off';
}
export const BLOCKED = IOS ? 'Notifications are off for gerz.dev. Turn them on in Settings, Notifications, gerz.dev.' : "Notifications are blocked for this site. Allow them in the browser's site settings (the icon left of the address), then come back.";
/** Must be called right from the tap: Safari only asks for permission then, so nothing is awaited before it. */
export async function turnOn(key: string): Promise<PushPage> {
  const asked = await Notification.requestPermission();
  if (asked !== 'granted') throw new Error(asked === 'denied' ? BLOCKED : 'Notifications were not allowed. Tap the switch again to choose Allow.');
  const reg = await navigator.serviceWorker.register('/portal-sw.js', { scope: '/portal' });
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (sub && keyOf(sub) !== key) { await sub.unsubscribe().catch(() => {}); sub = null; }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) });
  const r = await call<PushPage>('push/subscribe', { device: deviceId(), name: deviceName(), zone: zone(), subscription: sub.toJSON() });
  keep(SENT, sub.endpoint); return r;
}
export async function turnOff(): Promise<PushPage> {
  await (await (await registration())?.pushManager.getSubscription())?.unsubscribe().catch(() => {});
  keep(SENT, '');
  return call<PushPage>('push/remove', { device: deviceId() });
}
/** Signing out on this device: notifications stop here, and those still shown go, because the device may be shared. The server forgets it as it ends the session. Never in the way of signing out. */
export async function quiet() {
  try {
    const reg = await registration(); if (!reg) return;
    for (const n of await reg.getNotifications().catch(() => [])) n.close();
    await (await reg.pushManager.getSubscription())?.unsubscribe().catch(() => {});
    keep(SENT, '');
  } catch { /* signing out goes on */ }
}
/** When the portal opens: a browser may change its push address now and then. Then the server hears the new one. Nothing is asked. */
export async function stayOn(p: PushPage | null) {
  if (!p || (await here(p)) !== 'on') return;
  const sub = await (await registration())?.pushManager.getSubscription();
  if (sub && keep(SENT) !== sub.endpoint) { await call('push/subscribe', { device: deviceId(), name: deviceName(), zone: zone(), subscription: sub.toJSON() }).catch(() => {}); keep(SENT, sub.endpoint); }
}
/** A tap on a notification while the portal is open: the service worker says where to go. */
export function listen() {
  if (!CAN || AS) return;
  navigator.serviceWorker.addEventListener('message', (e) => { const to = e.data?.go; if (typeof to === 'string' && /^#[\w/-]{0,80}$/.test(to)) location.hash = to; });
}

/* ---------- On the Home Screen ---------- */
/** Chrome's own install dialog, kept from the moment the browser offers it (Android, and Chrome or Edge on a computer). */
type Prompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };
let offer: Prompt | null = null; const ears = new Set<() => void>();
export const canInstall = () => !!offer;
export const onOffer = (f: () => void) => { ears.add(f); return () => { ears.delete(f); }; };
export function catchOffer() {
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offer = e as Prompt; ears.forEach((f) => f()); });
  addEventListener('appinstalled', () => { offer = null; keep(HINT, 'done'); ears.forEach((f) => f()); });
}
/** Shows Chrome's dialog. True when they added it. */
export async function install() { const o = offer; if (!o) return false; offer = null; ears.forEach((f) => f()); await o.prompt(); return (await o.userChoice).outcome === 'accepted'; }
/** The hint is shown once: on the first visit where it fits, and never again after that visit, whatever they did with it. */
export const hintSeen = () => !!keep(HINT);
export const hintShown = () => keep(HINT, keep(HINT) || 'shown');
/** Who sees the hint: a phone or tablet in the browser, never the app itself, never Alex looking from the admin. Android only once Chrome offers to install. */
export const hintFits = () => !AS && !STANDALONE && (IOS ? /Safari\//.test(navigator.userAgent) && !/CriOS|FxiOS|EdgiOS/.test(navigator.userAgent) : canInstall());
/**
 * In the app, a link that leaves the portal opens in Safari or Chrome, so the app stays where it was. Links to Stripe's page are buttons, and stay in the app: Stripe sends them back to it.
 * In the browser nothing changes.
 */
export function linksOut() {
  if (!STANDALONE || AS) return;
  addEventListener('click', (e) => {
    const a = (e.target as Element).closest?.('a[href]') as HTMLAnchorElement | null;
    if (!a || a.target || e.defaultPrevented) return;
    const u = new URL(a.href, location.href);
    if (!/^https?:$/.test(u.protocol)) return; // mailto: and tel: open their own app anyway.
    if (u.origin === location.origin && (u.pathname === '/portal' || u.pathname.startsWith('/portal/') || u.pathname.startsWith('/api/'))) return;
    a.target = '_blank'; a.rel = 'noreferrer';
  }, true);
}
