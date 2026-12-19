import { byCard, waysNamed } from '../src/shared/pay.js';
import type { Owed, OwedPerson } from '../src/shared/platform.js';
import { whole } from '../src/shared/tax.js';
import { q, type Row } from './db.js';
import { PAYMENT, TODAY } from './shapes.js';
import { cards } from './stripe.js';
import { ways } from './ways.js';

/**
 * Money owed to Alex right now: the halves of a proposal and the months of a plan whose day has come and that aren't paid. Only payments that exist; nothing is worked out from a price.
 * Counted the way the client's Payments page says it (src/portal/Payments.tsx): the card price while cards work, beside it the lower price for paying another way, and one price otherwise.
 * Somebody whose payments open soon owes nothing yet, because their page tells them so. Nor does a payment whose clock waits for payments to open (payments.open_days). Neither does a payment whose money Stripe already has: its page came back paid and Stripe's
 * message isn't here yet (`waiting_since`), or the money doesn't fit it and Alex is told ('odd'). The client's page doesn't ask for it either. `ids` keeps it to these people.
 * The whole list (Money, Today) leaves out a test client (people.is_test); asked for by name (`ids`, their own card and page) they owe as anybody.
 */
export async function owed(ids: number[] | null = null): Promise<Owed> {
  const rows = await q(`SELECT ${PAYMENT}, p.name AS project, h.id::int AS person, COALESCE(NULLIF(h.name, ''), h.email, NULLIF(h.company, ''), 'Somebody') AS name, (${TODAY} - y.due_on)::int AS late
      FROM payments y JOIN projects p ON p.id = y.project_id JOIN people h ON h.id = p.person_id
      WHERE y.paid_on IS NULL AND y.due_on <= ${TODAY} AND y.open_days IS NULL AND NOT h.pay_soon AND ($1::bigint[] IS NULL OR h.id = ANY($1::bigint[])) AND ($1::bigint[] IS NOT NULL OR NOT h.is_test)
        AND NOT EXISTS (SELECT 1 FROM checkouts c WHERE c.payment_id = y.id AND c.what = 'pay' AND (c.status = 'odd' OR (c.status = 'open' AND c.waiting_since IS NOT NULL)))
      ORDER BY y.due_on, y.id`, [ids]);
  const card = cards(), others = waysNamed(await ways()), cents = (n: number) => Math.round(n * 100), people = new Map<number, OwedPerson & { c: number; k: number }>();
  for (const y of rows as Row[]) {
    const keep = whole(y as { amount: number; tax: number }), sum = card ? byCard(y as { amount: number; tax: number; tax_rate: number; dual: boolean }) : keep;
    if (!(keep > 0)) continue;
    const who: OwedPerson & { c: number; k: number } = people.get(y.person) ?? { id: y.person, name: y.name, sum: 0, keep: 0, late: 0, payments: [], c: 0, k: 0 };
    who.c += cents(sum); who.k += cents(keep); who.late = Math.max(who.late, y.late);
    who.payments.push({ id: y.id, project_id: y.project_id, project: y.project, label: y.label, due_on: y.due_on, late: y.late, sum, keep, monthly: y.monthly, failed: y.state === 'failed' });
    people.set(y.person, who);
  }
  // Who has waited longest first, then who owes most.
  const list = [...people.values()].sort((a, b) => b.late - a.late || b.c - a.c || a.id - b.id), total = (k: 'c' | 'k') => list.reduce((t, p) => t + p[k], 0) / 100;
  return { sum: total('c'), keep: total('k'), others, people: list.map(({ c, k, ...p }) => ({ ...p, sum: c / 100, keep: k / 100 })) };
}
