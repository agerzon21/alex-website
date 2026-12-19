import { useEffect, useSyncExternalStore } from 'react';
import { go, type Page } from './where';
import { closed } from './wipe';

/**
 * What the assistant's panel and the pages tell each other: whether it is open, what Alex has open when the address doesn't say so,
 * and the reply box of the conversation on the screen.
 */
export interface Reply { thread: number; text: string; busy: boolean; write: (how: string) => Promise<void>; put: (text: string) => void }
interface Desk { open: boolean; about: { page: Page; id: number } | null; reply: Reply | null; /** A question typed somewhere else, for the panel to ask. */ say: string }
const OPEN = 'gerz.helper', kept = () => { try { return localStorage.getItem(OPEN); } catch { return null; } };
/** Beside the page where there is room; otherwise a sheet, which never opens by itself. */
export const BESIDE = '(min-width:1280px) and (min-height:501px)';
let desk: Desk = { open: matchMedia(BESIDE).matches && (kept() ?? (innerWidth >= 2200 ? '1' : '0')) === '1', about: null, reply: null, say: '' };
const heard = new Set<() => void>(), listen = (f: () => void) => { heard.add(f); return () => { heard.delete(f); }; };
export const setDesk = (p: Partial<Desk>) => { desk = { ...desk, ...p }; if ('open' in p && matchMedia(BESIDE).matches) try { localStorage.setItem(OPEN, p.open ? '1' : '0'); } catch { /* private mode */ } heard.forEach((f) => f()); };
export const getDesk = () => desk;
export const useDesk = () => useSyncExternalStore(listen, getDesk);
/** For a page that shows something the address doesn't name, such as the first request in the list. */
export function useAbout(page: Page, id: number | null) {
  useEffect(() => { if (!id) return; setDesk({ about: { page, id } }); return () => { if (desk.about?.page === page && desk.about.id === id) setDesk({ about: null }); }; }, [page, id]);
}
export const askHelper = (say: string) => setDesk({ open: true, say });
/** Words that are meant for the assistant itself, not for the reply. */
export const isTalk = (s: string) => /\?\s*$/.test(s) || /^\s*(please\s+)?(remember|note that|don't forget|forget)\b/i.test(s);

/* The reply box keeps its text on this device, and earlier versions until the tab closes (Thread.tsx). */
export const boxKey = (thread: number) => `gerz.reply.${thread}`, undoKey = (thread: number) => `gerz.desk.${thread}`;
/** Texts that wait in an empty reply when its conversation opens. They are only kept once Alex changes something. */
const waiting = new Map<number, string>();
export const offer = (thread: number, text: string) => { waiting.set(thread, text); };
export const offered = (thread: number) => waiting.get(thread) ?? '';
/** Whether the reply of a conversation stands open (Thread.tsx): until the tab closes, and from the moment a text was put into it elsewhere. */
export const composeKey = (thread: number) => `gerz.compose.${thread}`;
export const composing = (thread: number, on?: boolean) => { try { if (on === undefined) return sessionStorage.getItem(composeKey(thread)) === '1'; if (on) sessionStorage.setItem(composeKey(thread), '1'); else sessionStorage.removeItem(composeKey(thread)); } catch { /* private mode: it opens folded */ } return !!on; };
/** Puts a text into the reply of a conversation. What was there before comes back with Undo. */
export function putReply(thread: number, text: string) {
  if (desk.reply?.thread === thread) { desk.reply.put(text); return; }
  if (closed()) return;
  composing(thread, true);
  try {
    const old = localStorage.getItem(boxKey(thread)) ?? '';
    if (old.trim() && old !== text) { const u = JSON.parse(sessionStorage.getItem(undoKey(thread)) ?? '{}'); sessionStorage.setItem(undoKey(thread), JSON.stringify({ back: [...(u.back ?? []), { text: old, used: null }].slice(-12), fwd: [] })); }
    localStorage.setItem(boxKey(thread), text);
  } catch { /* blocked storage: the conversation opens empty */ }
  go(String(thread));
}
