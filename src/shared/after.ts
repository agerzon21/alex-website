import { ADDRESS, APPLE, CARD_FEE, dollars, GOOGLE, HOSTING, NO_CREDIT, PACKAGES, RUNS, SEO_NAME, type Package } from '../site/pricing.js';
import { groupsOf } from './groups.js';
import type { Project, Proposal } from './platform.js';
import { kindOf, kindOfGroup } from './tax.js';
import { careOfPack, sizeOf } from './careplan.js';

/**
 * What it costs once it is live. The public pages name only the price of a project (Alex, December 17, 2026), so this is where a client learns the rest, always before they pay anything:
 * Alex says it on the call, the email after the call repeats it, every proposal has it, and so does a payment without a proposal. All amounts come from pricing.ts.
 */
export interface Thing { app: boolean; /** Whether people pay on it by card. */ pays: boolean }
const PAYS = /\b(pays?|paying|payments?|deposits?|shop|gift cards?|memberships?)\b/i;
export const paysIn = (s: string) => PAYS.test(s);
const all = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0] ?? '');
/** Who else charges for it: `what` and `amount` for a list, `amount` and `say` inside a sentence. */
export const bills = (t: Thing) => ([
  [true, 'Hosting', `about ${dollars(HOSTING)} a month`, 'for hosting', /\bhosting\b/i], [true, 'Web address', `about ${dollars(ADDRESS)} a year`, 'for your web address', /\b(web address|domain)\b/i],
  [t.app, 'Apple', `${dollars(APPLE)} a year`, 'at Apple', /\bapple\b/i], [t.app, 'Google Play', `${dollars(GOOGLE)} once`, 'at Google', /\bgoogle\b/i], [t.pays, 'Stripe', CARD_FEE, 'of each card payment at Stripe', /\bstripe\b/i],
] as [boolean, string, string, string, RegExp][]).filter(([on]) => on).map(([, what, amount, say, named]) => ({ what, amount, say, named }));
/** "about $20 a month for hosting and about $12 a year for your web address". `own`: what Alex wrote about it for this client. An amount that is named there isn't repeated, so two can't disagree. */
export const charges = (t: Thing, hosting = true, own = '') => all(bills(t).filter((b) => (hosting || b.what !== 'Hosting') && !b.named.test(own)).map((b) => `${b.amount} ${b.say}`));
/** What looking after it means, for the client's page and for the call. */
export const CARE: [string, string][] = [['Hosting', 'We keep it running in your own accounts and check it every day. You pay the services directly, at their price.'], ['Updates', 'Everything behind it stays current and safe.'], ['Backups', 'Once a month we make a copy of it.'], ['Small changes', 'New texts, pictures, prices or opening hours.']];

const month = (n: number, taxed: boolean) => `${dollars(n)} a month${taxed ? ' plus sales tax' : ''}`;
/** The gerz.dev line costs something only while Alex looks after the site (Alex, December 18, 2026). `care`: care is offered, or nobody knows yet. Without care it is theirs to keep or take off. */
const lineSaid = (care: boolean | number, taxed: boolean) => (care ? `With care, leaving it out adds ${month(NO_CREDIT, taxed)}.` : 'The site is yours, so you can take it off whenever you like.');
/**
 * Care with a size (src/shared/careplan.ts) names the size; the services it runs on, hosting too, stay in the client's name and on their card, as for everyone (Alex, December 18, 2026).
 */
const sizedCare = (care: number, taxed: boolean, size: string | null | undefined, spoken = false) => { const r = sizeOf(size); return r && ` Or we look after it for ${month(care, taxed)}, size ${r.size} on our care chart: ${spoken ? 'hosting, updates and backups, in your accounts' : 'your hosting, updates and backups, in your own accounts'}. ${spoken ? 'You choose' : 'It is your choice'}, and you can stop any month.`; };
/** In writing, as one paragraph. `care`: 0 when there is no price for it. Without a `thing` nobody knows yet what it will be, so only the line has an amount. `size`: the care size, when one is set. */
export const told = (thing: Thing | null, care: number, taxed = false, size?: string | null) => [
  thing ? `After launch you can run it yourself. Other companies then charge you ${charges(thing)}.${care ? sizedCare(care, taxed, size) || ` Or we look after it for ${month(care, taxed)}: your hosting, updates and backups, in your own accounts. It is your choice, and you can stop any month.` : ''}` : 'After launch you can run it yourself. Other companies charge you for things such as hosting. How much depends on what we build, and I tell you before you pay anything.',
  `A tiny gerz.dev line at the bottom is part of the price, and it helps us. ${lineSaid(care || !thing, taxed)}${care || !thing ? " Without care it's yours to keep or remove." : ''}`].join(' ');
/** For a project Alex set up without a proposal. It goes beside the first payment, because nobody has read it yet. */
export const toldFor = (p: Pick<Project, 'name' | 'kind' | 'summary' | 'monthly' | 'care_size'>, taxed: boolean) => told(p.kind === 'other' ? null : { app: p.kind === 'app', pays: paysIn(`${p.name} ${p.summary}`) }, p.kind === 'other' ? 0 : p.monthly, taxed, p.care_size);
/** The same, the way Alex says it on the phone. */
export const spoken = (thing: Thing | null, care: number, taxed = false, size?: string | null): string[] => [
  thing ? `Once it's live, it's yours, and you can run it without me. Then other companies charge you ${charges(thing)}.${care ? sizedCare(care, taxed, size, true) || ` Or we look after it for ${month(care, taxed)}: hosting, updates and backups, in your accounts. You choose, and you can stop any month.` : ''}` : "Once it's live, it's yours, and you can run it without me. Other companies charge for things like hosting. How much depends on what we build, so I work that out first.",
  `There's a tiny gerz.dev line at the bottom, and it helps us. ${lineSaid(care || !thing, taxed)}`, "You'll have all of this in writing before you pay anything."];

type Offer = Pick<Proposal, 'title' | 'items' | 'intro' | 'needs' | 'steps' | 'without' | 'after' | 'monthly' | 'credit_line'> & { sent_at?: string | null };
/** Help with getting found changes a site that runs already. */
export const isSeo = (o: Pick<Proposal, 'items'>) => o.items.some((x) => x.text.trim() === SEO_NAME);
const PACKS = [...PACKAGES, RUNS].map((p) => p.name), BY_NAME = new Map<string, Package>([...PACKAGES, RUNS].map((p) => [p.name, p])), APP_PACK = PACKAGES[2];
/** An app in the stores, by its words. A web app is none, and neither is an admin that opens "like an app". */
const STORES = /\b(apps?|iphone|ipad|android|ios|app store|google play|play store|in the stores?)\b/i, plain = (s: string) => s.replace(/\b(web[- ]?apps?|like an app)\b/gi, '');
/**
 * Whether a proposal makes an app, so Apple's and Google's fees and the care of an app apply: the app package, or, in a proposal for several projects (groups.ts), one project that is an app,
 * or else parts whose names say so. A package other than the app is what it is, and its own words don't make it one. The call, the proposal, its page and the emails all ask here (the rehearsal of December 18, 2026).
 */
export function makesApp(o: Pick<Proposal, 'title' | 'items'>): boolean {
  const gs = groupsOf(o), said = (l: { text: string }[]) => STORES.test(plain(l.map((x) => x.text).join('\n')));
  if (gs.length > 1) return gs.some((g) => kindOfGroup(g) === 'app' || (!g.items.some((x) => BY_NAME.has(x.text.trim())) && said([{ text: g.own ? '' : g.name }, ...g.items])) || g.items.some((x) => x.text.trim() === APP_PACK.name));
  const pack = o.items.map((x) => x.text.trim()).find((x) => PACKS.includes(x));
  return pack ? pack === APP_PACK.name || said(o.items.filter((x) => x.text.trim() !== pack)) : said([{ text: o.title }, ...o.items]);
}
/** What looking after it costs a month: the highest care of the packages named, and an app's as soon as there is an app. The numbers are in pricing.ts. 0: none of the packages. */
export const careFor = (packs: (Package | undefined | null)[], app: boolean) => Math.max(0, ...packs.map((p) => careOfPack(p)), app ? careOfPack(APP_PACK) : 0);
/** The care a proposal should name by the price list, from its parts: the same number the call names. */
export const careOf = (o: Pick<Proposal, 'title' | 'items'>) => careFor(o.items.map((x) => BY_NAME.get(x.text.trim())), makesApp(o));
const NY = (t: string) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
/**
 * What other companies charge after launch, for the page of a proposal. `self`: hosting, which care includes. `either`: the rest. `all`: both.
 * Null when nothing new has to run: help with Google, something added to a project that was live before, or something custom that has neither care nor a place for the gerz.dev line, such as a logo. `liveOn`: when the project it belongs to went live.
 */
export function runs(o: Offer, liveOn?: string | null): { self: string; either: string; all: string } | null {
  if (isSeo(o) || (liveOn && (!o.sent_at || NY(o.sent_at) > liveOn))) return null;
  if (!o.credit_line && o.monthly <= NO_CREDIT && kindOf(o) === 'other') return null; // Without care, leaving out the line costs nothing (parts.ts `monthly`).
  const names = plain([o.title, ...o.items.map((x) => x.text)].join('\n'));
  const t = { app: makesApp(o), pays: paysIn([names, ...o.items.map((x) => x.detail)].join('\n')) };
  return { self: /\bhosting\b/i.test(o.after) ? '' : `about ${dollars(HOSTING)} a month`, either: charges(t, false, o.after), all: charges(t, true, o.after) };
}
