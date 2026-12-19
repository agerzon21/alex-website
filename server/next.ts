import { remind } from '../src/shared/kit.js';
import type { Next } from '../src/shared/platform.js';

export const TZ = 'America/New_York';
const DAY = 86_400_000;
/** The calendar day in New York, as 'YYYY-MM-DD'. */
export const dayOf = (t: Date | string | number = new Date()) => new Date(t).toLocaleDateString('en-CA', { timeZone: TZ });
/** The day so many days from now, counted on the calendar. Counted in hours, the last hour of an evening in March lands a day too far, because one of the days has 23. */
export const inDays = (n: number, from: Date | string | number = new Date()) => new Date(Date.parse(`${dayOf(from)}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
export const clock = (t: string) => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: TZ });
/** 'Thursday, December 18', for a day or a moment. */
export const named = (t: string) => new Date(t.length === 10 ? `${t}T12:00:00Z` : t).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: t.length === 10 ? 'UTC' : TZ });

/** One open matter of one person, as it comes from the database (see `matters` in platform.ts). */
export interface Matter {
  person_id: number; id: number; title: string; at: string | null; due: string | null; /** For conversations: what they wrote last. Shown as plain text, like everything here. */ words?: string | null;
  kind: 'unread' | 'unanswered' | 'failed' | 'lost' | 'address' | 'spam' | 'request' | 'flagged' | 'note' | 'preview' | 'changes' | 'mine' | 'theirs' | 'plan' | 'payment' | 'project' | 'call' | 'called' | 'sent' | 'draft' | 'declined' | 'hello' | 'quiet' | 'quiet_thread' | 'silent' | 'reminded' | 'details' | 'handover' | 'review' | 'backup' | 'monthly' | 'card' | 'mockup' | 'invite' | 'answers';
}
/** Subjects that say nothing about what somebody wants. */
const EMPTY = /^(messages in the portal|your idea|their message|\(no subject\)|hi|hello|hey|hi there|hello there|question|a question|quick question|website|web ?site|contact|inquiry|enquiry|request|message|idea|help|info|information|price|quote)[\s.!?:]*$/i;
/** Without the greeting, and without what the portal typed for them, so the list shows what they want. */
const point = (words: string) => words.replace(/^\s*about the proposal:\s*/i, '').replace(/^\s*(hi|hello|hey|dear|good (morning|afternoon|evening))( there)?( alex)?\b[\s,!.]*/i, '') || words;
/** The start of what they wrote, cut at a word. */
export function start(words: string, max = 60): string {
  const all = [...words.slice(0, 400).replace(/\s+/g, ' ').trim()], cut = all.slice(0, max + 1).join('');
  return all.length <= max ? all.join('') : `${(/\s/.test(cut.slice(max / 2)) ? cut.replace(/\s+\S*$/, '') : all.slice(0, max).join('')).replace(/[\s,;:.\u2026-]+$/, '')}\u2026`;
}
export interface Thing extends Next { person_id: number; rank: number; waiting: boolean }

/**
 * Turns open matters into things to do, most urgent first. This decides what Alex sees first, so it is kept in one place and free of the database.
 * A matter that asks nothing of Alex today (a proposal sent yesterday, a payment that isn't due) gives nothing.
 */
export function things(list: Matter[], now = new Date()): Thing[] {
  const today = dayOf(now), soon = inDays(7, now), out: (Thing & { since: string })[] = [];
  // A call answers what they wrote before it. What they write after it comes first.
  const talked = new Map(list.filter((m) => m.kind === 'called').map((m) => [m.person_id, +new Date(m.at!)]));
  for (const m of list) {
    if ((m.kind === 'unread' || m.kind === 'unanswered') && m.at && +new Date(m.at) < (talked.get(m.person_id) ?? 0)) continue;
    const late = !!m.due && m.due < today, close = !!m.due && m.due <= soon, age = m.at ? Math.floor((+now - +new Date(m.at)) / DAY) : 0, t = `"${m.title}"`;
    const add = (rank: number, what: string, where: Next['where'], urgent = false, waiting = false, due: string | null = m.due) => out.push({ person_id: m.person_id, what, where, id: m.id, due, urgent, rank, waiting, since: due ?? (m.at ? dayOf(m.at) : today), ...(m.at && (m.kind === 'unread' || m.kind === 'unanswered') ? { by: new Date(+new Date(m.at) + DAY).toISOString() } : {}) });
    /** Straight into their conversation, with a ready text (its key in `letters`, kit.ts) or an empty reply. */
    const write = (what = '') => { out.at(-1)!.go = { text: what ? 'See the draft' : 'Write', to: `#client/${m.person_id}/write${what && `/${what}`}` }; };
    const vague = EMPTY.test(m.title.trim()), said = start(point(m.words ?? ''));
    if (m.kind === 'unread' || m.kind === 'unanswered') { add(m.kind === 'unread' ? 1 : 2, `${!vague ? `${m.kind === 'unread' ? 'Read and answer' : 'Answer'} ${t}` : said ? `Answer: "${said}"` : 'Answer them. They only asked what it would cost'}${age > 1 ? `${vague && said ? '' : '.'} They have waited ${age} days` : ''}`, 'thread', true, true); if (list.some((x) => x.kind === 'address' && x.person_id === m.person_id)) out.at(-1)!.back = true; }
    // Money that doesn't come. Here `due` is empty: it is about the payment, not about a day. A monthly plan is only ever a card's; a single payment may be Klarna's or Affirm's,
    // and then `words` names the lender that said no (platform.ts), or is empty for a card.
    else if (m.kind === 'card') { add(2.5, m.words == null ? `Their card was declined: ${m.title}` : `The payment was declined${m.words ? ` by ${m.words}` : ''}: ${m.title}`, 'project', true, false, null); out.at(-1)!.card = true; }
    else if (m.kind === 'failed') add(2, `Your last email${vague ? '' : ` in ${t}`} did not arrive. Check the address`, 'thread', true);
    else if (m.kind === 'lost') add(2, 'Your last message to them did not arrive. See why', 'thread', true);
    else if (m.kind === 'address') add(2, 'Emails to them come back. Check the address', 'person', true);
    else if (m.kind === 'spam') add(2, 'They marked an email from you as spam. Call or text them instead', 'person', true);
    else if (m.kind === 'flagged') add(3, `Check the flagged request ${t}`, 'request', true, true);
    else if (m.kind === 'request') add(3, `Look at the new request ${t}`, 'request', true, true);
    else if (m.kind === 'note') add(3, `Answer the note on ${t}`, 'request', true, true);
    // Invites the client says they sent (access.ts): here the title names them. Waiting in their accounts, they expire, so they come early.
    else if (m.kind === 'invite') add(3.5, `Accept what they sent: ${m.title}. Then press Got it`, 'project', true, true, null);
    // A check-in they sent (inputdocs.ts): here the title is the check-in's. It stays until Alex opens the answers.
    else if (m.kind === 'answers') add(3.4, `Sent their answers: ${m.title}`, 'project', true, true, null);
    else if (m.kind === 'preview') add(4, `Approve the preview of ${t}`, 'request', true, true);
    else if (m.kind === 'changes') add(4, `Make the changes they asked for in ${t}`, 'project', true, true);
    else if (m.kind === 'mine') late ? add(5, `Overdue: ${m.title}`, 'project', true) : m.due === today ? add(8, `Due today: ${m.title}`, 'project') : close ? add(13, `By ${named(m.due!)}: ${m.title}`, 'project') : add(14, `Next step: ${m.title}`, 'project');
    else if (m.kind === 'payment') { if (late) add(6, `Ask about an overdue payment: ${m.title}`, 'project', true); }
    else if (m.kind === 'theirs') { if (late) add(6, `Remind them, it was their turn: ${m.title}`, 'project', true); }
    else if (m.kind === 'project') { if (late) add(6, `${m.title} was due on ${named(m.due!)}. Finish it or agree on a new date`, 'project', true); else if (close) add(12, `${m.title} is due on ${named(m.due!)}`, 'project'); }
    else if (m.kind === 'call' && m.at) {
      const day = dayOf(m.at), left = +new Date(m.at) - +now;
      if (left < -30 * 60_000 || day > soon) continue;
      const title = (when: string) => (/^call with /i.test(m.title) ? `${m.title} ${when}` : `Call ${when}: ${m.title}`), wrote = list.find((x) => x.kind === 'unread' && x.person_id === m.person_id && x.words)?.words;
      if (left <= 60 * 60_000) add(0, `${title(`at ${clock(m.at)}`)}${wrote ? `. They wrote: "${start(point(wrote))}"` : ''}`, 'event', true, false, day);
      else if (day === today) add(7, title(`today at ${clock(m.at)}`), 'event', true, false, day);
      else add(12, title(`on ${named(m.at)} at ${clock(m.at)}`), 'event', false, false, day);
      out.at(-1)!.go = { text: 'Open the call', to: `#client/${m.person_id}/call/${m.id}` };
    }
    // Here the title is their name, and the words say what Alex decided.
    else if (m.kind === 'called') { const who = m.title.trim().split(/\s+/)[0]; add(4.5, m.words === 'write' ? `Finish and send your email to ${who}` : `How did the call with ${who} go?`, 'event', true, false, null); out.at(-1)!.go = { text: m.words === 'write' ? 'Open' : 'Answer', to: `#client/${m.person_id}/after/${m.id}` }; }
    else if (m.kind === 'sent') { if (late) add(9, `The proposal ${t} has run out. Renew it or close it`, 'proposal'); else if (age >= 5) { add(9, `Ask about the proposal ${t}. No answer for ${age} days`, 'proposal'); write(m.words === 'again' ? '' : 'quiet'); } }
    else if (m.kind === 'declined') { if (age <= 30) { add(10, `They said no to ${t}. Ask what would make it a yes`, 'person', false, false, null); out.at(-1)!.id = m.person_id; write('no'); } }
    else if (m.kind === 'draft') add(11, `Finish and send the proposal ${t}`, 'proposal');
    else if (m.kind === 'hello') { add(11, 'Say hello. Nothing has been sent yet', 'person'); write(); }
    else if (m.kind === 'quiet' || m.kind === 'quiet_thread') { if (age >= 14) { add(11, `Write to them. No contact for ${age} days`, m.kind === 'quiet' ? 'person' : 'thread'); if (m.kind === 'quiet') write(); } }
    // Somebody new who got an answer and went quiet: asked once more after 4 days, a last time 10 days later. That line goes by itself after two weeks. Here the title is their name.
    else if (m.kind === 'silent' || m.kind === 'reminded') {
      const again = m.kind === 'reminded', who = m.title.trim().split(/\s+/)[0];
      if (again ? age >= 10 && age < 24 : age >= 4) { add(11, `${who ? `${who} hasn't` : "They haven't"} answered ${again ? 'your reminder ' : ''}for ${age} days. Ask ${again ? 'one last time' : 'once more'}?`, 'thread'); out.at(-1)!.draft = remind(m.title, again); }
    }
    else if (m.kind === 'details') { if (close && !late) add(3, `Tell them how to pay: ${m.title}`, 'project', true, true); }
    else if (m.kind === 'handover') add(10, `They run ${m.title} themselves. Hand it over`, 'project');
    // The free website review promised one within 24 hours (review.ts). Here the title is their site, and `at` the promise.
    else if (m.kind === 'mockup' && m.at) { const late = +new Date(m.at) < +now; add(late ? 1.5 : 2.5, `${late ? 'Late: mock-up' : 'Mock-up'} promised by ${named(m.at)} at ${clock(m.at)}: ${m.title}`, 'thread', true, true, null); }
    // The ready text has the link to their page, where the review is one tap away, and Google's when there is one. Alex sends it, nothing goes by itself.
    else if (m.kind === 'review') { add(13, 'Ask them for a review. It has been live for a while', 'thread', false, false, null); write('review'); }
    else if (m.kind === 'backup') add(10, `Make a backup of ${m.title}. ${m.at ? `The last one was ${age} days ago` : 'None is noted yet'}`, 'project');
    else if (m.kind === 'monthly') add(11, `Read and send the monthly note about ${m.title}`, 'project');
    else if (m.kind === 'plan') add(13, `Plan the next step for ${m.title}`, 'project');
  }
  return out.sort((a, b) => a.rank - b.rank || a.since.localeCompare(b.since) || a.id - b.id);
}
/** Only what the interface needs. */
export const bare = ({ what, where, id, due, urgent, by, draft, go, card, back }: Next): Next => ({ what, where, id, due, urgent, ...(card ? { card } : {}), ...(back ? { back } : {}), ...(by ? { by } : {}), ...(draft ? { draft } : {}), ...(go ? { go } : {}) });
/** The single next thing per person, most urgent person first. */
export function nextPer(list: Matter[], now = new Date()): Map<number, Thing> {
  const m = new Map<number, Thing>();
  for (const t of things(list, now)) if (!m.has(t.person_id)) m.set(t.person_id, t);
  return m;
}
