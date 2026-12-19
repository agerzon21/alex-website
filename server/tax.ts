import { cardSql, cardTaxSql } from '../src/shared/pay.js';
import { careCents, kindRate, rateFor, TAX, taxCents, type TaxSetting } from '../src/shared/tax.js';
import type { Kind } from '../src/shared/platform.js';
import { one, q, type Row } from './db.js';
import { Fail } from './util.js';

/** Sales tax: one setting, and what was collected with it. The sums are in src/shared/tax.ts. */
export const setting = async (): Promise<TaxSetting> => ({ ...TAX, ...((await one(`SELECT value FROM settings WHERE key = 'sales_tax'`))?.value ?? {}) });
/** For pages: nothing while it is off. */
export const taxOn = async () => { const s = await setting(); return s.on ? s : null; };
export const percent = (v: unknown): number => { const n = Math.round(Number(v) * 1000) / 1000; if (!(n > 0 && n <= 15)) throw new Fail(400, 'The rate has to be a number up to 15, such as 6.'); return n; };

/** In cents, for payments `y`: what came in, and how much of it is tax. A refund gives back both in the same proportion, and a lost dispute gives back everything. */
export const TOTAL = `(y.amount * 100 + y.tax_cents)`;
/** What really came in: with two prices a card paid more than TOTAL (`card_cents`). Refunds are in the same cents, because Stripe gives back what the card paid. */
export const GOT = `COALESCE(y.card_cents, ${TOTAL})`;
/** Two prices, card first (src/shared/pay.ts). The card line is counted from the price before tax, and a card payer pays the tax on the card line. */
const TWO = `(y.dual AND NOT y.monthly)`, RATE = `CASE WHEN y.tax_cents > 0 THEN y.tax_rate ELSE 0 END`, ITEM = cardSql('y.amount * 100', RATE);
/** The sales tax a card is asked for: on the card line with two prices, or else the payment's own. */
export const CARD_TAX = `CASE WHEN ${TWO} THEN ${cardTaxSql(ITEM, RATE)} ELSE y.tax_cents END`;
/** What a card is asked for, tax included: the card price of a payment with two prices, or else its price. */
export const CARD_TOTAL = `CASE WHEN ${TWO} THEN ${ITEM} + ${cardTaxSql(ITEM, RATE)} ELSE ${TOTAL} END`;
/** The sales tax that really came in: what the card paid of it (`card_tax_cents`), or the payment's own. Refunds give it back in proportion. */
export const TAX_IN = `COALESCE(y.card_tax_cents, y.tax_cents)`;
export const KEPT_TAX = `CASE WHEN y.dispute = 'lost' THEN 0 ELSE ${TAX_IN} - round(y.refunded_cents::numeric * ${TAX_IN} / GREATEST(${GOT}, 1))::int END`;
/** The tax on a payment Alex writes down: the rate, and the cents. `taxed` false leaves it out. */
export async function paymentTax(project: number, amount: number, monthly: boolean, taxed: boolean, rate = 0, hosting = 0): Promise<Row> {
  const s = await setting(), p = taxed ? (await one(`SELECT p.kind, h.tax_rate::float8 FROM projects p JOIN people h ON h.id = p.person_id WHERE p.id = $1`, [project]))! : null, who = { tax_rate: p?.tax_rate ?? null };
  const r = p ? rate || (monthly ? rateFor(s, who, 'care') : kindRate(s, who, p.kind as Kind)) : 0;
  return { tax_rate: r, tax_cents: monthly ? careCents(amount, r, hosting) : taxCents(amount, r) };
}

/**
 * admin/tax: the setting, and the last two quarters, because that is how Pennsylvania asks for it at first.
 * Every payment's tax that was kept counts, a test client's too (people.is_test): sales tax that came in is owed to the state, and a real client switched to test by mistake
 * must never make the return too low. `test` names the part of `cents` from test clients and `who` their names, so Alex refunds it in Stripe (then it comes off by itself) or files it with the rest.
 */
export async function tax(b: Row | null) {
  const now = await setting();
  if (b) {
    const flags = Object.fromEntries((['on', 'sites', 'apps', 'care'] as const).map((k) => [k, k in b ? b[k] === true : now[k]]));
    // Care has no hosting in it any more (src/shared/tax.ts `TAX`): a `hosting` saved before is left out.
    const { hosting: _, ...was } = now as TaxSetting & { hosting?: number }, next = { ...was, ...flags, rate: 'rate' in b ? percent(b.rate) : now.rate };
    if (next.on && !next.sites && !next.apps && !next.care) throw new Fail(400, 'Choose at least one thing it is charged on.');
    await q(`INSERT INTO settings (key, value) VALUES ('sales_tax', $1::jsonb) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [JSON.stringify(next)]);
  }
  const quarters = await q(`SELECT s.a::date::text AS "from", (s.a + interval '3 months')::date::text AS until, COALESCE(sum(${KEPT_TAX}), 0)::int AS cents, COALESCE(sum(${KEPT_TAX}) FILTER (WHERE h.is_test), 0)::int AS test, COALESCE(array_agg(DISTINCT COALESCE(NULLIF(h.name, ''), h.email)) FILTER (WHERE h.is_test AND ${KEPT_TAX} <> 0), '{}') AS who FROM (SELECT date_trunc('quarter', now() AT TIME ZONE 'America/New_York') - n * interval '3 months' AS a FROM generate_series(0, 1) n) s
    LEFT JOIN payments y ON y.paid_on >= s.a AND y.paid_on < s.a + interval '3 months' LEFT JOIN projects p ON p.id = y.project_id LEFT JOIN people h ON h.id = p.person_id GROUP BY s.a ORDER BY s.a DESC`);
  return { tax: b ? await setting() : now, quarters };
}
