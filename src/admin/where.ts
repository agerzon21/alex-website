import { useEffect, useState } from 'react';
import type { CalEvent, Next, Request } from '../shared/platform';

/** The address after the # says what is on the screen. A bare number is a conversation, as in the emails that link here. */
export type Page = 'today' | 'inbox' | 'clients' | 'calendar' | 'requests' | 'money' | 'costs' | 'integrations' | 'visitors' | 'channels' | 'assistant' | 'client' | 'project' | 'proposal' | 'prices' | 'notifications' | 'reviews' | 'names';
export interface Where { page: Page; id: number | null; rest: string[] }
const PAGES: string[] = ['today', 'inbox', 'clients', 'calendar', 'requests', 'money', 'costs', 'integrations', 'visitors', 'channels', 'assistant', 'client', 'project', 'proposal', 'prices', 'notifications', 'reviews', 'names'];
export const read = (): Where => {
  const h = location.hash.slice(1); if (/^\d+$/.test(h)) return { page: 'inbox', id: Number(h), rest: [] };
  const [p, ...rest] = h.split('/'), page = (PAGES.includes(p) ? p : 'today') as Page;
  return { page, id: Number(rest[0]) || null, rest };
};
export function useWhere() {
  const [w, set] = useState(read);
  useEffect(() => {
    if (!location.hash) history.replaceState(null, '', '#today');
    // Only the inbox clears the address (when it goes back to its list), so an empty one means the inbox.
    const on = () => { const n = location.hash ? read() : { page: 'inbox' as const, id: null, rest: [] }; set((o) => (o.page === n.page && o.id === n.id && o.rest.join() === n.rest.join() ? o : n)); };
    addEventListener('hashchange', on); addEventListener('popstate', on); return () => { removeEventListener('hashchange', on); removeEventListener('popstate', on); };
  }, []);
  return w;
}
export const go = (hash: string) => { location.hash = hash; };
export const linkTo = (where: Next['where'], id: number) => ({ thread: `#${id}`, person: `#client/${id}`, project: `#project/${id}`, proposal: `#proposal/${id}`, request: `#requests/${id}`, event: `#calendar/event/${id}` })[where];
/** The button of a next thing. */
export const step = (n: Next) => n.go ?? { text: n.draft ? 'See the draft' : VERB[n.where], to: linkTo(n.where, n.id) };
export const VERB: Record<Next['where'], string> = { thread: 'Reply', person: 'Open', project: 'Open', proposal: 'Open', request: 'Review', event: 'See it' };
/** Dates that come from a project or a payment are changed there. */
export const eventHome = (e: CalEvent) => (e.from === 'proposal' ? `#proposal/${e.id}` : e.project_id ? `#project/${e.project_id}` : e.person_id ? `#client/${e.person_id}` : '#calendar');
/** Requests that wait for Alex: new ones, and previews nobody approved yet. */
export const waits = (r: Request) => r.status === 'new' || (r.status === 'ready' && !r.approved_at);
