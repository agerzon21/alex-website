import { payRate, whole, type OfferTax } from './tax.js';

/**
 * Two prices, the way Vero Photography does it (her migration 054): the card price, and a lower price for paying another way. Clients read them as two prices,
 * card first, both before they accept: "By card: $X. Paid another way (Zelle): $Y, a lower price." Never a fee, a surcharge, or a card cost passed on
 * (federal surcharge rules, Visa's rules, and 61 Pa. Code § 33.2(a)(6)), so no page says how the card price is reached. The sums below make sure
 * that what stays after Stripe is the lower price. The other ways are only the ones Alex has set up (`waysNamed`); with none there is one price, the card's.
 *
 * Each proposal says which it is (`card_pricing`), and so does each payment made from it (`dual`). Older proposals and payments have one price.
 * Monthly care by card stays one price: a subscription has one amount.
 *
 * Sales tax goes on what the client actually pays (Alex's decision of December 18, 2026, from 61 Pa. Code § 33.2; docs/redesign/BUSINESS-SETUP.md):
 * the card price is the price, and the other one is a cash discount on the spot, stated separately. So a card payer pays the tax on the card price,
 * and somebody paying by Zelle, Venmo or Cash App pays it on the lower price (tax.ts). Stripe's line "Sales tax (6%)" is 6% of the card line, to the cent.
 * Stripe takes its share of the whole charge, tax included, and the tax goes to the state. What stays with us is still exactly the lower price, or a cent more.
 */
export type CardPricing = 'single' | 'dual';
/** Stripe's US card price: 2.9% and 30 cents of what is charged. */
export const CARD = { perMille: 29, cents: 30 } as const;

/** The sales tax on so many cents, in cents, the way tax.ts counts it (`taxCents`). A rate is percent: 6 means 6%. */
export const taxOf = (cents: number, rate: number) => (rate > 0 && cents > 0 ? Math.round(Number(((cents * rate) / 100).toFixed(6))) : 0);
/** Whether a card line of `item` cents, with its tax, leaves `keep` cents after Stripe: item + tax - Stripe's 2.9% of both - 30 cents - the tax >= keep, counted in tenths of a cent so nothing is rounded. */
const enough = (item: number, rate: number, keep: number) => (1000 - CARD.perMille) * item - CARD.perMille * taxOf(item, rate) >= 1000 * (keep + CARD.cents);
/**
 * The card line in cents for a price of `keep` cents before tax: the smallest one that leaves exactly `keep` after Stripe and the tax.
 * Solved exactly: the left side of `enough` grows by at least 942 with every cent, and the tax is within half a cent of rate × item,
 * so the answer lies within 0.031 cent of (1000 × (keep + 30) ∓ 14.5) / (971 − 0.29 × rate). That leaves one or two whole cents to try.
 * $2,050 without tax is $2,111.54 by card. With 6% tax it is $2,115.33 and $126.92 tax, together $2,242.25; by Zelle it is $2,050 and $123, together $2,173.
 */
export function cardOf(keep: number, rate = 0): { item: number; tax: number; total: number } {
  const k = Math.round(keep), r = rate > 0 ? rate : 0;
  if (!(k > 0)) return { item: 0, tax: 0, total: 0 };
  let item = Math.max(1, Math.ceil((1000 * (k + CARD.cents) - 14.5) / (1000 - CARD.perMille - (CARD.perMille * r) / 100)) - 1);
  while (!enough(item, r, k)) item++;
  const tax = taxOf(item, r);
  return { item, tax, total: item + tax };
}
/** The card price in cents without tax. $2,050 is $2,111.54: rounded up, because rounding down would leave us short. */
export const cardCents = (keep: number): number => cardOf(keep).item;
/**
 * The same card line in SQL, so the database checks what Stripe was asked for by the same rule. `keep` and `rate` are SQL expressions.
 * Postgres counts numeric exactly, and round() goes half away from zero, like Math.round for these positive amounts.
 */
export const cardSql = (keep: string, rate = '0') => {
  const ok = (c: string) => `${1000 - CARD.perMille} * (${c}) - ${CARD.perMille} * round((${c}) * r / 100) >= 1000 * (k + ${CARD.cents})`;
  // Counted in numeric, not int: 1000 × the cents of $21,475 is past what an int holds, and the database would refuse the payment.
  return `(SELECT (CASE WHEN k <= 0 THEN 0 WHEN ${ok('c - 1')} THEN c - 1 WHEN ${ok('c')} THEN c ELSE c + 1 END)::int FROM (SELECT k, r, ceil((1000 * (k + ${CARD.cents}) - 14.5) / (${1000 - CARD.perMille} - ${CARD.perMille / 100} * r)) AS c FROM (SELECT round((${keep})::numeric) AS k, GREATEST((${rate})::numeric, 0) AS r) a) b)`;
};
/** The tax on a card line in SQL, counted like `taxOf`. */
export const cardTaxSql = (item: string, rate: string) => `round((${item})::numeric * GREATEST((${rate})::numeric, 0) / 100)::int`;
/**
 * The name of the tax line on Stripe's page and receipt, for a line of `line` cents with `tax` cents of tax at `rate`.
 * A payment of a proposal where only some projects are taxed (tax.ts, `part`) carries the rate of the taxed share, such as 3%. No such rate exists,
 * so then `real` is the rate itself, and the line names it and the dollars it is on, which give the tax to the cent: "Sales tax (6% on $1,490)".
 * Left out, or the same: "Sales tax (6%)", as always. Stripe's tax line keeps starting with "Sales tax (" (stripe.ts, OF_TAX).
 */
export function taxLine(line: number, tax: number, rate: number, real?: number | null): string {
  if (!real || !(real > 0) || Math.abs(real - rate) < 1e-9) return `Sales tax (${rate}%)`;
  const near = Math.round((line * rate) / real), on = [0, -1, 1, -2, 2].map((d) => near + d).find((c) => c > 0 && taxOf(c, real) === tax);
  return on ? `Sales tax (${real}% on ${(on / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: on % 100 ? 2 : 0 })})` : `Sales tax (${real}% on part of the price)`;
}
/** What Stripe keeps of a charge of so many cents. */
export const feeOn = (cents: number) => (cents > 0 ? Math.round((cents * CARD.perMille) / 1000) + CARD.cents : 0);

type Due = { amount: number; tax?: number; tax_rate?: number | null; dual?: boolean };
/** A payment by card, in cents: the card line, its tax and both together. Tax only where the payment has tax. */
export const cardFor = (y: Due) => cardOf(Math.round(y.amount * 100), y.tax ? y.tax_rate ?? 0 : 0);
/** What a payment costs by card, in dollars, tax included. With one price that is the price. */
export const byCard = (y: Due & { tax_rate: number | null | undefined }) => (y.dual ? cardFor(y).total / 100 : whole(y));
/** The tax a card payer pays on it, in dollars. */
export const cardTax = (y: Due & { tax_rate: number | null | undefined }) => (y.dual ? cardFor(y).tax / 100 : y.tax ?? 0);
/** What actually came in for a paid one: the card price when a card paid it, or the price. */
export const paidSum = (y: { amount: number; tax?: number; charged?: number | null }) => y.charged ?? whole(y);

/**
 * The card prices of a proposal, payment by payment, the way the payments are made from it when it is accepted (portal.ts): every card payment is a charge of its own.
 * In dollars: `first`, `rest` and `total` with tax, `price` without it, and `tax`. Null with one price.
 */
export function cardsOf(o: { one_time: number; deposit: number; tax?: OfferTax | null; card_pricing?: string | null }) {
  if (o.card_pricing !== 'dual' || !(o.one_time > 0)) return null;
  const rate = payRate(o), f = o.deposit > 0 ? cardOf(o.deposit * 100, rate) : cardOf(0), r = o.one_time > o.deposit ? cardOf((o.one_time - o.deposit) * 100, rate) : cardOf(0), d = (c: number) => c / 100;
  return { first: d(f.total), rest: d(r.total), total: d(f.total + r.total), price: { first: d(f.item), rest: d(r.item), total: d(f.item + r.item) }, tax: { first: d(f.tax), rest: d(r.tax), total: d(f.tax + r.tax) } };
}

/**
 * Where else money can be sent. Alex sets them under Money. All start empty: Venmo's and Cash App's terms don't allow business payments to a personal
 * account, so nothing is named until Alex fills one in (December 18, 2026). A value Alex has saved stays, because the saved setting wins.
 */
export interface Ways { zelle: string; venmo: string; cashapp: string }
export const WAYS: Ways = { zelle: '', venmo: '', cashapp: '' };
export const WAY_NAMES: [keyof Ways, string][] = [['zelle', 'Zelle'], ['venmo', 'Venmo'], ['cashapp', 'Cash App']];
/** "a, b or c": joined item by item, so a comma inside one, as in "Name, LLC", stays where it is. */
export const orList = (l: string[]) => (l.length < 2 ? l[0] ?? '' : `${l.slice(0, -1).join(', ')} or ${l.at(-1)}`);
/** The other ways that are set up, by name: "Zelle or Venmo", or '' when there is none. Only these are ever named, so a handle Alex removes is gone everywhere. */
export const waysNamed = (w: Partial<Ways> | null | undefined) => orList(WAY_NAMES.filter(([k]) => String(w?.[k] ?? '').trim()).map(([, n]) => n));
/** "By card: $2,111.54. Paid another way (Zelle or Venmo): $2,050, a lower price." Card first. With no other way set up, only the card price. */
export const twoPrices = (card: string, keep: string, names: string) => (names ? `By card: ${card}. Paid another way (${names}): ${keep}, a lower price.` : `By card: ${card}.`);
/** What a client reads while payments aren't open yet. */
export const SOON = 'Payment opens here soon. Nothing to pay yet.';
