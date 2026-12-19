import { useCallback, useSyncExternalStore } from 'react';
import { LARGEST, PIECE } from '../shared/files';
import { READ_ONLY } from '../shared/platform';
import { typedSecret } from '../shared/access';

/**
 * Alex looking at a client's portal from the admin (src/admin/AsClient.tsx): /as-client?p=<person>. Everything is read from admin/as/<person>/ with Alex's own sign-in,
 * nothing is sent from here, and nothing is kept on this device, so the client's words, drafts and what they have read stay theirs. The server refuses any write there too.
 */
export const AS = location.pathname.replace(/\/$/, '') === '/as-client' ? Number(new URLSearchParams(location.search).get('p')) || -1 : 0;
/** Where a GET of the portal goes. */
export const apiOf = (path: string) => (AS ? `/api/admin/as/${AS}/${path}` : `/api/portal/${path}`);

const gone = new Set<() => void>();
/** Called when somebody signs out, or somebody else signs in here. */
export const onForget = (f: () => void) => { gone.add(f); };

/** A name for something that is sent. The server keeps what comes twice under one name only once. */
export const newKey = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');

export class ApiError extends Error { constructor(public status: number, message: string) { super(message); } }
export const OFFLINE = 'No connection right now. Check your internet and try again.';
/** Told when the server no longer knows this device, so the page can ask for a new code. */
let signedOut = () => {};
export const onSignedOut = (f: () => void) => { signedOut = f; };
const check = (status: number, data: any) => {
  if (status >= 200 && status < 300) return data;
  if (AS && status === 401) throw new ApiError(401, 'Sign in to the admin again, then open this once more.');
  if (status === 401) signedOut();
  throw new ApiError(status, typeof data?.error === 'string' ? data.error : status === 413 ? 'That file is too big.' : "That didn't work. Please try again in a moment.");
};
/** A bad connection can swallow a request without a word. After this long nobody waits any more. Sending the same again is safe: the server knows it. */
const LONGEST = 45_000;
/** GET without a body, POST with one. `last` lets the request finish while the page is closing. */
export async function call<T = any>(path: string, body?: unknown, last = false): Promise<T> {
  if (AS && body !== undefined) throw new ApiError(403, READ_ONLY);
  let r: Response, data: any; const stop = new AbortController(), t = setTimeout(() => stop.abort(), LONGEST);
  try { r = await fetch(apiOf(path), { signal: stop.signal, ...(body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), keepalive: last }) }); data = await r.json().catch(() => null); } catch { throw new ApiError(0, OFFLINE); } finally { clearTimeout(t); }
  if (stop.signal.aborted) throw new ApiError(0, OFFLINE);
  // A page instead of an answer means something between here and the server went wrong.
  if (r.ok && data === null) throw new ApiError(502, "That didn't work. Please try again in a moment.");
  return check(r.status, data);
}

const asBase64 = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).replace(/^data:[^,]*,/, '')); r.onerror = () => no(new ApiError(415, "This file can't be opened. Is it still there?")); r.readAsDataURL(b); });
/**
 * Phone pictures are often 5 to 12 MB. They are made just small enough for one piece, and stay sharp on any website. An iPhone's own kind (HEIC) becomes a JPG where the browser can read it, because most others can't.
 * Everything else goes as it is, and so does a picture that this browser can't open.
 */
async function shrink(file: File): Promise<{ name: string; blob: Blob }> {
  const heic = /^image\/hei[cf]/.test(file.type) || /\.hei[cf]$/i.test(file.name), same = { name: file.name, blob: file }, fits = file.size <= LARGEST;
  if (!heic && file.size <= PIECE) return same;
  if (heic || /^image\/(jpe?g|webp|avif|bmp|tiff)/.test(file.type) || (!fits && file.type === 'image/png')) {
    const src = URL.createObjectURL(file);
    try {
      const img = new Image(); img.src = src; await img.decode();
      for (const side of [3200, 2400, 1800]) {
        const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        const x = c.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
        const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.88));
        if (blob && blob.size <= PIECE) return { name: file.name.replace(/\.\w+$/, '') + '.jpg', blob };
      }
    } catch { /* goes as it is */ } finally { URL.revokeObjectURL(src); }
  }
  if (fits) return same;
  throw new ApiError(413, `It has ${bytes(file.size)}, and up to ${LARGEST / 1e6}\u00a0MB fit here. ${/^video\//.test(file.type) ? 'Send a shorter piece of the film, or' : 'Please'} put it into iCloud, Google Drive or Dropbox and send us the link in a message.`);
}
/** Until there is a connection again and somebody looks at the page: a phone stops everything when its screen goes dark. At least so long. */
const rest = (ms: number) => new Promise<void>((ok) => setTimeout(() => { const look = () => { if (navigator.onLine === false || document.hidden) return; removeEventListener('online', look); document.removeEventListener('visibilitychange', look); ok(); }; addEventListener('online', look); document.addEventListener('visibilitychange', look); look(); }, ms));
/** One request. XMLHttpRequest, because fetch can't say how far it is. When nothing moves for so long, the connection is gone, also if the phone doesn't notice. */
const SILENT = 45_000;
const post = (path: string, body: string, progress: (part: number) => void) => new Promise<any>((ok, no) => {
  if (AS) return no(new ApiError(403, READ_ONLY));
  const x = new XMLHttpRequest(); let t = 0;
  const alive = () => { clearTimeout(t); t = window.setTimeout(() => x.abort(), SILENT); }, gone = () => { clearTimeout(t); no(new ApiError(0, OFFLINE)); };
  x.open('POST', `/api/portal/${path}`); x.setRequestHeader('content-type', 'application/json');
  x.upload.onprogress = (e) => { alive(); if (e.lengthComputable) progress(e.loaded / e.total); };
  x.onerror = x.onabort = gone;
  x.onload = () => { clearTimeout(t); let d: any = null; try { d = JSON.parse(x.responseText); } catch { /* not an answer */ } try { if (x.status === 200 && !d) throw new ApiError(502, "That didn't work. Please try again in a moment."); ok(check(x.status, d)); } catch (e) { no(e); } };
  alive(); x.send(body);
});
/** What is already on its way, so that "Try again" goes on where it stopped. */
const going = new WeakMap<File, { name: string; blob: Blob; key: string; n: number }>();
/** Sends one file, in pieces if it is large. A lost connection is waited for, and the same piece sent again; the server knows it by its key. Resolves with the name it was saved under. */
export async function sendFile(project: number, file: File, progress: (part: number, /** Waits for a connection. */ lost?: boolean) => void, from: { with?: 'request' | 'checkin'; step?: number } = {}, /** The file as it was kept, with its number (a check-in names it in the answer). */ kept?: (f: { id: number; name: string }) => void): Promise<string> {
  if (AS) throw new ApiError(403, READ_ONLY);
  let g = going.get(file);
  if (!g) { g = { ...(await shrink(file)), key: newKey(), n: 0 }; going.set(file, g); }
  const { name, blob, key } = g, of = Math.max(1, Math.ceil(blob.size / PIECE));
  for (; ; g.n++) {
    const n = g.n, body = JSON.stringify({ name, type: blob.type || 'application/octet-stream', data: await asBase64(blob.slice(n * PIECE, (n + 1) * PIECE)), key, ...(of > 1 ? { n, of } : {}), ...from });
    for (let wait = 1000; ; wait *= 3) {
      try { const d = await post(`projects/${project}/files`, body, (p) => progress((n + p) / of)); if (n + 1 < of && !d.id) break; going.delete(file); if (d.id) kept?.({ id: d.id, name: typeof d.name === 'string' ? d.name : name }); return typeof d.name === 'string' ? d.name : name; } catch (e) {
        const code = (e as ApiError).status;
        if (code === 409) going.delete(file);
        if ((code && code < 500) || code === 507 || wait > 30_000) throw e;
        progress(n / of, true); await rest(wait);
      }
    }
  }
}
export const fileUrl = (id: number) => apiOf(`files/${id}`);

/** A value that outlives the page it belongs to: what is on its way stays on its way while they look at another one. */
export function shared<T>(first: T) {
  let v = first; const ears = new Set<() => void>(), get = () => v, hear = (f: () => void) => { ears.add(f); return () => { ears.delete(f); }; };
  const set = (n: T) => { v = n; ears.forEach((f) => f()); };
  onForget(() => set(first));
  return { get, set, use: () => useSyncExternalStore(hear, get) };
}
/** What somebody is typing is kept on this device until it is sent, so a closed tab or an expired sign-in loses nothing. */
const kept = new Map<string, string>(), store = AS ? { get: (k: string) => kept.get(k) ?? '', set: (k: string, v: string) => { if (v) kept.set(k, v); else kept.delete(k); } } // Looking as a client: only in memory.
  : { get: (k: string) => { try { return localStorage.getItem(k) ?? ''; } catch { return ''; } }, set: (k: string, v: string) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch { /* private window */ } } };
const drafts = shared<Record<string, string>>({});
export const setDraft = (key: string, v: string) => { store.set(`portal:draft:${key}`, v); drafts.set({ ...drafts.get(), [key]: v }); };
export function useDraft(key: string): [string, (v: string) => void] {
  const v = drafts.use()[key];
  return [v ?? draftOf(key), useCallback((n: string) => setDraft(key, n), [key])];
}
export const draftOf = (key: string) => drafts.get()[key] ?? store.get(`portal:draft:${key}`);
/** These words have arrived. What was typed while they were on their way stays. */
export const arrived = (key: string, was: string) => { const now = draftOf(key); setDraft(key, now.startsWith(was) ? now.slice(was.length).trimStart() : now); remember(`try:${key}`, ''); };
/** The name for these very words: the same when they are sent again after the answer got lost, also days later, and a new one as soon as a word is different. */
export const keyFor = (what: string, words: string) => { const at = `try:${what}`, old = recall(at), key = old.slice(33) === words ? old.slice(0, 32) : newKey(); remember(at, `${key} ${words}`); return key; };
/** Words somebody typed and never sent. Their name under a proposal isn't one, and neither is a beginning we wrote for them ("About the payment: "). */
export const typed = () => { if (AS) return false; try { return Object.keys(localStorage).some((k) => /^portal:draft:(?!name)/.test(k) && /[^:\s]\s*$/.test(localStorage.getItem(k) ?? '')); } catch { return false; } };
/** Nothing is cut off in silence: some paste the texts for their whole website. */
/**
 * What stands against sending a text the client typed, or ''. Too long; or a password or a key in it (`typedSecret`, the access list's check made for ordinary words): nothing like that is typed into gerz.dev.
 * A test login for the stores goes through Send us a login under Access instead, locked on their device (secretbox). What they wrote stays in the box.
 */
export const tooLong = (s: string, max: number) => { const n = s.trim().length, f = (x: number) => x.toLocaleString('en-US'), what = n <= 20_000 ? typedSecret(s) : null; /* "Day pass: free" is a price list, not a password (typedSecret). */ return n > max ? `That has ${f(n)} characters, and ${f(max)} fit here. Send it in two parts, or as a file.` : what ? `That looks like ${what}, so it wasn't sent. Please never type one here: use Send us a login under Access, which locks it on your device first.` : ''; };
export const remember = (k: string, v: string) => store.set(`portal:${k}`, v);
export const recall = (k: string) => store.get(`portal:${k}`);
/** Read here, so it isn't new on their other devices either. Without a connection this device still knows, and the server hears it next time. */
export const markRead = (key: string, path: string, id: number, known = 0) => { if (!id || AS) return; remember(key, String(id)); if (id > known) call(`${path}/read`, { id }).catch(() => {}); };
/** On signing out nothing stays behind, because the device may be shared. */
export const forget = () => { gone.forEach((f) => f()); kept.clear(); if (AS) return; try { Object.keys(localStorage).filter((k) => k.startsWith('portal:')).forEach((k) => localStorage.removeItem(k)); } catch { /* private window */ } };

/* Words for dates and money */
/** 'YYYY-MM-DD' is a day on the calendar, not a moment, so it must not move with the time zone. */
export const toDate = (s: string) => (/^\d{4}-\d\d-\d\d$/.test(s) ? new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8)) : new Date(s));
const midnight = (d: Date) => +new Date(d.getFullYear(), d.getMonth(), d.getDate());
/** Whole days from today: 0 is today, -1 yesterday. */
export const daysTo = (s: string) => Math.round((midnight(toDate(s)) - midnight(new Date())) / 864e5);
export const day = (s: string) => { const d = toDate(s); return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', ...(d.getFullYear() === new Date().getFullYear() || Math.abs(daysTo(s)) < 120 ? {} : { year: 'numeric' }) }).replace(/ (\d+)/, '\u00a0$1'); };
export const near = (s: string) => { const n = daysTo(s); return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n === -1 ? 'yesterday' : day(s); };
/** For the start of a line. */
export const up = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const clock = (s: string) => toDate(s).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
export const money = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0 })}`;
export const bytes = (n: number) => (n < 1e6 ? `${Math.max(1, Math.round(n / 1e3))}\u00a0KB` : `${(n / 1e6).toFixed(1)}\u00a0MB`);
export const bare = (url: string) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
/** Links come from the server, but only web addresses may become one. */
export const web = (url: string | null | undefined) => (url && /^https?:\/\//i.test(url) ? url : null);
