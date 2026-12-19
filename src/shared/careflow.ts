/**
 * Care as Alex and the client decide it on the call (Alex, December 19, 2026; docs/redesign/CARE-PLAN.md). Alex sets it in the proposal: Monthly, Yearly or No care, and the price.
 * Accepting a proposal with a plan includes the Care terms. The first 30 days from the day it is accepted are included with every project: building, delivering and fixes.
 * The plan starts charging at the later of those 30 days or launch, never before the site is live. Without care, we hand everything over then.
 *
 * Read by the admin, the portal and the server. Nothing here names a size's chart: the guide price a client may see is the one number Alex's proposal was sent with (`care_normal`).
 */
import type { Proposal } from './platform.js';

/** How the care after the first 30 days was agreed. Null on a proposal sent before December 19, 2026: then the client chose after launch, as that proposal says. */
export type CarePlan = 'month' | 'year' | 'none';
export const CARE_PLANS: CarePlan[] = ['month', 'year', 'none'];
export const isCarePlan = (v: unknown): v is CarePlan => CARE_PLANS.includes(v as CarePlan);
/** The days included with every project, from the day the proposal is accepted. */
export const INCLUDED_DAYS = 30;
/**
 * The days between the reminder and the first charge. Card networks ask for at least 7 days before a trial ends (Visa's subscription rules, CARE-TERMS.md part 4),
 * and the first charge can only be set once the site is live, so it is never sooner than this many days after launch.
 */
export const NOTICE_DAYS = 7;
/** Yearly is ten months: two months free (Alex, December 18, 2026). */
export const YEAR_MONTHS = 10;
export const yearlyOf = (monthly: number) => monthly * YEAR_MONTHS;

/** What a draft means: an older one with care offered is Monthly at that price, one without is No care (Alex, December 19). Sent or accepted ones keep what they said. */
export const planOf = (o: Pick<Proposal, 'monthly' | 'status'> & { care_plan?: CarePlan | null }): CarePlan | null => o.care_plan ?? (o.status === 'draft' ? (o.monthly > 0 ? 'month' : 'none') : null);
/** A plan that is charged. */
export const charged = (plan: CarePlan | null | undefined): plan is 'month' | 'year' => plan === 'month' || plan === 'year';

const plus = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const later = (a: string, b: string | null | undefined) => (b && b > a ? b : a);
/** The last day of the included month: 30 days from the day it was accepted (the day it is accepted is the first). */
export const includedUntil = (since: string) => plus(since, INCLUDED_DAYS - 1);
/** The day care begins, or the handover without care: the later of 30 days after the yes or launch. Null while it isn't live and the 30 days alone can't say it. */
export const careStarts = (since: string, liveOn: string | null | undefined): string | null => (liveOn ? later(plus(since, INCLUDED_DAYS), liveOn) : null);
/** The day of the first charge: when care begins, and never sooner than NOTICE_DAYS after launch, so the reminder always comes a week before. */
export const firstCharge = (since: string, liveOn: string | null | undefined): string | null => (liveOn ? later(plus(since, INCLUDED_DAYS), plus(liveOn, NOTICE_DAYS)) : null);
/** The day of the handover without care. */
export const handoverOn = careStarts;

const usd = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
/** "$19 a month", "$190 a year". */
export const planPrice = (plan: 'month' | 'year', monthly: number) => (plan === 'year' ? `${usd(yearlyOf(monthly))} a year` : `${usd(monthly)} a month`);

/** The care line under "Not included", which says what happens after the first 30 days. Older words about care after the first month become it, in the editor. */
export function afterLine(plan: CarePlan, monthly: number): string {
  if (plan === 'none' || !(monthly > 0)) return "Care isn't included after the first 30 days; we hand everything over then.";
  return plan === 'year' ? `After the first 30 days, care continues at ${usd(yearlyOf(monthly))} a year (${usd(monthly)} a month, two months free) until you cancel.` : `After the first 30 days, care continues at ${usd(monthly)} a month (or ${usd(yearlyOf(monthly))} a year) until you cancel.`;
}
/** Any line that speaks about care after the first month: the one Alex used to write, the older "monthly care" lines, and `afterLine` itself. */
export const AFTER_LINE = /^(care after the first (month|30 days)|after the first 30 days, care continues|care isn't included after the first 30 days|(monthly )?care( plan)?(, unless|\.|$)|looking after it (after launch|every month))/i;
/** "Not included" with the care line as the plan says: in the place of an older one, or added at the end. */
export function withAfterLine(without: string[], plan: CarePlan, monthly: number): string[] {
  const line = afterLine(plan, monthly), at = without.findIndex((x) => AFTER_LINE.test(x.trim()));
  if (at < 0) return [...without, line];
  return without.map((x, i) => (i === at ? line : x)).filter((x, i) => i === at || !AFTER_LINE.test(x.trim()));
}

/** Only an older care line becomes the one of the plan; nothing is added. For a proposal that is sent as it is. */
export const fixAfterLine = (without: string[], plan: CarePlan, monthly: number) => (without.some((x) => AFTER_LINE.test(x.trim())) ? withAfterLine(without, plan, monthly) : without);

/**
 * What the client reads beside their price, when it isn't the guide price: a discount shows the normal price (Alex, December 19), and a higher price says why.
 * `normal`: the guide price a month the proposal was sent with, care alone. `care`: their care a month, without the gerz.dev line. Empty when they are the same, or there is no guide.
 */
export function priceNote(normal: number | null | undefined, care: number, why: string | null | undefined, plan: 'month' | 'year' = 'month'): string {
  if (!normal || !(care > 0) || normal === care) return '';
  const n = plan === 'year' ? `${usd(yearlyOf(normal))} a year` : `${usd(normal)} a month`, y = usd(plan === 'year' ? yearlyOf(care) : care);
  if (care < normal) return `Normally ${n}, yours: ${y}.`;
  const w = (why ?? '').trim().replace(/^because\s+/i, '').replace(/[.\s]+$/, '');
  return w ? `Normally ${n}; ${y} for you because ${w}.` : '';
}
/** Alex charges more than the guide: then the proposal needs the reason. */
export const needsWhy = (normal: number | null | undefined, care: number) => !!normal && care > normal;

/**
 * The words about care on a proposal sent from December 19, 2026, on the client's page and in the admin's preview: the included month, then the plan with its price and what care
 * includes (`words`, src/shared/carewords.ts, or the usual sentence), and the discount or the reason beside it. `care` is a month's care, the gerz.dev line included; `own` without it.
 */
export function careTexts(plan: CarePlan, care: number, own: number, words: string | null, normal: number | null | undefined, why: string | null | undefined): { first: string; then: string; note: string } {
  const first = 'The first 30 days from the day you accept are included with your project: we build, deliver and fix what isn\'t right.';
  if (plan === 'none' || !(care > 0)) return { first, then: "Care isn't included after the first 30 days; we hand everything over then, or when it goes live if that is later: the code with a short guide, and we remove our access. It belongs to you.", note: '' };
  const what = (words ?? 'We look after your hosting (updates, a daily check, backups) and small changes, in your own accounts.').replace(/\s*Stop any month\.$/, '');
  return { first, then: `After the first 30 days, care continues at ${planPrice(plan, care)}${plan === 'month' ? ` (or ${usd(yearlyOf(care))} a year)` : ''} until you cancel, from the later of day 30 or the day it goes live. ${what} Cancel any time on your page.`, note: priceNote(normal, own, why, plan) };
}
/** What was agreed about care, in one or two sentences for "What we agreed" and the client's page. Null for a proposal from before, which said "You choose that after launch". */
export function agreedSaid(plan: CarePlan | null | undefined, care: number): string | null {
  if (!plan) return null;
  if (plan === 'none' || !(care > 0)) return "The first 30 days are included: building, delivering and fixes. Care isn't included after that; we hand everything over then.";
  return `The first 30 days are included: building, delivering and fixes. After that, care continues at ${planPrice(plan, care)} until you cancel, from 30 days after today or the day it goes live, whichever is later. We email you at least a week before the first charge.`;
}
/** The box in the accept part of a proposal with a plan: the plan, the price, when it starts and how to cancel. Its words are kept with the yes (care_consents). */
export function acceptBox(version: number | null, plan: 'month' | 'year', monthly: number, tax: number): string {
  const t = tax > 0 ? ` plus ${usd(plan === 'year' ? Math.round(tax * YEAR_MONTHS * 100) / 100 : tax)} sales tax` : '';
  return `${version ? `I agree to the Care terms (version ${version}).` : 'I agree to care as this proposal says it.'} The first 30 days are included. Then care is ${planPrice(plan, monthly)}${t}, from 30 days after today or the day it goes live, whichever is later; you email me at least ${NOTICE_DAYS} days before the first charge. It renews every ${plan === 'year' ? 'year' : 'month'} until I cancel, and I can cancel any time on my page.`;
}
