import { dollars, NO_CREDIT, PACKAGES, type Package } from '../site/pricing.js';
import { makesApp, packNamed } from './after.js';
import type { CareItem, Proposal } from './platform.js';
import { CARE_SERVICES, MINUTES, type CareService, type CareSize } from './carewords.js';

export { baseOf, CARE_REPLY, careSized, careWords, included, includedShort, itemPrice, minutesOf, perMonth, type CareSize } from './carewords.js';

/**
 * Care after launch, by the size of the project (docs/redesign/CARE-PLAN.md; the sizes and prices are Alex's, December 18, 2026). The rubric that sets the size is below.
 * Only the admin and the server import this file: the public site's code carries the three project prices and nothing else, and a client sees only their own price (Alex, December 18, 2026),
 * so the portal imports src/shared/carewords.ts, which says what care includes and has no chart.
 * `month`: the chart price in dollars. A client's own price ("your price") is the project's or proposal's `monthly`. `minutes`: small changes included a month; unused minutes aren't saved up (Alex, December 18, 2026).
 */
export interface CareSizeRow { size: CareSize; month: number; minutes: number; /** What such a project usually is, for the chart. */ typical: string }
export const CARE_SIZES: CareSizeRow[] = [
  { size: 'XS', month: 19, minutes: MINUTES.XS, typical: 'A few pages and a contact form' },
  { size: 'S', month: 39, minutes: MINUTES.S, typical: 'More pages, galleries, forms, one outside service' },
  { size: 'M', month: 69, minutes: MINUTES.M, typical: 'A database with logins, bookings, payments or AI' },
  { size: 'L', month: 129, minutes: MINUTES.L, typical: 'An app in the stores, or many kinds of users' },
  { size: 'XL', month: 249, minutes: MINUTES.XL, typical: 'Apps and a web app together, many integrations' },
];
/**
 * What looking after each package costs a month, as the call, the price list and the proposals have said it since before the sizes (pricing.ts `PACKAGES`, by name).
 * Kept here, not on the packages, because the public site's code may carry only the project prices. `careOfPack`: 0 for none of them.
 */
export const PACK_CARE: Record<string, number> = { 'A website': 49, 'A website with a brain': 99, 'An app and everything around it': 149, 'A website that runs your business': 99 };
export const careOfPack = (p: { name: string } | null | undefined) => (p ? PACK_CARE[p.name] ?? 0 : 0);
/** What looking after it costs a month: the highest care of the packages named, and an app's as soon as there is an app. 0: none of the packages. Here and not in after.ts, which the portal imports. */
export const careFor = (packs: (Package | undefined | null)[], app: boolean) => Math.max(0, ...packs.map((p) => careOfPack(p)), app ? careOfPack(PACKAGES[2]) : 0);
/** The care a proposal should name by the price list, from its parts: the same number the call names. */
export const careOf = (o: Pick<Proposal, 'title' | 'items'>) => careFor(o.items.map((x) => packNamed(x.text)), makesApp(o));
/** The optional monthly services (carewords.ts `CARE_SERVICES`) with their prices, the suggested ones of CARE-PLAN.md: for Alex, who quotes one when a client asks. `per`: the price is for one of these a month. */
export interface CareExtra extends CareService { month: number }
const EXTRA_PRICE: Record<string, number> = { posts: 69, report: 19, hour: 60 };
export const CARE_EXTRAS: CareExtra[] = CARE_SERVICES.map((x) => ({ ...x, month: EXTRA_PRICE[x.key] }));

/**
 * Care by size (docs/redesign/CARE-PLAN.md, steps 1 and 2), for the admin: the rubric that sets a size, the line "Size M · chart $69 · your price $19" and the services a client pays directly.
 * What a client reads about care is in carewords.ts. The project prices stay in pricing.ts.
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

/** "Size M · chart $69 · your price $19", or "Size M · $69 a month" when they are the same. `base`: their price without the line. */
export function sizeLine(size: string | null | undefined, base: number): string {
  const r = sizeOf(size);
  if (!r) return '';
  return base === r.month ? `Size ${r.size} · ${dollars(r.month)} a month` : `Size ${r.size} · chart ${dollars(r.month)} · your price ${dollars(base)}`;
}
/** What `monthly` becomes when Alex picks a size: the chart price, plus the line's price when they asked to leave it out. */
export const chartMonthly = (size: CareSize, bare: boolean) => sizeOf(size)!.month + (bare ? NO_CREDIT : 0);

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
