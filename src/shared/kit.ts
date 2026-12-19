import { dollars, NO_CREDIT, PACKAGES, RUNS, SEO_NAME, SEO_ONCE, type Package } from '../site/pricing.js';
import { careOfPack } from './careplan.js';
import { runs, toldFor } from './after.js';
import { letterOf, type Letter as Parts } from './parts.js';
import type { Want } from './rates.js';
import { callFirst, checks, EXTRAS, extrasOf, keysIn, linesOf, NO_CHARGE, notIn, packOf, REVIEWS, SCOPE, weeksFor, PAGES, type Pack } from './scope.js';
import { QUOTE, type Kind, type PersonPage, type Project, type Proposal } from './platform.js';
import { listed } from './talk.js';
import { byCard, clientWays, orList, WAY_NAMES, waysNamed } from './pay.js';
import { careBy, careCents, plusTax, sums, whole } from './tax.js';

/**
 * Ready-made beginnings: proposals for what gerz.dev sells, and short messages for the moments that come back with every client.
 * Nothing here promises more than pricing.ts and scope.ts hold: no dates, no places in Google. The weeks are a suggestion for Alex. Alex reads and changes every text before it goes out.
 */

/* ---------- Proposals ---------- */
type Key = 'website' | 'brain' | 'runs' | 'app' | 'seo' | 'blank';
export interface Start { key: Key; name: string; line: string; price: number; pack?: Package; title: string; without: string[]; needs: string[]; steps: string[] }
const CONTENT = 'Your texts, photos and logo. Whatever you have is a good start.', DOMAIN = 'Access to your web address, if you already have one.', DECIDES = 'One person who answers our questions and decides.', EXTRA = 'Anything that is not listed here. We can add it, and you see the price first.', ROUNDS = 'A third round of changes to the design. Two are in the price.';
const HALF = 'You say yes, and half of the price gets us started.', DESIGN = 'We show you the design, and you tell us what to change.', LIVE = 'It goes live when you say so. Then the other half is due.', steps = [HALF, DESIGN, 'We build it, and you try everything on your own phone.', LIVE];
const TEXTS = 'Writing all texts from scratch, or taking new photos. We work with what you send us.', MOVING = 'Moving old bookings and clients over. We can add it, and you see the price first.';
const WHEN_PAID = 'Your prices, and when people pay.', CONTRACTS = 'Writing your contracts. You bring the text, and we put it on the screen.', OTHERS = 'They bill you directly. The usual amounts stand under "After launch", and we tell you about any other before you need it.';
const of = (pack: Package) => ({ pack, name: pack.name, line: pack.line, price: pack.from });
// The server guesses the kind of project from the words of a proposal (app, book, order, pay, shop), so the simple website and SEO avoid those.
const ALL: Start[] = [
  { key: 'website', ...of(PACKAGES[0]), title: 'a new website', steps, needs: [CONTENT, DOMAIN, DECIDES],
    without: [TEXTS, 'Reservations, a store or a sign-in. We can add them, and you see the price first.', 'Your web address and hosting. Those companies bill you directly, also while we look after the site.'] },
  { key: 'brain', ...of(PACKAGES[1]), title: 'a website that searches, compares and explains', steps, needs: ['Your data, in whatever form you have it: a list, a spreadsheet or your current site.', CONTENT, DOMAIN, DECIDES],
    without: ['Collecting the data or typing it in. We work with what you send us.', `What other companies charge, for example for hosting, maps or card payments. ${OTHERS}`, EXTRA] },
  { key: 'runs', ...of(RUNS), title: 'a website that runs your business', steps, needs: ['Your rules: what people can book, when, and what happens when they cancel.', WHEN_PAID, CONTENT, DOMAIN, DECIDES],
    without: [CONTRACTS, MOVING, `What other companies charge, for example for hosting or card payments. ${OTHERS}`] },
  { key: 'app', ...of(PACKAGES[2]), title: 'an app and everything around it', steps: [HALF, DESIGN, 'We build it, and you try everything on your own phone.', 'We send it to Apple and Google, and they check it.', LIVE], needs: ['Accounts at Apple and Google in your name. We help you open them.', 'A few people who try it before everybody else.', CONTENT, DECIDES],
    without: ['What Apple and Google charge for those accounts. They bill you directly.', `What other companies charge, for example for servers, maps or text messages. ${OTHERS}`, 'Ads, and finding your first users.', EXTRA] },
  { key: 'seo', name: SEO_NAME, line: 'Your Google profile and your most important pages, put in order.', price: SEO_ONCE, title: 'Google profile and clearer pages',
    steps: [HALF, 'We write down how your profile and your pages do today.', 'We clean up the profile and rewrite the pages. You read everything before it goes online.', 'You get the second report. Then the other half is due.'],
    needs: ['Manager access to your Google Business Profile. It stays yours.', 'Access to your website, or to the person who looks after it.', 'The pages that matter most to you, up to five.', 'Somebody who reads the new texts and tells us whether everything is true.'],
    without: ['A certain place in Google, or a number of new customers. Nobody can honestly promise that.', 'Reviews. They have to come from your real customers.', 'Ads, new pages or a new design.', 'Work every month. This is done once.'] },
  { key: 'blank', name: 'Blank', line: 'Only their name is filled in.', price: 0, title: '', steps: [], needs: [], without: [] },
];
const SEO_ITEMS = [{ text: 'Your Google profile, cleaned up', detail: 'Categories, services, hours, pictures and texts.' }, { text: 'Up to five pages rewritten', detail: 'So that people understand right away what you offer.' }, { text: 'A report before and after', detail: 'What changed, in plain words.' }];

export type Known = Pick<PersonPage, 'person' | 'facts' | 'projects' | 'threads'>;
const fact = (d: Pick<PersonPage, 'facts'>, key: string) => d.facts.find((f) => f.key === key && f.value.trim());
const yes = (d: Known, key: string) => { const v = fact(d, key)?.value; return !!v && !/^(no|none|not|nothing)\b/i.test(v); };
const heard = (d: Known) => [d.person.note, ...d.facts.map((f) => f.value), ...d.threads.flatMap((t) => [t.subject, t.said ?? t.last])].join('\n');
const NO = /\b(no|not|never|without|none|neither)\b|n['’]t\b/i, HERE = /\b(at the|in person|on site|cash)\b/i;
/** Whether they want it, going by the sentences that mention it. Null: nobody has said. */
const wants = (text: string, what: RegExp, not: (s: string) => boolean): boolean | null => { const l = text.split(/[.!?;,\n]+|\b(?:so|but)\b/i).filter((s) => what.test(s)); return l.length ? l.some((s) => !not(s)) : null; };
export const words = (d?: Known) => (d ? heard(d).replace(/^Package: .*$/gm, '') : '');
/** How many pages they named, as a number or one by one. */
const pagesOf = (d?: Known) => { const v = d && fact(d, 'pages')?.value; return !v ? 0 : Math.min(40, Number(v.match(/\b(\d{1,2}) pages\b/i)?.[1]) || v.split(/[,;\n]|\band\b/).filter((x) => x.trim()).length); };
/** The extra parts of a package that they want, going by what they wrote. */
const extrasFor = (pack: Pack, d?: Known) => { const t = words(d); return extrasOf(pack).filter((x) => (x.heard && wants(t, x.heard, (s) => NO.test(s.replace(x.heard!, ' ')))) || (d && ((x.key === 'accounts' && yes(d, 'accounts')) || (x.key === 'booking' && yes(d, 'booking'))))).map((x) => x.key); };
/**
 * A beginning, cut to what is known about somebody: the first version from scope.ts, and the extra parts they want. `keys`: the parts the assistant found, instead of looking for words.
 * The booking package can do contracts and online payments, but not everybody wants them. They are promised only to somebody who does, also since contracts are in its first version. `left`: what nobody has mentioned, so it is left out and Alex can ask.
 */
export function suited(s: Start, d?: Known, keys?: string[], pages = pagesOf(d)) {
  const is = packOf(s.name), want = is ? keys ?? extrasFor(is, d) : [], lines = is && linesOf(is, want, pages), off = (x: string) => !(x === TEXTS && want.includes('texts')) && !(x === MOVING && want.includes('import'));
  const all = { ...s, is, first: is ? SCOPE[is].first : [], lines, left: [] as string[], without: is ? [...notIn(is, want), ...s.without.filter(off), ROUNDS] : s.without };
  if (s.key !== 'runs') return all;
  const text = words(d), told = d && fact(d, 'payments')?.value, spoke = wants(text, /\b(contracts?|waivers?)\b/i, (x) => NO.test(x)), signs = keys ? keys.includes('contracts') || (spoke === null ? null : false) : spoke;
  const pays = told ? !!wants(told, /\b(yes|online|in advance|up ?front|deposits?|every month|monthly|subscriptions?|once|when (they|people) book)\b/i, (x) => NO.test(x) || (HERE.test(x) && !/online/i.test(x))) : wants(text, /\b(pay(ing)? (online|in advance|when they book)|online payments?|take payments?|deposits?)\b/i, (x) => NO.test(x));
  const more = [signs && 'contracts', pays && 'payments'].filter(Boolean);
  return { ...all, line: more.length === 2 ? s.line : `Bookings and ${more[0] ?? 'clients'}, in one place.`, left: [signs === null && 'contracts', pays === null && 'paying online'].filter(Boolean) as string[],
    first: all.first.filter((x) => signs || x.text !== EXTRAS.find((y) => y.key === 'contracts')!.name).map((x, i) => (i || !pays ? x : { text: 'Clients book and pay online', detail: `${x.detail} They pay a deposit by card, to your own Stripe account.` })),
    needs: s.needs.map((x) => (x === WHEN_PAID && !pays ? 'Your prices.' : x)), without: all.without.filter((x) => signs || x !== CONTRACTS).map((x) => (pays ? x : x.replace(' or card payments', ''))) };
}
export const leftOut = (left: string[]) => (left.length ? [`Not mentioned, so left out: ${left.join(' and ')}. Ask if they want it.`] : []);
export const named = (pack: string, d?: Known, keys?: string[]) => { const s = ALL.find((x) => x.name === pack); return s && suited(s, d, keys); };
/** For the assistant's draft: what usually goes with a package. */
export const usual = (pack: string, d?: Known, keys?: string[]): Pick<Parts, 'needs' | 'steps' | 'without'> => { const s = named(pack, d, keys); return { needs: [...(s?.needs ?? [])], steps: [...(s?.steps ?? [])], without: [...(s?.without ?? [])] }; };
/** Which beginning fits what is known. `picked` is what Alex chose on the client's page. */
export function fits(d: Known, picked?: Kind | null): { key: Key; /** Why it comes first; empty when nothing points to it. */ why: string } {
  const s = heard(d), named = ALL.find((x) => x.pack && s.includes(`Package: ${x.pack.name}\n`)) ?? ALL.find((x) => x.pack && x.key !== 'website' && s.includes(`Package: ${x.pack.name}`)), kind = picked ?? d.projects[0]?.kind;
  if (named) return { key: named.key, why: 'They asked for this one.' };
  const brain = /\b(search|compar|database|catalog|ratings?\b)/i.test(s);
  const key = kind === 'app' ? 'app' : kind === 'website' ? 'website' : kind === 'business' ? (brain ? 'brain' : 'runs') : yes(d, 'platforms') || /\bapp\b/i.test(s) ? 'app'
    : /\b(seo|google profile|found on google)\b/i.test(s) ? 'seo' : ['booking', 'payments', 'accounts'].some((k) => yes(d, k)) || /\b(book(s|ing|ings)?|orders?|pays?|paid|payments?|appointments?|sign(s|ing)?[- ]?ups?|contracts?|reservations?)\b/i.test(s) ? 'runs' : brain ? 'brain' : 'website';
  return { key, why: kind || key !== 'website' || /\b(web)?sites?\b/i.test(s) ? 'Looks like the best fit.' : '' };
}
export const kindOf = (d: Known, picked?: Kind | null): Kind => picked ?? d.projects[0]?.kind ?? ({ website: 'website', seo: 'website', blank: 'website', brain: 'business', runs: 'business', app: 'app' } as const)[fits(d).key];
/** Three packages, SEO and a blank one. The middle package is the one that fits, as on the site. The best fit comes first. */
export function starts(d: Known, picked?: Kind | null): { best: Start; why: string; rest: Start[] } {
  const { key, why } = fits(d, picked), best = ALL.find((x) => x.key === key)!, middle: Key = key === 'brain' ? 'brain' : 'runs';
  return { best, why, rest: ALL.filter((x) => x !== best && (x.key !== 'brain' && x.key !== 'runs' || x.key === middle)) };
}

/** What nobody has answered. What they already wrote is not asked again: an idea of some length says what it is for, and the form asks when. */
export const unanswered = (d: Known, kind: Kind) => { const idea = d.threads.map((t) => t.said ?? '').join('\n'), told = (k: string) => (idea.length > 60 && (k === 'goal' || k === 'audience')) || (k === 'deadline' && /^When: /m.test(idea)); return QUOTE.filter((q) => q.for.includes(kind) && !told(q.key) && !fact(d, q.key)); };
type Draft = Pick<Proposal, 'title' | 'items' | 'one_time' | 'monthly' | 'deposit' | 'credit_line' | 'weeks'>;
const hi = (name: string | null) => { const n = /^(\+\d|Someone on (WhatsApp|Instagram)$)/.test(name ?? '') ? '' : name?.trim().split(/\s+/)[0]; return n ? `Hi ${n},` : 'Hi,'; };
const low = (s: string) => (/^[A-Z][a-z]+\b/.test(s) && !/^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|January|February|March|April|May|June|July|August|September|October|November|December|Google|Apple|Instagram|I)\b/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
/**
 * One tap: a whole proposal from a beginning and what is known. The care price is only named: their page offers it after launch, next to running it themselves for nothing.
 * `want`: what Alex chose in the price list during the call. Then nothing is guessed, and a part without a charge says so.
 */
export function begin(start: Start, d: Known, want?: Want): { form: Draft & Parts; check: string[] } {
  if (want) start = ALL.find((x) => x.pack && packOf(x.name) === want.pack)!;
  const s = want ? suited(start, d, want.keys, PAGES + want.more) : suited(start, d), free = want ? s.lines!.items.filter((x) => x.price && want.free?.includes(keysIn([x])[0])) : [], less = free.reduce((t, x) => t + x.price, 0);
  const p = d.person, who = p.company, goal = fact(d, 'goal'), g = goal && goal.by !== 'me' && goal.value.length <= 220 && !/^(they|he|she|wants?|the client)\b/i.test(goal.value) ? low(goal.value.trim().replace(/[.!\s]+$/, '')) : '';
  const opening = `${hi(p.name)}\n\n${s.key === 'blank' ? '' : g ? `You told us what matters to you: ${g}. This is what we would ${s.key === 'seo' ? 'do' : 'build'} for it.` : s.key === 'seo' ? 'This is what we would do so that people understand right away what you offer.' : 'Thank you for telling us about your project. This is what we would build for you.'}`.trimEnd();
  const title = (s.title ? (who ? `${who}: ${s.title}` : s.title[0].toUpperCase() + s.title.slice(1)) : `A proposal for ${who || p.name || p.email}`).slice(0, 160);
  // A price Alex already noted for them counts for everything, unless it is below where the package starts. Otherwise the extra parts come on top.
  const noted = !want && !p.projects && s.pack && p.one_time > s.price ? p.one_time : 0, price = noted || s.price + (s.lines?.sum ?? 0) - less, pages = fact(d, 'pages'), listed = pages && pages.by !== 'me' && pages.value.length <= 200 ? pages.value : '';
  const items = !price ? [{ text: '', detail: '', price: 0 }] : [{ text: s.name, detail: s.line, price: noted || s.price }, ...(s.is ? [...s.first.map((x) => ({ ...x, detail: s.key === 'website' && x === s.first[0] && listed || x.detail, price: 0 })), ...s.lines!.items.map((x) => (free.includes(x) ? { ...x, price: 0, detail: `${NO_CHARGE} ${x.detail}` } : noted ? { ...x, price: 0 } : x))] : SEO_ITEMS.map((x) => ({ ...x, price: 0 })))];
  const open = s.pack ? QUOTE.filter((q) => q.must && q.for.includes(s.key === 'app' ? 'app' : s.key === 'website' ? 'website' : 'business') && !fact(d, q.key)).map((q) => q.name.toLowerCase()) : [];
  const said = (key: string, what: string) => { const f = fact(d, key); return f ? [`${what}: ${f.value}`] : []; };
  const check = s.key === 'blank' ? [] : [...(s.is ? callFirst(s.is, words(d)) : []), noted ? `The price is the ${dollars(noted)} you noted for them.${s.lines!.sum ? ` From the list it would be ${dollars(s.price + s.lines!.sum)}.` : ` The package starts at ${dollars(s.price)}.`}` : s.pack ? `${dollars(s.price)} is where this package starts.${s.lines!.sum ? ' The extra parts come on top.' : ''} Remove what they don't need.` : 'Only for a website that exists already.', ...(less ? [`Without a charge: ${free.map((x) => x.text).join(', ')}. By the list it would be ${dollars(price + less)}. ${REVIEWS}`] : []), ...(s.is ? checks(s.is, s.lines!, keysIn(free)) : []),
    ...(p.one_time && !p.projects && s.pack && p.one_time < price && !noted ? [`You noted ${dollars(p.one_time)} for them, which is less.`] : []), ...said('budget', 'Their budget'), ...said('deadline', 'Their date'), ...(open.length ? [`Still unknown: ${open.join(', ')}.`] : []), ...leftOut(s.left)];
  return { form: { title, items, one_time: price, monthly: careOfPack(s.pack), deposit: Math.round(price / 2), credit_line: s.key !== 'seo', weeks: s.is ? weeksFor(s.is, s.lines!.sum) : null,
    intro: opening, without: [...s.without], needs: s.needs.filter((x) => !(x === DOMAIN && /^(no|none)\b/i.test(fact(d, 'domain')?.value ?? ''))), steps: [...s.steps], after: '' }, check };
}

/* ---------- Messages ---------- */
interface Mail { direction: 'in' | 'out'; body: string | null; robot?: boolean; created_at: string }
export interface Letter { key: string; name: string; /** Whether it makes sense right now. */ now: boolean; text: string }
const PAGE = 'https://www.gerz.dev/login', DAY = 864e5;
const days = (t: string | null | undefined) => (t ? (Date.now() - +new Date(t.length === 10 ? `${t}T12:00:00Z` : t)) / DAY : NaN), within = (t: string | null | undefined, from: number, to: number) => days(t) >= from && days(t) <= to;
const date = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });

/** For somebody who got an answer and went quiet. The second one is the last. */
const nudge = (again: boolean) => again ? ["We don't want to fill your inbox, so this is our last email about it. If you still want to do the project, answer whenever it suits you. One sentence is enough, and we take it from there.", 'And if you went another way, that is fine. We wish you good luck with it.']
  : ['Is your project still on your mind? If it is, a short answer is enough and we take it from there. We can also talk on a free call instead, about 30 minutes.', "If now isn't the time, that's fine too. Just let us know."];
export const remind = (name: string | null, again: boolean) => [hi(name), ...nudge(again)].join('\n\n');
/** Every ready text for this person, the ones that fit right now first, the others in the order of a project. What isn't known stays a [gap], which the reply box warns about. No signature: it is added when the email leaves. */
export function letters(d: PersonPage, mails: Mail[], picked?: Kind | null): Letter[] {
  const p = d.person, real = mails.filter((m) => !m.robot), last = real.at(-1), out = real.filter((m) => m.direction === 'out'), wrote = out.at(-1)?.created_at ?? '', lead = p.stage === 'new' || p.stage === 'talking', silent = last?.direction === 'out', hello = hi(p.name);
  const offer = d.proposals.find((o) => o.status === 'sent'), no = p.said_no ? d.proposals.find((o) => o.status === 'declined') : undefined, running = d.projects.filter((x) => x.phase !== 'ended' && x.phase !== 'paused'), live = running.find((x) => x.phase === 'live'), building = running.find((x) => x.phase !== 'live'), kind = kindOf(d, picked);
  const said = (re: RegExp) => out.some((m) => re.test(m.body ?? '')), later = (t: string | null) => !!t && (!wrote || +new Date(t) > +new Date(wrote));
  // What decides the price comes first. Whoever asks for the price isn't asked for a budget.
  const idea = d.threads.map((t) => t.said ?? '').join('\n'), missing = unanswered(d, kind).filter((q) => q.key !== 'budget' || !/how much|price|cost/i.test(idea)), key = kind === 'business' ? ['booking', 'payments', 'content', 'now'] : kind === 'app' ? ['platforms', 'accounts', 'payments', 'now'] : ['pages', 'content', 'examples'];
  const ask = [...key.flatMap((k) => missing.filter((q) => q.key === k)), ...missing.filter((q) => q.must && !key.includes(q.key)), ...missing.filter((q) => !q.must && !key.includes(q.key))].slice(0, 4);
  const pack = [PACKAGES[0], PACKAGES[2], RUNS, PACKAGES[1]].find((x) => x.name === starts(d, picked).best.name), from = lead && pack && /how much|price|cost/i.test(idea) && !said(/\bstarts? at \$/i) ? `You asked what it costs. Something like this starts at ${dollars(pack.from)}, once. ` : '';
  const paid = d.payments.filter((x) => x.paid_on && !x.monthly), first = paid.length === 1 ? paid[0] : undefined, show = building?.preview_url ?? '';
  const due = d.payments.filter((x) => !x.paid_on && !x.monthly && x.due_on).sort((a, b) => a.due_on!.localeCompare(b.due_on!))[0];
  // Alex's other ways to pay, only those set under Money: "Zelle (Name, LLC) or Venmo (@name)". None set, or an older server: none.
  const handles = orList(WAY_NAMES.filter(([k]) => d.ways?.[k]).map(([k, n]) => `${n} (${d.ways![k]})`)); // A handle may have a comma of its own, such as "Name, LLC".
  const call = d.events.some((e) => e.kind === 'call' && days(e.starts_at) < 0), name = (x?: Project) => x?.name ?? '[name of the site]', site = live ?? running[0];
  // The server says whose turn it is (server/next.ts).
  const turn = building && p.next?.what.match(/^Remind them, it was their turn: (.+)$/)?.[1];
  // Who left out the gerz.dev line pays for that only with care (Alex, December 18, 2026): running it yourself costs nothing, and the line stays out. $10 or less a month without the line was only the line.
  const bare = d.proposals.some((o) => o.status === 'accepted' && !o.credit_line && (!o.project_id || o.project_id === live?.id)), care = live ? (bare && live.monthly <= NO_CREDIT ? 0 : live.monthly) : careOfPack(kind === 'app' ? PACKAGES[2] : kind === 'website' ? PACKAGES[0] : RUNS);
  const yes = d.proposals.filter((o) => o.status === 'accepted' && o.monthly > 0 && o.project_id === live?.id).sort((a, b) => +new Date(b.answered_at!) - +new Date(a.answered_at!))[0], by = careBy(d.tax, p, yes), month = (n: number) => `${dollars(n)}${plusTax(careCents(n, by.rate, by.hosting) / 100)} a month`;
  // Without a proposal nobody has read what it costs after launch, so it comes with the first payment.
  const costs = building && !d.payments.some((x) => x.project_id === building.id && x.paid_on && !x.monthly) && !d.proposals.some((o) => o.status === 'accepted' && o.project_id === building.id) ? [toldFor(building, by.rate > 0)] : [];
  // The time they agreed on, in writing. The calendar tells nobody.
  const next = d.events.filter((e) => e.kind === 'call' && !e.from && !e.all_day && !e.outcome && days(e.starts_at) < 0).sort((a, b) => +new Date(a.starts_at) - +new Date(b.starts_at))[0], part = (o: Intl.DateTimeFormatOptions) => (next ? new Date(next.starts_at).toLocaleString('en-US', { ...o, timeZone: 'America/New_York' }) : '');
  const rest = offer ? offer.one_time - offer.deposit : 0, t = offer && sums(offer), price = !offer ? '[price], half to start and half when it goes live' : offer.deposit && rest ? `${dollars(offer.one_time)}${plusTax(t!.tax)}, with ${dollars(t!.first)} to start and ${dollars(t!.rest)} when it goes live` : `${dollars(offer.one_time)} once${t!.tax ? `, plus ${dollars(t!.tax)} sales tax` : ''}`;
  /** An email that only suggests times names the day too, but confirms nothing. */
  const offers = (body: string) => /^- .* at \d+:\d\d/m.test(body) || (body.match(/\d\s*[ap]\.?m\b/gi) ?? []).length > 1;
  const list: (Omit<Letter, 'text'> & { say: string[] })[] = [
    { key: 'booked', name: 'Confirm the call', now: !!next && !out.some((m) => new RegExp(`${part({ month: 'long', day: 'numeric' })}\\b`).test(m.body ?? '') && !offers(m.body ?? '')), say: [`We talk on ${next ? `${part({ weekday: 'long', month: 'long', day: 'numeric' })} at ${part({ hour: 'numeric', minute: '2-digit' })}` : '[day and time]'}, Eastern time. ${next?.link ? `Here is the link: ${next.link}` : p.phone ? `Alex will call you at ${p.phone}.` : 'Which number should we call?'}`, "The consultation is free, and you don't have to prepare anything. If that time doesn't work any more, just reply."] },
    { key: 'review', name: 'Ask for a review', now: within(live?.live_on, 3, 45) && !said(/honest review/i) && !d.reviewed?.includes(live!.id), say: [`${name(site)} has been live for ${days(live?.live_on) > 14 ? 'a while' : 'a few days'} now. Would you write a short, honest review of what it was like to work with us? Good or bad, in your own words. It takes a minute on your page: ${PAGE}#review`, ...(d.google_review ? [`If you also want to help other owners find us, a review on Google helps a lot: ${d.google_review}`] : []), "And if something isn't right yet, tell us either way and we'll fix it."] },
    { key: 'live', name: "It's live", now: within(live?.live_on, -1, 5) && !said(/\bis live\b/i), say: [`${name(site)} is live: ${live?.url ?? '[address]'}`, "Please go through it once on your own phone today. If something isn't right, write to us and we'll fix it.", 'Thank you for trusting us with it.'] },
    { key: 'run', name: 'Run it yourself', now: !!live && !live.care && within(live.live_on, 0, 45) && !said(/run it yourself/i), say: [`${name(site)} belongs to you: the site, the code and the accounts. You can run it yourself, and then you owe us nothing more${bare ? ', and the gerz.dev line stays out' : ''}.`, `What that means for you:\n- You pay the hosting and your web address directly.\n- You take care of updates and backups, or somebody you trust does.${live?.admin_url ? `\n- You change texts and pictures here: ${live.admin_url}` : ''}`, `We hand everything over with a short guide. If you would rather not think about it, ${care ? `we can look after it for ${month(care)}. That is optional, and you can stop any month.` : 'tell us, and we name a price for looking after it.'}`] },
    { key: 'preview', name: 'Look at the preview', now: !!show && ['design', 'building', 'review'].includes(building!.phase) && !said(new RegExp(show.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))), say: [`There is something to look at: ${show || '[link to the preview]'}`, "Open it on your phone first and use it the way your customers would. Then tell us what isn't right, small things too. Now is the easiest time to change them."] },
    { key: 'paid', name: 'First payment arrived', now: !!first && !!building && within(first.paid_on, -1, 10) && !said(/first payment/i), say: ['Your first payment arrived. Thank you. We can start now.', `The next thing you see from us is the design. If you haven't sent your texts, photos and logo yet, you can send them straight from your phone here: ${PAGE}#files`, 'Whatever you have is a good start.'] },
    { key: 'how', name: 'How to pay', now: !!due && (!d.cards || (!silent && /\b(pay|payment|zelle|venmo|check|transfer|cash)\b/i.test(last?.body ?? ''))) && !said(/\bwith it, so that (I|we) can find it\b/i), say: [`The ${due?.label.toLowerCase() ?? '[which payment]'} is ${due ? dollars(whole(due)) : '[amount]'}. You can send it by ${handles || '[how they can pay, and your details]'}.`, `Please write "${name(building ?? live)}" with it, so that we can find it.${building ? ' We start as soon as it arrives.' : ''}`, ...costs] },
    { key: 'owed', name: 'Remind them to pay', now: !!due?.due_on && days(due.due_on) >= 1 && !p.pay_soon, say: [`A short reminder: the ${due?.label.toLowerCase() ?? '[which payment]'}, ${due ? (due.dual && d.cards ? `${dollars(whole(due))} by ${clientWays(waysNamed(d.ways))} or ${dollars(byCard(due))} by card` : dollars(whole(due))) : '[amount]'}, was due${due?.due_on ? ` on ${date(due.due_on)}` : ''}.${due && d.cards && !p.pay_soon ? ` You can pay by card here, without signing in: https://www.gerz.dev/api/pay/${due.link}` : ''}${due && handles ? ` Or send it by ${handles}.` : ''}`, 'If it is already on its way, forget this email. And if something is in the way, tell us.'] },
    { key: 'sent', name: 'Proposal sent', now: !!offer && !offer.seen_at && within(offer.sent_at, 0, 3) && later(offer.sent_at), say: [`Your proposal is on your page: ${PAGE}`, `It says what you get${offer && letterOf(offer).needs.length ? ', what we need from you' : ''} and what it costs: ${price}.${offer && runs(offer) ? ' What comes after launch is in it too.' : ''}`, `If something is unclear or you want it different, tell us before you accept it.${offer?.valid_until ? ` The price is good until ${date(offer.valid_until)}.` : ''}`] },
    { key: 'quiet', name: 'Follow up', now: (silent ? days(last!.created_at) >= 3 : !last && !!offer && days(offer.sent_at) >= 3) && !call && (offer || lead ? p.stage !== 'lost' : !!turn),
      say: offer ? [`${offer.seen_at ? 'Did you get a chance to think about the proposal?' : `We sent you a proposal${offer.sent_at ? ` on ${date(offer.sent_at.slice(0, 10))}` : ''}. Did it reach you?`}${offer.valid_until && days(offer.valid_until) < 0 ? ` The price is good until ${date(offer.valid_until)}.` : ''}`, ...(offer.seen_at ? [] : [`You find it here: ${PAGE}`]), "If something is unclear, or it costs more than you had in mind, tell us. We can also start smaller. And if it's a no, that's fine too."]
        : building ? [turn ? `We need one thing from you to go on with ${name(building)}: ${turn}` : `We need a short answer from you to go on with ${name(building)}. A few words are enough.`, "If you're stuck on something, tell us what it is and we'll help."] : nudge(real.slice(real.map((m) => m.direction).lastIndexOf('in') + 1).some((m) => /still on your mind/i.test(m.body ?? ''))) },
    { key: 'no', name: 'Ask why not', now: !!no && later(no.answered_at) && !d.projects.length, say: ['Thank you for reading the proposal, and for telling us.', "May I ask what made it a no: the price, the timing, or something in it? One sentence is enough. If it's something we can change, we'll send you another one.", "And if you went another way, that's fine too."] },
    { key: 'ask', name: 'Ask what is missing', now: lead && !silent && !offer && ask.length > 0, say: [`${out.length ? '' : 'Thank you for writing to us. '}${from}${from ? 'For one fixed price' : 'Before we can give you one fixed price'}, we need to know a little more:`, ask.map((q, i) => `${i + 1}. ${q.ask}`).join('\n') || '[your question]', "A few words each are enough. If you don't know something yet, just say so."] },
    { key: 'call', name: 'Suggest a call', now: lead && !silent && !offer && !call, say: [...(d.times?.length ? [`We think this is easier to talk through than to write. The call takes about 30 minutes. Does one of these times suit you?\n${listed(d.times)}`, `If none of them does, tell us when you can. ${p.phone ? `Alex will call you at ${p.phone}.` : 'And which number should Alex call?'}`] : [`We think this is easier to talk through than to write. The call takes about 30 minutes. Send us two times that suit you${p.phone ? `, and Alex will call you at ${p.phone}` : ' and the number to call'}.`]), "The consultation is free, and you don't have to prepare anything."] },
  ];
  const all = list.map(({ say, ...x }) => ({ ...x, text: [hello, ...say].join('\n\n') })), order = ['ask', 'call', 'booked', 'quiet', 'no', 'sent', 'how', 'paid', 'preview', 'live', 'owed', 'run', 'review'];
  return [...all.filter((x) => x.now), ...all.filter((x) => !x.now).sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key))];
}
