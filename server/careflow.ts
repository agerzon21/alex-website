import { cardFirst, NOTICE_DAYS, planPrice, promoCard, promoText, type CarePromo } from '../src/shared/careflow.js';
import { careCents } from '../src/shared/tax.js';
import type { Plan } from '../src/shared/platform.js';
import { one, q } from './db.js';
import { notice } from './careterms.js';
import { alert, careSoonLetter, promoEndLetter } from './letters.js';
import { tellAlex } from './mail.js';
import { dayOf, named, TZ } from './next.js';
import { TODAY } from './shapes.js';
import { cards, halfPrice, plansOf } from './stripe.js';
import { tally } from './util.js';

/** Days from one New York day to another. */
const days = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5);
/** The days before a promotion ends that its reminder goes out (CARE-TERMS.md part 3, D): never earlier, and if a check was missed, on the next one up to the day before. */
export const PROMO_NOTICE_DAYS = 14;

/**
 * Care agreed with a proposal (src/shared/careflow.ts) after it is live: the reminder before its first charge, once for each yes with a plan. It goes out NOTICE_DAYS before that day at the latest,
 * which is never sooner than a week after launch, so it comes at launch at the latest (`saveProject` calls this then) or with the daily check (watch.ts).
 * It says whether their card is in. Nothing is charged by this: only the card plan the client starts is, on the day it says.
 * Once the day has come without a card, Alex hears it, once: care has begun, and nothing pays for it.
 * With a promotion: the prepaid months as a payment of their own (`prepaidDue`), half price put on the card plan in time (stripe.ts `halfPrice`), and a reminder 14 days before it ends.
 * `only`: one project, right after it went live.
 */
export async function careReminders(only: number | null = null): Promise<number> {
  const rows = await q(`SELECT p.id::int, p.care_since::text AS since FROM projects p WHERE p.care_plan IN ('month','year') AND p.care_since IS NOT NULL AND p.self_at IS NULL AND (p.phase = 'live' OR p.live_on <= ${TODAY})
    AND ($1::bigint IS NULL OR p.id = $1)`, [only]), ids = rows.map((r) => r.id as number), sinceOf = new Map(rows.map((r) => [r.id as number, r.since as string]));
  if (!ids.length) return 0;
  await halfPrice(only).catch((e) => console.error('half price:', e?.message)); // Before the reminders, so a plan that got it says so.
  const plans = await plansOf(ids), today = dayOf(), soon = new Date(Date.parse(`${today}T12:00:00Z`) + NOTICE_DAYS * 864e5).toISOString().slice(0, 10);
  let sent = 0;
  for (const id of ids) {
    const plan = plans.get(id), running = plan?.state === 'active' && !!plan.first_on, waiting = plan?.state === 'offer' && !!plan.agreed && plan.agreed.plan !== 'none', since = sinceOf.get(id)!;
    if (!plan) continue;
    const promo = plan.promo ?? null, pre = promo?.kind === 'prepaid';
    // Prepaid: the months are one payment, due on the day care starts, from launch on (nothing can be paid for care before the site is live).
    // Also once the card is in: a card added the morning the launch day came, before any check, would otherwise leave the prepaid months unpaid.
    const startsOn = waiting ? plan.agreed!.starts : running && promo?.kind === 'prepaid' ? promo.due ?? null : null;
    if (promo?.kind === 'prepaid' && startsOn) await prepaidDue(id, since, startsOn, promo, plan).catch((e) => console.error('prepaid care:', e?.message));
    // The day care starts (the first charge, or for prepaid its one payment), and the day the card plan first charges, from the card plan once it is in, or as agreed until then.
    const first = running ? (pre ? promo!.due ?? null : plan.first_on!) : waiting ? plan.agreed!.starts : null, card = waiting ? cardFirst(plan.agreed!.starts, promo) : null;
    if (waiting && card && card <= today) {
      if ((await tally(`care-nocard:${id}:${since}`, 400 * 86_400)) === 1) {
        const h = await one(`SELECT p.name, COALESCE(h.name, h.email) AS who, h.email FROM projects p JOIN people h ON h.id = p.person_id WHERE p.id = $1`, [id]);
        await tellAlex(alert({ subject: `${h?.who}'s care began without a card: ${h?.name}`, title: pre ? 'Their prepaid months are over, and no card is in.' : 'Care began, and nothing pays for it yet.', name: h?.who ?? 'A client', email: h?.email ?? '', text: `${h?.name}\n\n${pre ? `The prepaid months of the care agreed with the proposal ended on ${named(card)}` : `The care agreed with the proposal began on ${named(card)}`}, but ${cards() ? 'no card is in yet. Their page asks for it, and the first charge is the day they add it' : 'cards are off here, so arrange the payment with them'}. Write to them, or hand it over if they would rather not.`, url: `https://www.gerz.dev/admin#project/${id}` }), h?.email, 'always').catch((e) => console.error('care without a card:', e?.message));
      }
      continue;
    }
    if (await promoEnding(id, since, plan, today, running)) sent++;
    if (!first || first <= today || first > soon) continue;
    // Once for each yes with a plan (a later proposal for the same project starts its own 30 days), also when two checks run at the same moment. plansOf counts the first charge from it.
    if (await one(`SELECT 1 FROM care_notices WHERE project_id = $1 AND kind = 'soon' AND (at AT TIME ZONE '${TZ}')::date >= $2::date`, [id, since])) continue;
    if ((await tally(`care-soon:${id}:${since}`, 40 * 86_400)) !== 1) continue;
    const every = running ? (plan.every === 'year' ? 'year' : 'month') : plan.agreed!.plan === 'year' ? 'year' : 'month', price = running ? `$${plan.amount.toLocaleString('en-US')} a ${every}` : planPrice(every, plan.amount);
    const said = promo && promo.ends ? { text: promoText(promo, plan.amount, promoCard(promo, plan.by?.rate ?? 0)), kind: promo.kind, ends: promo.ends, ...(promo.kind === 'prepaid' ? { due: `The ${money(promo.dollars)}${plan.by?.rate ? ' plus sales tax' : ''} for the prepaid months` } : {}) } : undefined;
    await notice(id, 'soon', (h) => careSoonLetter(h.name, { project: h.project, first, price, tax: !!plan.tax, card: running, every, ...(said ? { promo: said } : {}) }));
    sent++;
  }
  return sent;
}
const money = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;

/**
 * The prepaid months of care (src/shared/careflow.ts) as one payment, due on the day care starts, with two prices like every one-time payment and the tax of care.
 * One for each yes (payments.care_for, unique), made once the site is live. While it is open and its reminder hasn't gone out, its day follows a later launch.
 */
async function prepaidDue(id: number, since: string, at: string, p: CarePromo & { kind: 'prepaid' }, plan: Plan) {
  const rate = plan.by?.rate ?? 0, tax = rate ? careCents(p.dollars, rate, 0) : 0;
  await q(`INSERT INTO payments (project_id, label, amount, due_on, tax_rate, tax_cents, dual, care_months, care_for) VALUES ($1,$2,$3,$4,$5,$6,true,$7,$8) ON CONFLICT DO NOTHING`,
    [id, `Care, ${p.months === 1 ? '1 month' : `${p.months} months`} paid in advance`, p.dollars, at, rate, tax, p.months, since]);
  // A second yes on the same day keeps the day: its payment then says what that yes says, while it is open and no card page is open for it.
  await q(`UPDATE payments y SET amount = $3, tax_rate = $4, tax_cents = $5, care_months = $6, label = $7 WHERE y.project_id = $1 AND y.care_for = $2 AND y.paid_on IS NULL AND y.stripe_pi IS NULL AND (y.amount <> $3 OR y.care_months <> $6 OR y.tax_cents <> $5)
    AND NOT EXISTS (SELECT 1 FROM checkouts c WHERE c.target = 'pay:' || y.id AND c.status = 'open')`, [id, since, p.dollars, rate, tax, p.months, `Care, ${p.months === 1 ? '1 month' : `${p.months} months`} paid in advance`]);
  // A later day always (a later launch moves care's start, never earlier than the payment says); an earlier one only until the reminder went out.
  await q(`UPDATE payments SET due_on = $3 WHERE project_id = $1 AND care_for = $2 AND paid_on IS NULL AND stripe_pi IS NULL AND due_on IS DISTINCT FROM $3::date
    AND (due_on < $3::date OR NOT EXISTS (SELECT 1 FROM care_notices WHERE project_id = $1 AND kind = 'soon' AND (at AT TIME ZONE '${TZ}')::date >= $2::date))`, [id, since, at]);
}

/**
 * 14 days before a promotion ends, once for each yes (CARE-TERMS.md part 3, D): half price only while a card plan will charge the full price after it, not while it is ending;
 * prepaid also before the card is in, which it then asks for. Never earlier than 14 days; a missed check sends it on the next one, until the day before.
 */
async function promoEnding(id: number, since: string, plan: Plan, today: string, running: boolean): Promise<boolean> {
  const p = plan.promo;
  if (!p || !p.ends || p.ends <= today || days(today, p.ends) > PROMO_NOTICE_DAYS) return false;
  const charging = ['active', 'late'].includes(plan.state) && !plan.ends_on;
  if (p.kind === 'half' ? !charging : !(charging || (plan.state === 'offer' && !!plan.agreed))) return false;
  if (await one(`SELECT 1 FROM care_notices WHERE project_id = $1 AND kind = 'promo-end' AND (at AT TIME ZONE '${TZ}')::date >= $2::date`, [id, since])) return false;
  if ((await tally(`care-promo:${id}:${since}`, 40 * 86_400)) !== 1) return false;
  await notice(id, 'promo-end', (h) => promoEndLetter(h.name, { project: h.project, ends: p.ends!, price: `${money(plan.amount)} a month`, tax: !!plan.tax, kind: p.kind, card: running || charging }));
  return true;
}
