import { useCallback, useState } from 'react';

export class ApiError extends Error { constructor(public status: number, message: string) { super(message); } }
const OFFLINE = 'No connection right now. Check your internet and try again.';
/** Told when the server no longer knows this device, so the page can ask for a new code. */
let signedOut = () => {};
export const onSignedOut = (f: () => void) => { signedOut = f; };
const check = (status: number, data: any) => {
  if (status >= 200 && status < 300) return data;
  if (status === 401) signedOut();
  throw new ApiError(status, status === 413 ? 'That file is too big.' : typeof data?.error === 'string' ? data.error : "That didn't work. Please try again in a moment.");
};
/** GET without a body, POST with one. `last` lets the request finish while the page is closing. */
export async function call<T = any>(path: string, body?: unknown, last = false): Promise<T> {
  let r: Response;
  try { r = await fetch(`/api/portal/${path}`, body === undefined ? undefined : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), keepalive: last }); } catch { throw new ApiError(0, OFFLINE); }
  const data = await r.json().catch(() => null);
  // A page instead of an answer means something between here and the server went wrong.
  if (r.ok && data === null) throw new ApiError(502, "That didn't work. Please try again in a moment.");
  return check(r.status, data);
}

/** Files travel as text inside JSON, so the server takes 3 MB at most. */
export const MAX = 3_000_000;
const asBase64 = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).replace(/^data:[^,]*,/, '')); r.onerror = () => no(new ApiError(0, "I can't open that file. Is it still there?")); r.readAsDataURL(b); });
/** Phone pictures are often 5 to 10 MB. They are made just small enough to travel, and stay sharp on any website. */
async function shrink(file: File): Promise<{ name: string; blob: Blob }> {
  if (file.size <= MAX) return { name: file.name, blob: file };
  const big = new ApiError(413, `${file.name} is bigger than 3 MB. Send me a link to it in a message instead.`);
  if (!/^image\/(?!svg|gif)/.test(file.type)) throw big;
  const src = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = src;
    await img.decode().catch(() => { throw new ApiError(415, `This device can't open ${file.name}. Save it as a JPG and try again.`); });
    for (const side of [3200, 2400, 1800]) {
      const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      const x = c.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
      const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.88));
      if (blob && blob.size <= MAX) return { name: file.name.replace(/\.\w+$/, '') + '.jpg', blob };
    }
    throw big;
  } finally { URL.revokeObjectURL(src); }
}
/** Sends one file. XMLHttpRequest, because fetch can't say how far it is. Resolves with the name it was saved under. */
export async function sendFile(project: number, file: File, progress: (part: number) => void, from: { with?: 'request'; step?: number } = {}): Promise<string> {
  const { name, blob } = await shrink(file), body = JSON.stringify({ name, type: blob.type || 'application/octet-stream', data: await asBase64(blob), ...from });
  return new Promise((ok, no) => {
    const x = new XMLHttpRequest();
    x.open('POST', `/api/portal/projects/${project}/files`); x.setRequestHeader('content-type', 'application/json');
    x.upload.onprogress = (e) => e.lengthComputable && progress(e.loaded / e.total);
    x.onerror = () => no(new ApiError(0, OFFLINE));
    x.onload = () => { let d: any = null; try { d = JSON.parse(x.responseText); } catch { /* not an answer */ } try { check(x.status, d); ok(typeof d?.name === 'string' ? d.name : name); } catch (e) { no(e); } };
    x.send(body);
  });
}
export const fileUrl = (id: number) => `/api/portal/files/${id}`;

/** What somebody is typing is kept on this device until it is sent, so a closed tab or an expired sign-in loses nothing. */
const store = { get: (k: string) => { try { return localStorage.getItem(k) ?? ''; } catch { return ''; } }, set: (k: string, v: string) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch { /* private window */ } } };
export function useDraft(key: string): [string, (v: string) => void] {
  const k = `portal:draft:${key}`, [v, setV] = useState(() => store.get(k));
  return [v, useCallback((n: string) => { setV(n); store.set(k, n); }, [k])];
}
export const setDraft = (key: string, v: string) => store.set(`portal:draft:${key}`, v);
export const remember = (k: string, v: string) => store.set(`portal:${k}`, v);
export const recall = (k: string) => store.get(`portal:${k}`);
/** Read here, so it isn't new on their other devices either. Without a connection this device still knows, and the server hears it next time. */
export const markRead = (key: string, path: string, id: number, known = 0) => { if (!id) return; remember(key, String(id)); if (id > known) call(`${path}/read`, { id }).catch(() => {}); };
/** On signing out nothing stays behind, because the device may be shared. */
export const forget = () => { try { Object.keys(localStorage).filter((k) => k.startsWith('portal:')).forEach((k) => localStorage.removeItem(k)); } catch { /* private window */ } };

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
