import { NOTICE_DAYS, planPrice } from '../src/shared/careflow.js';
import { one, q } from './db.js';
import { notice } from './careterms.js';
import { alert, careSoonLetter } from './letters.js';
import { tellAlex } from './mail.js';
import { dayOf, named, TZ } from './next.js';
import { TODAY } from './shapes.js';
import { cards, plansOf } from './stripe.js';
import { tally } from './util.js';

/**
 * Care agreed with a proposal (src/shared/careflow.ts) after it is live: the reminder before its first charge, once for each yes with a plan. It goes out NOTICE_DAYS before that day at the latest,
 * which is never sooner than a week after launch, so it comes at launch at the latest (`saveProject` calls this then) or with the daily check (watch.ts).
 * It says whether their card is in. Nothing is charged by this: only the card plan the client starts is, on the day it says.
 * Once the day has come without a card, Alex hears it, once: care has begun, and nothing pays for it.
 * `only`: one project, right after it went live.
 */
export async function careReminders(only: number | null = null): Promise<number> {
  const rows = await q(`SELECT p.id::int, p.care_since::text AS since FROM projects p WHERE p.care_plan IN ('month','year') AND p.care_since IS NOT NULL AND p.self_at IS NULL AND (p.phase = 'live' OR p.live_on <= ${TODAY})
    AND ($1::bigint IS NULL OR p.id = $1)`, [only]), ids = rows.map((r) => r.id as number), sinceOf = new Map(rows.map((r) => [r.id as number, r.since as string]));
  if (!ids.length) return 0;
  const plans = await plansOf(ids), today = dayOf(), soon = new Date(Date.parse(`${today}T12:00:00Z`) + NOTICE_DAYS * 864e5).toISOString().slice(0, 10);
  let sent = 0;
  for (const id of ids) {
    const plan = plans.get(id), running = plan?.state === 'active' && !!plan.first_on, waiting = plan?.state === 'offer' && !!plan.agreed && plan.agreed.plan !== 'none';
    // The day of the first charge: the one Stripe has, once their card is in, or the one agreed, until then.
    const first = running ? plan!.first_on! : waiting ? plan!.agreed!.starts : null;
    if (!plan || !first) continue;
    if (waiting && first <= today) {
      if ((await tally(`care-nocard:${id}:${sinceOf.get(id)}`, 400 * 86_400)) === 1) {
        const h = await one(`SELECT p.name, COALESCE(h.name, h.email) AS who, h.email FROM projects p JOIN people h ON h.id = p.person_id WHERE p.id = $1`, [id]);
        await tellAlex(alert({ subject: `${h?.who}'s care began without a card: ${h?.name}`, title: 'Care began, and nothing pays for it yet.', name: h?.who ?? 'A client', email: h?.email ?? '', text: `${h?.name}\n\nThe care agreed with the proposal began on ${named(first)}, but ${cards() ? 'no card is in yet. Their page asks for it, and the first charge is the day they add it' : 'cards are off here, so arrange the payment with them'}. Write to them, or hand it over if they would rather not.`, url: `https://www.gerz.dev/admin#project/${id}` }), h?.email, 'always').catch((e) => console.error('care without a card:', e?.message));
      }
      continue;
    }
    if (first <= today || first > soon) continue;
    // Once for each yes with a plan (a later proposal for the same project starts its own 30 days), also when two checks run at the same moment. plansOf counts the first charge from it.
    if (await one(`SELECT 1 FROM care_notices WHERE project_id = $1 AND kind = 'soon' AND (at AT TIME ZONE '${TZ}')::date >= $2::date`, [id, sinceOf.get(id)])) continue;
    if ((await tally(`care-soon:${id}:${sinceOf.get(id)}`, 40 * 86_400)) !== 1) continue;
    const every = running ? (plan.every === 'year' ? 'year' : 'month') : plan.agreed!.plan === 'year' ? 'year' : 'month', price = running ? `$${plan.amount.toLocaleString('en-US')} a ${every}` : planPrice(every, plan.amount);
    await notice(id, 'soon', (h) => careSoonLetter(h.name, { project: h.project, first, price, tax: !!plan.tax, card: running, every }));
    sent++;
  }
  return sent;
}
