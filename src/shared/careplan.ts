import { dollars, NO_CREDIT } from '../site/pricing.js';
import type { CareItem, Proposal } from './platform.js';

/**
 * Care after launch, by the size of the project (docs/redesign/CARE-PLAN.md; the sizes and prices are Alex's, December 18, 2026). The rubric that sets the size is below.
 * Only the admin, proposals and the client's page name these, so they live here and not in src/site/pricing.ts: the public site's code carries the three project prices and nothing else.
 * `month`: the chart price in dollars. A client's own price ("your price") is the project's or proposal's `monthly`. `minutes`: small changes included a month; unused minutes aren't saved up (Alex, December 18, 2026).
 */
export type CareSize = 'XS' | 'S' | 'M' | 'L' | 'XL';
export interface CareSizeRow { size: CareSize; month: number; minutes: number; /** What such a project usually is, for the chart. */ typical: string }
export const CARE_SIZES: CareSizeRow[] = [
  { size: 'XS', month: 19, minutes: 15, typical: 'A few pages and a contact form' },
  { size: 'S', month: 39, minutes: 30, typical: 'More pages, galleries, forms, one outside service' },
  { size: 'M', month: 69, minutes: 45, typical: 'A database with logins, bookings, payments or AI' },
  { size: 'L', month: 129, minutes: 45, typical: 'An app in the stores, or many kinds of users' },
  { size: 'XL', month: 249, minutes: 60, typical: 'Apps and a web app together, many integrations' },
];
/**
 * What looking after each package costs a month, as the call, the price list and the proposals have said it since before the sizes (pricing.ts `PACKAGES`, by name).
 * Kept here, not on the packages, because the public site's code may carry only the project prices. `careOfPack`: 0 for none of them.
 */
export const PACK_CARE: Record<string, number> = { 'A website': 49, 'A website with a brain': 99, 'An app and everything around it': 149, 'A website that runs your business': 99 };
export const careOfPack = (p: { name: string } | null | undefined) => (p ? PACK_CARE[p.name] ?? 0 : 0);
/** The reply every size includes: within 24 hours, every day, with an away notice for planned days off (Alex, December 18, 2026). */
export const CARE_REPLY = { hours: 24, when: 'every day' };
/** Optional monthly services on top of care, each off until a client asks for it. These three come first (Alex, December 18, 2026); the prices are the suggested ones of CARE-PLAN.md. `per`: the price is for one of these a month. */
export interface CareExtra { key: string; name: string; month: number; per?: string; what: string; more: string }
export const CARE_EXTRAS: CareExtra[] = [
  { key: 'posts', name: 'Google Business Profile posts', month: 69, what: 'One post a week from the photos and notes you send.', more: 'You send 2 to 5 photos and a line or two about your week by Thursday. We write one post in your voice, publish it on your Google profile, and keep your hours and holidays right. Not included: ads, or a promise of rankings.' },
  { key: 'report', name: 'Monthly report', month: 19, what: 'One page: visits, leads, speed, uptime and what changed.', more: 'Early each month: how many people came and from where, how many wrote to you or booked, how fast the site was, whether it was ever down, and what we changed.' },
  { key: 'hour', name: 'Extra change time', month: 60, per: 'hour', what: "More small changes each month. Unused time isn't saved up.", more: "One more hour of small changes each month, on top of what your care includes. Unused time isn't saved up. Bigger work still gets its own price first." },
];

/**
 * Care by size (docs/redesign/CARE-PLAN.md, steps 1 and 2): the rubric that sets a size, what every size includes, the line "Size M · chart $69 · your price $19",
 * the care words of a proposal, and the services a client pays directly. The project prices stay in pricing.ts; everything about care is here.
 * "Your price" is the `monthly` of a project or proposal, which includes the $10 for leaving out the gerz.dev line (parts.ts `monthly`); the size compares the price without it.
 */
export const SIZES = CARE_SIZES.map((x) => x.size);
export const isSize = (v: unknown): v is CareSize => SIZES.includes(v as CareSize);
export const sizeOf = (s: string | null | undefined): CareSizeRow | null => CARE_SIZES.find((x) => x.size === s) ?? null;

/** The rubric, for the "i" beside the size picker. Points add up across the parts of the project. */
export const RUBRIC: [string, string][] = [
  ['Only pages, a contact form, galleries', '0'], ['More than 8 page types, or more than one language', '1'], ['A database (Neon, Supabase, any)', '2'],
  ['Logins: only the owner', '1'], ["Logins: the owner's clients or members too", '2'], ['Logins: three or more kinds of users', '3'],
  ['Payments: deposits, checkout or invoices', '2'], ['Payments: subscriptions, memberships or in-app purchases', '3'],
  ['AI: one assistant or one AI job', '1'], ['AI: several AI jobs, a crawler or agents', '2'],
  ['An app in the App Store and Google Play', '4'], ['Each further app in the stores', '2'],
  ['Outside services beyond hosting, database, email, files: 2–3', '1'], ['… 4 or more', '2'], ['Scheduled jobs, or realtime', '1 each'],
];
export const BY_POINTS: [string, CareSize][] = [['0–1', 'XS'], ['2–3', 'S'], ['4–9', 'M'], ['10–14', 'L'], ['15+', 'XL']];

/** What every size includes, as a list for the client's page. */
export const included = (minutes: number): string[] => [
  `A reply from Alex within ${CARE_REPLY.hours} hours, ${CARE_REPLY.when}`, 'Your requests page, where you see every change', 'Hosting looked after: updates, security fixes, a daily check and a monthly backup',
  'A short note each month about what we did', `Up to ${minutes} minutes of small changes a month. Unused minutes aren't saved up`,
];
/** The same in one line, under the base line of the breakdown. */
export const includedShort = (minutes: number) => `Reply within ${CARE_REPLY.hours} hours · your requests · hosting looked after · ${minutes} min of changes`;
/** Within one sentence, for a proposal. */
const includedSaid = (minutes: number) => `a reply within ${CARE_REPLY.hours} hours ${CARE_REPLY.when}, your requests page, hosting looked after (updates, a daily check, a monthly backup) and up to ${minutes} minutes of small changes a month`;

/** The care price without the gerz.dev line, which is what the size is compared with. */
export const baseOf = (monthly: number, line: number) => Math.max(0, monthly - line);
/** "Size M · chart $69 · your price $19", or "Size M · $69 a month" when they are the same. `base`: their price without the line. */
export function sizeLine(size: string | null | undefined, base: number): string {
  const r = sizeOf(size);
  if (!r) return '';
  return base === r.month ? `Size ${r.size} · ${dollars(r.month)} a month` : `Size ${r.size} · chart ${dollars(r.month)} · your price ${dollars(base)}`;
}
/** What `monthly` becomes when Alex picks a size: the chart price, plus the line's price when they asked to leave it out. */
export const chartMonthly = (size: CareSize, bare: boolean) => sizeOf(size)!.month + (bare ? NO_CREDIT : 0);

/**
 * The care words of a proposal, from its size: what Alex's care is, what it includes and what it costs them. Null without a size, or without care.
 * `care_words` is Alex's own text, which stands in their place. `line`: what of `monthly` is for leaving out the gerz.dev line.
 */
export function careWords(o: Pick<Proposal, 'monthly'> & { care_size?: string | null; care_words?: string | null }, line: number): string | null {
  const r = sizeOf(o.care_size);
  if (!r || !o.monthly) return null;
  if (o.care_words?.trim()) return o.care_words.trim();
  const base = baseOf(o.monthly, line);
  return `Your project is size ${r.size} on our care chart (${dollars(r.month)} a month).${base !== r.month ? ` Your price: ${dollars(base)} a month.` : ''} It includes ${includedSaid(r.minutes)}.${line ? ` Leaving out the gerz.dev line adds ${dollars(line)} a month, so care is ${dollars(o.monthly)} a month.` : ''} Stop any month.`;
}

/** A month of a service the client pays directly, for the sum at the bottom: a year in twelve parts, something paid once in none. */
export const perMonth = (x: Pick<CareItem, 'price' | 'every'>) => (x.every === 'month' ? x.price : x.every === 'year' ? x.price / 12 : 0);
/** "$20 a month", "$20.18 a year", "about $4 a month", "$25 once". */
export function itemPrice(x: Pick<CareItem, 'price' | 'every' | 'about'>): string {
  const at = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`, about = x.about ? 'about ' : '';
  if (!x.price) return '$0';
  return x.every === 'once' ? `${about}${at(x.price)} once` : x.every === 'year' ? `${about}${at(x.price)} a year` : `${about}${at(x.price)} a month`;
}

/**
 * What the services a site runs on cost at their own price, as checked on the vendors' pages on December 18, 2026 (CARE-PLAN.md part b). One tap in the admin adds one; Alex changes what differs.
 * The client holds each account and pays the vendor; we add nothing.
 */
export const SERVICES: Omit<CareItem, 'id' | 'project_id' | 'sort'>[] = [
  { name: 'Hosting', vendor: 'Vercel Pro', price: 20, every: 'month', needed: true, about: false, note: 'Keeps your site online. Billed to your card by Vercel.' },
  { name: 'Web address', vendor: 'Namecheap', price: 20.18, every: 'year', needed: true, about: false, note: '$19.98 a year, plus a 20¢ fee. Billed by Namecheap.' },
  { name: 'Database', vendor: 'Neon', price: 4, every: 'month', needed: true, about: true, note: 'Free while it fits, then billed by use.' },
  { name: 'Database', vendor: 'Supabase Pro', price: 25, every: 'month', needed: true, about: false, note: 'Keeps your app’s data. Billed by Supabase.' },
  { name: 'Email', vendor: 'Resend', price: 0, every: 'month', needed: true, about: false, note: "Sends your site's emails. Free up to 3,000 a month." },
  { name: 'AI assistant', vendor: 'OpenAI', price: 10, every: 'month', needed: false, about: true, note: 'Answers visitors and drafts your replies. Billed by use, up to the limit you set.' },
  { name: 'App Store', vendor: 'Apple', price: 99, every: 'year', needed: true, about: false, note: 'The developer account your iPhone app is published with.' },
  { name: 'Google Play', vendor: 'Google', price: 25, every: 'once', needed: true, about: false, note: 'The developer account your Android app is published with.' },
  { name: 'App builds', vendor: 'Expo', price: 0, every: 'month', needed: true, about: false, note: 'Builds and updates the app. The free plan usually fits.' },
];

/**
 * What care is, for a client whose project has a size: after.ts `CARE`, which says the hosting runs in their own accounts and they pay the services directly, with the reply and the minutes of their size.
 * Help's list uses it; without a size Help shows `CARE` as it is.
 */
export const careSized = (minutes: number): [string, string][] => [
  ['A reply within 24 hours', `From us, ${CARE_REPLY.when}.`], ['Hosting', 'We keep it running in your own accounts and check it every day. You pay the services directly, at their price.'],
  ['Updates', 'Everything behind it stays current and safe.'], ['Backups', 'Once a month we make a copy of it.'], ['Small changes', `Up to ${minutes} minutes a month: new texts, pictures, prices or opening hours.`],
];
