import { linesOf, PAGES, SCOPE, type Extra, type Pack } from './scope.js';
import { kindRate, taxCents, type TaxSetting } from './tax.js';
import type { Kind } from './platform.js';

/**
 * An estimate from a call (Alex, December 18, 2026, #170): the package, the extra parts that were ticked, each with its guide price or Alex's own, and a discount on the whole project.
 * The worksheet in the admin and the server count with these few functions, so the total on the screen is the total in the email, in the PDF and in the proposal it becomes.
 *
 * Money is in cents, always whole numbers. Rounding is said once, here:
 * - A price Alex types becomes whole dollars, halves up ($12.50 is $13). Proposals and payments are in whole dollars, so an estimate carries over to the cent.
 * - A discount in percent is counted on the sum of the lines, then rounded to whole dollars, halves up, in the client's favor.
 * - No line goes below $0, no discount is larger than the sum, and the total is never negative.
 * - Sales tax: `taxCents` in tax.ts, the same function the proposal uses, on the total after the discount.
 * For Alex only, like scope.ts: never import it from src/site, src/pages or src/portal.
 */
export interface EstLine { /** 'pack' for the package, otherwise the key of an extra part in scope.ts. */ key: string; name: string; detail: string; /** How many: only more pages have more than one. */ qty: number; /** The guide price, and the one that counts, in cents. */ guide: number; price: number }
/** `amount`: cents. `percent`: hundredths of a percent, so 1000 is 10% and 1250 is 12.5%. */
export interface EstDiscount { kind: 'amount' | 'percent'; value: number }
/** What Alex ticks on the worksheet. `prices`: Alex's own price for a line, in cents, by its key ('pack' for the package). `more`: pages beyond the ones in the price. */
export interface Sheet { pack: Pack; keys: string[]; more: number; prices: Record<string, number>; discount: EstDiscount | null; note: string }

/** One version, as it was compiled. It never changes: a revision is a new version. `note` is Alex's and goes nowhere else. */
export interface EstimateVersion { id: number; estimate_id: number; version: number; pack: Pack; lines: EstLine[]; included: { text: string; detail: string }[]; discount: EstDiscount | null; subtotal: number; discount_cents: number; tax_rate: number; tax: number; total: number; note: string; valid_until: string; created_at: string; sent_at: string | null; sent_to: string | null; proposal_id: number | null }
/** An estimate for one client: its number, and every version, newest first. */
export interface Estimate { id: number; person_id: number; number: string; created_at: string; versions: EstimateVersion[] }

/** The most a line or a discount can be: ten million dollars, as for proposals. */
export const MOST_CENTS = 1_000_000_000;
/** How long an estimate is good for. */
export const VALID_DAYS = 21;
/** Cents to whole dollars, halves up. Only ever given amounts of zero or more. */
export const toDollars = (cents: number) => Math.round(cents / 100) * 100;
/** A price that counts: the guide, or Alex's own, in whole dollars and never below $0. */
export const linePrice = (guide: number, own?: number | null) => (own == null || !Number.isFinite(own) ? guide : Math.min(MOST_CENTS, Math.max(0, toDollars(own))));
/** The discount on the whole project, in cents: never more than `sum`. */
export function discountOf(sum: number, d: EstDiscount | null | undefined): number {
  if (!d || !(sum > 0) || !Number.isFinite(d.value)) return 0;
  if (d.kind === 'amount') return Math.min(sum, Math.max(0, toDollars(d.value)));
  const bp = Math.min(10_000, Math.max(0, Math.round(d.value)));
  return Math.min(sum, Math.floor((sum * bp + 500_000) / 1_000_000) * 100); // sum × bp / 10,000 is cents; / 100 more is dollars; + half of that rounds halves up.
}
/** "10%" or "12.5%". */
export const percentOf = (bp: number) => `${Number((bp / 100).toFixed(2))}%`;
/** The kind of project, for the sales tax: an app is custom software, the rest are websites (tax.ts). */
export const kindOfPack = (pack: Pack): Kind => (pack === 'app' ? 'app' : pack === 'website' ? 'website' : 'business');
/** The rate that counts for this client and package now: the same rule a proposal uses when it is sent (`offerTax` in tax.ts). */
export const rateOf = (s: TaxSetting | null | undefined, who: { tax_rate: number | null }, pack: Pack) => kindRate(s, who, kindOfPack(pack));
/** Everything below the lines. */
export function totalsOf(lines: Pick<EstLine, 'price'>[], d: EstDiscount | null | undefined, rate: number) {
  const subtotal = lines.reduce((t, x) => t + x.price, 0), discount = discountOf(subtotal, d), net = Math.max(0, subtotal - discount), tax = rate > 0 ? taxCents(net / 100, rate) : 0;
  return { subtotal, discount, net, rate: tax ? rate : 0, tax, total: net + tax };
}

/** A package as the price list (rates.ts) has it. rates.ts is only for the admin and the server, so they hand its LIST and MOST in, and this file never imports it. */
export type PackRow = readonly [string, { name: string; line: string; from: number }];
/** The lines of a sheet: the package, then the chosen parts, each with its guide price from scope.ts and the price that counts. Unknown parts drop out. */
export function linesOfSheet(s: Pick<Sheet, 'pack' | 'keys' | 'more' | 'prices'>, packs: readonly PackRow[], most: number): EstLine[] {
  const of = packs.find(([k]) => k === s.pack)![1], more = Math.min(most, Math.max(0, Math.round(s.more) || 0)), l = linesOf(s.pack, s.keys, PAGES + more), own = (k: string) => (Object.prototype.hasOwnProperty.call(s.prices, k) ? s.prices[k] : null);
  const part = (x: Extra, guide: number, qty = 1): EstLine => ({ key: x.key, name: x.name, detail: x.detail, qty, guide: guide * 100, price: linePrice(guide * 100, own(x.key)) });
  return [
    { key: 'pack', name: of.name, detail: of.line, qty: 1, guide: of.from * 100, price: linePrice(of.from * 100, own('pack')) },
    ...(l.free ? [part(l.free, 0)] : []),
    ...l.paid.map((x) => (x.key === 'pages' ? part(x, x.price, more) : part(x, x.price))),
  ];
}
/** What is in the first version of the package, as the proposal says it. */
export const includedIn = (pack: Pack) => SCOPE[pack].first.map((x) => ({ text: x.text, detail: x.detail }));
