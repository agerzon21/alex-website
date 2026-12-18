import { q } from './db.js';
import { CHANNELS, BY_HAND } from '../src/shared/channels.js';
import { Fail } from './util.js';
import { BING_FROM, bingSpent } from './bing.js';

/**
 * What ads outside Google cost, written down by Alex once a week for each place (Instagram, Facebook, Microsoft, Reddit, others). Google sends its own (money.ts).
 * A week starts on Monday, in New York. Its money is spread evenly over its days: the days so far while the week still runs, so a sum written on Wednesday is Monday to Wednesday.
 */
const TZ = `'America/New_York'`, TODAY = `(now() AT TIME ZONE ${TZ})::date`;
/** A day that exists, such as 2026-12-14. Date.parse takes February 30 and the year 0, which the database refuses with an error. */
const real = (d: unknown): d is string => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && d >= '2000' && new Date(`${d}T12:00:00Z`).toJSON()?.startsWith(d) === true;
/** Monday of the week of a day, or of today. */
const monday = (day?: string) => `(${day ? '$1::date' : TODAY} - (extract(isodow FROM ${day ? '$1::date' : TODAY})::int - 1))`;

/** For each place, what its weeks cost from one day to another, both included. SQL dates. */
export async function spent(from: string, to = TODAY): Promise<Map<string, number>> {
  const rows = await q(`SELECT s.channel, round(sum(s.cents::numeric / (LEAST(s.week + 6, ${TODAY}) - s.week + 1)))::int AS cents FROM ad_spend s, generate_series(s.week, LEAST(s.week + 6, ${TODAY}), interval '1 day') d
    WHERE d::date >= ${from} AND d::date <= ${to} AND NOT (s.channel = 'microsoft-ads' AND d::date >= ${BING_FROM}) GROUP BY s.channel`);
  const m = new Map<string, number>(rows.map((r) => [r.channel, r.cents]));
  // Once Microsoft's script sends its costs, they replace what was written down by hand from the first day it covers, day by day as Google's; the weeks before stay as written.
  const bing = await bingSpent(from, to); if (bing) m.set('microsoft-ads', (m.get('microsoft-ads') ?? 0) + bing);
  return m;
}
/** GET: the places and what one week cost, this week by default. POST { channel, week, amount }: writes it down; an empty amount takes it away. */
export async function spend(week: string | null, b: Record<string, any> | null) {
  if (b) {
    const said = String(b.amount ?? '').replace(/[$,\s]/g, ''), cents = said === '' ? 0 : Math.round(Number(said) * 100);
    if (!BY_HAND.includes(b.channel)) throw new Fail(400, 'That place is unknown.');
    if (!real(b.week)) throw new Fail(400, 'That week could not be read.');
    if (!Number.isFinite(cents) || cents < 0 || cents > 10_000_000) throw new Fail(400, 'Write the amount in dollars, such as 70.');
    const ok = await q(`SELECT 1 WHERE ${monday(b.week)} <= ${monday()}`, [b.week]); if (!ok.length) throw new Fail(400, 'That week hasn’t started yet.');
    if (cents) await q(`INSERT INTO ad_spend (channel, week, cents) VALUES ($2, ${monday(b.week)}, $3) ON CONFLICT (channel, week) DO UPDATE SET cents = EXCLUDED.cents, at = now()`, [b.week, b.channel, cents]);
    else await q(`DELETE FROM ad_spend WHERE channel = $2 AND week = ${monday(b.week)}`, [b.week, b.channel]);
    week = b.week;
  }
  const w = real(week) ? week : null;
  const [r] = await q(`SELECT to_char(LEAST(${monday(w ?? undefined)}, ${monday()}), 'YYYY-MM-DD') AS week, to_char(${monday()}, 'YYYY-MM-DD') AS now`, w ? [w] : []);
  const have = new Map((await q(`SELECT channel, cents FROM ad_spend WHERE week = $1::date`, [r.week])).map((x) => [x.channel, x.cents]));
  // A week that ends before the first day of Microsoft's script can still be written down.
  const sent = !!(await q(`SELECT 1 WHERE $1::date + 6 >= ${BING_FROM}`, [r.week])).length;
  /** auto: sent by a script, so nothing is written down by hand. */
  return { week: r.week, current: r.week === r.now, places: BY_HAND.map((c) => ({ channel: c, name: CHANNELS[c], cents: have.get(c) ?? 0, auto: c === 'microsoft-ads' && sent })) };
}
