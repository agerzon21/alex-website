import { CARE_REPLY, CARE_SIZES, dollars, NO_CREDIT, type CareSize, type CareSizeRow } from '../site/pricing.js';
import type { CareItem, Proposal } from './platform.js';

/**
 * Care by size (docs/redesign/CARE-PLAN.md, steps 1 and 2): the rubric that sets a size, what every size includes, the line "Size M · chart $69 · your price $19",
 * the care words of a proposal, and the services a client pays directly. The numbers are in pricing.ts; this file only says them.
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
