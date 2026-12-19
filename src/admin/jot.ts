import { useSyncExternalStore } from 'react';
import type { PersonPage } from '../shared/platform';
import { api, ApiError } from './api';
import { oops, patch } from './store';
import './wipe'; // Its first look (expire) takes kept words older than 7 days away before they are read here.

/**
 * What Alex types during a call. It is kept on this device with every letter, and leaves it once the server has it. So a dead spot or a closed page loses nothing: it goes out on the next try, when the connection is back, or when the admin opens again.
 * Signing out is the other way it leaves, unsent, with everything else about clients (main.tsx `gone`, wipe.ts). Sign out here sends it first and names what still could not go (SignOut.tsx).
 * A session that ended by itself (Sign out everywhere on another device, 60 days unused, or a year after its code) keeps it on Alex's own browser until the next sign-in, which sends it, or takes it away when another address signs in (wipe.ts).
 * Sign out here always takes it, also in another tab.
 * Each entry is `person/question`; `note` and `phone` are fields of the person, everything else is an answer for "What we know".
 */
type Open = Record<string, string>;
const KEY = 'gerz.jot', heard = new Set<() => void>();
const load = (): Open => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { return {}; } };
let open = load(), state: '' | 'saving' | 'saved' | 'waiting' = '', timer: ReturnType<typeof setTimeout>, busy: Promise<boolean> | null = null;
const tell = () => { try { if (Object.keys(open).length) localStorage.setItem(KEY, JSON.stringify(open)); else localStorage.removeItem(KEY); } catch { /* private mode: it is still in memory */ } heard.forEach((f) => f()); };
const listen = (f: () => void) => { heard.add(f); return () => { heard.delete(f); }; };
const soon = (ms: number) => { clearTimeout(timer); timer = setTimeout(sendJots, ms); };

export const useJots = () => ({ open: useSyncExternalStore(listen, () => open), state: useSyncExternalStore(listen, () => state) });
export function jot(person: number, key: string, text: string) { open = { ...open, [`${person}/${key}`]: text }; state = 'saving'; tell(); soon(700); }
async function run(): Promise<boolean> {
  for (let next = Object.entries(open)[0]; next; next = Object.entries(open)[0]) {
    const [at, text] = next, [id, key] = at.split('/'), path = `admin/people/${id}`, own = key === 'note' || key === 'phone';
    try {
      const r = await api(own ? path : `${path}/facts`, own ? { [key]: text } : { key, value: text });
      patch((d: PersonPage, p) => (p !== path ? d : own ? { ...d, person: { ...d.person, [key]: r[key] } } : { ...d, facts: r.facts }));
    } catch (e) {
      const s = (e as ApiError).status;
      if (![400, 404, 409].includes(s)) { state = Object.keys(open).length ? 'waiting' : ''; tell(); if (s !== 401) soon(4000); return false; } // A 401 has signed out: it waits for the next sign-in (wipe.ts), or went with everything else (dropJots).
      oops(e); // The server will never take this one, for example because the person is gone.
    }
    if (open[at] === text) { const { [at]: _, ...rest } = open; open = rest; tell(); }
  }
  state = state ? 'saved' : ''; tell(); return true;
}
/** Sends what is still here. Says whether everything arrived. */
export function sendJots(): Promise<boolean> { clearTimeout(timer); return (busy ??= run().finally(() => { busy = null; })); }
/** Signed out: what was not sent goes with the rest (wipe.ts), also from memory, so nothing writes it back. */
export function dropJots() { clearTimeout(timer); open = {}; state = ''; tell(); }
/** The person's page as it will be once everything arrived. */
export function withJots(d: PersonPage, open: Open): PersonPage {
  const mine = Object.entries(open).filter(([k]) => k.startsWith(`${d.person.id}/`)).map(([k, v]) => [k.split('/')[1], v] as const); if (!mine.length) return d;
  const own = Object.fromEntries(mine.filter(([k]) => k === 'note' || k === 'phone')), told = mine.filter(([k]) => !(k in own));
  return { ...d, person: { ...d.person, ...own }, facts: [...d.facts.filter((f) => !told.some(([k]) => k === f.key)), ...told.filter(([, v]) => v.trim()).map(([key, value]) => ({ key, value, by: 'me' as const, updated_at: new Date().toISOString() }))] };
}
addEventListener('online', () => { sendJots(); }); document.addEventListener('visibilitychange', () => { sendJots(); }); addEventListener('pagehide', () => { sendJots(); });
if (Object.keys(open).length) sendJots();
