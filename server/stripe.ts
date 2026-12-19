import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { toldFor } from '../src/shared/after.js';
import { monthly } from '../src/shared/parts.js';
import type { Plan, Project } from '../src/shared/platform.js';
import { clientWays, laterFor, overTime, SOON, STRIPE_KINDS, taxLine, twoPrices, waysNamed } from '../src/shared/pay.js';
import { careBy, careCents, plusTax, rateFor } from '../src/shared/tax.js';
import { NO_CREDIT } from '../src/site/pricing.js';
import { one, q, tx, type Row } from './db.js';
import { asked, careEnding, careStarted, keepYes, planFacts } from './careterms.js';
import { addMonths, cardFirst, charged, firstCharge, handoverOn, isPromo, monthsLeft, NOTICE_DAYS, promoEnds, promoText, samePromo, yearlyOf, type CarePlan, type CarePromo } from '../src/shared/careflow.js';
import { later } from './later.js';
import { alert } from './letters.js';
import { tellAlex } from './mail.js';
import { dayOf, inDays, named, TZ } from './next.js';
import { syncMoney } from './platform.js';
import { idOf, TODAY } from './shapes.js';
import { CARD_TAX, CARD_TOTAL, GOT, setting, taxOn, TOTAL } from './tax.js';
import { esc, Fail, json, limit, str, tally, who } from './util.js';
import { hosted, onVercel, production } from './host.js';
import { lenders, ways } from './ways.js';

/**
 * Card payments. The only file that knows Stripe: a handful of plain requests, so no package is needed.
 *
 * The rules:
 *   - Cards are typed on Stripe's page, never here. This file sees ids and amounts.
 *   - Amounts come from our database. The browser only says which payment it means, and the payment has to be its own.
 *   - Only a message signed by Stripe marks anything as paid (`webhook`). Coming back from Stripe's page proves nothing.
 *   - Messages can come twice and in any order. A finished checkout is a fact and is taken as it is. For everything that changes
 *     (plans, invoices, refunds, disputes) the message only says "look", and the present state is read from Stripe.
 *   - A live key works on the real site only, and a test key never does. So nothing real is charged while testing, and no pretend payment counts.
 */
export const VERSION = '2026-11-18.endive';
/** What Stripe has to send to https://www.gerz.dev/api/stripe. */
export const EVENTS = ['checkout.session.completed', 'checkout.session.async_payment_succeeded', 'checkout.session.async_payment_failed', 'checkout.session.expired', 'payment_intent.payment_failed', 'invoice.paid', 'invoice.payment_failed', 'customer.subscription.created', 'customer.subscription.updated', 'customer.subscription.deleted', 'charge.refunded', 'refund.failed', 'charge.dispute.created', 'charge.dispute.closed', 'charge.dispute.funds_withdrawn', 'charge.dispute.funds_reinstated'];

/** Its tables are in pay-tables.ts, because the database needs them before anything else is loaded. */
export { STRIPE_SCHEMA } from './pay-tables.js';

/* ---------- Talking to Stripe ---------- */
const key = () => (process.env.STRIPE_SECRET_KEY ?? '').trim(), secret = () => (process.env.STRIPE_WEBHOOK_SECRET ?? '').trim();
const isLive = () => /^[sr]k_live_/.test(key()), isTest = () => /^[sr]k_test_/.test(key());
/** Where real money may move: Vercel's production as before, or a host's production (host.ts: SITE_ENV=production). A preview, a rehearsal and this Mac take only test keys. */
const onSite = () => (onVercel() ? !['preview', 'development'].includes(process.env.VERCEL_ENV ?? '') : production());
/** Whether clients can pay by card here. Without it, everything works as it did before cards existed. */
export const cards = () => !!secret() && (onSite() ? isLive() : isTest());
/** For Alex: what is missing, in words. */
export const cardState = () => cards() ? (isLive() ? 'on' : 'sandbox') : !key() && !secret() ? 'off' : !key() ? 'no-key' : !secret() ? 'no-secret' : isLive() ? 'live-key-here' : isTest() ? 'test-key-there' : 'bad-key';

class StripeFail extends Error { constructor(message: string, public status: number, public code = '') { super(message); } }
/** Tests may put a stand-in here. A live key only ever goes to Stripe. */
const base = () => (isTest() && !hosted() && process.env.STRIPE_URL) || 'https://api.stripe.com';
/** {a: {b: [1]}} becomes a[b][0]=1, which is how Stripe wants it. */
function form(o: Row, at = '', out = new URLSearchParams()) {
  for (const [k, v] of Object.entries(o)) { if (v == null) continue; const name = at ? `${at}[${k}]` : k; if (typeof v === 'object') form(v, name, out); else out.append(name, String(v)); }
  return out;
}
async function stripe(path: string, how?: Row | 'DELETE', once?: string, ms = 12_000): Promise<Row> {
  const del = how === 'DELETE', body = del ? undefined : how as Row | undefined; // Only to end a subscription at once (`portalCards`, prepaid care cancelled before it began).
  const r = await fetch(`${base()}/v1/${path}`, { method: del ? 'DELETE' : body ? 'POST' : 'GET', signal: AbortSignal.timeout(ms), headers: { authorization: `Bearer ${key()}`, 'stripe-version': VERSION, ...(body ? { 'content-type': 'application/x-www-form-urlencoded' } : {}), ...(once ? { 'idempotency-key': once } : {}) }, body: body ? form(body).toString() : undefined })
    .catch((e) => { throw new StripeFail(`No answer: ${e.message}`, 0); });
  const b: any = await r.json().catch(() => null);
  if (!r.ok || !b) throw new StripeFail(str(b?.error?.message, 300) || `Answer ${r.status}`, r.status, str(b?.error?.code, 80) || str(b?.error?.type, 80));
  return b;
}
const gone = (e: unknown) => e instanceof StripeFail && (e.status === 404 || e.code === 'resource_missing');
/** For everything a client clicks: the reason goes into the log, and they read a calm sentence. */
const calmly = async <T>(work: Promise<T>): Promise<T> => work.catch((e) => { if (!(e instanceof StripeFail)) throw e; console.error('stripe:', e.status, e.code, e.message); throw new Fail(502, "The card page didn't open. Nothing was charged. Try again in a moment, or write to us."); });
const ref = (v: any): string | null => (typeof v === 'string' ? v : typeof v?.id === 'string' ? v.id : null);
const time = (s: unknown) => (typeof s === 'number' ? new Date(s * 1000).toISOString() : null);
const usd = (cents: number) => (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: cents % 100 ? 2 : 0 });
const SITE = 'https://www.gerz.dev', WAIT = 'This one was just paid by card. It shows here as paid in a moment.', CHECK = "Your payment went through, but something about it doesn't match. We know about it and will write to you. Please don't pay again.", RUNNING = `('active','trialing','past_due','unpaid','paused')`;
const home = (req: Request) => (hosted() ? SITE : new URL(req.url).origin);

/* ---------- What people see ---------- */
/** Months written down before a card plan ended say nothing about today: whoever paid by hand, then by card, and then stopped, has stopped. */
const BY_HAND = (p: string) => `EXISTS (SELECT 1 FROM payments y WHERE y.project_id = ${p}.id AND y.monthly AND y.stripe_invoice IS NULL AND NOT EXISTS (SELECT 1 FROM plans e WHERE e.project_id = ${p}.id AND e.status = 'canceled' AND COALESCE(e.ended_at, e.seen_at) >= y.created_at))`;
/**
 * The monthly income of one row of `projects`, in dollars and without sales tax: what its subscription takes, or else what the client chose or pays by hand. An offer nobody has answered is no income, and neither is a plan they stopped: nothing more is charged.
 * `now` (Money): what comes in these months, so a care plan on half price (src/shared/careflow.ts) counts half while it lasts: from its coupon until `promo_ends`, and while it waits for its first charge with half price agreed.
 * `cents`: in cents, so a half price of $19 is $9.50, not $9.
 */
export const MONTHLY = (o: { now?: boolean; cents?: boolean } = {}) => {
  const half = o.now ? ` * CASE WHEN what = 'care' AND (promo_ends > ${TODAY} OR (promo_on IS NULL AND status = 'trialing' AND projects.care_promo->>'kind' = 'half')) THEN 0.5 ELSE 1 END` : '';
  return `COALESCE((SELECT ${o.cents ? 'round(' : ''}sum(CASE WHEN ends_at IS NULL THEN (cents - tax_cents)${half} / CASE WHEN every = 'year' THEN 12 ELSE 1 END ELSE 0 END)${o.cents ? ')' : ' / 100'} FROM plans WHERE project_id = projects.id AND status IN ('active','trialing','past_due')), (CASE
  WHEN self_at IS NOT NULL OR phase IN ('paused','ended') OR NOT (phase = 'live' OR COALESCE(live_on <= ${TODAY}, false)) THEN 0 WHEN ${BY_HAND('projects')} THEN monthly
  ${cards() ? '' : `WHEN care THEN monthly WHEN line_at IS NOT NULL THEN ${NO_CREDIT}`} ELSE 0 END)${o.cents ? ' * 100' : ''})`;
};

/** The day up to which care is paid by hand, or owed: one month from each due date, or from the day it was paid if there is none. A month Alex planned for later counts too. */
const COVERED = `(SELECT GREATEST(max((COALESCE(y.due_on, y.paid_on) + interval '1 month')::date) FILTER (WHERE CASE WHEN y.paid_on IS NULL THEN y.due_on <= ${TODAY} ELSE y.dispute IS DISTINCT FROM 'lost' AND y.refunded_cents < ${TOTAL} END), min(y.due_on) FILTER (WHERE y.paid_on IS NULL AND y.due_on > ${TODAY}))::text FROM payments y WHERE y.project_id = p.id AND y.monthly AND y.stripe_invoice IS NULL)`;
/** Midday in New York, in Stripe's seconds. The first charge can only wait if it is at least 48 hours away, says Stripe. */
const noon = (day: string) => Date.parse(`${day}T17:00:00Z`) / 1000, canWait = (day: string | null) => (day && noon(day) > Date.now() / 1000 + 48.5 * 3600 ? day : null);
/** The first charge of care agreed with a proposal: on its day, or a little later when Stripe can't wait that short, never sooner. Null once the day has come: then the first charge is today. */
const agreedWait = (day: string | null) => (!day || day <= dayOf() ? null : canWait(day) ?? new Date(Date.now() + 3 * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }));

/**
 * The monthly plan of each project: nothing before launch, then an offer until the client chooses. Accepting a proposal is no choice.
 * Sales tax on it follows the proposal the client accepted, or else what counts now. A running subscription keeps what it was started with.
 * Without cards the choice is kept here (care, line_at, self_at) and Alex arranges the payment. With cards, only a running subscription counts, or payments by hand.
 */
export async function plansOf(projects: number[]): Promise<Map<number, Plan>> {
  const out = new Map<number, Plan>(), rows = projects.length ? await q(`SELECT p.id::int, p.monthly, (p.phase = 'live' OR (p.live_on <= ${TODAY} AND p.phase NOT IN ('paused','ended'))) AS launched, p.self_at, p.line_at, p.care,
      ${BY_HAND('p')} AS hand, ${COVERED} AS covered, (SELECT CASE WHEN NOT o.credit_line AND o.line_free THEN NULL ELSE NOT o.credit_line AND o.monthly >= ${NO_CREDIT} END FROM proposals o WHERE o.project_id = p.id AND o.status = 'accepted' ORDER BY o.answered_at DESC LIMIT 1) AS bare, COALESCE((SELECT NOT o.credit_line AND o.line_free FROM proposals o WHERE o.project_id = p.id AND o.status = 'accepted' ORDER BY o.answered_at DESC LIMIT 1), false) AS free,
      (SELECT jsonb_build_object('tax', o.tax) FROM proposals o WHERE o.project_id = p.id AND o.status = 'accepted' AND o.monthly > 0 ORDER BY o.answered_at DESC LIMIT 1) AS agreed, (SELECT y.tax_cents FROM payments y WHERE y.project_id = p.id AND y.monthly AND y.stripe_invoice IS NULL ORDER BY y.id DESC LIMIT 1) AS hand_tax, (SELECT y.tax_rate::float8 FROM payments y WHERE y.project_id = p.id AND y.monthly AND y.stripe_invoice IS NULL ORDER BY y.id DESC LIMIT 1) AS hand_rate, h.tax_rate::float8,
      s.status, s.what, s.cents, s.tax_cents, s.renews_at, s.ends_at, s.ended_at, s.failed_at, s.every, p.care_plan, p.care_since::text, p.live_on::text AS live_day, p.care_promo, s.promo_ends::text, (s.created_at AT TIME ZONE '${TZ}')::date::text AS plan_on, s.was, EXISTS (SELECT 1 FROM payments y WHERE y.stripe_plan = s.id AND y.paid_on IS NOT NULL AND y.amount > 0) AS plan_paid,
      (SELECT jsonb_build_object('due', y.due_on::text, 'paid', y.paid_on IS NOT NULL) FROM payments y WHERE y.project_id = p.id AND y.care_for = p.care_since) AS prepaid, EXISTS (SELECT 1 FROM care_consents k WHERE k.project_id = p.id AND k.person_id = p.person_id AND k.via = 'proposal') AS consent,
      (SELECT min(k.at) FROM care_notices k WHERE k.project_id = p.id AND k.kind = 'soon' AND (k.at AT TIME ZONE '${TZ}')::date >= p.care_since) AS soon_at
    FROM projects p JOIN people h ON h.id = p.person_id LEFT JOIN LATERAL (SELECT * FROM plans WHERE project_id = p.id AND status NOT IN ('incomplete','incomplete_expired') ORDER BY status = 'canceled', created_at DESC LIMIT 1) s ON true WHERE p.id = ANY($1::bigint[])`, [projects]) : [], tax = rows.length ? await setting() : null;
  const day = (t: unknown) => (t ? dayOf(t as Date) : null), taxed = (cents: number): Partial<Plan> => (cents ? { tax: cents / 100 } : {});
  for (const r of rows) {
    const { care, line: bare } = monthly({ monthly: r.monthly, credit_line: !r.bare }, NO_CREDIT), line = bare || null, free: Partial<Plan> = r.free ? { free_line: true } : {}, none = { what: 'care' as const, amount: care, line, ...free, renews_on: null, ends_on: null, failed_on: null }, first = cards() && care && !r.line_at ? canWait(r.covered) : undefined, wait = first ? { first_on: first } : {};
    const { rate, hosting } = careBy(tax, r as { tax_rate: number | null }, r.agreed), on = (dollars: number) => careCents(dollars, rate, hosting), extra: Partial<Plan> = rate ? { by: { rate, hosting }, ...(line ? { line_tax: on(line) / 100 } : {}) } : {};
    // A promotion signed with the plan (src/shared/careflow.ts), on Monthly only, for a card plan started for this yes, while it lasts (`promoNow`).
    const promo: CarePromo | null = r.care_plan === 'month' && r.care_since && isPromo(r.care_promo) ? r.care_promo : null;
    // The day care agreed with the proposal begins, with its first charge (see below); also for a promotion while the card plan runs, and to tell a plan that ended before it.
    const live = r.launched ? r.live_day ?? dayOf() : null, due0 = r.care_since && charged(r.care_plan) ? firstCharge(r.care_since, live) : null, notice0 = due0 && inDays(NOTICE_DAYS, r.soon_at ?? new Date()), start = due0 && notice0 && notice0 > due0 ? notice0 : due0;
    if (r.status && r.status !== 'canceled') out.set(r.id, { state: ['past_due', 'unpaid'].includes(r.status) ? 'late' : r.ends_at ? 'ending' : 'active', what: r.what, amount: (r.cents - r.tax_cents) / 100, line, ...free, renews_on: day(r.renews_at), ends_on: day(r.ends_at), failed_on: day(r.failed_at), ...(r.status === 'trialing' ? { first_on: day(r.renews_at) } : {}), ...(r.every === 'year' ? { every: 'year' as const } : {}), ...taxed(r.tax_cents), ...extra, ...promoNow(promo && r.what === 'care' && r.plan_on >= r.care_since ? promo : null, r, start) });
    // A plan that ended before this yes says nothing about it, and neither does one started for it that ended while it still waited for its first charge and was never charged
    // (prepaid cancelled with the card in, ended at once): then "Keep care" and the guards on starting a plan still see what was agreed. One that ran, or ended on its first day, says what happened.
    else if (r.care_plan && r.care_since && (!r.status || (r.status === 'canceled' && !!r.ended_at && (day(r.ended_at)! < r.care_since || (r.plan_on >= r.care_since && r.was === 'trialing' && !r.plan_paid && !!r.renews_at && day(r.ended_at)! < day(r.renews_at)!))))) {
      // Care agreed with the proposal (src/shared/careflow.ts), shown from the yes on, before launch too. Nothing is charged before the site is live, and only by the card plan the client starts:
      // its first charge is the later of 30 days after the yes or a week after launch. Without care, or cancelled before it began, `starts` is the day of the handover.
      // The first charge also comes at least NOTICE_DAYS after the reminder (careflow.ts), or from today while it hasn't gone out: a launch day written in the past, or a missed check,
      // never brings the charge closer than a week after the email that announces it.
      const off = r.care_plan === 'none' || !!r.self_at, plan: CarePlan = off ? 'none' : r.care_plan;
      const at = off ? handoverOn(r.care_since, live) : start;
      // Prepaid: the months are one payment on `at`, and the card plan's first charge is when they end (careflow.ts `cardFirst`). Half price: the first charge is half, as agreed.
      const deal = off ? null : promo, ends = deal && at ? promoEnds(at, deal) : null, pre = deal?.kind === 'prepaid' ? { due: r.prepaid?.due ?? at, paid: !!r.prepaid?.paid } : {};
      out.set(r.id, { ...none, amount: r.care_plan === 'none' ? 0 : care, state: off ? 'self' : 'offer', agreed: { plan, since: r.care_since, starts: at, consent: !!r.consent }, ...(!off && live && cards() ? { first_on: agreedWait(cardFirst(at, deal)) } : {}), ...(r.care_plan === 'none' ? {} : taxed(on(care))), ...extra, ...(deal ? { promo: { ...deal, ends, left: deal.months, ...pre } } : {}) });
    }
    else if (!r.launched) continue;
    else if (!r.self_at && (r.hand || (!cards() && r.care))) out.set(r.id, { ...none, ...(first !== undefined ? { first_on: first } : {}), amount: r.monthly, state: 'hand', ...taxed(r.hand_tax ?? on(r.monthly)), ...extra, ...(r.hand_tax ? { by: { rate: r.hand_rate, hosting } } : {}) });
    else if (!r.self_at && !cards() && r.line_at) out.set(r.id, { ...none, what: 'line', amount: NO_CREDIT, state: 'hand', ...taxed(on(NO_CREDIT)) });
    else if (care || line || r.status) out.set(r.id, { ...none, ...wait, state: r.status && !r.self_at ? 'ended' : r.self_at ? 'self' : 'offer', ends_on: day(r.ended_at), ...taxed(on(care)), ...extra });
  }
  return out;
}
/**
 * The promotion of a running card plan, while it lasts (src/shared/careflow.ts). Half price: from the day its coupon went on (`promo_ends`), or while the plan waits for its first charge,
 * the months from that charge; over once its end has come, or when the coupon never went on and nothing waits any more. Prepaid: while the card plan waits for its first charge,
 * which is when the prepaid months end, with the one payment's day and whether it is in.
 */
function promoNow(p: CarePromo | null, r: Row, start: string | null): Pick<Plan, 'promo'> {
  if (!p) return {};
  const today = dayOf(), first = r.status === 'trialing' && r.renews_at ? dayOf(r.renews_at as Date) : null, next = first ?? (r.renews_at ? dayOf(r.renews_at as Date) : null);
  if (p.kind === 'half') {
    const ends: string | null = r.promo_ends ?? (first ? promoEnds(first, p) : null);
    return ends && ends > today ? { promo: { ...p, ends, left: monthsLeft(next, ends, p) } } : {};
  }
  if (!first || first <= today) return {};
  const due: string = r.prepaid?.due ?? start ?? addMonths(first, -p.months); // The payment's day, or the day care begins while it isn't made yet (careflow.ts prepaidDue makes it).
  let left = 0; for (let k = 1; k <= p.months; k++) if (addMonths(due, k) > today) left++;
  return { promo: { ...p, ends: first, left, due, paid: !!r.prepaid?.paid } };
}
/** What a project costs after launch, as long as its first payment is open and no proposal has said it. */
async function unsaid(project: number): Promise<string | undefined> {
  const p = await one(`SELECT p.name, p.kind, p.summary, p.monthly, h.tax_rate::float8 FROM projects p JOIN people h ON h.id = p.person_id WHERE p.id = $1 AND p.phase IN ('planning','design','building','review') AND p.live_on IS NULL AND NOT EXISTS (SELECT 1 FROM proposals WHERE project_id = p.id AND status = 'accepted')
    AND EXISTS (SELECT 1 FROM payments WHERE project_id = p.id AND NOT monthly) AND NOT EXISTS (SELECT 1 FROM payments WHERE project_id = p.id AND NOT monthly AND paid_on IS NOT NULL)`, [project]);
  return p && toldFor(p as Pick<Project, 'name' | 'kind' | 'summary' | 'monthly'>, rateFor(await taxOn(), p as { tax_rate: number | null }, 'care') > 0);
}
/** Adds the monthly choice to a client's page, and whether they can pay by card. `look`: Alex only looks at it from the admin (portal.ts asClient), so nothing is asked, saved or sent (`confirming`). */
export async function withCards<T extends Row>(h: T, look = false): Promise<T> {
  const plans = await plansOf(h.projects.map((p: Row) => p.id)), wait = await confirming(h.projects.flatMap((p: Row) => p.payments.filter((y: Row) => !y.paid_on).map((y: Row) => y.id)), look);
  const l = cards() ? await lenders() : null, on = l && Object.values(l).some(Boolean) ? Object.fromEntries(Object.entries(l).filter(([, v]) => v)) : null;
  return { ...h, ...(cards() ? { cards: true, ...(on ? { later: on } : {}) } : {}), projects: await Promise.all(h.projects.map(async (p: Row) => { const plan = plans.get(p.id) ?? null, costs = await unsaid(p.id); return { ...p, plan, ...(costs ? { costs } : {}), ...(wait.size ? { payments: p.payments.map((y: Row) => (wait.has(y.id) ? { ...y, confirming: true, ...(wait.get(y.id) === 'check' ? { check: true } : {}) } : y)) } : {}), care: !!plan && plan.what === 'care' && ['active', 'late', 'ending', 'hand'].includes(plan.state) }; })) };
}

/* ---------- Opening Stripe's pages ---------- */
interface Due { target: string; what: 'pay' | 'care' | 'line'; /** With the tax. */ cents: number; /** With two prices: the lower one, which we keep, and its tax. `cents` is then the card price, and `tax` the tax on the card line. */ kept?: number; keptTax?: number; /** The other ways to pay that are set up, by name. None: Stripe's page shows only the card price. */ others?: string; name: string; tax?: { cents: number; rate: number; /** Dollars of a month of care that are hosting, which isn't taxed. */ hosting?: number; /** The name of the tax line, when it isn't "Sales tax (6%)" (src/shared/pay.ts `taxLine`). */ line?: string }; payment: number | null; project: number; person: { id: number; /** None for somebody who only wrote on WhatsApp. Then Stripe's page asks for it. */ email: string | null; name: string | null }; via: 'portal' | 'link'; ok: string; no: string; /** For a plan: the day of the first charge, when that isn't today. `hand`: they paid another way until now. */ first?: string | null; hand?: boolean; /** Pay over time on Stripe's page too, for a single payment (src/shared/pay.ts `laterFor`). Empty or missing: card only. */ later?: string[]; /** Their yes to the Care terms (care_consents), so Stripe's records name it. */ consent?: number | null; /** A plan charged every year (src/shared/careflow.ts). */ every?: 'year'; /** Care agreed with the proposal: its first charge was agreed there, so held payments (`pay_soon`) don't hold adding the card, as long as nothing is charged today. */ agreed?: boolean;
  /** Half price charged from today (no days before the first charge): its coupon goes on with Stripe's page, so it counts from the first charge exactly (`halfPrice` for the others). */ coupon?: string; /** The promotion, said on Stripe's page in place of the plain first charge. */ promoSay?: string }
async function customer(p: Due['person']): Promise<string> {
  const live = isLive(), old = await one(`SELECT id, email FROM stripe_customers WHERE person_id = $1 AND live = $2`, [p.id, live]), mail = p.email ?? '', about = { email: p.email ?? undefined, name: p.name ?? undefined, metadata: { person_id: p.id } };
  if (old?.email === mail) return old.id;
  let id = old?.id as string | undefined;
  if (id) await stripe(`customers/${id}`, about); // Receipts go to the address they use now.
  else id = (await stripe('customers', about, `gerz-person-${hash(JSON.stringify(about))}`)).id as string;
  return (await one(`INSERT INTO stripe_customers (person_id, live, id, email) VALUES ($1,$2,$3,$4) ON CONFLICT (person_id, live) DO UPDATE SET email = EXCLUDED.email RETURNING id`, [p.id, live, id, mail]))!.id;
}
const hash = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 40);
/**
 * Whether money is on its way on this checkout page: it is complete, or its payment is being taken right now (a bank asking for a code, a card still processing).
 * Then no other page may open for the same payment, and the client reads "Confirming your payment" instead of a Pay button (`confirming`).
 */
const busy = (s: Row | null | undefined) => !!s && (s.status === 'complete' || ['processing', 'requires_capture', 'succeeded'].includes(s.payment_intent?.status));
/** A checkout page as Stripe has it now, with its payment, so `busy` can tell. */
const sessionOf = (id: string, ms?: number) => stripe(`checkout/sessions/${id}?expand[]=payment_intent`, undefined, undefined, ms);
/** Where the old checkout page of this payment stands. Only one is ever open, so nobody can pay twice in two tabs. A payment being taken there counts as complete. */
async function close(old: Row): Promise<'closed' | 'complete'> {
  let s = await sessionOf(old.id).catch((e) => { if (gone(e)) return { status: 'expired' } as Row; throw e; });
  if (busy(s)) return 'complete';
  if (s.status === 'open') s = await stripe(`checkout/sessions/${old.id}/expire`, {}).catch(() => stripe(`checkout/sessions/${old.id}`)); // It can be paid in this very second. Then closing fails, and asking again says so.
  if (s.status === 'complete') return 'complete';
  if (s.status === 'open') throw new StripeFail('An old checkout page could not be closed', 0);
  await q(`UPDATE checkouts SET status = 'closed' WHERE id = $1 AND status = 'open'`, [old.id]);
  return 'closed';
}
async function checkout(d: Due): Promise<string> {
  // Pay over time only ever for a single payment: a monthly plan stays by card, whatever is asked (Affirm has no subscriptions, and care is a card's).
  const kinds = d.what === 'pay' ? (d.later ?? []).filter((k) => k in STRIPE_KINDS && k !== 'card') : [];
  const old = await one(`SELECT *, first_on::text FROM checkouts WHERE target = $1 AND status = 'open'`, [d.target]), first = d.first ?? null;
  // Money arrived for this payment that didn't match it (`finished`), and Alex hasn't refunded it: a new page would take it a second time.
  if (d.what === 'pay' && (await one(`SELECT 1 FROM checkouts WHERE target = $1 AND status = 'odd'`, [d.target]))) throw new Fail(409, CHECK);
  if (old) {
    // Stripe said it is paid, and only its message is missing: never a second page, from a second tap, tab or device.
    if (old.waiting_since) throw new Fail(409, WAIT);
    const same = old.cents === d.cents && old.first_on === first && old.via === d.via && old.what === d.what && (old.later ?? '') === kinds.join(','), s = same ? await sessionOf(old.id).catch((e) => { if (gone(e)) return null; throw e; }) : null;
    if (busy(s)) { await q(`UPDATE checkouts SET waiting_since = now() WHERE id = $1 AND waiting_since IS NULL`, [old.id]); throw new Fail(409, WAIT); }
    if (s?.status === 'open' && s.url) return s.url; // The same page again: one page can only be paid once.
    if (s?.status === 'complete' || (await close(old)) === 'complete') throw new Fail(409, WAIT);
  }
  const once = d.what === 'pay', two = once && !!d.kept && d.kept !== d.cents && !!d.others, metadata = { target: d.target, project_id: d.project, what: d.what, ...(d.hand ? { hand: 1 } : {}), ...(d.promoSay || d.coupon ? { agreed_promo: 1 } : {}), ...(d.consent ? { care_consent: d.consent } : {}), ...(once ? { payment_id: d.payment } : {}), ...(d.tax ? { tax_cents: d.tax.cents, total_cents: d.cents } : {}), ...(two ? { kept_cents: d.kept } : {}) };
  // The tax is a line of its own. Care is one line with no hosting in it (src/shared/tax.ts `TAX`); only a plan whose proposal, accepted before December 18, 2026, fixed some of care
  // as untaxed hosting still states that part by itself, because Pennsylvania taxes hosting unless it is stated by itself, and its tax was counted without it.
  const hosting = (d.tax?.hosting ?? 0) * 100, row = (name: string, cents: number) => ({ quantity: 1, price_data: { currency: 'usd', unit_amount: cents, product_data: { name }, ...(once ? {} : { recurring: { interval: d.every ?? 'month' } }) } });
  const body = {
    mode: once ? 'payment' : 'subscription', customer: await customer(d.person), client_reference_id: d.target, success_url: d.ok, cancel_url: d.no, metadata,
    allowed_payment_method_types: ['card', ...kinds], wallet_options: { link: { display: 'never' } }, adaptive_pricing: { enabled: false }, // Dollars, at once, and what we asked for. Link would bring bank payments and Klarna along.
    line_items: [row(hosting ? `${d.name} (updates, backups, small changes)` : two ? `${d.name.slice(0, 180)}, card price` : d.name, d.cents - (d.tax?.cents ?? 0) - hosting), ...(hosting ? [row('Hosting', hosting)] : []), ...(d.tax ? [row(d.tax.line ?? `Sales tax (${d.tax.rate}%)`, d.tax.cents)] : [])],
    ...(d.coupon && !once ? { discounts: [{ coupon: d.coupon }] } : {}),
    ...(once ? { payment_intent_data: { metadata, description: two ? `${d.name.slice(0, 180)}, card price` : d.name, ...(d.person.email ? { receipt_email: d.person.email } : {}) }, ...(two ? { custom_text: { submit: { message: twoPrices(`${usd(d.cents)}${d.tax ? `, with ${usd(d.tax.cents)} sales tax` : ''}`, `${usd(d.kept!)}${d.keptTax ? `, with ${usd(d.keptTax)} sales tax` : ''}`, d.others!) } } } : {}) } : { subscription_data: { metadata, description: d.name, ...(first ? { trial_end: noon(first) } : {}) }, custom_text: { submit: { message: d.agreed ? (d.promoSay ? `${d.promoSay} ` : first ? `Nothing is charged today. The first ${usd(d.cents)} is charged on ${named(first)}, as agreed with your proposal; Stripe calls the days until then a free trial. ` : '') + `This repeats every ${d.every ?? 'month'} until you cancel. You can cancel any time, on your page at gerz.dev, under Payments.` : (first ? `Nothing is charged today. The first ${usd(d.cents)} is charged on ${named(first)}. Stripe calls the days until then a free trial. They belong to the month you already have with me. ` : '') + 'This repeats every month until you stop it. You can stop any month, on your page at gerz.dev, under Payments.' } } }),
  };
  // Two quick clicks send the same key and get the same page. The number of earlier pages is part of it, so a closed one never comes back.
  const n = (await one(`SELECT count(*)::int AS n FROM checkouts WHERE target = $1`, [d.target]))!.n, s = await stripe('checkout/sessions', body, `gerz-${hash(`${n}:${Math.floor(Date.now() / 300_000)}:${JSON.stringify(body)}`)}`);
  const kept = await one(`INSERT INTO checkouts (id, target, what, payment_id, project_id, cents, url, via, first_on, later) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT DO NOTHING RETURNING id`, [s.id, d.target, d.what, d.payment, d.project, d.cents, s.url, d.via, first, kinds.join(',')]);
  const now = kept ? undefined : await one(`SELECT id, url FROM checkouts WHERE target = $1 AND status = 'open'`, [d.target]);
  if (!kept && !now) throw new StripeFail('The new checkout page was already closed', 0);
  if (now && now.id !== s.id) { await stripe(`checkout/sessions/${s.id}/expire`, {}).catch(() => {}); await soonAfter(d, now); return now.url; }
  await soonAfter(d, { id: s.id });
  return s.url as string;
}
/** Alex may turn on "opens soon" while Stripe makes the page: `beforeSoon` closes only the pages already written down, so a page written down after it is closed here. */
async function soonAfter(d: Due, page: Row): Promise<void> {
  if (d.agreed && d.first) return; // Nothing is charged today, and the first charge was agreed with the proposal.
  if (!(await one(`SELECT pay_soon FROM people WHERE id = $1`, [d.person.id]))?.pay_soon) return;
  if ((await close(page).catch((e) => { console.error('checkout stays open:', e.message); return 'closed'; })) === 'complete') throw new Fail(409, WAIT);
  throw new Fail(409, SOON);
}
/** One open payment, by its number and owner, or by its link. */
const BILL = `SELECT y.id::int, y.label, y.amount, y.tax_cents, y.tax_cents / 100.0::float8 AS tax, y.tax_rate::float8, ${CARD_TOTAL} AS cents, ${CARD_TAX} AS card_tax, ${TOTAL} AS kept, ${GOT} AS got, y.dual AND NOT y.monthly AS dual, h.pay_soon AS soon, y.due_on::text, y.paid_on, y.monthly, y.stripe_invoice, y.stripe_pi, p.id::int AS project_id, p.name AS project, h.id::int AS person, h.email, h.name, NULLIF(btrim(COALESCE(h.company, '')), '') IS NOT NULL AS company FROM payments y JOIN projects p ON p.id = y.project_id JOIN people h ON h.id = p.person_id`;
/**
 * The rate a payment's rate stands for, when it is the rate of a taxed share: a proposal for several projects where only some are taxed (src/shared/tax.ts, `part`)
 * gives its payments 6% of that share as their rate, such as 3%. Stripe's receipt then names 6% and what it is on, never a rate that doesn't exist. Null: the rate is real.
 */
const realRate = async (y: Row): Promise<number | null> => (await one(`SELECT (o.tax->>'rate')::float8 AS rate FROM proposals o JOIN projects p ON p.id = o.project_id WHERE o.project_id = $1 AND o.person_id = p.person_id AND o.status = 'accepted' AND o.tax ? 'part' AND o.one_time > 0
  AND abs((o.tax->>'rate')::numeric * (o.tax->>'part')::numeric / o.one_time - $2::numeric) < 0.000001 ORDER BY o.answered_at DESC LIMIT 1`, [y.project_id, y.tax_rate]))?.rate ?? null;
async function payPage(req: Request, y: Row, via: Due['via'], link = ''): Promise<string> {
  if (y.soon && !y.paid_on) throw new Fail(409, SOON); // Alex hasn't opened their payments yet: no card at all, whatever the page shows.
  if (!cards()) throw new Fail(409, "Paying by card isn't possible right now. Write to us, and we'll send you the details.");
  if (y.paid_on) throw new Fail(409, 'This one is already paid. Thank you.');
  if (y.stripe_invoice) { const v = await stripe(`invoices/${y.stripe_invoice}`); if (v.status === 'paid') throw new Fail(409, WAIT); if (!v.hosted_invoice_url) throw new StripeFail('The invoice has no page', 0); return v.hosted_invoice_url as string; }
  if (!(y.amount > 0)) throw new Fail(409, 'There is nothing to pay here.');
  if (y.monthly && !(y.due_on <= dayOf())) await beforePrice(y.project_id).catch((e) => { throw e.status === 409 ? new Fail(409, 'Your monthly plan by card started a moment ago. Reload the page to see it.') : new StripeFail(e.message, 0); }); // A month ahead and a plan that begins with it must not both be open.
  const at = home(req), back = via === 'link' ? `${at}/api/pay/${link}` : `${at}/portal#payments`;
  const others = y.dual ? clientWays(waysNamed(await ways())) : '', kinds = y.monthly || y.company ? [] : laterFor(await lenders(), y.cents, !!y.dual && y.kept !== y.cents); // Two prices show whether or not a way is set up under Money (pay.ts `clientWays`), and the lenders don't allow a lower price elsewhere. // Both lenders are for consumers only: nobody who pays as a company is offered them.
  return checkout({ target: `pay:${y.id}`, what: 'pay', cents: y.cents, ...(kinds.length ? { later: kinds } : {}), ...(y.dual ? { kept: y.kept, keptTax: y.tax_cents, others } : {}), ...(y.card_tax ? { tax: { cents: y.card_tax, rate: y.tax_rate, line: taxLine(y.cents - y.card_tax, y.card_tax, y.tax_rate, await realRate(y)) } } : {}), name: `${y.project}: ${y.label}`.slice(0, 200), payment: y.id, project: y.project_id, person: { id: y.person, email: y.email, name: y.name }, via, ok: via === 'link' ? `${back}?back=1` : `${at}/portal#paid/${y.id}`, no: back });
}
/** Open pages for months by hand that haven't begun yet. */
const pagesAhead = (projectId: number) => q(`SELECT c.* FROM checkouts c JOIN payments y ON y.id = c.payment_id WHERE c.project_id = $1 AND c.status = 'open' AND y.monthly AND y.due_on > ${TODAY}`, [projectId]);
/** `agree`: keeps their yes to the Care terms (`careYes`), asked only once the plan can really start, and with the plan as it is charged. */
async function planPage(req: Request, me: Due['person'], p: Row, what: 'care' | 'line', seen: unknown, agree: (plan: Plan) => Promise<number | null> = async () => null): Promise<string> {
  const plan = (await plansOf([p.id])).get(p.id), hand = plan?.state === 'hand', first = what === 'care' ? plan?.first_on ?? null : null;
  if (!cards() || !plan) throw new Fail(409, 'The monthly plan starts once your project is live.');
  if (!['offer', 'self', 'ended'].includes(plan.state) && !(hand && what === 'care' && plan.first_on !== undefined)) throw new Fail(409, 'You already have a monthly plan. Reload the page to see it.');
  if ((first || hand) && seen !== first) throw new Fail(409, 'The day of the first payment has changed. Please look at it again.');
  // Care agreed with the proposal (src/shared/careflow.ts): its price, how often and its first charge were agreed there, with the Care terms, so adding the card asks for nothing more.
  const deal = what === 'care' && plan.state === 'offer' && plan.agreed && charged(plan.agreed.plan) ? plan.agreed : null, year = deal?.plan === 'year';
  if (deal && !deal.starts) throw new Fail(409, 'You add your card once your project is live. Nothing is charged before then.');
  const dollars = what === 'line' ? plan.line : year ? yearlyOf(plan.amount) : plan.amount, cents = year ? (plan.by ? careCents(yearlyOf(plan.amount), plan.by.rate, plan.by.hosting) : 0) : Math.round(((what === 'line' ? plan.line_tax : plan.tax) ?? 0) * 100);
  if (!dollars) throw new Fail(409, 'This plan has no price yet. Write to us, and we will look at it.');
  // The yes with the proposal covers the price and the plan it named, nothing more: a project price raised afterwards (the project form), or another plan, needs a new yes first.
  const yes = deal?.consent ? await one(`SELECT id::int, copy->'plan'->>'monthly' AS monthly, copy->'plan'->>'interval' AS every, copy->'plan'->'promo' AS promo FROM care_consents WHERE project_id = $1 AND person_id = $2 AND via = 'proposal' ORDER BY at DESC, id DESC LIMIT 1`, [p.id, me.id]) : null;
  // The promotion too: the one signed, or none, never another (the project keeps its own copy, careflow.ts).
  if (deal && yes && (!(plan.amount <= Number(yes.monthly)) || (yes.every ?? 'month') !== deal.plan || !samePromo(yes.promo ?? null, isPromo(p.care_promo) && deal.plan === 'month' ? p.care_promo : null))) throw new Fail(409, 'The price of your care is not the one you agreed to with your proposal. Write to us, and we will sort it out before anything is charged.');
  const promo = deal && deal.plan === 'month' && isPromo(p.care_promo) ? p.care_promo : null, full = dollars * 100 + cents, half = Math.round(full / 2);
  // Half price: Stripe counts a coupon's months from the moment it goes on, days before the first charge included (docs.stripe.com/billing/subscriptions/coupons). So it goes on with this page
  // only when the first charge is today; otherwise `halfPrice` puts it on 4 to 21 days before the first charge, so its months are exactly the first ones charged.
  const coupon = promo?.kind === 'half' && !first ? await calmly(halfCoupon(promo.months)) : undefined;
  const promoSay = !promo ? undefined : promo.kind === 'half' ? `${first ? `Nothing is charged today. The first ${usd(half)} is charged on ${named(first)}, as agreed with your proposal; Stripe calls the days until then a free trial.` : `Today: ${usd(half)}.`} Half price for ${promo.months === 1 ? 'the first month' : `the first ${promo.months} months`}, then ${usd(full)} a month.${first ? ` Stripe's summary shows only the full price, because we put the half price on your plan shortly before the first charge: your first ${promo.months === 1 ? 'charge is' : `${promo.months} charges are`} ${usd(half)}, and each receipt shows it.` : ''}`
    : !first ? undefined : `Nothing is charged today. Your ${promo.months === 1 ? 'prepaid month runs' : `${promo.months} prepaid months run`} until ${named(first)}. The first ${usd(full)} by card is charged then, as agreed with your proposal; Stripe calls the days until then a free trial.`;
  const consent = deal?.consent ? yes?.id ?? null : what === 'care' ? await agree(plan) : null;
  for (const c of await pagesAhead(p.id)) if ((await close(c)) === 'complete') throw new Fail(409, WAIT);
  const at = home(req), tax = cents ? { cents, rate: plan.by!.rate, hosting: what === 'line' || dollars <= NO_CREDIT ? 0 : plan.by!.hosting } : undefined;
  return checkout({ target: `plan:${p.id}`, what, cents: dollars * 100 + cents, ...(tax ? { tax } : {}), name: `${p.name}: ${what === 'care' ? (year ? 'care plan, yearly' : 'care plan') : 'without the gerz.dev line'}`.slice(0, 200), payment: null, project: p.id, person: me, via: 'portal', first, hand, consent, ...(year ? { every: 'year' as const } : {}), ...(deal ? { agreed: true } : {}), ...(coupon ? { coupon } : {}), ...(promoSay ? { promoSay } : {}), ok: `${at}/portal#plan/${p.id}`, no: `${at}/portal#payments` });
}
/** Stripe's own page for the card, the invoices and stopping. Its settings are made here, so there is nothing to set up by hand. */
async function cardPage(req: Request, id: string): Promise<string> {
  const name = `stripe_portal_${isLive() ? 'live' : 'test'}_1`, back = `${home(req)}/portal#payments`;
  let conf = (await one(`SELECT value FROM settings WHERE key = $1`, [name]))?.value as string | undefined;
  for (const again of [true, false]) {
    if (!conf) {
      conf = (await stripe('billing_portal/configurations', { default_return_url: `${SITE}/portal`, features: { payment_method_update: { enabled: true }, invoice_history: { enabled: true }, customer_update: { enabled: false }, subscription_update: { enabled: false }, subscription_cancel: { enabled: true, mode: 'at_period_end', proration_behavior: 'none' } } })).id as string;
      await q(`INSERT INTO settings (key, value) VALUES ($1, to_jsonb($2::text)) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [name, conf]);
    }
    try { return (await stripe('billing_portal/sessions', { customer: id, configuration: conf, return_url: back })).url as string; } catch (e) { if (!again || !gone(e)) throw e; conf = undefined; }
  }
  throw new StripeFail('No card page', 0);
}
/** What a page may say after somebody comes back. 'waiting': Stripe has the money, its message isn't here yet. 'check': it arrived, but doesn't match, and Alex knows. */
async function stand(target: string, settled: boolean): Promise<{ state: 'paid' | 'waiting' | 'check' | 'open' }> {
  if (settled) return { state: 'paid' };
  const c = await one(`SELECT *, first_on::text FROM checkouts WHERE target = $1 ORDER BY created_at DESC LIMIT 1`, [target]);
  if (!c || c.status === 'closed' || !cards()) return { state: 'open' };
  if (c.status === 'odd') return { state: 'check' };
  if (!c.waiting_since) {
    if (c.status === 'open' && !busy(await sessionOf(c.id))) return { state: 'open' };
    await q(`UPDATE checkouts SET waiting_since = now() WHERE id = $1 AND waiting_since IS NULL`, [c.id]);
  } else await overdue(c);
  return { state: 'waiting' };
}
/** Stripe's message about a paid page is over a minute late: Alex hears it once, from whichever page notices first, so a client who sees "Confirming" for long is never left alone with it. */
async function overdue(c: Row) {
  // A payment Stripe called "on its way" (`delayed_at`) is not late after a minute: its end may take days. Only after three is it worth a look.
  const late = await one(`UPDATE checkouts SET warned_at = now() WHERE id = $1 AND warned_at IS NULL AND waiting_since < now() - CASE WHEN delayed_at IS NULL THEN interval '1 minute' ELSE interval '3 days' END RETURNING project_id::int, delayed_at IS NOT NULL AS delayed`, [c.id]);
  if (late?.delayed) await tell(late.project_id, 'A payment is still on its way after three days', 'Please check Stripe.', `${usd(c.cents)} was started on Stripe's page, and Stripe said its money is on its way, but not yet whether it arrived. It isn't marked as paid. Look at the payment in Stripe. If Stripe says it succeeded or failed, check under Developers, Webhooks that ${SITE}/api/stripe gets checkout.session.async_payment_succeeded and checkout.session.async_payment_failed, and send that message again.`);
  else if (late) await tell(late.project_id, "A card payment is waiting for Stripe's message", 'Please check Stripe.', `${c.first_on ? `A monthly plan was started on Stripe's page, with the first ${usd(c.cents)} on ${named(c.first_on)}, but Stripe's message about it hasn't arrived here, so the plan doesn't show yet.` : `${usd(c.cents)} was paid on Stripe's page, but Stripe's message about it hasn't arrived here, so it isn't marked as paid.`} Look in Stripe under Developers, Webhooks, whether the messages to ${SITE}/api/stripe go through.`);
}

/**
 * The payments of these whose money is on its way: their checkout page is complete or being paid, and Stripe's message hasn't arrived yet.
 * Their page shows "Confirming your payment" for them instead of a Pay button, on any device, also when they never came back from Stripe's page.
 * Only pages that are still open are asked about, a few seconds at most; if Stripe doesn't answer, the button stays, and a tap on it still asks Stripe first (`checkout`).
 * `look`: Alex looks at the client's page from the admin. Then only what is already known here counts: Stripe isn't asked, nothing is saved, and the late-message email waits for the client's own page.
 */
export async function confirming(ids: number[], look = false): Promise<Map<number, 'wait' | 'check'>> {
  const out = new Map<number, 'wait' | 'check'>();
  if (!ids.length || !cards()) return out;
  const open = await q(`SELECT c.id, c.payment_id::int AS pay, c.waiting_since, c.status, c.cents, c.first_on::text FROM checkouts c JOIN payments y ON y.id = c.payment_id WHERE c.payment_id = ANY($1::bigint[]) AND c.what = 'pay' AND c.status IN ('open','odd') AND y.paid_on IS NULL`, [ids]);
  for (const c of open) if (c.status === 'odd') out.set(c.pay, 'check'); // Paid, but not what it should be: Alex looks at it, and no Pay button takes it twice (`checkout`).
  await Promise.all(open.filter((c) => c.status === 'open' && !out.has(c.pay)).map(async (c) => {
    if (c.waiting_since) { out.set(c.pay, 'wait'); if (!look) await overdue(c); return; }
    if (look) return; // Just looking: no question to Stripe, no count of questions, nothing saved.
    // Stripe is asked a few times a minute per page at most, however often the page loads. Past that the button stays, and a tap still asks Stripe first.
    if ((await tally(`ask:${c.id}`, 60)) > 6) return;
    const s = await sessionOf(c.id, 4000).catch((e) => { console.error('stripe:', e.status, e.message); return null; });
    if (!busy(s)) return;
    out.set(c.pay, 'wait'); await q(`UPDATE checkouts SET waiting_since = now() WHERE id = $1 AND waiting_since IS NULL`, [c.id]);
  }));
  return out;
}

/* ---------- Routes for a signed-in client ---------- */
type Me = { id: number; email: string; name: string | null };
const mine = (me: Me, id: number) => one(`${BILL} WHERE y.id = $1 AND p.person_id = $2`, [id, me.id]);
const project = (me: Me, id: number) => one(`SELECT p.id::int, p.name, p.monthly, to_jsonb(p)->>'care_size' AS care_size, p.care_plan, p.care_since::text, p.live_on::text, p.care_promo FROM projects p WHERE p.id = $1 AND p.person_id = $2`, [id, me.id]);
/** Their yes to the Care terms on their screen, kept, before care starts (careterms.ts). Null while no Care terms are published. */
const careYes = async (me: Me, p: Row, plan: Plan | undefined, b: Row) => { const copy = await asked(planFacts(me.email, plan, p as { monthly: number }), b); return copy ? keepYes(me, p.id, copy) : null; };
/** Under portal/. Every query names the client, so somebody else's payment is simply not there. Null for anything that isn't one of these. */
export async function portalCards(req: Request, me: Me, path: string, b: Row): Promise<Response | null> {
  const [a, n, more] = path.split('/'), id = idOf(n), post = req.method === 'POST';
  if (!id || more !== undefined || !['pay', 'plan', 'card', 'receipt'].includes(a)) return null;
  if (a === 'pay' || a === 'receipt') {
    const y = await mine(me, id);
    if (!y) return null;
    if (a === 'receipt') return post ? null : receipt(req, y);
    if (!post) return json(await calmly(stand(`pay:${id}`, !!y.paid_on)));
    await limit(`pay:${me.id}`, 40, 3600);
    return json({ url: await calmly(payPage(req, y, 'portal')) });
  }
  const p = await project(me, id);
  if (!p) return null;
  if (a === 'card') {
    const c = post && cards() ? await one(`SELECT id FROM stripe_customers WHERE person_id = $1 AND live = $2`, [me.id, isLive()]) : undefined;
    if (!c) return null;
    await limit(`pay:${me.id}`, 40, 3600);
    return json({ url: await calmly(cardPage(req, c.id)) });
  }
  if (!post) return json(await calmly(stand(`plan:${id}`, ['active', 'late', 'ending'].includes((await plansOf([id])).get(id)?.state ?? ''))));
  const plan = (await plansOf([id])).get(id), who = me.name || me.email;
  // Care agreed with the proposal, before a card plan runs: Cancel care is running it themselves (the handover follows), and Keep care takes that back.
  if (plan?.agreed && plan.state === 'offer' && b.choice === 'cancel') b = { ...b, choice: 'self' };
  if (plan?.agreed && plan.state === 'self' && b.choice === 'keep' && charged(p.care_plan) && !((plan.agreed.starts ?? '9999') <= dayOf())) { // Until the handover; after it, care starts like any other, with the box.
    const back = await one(`UPDATE projects SET self_at = NULL WHERE id = $1 AND person_id = $2 AND self_at IS NOT NULL RETURNING id`, [id, me.id]);
    if (back) { await syncMoney(me.id); await tell(id, `${who} keeps care after all: ${p.name}`, 'They changed their mind.', 'The care agreed with the proposal goes on as agreed. No handover.'); await (await import('./careflow.js')).careReminders(id).catch((e) => console.error('care again:', e?.message)); } // A prepaid payment comes back with it.
    return json({ ok: true });
  }
  // Care agreed with the proposal never starts before the site is live, and after Cancel care, until the handover, only "Keep care" brings it back, with its first charge as agreed.
  // Without this, a direct call could start a card plan charged today: before launch, or inside the included days.
  if (b.choice === 'care' && plan?.agreed && (!plan.agreed.starts || (plan.state === 'self' && charged(p.care_plan) && plan.agreed.starts > dayOf())))
    throw new Fail(409, plan.agreed.starts ? 'Your care goes on as agreed with "Keep care" on this page. Nothing is charged before the day it starts.' : 'Care starts once your project is live. Nothing is charged before then.');
  if (b.choice === 'self') {
    if (!plan || !['offer', 'ended', 'self', 'hand'].includes(plan.state)) throw new Fail(409, plan ? 'You have a monthly plan. You can stop it under "Change the card or stop".' : 'You can choose this once your project is live.');
    const had = plan.state === 'hand';
    if (had) await closeAhead(id);
    // A card page for the plan that is still open is closed first, so it can't start care after this. One just completed (Stripe's message is on its way) would start care
    // right after this cancel, unseen: then they cancel once it shows. When Stripe can't be asked, cancelling still works.
    const page = cards() ? await one(`SELECT id, waiting_since FROM checkouts WHERE target = $1 AND status = 'open'`, [`plan:${id}`]) : undefined;
    if (page && (page.waiting_since || (await close(page).catch((e) => { console.error('plan page stays open:', e.message); return 'closed'; })) === 'complete')) throw new Fail(409, 'Your card was just added, and your care plan shows here in a moment. Then cancel it here: nothing is charged before its first day.');
    // Care agreed with prepaid months that hadn't begun: their open payment goes too (its open card page first). One already paid stays, and Alex hears it.
    const prepaid = plan.agreed && p.care_since ? await one(`SELECT id::int, paid_on IS NOT NULL AS paid, label, amount FROM payments WHERE project_id = $1 AND care_for = $2::date`, [id, p.care_since]) : undefined;
    if (prepaid && !prepaid.paid && cards()) { const c = await one(`SELECT id FROM checkouts WHERE target = $1 AND status = 'open'`, [`pay:${prepaid.id}`]); if (c && (await close(c).catch(() => 'complete')) === 'complete') throw new Fail(409, 'Your prepaid care was just paid, and it shows here in a moment. Then cancel here, and we refund it.'); }
    const { fresh, rest } = await tx(async () => {
      const fresh = await one(`UPDATE projects SET self_at = now(), care = false, line_at = NULL WHERE id = $1 AND person_id = $2 AND self_at IS NULL RETURNING id`, [id, me.id]);
      if (fresh && prepaid && !prepaid.paid) await q(`DELETE FROM payments WHERE id = $1 AND paid_on IS NULL AND stripe_pi IS NULL`, [prepaid.id]);
      await syncMoney(me.id);
      return { fresh, rest: fresh && had ? await dropAhead(id) : '' };
    });
    if (fresh && plan.agreed) { const on = handoverOn(plan.agreed.since, p.live_on); await tell(id, `${who} cancelled care before it began: ${p.name}`, 'They cancelled the care agreed with the proposal.', `${prepaid?.paid ? `They had already paid "${prepaid.label}" ($${prepaid.amount}): refund it in Stripe, or by the way they paid, since care never began.` : 'Nothing was charged.'} The first 30 days stay included. Hand over ${on ? `on ${named(on)}` : 'at launch, or 30 days after the yes if that is later'}: accounts, addresses and the instructions.`); return json({ ok: true }); }
    if (fresh) await tell(id, had ? `${who} stops the monthly plan: ${p.name}` : `${who} runs it themselves: ${p.name}`, 'They run it themselves.', `${had ? `They stopped the monthly plan. The month they paid for still counts.${rest}` : 'No monthly plan.'}${plan.what === 'line' ? ' They paid only to leave out the gerz.dev line (a plan from before December 18, 2026) and asked for it back: put the line back on their site.' : plan.line || plan.free_line ? ' They had asked to leave out the gerz.dev line. Without care the site is theirs, so it stays out, and nothing is charged for it.' : ''}${plan.what === 'line' ? '' : ' Hand over what they need: accounts, addresses and the instructions.'}`);
    return json({ ok: true });
  }
  // Cancel care: one click and a confirm step on their page (src/portal/CareTerms.tsx). It runs to the end of the paid month, then the handover; Stripe isn't asked to refund anything.
  if (b.choice === 'cancel' || b.choice === 'keep') {
    const stop = b.choice === 'cancel', run = cards() ? await one(`SELECT id FROM plans WHERE project_id = $1 AND what = 'care' AND status IN ${RUNNING} ORDER BY created_at DESC LIMIT 1`, [id]) : undefined;
    if (!run || !plan || plan.what !== 'care' || !['active', 'late', 'ending'].includes(plan.state)) throw new Fail(409, stop ? 'There is no care by card to cancel here. Reload the page to see what is new, or write to us.' : 'There is nothing to keep here. Reload the page to see what is new.');
    if (stop === !!plan.ends_on) return json({ ok: true }); // Already as they want it, from another tab or a second tap.
    await limit(`pay:${me.id}`, 40, 3600);
    // Prepaid months not paid, and care not begun (the card is in, its first charge months away): cancelling at the period's end would run care through the prepaid months
    // unpaid. So it ends now, nothing charged (no invoice, no proration), the open payment goes, and the handover follows as with any care cancelled before it began.
    const pre = stop && plan.promo?.kind === 'prepaid' && !plan.promo.paid && !!plan.promo.due && plan.promo.due > dayOf() && p.care_since ? await one(`SELECT id::int FROM payments WHERE project_id = $1 AND care_for = $2::date AND paid_on IS NULL AND stripe_pi IS NULL`, [id, p.care_since]) : undefined;
    if (pre) {
      const c = await one(`SELECT id FROM checkouts WHERE target = $1 AND status = 'open'`, [`pay:${pre.id}`]);
      if (c && (await close(c).catch(() => 'complete')) === 'complete') throw new Fail(409, 'Your prepaid care was just paid, and it shows here in a moment. Then cancel here: care runs to the end of the months you paid for.');
      await stripe(`subscriptions/${encodeURIComponent(run.id)}`, 'DELETE').catch((e) => { console.error('stripe:', e?.status, e?.message); throw new Fail(502, `Stripe didn't answer, so nothing changed yet. Try again in a moment, or write to alex@gerz.dev.`); });
      await tx(async () => { await q(`DELETE FROM payments WHERE id = $1 AND paid_on IS NULL AND stripe_pi IS NULL`, [pre.id]); await q(`UPDATE projects SET self_at = now(), care = false, line_at = NULL WHERE id = $1 AND person_id = $2`, [id, me.id]); });
      await subscription(run.id).catch((e) => console.error('plan not read again:', e?.message));
      await careEnding(id, new Date().toISOString()).catch((e) => console.error('care ending email:', e?.message)); // Their own email with the end date, as for any Cancel care.
      const on = handoverOn(p.care_since, p.live_on);
      await tell(id, `${who} cancelled care before it began: ${p.name}`, 'They cancelled the care agreed with the proposal.', `Their card plan ended at once and the prepaid payment was taken off their page. Nothing was charged. The first 30 days stay included. Hand over ${on ? `on ${named(on)}` : 'at launch, or 30 days after the yes if that is later'}: accounts, addresses and the instructions.`);
      return json({ ok: true });
    }
    // Stripe refuses a plan that has just ended (Keep care on the last day, before its message is here): read it again, so the page says that and not "didn't answer".
    await stripe(`subscriptions/${encodeURIComponent(run.id)}`, { cancel_at_period_end: stop }).catch(async (e) => {
      if (!(e instanceof StripeFail)) throw e; console.error('stripe:', e.status, e.code, e.message);
      if (e.status >= 400 && e.status < 500 && (await subscription(run.id).catch(() => undefined))?.status === 'canceled') throw new Fail(409, 'Your care has already ended, so there is nothing to change. Reload the page to see what is new, or write to us.');
      throw new Fail(502, `Stripe didn't answer, so nothing changed yet. Try again in a moment, or write to alex@gerz.dev.`);
    });
    await subscription(run.id).catch((e) => console.error('plan not read again:', e?.message)); // Stripe's own message says the same a moment later.
    return json({ ok: true });
  }
  if (b.choice !== 'care' && b.choice !== 'line') throw new Fail(400, 'Choose one of the two.');
  // The line alone is no plan any more (Alex, December 18, 2026): it costs something only on top of care. Plans for it from before keep running.
  if (b.choice === 'line') throw new Fail(409, "Without care, leaving out the gerz.dev line costs nothing. The site is yours: tell us, and we'll take it off, or take it off yourself.");
  if (!cards()) {
    // Nothing is charged here. The client says what they want, and Alex arranges the rest.
    if (!plan) throw new Fail(409, 'You can choose this once your project is live.');
    if (!['offer', 'self', 'ended'].includes(plan.state)) throw new Fail(409, 'You already have a monthly plan. Reload the page to see it.');
    const dollars = b.choice === 'line' ? plan.line : plan.amount;
    if (!dollars) throw new Fail(409, 'This plan has no price yet. Write to us, and we will look at it.');
    await limit(`plan:${me.id}`, 10, 86_400);
    if (b.choice === 'care') await careYes(me, p, plan, b);
    const fresh = await one(`UPDATE projects SET care = $3, line_at = CASE WHEN $3 THEN NULL ELSE now() END, self_at = NULL WHERE id = $1 AND person_id = $2 AND (self_at IS NOT NULL OR (NOT care AND line_at IS NULL)) RETURNING id`, [id, me.id, b.choice === 'care']);
    await syncMoney(me.id);
    if (fresh) await tell(id, b.choice === 'care' ? `${who} wants you to look after it: ${p.name}` : `${who} wants to leave out the gerz.dev line: ${p.name}`, b.choice === 'care' ? 'They chose the care plan.' : 'They chose to leave out the line.', `${usd(dollars * 100)}${plusTax(b.choice === 'line' ? plan.line_tax : plan.tax)} a month${b.choice === 'care' ? ' for hosting, updates, backups and small changes' : ', and nothing else'}. Nothing was charged. Write to them about how they pay, and add the first payment to the project.`);
    return json({ ok: true });
  }
  // Held payments don't hold the card for care agreed with the proposal, as long as nothing is charged today: its first charge comes weeks later, as agreed.
  if ((await one(`SELECT pay_soon FROM people WHERE id = $1`, [me.id]))?.pay_soon && !(b.choice === 'care' && plan?.state === 'offer' && plan.agreed && charged(plan.agreed.plan) && plan.first_on)) throw new Fail(409, SOON);
  await limit(`pay:${me.id}`, 40, 3600);
  return json({ url: await calmly(planPage(req, me, p, b.choice, b.first_on ?? null, (now) => careYes(me, p, now, b))) });
}
/** Links to receipts run out after 30 days, so a fresh one is fetched each time. */
async function receipt(req: Request, y: Row): Promise<Response> {
  const c = y.stripe_pi && cards() ? await stripe(`payment_intents/${y.stripe_pi}?expand[]=latest_charge`).catch((e) => { console.error('receipt:', e.message); return null; }) : null, url = c?.latest_charge?.receipt_url;
  return away(/^https:\/\//.test(url ?? '') || (isTest() && url) ? url : `${home(req)}/portal#payments`);
}
const away = (url: string) => new Response(null, { status: 303, headers: { location: url, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });

/* ---------- Open routes: Stripe's messages, and payment links ---------- */
/** api/stripe and api/pay/<link>. */
export async function openCards(req: Request, path: string, url: URL): Promise<Response> {
  if (path === 'stripe' && req.method === 'POST') return webhook(req);
  const link = path.match(/^pay\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/)?.[1];
  // A link cut off in an email gets the same page as an unknown one when a browser opens it. Code that asks for JSON still gets JSON.
  if (!link) { if (path.startsWith('pay/') && req.method === 'GET' && /text\/html/.test(req.headers.get('accept') ?? '')) return goneLink(); throw new Fail(404, 'Not found.'); }
  await limit(`paylink:${who(req)}`, 200, 3600);
  const y = await one(`${BILL} WHERE y.link = $1::uuid`, [link]);
  if (!y) return goneLink();
  if (req.method === 'POST') { try { return away(await calmly(payPage(req, y, 'link', link))); } catch (e) { if (!(e instanceof Fail)) throw e; return paper(e.status === 409 ? e.message : 'One moment.', e.status === 409 ? (y.email ? '<p class="more"><a href="/login">Open your page</a></p>' : '') : `<p>${esc(e.message)}</p><p><a href="/api/pay/${link}">Try again</a></p>`, e.status); } }
  const page = y.email ? '<p class="more"><a href="/login">Open your page</a></p>' : '', others = clientWays(waysNamed(await ways())), dual = y.dual && y.cents !== y.kept, two = dual, card = dual && (!y.paid_on || y.got === y.cents), lower = y.tax_cents ? `${usd(y.amount * 100)} and ${usd(y.tax_cents)} sales tax` : '', bill = `<p class="for">${esc(y.project)}</p><p>${esc(y.label)}</p>${!y.tax_cents ? '' : card ? `<p>${usd(y.cents - y.card_tax)} and ${usd(y.card_tax)} sales tax, by card</p>` : `<p>${lower}</p>`}`, sum = usd(y.paid_on ? y.got : y.cents);
  // Whoever comes back has most likely just paid. When Stripe doesn't answer, nobody may read that nothing was charged.
  const state = y.paid_on ? 'paid' : url.searchParams.get('back') || (cards() && (await one(`SELECT 1 FROM checkouts WHERE target = $1 AND status IN ('open','odd')`, [`pay:${y.id}`]))) ? await stand(`pay:${y.id}`, false).then((s) => s.state, (e) => { if (!(e instanceof StripeFail)) throw e; console.error('stripe:', e.status, e.message); return 'unknown'; }) : 'open';
  if (state === 'paid') return paper('This is paid. Thank you.', `${bill}<p>${sum}${y.stripe_pi ? '. The receipt is in your email.' : ''}</p>${page}`);
  if (state === 'waiting') return paper('Thank you. One moment.', `${bill}<p>Your ${sum} went through. We're waiting for the confirmation, and this page updates by itself. You don't need to pay again.</p>`, 200, 4);
  if (state === 'unknown') return paper('One moment.', `${bill}<p>We're looking up your payment of ${sum}, and this page updates by itself. If you've just paid, you don't need to pay again.</p>`, 200, 10);
  if (state === 'check') return paper('Thank you. We have to check something.', `${bill}<p>Your payment went through, but something about it doesn't match. We know about it and will write to you. Please don't pay again.</p>`);
  if (y.soon) return paper('Payment opens here soon.', `${bill}<p>Nothing to pay yet. We'll write to you when it opens.</p>${page}`);
  if (!cards()) return paper("Paying by card isn't possible right now.", `${bill}<p>Write to <a href="mailto:alex@gerz.dev">alex@gerz.dev</a>, and we'll send you the details.</p>`);
  const costs = y.monthly ? undefined : await unsaid(y.project_id);
  const over = y.monthly || y.company ? '' : overTime(laterFor(await lenders(), y.cents, two)); // Pay over time, as on their own page: only when Stripe's page will offer it.
  return paper(`${two ? usd(y.kept) : sum} for gerz.dev`, `${bill}${y.due_on ? `<p>${y.due_on < dayOf() ? 'Was due on' : 'Due by'} ${named(y.due_on)}</p>` : ''}${costs ? `<p class="soft">${esc(costs)}</p>` : ''}${two ? `<p>${twoPrices(sum, `${usd(y.kept)}${lower && ` (${lower})`}`, others)}</p>` : ''}<form method="post" action="/api/pay/${link}"><button class="gold glows"><span>Pay ${sum} by card</span><i class="tip" aria-hidden="true"><svg viewBox="-8.7 -8.7 41.4 41.4"><path d="M4 12h15M13 6l6 6-6 6"/></svg></i></button></form>${over ? `<p class="soft">${esc(over)}</p>` : ''}<p class="soft">You type your card on Stripe's page. We never see it.</p>`);
}
const goneLink = () => paper('This link no longer works.', '<p>Write to <a href="mailto:alex@gerz.dev">alex@gerz.dev</a>, and we will send you a new one.</p>', 404);
/** A small page of its own, because whoever opens a payment link isn't signed in. It looks like the emails, and its button has the finish of the site (gold.css, made by vite.config.ts); without that file it is plain amber. Sent in a message, the link shows og:title, without the sum. */
const paper = (title: string, body: string, status = 200, again = 0) => new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">${again ? `<meta http-equiv="refresh" content="${again}">` : ''}<title>${esc(title)} gerz.dev</title><meta property="og:title" content="A payment to gerz.dev"><link rel="stylesheet" href="/gold.css"><style>
*{box-sizing:border-box;margin:0}body{min-height:100vh;display:grid;place-items:center;padding:24px 16px;background:#eef0f4;color:#10131c;font:18px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased}main{width:100%;max-width:480px;border-radius:20px;background:#fff;overflow:hidden;box-shadow:0 0 0 1px rgba(16,19,28,.05),0 30px 60px -36px rgba(16,19,28,.45)}header{padding:18px 28px 16px;background:#0b0e17;border-bottom:5px solid;border-image:linear-gradient(90deg,#f39a1d 0 23%,#6f9a3e 0 46%,#5a50d0 0 61%,#12909d 0 76%,#8a5cf6 0 84%,#58b82c 0 92%,#1b84dd 0) 1}img{display:block;width:117px;height:45px;color:#fff}section{padding:30px 28px 32px}h1{margin:0 0 16px;font-size:34px;line-height:1.08;font-weight:800;letter-spacing:-.025em;text-wrap:balance}p{text-wrap:pretty}p+p{margin-top:6px}.for{font-weight:700}form{margin:26px 0 0}button{display:flex;align-items:center;justify-content:space-between;gap:14px;width:100%;min-height:60px;padding:10px 12px 10px 22px;border:0;border-radius:15px;background:#ffb938;color:#191204;font:inherit;line-height:1.2;font-weight:700;text-align:left;cursor:pointer;-webkit-tap-highlight-color:transparent}button .tip{width:40px;height:40px;border-radius:10px}button:active{transform:scale(.98)}:focus-visible{outline:3px solid #2b4fd8;outline-offset:3px}.soft{margin-top:14px;color:#5b6374;font-size:16px}.more{margin-top:18px!important}a{display:inline-block;padding:6px 0;color:#10131c;font-weight:650;text-underline-offset:.25em;text-decoration-thickness:1px}p:not(.more)>a{display:inline;padding:0}@media(max-width:359px){header,section{padding-left:20px;padding-right:20px}h1{font-size:30px}}@media(prefers-reduced-motion:reduce){*,::before,::after{animation:none!important;transition:none!important}}@media(forced-colors:active){button{outline:1px solid ButtonBorder}}</style></head><body><main><header><img src="/mail/logo-light.png" width="117" height="45" alt="gerz.dev"></header><section><h1>${esc(title)}</h1>${body}</section></main></body></html>`,
  { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex, nofollow', 'content-security-policy': "default-src 'none'; style-src 'self' 'unsafe-inline'; img-src 'self'; frame-ancestors 'none'; base-uri 'none'" } });

/** Stripe signs `time.body` with the endpoint's secret. While a secret is being replaced there are two signatures, and one has to fit. */
export function signedByStripe(header: string | null, body: string, now = Date.now()): boolean {
  const parts = (header ?? '').split(',').map((s) => s.trim().split('=')), t = parts.find(([k]) => k === 't')?.[1] ?? '';
  if (!secret() || !/^\d+$/.test(t)) return false;
  const want = Buffer.from(createHmac('sha256', secret()).update(`${t}.${body}`).digest('hex'));
  const fits = parts.some(([k, v]) => { const got = Buffer.from(v ?? ''); return k === 'v1' && got.length === want.length && timingSafeEqual(got, want); });
  return fits && Math.abs(now / 1000 - Number(t)) <= 300;
}
async function webhook(req: Request): Promise<Response> {
  const body = await req.text();
  if (!cards()) throw new Fail(503, 'Card payments are not connected here.'); // Stripe tries again for three days.
  if (!signedByStripe(req.headers.get('stripe-signature'), body)) throw new Fail(400, 'That signature is wrong.');
  let e: any; try { e = JSON.parse(body); } catch { throw new Fail(400, 'That could not be read.'); }
  if (typeof e?.id !== 'string' || typeof e.type !== 'string' || !e.data?.object) throw new Fail(400, 'That is not an event.');
  if (e.livemode !== isLive()) throw new Fail(400, 'Real and test payments must not mix.');
  if (await one(`SELECT 1 FROM stripe_events WHERE id = $1`, [e.id])) return json({ ok: true });
  // Written down only once it worked. If something fails, Stripe sends it again, and every step below can be repeated.
  await heard(e.type, e.data.object, e.created);
  await q(`INSERT INTO stripe_events (id, type) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [e.id, e.type.slice(0, 100)]);
  return json({ ok: true });
}
async function heard(type: string, o: Row, created: number): Promise<void> {
  // Paid at once, or later (a payment whose money is on its way: completed says 'unpaid' first). Only Stripe's word "paid" marks anything as paid.
  if (type === 'checkout.session.completed' || type === 'checkout.session.async_payment_succeeded') return finished(o, created);
  if (type === 'checkout.session.async_payment_failed') return fellThrough(o);
  if (type === 'checkout.session.expired') { await q(`UPDATE checkouts SET status = 'closed' WHERE id = $1 AND status = 'open'`, [o.id]); return; }
  if (type === 'payment_intent.payment_failed') return declined(o);
  if (type === 'invoice.paid' || type === 'invoice.payment_failed') return invoice(str(o.id, 100));
  if (type.startsWith('customer.subscription.')) { await subscription(str(o.id, 100)); return; }
  if (type === 'charge.refunded') return refund(str(o.id, 100));
  if (type === 'refund.failed') { const c = ref(o.charge); return c ? refund(c) : undefined; }
  if (type.startsWith('charge.dispute.')) return dispute(str(o.id, 100));
}

/* ---------- What the messages change ---------- */
/** Tells Alex. It goes out in the background and never makes Stripe's message fail. */
async function tell(projectId: number | null, subject: string, title: string, text: string) {
  const h = projectId ? await one(`SELECT h.name, h.email, p.name AS project FROM projects p JOIN people h ON h.id = p.person_id WHERE p.id = $1`, [projectId]) : undefined;
  await later(tellAlex(alert({ subject, title, name: h?.name || h?.email || 'Card payments', email: h?.email ?? '', text: `${h ? `${h.project}\n\n` : ''}${text}`, url: `${SITE}/admin${projectId ? `#project/${projectId}` : '#money'}` }), h?.email, 'always'), 4000);
}
const nameOf = async (projectId: number) => (await one(`SELECT COALESCE(h.name, h.email) AS name FROM projects p JOIN people h ON h.id = p.person_id WHERE p.id = $1`, [projectId]))?.name ?? 'A client';

/** How Stripe names the line with the tax, also inside "1 × Sales tax (6%) (at $1.74 / month)". */
const OF_TAX = /\bSales tax \(/;
const ofTax = (cents: number) => (cents ? ` ${usd(cents)} of it is sales tax.` : '');

async function finished(s: Row, created: number) {
  if (s.mode === 'subscription') { const id = ref(s.subscription); if (id) await subscription(id); await q(`UPDATE checkouts SET status = 'paid' WHERE id = $1`, [s.id]); return; } // In this order: until the plan is known here, its page counts as open, so nobody can buy a second one.
  if (s.mode === 'payment' && s.status === 'complete' && s.payment_status === 'unpaid') { await q(`UPDATE checkouts SET delayed_at = COALESCE(delayed_at, now()), waiting_since = COALESCE(waiting_since, now()) WHERE id = $1 AND status = 'open'`, [s.id]); return; } // On its way: the page says "Confirming", and nothing is paid yet.
  if (s.mode !== 'payment' || s.payment_status !== 'paid') return;
  const c = await one(`SELECT *, payment_id::int AS pay, project_id::int AS proj FROM checkouts WHERE id = $1`, [s.id]), pi = ref(s.payment_intent);
  if (!c) { if (s.metadata?.payment_id) await tell(null, "A card payment I can't place", 'Please look in Stripe.', `${usd(s.amount_total)} arrived for payment ${str(s.metadata.payment_id, 20)}, but it wasn't started here. Nothing was marked as paid.`); return; }
  const fits = c.pay && pi && s.currency === 'usd' && s.amount_total === c.cents, method = fits && (await one(`SELECT 1 FROM payments WHERE id = $1 AND paid_on IS NULL AND stripe_pi IS NULL`, [c.pay])) ? await methodOf(s, pi) : 'Card';
  // The card price is checked again here, from the payment as it is now: whatever the page asked for, only the price shown on their page counts. Affirm and Klarna pay the same card price.
  const y = fits ? await one(`UPDATE payments y SET paid_on = $2, method = $5, stripe_pi = $3, failed_at = NULL, failed_by = NULL, card_cents = $4, card_tax_cents = ${CARD_TAX} WHERE y.id = $1 AND y.paid_on IS NULL AND y.stripe_pi IS NULL AND ${CARD_TOTAL} = $4 RETURNING y.label, y.project_id::int, y.card_tax_cents AS tax, y.amount * 100 AS price, ${TOTAL} AS kept`, [c.pay, dayOf(created * 1000), pi, c.cents, method]) : undefined;
  if (y) {
    await q(`UPDATE checkouts SET status = 'paid', pi = $2 WHERE id = $1`, [c.id, pi]);
    const name = await nameOf(y.project_id);
    // Alex hears first: if anything after the payment fails, Stripe's next try takes the way for "heard before", which tells nobody.
    await tell(y.project_id, `${name} paid ${usd(c.cents)}`, 'A payment arrived.', `${y.label}: ${usd(c.cents)}, ${method === 'Card' ? 'by card' : `with ${method}. ${method} pays us the whole amount and collects it from them over time`}.${ofTax(y.tax)}${y.kept !== c.cents ? ` That is the card price; the lower price for paying another way is ${usd(y.kept)}.` : ''}`);
    return keepFee(pi);
  }
  if (pi && (await one(`SELECT 1 FROM payments WHERE stripe_pi = $1`, [pi]))) { await q(`UPDATE checkouts SET status = 'paid', pi = $2 WHERE id = $1`, [c.id, pi]); await keepFee(pi); return; } // Heard before. What Stripe kept may not be known yet.
  if (!(await one(`UPDATE checkouts SET status = 'odd', pi = $2 WHERE id = $1 AND status <> 'odd' RETURNING id`, [c.id, pi]))) return;
  const now = c.pay ? await one(`SELECT y.label, ${CARD_TOTAL} AS cents, y.paid_on::text, y.method FROM payments y WHERE y.id = $1`, [c.pay]) : undefined;
  const why = !now ? 'The payment it was for has been removed here.' : now.paid_on ? `"${now.label}" was already marked as paid on ${now.paid_on}${now.method ? ` (${now.method})` : ''}, so this may be paid twice.` : `"${now.label}" is ${usd(now.cents)} here.`;
  return tell(c.proj, "A card payment doesn't match", 'Please check this payment.', `${usd(s.amount_total)} (${str(s.currency, 5)}) arrived by card. ${why} Nothing was changed. Look at it in Stripe, and refund it there if it shouldn't have been paid.`);
}
/**
 * How it was paid: a card, unless the page offered more (`payment_method_types`, which Stripe sends with the page). Then the charge itself says it, asked of Stripe.
 * If Stripe doesn't answer, the message fails and Stripe sends it again, so a payment by Klarna is never written down as a card.
 */
async function methodOf(s: Row, pi: string): Promise<string> {
  const offered = Array.isArray(s.payment_method_types) ? s.payment_method_types : ['card'];
  if (offered.every((t: unknown) => t === 'card')) return 'Card';
  const p = await stripe(`payment_intents/${encodeURIComponent(pi)}?expand[]=latest_charge`, undefined, undefined, 5000), t = p?.latest_charge?.payment_method_details?.type;
  return STRIPE_KINDS[typeof t === 'string' ? t : ''] ?? 'Card';
}
/**
 * A payment that was on its way (`delayed_at`) and failed after all: nothing came in. Its page closes, so the client sees the Pay button again and not "Confirming",
 * the payment shows as failed, and Alex hears it. A page that was already paid or closed is left alone.
 */
async function fellThrough(s: Row) {
  if (s.mode !== 'payment') return;
  const c = await one(`UPDATE checkouts SET status = 'closed', waiting_since = NULL WHERE id = $1 AND status = 'open' RETURNING payment_id::int AS pay, project_id::int AS proj, cents`, [s.id]);
  if (!c?.pay) return;
  const y = await one(`UPDATE payments SET failed_at = now() WHERE id = $1 AND paid_on IS NULL AND stripe_invoice IS NULL RETURNING label`, [c.pay]);
  if (y) await tell(c.proj, `A payment didn't go through: ${y.label}`, 'A payment failed after all.', `${y.label}, ${usd(c.cents)}. Stripe first said its money was on its way, and now that it didn't come. Nothing was paid. They can try again by themselves.`);
}
/**
 * What Stripe kept of a card payment: the fee on the balance transaction of its charge, asked of Stripe itself, never taken from a message.
 * Null when Stripe doesn't say it (yet), says it in another currency, or doesn't answer in time: then the Money page works it out (costs.ts), and says "about".
 */
async function feeOf(pi: string): Promise<number | null> {
  const p = await stripe(`payment_intents/${encodeURIComponent(pi)}?expand[]=latest_charge.balance_transaction`, undefined, undefined, 5000).catch((e) => { console.error('card fee:', e.message); return null; });
  const c = p?.latest_charge, t = c?.balance_transaction, fee = t?.fee;
  return t && typeof t === 'object' && t.currency === 'usd' && Number.isInteger(fee) && fee >= 0 && fee <= (c.amount ?? 0) ? fee : null;
}
/** Writes it down once, for the one payment of this charge that is paid. Stripe not answering never makes its message fail: the payment counts either way. */
async function keepFee(pi: string | null) {
  if (!pi) return;
  try {
    const y = await one(`SELECT id FROM payments WHERE stripe_pi = $1 AND paid_on IS NOT NULL AND card_fee_cents IS NULL ORDER BY id LIMIT 1`, [pi]), fee = y ? await feeOf(pi) : null;
    if (fee !== null) await q(`UPDATE payments SET card_fee_cents = $2 WHERE id = $1 AND stripe_pi = $3 AND card_fee_cents IS NULL`, [y!.id, fee, pi]);
  } catch (e: any) { console.error('card fee not kept:', e?.message); } // Not even the database: the Money page works it out instead.
}
/**
 * A payment that was on its way (`delayed_at`) and then failed, told by payment_intent.payment_failed. Its page is complete at Stripe and can never be paid again,
 * so it closes, as with async_payment_failed (`fellThrough`): without this, a page that is complete counts as busy, and the client would read "Confirming" for good
 * and could never pay again, as long as Stripe isn't sending async_payment_failed yet. Stripe is asked first: only when this very payment of the page is no longer
 * on its way. A late message about an earlier try on the same page, a declined card before Klarna, changes nothing. If Stripe doesn't answer, the message fails and comes again.
 */
async function stalled(paymentId: number, pi: string) {
  for (const c of await q(`SELECT id FROM checkouts WHERE payment_id = $1 AND status = 'open' AND delayed_at IS NOT NULL`, [paymentId])) {
    const s = await sessionOf(c.id).catch((e) => { if (gone(e)) return null; throw e; }), now = s?.status === 'complete' && s.payment_status === 'unpaid' && ref(s.payment_intent) === pi ? (typeof s.payment_intent === 'object' ? s.payment_intent : await stripe(`payment_intents/${encodeURIComponent(pi)}`)) : null;
    if (['requires_payment_method', 'canceled'].includes(now?.status)) await q(`UPDATE checkouts SET status = 'closed', waiting_since = NULL WHERE id = $1 AND status = 'open'`, [c.id]);
  }
}
/** Only for single payments. The first one a day is worth an email; somebody trying three cards is not worth three. */
async function declined(pi: Row) {
  const id = idOf(String(pi.metadata?.payment_id ?? ''));
  if (!id) return;
  // A payment that was being taken and then failed is no longer on its way: its page asks Stripe again (`busy`) before it says "Confirming", and a tap can pay on the same page again.
  await q(`UPDATE checkouts SET waiting_since = NULL WHERE payment_id = $1 AND status = 'open' AND waiting_since IS NOT NULL`, [id]);
  await stalled(id, str(pi.id, 100));
  const lender = STRIPE_KINDS[str(pi.last_payment_error?.payment_method?.type, 20)], by = lender && lender !== 'Card' ? lender : ''; // Affirm or Klarna said no, not a bank.
  // `failed_by`: who said no, when it was a lender, so Today and the phone name it (server/next.ts, push.ts). A card's no, or backing out of Klarna's page with a card, clears it.
  const y = await one(`WITH old AS (SELECT id, failed_at FROM payments WHERE id = $1 FOR UPDATE) UPDATE payments y SET failed_at = now(), failed_by = $2 FROM old WHERE y.id = old.id AND y.paid_on IS NULL AND y.stripe_invoice IS NULL RETURNING y.label, ${CARD_TOTAL} AS cents, y.project_id::int, COALESCE(old.failed_at < now() - interval '1 day', true) AS news`, [id, by || null]);
  if (y?.news) await tell(y.project_id, by ? `${by} said no: ${y.label}` : `A card didn't go through: ${y.label}`, by ? `${by} said no.` : 'A card was declined.', `${y.label}, ${usd(y.cents)}. ${pi.last_payment_error?.message ? `They read: "${str(pi.last_payment_error.message, 200)}"` : by ? `${by} didn't approve it.` : 'The bank said no.'} Nothing was charged. They can try again by themselves${by ? ', or pay by card' : ''}.`);
}

async function closeAhead(projectId: number) {
  if (cards()) for (const c of await pagesAhead(projectId)) await close(c).catch((e) => console.error('checkout stays open:', e.message));
}
/**
 * Months that Alex wrote down by hand and that haven't begun yet. Once the client stops, or pays by card, nobody owes them any more, and they could be paid twice.
 * It runs in one transaction with what ends them: if the database fails in between, the next try does all of it. So the open pages at Stripe are closed before that (`closeAhead`).
 * What is already due stays, and so does a month that is over before `first`, the day of the first charge. Says both, for the email to Alex.
 */
async function dropAhead(projectId: number, first: string | null = null): Promise<string> {
  const gone: string[] = [], left: string[] = [];
  for (const y of await q(`SELECT y.id::int, y.label, ${TOTAL} AS cents, y.due_on > ${TODAY} AND ($2::date IS NULL OR y.due_on + interval '1 month' > $2::date) AS ahead FROM payments y WHERE y.project_id = $1 AND y.monthly AND y.paid_on IS NULL AND y.stripe_invoice IS NULL AND y.stripe_pi IS NULL ORDER BY y.due_on, y.id`, [projectId, first])) {
    // Being paid in this very second, or the open page at Stripe couldn't be closed: then it stays.
    const stays = y.ahead && cards() && (await one(`SELECT 1 FROM checkouts WHERE target = $1 AND status = 'open'`, [`pay:${y.id}`]));
    const went = y.ahead && !stays && (await one(`DELETE FROM payments WHERE id = $1 AND paid_on IS NULL AND stripe_pi IS NULL RETURNING id`, [y.id]));
    (went ? gone : left).push(`${y.label}, ${usd(y.cents)}`);
  }
  return `${gone.length ? ` Taken off their page, because it hadn't begun: ${gone.join('; ')}.` : ''}${left.length ? ` Still open: ${left.join('; ')}.` : ''}`;
}

/** Reads a subscription as it is now. An answer that was asked for earlier never overwrites a later one. */
async function subscription(id: string): Promise<Row | undefined> {
  const asked = new Date().toISOString(), s = await stripe(`subscriptions/${encodeURIComponent(id)}`), what = s.metadata?.what;
  const p = await one(`SELECT p.id::int, p.name, p.person_id::int, COALESCE(h.name, h.email) AS who, CASE WHEN p.care_plan = 'month' THEN p.care_promo END AS promo FROM projects p JOIN people h ON h.id = p.person_id JOIN stripe_customers c ON c.person_id = p.person_id WHERE p.id = $1 AND c.id = $2`, [idOf(String(s.metadata?.project_id ?? '')), ref(s.customer)]);
  if (!p || (what !== 'care' && what !== 'line')) return undefined; // Not started here, or the customer and the project don't belong together.
  if (/^incomplete/.test(s.status) && !(await one(`SELECT 1 FROM plans WHERE id = $1`, [s.id]))) return undefined; // The first payment isn't through, so there is no plan yet.
  const item = s.items?.data ?? [], total = (l: Row[]): number => l.reduce((t, i) => t + (i.price?.unit_amount ?? 0) * (i.quantity ?? 1), 0), cents = total(item), m = s.metadata, renews = time(item[0]?.current_period_end), ends = time(s.cancel_at) ?? (s.cancel_at_period_end ? renews : null);
  let tax = Number(m.tax_cents) || 0;
  if (tax && cents !== Number(m.total_cents)) { // Alex changed the price in Stripe. The line with the tax still has its name.
    const now = await stripe(`subscriptions/${encodeURIComponent(id)}?expand[]=items.data.price.product`).catch((e) => { if (e.status === 403) return {} as Row; throw e; }); // Our key may not be allowed to read products.
    tax = total((now.items?.data ?? []).filter((i: Row) => OF_TAX.test(i.price?.product?.name ?? ''))) || Math.round((cents * tax) / Number(m.total_cents));
  }
  const starts = s.status !== 'canceled' && !(await one(`SELECT 1 FROM plans WHERE id = $1`, [s.id])), first = s.status === 'trialing' && renews ? dayOf(renews) : null;
  if (starts) await closeAhead(p.id);
  // All of it or nothing: Stripe sends the message again if something fails, and then this has to look as it did before.
  const { r, rest } = await tx(async () => {
    const r = await one(`INSERT INTO plans AS n (id, project_id, what, cents, status, renews_at, ends_at, ended_at, failed_at, seen_at, tax_cents, every) VALUES ($1,$2,$3,$4,$5,$6,$7,$8, CASE WHEN $5 IN ('past_due','unpaid') THEN now() END, $9, $10, $11)
      ON CONFLICT (id) DO UPDATE SET cents = EXCLUDED.cents, tax_cents = EXCLUDED.tax_cents, every = EXCLUDED.every, status = EXCLUDED.status, renews_at = EXCLUDED.renews_at, ends_at = EXCLUDED.ends_at, ended_at = EXCLUDED.ended_at, failed_at = CASE WHEN EXCLUDED.failed_at IS NOT NULL THEN COALESCE(n.failed_at, EXCLUDED.failed_at) END, seen_at = EXCLUDED.seen_at, was = n.status, was_ending = n.ends_at
        WHERE n.seen_at <= EXCLUDED.seen_at AND n.status <> 'canceled'
      RETURNING n.*`, [s.id, p.id, what, cents, s.status, renews, ends, time(s.ended_at), asked, tax, item[0]?.price?.recurring?.interval === 'year' ? 'year' : 'month']);
    if (!r) return { r, rest: '' };
    const runs = r.status !== 'canceled';
    if (runs) await q(`UPDATE projects SET care = $2, self_at = NULL, line_at = NULL WHERE id = $1`, [p.id, what === 'care']);
    else if (!(await one(`SELECT 1 FROM plans WHERE project_id = $1 AND status IN ${RUNNING}`, [p.id]))) await q(`UPDATE projects SET care = false WHERE id = $1`, [p.id]);
    await syncMoney(p.person_id);
    if (!runs && r.was !== 'canceled') await q(`DELETE FROM payments WHERE stripe_plan = $1 AND paid_on IS NULL`, [s.id]);
    return { r, rest: runs && !r.was ? await dropAhead(p.id, first) : '' };
  });
  if (!r) return one(`SELECT * FROM plans WHERE id = $1`, [s.id]);
  const promo = what === 'care' && m.agreed_promo && isPromo(p.promo) ? p.promo : null;
  const promoSaid = (first: string | null) => (promo ? { promo: promo.kind === 'half' ? `${promoText(promo, (cents - tax) / 100)}${tax ? ', plus sales tax' : ''}. The first ${promo.months === 1 ? 'charge is' : `${promo.months} charges are`} ${usd(Math.round(cents / 2))}, tax included; then ${usd(cents)}. We email you 14 days before it ends.` : `${promo.months === 1 ? 'Your prepaid month runs' : `Your ${promo.months} prepaid months run`} until ${first ? named(first) : 'the first charge'}; the card is charged from then on. We email you 14 days before.` } : {});
  const name = what === 'care' ? (r.every === 'year' ? 'yearly care plan' : 'care plan') : 'plan without the gerz.dev line', every = r.every === 'year' ? 'a year' : 'a month', on = (t: unknown) => new Date(t as string).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' }), late = ['past_due', 'unpaid'], runs = r.status !== 'canceled';
  // `was` is kept by the row itself, so of two messages at once only the one that really changed something tells Alex.
  const known = r.was as string | null;
  if (!known && runs) {
    await tell(p.id, m.hand ? `${p.who} pays the ${name} by card from now on: ${usd(cents)} ${every}` : `${p.who} started the ${name}: ${usd(cents)} ${every}`, m.hand ? 'They pay by card from now on.' : r.every === 'year' ? 'A yearly plan started.' : 'A monthly plan started.', `${usd(cents)} ${every}, by card.${ofTax(tax)}${first ? ` Nothing is charged until ${named(first)}.` : ''}${rest}${what === 'line' ? ' Take the gerz.dev line off their site.' : ''}`);
    // The email the client keeps, with the Care terms they ticked. With a first charge later it says the card is saved and when care starts, and whether the reminder a week before is still to come.
    // The reminder before a first charge goes out once for each yes (careflow.ts): promised only when it is still to come, a week ahead, or for prepaid months 14 days ahead.
    const ahead = first ? Math.round((Date.parse(`${first}T12:00:00Z`) - Date.parse(`${dayOf()}T12:00:00Z`)) / 864e5) : 0, pre = promo?.kind === 'prepaid';
    const remind = !!first && ahead > (pre ? 14 /* careflow.ts PROMO_NOTICE_DAYS */ : NOTICE_DAYS) && !(await one(`SELECT 1 FROM care_notices c JOIN projects p ON p.id = c.project_id WHERE c.project_id = $1 AND c.kind = $2 AND (c.at AT TIME ZONE '${TZ}')::date >= COALESCE(p.care_since, '-infinity'::date)`, [p.id, pre ? 'promo-end' : 'soon']));
    if (what === 'care') await careStarted(p.id, { cents, tax, first, next: renews, consent: m.care_consent, hand: !!m.hand, ...(r.every === 'year' ? { every: 'year' as const } : {}), ...promoSaid(first), ...(first ? { prepaid: pre, remind } : {}) });
    if ((await one(`SELECT count(*)::int AS n FROM plans WHERE project_id = $1 AND status IN ${RUNNING}`, [p.id]))!.n > 1) await tell(p.id, `${p.who} has two monthly plans`, 'Please check this in Stripe.', 'Two plans are running for this project. Cancel one of them in Stripe and refund it.');
  } else if (known) {
    if (!runs && known !== 'canceled') await tell(p.id, `The ${name} of ${p.who} has ended`, 'A monthly plan ended.', `${s.cancellation_details?.reason === 'payment_failed' ? "Their card kept being declined, so Stripe ended the plan. The last month wasn't paid." : 'They stopped it.'}${what === 'care' ? ' They run it themselves from now on, so hand over what they need: the short guide on their project page, and our access removed under Access.' : ''}${what === 'line' ? ' Put the gerz.dev line back on their site.' : (await plansOf([p.id])).get(p.id)?.line ? ' They had left out the gerz.dev line. Without care the site is theirs, so it stays out unless they want it back.' : ''}`);
    else if (runs && late.includes(r.status) && !late.includes(known)) await tell(p.id, `The monthly payment of ${p.who} didn't go through`, 'A monthly payment failed.', `${usd(cents)} for the ${name}. Stripe tries again by itself, and they see it on their page.`);
    else if (runs && r.ends_at && !r.was_ending) { await tell(p.id, `${p.who} stops the ${name}`, 'A monthly plan will end.', `It runs until ${on(r.ends_at)}. Until then everything stays as it is.${what === 'care' ? ' They got an email with the end date and the handover. Then they run it themselves: send them the short guide on their project page, and remove our access under Access.' : ''}`); if (what === 'care') await careEnding(p.id, new Date(r.ends_at).toISOString()); }
    else if (runs && !r.ends_at && r.was_ending) await tell(p.id, `${p.who} keeps the ${name}`, 'They changed their mind.', 'The plan goes on as before.');
  }
  // The later first charge came: care has started today, and that email comes now, not when the card went in. Prepaid care started with its own payment, so its card plan's first charge says nothing more.
  // From trialing, or from a first charge that was declined and then paid (a late message may read it as past_due first): only for a plan that had days before its first charge, and once.
  if (what === 'care' && r.status === 'active' && (known === 'trialing' || (!!known && late.includes(known) && !!s.trial_end && s.trial_end * 1000 > Date.now() - 35 * 864e5 /* a recovery months later is no start */)) && !m.hand && promo?.kind !== 'prepaid'
    && !(await one(`SELECT 1 FROM care_notices c JOIN plans n ON n.id = $2 WHERE c.project_id = $1 AND c.kind = 'begun' AND c.at >= n.created_at`, [p.id, s.id])) && (await tally(`care-begun:${s.id}`, 400 * 86_400)) === 1)
    await careStarted(p.id, { cents, tax, first: null, next: renews, begun: true, ...(r.every === 'year' ? { every: 'year' as const } : {}), ...promoSaid(null) });
  // Half price (careflow.ts): charged from the first day, the coupon came with Stripe's page and is written down here; with days before the first charge it goes on later (`halfPrice`).
  if (what === 'care' && runs && !r.promo_on && isPromo(p.promo) && p.promo.kind === 'half' && m.agreed_promo) {
    if (s.status !== 'trialing' && Array.isArray(s.discounts) && s.discounts.length) await q(`UPDATE plans SET promo_on = $2, promo_ends = $3 WHERE id = $1 AND promo_on IS NULL`, [s.id, dayOf(), addMonths(dayOf((s.start_date ?? s.created ?? Date.now() / 1000) * 1000), p.promo.months)]);
    else if (s.status === 'trialing') await halfPrice(p.id).catch((e) => console.error('half price:', e?.message));
  }
  return r;
}
/**
 * The launch day moved later after the card for care agreed with a proposal was in: the first charge follows it, as agreed (the later of day 30 or launch plus NOTICE_DAYS).
 * Stripe's trial end moves later, never earlier, with no proration. If Stripe doesn't answer, Alex hears it, because then the card would be charged on the old day.
 */
export async function followLaunch(projectId: number) {
  if (!cards()) return;
  const p = await one(`SELECT care_plan, care_since::text, live_on::text, care_promo FROM projects WHERE id = $1`, [projectId]);
  if (!p || !charged(p.care_plan) || !p.care_since || !p.live_on) return;
  // Prepaid: the card plan's first charge is when the prepaid months end, so it moves with the first charge (careflow.ts `cardFirst`).
  const promo = p.care_plan === 'month' && isPromo(p.care_promo) ? p.care_promo : null;
  const run = await one(`SELECT id, renews_at, promo_on::text FROM plans WHERE project_id = $1 AND what = 'care' AND status = 'trialing' ORDER BY created_at DESC LIMIT 1`, [projectId]), want = cardFirst(firstCharge(p.care_since, p.live_on), promo);
  if (!run || !want || !run.renews_at || want <= dayOf(run.renews_at)) return;
  try {
    // Half price that already went on counts its months from then: with the first charge much later it would end too early. It comes off, and goes on again 4 to 21 days before the new day (`halfPrice`).
    if (run.promo_on && Date.parse(`${want}T12:00:00Z`) - Date.parse(`${run.promo_on}T12:00:00Z`) > HALF_FROM * 864e5) { await stripe(`subscriptions/${encodeURIComponent(run.id)}`, { discounts: '' }); await q(`UPDATE plans SET promo_on = NULL, promo_ends = NULL WHERE id = $1`, [run.id]); }
    await stripe(`subscriptions/${encodeURIComponent(run.id)}`, { trial_end: noon(want), proration_behavior: 'none' }); await subscription(run.id);
    if (run.promo_on) await q(`UPDATE plans SET promo_ends = $2 WHERE id = $1 AND promo_on IS NOT NULL`, [run.id, promo ? addMonths(want, promo.months) : null]);
  }
  catch (e) { console.error('trial end not moved:', (e as Error).message); await tell(projectId, 'The first care charge stays on the old day', 'Please move it in Stripe.', `The launch day moved to ${named(p.live_on)}, so the first charge of their care should move to ${named(want)}, but Stripe didn't answer. In Stripe, open the subscription and set the trial end to ${named(want)}.`); }
}
/* ---------- Half price for the first months (src/shared/careflow.ts CarePromo) ---------- */
/** The days before the first charge in which the coupon goes on: Stripe counts its months from that moment, so it covers exactly the first `months` charges when it goes on less than a short month before the first one, and a few days early, so a month's end can't move its last day onto the next charge. */
const HALF_FROM = 21, HALF_TO = 4;
/**
 * The coupon for half price during the first `months` charges: one per number of months, made once in Stripe by this code (its id says what it is), 50% off the whole invoice, tax line included,
 * which is the tax on half the price. `repeating` ends by itself: after it the plan's own price comes back with no step from us. One that exists with other terms is never used.
 */
async function halfCoupon(months: number): Promise<string> {
  const id = `gerz-care-half-${months}m`, fits = (c: Row) => Number(c.percent_off) === 50 && c.duration === 'repeating' && Number(c.duration_in_months) === months && !c.amount_off && !c.applies_to?.products?.length;
  const c = await stripe(`coupons/${id}`).catch(async (e) => { if (!gone(e)) throw e; return stripe('coupons', { id, percent_off: 50, duration: 'repeating', duration_in_months: months, name: `Half price, first ${months === 1 ? 'month' : `${months} months`}` }, `gerz-${id}`); });
  if (!fits(c)) throw new StripeFail(`The coupon ${id} in Stripe has other terms`, 0);
  return id;
}
/**
 * Puts the half price on care plans agreed with it, once their first charge is 4 to 21 days away (the daily check calls this, and so does a plan's start), and only once for each yes:
 * a plan that already had it, or another plan of the same yes that had it, never gets it again. Only while the plan waits for its first charge; a plan charged from its first day
 * got the coupon with Stripe's page. If it still isn't on three days before the first charge, Alex hears it once, because that charge would be the full price.
 */
export async function halfPrice(only: number | null = null): Promise<number> {
  if (!cards()) return 0;
  const rows = await q(`SELECT s.id, s.project_id::int AS project, s.renews_at, (p.care_promo->>'months')::int AS months, p.care_since::text AS since FROM plans s JOIN projects p ON p.id = s.project_id
    WHERE p.care_plan = 'month' AND p.care_promo->>'kind' = 'half' AND p.care_since IS NOT NULL AND s.what = 'care' AND s.status = 'trialing' AND s.promo_on IS NULL AND (s.created_at AT TIME ZONE '${TZ}')::date >= p.care_since
      AND NOT EXISTS (SELECT 1 FROM plans o WHERE o.project_id = p.id AND o.promo_on IS NOT NULL AND (o.created_at AT TIME ZONE '${TZ}')::date >= p.care_since) AND ($1::bigint IS NULL OR p.id = $1)`, [only]);
  const today = dayOf(), days = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5);
  let put = 0;
  for (const r of rows) {
    const months = Number(r.months), first = r.renews_at ? dayOf(r.renews_at) : null;
    if (!first || !(months >= 1) || days(today, first) > HALF_FROM) continue;
    try {
      const sub = await stripe(`subscriptions/${encodeURIComponent(r.id)}`), end = typeof sub.trial_end === 'number' ? dayOf(sub.trial_end * 1000) : null;
      if (sub.status !== 'trialing' || !end || days(today, end) > HALF_FROM || !sub.metadata?.agreed_promo) continue; // Read again: a later launch may have moved the first charge. Only a plan started for the promotion (its page said it) gets it.
      if (!(Array.isArray(sub.discounts) && sub.discounts.length)) await stripe(`subscriptions/${encodeURIComponent(r.id)}`, { discounts: [{ coupon: await halfCoupon(months) }] }, `gerz-half-${r.id}-${end}-${Math.floor(Date.now() / 36e5)}`); // The hour in the key: a coupon taken off (followLaunch) must go on again, not be answered from Stripe's memory of the first time.
      if (await one(`UPDATE plans SET promo_on = $2, promo_ends = $3 WHERE id = $1 AND promo_on IS NULL RETURNING id`, [r.id, today, addMonths(end, months)])) put++;
    } catch (e) {
      console.error('half price not on:', (e as Error).message);
      if (days(today, first) <= HALF_TO - 1 && (await tally(`half-late:${r.id}`, 40 * 86_400)) === 1) await tell(r.project, 'Half price is not on their care plan yet', 'Please check it in Stripe.', `Their care was agreed at half price for ${months === 1 ? 'the first month' : `the first ${months} months`}, and the first charge is on ${named(first)}, but Stripe didn't take the coupon. In Stripe, open the subscription and add the coupon "Half price, first ${months === 1 ? 'month' : `${months} months`}" (50% off, repeating ${months} months) before then, or refund half of each of those charges.`);
    }
  }
  // Missed altogether (the daily check didn't run in time): a plan for half price whose first charge came without it. Written down if the coupon is there after all, else Alex hears it once.
  for (const r of await q(`SELECT s.id, s.project_id::int AS project, (p.care_promo->>'months')::int AS months FROM plans s JOIN projects p ON p.id = s.project_id WHERE p.care_plan = 'month' AND p.care_promo->>'kind' = 'half' AND p.care_since IS NOT NULL AND s.what = 'care'
      AND s.status IN ('active','past_due','unpaid') AND s.promo_on IS NULL AND (s.created_at AT TIME ZONE '${TZ}')::date >= p.care_since AND NOT EXISTS (SELECT 1 FROM plans o WHERE o.project_id = p.id AND o.promo_on IS NOT NULL AND (o.created_at AT TIME ZONE '${TZ}')::date >= p.care_since) AND ($1::bigint IS NULL OR p.id = $1)`, [only])) {
    const sub = await stripe(`subscriptions/${encodeURIComponent(r.id)}`).catch(() => null);
    if (!sub?.metadata?.agreed_promo) continue;
    if (Array.isArray(sub.discounts) && sub.discounts.length) { await q(`UPDATE plans SET promo_on = $2, promo_ends = $3 WHERE id = $1 AND promo_on IS NULL`, [r.id, dayOf(), addMonths(dayOf((sub.start_date ?? sub.created ?? Date.now() / 1000) * 1000), Number(r.months))]); continue; }
    if ((await tally(`half-missed:${r.id}`, 400 * 86_400)) === 1) await tell(r.project, 'Their first care charge came without the half price', 'Please refund it in Stripe.', `Their care was agreed at half price for ${Number(r.months) === 1 ? 'the first month' : `the first ${r.months} months`}, but the coupon wasn't on their plan when it charged. Refund half of each charge in those months in Stripe, or add the coupon "Half price, first ${Number(r.months) === 1 ? 'month' : `${r.months} months`}" to the subscription for the months still to come.`);
  }
  return put;
}
/** One month of a plan. A paid month becomes a paid payment, a declined one an open payment, so it shows up wherever payments do. */
async function invoice(id: string) {
  const v = await stripe(`invoices/${encodeURIComponent(id)}?expand[]=payments`), sub = ref(v.parent?.subscription_details?.subscription);
  if (!sub) return;
  const plan = (await one(`SELECT * FROM plans WHERE id = $1`, [sub])) ?? (await subscription(sub));
  if (!plan && v.status === 'paid' && v.parent.subscription_details.metadata?.project_id) throw new StripeFail(`The plan of ${id} isn't running yet`, 0); // Stripe sends it again.
  if (!plan?.project_id) return;
  const from = v.lines?.data?.find((l: Row) => l.period?.start)?.period.start ?? v.created, label = `${plan.what === 'care' ? 'Care plan' : 'Without the gerz.dev line'}, ${new Date(from * 1000).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'America/New_York' })}`;
  // Whole dollars are the price, and what a taxed plan has above it is the tax. The invoice says how much; the plan may have another price by now.
  const lines: Row[] = v.lines?.data ?? [], sum = (l: Row[]): number => l.reduce((t, x) => t + (x.amount ?? 0), 0), own = sum(lines.filter((l) => OF_TAX.test(l.description ?? ''))), share = own > 0 ? own / sum(lines) : plan.tax_cents / plan.cents;
  const split = (cents: number) => { const net = Math.round((plan.tax_cents ? cents - cents * share : cents) / 100); return [net, plan.tax_cents ? Math.max(0, cents - net * 100) : 0]; };
  if (v.status === 'paid') {
    if (!(v.amount_paid > 0)) return;
    const pi = ref(v.payments?.data?.find((x: Row) => x.status === 'paid')?.payment?.payment_intent), on = dayOf((v.status_transitions?.paid_at ?? v.created) * 1000);
    // Whole dollars can't say $9.50 (half price, careflow.ts) without tax to take the cents: then what the card paid is kept beside them, as with two prices (`GOT`).
    // A discounted month (half price, careflow.ts) is $9.50, or $10.07 with its tax: whole dollars can't say it. Then what the card paid, and the tax in it, are kept beside them, as with
    // two prices (`GOT`, `TAX_IN`), so the client's page and the sales tax report are exact. The tax is the tax line after its discount, or its share of what was paid.
    const [net, tx_] = split(v.amount_paid), gross = sum(lines), offOf = (l: Row) => (Array.isArray(l.discount_amounts) ? l.discount_amounts.reduce((t: number, d: Row) => t + (Number(d.amount) || 0), 0) : null);
    const taxLines = lines.filter((l) => OF_TAX.test(l.description ?? '')), told = taxLines.length && taxLines.every((l) => offOf(l) !== null) ? taxLines.reduce((t, l) => t + (l.amount ?? 0) - offOf(l)!, 0) : null;
    const share = own > 0 && gross > 0 ? Math.round((own * v.amount_paid) / gross) : tx_; // Checked against the tax line's share of what was paid: a discount list that leaves the tax line out never over-reports.
    const taxPaid = !plan.tax_cents && !own ? 0 : told !== null && Math.abs(told - share) <= 1 ? told : share, odd = net * 100 + tx_ !== v.amount_paid || tx_ !== taxPaid;
    await q(`INSERT INTO payments AS y (project_id, label, amount, due_on, paid_on, method, monthly, stripe_invoice, stripe_plan, stripe_pi, tax_cents, card_cents, card_tax_cents) VALUES ($1,$2,$3,$4,$4,'Card',true,$5,$6,$7,$8,$9,$10)
      ON CONFLICT (stripe_invoice) DO UPDATE SET amount = EXCLUDED.amount, tax_cents = EXCLUDED.tax_cents, card_cents = EXCLUDED.card_cents, card_tax_cents = EXCLUDED.card_tax_cents, paid_on = EXCLUDED.paid_on, method = 'Card', failed_at = NULL, stripe_pi = EXCLUDED.stripe_pi WHERE y.paid_on IS NULL`, [plan.project_id, label, net, on, v.id, sub, pi, tx_, odd ? v.amount_paid : null, odd ? taxPaid : null]);
    await keepFee(pi);
  } else if (v.status === 'open' && v.attempted && plan.status !== 'canceled') {
    await q(`INSERT INTO payments AS y (project_id, label, amount, due_on, monthly, stripe_invoice, stripe_plan, failed_at, tax_cents) VALUES ($1,$2,$3,$4,true,$5,$6,now(),$7) ON CONFLICT (stripe_invoice) DO UPDATE SET failed_at = now() WHERE y.paid_on IS NULL`, [plan.project_id, label, split(v.amount_due)[0], dayOf(v.created * 1000), v.id, sub, split(v.amount_due)[1]]);
  } else if (v.status === 'void' || v.status === 'uncollectible') await q(`DELETE FROM payments WHERE stripe_invoice = $1 AND paid_on IS NULL`, [v.id]);
}
/** Finds our payment behind one of Stripe's. A message can overtake the one that says it was paid; then Stripe has to send it again. */
async function paymentOf(pi: string | null, meta: Row | undefined): Promise<Row | undefined> {
  if (!pi) return undefined;
  const find = () => one(`SELECT y.id::int, y.label, ${GOT} AS cents, y.tax_cents, y.project_id::int FROM payments y WHERE y.stripe_pi = $1`, [pi]);
  const y = await find();
  if (y || (await one(`SELECT 1 FROM checkouts WHERE pi = $1 AND status IN ('odd','closed')`, [pi]))) return y; // 'closed' with a pi: an odd one, refunded in full (`refund`).
  if (meta?.payment_id) throw new StripeFail(`Not paid here yet: ${pi}`, 0);
  const months = await stripe(`invoice_payments?payment[type]=payment_intent&payment[payment_intent]=${encodeURIComponent(pi)}`);
  for (const m of months.data ?? []) { const id = ref(m.invoice); if (id) await invoice(id); }
  return find();
}
async function refund(id: string) {
  const asked = new Date().toISOString(), c = await stripe(`charges/${encodeURIComponent(id)}`), y = await paymentOf(ref(c.payment_intent), c.metadata);
  // Money that didn't match (`finished`) and went back in full: the payment is open again, and a Pay button may show for it. The page keeps its pi, so later messages about it still find it.
  if (!y && c.refunded === true && ref(c.payment_intent)) await q(`UPDATE checkouts SET status = 'closed' WHERE pi = $1 AND status = 'odd'`, [ref(c.payment_intent)]);
  if (!y) return;
  const r = await one(`UPDATE payments SET refunded_cents = $2, refund_seen = $3 WHERE id = $1 AND (refund_seen IS NULL OR refund_seen <= $3) AND refunded_cents <> $2 RETURNING id`, [y.id, c.amount_refunded ?? 0, asked]);
  if (r) await tell(y.project_id, c.amount_refunded ? `Refunded: ${usd(c.amount_refunded)} of ${usd(y.cents)}` : `A refund failed: ${y.label}`, c.amount_refunded ? 'A payment was refunded.' : 'A refund failed.', c.amount_refunded ? `${y.label}: ${usd(c.amount_refunded)} went back to their card.${y.tax_cents ? ` ${usd(Math.round((c.amount_refunded * y.tax_cents) / y.cents))} of that is sales tax, which you don't owe the state any more.` : ''} It can take up to ten days until they see it.` : `${y.label}: the bank sent the money back, so they didn't get it. Pay it back another way.`);
}
async function dispute(id: string) {
  const asked = new Date().toISOString(), d = await stripe(`disputes/${encodeURIComponent(id)}`), c = await stripe(`charges/${encodeURIComponent(ref(d.charge) ?? '')}`), y = await paymentOf(ref(c.payment_intent), c.metadata);
  if (!y) return;
  const now = ['won', 'warning_closed', 'prevented'].includes(d.status) ? null : d.status === 'lost' ? 'lost' : 'open';
  const r = await one(`UPDATE payments SET dispute = $2, dispute_seen = $3 WHERE id = $1 AND (dispute_seen IS NULL OR dispute_seen <= $3) AND dispute IS DISTINCT FROM $2 RETURNING id`, [y.id, now, asked]);
  if (r) await tell(y.project_id, now === 'open' ? `A payment is disputed: ${y.label}` : `The dispute is over: ${y.label}`, now === 'open' ? 'Their bank asks about a payment.' : now ? 'The dispute was lost.' : 'The dispute is settled.', now === 'open' ? `${y.label}, ${usd(y.cents)}. Answer it in Stripe before the date shown there, or the money is gone.` : now ? `${y.label}: the money went back to them.` : `${y.label}: you keep the money.`);
  await keepDisputeFees(d, y.id); // After Alex is told, as with keepFee: a fee is never worth a dispute nobody hears about.
}
/**
 * What Stripe charged for a dispute, or gave back after one was won: the fees on its balance transactions, read from the dispute as Stripe has it now (`dispute`), never from a message.
 * Each balance transaction is written down once, under its own id and on its own day, so a message heard twice or out of order counts nothing twice.
 * A fee that was given back is a negative amount. Another currency, an amount no dispute fee comes near, or a day no clock reads, is not believed. Only for Alex's Money page: no client ever sees it.
 * It never makes Stripe's message fail, not even the database: Stripe would send it again for days and then turn the address off. Every later message about the dispute reads all of its transactions again.
 */
async function keepDisputeFees(d: Row, paymentId: number) {
  for (const t of Array.isArray(d.balance_transactions) ? d.balance_transactions : []) {
    if (!t || typeof t !== 'object' || typeof t.id !== 'string' || t.id.length > 100 || t.currency !== 'usd' || !Number.isInteger(t.fee) || Math.abs(t.fee) > 50000 || !Number.isInteger(t.created) || t.created < 1e9 || t.created > 1e10) continue;
    if (t.fee) await q(`INSERT INTO dispute_fees (id, payment_id, dispute, cents, day) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (id) DO NOTHING`, [t.id, paymentId, str(d.id, 100), t.fee, dayOf(t.created * 1000)]).catch((e) => console.error('dispute fee not kept:', e?.message));
  }
}

/* ---------- Before Alex changes a payment ---------- */
/** What Stripe collected can't be changed by hand, a month by hand moves the first charge of a plan, and an open checkout page is closed first, so nobody pays an old amount or something Alex just marked as paid. */
export async function beforePayment(id: number, b: Row, removed: boolean) {
  if (!id) return b.monthly === true ? beforePrice(idOf(String(b.project_id ?? ''))) : undefined;
  const y = await one(`SELECT id::int, project_id::int, label, amount, tax_cents > 0 AS taxed, due_on::text, paid_on::text, method, monthly, dual, stripe_pi, stripe_invoice FROM payments WHERE id = $1`, [id]);
  if (!y) return;
  const differs = (k: string) => k in b && (b[k] ?? '') !== (y[k] ?? ''), touched = removed || ['amount', 'paid_on', 'method', 'monthly', 'taxed', 'dual'].some(differs);
  if (touched && y.stripe_pi) throw new Fail(409, 'This was paid by card. Refund it in Stripe, and it changes here by itself.');
  if (touched && y.stripe_invoice) throw new Fail(409, 'Stripe collects this one every month. Cancel or settle it in Stripe, and it changes here by itself.');
  if ((y.monthly || b.monthly === true) && (touched || differs('due_on'))) await beforePrice(y.project_id);
  const open = touched || differs('label') ? await one(`SELECT id FROM checkouts WHERE target = $1 AND status = 'open'`, [`pay:${id}`]) : undefined;
  if (!open || !cards()) return;
  // If Stripe can't be reached, Alex can still go on. Should it be paid twice, `finished` notices.
  if ((await close(open).catch((e) => { console.error('checkout stays open:', e.message); return 'closed'; })) === 'complete') throw new Fail(409, WAIT);
}
/** Their payments are about to open soon instead of now: every page at Stripe that is still open for them is closed first, so nobody pays meanwhile. */
export async function beforeSoon(personId: number) {
  if (!cards()) return;
  for (const c of await q(`SELECT c.id FROM checkouts c JOIN projects p ON p.id = c.project_id WHERE c.status = 'open' AND p.person_id = $1`, [personId])) {
    const now = await close(c).catch((e) => { console.error('checkout stays open:', e.message); throw new Fail(502, "A card page of theirs is still open, and Stripe doesn't answer, so I can't close it. Try again in a moment."); });
    if (now === 'complete') throw new Fail(409, WAIT);
  }
}
/** The sales tax is about to change, for one client or for everybody. The page for their monthly plan would go on asking for the old sum. */
export async function beforeTax(personId: number | null = null) {
  for (const c of await q(`SELECT c.project_id::int AS id FROM checkouts c JOIN projects p ON p.id = c.project_id WHERE c.status = 'open' AND c.what <> 'pay' AND ($1::bigint IS NULL OR p.person_id = $1)`, [personId])) await beforePrice(c.id);
}
/** The monthly price, or the day of the first charge, is about to change. A page that still asks for the old one is closed first. */
export async function beforePrice(projectId: number) {
  const open = cards() ? await one(`SELECT id FROM checkouts WHERE target = $1 AND status = 'open'`, [`plan:${projectId}`]) : undefined;
  if (!open) return;
  // Here Alex can't simply go on: the client would pay the old price every month, or a month twice.
  const now = await close(open).catch((e) => { console.error('plan page stays open:', e.message); throw new Fail(502, "The client has the page for the monthly plan open, and Stripe doesn't answer, so I can't close it. Try again in a moment."); });
  if (now === 'complete') throw new Fail(409, 'They started the monthly plan by card a moment ago. Reload the page to see it.');
}
