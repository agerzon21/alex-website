import { NO_CREDIT, type Package } from '../site/pricing.js';
import { careFor, charges, makesApp, paysIn, runs, spoken, told, type Thing } from './after.js';
import { monthly } from './parts.js';
import { starts, suited, unanswered, words, type Known } from './kit.js';
import { QUOTE, type CalEvent, type Kind, type PersonPage } from './platform.js';
import { listed } from './talk.js';
import { rateFor } from './tax.js';
import { callFirst, DECIDED, toOffer, weeksFor, type Extra } from './scope.js';

/**
 * The free consultation: what to ask, what it would cost, what to say when it gets awkward, and the email after it. For Alex only, like scope.ts.
 * Nothing here promises more than the public pages do. What it costs after launch isn't on them any more: that is said here, with the amounts of after.ts.
 */

/** The questions of QUOTE the way one says them, in the order of a talk, with answers to tick. The answers have no commas, kit.ts understands them, and they can stand in an email. */
const ASK: [key: string, say: string, ticks: string[]][] = [
  ['goal', 'What should it do for you?', ['More customers', 'Fewer phone calls', 'Look professional']],
  ['audience', 'Who is going to use it?', ['New customers', 'Regular customers', 'The team']],
  ['platforms', 'iPhone, Android, or both? Or would a website do?', ['Both phones', 'iPhone first', 'No app at first']],
  ['pages', 'Which pages do you need?', ['Home', 'Services', 'Prices', 'Photos', 'About', 'Contact']],
  ['booking', 'What do people book, and with whom?', ['A service and a time', 'A person they pick', 'No booking']],
  ['payments', 'Should people pay online, or when they come in?', ['A deposit online', 'Pay online', 'Not online']],
  ['accounts', 'Does anybody have to sign in?', ['No', 'People sign in']],
  ['content', 'Do you have photos, texts and a logo already?', ['Photos are there', 'Texts are there', 'Logo is there', 'Write the texts']],
  ['admin', 'Who changes things later, like prices or hours?', ['The owner', 'Somebody on the team', 'Nobody yet']],
  ['deadline', 'Is there a day you need it by?', ['No date', 'As soon as possible']],
  ['budget', 'What did you want to spend, roughly?', ['Around $500', 'Around $1500', 'Around $4000', 'No idea yet']],
];
const APP: typeof ASK = [['payments', 'Does anybody pay for something in it?', ['Free for everybody', 'Pay online for things', 'Premium']]];
/** What moves the price most comes first. Six are asked in one call. */
const FIRST: Record<Kind, string[]> = {
  website: ['goal', 'pages', 'content', 'deadline', 'budget', 'admin'],
  business: ['goal', 'booking', 'payments', 'content', 'deadline', 'budget', 'accounts', 'admin', 'audience', 'pages'],
  app: ['goal', 'platforms', 'payments', 'accounts', 'deadline', 'budget', 'audience', 'content', 'admin'],
  other: ['goal', 'audience', 'deadline', 'budget'],
};
export const toAsk = (d: Known, kind: Kind) => { const open = unanswered(d, kind), now = FIRST[kind].filter((k) => open.some((q) => q.key === k)).slice(0, 6); return ASK.filter(([k]) => now.includes(k)).map((x) => (kind === 'app' && APP.find(([k]) => k === x[0])) || x).map(([key, say, ticks]) => ({ key, say, ticks })); };
/** What has to be known before a price. A budget helps, but nobody has to name one. */
export const needed = (kind: Kind) => FIRST[kind].slice(0, 6).filter((k) => k !== 'budget');
export const missing = (d: Known, kind: Kind) => { const open = unanswered(d, kind); return needed(kind).flatMap((k) => open.filter((q) => q.key === k)); };

/** "Call them first" makes no sense while they are on the phone. */
export const inCall = (say: string) => say.replace(/^(Say no, or )?call them (first|before you send a price)\. /i, (_, no) => (no ? 'Maybe say no. ' : ''));

/** For the booking package: what they can hold in their hand in the call. Their admin comes the same way (SCOPE.runs). */
export const SHOW = 'your own admin, opened from the Home Screen of your phone. Theirs opens like that, with their name and their icon.';
/** What to show them in the call, for a package (SCOPE's key). The call sheet and call prep (server/mind.ts) both ask here. */
export const showThem = (pack?: string | null): string[] => (pack === 'runs' ? [SHOW] : []);
/** The likely package, cut to what is known so far. `offer`: what Alex offers in every call, when they haven't asked for it yet. */
export function likely(d: Known, kind: Kind | null): { name: string; price: number; pack?: Package; first: string[]; paid: Extra[]; /** Pages beyond the ones in the price. */ more: number; free?: Extra; offer?: Extra; /** Something to show them, not only to say. */ show?: string; sum: number; weeks: number | null; mark: string; warn: string[] } {
  const s = suited(starts(d, kind).best, d), l = s.lines;
  return { name: s.name, price: s.price, pack: s.pack, first: s.first.map((x) => x.text), paid: l?.paid ?? [], more: l?.more ?? 0, free: l?.free, offer: s.is ? toOffer(s.is, [...(l?.free ? [l.free] : []), ...(l?.paid ?? [])].map((x) => x.key)) : undefined, show: showThem(s.is)[0], sum: s.price + (l?.sum ?? 0), weeks: s.is ? weeksFor(s.is, l?.sum ?? 0) : null, mark: DECIDED ? '' : ', suggested', warn: s.is ? callFirst(s.is, words(d)).map(inCall) : [] };
}

/** The question that comes in every call, and its answer. `thing`: null when nobody can know yet what it will be. */
export const EVERYTHING = 'Is that everything I pay?';
export const everything = (thing: Thing | null) => `To me, yes, one fixed price. ${thing ? `After launch, other companies charge you ${charges(thing)}.` : 'After launch, other companies charge for things like hosting. I tell you how much before you pay anything.'} Looking after it costs extra, and only if you want it. While we look after it, leaving out the gerz.dev line adds a little to that; without care it costs nothing.`;

const ONCE = { say: ['This is one price, paid once. Nothing monthly comes after it.'], answer: 'Yes. One price, paid once.', write: 'This is one price, paid once. Nothing monthly comes after it.' };
/**
 * What Alex says about the time after launch, right after the price, and what the email repeats. `answer`: to EVERYTHING.
 * No amount where nobody can know it yet: something custom, or a call in which no price is named. Help with Google is paid once, and nothing comes after it.
 */
export function afterLaunch(d: PersonPage, kind: Kind, offer = likely(d, kind)): { say: string[]; answer: string; write: string } {
  // A proposal begun already says it for this client: the same care and the same fees as its page will, so the two never disagree (the rehearsal of December 18, 2026).
  const draft = d.proposals.find((o) => o.status === 'draft' && o.items.some((x) => x.text.trim())), taxed = rateFor(d.tax, d.person, 'care') > 0;
  // Its care is named without the gerz.dev line, which the recap names on its own. Nothing to run after it (help with Google, a logo): paid once, as its page says.
  if (draft) { const m = monthly(draft, NO_CREDIT), care = m.care ? m.care - m.line : 0, thing = { app: makesApp(draft), pays: paysIn(draft.items.map((x) => `${x.text} ${x.detail}`).join('\n')) }; if (!runs(draft)) return ONCE; return { say: spoken(thing, care, taxed, draft.care_size), write: told(thing, care, taxed, draft.care_size), answer: everything(thing) }; }
  if (!offer.pack) return ONCE;
  const app = kind === 'app', thing = kind === 'other' || offer.warn.length ? null : { app, pays: paysIn([...offer.first, ...offer.paid.map((x) => x.name), offer.free?.name ?? ''].join('\n')) }, care = careFor([offer.pack], app);
  return { say: spoken(thing, care, taxed), write: told(thing, care, taxed), answer: everything(thing) };
}

/** From gerz.dev/yours, /prices and /leave-wix, nearly word for word. Change them there first. */
export const AWKWARD: [ask: string, say: string][] = [
  ['What if you disappear?', "The site, the code and the accounts are yours. I use common tools, so another developer can take over."],
  ['Why not Wix?', "If you have more time than money and like doing it yourself, Wix is a good start. If you want it done, I do it, and the site is yours."],
  ['Can you do it cheaper?', "We can start smaller and add the rest later. You get one fixed price before I start, and it only changes if you change the plan."],
  ['When is it done?', "That depends on what it has to do. I work it out for your project before I name a date."],
];

const HOUR = 36e5;
/** The call this is about: the one named, or the one closest to now that nobody has answered yet. */
export const callOf = (events: CalEvent[], id?: number | null, now = Date.now()) => {
  const calls = events.filter((e) => e.kind === 'call' && !e.from), far = (e: CalEvent) => Math.abs(+new Date(e.starts_at) - now);
  return id ? calls.find((e) => e.id === id) : calls.filter((e) => !e.all_day && !e.outcome && far(e) < 12 * HOUR).sort((a, b) => far(a) - far(b))[0];
};

export type Step = 'write' | 'proposal' | 'again' | 'no';
export const isClient = (d: Pick<PersonPage, 'projects' | 'proposals'>) => d.projects.length > 0 || d.proposals.some((x) => x.status === 'sent' || x.status === 'accepted');
/** What comes after the call, and why. Alex can choose something else. */
export function after(d: PersonPage, kind: Kind, call?: CalEvent): { step: Step; why: string } {
  const open = missing(d, kind);
  if (call?.outcome === 'write' || isClient(d)) return { step: 'write', why: '' };
  if (likely(d, kind).warn.length) return { step: 'write', why: 'Agree on one small first version before you name a price.' };
  return open.length ? { step: 'write', why: `Still open for a price: ${open.map((q) => q.name.toLowerCase()).join(', ')}.` } : { step: 'proposal', why: 'You know enough for a price.' };
}
/** A short email after the call. Only Alex sends it. What isn't known is a [gap], which the reply box warns about. */
export function letter(d: PersonPage, what: 'write' | 'no' | 'missed', kind: Kind, call?: CalEvent, now = Date.now(), offer = likely(d, kind)): string {
  const name = d.person.name?.trim().split(/\s+/)[0], say = (...l: string[]) => [name ? `Hi ${name},` : 'Hi,', ...l].join('\n\n');
  if (what === 'missed') return say("I tried to call you, but didn't reach you. " + (d.times?.length ? `Does one of these times suit you better?\n${listed(d.times)}` : "When is a good time? Send me two times that suit you, and I'll call again."), "If you would rather write, that's fine too.");
  if (what === 'no') return say("Thank you for telling me about your project. I thought about it, and I'm not the right person for this one. I would rather say so now than after you have paid me.", 'I wish you good luck with it.');
  // What Alex noted in this call. What they can spend and who decides is for Alex, not for an email.
  const since = (call ? Math.min(+new Date(call.starts_at), now) : now - 2 * HOUR) - HOUR, noted = QUOTE.filter((q) => q.key !== 'budget' && q.key !== 'decides').flatMap((q) => d.facts.filter((f) => f.key === q.key && f.by === 'me' && f.value.trim() && +new Date(f.updated_at) >= since).map((f) => `- ${q.name}: ${f.value.trim()}`));
  const open = isClient(d) ? [] : missing(d, kind).slice(0, 3);
  return say('Thank you for the call. This is what I wrote down:', noted.join('\n') || '- [what you agreed on]', 'If something is wrong or missing, tell me.',
    ...(isClient(d) ? [] : [afterLaunch(d, kind, offer).write]), ...(isClient(d) ? [] : open.length ? [`For one fixed price I still need to know:\n${open.map((q, i) => `${i + 1}. ${q.ask}`).join('\n')}`] : ['Next, I write you a proposal with one fixed price. You can read it in peace before you say yes.']));
}
