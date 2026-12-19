import { dollars } from '../site/pricing.js';
import type { CareItem, Proposal } from './platform.js';

/**
 * What a client may read about care: what it includes, the minutes of small changes, the optional services by name, and their own price.
 * Clients see only their own price (Alex, December 18, 2026), so nothing here names a size's chart price, the rubric or what the optional services cost:
 * those are Alex's tool and stay in src/shared/careplan.ts, which only the admin and the server import. The portal imports this file instead.
 */
export type CareSize = 'XS' | 'S' | 'M' | 'L' | 'XL';
/** Small changes included a month, by size; unused minutes aren't saved up (Alex, December 18, 2026). */
export const MINUTES: Record<CareSize, number> = { XS: 15, S: 30, M: 45, L: 45, XL: 60 };
export const minutesOf = (s: string | null | undefined): number | null => (s && s in MINUTES ? MINUTES[s as CareSize] : null);
/** The reply care includes: within 24 hours, every day, with an away notice for planned days off (Alex, December 18, 2026). */
export const CARE_REPLY = { hours: 24, when: 'every day' };
/** Optional monthly services on top of care, each off until a client asks for it (Alex, December 18, 2026). Their prices are in careplan.ts `CARE_EXTRAS`: a client hears the price when they ask. */
export interface CareService { key: string; name: string; per?: string; what: string; more: string }
export const CARE_SERVICES: CareService[] = [
  { key: 'posts', name: 'Google Business Profile posts', what: 'One post a week from the photos and notes you send.', more: 'You send 2 to 5 photos and a line or two about your week by Thursday. We write one post in your voice, publish it on your Google profile, and keep your hours and holidays right. Not included: ads, or a promise of rankings.' },
  { key: 'report', name: 'Monthly report', what: 'One page: visits, leads, speed, uptime and what changed.', more: 'Early each month: how many people came and from where, how many wrote to you or booked, how fast the site was, whether it was ever down, and what we changed.' },
  { key: 'hour', name: 'Extra change time', per: 'hour', what: "More small changes each month. Unused time isn't saved up.", more: "One more hour of small changes each month, on top of what your care includes. Unused time isn't saved up. Bigger work still gets its own price first." },
];

/** What care includes, as a list for the client's page. */
export const included = (minutes: number): string[] => [
  `A reply within ${CARE_REPLY.hours} hours, ${CARE_REPLY.when}`, 'Your requests page, where you see every change', 'Hosting looked after in your own accounts: updates, security fixes, a daily check and a monthly backup',
  'A short note each month about what we did', `Up to ${minutes} minutes of small changes a month. Unused minutes aren't saved up`,
];
/** The same in one line, under the care line of the breakdown. */
export const includedShort = (minutes: number) => `Reply within ${CARE_REPLY.hours} hours · your requests · hosting looked after in your accounts · ${minutes} min of changes`;
/** Within one sentence, for a proposal. */
const includedSaid = (minutes: number) => `a reply within ${CARE_REPLY.hours} hours ${CARE_REPLY.when}, your requests page, hosting looked after in your own accounts (updates, a daily check, a monthly backup) and up to ${minutes} minutes of small changes a month`;

/** The care price without the gerz.dev line. */
export const baseOf = (monthly: number, line: number) => Math.max(0, monthly - line);

/**
 * The care words of a proposal with a size: what care includes. Their price stands beside it ("We look after it: $19 a month"); the size and the chart never show. Null without a size, or without care.
 * `care_words` is Alex's own text, which stands in their place. `line`: what of `monthly` is for leaving out the gerz.dev line.
 */
export function careWords(o: Pick<Proposal, 'monthly'> & { care_size?: string | null; care_words?: string | null }, line: number): string | null {
  const minutes = minutesOf(o.care_size);
  if (!minutes || !o.monthly) return null;
  if (o.care_words?.trim()) return o.care_words.trim();
  return `It includes ${includedSaid(minutes)}.${line ? ` Leaving out the gerz.dev line adds ${dollars(line)} a month, so care is ${dollars(o.monthly)} a month.` : ''} Stop any month.`;
}

/**
 * What care is, for a client whose project has a size: after.ts `CARE`, which says the hosting runs in their own accounts and they pay the services directly, with the reply and the minutes.
 * Help's list uses it; without a size Help shows `CARE` as it is.
 */
export const careSized = (minutes: number): [string, string][] => [
  [`A reply within ${CARE_REPLY.hours} hours`, `From us, ${CARE_REPLY.when}.`], ['Hosting', 'We keep it running in your own accounts and check it every day. You pay the services directly, at their price.'],
  ['Updates', 'Everything behind it stays current and safe.'], ['Backups', 'Once a month we make a copy of it.'], ['Small changes', `Up to ${minutes} minutes a month: new texts, pictures, prices or opening hours.`],
];

/** A month of a service the client pays directly, for the sum at the bottom: a year in twelve parts, something paid once in none. */
export const perMonth = (x: Pick<CareItem, 'price' | 'every'>) => (x.every === 'month' ? x.price : x.every === 'year' ? x.price / 12 : 0);
/** "$20 a month", "$20.18 a year", "about $4 a month", "$25 once": the vendor's own price, which the client pays them directly. */
export function itemPrice(x: Pick<CareItem, 'price' | 'every' | 'about'>): string {
  const at = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`, about = x.about ? 'about ' : '';
  if (!x.price) return '$0';
  return x.every === 'once' ? `${about}${at(x.price)} once` : x.every === 'year' ? `${about}${at(x.price)} a year` : `${about}${at(x.price)} a month`;
}

/**
 * What care means, said the same short way wherever a client meets it (Alex #222, December 19, 2026: "how much time a month; not unlimited; colors etc. fine, new portions of the site not"):
 * the proposal's care part, the accept box, Payments, Help and the Care terms page (src/shared/CareExplain.tsx), and one line of it in the admin's care card (`careGlance`).
 * In "we", without a price: the client's own price stands beside it where it is shown, and nothing here names a size or the chart.
 */
export type CareMark = 'host' | 'update' | 'check' | 'backup';
/** What we do every month without being asked. */
export const CARE_EVERY: { mark: CareMark; name: string; what: string }[] = [
  { mark: 'host', name: 'Hosting', what: 'looked after in your own accounts' }, { mark: 'update', name: 'Updates', what: 'and security fixes' },
  { mark: 'check', name: 'A daily check', what: 'that your site opens' }, { mark: 'backup', name: 'Backups', what: 'a copy every month' },
];
/** Small changes: each takes 30 minutes or less and adds no new kind of page, feature or service (CARE-PLAN.md). */
export const SMALL_CHANGES = ['Change a text or a price', 'Swap photos', 'Add a team member', 'Change opening hours', 'Tweak a color', 'Add a FAQ'];
/** Not a small change: we tell you the price first, and start only after your yes. */
export const QUOTED_FIRST = ['A new page', 'A new feature', 'A redesign', 'A new integration'];
/** How to ask, and how to stop. */
export const CARE_ASK = 'Send a change request on your page. We answer within a day.';
export const CARE_STOP = 'Stop any time. No call or reason needed.';
/** "45 min of small changes a month", or without a size "Small changes every month". */
export const minutesSaid = (minutes: number | null | undefined) => (minutes ? `${minutes} min of small changes a month` : 'Small changes every month');
/** The same in one line, as the admin's care card previews it. */
export const careGlance = (minutes: number | null | undefined) => `Hosting, updates, a daily check and backups · ${minutes ? `${minutes} min of small changes a month (texts, prices, photos, hours)` : 'small changes (texts, prices, photos, hours)'} · new pages and features quoted first · stop any time`;
