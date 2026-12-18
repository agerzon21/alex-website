import { api } from './api';
import { go } from './where';

/** Notifications on this device (server/push.ts, public/admin-sw.js). The server says whether they exist at all: GET admin/push answers 404 until the keys are in Vercel. */
export interface PushDevice { id: number; name: string; created_at: string; used_at: string | null; failed: number; this: boolean; old: boolean }
export type Kind = 'messages' | 'leads' | 'requests' | 'deals' | 'money' | 'alarm' | 'calls';
export interface PushSettings { kinds: Record<Kind, boolean>; text: boolean; amounts: boolean; quiet: { on: boolean; from: number; to: number; alarm: boolean } }
export interface PushPage { ready: true; key: string; most: number; settings: PushSettings; devices: PushDevice[] }

const nav = navigator as Navigator & { standalone?: boolean };
export const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
/** Opened from the Home Screen. On an iPhone, only then can a web page get notifications (iOS 16.4 and later). */
export const STANDALONE = matchMedia('(display-mode: standalone)').matches || !!nav.standalone;
const CAN = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
/** How this device stands. `home`: an iPhone in Safari, which first needs the admin on its Home Screen. `old`: made for keys that were replaced. */
export type Here = 'home' | 'none' | 'blocked' | 'off' | 'on' | 'old';
export const HERE_NAME = IOS ? (/iPad/.test(navigator.userAgent) || !/iPhone|iPod/.test(navigator.userAgent) ? 'iPad' : 'iPhone') : /Android/.test(navigator.userAgent) ? 'phone' : 'computer';

const ID = 'gerz.push.device', SENT = 'gerz.push.sent';
const keep = (k: string, v?: string) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { /* private mode */ } return null; };
/** A name this browser keeps for itself, so it has one row on the server and never two. */
export const deviceId = () => { let d = keep(ID); if (!d || !/^[\w-]{16,64}$/.test(d)) { d = Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) => b.toString(16).padStart(2, '0')).join(''); keep(ID, d); } return d; };
export const pushPath = () => `admin/push?device=${deviceId()}`;
const deviceName = () => {
  const u = navigator.userAgent, what = /iPhone/.test(u) ? 'iPhone' : IOS ? 'iPad' : /Android/.test(u) ? 'Android phone' : /Mac/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows computer' : 'Computer';
  const browser = /Edg\//.test(u) ? 'Edge' : /Firefox\//.test(u) ? 'Firefox' : /Chrome\//.test(u) ? 'Chrome' : /Safari\//.test(u) ? 'Safari' : '';
  return IOS || !browser ? (STANDALONE ? `${what}, from the Home Screen` : what) : `${what}, ${browser}`;
};
const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const keyOf = (s: PushSubscription) => { const k = s.options?.applicationServerKey; return k ? btoa(String.fromCharCode(...new Uint8Array(k))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : ''; };
const registration = () => (CAN ? navigator.serviceWorker.getRegistration('/admin') : Promise.resolve(undefined));

export async function here(p: PushPage | undefined): Promise<Here> {
  if (IOS && !STANDALONE) return 'home';
  if (!CAN) return 'none';
  if (Notification.permission === 'denied') return 'blocked';
  const sub = await (await registration())?.pushManager.getSubscription().catch(() => null);
  if (!sub || Notification.permission !== 'granted' || !p?.devices.some((d) => d.this)) return 'off';
  return keyOf(sub) && keyOf(sub) !== p.key ? 'old' : 'on';
}

/** Must be called right from the tap: Safari only asks for permission then, so nothing is awaited before it. */
export async function turnOn(key: string): Promise<PushPage> {
  const asked = await Notification.requestPermission();
  if (asked !== 'granted') throw new Error(asked === 'denied' ? BLOCKED : 'Notifications were not allowed. Tap Turn on again to choose Allow.');
  const reg = await navigator.serviceWorker.register('/admin-sw.js', { scope: '/admin' });
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (sub && keyOf(sub) !== key) { await sub.unsubscribe().catch(() => {}); sub = null; }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) });
  const r = await api<PushPage>('admin/push/subscribe', { device: deviceId(), name: deviceName(), subscription: sub.toJSON() });
  keep(SENT, sub.endpoint); return r;
}
export async function turnOff(): Promise<PushPage> {
  const reg = await registration();
  await (await reg?.pushManager.getSubscription())?.unsubscribe().catch(() => {});
  await navigator.setAppBadge?.(0).catch(() => {});
  try { localStorage.removeItem(SENT); } catch { /* private mode */ }
  return api<PushPage>('admin/push/remove', { device: deviceId() });
}
/** Signing out on this device: it stops getting notifications, which name clients, until Alex turns them on here again, and those still shown go. Never in the way of signing out. */
export async function quiet() {
  try {
    const reg = await registration(); if (!reg) return;
    for (const n of await reg.getNotifications().catch(() => [])) n.close();
    if (await reg.pushManager.getSubscription()) await turnOff();
  } catch { /* signing out goes on */ }
}
export const BLOCKED = IOS ? 'Notifications are blocked for this app. Turn them on in Settings, Notifications, gerz.dev.' : 'Notifications are blocked for this site. Allow them in the browser\'s site settings (the icon left of the address), then come back.';

/** When the admin opens: a browser may change its push address now and then. Then the server hears the new one. Nothing is asked. */
export async function stayOn(p: PushPage) {
  if ((await here(p)) !== 'on') return;
  const sub = await (await registration())?.pushManager.getSubscription();
  if (sub && keep(SENT) !== sub.endpoint) { await api('admin/push/subscribe', { device: deviceId(), name: deviceName(), subscription: sub.toJSON() }); keep(SENT, sub.endpoint); }
}

/** The number on the app's icon, where the device knows one (a Home Screen app on an iPhone, an installed app on a computer). */
export const badge = (n: number) => { (n > 0 ? navigator.setAppBadge?.(n) : navigator.clearAppBadge?.())?.catch(() => {}); };

/** A tap on a notification while the admin is open: the service worker says where to go. */
export function listen() {
  if (!CAN) return;
  navigator.serviceWorker.addEventListener('message', (e) => { const to = e.data?.go; if (typeof to === 'string' && /^#[\w/-]{1,80}$/.test(to)) go(to.slice(1)); });
}
