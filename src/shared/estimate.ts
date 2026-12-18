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
export interface EstLine { /** 'pack' for the package, the key of an extra part in scope.ts, or 'own1', 'own2'… for something else they asked for. */ key: string; name: string; detail: string; /** How many: only more pages have more than one. */ qty: number; /** The guide price, and the one that counts, in cents. */ guide: number; price: number;
  /** Something else they asked for, in their words, that is on no list (Alex, December 18, 2026, #180). Its guide is its own price. */ own?: true; /** No price yet: we price it after the call, and it counts as $0 until then. */ open?: true }
/** A line of "Something else they asked for": their words, and a price in cents, or null for "we price it after the call". */
export interface FreeLine { text: string; price: number | null }
/** `amount`: cents. `percent`: hundredths of a percent, so 1000 is 10% and 1250 is 12.5%. */
export interface EstDiscount { kind: 'amount' | 'percent'; value: number }
/** What Alex ticks on the worksheet. `prices`: Alex's own price for a line, in cents, by its key ('pack' for the package). `more`: pages beyond the ones in the price. */
export interface Sheet { pack: Pack; keys: string[]; more: number; prices: Record<string, number>; discount: EstDiscount | null; note: string;
  /** Something else they asked for. Older sheets on a device have none. */ free?: FreeLine[]; /** "What they said": everything they said on the call, typed as it comes. Not in the email or the PDF, and not private like `note`. */ said?: string;
  /** The day we come back to them on the lines without a price. */ back?: string | null }

/** One version, as it was compiled. It never changes: a revision is a new version. `note` is Alex's and goes nowhere else. */
export interface EstimateVersion { id: number; estimate_id: number; version: number; pack: Pack; lines: EstLine[]; included: { text: string; detail: string }[]; discount: EstDiscount | null; subtotal: number; discount_cents: number; tax_rate: number; tax: number; total: number; note: string; /** What they said on the call. Older versions have ''. */ said?: string; /** The day we come back on the lines without a price, when there are any. */ back_by?: string | null; valid_until: string; created_at: string; sent_at: string | null; sent_to: string | null; proposal_id: number | null }
/** An estimate for one client: its number, and every version, newest first. */
export interface Estimate { id: number; person_id: number; number: string; created_at: string; versions: EstimateVersion[];
  /** After the call (server/callflow.ts). An older server sends none. */ done_at?: string | null; /** The recap for the client: the draft, then what was sent. */ recap?: string; recap_sent_at?: string | null }

/** After the call, step by step (Alex, December 18, 2026, #180): call done, recap sent, waiting for prices, proposal sent, signed. */
export type AfterStep = 'done' | 'recap' | 'prices' | 'sent' | 'signed';
export const AFTER_STEPS: [AfterStep, string][] = [['done', 'Call done'], ['recap', 'Recap sent'], ['prices', 'Waiting for prices'], ['sent', 'Proposal sent'], ['signed', 'Signed']];
/** Which steps are behind, and the one now. The prices are behind once no line is open, or a proposal was made. Nothing before the call is done. */
export function afterCall(e: Pick<Estimate, 'done_at' | 'recap_sent_at' | 'versions'>, proposals: { id: number; status: string }[]): { done: AfterStep[]; now: AfterStep | null } | null {
  if (!e.done_at) return null;
  const made = e.versions.find((v) => v.proposal_id)?.proposal_id, o = made ? proposals.find((x) => x.id === made) : undefined, v = e.versions[0];
  const has: Record<AfterStep, boolean> = { done: true, recap: !!e.recap_sent_at, prices: !!made || !v || !v.lines.some((l) => l.open), sent: !!o && (o.status === 'sent' || o.status === 'accepted'), signed: o?.status === 'accepted' };
  const last = AFTER_STEPS.map(([k]) => k).reduce((n, k, i) => (has[k] ? i : n), 0);
  return { done: AFTER_STEPS.map(([k]) => k).filter((k) => has[k]), now: AFTER_STEPS[last + 1]?.[0] ?? null };
}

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
export { percentOf } from './discount.js';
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
/** The lines of a sheet: the package, then the chosen parts, each with its guide price from scope.ts and the price that counts, then what else they asked for. Unknown parts drop out. */
export function linesOfSheet(s: Pick<Sheet, 'pack' | 'keys' | 'more' | 'prices' | 'free'>, packs: readonly PackRow[], most: number): EstLine[] {
  const of = packs.find(([k]) => k === s.pack)![1], more = Math.min(most, Math.max(0, Math.round(s.more) || 0)), l = linesOf(s.pack, s.keys, PAGES + more), own = (k: string) => (Object.prototype.hasOwnProperty.call(s.prices, k) ? s.prices[k] : null);
  const part = (x: Extra, guide: number, qty = 1): EstLine => ({ key: x.key, name: x.name, detail: x.detail, qty, guide: guide * 100, price: linePrice(guide * 100, own(x.key)) });
  return [
    { key: 'pack', name: of.name, detail: of.line, qty: 1, guide: of.from * 100, price: linePrice(of.from * 100, own('pack')) },
    ...(l.free ? [part(l.free, 0)] : []),
    ...l.paid.map((x) => (x.key === 'pages' ? part(x, x.price, more) : part(x, x.price))),
    ...ownLines(s.free),
  ];
}
/** The most lines of "Something else they asked for", and the longest one. */
export const MOST_FREE = 30, FREE_LENGTH = 300;
/** A line of their words as it stands in the estimate: one line, no runs of spaces. */
export const freeText = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, FREE_LENGTH);
/** The free lines as lines of the estimate, after the parts: 'own1', 'own2'… Empty ones drop out. A price is in whole dollars like any other. */
export function ownLines(free: FreeLine[] | undefined): EstLine[] {
  return (free ?? []).map((f) => ({ ...f, text: freeText(f.text) })).filter((f) => f.text).slice(0, MOST_FREE).map((f, i): EstLine => {
    const price = f.price == null || !Number.isFinite(f.price) ? null : linePrice(0, f.price);
    return { key: `own${i + 1}`, name: f.text, detail: '', qty: 1, guide: price ?? 0, price: price ?? 0, own: true, ...(price == null ? { open: true as const } : {}) };
  });
}
/** Lines that still need a price. */
export const openLines = <T extends Pick<EstLine, 'open'>>(lines: T[]) => lines.filter((l) => l.open);
/** What the client reads in place of a price: "We'll come back to you on this by December 21, 2026." */
export const backOn = (day: string) => `We'll come back to you on this by ${new Date(`${day}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}`;
/** How many days after the call we come back with the open prices, unless Alex picks another day. */
export const BACK_DAYS = 3;

/** What is in the first version of the package, as the proposal says it. */
export const includedIn = (pack: Pack) => SCOPE[pack].first.map((x) => ({ text: x.text, detail: x.detail }));
