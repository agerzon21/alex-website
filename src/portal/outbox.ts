import { useEffect } from 'react';
import type { PortalHome } from '../shared/platform';
import { ApiError, call, newKey, recall, remember, shared } from './api';

/** A message on its way. It stays on this device until the server has it, so nobody loses words by looking at another page, closing the tab, or in a place without a connection. */
export interface Out { /** The server keeps one message for each, however often it is sent. */ key: string; at: number; text: string; failed?: string }
const list = shared<Out[]>([]), put = (l: Out[]) => { list.set(l); remember('out', l.length ? JSON.stringify(l) : ''); }, change = (key: string, o: Partial<Out>) => put(list.get().map((m) => (m.key === key ? { ...m, ...o } : m)));
export const drop = (key: string) => put(list.get().filter((m) => m.key !== key));
const HOUR = 36e5, LOST = "This one didn't go out.";
let running = false, watched = 0, then: { reload: () => Promise<void>; say: (text: string, bad?: boolean) => void };
/** One after the other, in the order they were written. One that failed waits for a tap, or for the connection to come back. */
async function run() {
  if (running) return; running = true;
  for (let m: Out | undefined; (m = list.get().find((x) => !x.failed));) {
    try { await call('messages', { text: m.text, key: m.key }); await then.reload(); drop(m.key); } catch (e) {
      const { status, message } = e as ApiError;
      if (status === 401) break; // Goes on by itself once they have signed in again.
      change(m.key, { failed: status || navigator.onLine !== false ? message : "No connection. It goes out once you're back online." });
      if (!watched) then.say("Your message wasn't sent. You find it under Messages.", true);
    }
  }
  running = false;
}
export const post = (text: string) => { put([...list.get(), { key: newKey(), at: Date.now(), text }]); run(); };
export const again = (key: string) => { change(key, { failed: undefined }); run(); };
addEventListener('online', () => { if (!list.get().length || !then) return; put(list.get().map((m) => (Date.now() - m.at < HOUR ? { ...m, failed: undefined } : m))); run(); });
/** Whether the server doesn't have it. */
const missing = (home: PortalHome) => (m: Out) => !home.messages.some((x) => x.key === m.key);
/** With every look at the server: what it has isn't called unsent any more, also when its answer got lost. */
export const compare = (home: PortalHome) => { const l = list.get(), left = l.filter(missing(home)); if (left.length < l.length) put(left); };
/** When the page opens: what arrived although the answer got lost is taken off the list, what is fresh goes out, and what is old asks first. */
export function pickUp(home: PortalHome, o: typeof then) {
  then = o; if (running) return;
  let old: Out[] = []; try { old = list.get().length ? list.get() : JSON.parse(recall('out') || '[]'); } catch { /* not ours */ }
  if (!old.length) return;
  put(old.filter(missing(home)).map((m) => ({ ...m, failed: Date.now() - m.at < HOUR ? undefined : LOST })));
  if (list.get().some((m) => m.failed)) o.say("A message of yours wasn't sent. You find it under Messages.", true);
  run();
}
export const unsent = () => list.get().length > 0;
export const useOutbox = () => { useEffect(() => { watched++; return () => { watched--; }; }, []); return list.use(); };
