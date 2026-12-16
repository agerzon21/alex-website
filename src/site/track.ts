/**
 * Counts visits for the admin, first-party only: which parts of the page were seen, for how long and where the visitor came from.
 * Nothing that names a person is sent. Browsers that ask not to be tracked get no lasting ID.
 */
const get = (s: Storage, k: string) => { try { return s.getItem(k); } catch { return null; } };
const put = (s: Storage, k: string, v: string) => { try { s.setItem(k, v); } catch { /* storage is off */ } };
const id = () => Array.from(crypto.getRandomValues(new Uint8Array(15)), (b) => 'abcdefghijklmnopqrstuvwxyz234567'[b % 32]).join('') + Date.now().toString(36);

let state: Record<string, any> | null = null;
let dirty = false;
const seen = new Set<string>(), projects = new Set<string>();
export const visitId = () => state?.visit as string | undefined;
const send = () => {
  if (!state || !dirty) return;
  dirty = false;
  const body = JSON.stringify({ ...state, seen: [...seen], projects: [...projects] });
  if (!navigator.sendBeacon?.('/api/t', new Blob([body], { type: 'application/json' }))) fetch('/api/t', { method: 'POST', body, keepalive: true, headers: { 'content-type': 'application/json' } }).catch(() => {});
};
export const saw = (p: string) => { if (state && !projects.has(p)) { projects.add(p); dirty = true; } };
export const typing = () => { if (state && !state.form) { state.form = true; dirty = true; send(); } };

export function startTracking() {
  // The owner's own devices are left out: signing in to the admin marks them.
  if (state || get(localStorage, 'gerz.me') || navigator.webdriver) return;
  const p = new URLSearchParams(location.search), quiet = (navigator as any).globalPrivacyControl || navigator.doNotTrack === '1', now = Date.now();
  let visitor = quiet ? null : get(localStorage, 'gerz.v');
  if (!visitor && !quiet) put(localStorage, 'gerz.v', (visitor = id()));
  const [old, at] = (get(sessionStorage, 'gerz.s') ?? '').split('|'), visit = old && now - Number(at) < 1_800_000 ? old : id();
  state = { visit, visitor, landing: location.pathname, referrer: document.referrer, from: p.get('from'), source: p.get('utm_source'), medium: p.get('utm_medium'), campaign: p.get('utm_campaign'), term: p.get('utm_term'), click: p.has('gclid') || p.has('gbraid') || p.has('wbraid') ? 'gclid' : p.has('fbclid') ? 'fbclid' : '', width: innerWidth, seconds: 0, last: null, form: false };
  // Right away: somebody who goes on to the next page within seconds is still the same visit.
  put(sessionStorage, 'gerz.s', `${visit}|${now}`);
  dirty = true;
  const parts: [string, string][] = [['.stage', 'stage'], ['#about', 'about'], ['.proof', 'proof'], ['#pricing', 'pricing'], ['#start', 'start'], ['.foot', 'foot']];
  const timers = new Map<Element, number>();
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    clearTimeout(timers.get(e.target));
    if (e.intersectionRect.height < innerHeight * 0.4) return;
    timers.set(e.target, window.setTimeout(() => { const n = (e.target as HTMLElement).dataset.part!; seen.add(n); state!.last = n; dirty = true; }, 900));
  }), { threshold: [0, 0.1, 0.25, 0.5, 0.75, 1] });
  parts.forEach(([sel, name]) => { const el = document.querySelector<HTMLElement>(sel); if (el) { el.dataset.part = name; io.observe(el); } });
  let beat = now;
  setInterval(() => { const t = Date.now(); if (!document.hidden) { state!.seconds += Math.min(5, (t - beat) / 1000); dirty = true; put(sessionStorage, 'gerz.s', `${visit}|${t}`); } beat = t; }, 5000);
  setTimeout(send, 1500); setInterval(send, 20_000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) send(); }); addEventListener('pagehide', send);
}
