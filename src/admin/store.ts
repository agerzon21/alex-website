import { useEffect, useSyncExternalStore } from 'react';
import { api, ApiError, type Clash } from './api';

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
const MARK: Record<string, string> = { people: 'stage', projects: 'phase', steps: 'sort', deliverables: 'answer', payments: 'amount', events: 'starts_at', proposals: 'credit_line', requests: 'level', samples: 'asked', plan_items: 'every' };
const is = (kind: string, id: number) => (o: any) => Number(o.id) === id && MARK[kind] in o && !(kind === 'events' && o.from) && !(kind === 'people' && 'subject' in o);

/* Notes at the bottom of the screen, most with Undo. They stay as on the client's page: 20 seconds, longer under a finger or with the focus, but not for ever. */
const WAIT = 20_000, HELD = 120_000;
export interface Note { id: number; text: string; bad?: boolean; undo?: () => void; go?: { text: string; to: string }; /** Sends what could still be taken back. It runs once, when the note goes for any reason but Undo. */ save?: () => Promise<unknown> }
let notes: Note[] = [], count = 0;
const timers = new Map<number, ReturnType<typeof setTimeout>>(), holds = new Map<number, number>();
export const useNotes = () => useSyncExternalStore(listen, () => notes);
const start = (n: Note) => { clearTimeout(timers.get(n.id)); timers.set(n.id, setTimeout(() => drop(n.id), holds.get(n.id) ? HELD : n.undo ? WAIT : n.bad ? 10_000 : 7000)); };
export const drop = (id: number, undone = false) => { const n = notes.find((x) => x.id === id); if (!n) return; clearTimeout(timers.get(id)); timers.delete(id); holds.delete(id); notes = notes.filter((x) => x !== n); tell(); return undone ? undefined : n.save?.(); };
export const keep = (id: number, on: boolean) => { const n = notes.find((x) => x.id === id); if (!n) return; holds.set(id, Math.max(0, (holds.get(id) ?? 0) + (on ? 1 : -1))); start(n); };
export function note(text: string, o: Omit<Note, 'id' | 'text'> = {}) {
  const n = { id: ++count, text, ...o }; notes.slice(0, -1).forEach((x) => drop(x.id)); notes = [...notes, n]; start(n); tell(); return n.id;
}
/** Sends everything that waits for the end of its Undo. Before anything that tells a client what is there now, and when Alex leaves. */
export const settled = () => Promise.all(notes.filter((n) => n.save).map((n) => drop(n.id)));
export const undoLast = () => { const n = notes.filter((x) => x.undo).at(-1); if (!n) return false; drop(n.id, true); n.undo!(); return true; };
export const oops = (e: unknown) => note((e as Error).message, { bad: true });

/** Writes fields into one thing wherever it is shown. Without a connection this is also the only way back. */
const put = (kind: string, id: number, fields: object) => patch((d) => swap(d, (o) => (is(kind, id)(o) ? { ...o, ...fields } : o)));
/** Changes some fields of one thing: shown now, sent now, undone with one click. With `clash`, for what is written for longer: `thing` is what Alex saw, and the server doesn't save over anything newer. */
export async function change<T extends { id: number }>(kind: string, thing: T, fields: Partial<T>, said?: string, clash?: (c: Clash) => void) {
  const before = Object.fromEntries(Object.keys(fields).map((k) => [k, (thing as any)[k]]));
  put(kind, thing.id, fields);
  try { const r = await api(`admin/${kind}/${thing.id}`, clash ? { ...fields, was: before } : fields); if (said) note(said, { undo: () => { change(kind, { ...thing, ...fields }, before as Partial<T>); } }); refresh(); return r ?? {}; } catch (e) { put(kind, thing.id, before); const c = (e as ApiError).clash; if (c && clash) clash(c); else oops(e); refresh(); return null; }
}
/** What the server says when a client could not be reached. */
export const mailed = (r: any, who: string) => { if (r?.emailed === false) note(`Saved, but the email to ${who} didn't go out. Tell them another way.`, { bad: true }); };

/** Changes that email a client wait until their Undo is gone, so Undo really undoes them. */
const held = new Map<string, { kind: string; id: number; fields: object; note: number }>();
const withHeld = (d: any): any => { let out = d; for (const h of held.values()) out = swap(out, (o) => (is(h.kind, h.id)(o) ? { ...o, ...h.fields } : o)); return out; };
export function hold<T extends { id: number }>(kind: string, thing: T, fields: Partial<T>, said: string, who: string) {
  const key = `${kind}/${thing.id}`, before = Object.fromEntries(Object.keys(fields).map((k) => [k, (thing as any)[k]])), mine = { kind, id: thing.id, fields, note: 0 }, end = () => { if (held.get(key) === mine) held.delete(key); };
  held.set(key, mine); patch((d) => withHeld(d));
  mine.note = note(said, { save: () => api(`admin/${key}`, fields).then((r) => { end(); mailed(r, who); refresh(); }, (e) => { end(); put(kind, thing.id, before); oops(e); refresh(); }), undo: () => { end(); put(kind, thing.id, before); refresh(); } });
}

/** Removed things disappear at once, but only leave for good when the time for Undo is over. */
const leaving = new Map<string, { kind: string; id: number }>();
const without = (d: any): any => {
  if (!leaving.size) return d;
  const gone = [...leaving.values()], lost = (o: any) => o && typeof o === 'object' && gone.some((g) => is(g.kind, g.id)(o));
  const walk = (v: any): any => { if (Array.isArray(v)) { const l = v.filter((x) => !lost(x)).map(walk); return l.length === v.length && l.every((x, i) => x === v[i]) ? v : l; } if (v && typeof v === 'object') { let out = v; for (const k in v) { const y = walk(v[k]); if (y !== v[k]) { if (out === v) out = { ...v }; out[k] = y; } } return out; } return v; };
  return walk(d);
};
const settle = (d: any) => withHeld(without(d));
export function remove(kind: string, id: number, said: string) {
  const key = `${kind}/${id}`, shown = held.get(key);
  if (shown) { held.delete(key); drop(shown.note, true); } // Nobody gets an email about something that is gone.
  leaving.set(key, { kind, id }); patch((d) => without(d));
  note(said, { save: () => api(`admin/${key}/remove`, {}).then(() => { leaving.delete(key); refresh(); }, (e) => { leaving.delete(key); oops(e); refresh(); }), undo: () => { leaving.delete(key); refresh(); } });
}
/** The same patience for things that have their own way of ending. */
export const later = (said: string, save: () => Promise<unknown>, undo: () => void) => note(said, { save, undo });
// Back online, or back on this page: what is on the screen is checked again. Leaving it, also for another app, sends what waits: a phone may never come back.
addEventListener('online', refresh); document.addEventListener('visibilitychange', () => { if (document.hidden) settled(); else refresh(); });
addEventListener('pagehide', () => { settled(); });

/** Creates something, then shows the fresh state. Returns what the server answered, or null when it said no. */
export async function create<T = any>(kind: string, body: Record<string, unknown>, said?: string, go?: Note['go']): Promise<T | null> {
  try { const r = await api<T>(`admin/${kind}`, body); if (said) note(said, { go }); refresh(); return r; } catch (e) { oops(e); return null; }
}
