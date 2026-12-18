/**
 * Counts visits for the admin, first-party only: which pages and parts were seen, for how long, and which ad or site the visitor came from.
 * Nothing that names a person is sent. Browsers that ask not to be tracked get no lasting number.
 * A visit ends after half an hour without a sign of life, or when the person clicks another ad. It goes on from page to page and into new tabs.
 * Nothing in here may ever break or slow the page: every way in is guarded, and notes go out with sendBeacon, which nobody waits for.
 * early.js writes the same first note when this script is late, and this one goes on with that visit.
 */
import { PAID_MEDIUM, refOf } from '../shared/channels';
declare global { interface Window { /** This page is being counted. */ counted?: boolean } }
type Store = 'localStorage' | 'sessionStorage';
// Even asking for the storage throws when the browser blocks it.
const get = (s: Store, k: string) => { try { return window[s].getItem(k); } catch { return null; } };
const put = (s: Store, k: string, v: string) => { try { window[s].setItem(k, v); } catch { /* storage is off */ } };
const id = () => Array.from(crypto.getRandomValues(new Uint8Array(15)), (b) => 'abcdefghijklmnopqrstuvwxyz234567'[b % 32]).join('') + Date.now().toString(36);

const VISITOR = 'gerz.v', VISIT = 'gerz.s', FACTS = 'gerz.f', CLICK = 'gerz.c', HALF_HOUR = 1_800_000, IDLE = 60_000;
/** What the browser remembers of a visit: number, last sign of life, the ad click it came from, seconds, pages. */
interface Visit { id: string; at: number; click: string; seconds: number; pages: number }
const recall = (s: Store): Visit | null => { const [id, at, click, seconds, pages] = (get(s, VISIT) ?? '').split('|'); return id ? { id, at: Number(at) || 0, click: click ?? '', seconds: Number(seconds) || 0, pages: Number(pages) || 0 } : null; };

let visit: Visit | null = null, facts: Record<string, unknown> = {}, mute = false, quiet = false;
let page = { n: 1, path: '/', seconds: 0, depth: 0, steps: [] as [what: string, seconds: number][] };
let form = false, part: string | null = null, last: string | null = null, was: string | null = null, wait = 0, sent = '', beat = 0, moved = 0, scrolled = true, foot = false;
const seen = new Set<string>(), projects = new Set<string>();

/** The other tabs of this visit have pages of their own: the highest number counts, or two pages would end up under the same one. */
const save = () => { const v = visit!, o = quiet ? null : recall('localStorage'); v.at = Date.now(); if (o?.id === v.id) v.pages = Math.max(v.pages, o.pages); const text = [v.id, v.at, v.click, Math.round(v.seconds), v.pages].join('|'); put('sessionStorage', VISIT, text); if (!quiet) put('localStorage', VISIT, text); };
function send(gone = false) {
  if (!visit || mute) return;
  const body = JSON.stringify({ ...facts, visit: visit.id, seconds: Math.round(visit.seconds), last, form, seen: [...seen], projects: [...projects], gone, page: { ...page, seconds: Math.round(page.seconds), steps: page.steps.map(([w, s]) => [w, Math.round(s)]) } });
  if (body === sent) return;
  sent = body;
  if (!navigator.sendBeacon?.('/api/t', new Blob([body], { type: 'application/json' }))) fetch('/api/t', { method: 'POST', body, keepalive: true, headers: { 'content-type': 'application/json' } }).catch(() => {});
}
/** The next note goes out within this many seconds. */
const soon = (s: number) => { wait = Math.min(wait, s); };

/** Writes down something they did, in order: a form started, a project opened, a link followed. */
export const did = (what: string) => { if (visit && page.steps.length < 40) { page.steps.push([what, 0]); soon(3); } };
/** Tapped a way to reach Alex, or copied one. After a long visit the list is full, and this matters more than its last line. */
export const reached = (way: string) => { if (visit && page.steps.length >= 40) page.steps.pop(); did(way); soon(0); };
export const saw = (p: string) => { if (visit && !projects.has(p)) { projects.add(p); did(`p:${p}`); } };
export const typing = (e?: { currentTarget: Element }) => { if (visit && !form) { form = true; did(`form:${(e?.currentTarget as HTMLElement | undefined)?.dataset?.slot?.replace('gerz.', '') ?? 'draft'}`); soon(0); } };
/** Goes along with an idea. If the visit itself couldn't be counted, the server counts it then. */
export const visitId = () => visit?.id;
/** The whole number of the last ad click, for 90 days. Google's so Google can hear that it led to an inquiry (server/clicks.ts); Microsoft's, Reddit's and Meta's are only kept. It only leaves the browser together with an idea. */
function adClick() {
  const [kind, id, at] = (get('localStorage', CLICK) ?? '').split('|');
  if (id && !quiet && Date.now() - Number(at) < 90 * 86_400_000) return { kind, id, at: Number(at) };
  try { localStorage.removeItem(CLICK); } catch { /* storage is off */ }
}
/** Where an ad ran, for the same case, and its click. */
export const came = () => ({ source: facts.source, click: facts.click, ad: visit ? adClick() : undefined });

/** Starts a visit, or goes on with the one from the page before. Also when a page comes back: with the Back button, or the next morning in a tab left open (then the old visit is `over`, unless it went on in another tab). */
function begin(over = false, back = false) {
  const now = Date.now(), p = new URLSearchParams(location.search), mine = recall('sessionStorage') ?? visit, ours = quiet ? null : recall('localStorage');
  if (!mine) put('sessionStorage', VISIT, '|');
  const raw = (p.get('gclid') ?? p.get('gbraid') ?? p.get('wbraid') ?? p.get('msclkid') ?? p.get('rdt_cid') ?? '').slice(-20).replace(/[^\w-]/g, ''), paid = !!raw || PAID_MEDIUM.test(p.get('utm_medium') ?? '');
  back ||= ((performance.getEntriesByType?.('navigation')[0] as PerformanceNavigationTiming | undefined)?.type ?? 'navigate') !== 'navigate';
  // The same address again is a reload, the Back button or a tab from last week, not another click. Google counted it once as well.
  const click = raw || (paid ? `utm-${(p.get('utm_campaign') ?? '').replace(/[^\w-]/g, '')}` : ''), fresh = !!click && click !== mine?.click && !(back && mine) && !(raw && click === ours?.click);
  // The last click counts, also one on an ad elsewhere: then the one at Google brought nobody. Meta puts its number on every link, also on posts that cost nothing,
  // so that one only stays where no ad click is kept.
  const kind = ['gclid', 'gbraid', 'wbraid', 'msclkid', 'rdt_cid'].find((k) => p.has(k)) ?? (p.has('fbclid') ? 'fbclid' : ''), whole = p.get(kind) ?? '', good = /^[\w-]{20,200}$/.test(whole);
  if (fresh && !quiet) put('localStorage', CLICK, good ? `${kind}|${whole}|${now}` : '');
  else if (kind === 'fbclid' && good && !quiet && !(back && mine) && !/^(gclid|gbraid|wbraid|msclkid|rdt_cid)\|/.test(get('localStorage', CLICK) ?? '')) put('localStorage', CLICK, `${kind}|${whole}|${now}`);
  adClick();
  const alive = (v: Visit | null) => (v && now - v.at < HALF_HOUR ? v : null), old = fresh ? null : alive(over ? null : mine) ?? alive(ours);
  let visitor = quiet ? null : get('localStorage', VISITOR);
  if (!visitor && !quiet) { put('localStorage', VISITOR, id()); visitor = get('localStorage', VISITOR); }
  let inside = false; try { const r = new URL(document.referrer); inside = r.host === location.host && !/^\/(privacy|support|terms|login|portal|admin)/.test(r.pathname); } catch { /* no page before this one */ }
  const reload = (performance.getEntriesByType?.('navigation')[0] as PerformanceNavigationTiming | undefined)?.type === 'reload';
  // Without storage every page would look like a new person. So only the first one counts, the one that was not reached from here.
  mute = get('sessionStorage', VISIT) === null ? (visit ? mute : inside || reload) : !old && !mine && !fresh && inside;
  visit = old ? { ...old, click: click || old.click, pages: Math.max(old.pages, ours?.id === old.id ? ours.pages : 0) + 1 } : { id: id(), at: now, click: click || (mine?.click ?? ''), seconds: 0, pages: 1 };
  if (!old || old.id !== mine?.id) { seen.clear(); projects.clear(); form = false; }
  facts = { visitor, landing: location.pathname, referrer: document.referrer.split(/[?#]/)[0], from: p.get('from'), source: p.get('utm_source'), medium: p.get('utm_medium'), campaign: p.get('utm_campaign'), term: p.get('utm_term'), content: p.get('utm_content'), click: kind === 'msclkid' || kind === 'rdt_cid' ? kind : raw ? 'gclid' : p.has('fbclid') ? 'fbclid' : '', paid, again: !!click && !fresh, width: innerWidth, touch: navigator.maxTouchPoints > 1 };
  // How the visit began goes along on every page of it, so it isn't lost with the first note. A visit from another tab began differently.
  if (old && old.id === mine?.id) try { facts = { ...facts, ...JSON.parse(get('sessionStorage', FACTS) ?? '{}'), visitor }; } catch { /* not ours */ } else put('sessionStorage', FACTS, JSON.stringify(facts));
  page = { n: visit.pages, path: location.pathname, seconds: 0, depth: 0, steps: [] };
  last = was = null; scrolled = true; sent = ''; beat = moved = now; wait = 12;
  save(); send(document.hidden);
}

/** Once a second while somebody is looking: adds up the time, and where on the page it went. */
function tick() {
  const now = Date.now(), d = Math.min(2, (now - beat) / 1000); beat = now;
  if (!visit || document.hidden || now - moved > IDLE) return;
  visit.seconds += d; page.seconds += d;
  if (scrolled) { scrolled = false; page.depth = Math.max(page.depth, Math.min(100, Math.round(((scrollY + innerHeight) / document.documentElement.scrollHeight) * 100))); }
  const here = foot ? 'foot' : part ?? 'page', s = page.steps, top = s[s.length - 1];
  if (top?.[0] === here) top[1] += d;
  // Parts that only flew by while scrolling make room for the next one.
  else if (top && top[1] > 0 && top[1] < 2) { if (s[s.length - 2]?.[0] === here) { s.pop(); s[s.length - 1][1] += d; } else s[s.length - 1] = [here, d]; } else if (s.length < 40) s.push([here, d]);
  if (here !== 'page' && here === was) { seen.add(here); last = here; }
  was = here;
  if ((wait -= d) <= 0) { save(); send(); wait = 45; }
}

/**
 * A link that opens WhatsApp, a text or an email to Alex carries a short code in its words (src/shared/channels.ts), so that the message can be linked to this visit.
 * Only when the browser doesn't ask not to be tracked. The code is a piece of the visit's random number and means nothing anywhere else.
 */
function coded(a: HTMLAnchorElement) {
  if (!visit || quiet || mute) return;
  const ref = `(ref ${refOf(visit.id)})`, mail = a.protocol === 'mailto:', key = mail ? 'subject' : a.host === 'wa.me' || a.host === 'web.whatsapp.com' ? 'text' : a.protocol === 'sms:' ? 'body' : '';
  if (!key || (mail && !/^mailto:alex@gerz\.dev(\?|$)/i.test(a.href)) || decodeURIComponent(a.href).includes(ref)) return;
  // Written by hand, not with URLSearchParams, which would change how iPhones read a text's words (`?&body=`).
  const [base, query = ''] = a.href.split(/\?(.*)/s), parts = query.split('&'), at = parts.findIndex((x) => x.startsWith(`${key}=`)), said = at < 0 ? (mail ? 'Hi Alex' : '') : decodeURIComponent(parts[at].slice(key.length + 1));
  // "Hi, I have an idea: " goes on after the colon, so the code stands before it.
  const words = `${key}=${encodeURIComponent(/:\s*$/.test(said) ? said.replace(/:\s*$/, ` ${ref}: `) : `${said} ${ref}`.trim())}`;
  if (at < 0) parts.push(words); else parts[at] = words;
  a.href = `${base}?${parts.join('&').replace(/^&(?=\w)/, key === 'body' ? '&' : '')}`;
}

/** Ways to reach Alex besides the form. Only the fact that somebody tapped one is counted. */
const WAY: Record<string, string> = { 'mailto:': 'mail', 'tel:': 'tel', 'sms:': 'text', 'wa.me': 'whatsapp', 'web.whatsapp.com': 'whatsapp', 'www.instagram.com': 'instagram', 'www.linkedin.com': 'linkedin' };
const PARTS: [string, string][] = [['.stage', 'stage'], ['#about', 'about'], ['.proof', 'proof'], ['#pricing', 'pricing'], ['#how', 'how'], ['.proof-it', 'work'], ['#start', 'start']];
function start() {
  if (visit) return;
  quiet = !!(navigator as { globalPrivacyControl?: boolean }).globalPrivacyControl || navigator.doNotTrack === '1';
  window.counted = true;
  begin();
  // The part that lies across the middle of the screen is the one being read. The footer is too low to get there.
  if (document.querySelector('.stage')) {
    part = 'stage';
    const name = new Map<Element, string>(), middle = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) part = name.get(e.target)!; }), { rootMargin: '-50% 0px -49% 0px' });
    PARTS.forEach(([sel, n]) => { const el = document.querySelector(sel); if (el) { name.set(el, n); middle.observe(el); } });
    const end = document.querySelector('.foot'); if (end) new IntersectionObserver((es) => { foot = es[es.length - 1].isIntersecting; }, { threshold: 0.6 }).observe(end);
  }
  setInterval(tick, 1000);
  const awake = () => { if (Date.now() - moved > HALF_HOUR) begin(true); moved = Date.now(); };
  ['pointermove', 'pointerdown', 'keydown', 'touchstart', 'wheel'].forEach((k) => addEventListener(k, awake, { passive: true }));
  addEventListener('scroll', () => { scrolled = true; awake(); }, { passive: true });
  const leave = () => { if (Date.now() - moved < HALF_HOUR) save(); send(true); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); else { awake(); beat = Date.now(); soon(3); } });
  addEventListener('pagehide', leave);
  addEventListener('pageshow', (e) => { if (e.persisted) begin(false, true); });
  addEventListener('click', (e) => {
    const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null; if (!a) return;
    const way = WAY[a.protocol] ?? WAY[a.host]; if (way) { try { coded(a); } catch { /* never in the way */ } reached(way); } else if (a.host && a.host !== location.host) did(`out:${a.host.replace(/^www\./, '')}`); else if (a.pathname === '/privacy') did('privacy');
  }, true);
}
export function startTracking() {
  try {
    // The owner's own devices are left out: signing in to the admin marks them.
    if (visit || get('localStorage', 'gerz.me') || navigator.webdriver) return;
    // Chrome can load a page ahead of time. It counts once somebody really opens it.
    if ((document as { prerendering?: boolean }).prerendering) document.addEventListener('prerenderingchange', startTracking, { once: true }); else start();
  } catch (e) { console.error(e); }
}
