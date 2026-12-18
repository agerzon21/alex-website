import { sums, whole, type OfferTax } from './tax.js';

/**
 * Two prices, the way Vero Photography does it (her migration 054): the price stated on a proposal is what gerz.dev keeps, and a card costs more,
 * by exactly what Stripe takes of it. So it is always said as a lower price for paying another way, card first, and never as a fee or a surcharge:
 * a surcharge is not allowed on debit cards, and Stripe's page can't tell a debit card from a credit card before it is typed.
 *
 * Each proposal says which it is (`card_pricing`), and so does each payment made from it (`dual`). Older proposals and payments have one price.
 * Sales tax is counted on the price we keep (tax.ts), and the card price covers the tax too, so what Stripe pays out is exactly what Zelle would bring.
 * Monthly care by card stays one price: a subscription has one amount.
 */
export type CardPricing = 'single' | 'dual';
/** Stripe's US card price: 2.9% and 30 cents of what is charged. */
export const CARD = { perMille: 29, cents: 30 } as const;

/** The card price, in cents, that leaves exactly `keep` cents after Stripe's share. Rounded up, because rounding down would leave us short: $2,050 is $2,111.54. */
export const cardCents = (keep: number): number => (keep > 0 ? Math.ceil(((Math.round(keep) + CARD.cents) * 1000) / (1000 - CARD.perMille)) : 0);
/** The same in SQL, for the cents of payment `y` with its tax, so the database checks what Stripe was asked for by the same rule. */
export const cardSql = (cents: string) => `CASE WHEN (${cents}) > 0 THEN ceil(((${cents}) + ${CARD.cents}) * 1000 / ${1000 - CARD.perMille}.0)::int ELSE 0 END`;
/** What Stripe keeps of a charge of so many cents. */
export const feeOn = (cents: number) => (cents > 0 ? Math.round((cents * CARD.perMille) / 1000) + CARD.cents : 0);

/** What a payment costs by card, in dollars, tax included. With one price that is the price. */
export const byCard = (y: { amount: number; tax?: number; dual?: boolean }) => (y.dual ? cardCents(Math.round(whole(y) * 100)) / 100 : whole(y));
/** What actually came in for a paid one: the card price when a card paid it, or the price. */
export const paidSum = (y: { amount: number; tax?: number; charged?: number | null }) => y.charged ?? whole(y);

/** The card prices of a proposal, payment by payment, the way the payments are made from it when it is accepted (portal.ts): every card payment is a charge of its own. Null with one price. */
export function cardsOf(o: { one_time: number; deposit: number; tax?: OfferTax | null; card_pricing?: string | null }): { first: number; rest: number; total: number } | null {
  if (o.card_pricing !== 'dual' || !(o.one_time > 0)) return null;
  const t = sums(o), first = o.deposit > 0 ? cardCents(o.deposit * 100 + t.cents.first) : 0, rest = o.one_time > o.deposit ? cardCents((o.one_time - o.deposit) * 100 + t.cents.rest) : 0;
  return { first: first / 100, rest: rest / 100, total: (first + rest) / 100 };
}

/** Where else money can be sent. Alex sets them under Money; Zelle waits for the business bank account. */
export interface Ways { zelle: string; venmo: string; cashapp: string }
export const WAYS: Ways = { zelle: '', venmo: '@Alex-Gerzon', cashapp: '$AlexGerzon' };
export const WAY_NAMES: [keyof Ways, string][] = [['zelle', 'Zelle'], ['venmo', 'Venmo'], ['cashapp', 'Cash App']];
/** How the lower price is named, wherever it shows. */
export const OTHER_WAYS = 'Zelle, Venmo or Cash App';
/** "$2,111.54 by card, or $2,050 by Zelle, Venmo or Cash App." */
export const both = (card: number, keep: number, money: (n: number) => string) => `${money(card)} by card, or ${money(keep)} by ${OTHER_WAYS}`;
/** Why the two differ, in one sentence. */
export const WHY_TWO = `Paying by ${OTHER_WAYS} costs less, because no card company takes a share.`;
/** What a client reads while payments aren't open yet. */
export const SOON = 'Payment opens here soon. Nothing to pay yet.';
