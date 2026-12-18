import { useEffect, useSyncExternalStore } from 'react';
import type { ProposalFields } from '../shared/mate';
import { go, type Page } from './where';
import { closed } from './wipe';

/**
 * What the assistant's panel and the pages tell each other: whether it is open, what Alex has open when the address doesn't say so,
 * the reply box of the conversation on the screen, and what else is on the screen that the assistant may change (`screen`).
 */
export interface Reply { thread: number; text: string; busy: boolean; write: (how: string) => Promise<void>; put: (text: string) => void }
/**
 * The proposal being written (Proposal.tsx): what it shows now, typed but not saved too, and a way in for a change, through the editor's own save path.
 * `apply` gives back the Undo, or null when the proposal can't take a change here (it was sent).
 */
export interface Screen { kind: 'proposal'; id: number; person: number; status: string; read: () => ProposalFields; apply: (set: ProposalFields) => (() => void) | null }
interface Desk { open: boolean; about: { page: Page; id: number } | null; reply: Reply | null; /** A question typed somewhere else, for the panel to ask. */ say: string; screen: Screen | null }
/**
 * Where the client's assistant stands (Alex, December 18, 2026, #185; docs/redesign/CLIENT-ASSISTANT.md):
 * 'column' from 1600 pixels: a third column, always there, folded only when Alex folds it, and that is remembered.
 * 'over' from 801 to 1599: a panel over the right of the page, opened with the button at the top of the page.
 * 'sheet' on a phone: the whole screen, from the round button.
 */
export type Mode = 'column' | 'over' | 'sheet';
export const COLUMN = '(min-width:1600px) and (min-height:501px)', SHEET = '(max-width:800px),(max-height:500px)';
/** Before December 18 it was beside the page from 1280 pixels. Kept for the pages that still ask. */
export const BESIDE = COLUMN;
const modeNow = (): Mode => (matchMedia(COLUMN).matches ? 'column' : matchMedia(SHEET).matches ? 'sheet' : 'over');
const FOLD = 'gerz.mate.fold', folded = () => { try { return localStorage.getItem(FOLD) === '1'; } catch { return false; } };
let mode = modeNow(), desk: Desk = { open: mode === 'column' && !folded(), about: null, reply: null, say: '', screen: null };
const heard = new Set<() => void>(), listen = (f: () => void) => { heard.add(f); return () => { heard.delete(f); }; }, tell = () => heard.forEach((f) => f());
/** Open or folded is remembered only for the column. Over the page and on a phone it starts closed. */
export const setDesk = (p: Partial<Desk>) => { desk = { ...desk, ...p }; if ('open' in p && mode === 'column') try { localStorage.setItem(FOLD, p.open ? '0' : '1'); } catch { /* private mode */ } tell(); };
export const getDesk = () => desk;
export const useDesk = () => useSyncExternalStore(listen, getDesk);
// The window gets wider or narrower: the column comes back as it was left, and a panel over the page or a sheet closes.
for (const q of [COLUMN, SHEET]) matchMedia(q).addEventListener('change', () => { const m = modeNow(); if (m === mode) return; mode = m; desk = { ...desk, open: m === 'column' && !folded() }; tell(); });
export const getMode = () => mode;
export const useMode = () => useSyncExternalStore(listen, getMode);
/** The panel stands beside the page or over its right side: the page needn't offer its own way to the assistant. */
export const useBeside = () => { const m = useMode(), { open } = useDesk(); return open && m !== 'sheet'; };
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
