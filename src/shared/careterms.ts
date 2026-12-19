import { plusTax } from './tax.js';

/**
 * The one-page Care terms (docs/redesign/CARE-TERMS.md, care-terms-draft.md). Clients accept them with a checkbox, Netflix-style, when care starts on their page,
 * and when they accept a proposal that offers care. Promotions and custom prices stay in the signed proposal. There is no separate care contract.
 *
 * Alex's answers to the ten "Alex decides" questions of CARE-TERMS.md (December 18, 2026: all ten as recommended). Each one changes the words below, or the code
 * named beside it, and nothing else, so a different answer is one word here. After a change, "Start from the draft" in the admin (Money, Care terms) shows the new text,
 * and Alex publishes it as a new version.
 */
export const CARE_DECISIONS = {
  /** 1. Within 30 days of a yearly or package payment, refund everything except one month at the regular price. Terms part 6. */
  refundWithin30Days: true,
  /** 2. The same 30-day window after each yearly renewal, not only the first year. Terms part 6. */
  refundAfterEachRenewal: true,
  /** 3. After a prepaid promotion package, care goes on monthly at the regular price unless they cancel, with the 14-day reminder. Terms part 3. */
  packageGoesMonthly: true,
  /** 4. A second, short reminder 7 days before a yearly renewal. Terms part 2; the reminder itself waits for yearly (server/careterms.ts, TODO yearly). */
  secondYearlyReminder: true,
  /** 5. The typed full name besides the checkbox when a yearly plan starts. `careBox` and server/careterms.ts `agreed` (care_consents.name); yearly isn't sold yet. */
  yearlyTypedName: true,
  /** 6. New York business clients on yearly: the 30-day reminder also by certified mail. Not in the terms; server/careterms.ts, TODO yearly. */
  nyCertifiedMail: true,
  /** 7. "We reply within 24 hours, every day." False: "within one business day". Terms part 1. */
  replyEveryDay: true,
  /** 8. Services they pay for anyway at our cost with nothing added, usage-based ones at the actual amount on the next care charge. Terms part 7. */
  servicesAtCost: true,
  /** 9. What we owe for care is capped at the care fees of the 12 months before the problem. Terms part 8. */
  capAt12Months: true,
  /** 10. After any charge at a higher price, they may cancel within 14 days for the unused part, everybody. Terms part 4. */
  refundAfterHigherPrice: true,
} as const;
export type CareDecisions = { -readonly [K in keyof typeof CARE_DECISIONS]: boolean };

/** Where the size chart is. TODO(sizes): the size chart of CARE-PLAN.md part a, once the care sizes are on the client's page. Until then "What it includes" on their Help page. */
export const SIZE_CHART = 'https://www.gerz.dev/login#help';
/** How care shows on a card statement (docs/redesign/STRIPE.md part 1). TODO(descriptor): `GERZ.DEV CARE` once care is a Stripe Product of its own (CARE-TERMS.md part 4). */
export const STATEMENT = 'GERZ.DEV WEBSITES';

/** What the published text may leave open for each client. Anything else in {{…}} is refused by `publish`. Alex's answers are written into the draft itself, never filled in later, so a published version means the same forever; {{reply_time}} is only understood for a text pasted from care-terms-draft.md. */
export const PLACES = ['version', 'date', 'size', 'size_chart_url', 'reply_time', 'monthly_price', 'yearly_price', 'email'] as const;
/** Marks that may never reach a client. `publish` refuses a text that still has any of them. */
export const MARKS: [RegExp, string, string][] = [[/\[Alex decides/gi, 'choice is still marked for Alex', 'choices are still marked for Alex'], [/\[lawyer/gi, 'sentence is still marked for a lawyer', 'sentences are still marked for a lawyer'], [/\[fill in/gi, 'gap is still empty', 'gaps are still empty']];
/** What is still open in a text, in words, or '' when it can be published. */
export function notReady(text: string): string {
  const said = MARKS.map(([re, one, many]) => { const n = text.match(re)?.length ?? 0; return n ? `${n} ${n === 1 ? one : many}` : ''; }).filter(Boolean);
  const odd = [...new Set([...text.matchAll(/\{\{\s*([^}]*?)\s*\}\}/g)].map((m) => m[1]).filter((k) => !(PLACES as readonly string[]).includes(k)))];
  if (odd.length) said.push(`${odd.map((k) => `{{${k}}}`).join(', ')} can't be filled in`);
  return said.join(', and ');
}

export const replyTime = (d: CareDecisions = CARE_DECISIONS) => (d.replyEveryDay ? 'within 24 hours, every day' : 'within one business day');

/** The text Alex starts from, with his answers in it. It has no marks left, so it can be published as it is. */
export function careDraft(d: CareDecisions = CARE_DECISIONS): string {
  const refund = !d.refundWithin30Days ? '- **Yearly or a prepaid package:** no refund once it is paid. Care runs to the end of the time you paid for.'
    : `- **Yearly or a prepaid package:** cancel within **30 days of a payment**${d.refundAfterEachRenewal ? ', also of a yearly renewal,' : ' (the first payment only)'} and we refund everything except one month at the regular monthly price. After 30 days there is no refund, and care runs to the end of the time you paid for.`;
  return `# Care terms

Version {{version}}, from {{date}}. Gerz.dev LLC ("we") looks after your website or app ("care") on these terms. Your signed proposal and our Client Agreement still apply. Where they differ about care, **what your proposal or plan page says about your price wins, then these terms.**

## 1. What care includes

Every project gets a size, from XS to XL, by how complex it is to keep running. Your size is **{{size}}**. The [size chart]({{size_chart_url}}) shows what each size includes: hosting, updates, a monthly backup, checking your site every day, small changes up to the time your size allows, and a reply from us **${replyTime(d)}**. Your plan page lists exactly what you get and pay for, line by line. Bigger work gets its own price, and we start only after you say yes.

## 2. Price and billing

- **Monthly:** {{monthly_price}} a month, charged in advance. It **renews every month until you cancel.**
- **Yearly:** {{yearly_price}} a year, paid up front, which is two months free. It **renews every year until you cancel.** We email you **30 days before each renewal**${d.secondYearlyReminder ? ', and again 7 days before' : ''}.
- Sales tax is added where the law requires it, and shown before you pay.
- If a payment fails, we email you and try the card again for up to a month. If it still fails, care ends as if you had cancelled.

## 3. Promotions and custom prices

A promotion or a special price is always in writing: in your signed proposal, or on your plan page when you start care. **What it says wins over the size chart.** It says how long it lasts and what you pay afterwards. We remind you **14 days before it ends**, and from your next billing date after that you pay the regular price on your plan page, unless you cancel. A prepaid package, such as 3 months at a discount, is paid at the start. ${d.packageGoesMonthly ? 'When it ends, care goes on monthly at the regular price unless you cancel.' : 'When it ends, care stops unless you start it again on your plan page.'}

## 4. Changes to your price or plan

- **Price changes:** we tell you **30 days before**. A higher price applies from your first billing date at least 30 days after our message, or from your next renewal if you pay yearly. A lower price applies from your next billing date.
${d.refundAfterHigherPrice ? '- **After a higher price:** if you cancel within 14 days of the first charge at that price, we refund the unused part.\n' : ''}- **Your size can change** if your project grows. That counts as a price change, with the same 30 days.
- **Changing your plan:** ask on your plan page to add or remove something. We confirm, and the change applies from your next billing date.

## 5. Cancelling

Cancel **online any time**, with **Cancel care** on your plan page. No call or reason needed; an email to alex@gerz.dev also works. Care runs to the end of the period you paid for, and we confirm the end date by email. Then we hand everything over: we move your site to a hosting account in your name within 30 days, at no cost, and it stays online meanwhile. We may also end care with 30 days' notice. In that case we refund any whole months you paid for and won't get.

## 6. Refunds

- **Monthly:** no refund for a month that has started.
${refund}
- **Always:** our billing mistakes are refunded in full, and a refund includes its sales tax.

## 7. Services you pay for anyway

Some services cost money whoever looks after your project, such as a database, email sending or AI. Your plan page lists each one, what it does, and whether you can turn it off. ${d.servicesAtCost ? 'We charge them at our cost, with nothing added. Usage-based ones are billed at the actual amount with your next care charge.' : 'Your plan page says what each one costs and how it is billed.'} Your web address and app store accounts stay in your name, and you pay those companies directly.

## 8. What we don't promise

No website or app is free of faults or online every second. We can't promise sales, visitors or search rankings, and we aren't responsible when another company's service fails or changes.${d.capAt12Months ? ' If something goes wrong, the most we owe you is what you paid for care in the 12 months before it happened. This limit doesn\'t apply to harm done on purpose or recklessly, or to anything the law doesn\'t allow to be limited.' : ''}

## 9. Notices

You agree to get these terms, receipts, reminders and notices **by email** at {{email}}, and on your page at gerz.dev. Keep them, or save them as PDF. You can ask for a paper copy at no cost. Care can't run without email, so if you take back this consent, care ends at the end of the paid period. To reach us, write on your page or to alex@gerz.dev.

## 10. Law

Pennsylvania law applies. If we disagree, we first try for 30 days to solve it by talking. After that, either of us may go to a state or federal court in Pennsylvania. Nothing here takes away rights that the law where you live gives you.`;
}

/** How often care is paid. TODO(yearly): 'year', with its own checkbox words and the typed name (CARE_DECISIONS.yearlyTypedName), once yearly is sold. */
export type CareInterval = 'month';
/**
 * The words beside the checkbox, exactly as the client reads them and as they are stored. `start`: on the Payments page, where Cancel care is. `proposal`: on a proposal,
 * where care is chosen later, so it names where cancelling is.
 */
export const careBox = (version: number, where: 'start' | 'proposal', _interval: CareInterval = 'month') => `I agree to the Care terms (version ${version}). Care renews every month until I cancel; I can cancel any time ${where === 'start' ? 'on this page' : 'on my page, under Payments'}.`;

/** What is known about one client's care, for the {{…}} in the text. */
export interface CareFacts { version: number; /** When the version was published. */ date: string; /** XS to XL, once sizes exist (TODO(sizes)). */ size?: string | null; /** Dollars a month, without tax. */ monthly: number; /** Sales tax a month, in dollars. */ tax?: number; email: string }
const usd = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
export const longDate = (t: string) => new Date(t).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' });
/** The text with one client's facts in it. Yearly is ten months (two months free), before tax. */
export function fillCare(text: string, f: CareFacts, d: CareDecisions = CARE_DECISIONS): string {
  const value: Record<(typeof PLACES)[number], string> = {
    version: String(f.version), date: longDate(f.date), size: f.size || 'the one on your plan page', size_chart_url: SIZE_CHART, reply_time: replyTime(d),
    monthly_price: `${usd(f.monthly)}${plusTax(f.tax)}`, yearly_price: usd(f.monthly * 10), email: f.email || 'your email address',
  };
  return text.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (m, k: string) => (k in value ? value[k as keyof typeof value] : m));
}
/** The text as plain lines, for an email: no **, headings as their words, a link as its words and address. */
export const plainCare = (text: string) => text.replace(/\*\*(.+?)\*\*/g, '$1').replace(/^#{1,3} /gm, '').replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '$1 ($2)');
