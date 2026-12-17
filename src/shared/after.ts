import { ADDRESS, APPLE, CARD_FEE, dollars, GOOGLE, HOSTING, NO_CREDIT, PACKAGES, RUNS, SEO_NAME } from '../site/pricing.js';
import type { Project, Proposal } from './platform.js';
import { kindOf } from './tax.js';

/**
 * What it costs once it is live. The public pages name only the price of a project (Alex, December 17, 2026), so this is where a client learns the rest, always before they pay anything:
 * Alex says it on the call, the email after the call repeats it, every proposal has it, and so does a payment without a proposal. All amounts come from pricing.ts.
 */
export interface Thing { app: boolean; /** Whether people pay on it by card. */ pays: boolean }
const PAYS = /\b(pays?|paying|payments?|deposits?|shop|gift cards?|memberships?)\b/i;
export const paysIn = (s: string) => PAYS.test(s);
const all = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0] ?? '');
/** "about $20 a month for hosting and about $12 a year for your web address". `own`: what Alex wrote about it for this client. An amount that is named there isn't repeated, so two can't disagree. */
export const charges = (t: Thing, hosting = true, own = '') => all(([
  [hosting, /\bhosting\b/i, `about ${dollars(HOSTING)} a month for hosting`], [true, /\b(web address|domain)\b/i, `about ${dollars(ADDRESS)} a year for your web address`],
  [t.app, /\bapple\b/i, `${dollars(APPLE)} a year at Apple`], [t.app, /\bgoogle\b/i, `${dollars(GOOGLE)} once at Google`], [t.pays, /\bstripe\b/i, `${CARD_FEE} of each card payment at Stripe`],
] as [boolean, RegExp, string][]).filter(([on, named]) => on && !named.test(own)).map(([, , s]) => s));

const month = (n: number, taxed: boolean) => `${dollars(n)} a month${taxed ? ' plus sales tax' : ''}`;
/** In writing, as one paragraph. `care`: 0 when there is no price for it. Without a `thing` nobody knows yet what it will be, so only the line has an amount. */
export const told = (thing: Thing | null, care: number, taxed = false) => [
  thing ? `After launch you can run it yourself. Other companies then charge you ${charges(thing)}.${care ? ` Or I look after it for ${month(care, taxed)}. That includes hosting. The rest stays the same. It is your choice, and you can stop any month.` : ''}` : 'After launch you can run it yourself. Other companies charge you for things such as hosting. How much depends on what we build, and I tell you before you pay anything.',
  `A small gerz.dev line at the bottom is part of the price. Leaving it out is ${month(NO_CREDIT, taxed)}.`].join(' ');
/** For a project Alex set up without a proposal. It goes beside the first payment, because nobody has read it yet. */
export const toldFor = (p: Pick<Project, 'name' | 'kind' | 'summary' | 'monthly'>, taxed: boolean) => told(p.kind === 'other' ? null : { app: p.kind === 'app', pays: paysIn(`${p.name} ${p.summary}`) }, p.kind === 'other' ? 0 : p.monthly, taxed);
/** The same, the way Alex says it on the phone. */
export const spoken = (thing: Thing | null, care: number, taxed = false): string[] => [
  thing ? `Once it's live, it's yours, and you can run it without me. Then other companies charge you ${charges(thing)}.${care ? ` Or I look after it for ${month(care, taxed)}. That includes hosting. The rest stays the same. You choose, and you can stop any month.` : ''}` : "Once it's live, it's yours, and you can run it without me. Other companies charge for things like hosting. How much depends on what we build, so I work that out first.",
  `There's a small gerz.dev line at the bottom. It's part of the price. Leaving it out is ${month(NO_CREDIT, taxed)}.`, "You'll have all of this in writing before you pay anything."];

type Offer = Pick<Proposal, 'title' | 'items' | 'intro' | 'needs' | 'steps' | 'without' | 'after' | 'monthly' | 'credit_line'> & { sent_at?: string | null };
/** Help with getting found changes a site that runs already. */
export const isSeo = (o: Pick<Proposal, 'items'>) => o.items.some((x) => x.text.trim() === SEO_NAME);
const PACKS = [...PACKAGES, RUNS].map((p) => p.name), NY = (t: string) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
/**
 * What other companies charge after launch, for the page of a proposal. `self`: hosting, which care includes. `either`: the rest. `all`: both.
 * Null when nothing new has to run: help with Google, something added to a project that was live before, or something custom that has neither care nor a place for the gerz.dev line, such as a logo. `liveOn`: when the project it belongs to went live.
 */
export function runs(o: Offer, liveOn?: string | null): { self: string; either: string; all: string } | null {
  if (isSeo(o) || (liveOn && (!o.sent_at || NY(o.sent_at) > liveOn))) return null;
  if (!o.credit_line && o.monthly < NO_CREDIT && kindOf(o) === 'other') return null;
  const pack = o.items.map((x) => x.text.trim()).find((x) => PACKS.includes(x)), names = [o.title, ...o.items.map((x) => x.text)].join('\n').replace(/\bweb[- ]?apps?\b/gi, '');
  const t = { app: pack ? pack === PACKAGES[2].name : /\b(apps?|iphone|android)\b/i.test(names), pays: paysIn([names, ...o.items.map((x) => x.detail)].join('\n')) };
  return { self: /\bhosting\b/i.test(o.after) ? '' : `about ${dollars(HOSTING)} a month`, either: charges(t, false, o.after), all: charges(t, true, o.after) };
}
