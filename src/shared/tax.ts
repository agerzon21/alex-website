import { NO_CREDIT, PACKAGES, RUNS } from '../site/pricing.js';
import { letterOf } from './parts.js';
import { groupKind, groupsOf, type Group } from './groups.js';
import { grossOf } from './discount.js';
import type { Kind, Proposal } from './platform.js';

/**
 * Sales tax on top of the price. The server, the admin and the client's page all count with these few functions, so they can't disagree.
 * Off until Alex turns it on under Money, and then nothing anywhere mentions tax. Prices stay whole dollars without tax; only the tax has cents.
 * A rate is percent: 6 means 6%. What counts for one client is decided when a proposal is sent, and stays with it.
 */
export interface TaxSetting { on: boolean; rate: number; /** What it is charged on. */ sites: boolean; apps: boolean; care: boolean; /** Dollars of the monthly care that are hosting. Stated by itself, hosting isn't taxed in Pennsylvania. */ hosting: number }
/**
 * Websites and their care are taxed in Pennsylvania when the site is handed over to the client; apps are custom software, which isn't
 * (PA DOR, "Taxability of Canned Computer Software, Digital Goods, and Related Services", pa.gov: "the sale of custom software and any
 * related services to custom software is not subject to sales tax"). Hosting stated by itself isn't taxed either. Alex's decision #142.
 */
export const TAX: TaxSetting = { on: false, rate: 6, sites: true, apps: false, care: true, hosting: 20 };
/**
 * Fixed at sending: the rate for the project, the rate for care, and the hosting inside care.
 * `part`: a proposal for several projects where only some are taxed (a website is, an app isn't): the dollars of the price that are taxed, and `on` names
 * those projects. The price stays one, so the taxed dollars are the taxed parts' share of it. Left out: the rate is on the whole price, as before.
 */
export interface OfferTax { rate: number; care: number; hosting: number; part?: number; on?: string[] }
type Who = { tax_rate: number | null };

/** The tax on whole dollars, in cents. */
export const taxCents = (dollars: number, rate: number) => Math.round(Number((dollars * rate).toFixed(4)));
/** The tax on a month of care, in cents. Leaving out the gerz.dev line is no hosting, so a plan for the line alone (only from before December 18, 2026) is taxed whole. */
export const careCents = (dollars: number, rate: number, hosting: number) => taxCents(dollars <= NO_CREDIT ? dollars : Math.max(0, dollars - hosting), rate);
/** What somebody pays, tax included. */
export const whole = (y: { amount: number; tax?: number }) => Math.round((y.amount + (y.tax ?? 0)) * 100) / 100;
export const rateFor = (s: TaxSetting | null | undefined, who: Who, what: 'sites' | 'apps' | 'care') => (!s?.on || !s[what] ? 0 : who.tax_rate ?? s.rate);
/** What care is taxed with: as the proposal they accepted fixed it, or else what counts now. */
export const careBy = (s: TaxSetting | null | undefined, who: Who, agreed?: { tax?: OfferTax | null } | null) => { const now = rateFor(s, who, 'care'); return { rate: now && agreed ? agreed.tax?.care ?? 0 : now, hosting: agreed?.tax?.hosting ?? s?.hosting ?? 0 }; };
export const kindRate = (s: TaxSetting | null | undefined, who: Who, kind: Kind) => rateFor(s, who, kind === 'app' ? 'apps' : 'sites');

/** The kind of project: from the package it names, or else from its words. */
const KINDS: Record<string, Kind> = { [PACKAGES[0].name]: 'website', [PACKAGES[1].name]: 'business', [PACKAGES[2].name]: 'app', [RUNS.name]: 'business' };
/** The kind of project one group of a proposal makes (groups.ts). */
export const kindOfGroup = (g: Group): Kind => groupKind(g, KINDS);
type Offer = Pick<Proposal, 'title' | 'items' | 'intro' | 'needs' | 'steps' | 'without' | 'after'>;
export function kindOf(o: Offer): Kind {
  const pack = o.items.map((x) => KINDS[x.text]).find(Boolean), s = `${o.title} ${letterOf(o).intro}`.toLowerCase();
  return pack ?? (/\bapps?\b/.test(s) ? 'app' : /\b(book|order|pay|portal|shop|member)/.test(s) ? 'business' : /\b(site|website|page|google)/.test(s) ? 'website' : 'other');
}
/**
 * `care_size`: care by size (src/shared/careplan.ts) keeps the hosting in the client's name and on their card, so none of its price is hosting.
 * Then all of care is taxed, and nothing tells them that part of it is untaxed hosting (CARE-PLAN.md: "The hosting exception goes away").
 */
export function offerTax(s: TaxSetting | null | undefined, who: Who, o: Offer & Pick<Proposal, 'monthly' | 'credit_line' | 'one_time'> & { care_size?: string | null }): OfferTax | null {
  const care = o.monthly ? rateFor(s, who, 'care') : 0, groups = groupsOf(o); // Leaving out the gerz.dev line costs something only with care (Alex, December 18, 2026), so without care there is no monthly tax to name.
  let rate = kindRate(s, who, kindOf(o)), part: Pick<OfferTax, 'part' | 'on'> = {};
  // Several projects: each is taxed by its own kind. When they differ, the rate is on the taxed parts' share of the price. A discount on the whole proposal is shared the same way (discount.ts).
  if (groups.length > 1) {
    const rates = groups.map((g) => kindRate(s, who, groupKind(g, KINDS))), add = grossOf, all = add(o.items), taxed = groups.filter((_, i) => rates[i] > 0);
    rate = Math.max(...rates);
    if (rate && taxed.length < groups.length && all > 0) {
      const dollars = Math.min(o.one_time, Math.round((o.one_time * add(taxed.flatMap((g) => g.items))) / all));
      if (!dollars) rate = 0; else if (dollars < o.one_time) part = { part: dollars, on: taxed.map((g) => g.name) };
    }
  }
  return rate || care ? { rate, care, hosting: o.care_size ? 0 : s!.hosting, ...part } : null;
}
/** The rate a payment of this proposal is taxed with, on its whole amount: the rate, or with only a part taxed, the rate of that share. Six places, like the database. */
export const payRate = (o: Pick<Proposal, 'one_time'> & { tax?: OfferTax | null }) => { const t = o.tax; return !t?.rate ? 0 : t.part == null || !(o.one_time > 0) ? t.rate : Number(((t.rate * t.part) / o.one_time).toFixed(6)); };
/** What a proposal comes to, in dollars. The second tax is what the first leaves, so both payments add up to the cent. */
export function sums(o: Pick<Proposal, 'one_time' | 'deposit'> & { tax?: OfferTax | null }) {
  // With only a part taxed, the first payment carries its share of the tax.
  const rate = o.tax?.rate ?? 0, part = o.tax?.part, all = taxCents(part ?? o.one_time, rate), first = part == null ? taxCents(o.deposit, rate) : o.one_time > 0 ? Math.round((all * o.deposit) / o.one_time) : 0, rest = all - first, d = (amount: number, cents: number) => whole({ amount, tax: cents / 100 });
  return { rate, tax: all / 100, cents: { first, rest }, total: d(o.one_time, all), first: d(o.deposit, first), rest: d(o.one_time - o.deposit, rest) };
}
/** "plus $1.74 sales tax", or nothing. */
export const plusTax = (tax: number | undefined) => (tax ? ` plus $${tax.toFixed(2)} sales tax` : '');
/** Why the tax on care is less than the rate says. Hosting has to be named by itself to stay untaxed. */
export const untaxed = (dollars: number, rate: number, hosting: number) => (hosting && dollars > NO_CREDIT && careCents(dollars, rate, hosting) ? ` $${hosting} of the price is hosting, which isn't taxed.` : '');
/** The sales tax on care, as a proposal fixed it, in dollars. */
export const careTax = (dollars: number, t: OfferTax | null | undefined) => (t?.care ? careCents(dollars, t.care, t.hosting) / 100 : 0);
