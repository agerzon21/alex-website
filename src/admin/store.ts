import { useEffect, useSyncExternalStore } from 'react';
import { api } from './api';

/**
 * One small memory for everything the admin has loaded. A screen shows what is already here at once and checks for news behind it.
 * Changes show immediately, are sent, and can be taken back; if the server refuses one, the screen returns to the truth.
 */
interface Entry { data?: any; fail?: string; stale: boolean; busy?: Promise<void>; seq: number }
const seen = new Map<string, Entry>(), heard = new Set<() => void>();
let version = 0;
const tell = () => { version++; heard.forEach((f) => f()); };
const listen = (f: () => void) => { heard.add(f); return () => { heard.delete(f); }; };
const entry = (path: string) => { let e = seen.get(path); if (!e) seen.set(path, (e = { stale: true, seq: 0 })); return e; };
const watched = new Map<string, number>();

function load(path: string): Promise<void> {
  const e = entry(path), mine = ++e.seq; e.stale = false;
  return (e.busy = api(path).then((d) => { if (e.seq !== mine) return; e.data = settle(d); e.fail = undefined; tell(); }, (x) => { if (e.seq !== mine) return; e.fail = (x as Error).message; e.stale = true; tell(); }));
}
export function useData<T>(path: string | null, every = 0): { data: T | undefined; fail: string; again: () => void } {
  useSyncExternalStore(listen, () => version);
  useEffect(() => {
    if (!path) return;
    watched.set(path, (watched.get(path) ?? 0) + 1); load(path);
    const t = every ? setInterval(() => { if (!document.hidden) load(path); }, every) : 0;
    return () => { clearInterval(t); const n = watched.get(path)! - 1; if (n) watched.set(path, n); else watched.delete(path); };
  }, [path, every]);
  const e = path ? seen.get(path) : undefined;
  return { data: e?.data, fail: e?.data ? '' : e?.fail ?? '', again: () => { if (path) load(path); } };
}
export const peek = <T,>(path: string): T | undefined => seen.get(path)?.data;
/** Asks for everything on the screen again and forgets that the rest was fresh. */
export function refresh() { for (const [p, e] of seen) { if (watched.has(p)) load(p); else e.stale = true; } }
export const forget = () => { seen.clear(); tell(); };
/** Changes what is shown right away, in every place that shows it. */
export function patch(fn: (data: any, path: string) => any) { for (const [p, e] of seen) if (e.data) { const d = fn(e.data, p); if (d !== e.data) { e.data = d; e.seq++; } } tell(); }
const swap = (v: any, hit: (o: any) => any): any => {
  if (Array.isArray(v)) { let same = true; const l = v.map((x) => { const y = swap(x, hit); if (y !== x) same = false; return y; }); return same ? v : l; }
  if (v && typeof v === 'object') { const own = hit(v); if (own !== v) return own; let out = v; for (const k in v) { const y = swap(v[k], hit); if (y !== v[k]) { if (out === v) out = { ...v }; out[k] = y; } } return out; }
  return v;
};
/** What marks each kind of thing, so one change reaches the list, the page and the calendar together. */
const MARK: Record<string, string> = { people: 'stage', projects: 'phase', steps: 'sort', deliverables: 'answer', payments: 'amount', events: 'starts_at', proposals: 'credit_line', requests: 'level' };
const is = (kind: string, id: number) => (o: any) => Number(o.id) === id && MARK[kind] in o && !(kind === 'events' && o.from) && !(kind === 'people' && 'subject' in o);

/* Notes at the bottom of the screen, most with Undo. */
export interface Note { id: number; text: string; bad?: boolean; undo?: () => void; go?: { text: string; to: string } }
let notes: Note[] = [], count = 0;
const timers = new Map<number, ReturnType<typeof setTimeout>>();
export const useNotes = () => useSyncExternalStore(listen, () => notes);
export const drop = (id: number) => { clearTimeout(timers.get(id)); timers.delete(id); notes = notes.filter((n) => n.id !== id); tell(); };
export const keep = (id: number, on: boolean) => { clearTimeout(timers.get(id)); if (!on) timers.set(id, setTimeout(() => drop(id), 4000)); };
export function note(text: string, o: Omit<Note, 'id' | 'text'> = {}, ms = o.bad ? 10_000 : 7000) {
  const n = { id: ++count, text, ...o }; notes = [...notes.slice(-1), n]; timers.set(n.id, setTimeout(() => drop(n.id), ms)); tell(); return n.id;
}
export const undoLast = () => { const n = notes.filter((x) => x.undo).at(-1); if (!n) return false; drop(n.id); n.undo!(); return true; };
export const oops = (e: unknown) => note((e as Error).message, { bad: true });

/** Writes fields into one thing wherever it is shown. Without a connection this is also the only way back. */
const put = (kind: string, id: number, fields: object) => patch((d) => swap(d, (o) => (is(kind, id)(o) ? { ...o, ...fields } : o)));
/** Changes some fields of one thing: shown now, sent now, undone with one click. */
export async function change<T extends { id: number }>(kind: string, thing: T, fields: Partial<T>, said?: string) {
  const before = Object.fromEntries(Object.keys(fields).map((k) => [k, (thing as any)[k]]));
  put(kind, thing.id, fields);
  try { const r = await api(`admin/${kind}/${thing.id}`, fields); if (said) note(said, { undo: () => { change(kind, { ...thing, ...fields }, before as Partial<T>); } }); refresh(); return r ?? {}; } catch (e) { put(kind, thing.id, before); oops(e); refresh(); return null; }
}
/** What the server says when a client could not be reached. */
export const mailed = (r: any, who: string) => { if (r?.emailed === false) note(`Saved, but the email to ${who} didn't go out. Tell them another way.`, { bad: true }); };

/** Changes that email a client wait a few seconds, so Undo really undoes them. */
const held = new Map<string, { kind: string; id: number; fields: object; go: () => void }>();
const withHeld = (d: any): any => { let out = d; for (const h of held.values()) out = swap(out, (o) => (is(h.kind, h.id)(o) ? { ...o, ...h.fields } : o)); return out; };
export function hold<T extends { id: number }>(kind: string, thing: T, fields: Partial<T>, said: string, who: string) {
  const key = `${kind}/${thing.id}`, before = Object.fromEntries(Object.keys(fields).map((k) => [k, (thing as any)[k]])); let timer: ReturnType<typeof setTimeout>;
  const go = () => { clearTimeout(timer); if (!held.has(key)) return; api(`admin/${key}`, fields).then((r) => { held.delete(key); mailed(r, who); refresh(); }, (e) => { held.delete(key); put(kind, thing.id, before); oops(e); refresh(); }); };
  held.set(key, { kind, id: thing.id, fields, go }); patch((d) => withHeld(d)); timer = setTimeout(go, 7000);
  note(said, { undo: () => { clearTimeout(timer); held.delete(key); put(kind, thing.id, before); refresh(); } }, 6900);
}

/** Removed things disappear at once, but only leave for good when the time for Undo is over. */
const leaving = new Map<string, { kind: string; id: number; go: () => void }>();
const without = (d: any): any => {
  if (!leaving.size) return d;
  const gone = [...leaving.values()], lost = (o: any) => o && typeof o === 'object' && gone.some((g) => is(g.kind, g.id)(o));
  const walk = (v: any): any => { if (Array.isArray(v)) { const l = v.filter((x) => !lost(x)).map(walk); return l.length === v.length && l.every((x, i) => x === v[i]) ? v : l; } if (v && typeof v === 'object') { let out = v; for (const k in v) { const y = walk(v[k]); if (y !== v[k]) { if (out === v) out = { ...v }; out[k] = y; } } return out; } return v; };
  return walk(d);
};
const settle = (d: any) => withHeld(without(d));
export function remove(kind: string, id: number, said: string) {
  const key = `${kind}/${id}`; let timer: ReturnType<typeof setTimeout>;
  const go = () => { clearTimeout(timer); if (!leaving.has(key)) return; api(`admin/${key}/remove`, {}).then(() => { leaving.delete(key); }, (e) => { leaving.delete(key); oops(e); refresh(); }); };
  leaving.set(key, { kind, id, go }); patch((d) => without(d)); timer = setTimeout(go, 7000);
  note(said, { undo: () => { clearTimeout(timer); leaving.delete(key); refresh(); } }, 6900);
}
/** The same patience for things that have their own way of ending. */
export function later(said: string, go: () => void, undo: () => void) { const t = setTimeout(go, 7000), end = () => { clearTimeout(t); removeEventListener('pagehide', now); }, now = () => { end(); go(); }; addEventListener('pagehide', now); setTimeout(() => removeEventListener('pagehide', now), 7100); note(said, { undo: () => { end(); undo(); } }, 6900); }
// Back online, or back on this page: what is on the screen is checked again.
addEventListener('online', refresh); document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
addEventListener('pagehide', () => { leaving.forEach((l) => l.go()); held.forEach((h) => h.go()); });

/** Creates something, then shows the fresh state. Returns what the server answered, or null when it said no. */
export async function create<T = any>(kind: string, body: Record<string, unknown>, said?: string, go?: Note['go']): Promise<T | null> {
  try { const r = await api<T>(`admin/${kind}`, body); if (said) note(said, { go }); refresh(); return r; } catch (e) { oops(e); return null; }
}
