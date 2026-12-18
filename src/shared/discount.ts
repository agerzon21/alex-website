import type { Proposal } from './platform.js';

/**
 * A discount on a whole proposal (Alex, December 18, 2026, #170): a part of its own with a price below zero, so the parts still add up to the total,
 * a change of any other price keeps it, and the client reads it with its amount. It comes from an estimate (server/estimates.ts).
 * `off` marks the part: 0 is a fixed number of dollars; above 0 it is a percent in hundredths (1000 is 10%), and then its price follows the other parts each time one changes.
 * The rule is the estimate's (src/shared/estimate.ts): whole dollars, halves up, never more than the other parts. The sales tax is on the total, so on what is paid.
 */
type Part = Pick<Proposal['items'][number], 'price' | 'off'>;
export const isDiscount = (x: Part) => x.off != null || x.price < 0;
/** `bp` hundredths of a percent of `dollars`, in whole dollars, halves up. */
export const percentOff = (dollars: number, bp: number) => (dollars > 0 && bp > 0 ? Math.min(dollars, Math.floor((dollars * bp + 5000) / 10_000)) : 0);
/** What the parts cost before the discount. */
export const grossOf = (items: Part[]) => items.reduce((t, x) => t + (isDiscount(x) ? 0 : x.price), 0);
/** The parts, with a discount in percent counted again from the others. */
export function withDiscount<T extends Part>(items: T[]): T[] {
  const gross = grossOf(items);
  return items.map((x) => (x.off ? { ...x, price: 0 - percentOff(gross, x.off) } : x));
}
/** A part's price as the client reads it: "$1,490", "-$149". */
export const partPrice = (n: number, money: (n: number) => string) => (n < 0 ? `-${money(-n)}` : money(n));
/** "10%" or "12.5%". */
export const percentOf = (bp: number) => `${Number((bp / 100).toFixed(2))}%`;
