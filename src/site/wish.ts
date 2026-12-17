/** What people can tick on the phone beside the form, and the sentence it becomes. Every part is something from the packages (pricing.ts) or an extra that Alex offers. */
export type Kind = 'site' | 'shop' | 'booking' | 'game' | 'tracker' | 'community';
export type AnyKind = Kind | 'any';
/** How the sentence begins, and six parts: the words beside the tick, and the same inside a sentence. Build.tsx draws them in this order. */
export const PARTS: Record<AnyKind, { start: string; parts: [label: string, words: string][] }> = {
  any: { start: 'A website or an app for my business', parts: [['Photo gallery', 'a photo gallery'], ['Online booking', 'online booking'], ['Card payments', 'card payments'], ['Sign-in', 'a sign-in for clients'], ['Map', 'a map'], ['Search', 'a search']] },
  site: { start: 'A website for my business', parts: [['Photo gallery', 'a photo gallery'], ['Price list', 'a price list'], ['Reviews', 'reviews'], ['Online booking', 'online booking'], ['Contact form', 'a contact form'], ['Two languages', 'two languages']] },
  booking: { start: 'A booking site for my business', parts: [['Pick a time', 'free times to pick from'], ['Your calendar', 'all my bookings in one calendar'], ['Pay online', 'online payment'], ['Email reminders', 'email reminders'], ['Contracts', 'contracts to sign online'], ['Client pages', 'a private page for each client']] },
  shop: { start: 'An online store for my business', parts: [['Product pages', 'a page for each product'], ['Checkout', 'a basket with card payments'], ['Search', 'a search'], ['Ship or pick up', 'shipping or pickup'], ['Reviews', 'reviews'], ['Gift cards', 'gift cards']] },
  community: { start: 'A community app', parts: [['Profiles', 'profiles'], ['Chat', 'a chat'], ['Map', 'a map'], ['Photos', 'shared photos'], ['Badges', 'badges'], ['Notifications', 'notifications']] },
  tracker: { start: 'A tracker app', parts: [['Daily log', 'a daily log'], ['Charts', 'charts'], ['Reminders', 'reminders'], ['Badges', 'badges'], ['Works offline', 'offline use'], ['Dark mode', 'a dark mode']] },
  game: { start: 'A quiz game', parts: [['Own questions', 'my own questions'], ['Play together', 'friends playing together live'], ['Leaderboard', 'a leaderboard'], ['Badges', 'badges'], ['Extra rounds', 'extra rounds to buy'], ['Countdown', 'a countdown']] },
};
export const NONE: boolean[] = Array(6).fill(false);
/** The sentence that the phone wrote: all of it, and the piece with the parts, which is found again after people have changed the words around it. */
export interface Wrote { kind: AnyKind; text: string; mark: string }

const list = (a: string[]) => a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a[0];
const swap = (text: string, old: string, now: string) => { const i = text.lastIndexOf(old); return i < 0 ? text : text.slice(0, i) + now + text.slice(i + old.length); };
/** What people wrote themselves, without the phone's sentence. */
export const theirs = (own: string, wrote: Wrote | null) => (wrote ? swap(own, wrote.text, '') : own).trim();
/**
 * Writes the ticked parts into the idea. An earlier sentence is replaced where it stands, and nobody's own words are ever lost.
 * `free`: what is in the field is only one of the site's own examples.
 */
export function write(own: string, wrote: Wrote | null, kind: AnyKind, on: boolean[], free: boolean): { own: string; wrote: Wrote | null } {
  const { start, parts } = PARTS[kind], words = parts.filter((_, i) => on[i]).map((p) => p[1]), was = wrote && own.includes(wrote.mark) ? wrote : null, whole = !!was && own.includes(was.text);
  if (!words.length) return whole ? { own: swap(own, was.text, '').trim(), wrote: null } : { own, wrote: was };
  const make = (alone: boolean, w: string[]): Wrote => { const mark = `${alone ? 'with' : 'have'} ${list(w)}`; return { kind, mark, text: alone ? `${start} ${mark}.` : `It should ${mark}.` }; };
  if (was) {
    const alone = was.mark.startsWith('with'), now = make(alone, words);
    return whole ? { own: swap(own, was.text, now.text), wrote: now } : { own: swap(own, was.mark, now.mark), wrote: now };
  }
  if (free || !own.trim()) { const now = make(true, words); return { own: now.text, wrote: now }; }
  // Parts they have named already, perhaps in an earlier sentence that they changed, aren't written twice.
  const said = own.toLowerCase(), left = words.filter((w) => !said.includes(w.toLowerCase()));
  if (!left.length) return { own, wrote: null };
  const now = make(false, left); return { own: `${own.trimEnd()}\n\n${now.text}`, wrote: now };
}
