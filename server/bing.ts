import { one, q, tx, type Row } from './db.js';
import { Fail, json, limit, readJson, same, str, who } from './util.js';

/**
 * Microsoft Advertising (Bing): the small script inside the ads account (src/admin/bing-script.ts, copied from "Where clients come from") sends what each campaign cost
 * day by day, the same way as Google's (money.ts), into ads_other_days with net 'Bing'. Microsoft runs a script at most once a day.
 * Microsoft starts with free credit (from December 28, 2026: $750, then up to $1,500), which no script can read: Alex types its amount and end date once,
 * and the admin counts what was spent against it, so it is clear when the free money is used up.
 */
const NET = 'Bing', TZ = `'America/New_York'`;
const day = (v: unknown) => /^\d{4}-\d\d-\d\d$/.test(String(v)) && String(v) >= '2000' && new Date(`${v}T12:00:00Z`).toJSON()?.startsWith(String(v)) === true;
const n = (v: unknown) => Math.min(2e9, Math.max(0, Math.round(Number(v) || 0)));

/** POST api/ads/bing?token=ADS_TOKEN, from Microsoft's script: { days: [{ day, campaign, clicks, views, cents, conv }], camps: [{ campaign, status, state, budget, countries }] }. Only kept for the admin to read. */
export async function takeBing(req: Request, url: URL) {
  const want = process.env.ADS_TOKEN;
  if (!want || !same(url.searchParams.get('token') ?? '', want)) { await limit(`bing:no:${who(req)}`, 30, 3600); throw new Fail(401, 'Not allowed.'); }
  await limit(`bing:${who(req)}`, 60, 86_400);
  const b = await readJson(req, 1_000_000), conv = (v: unknown) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Math.min(1e6, Math.max(0, Math.round(Number(v) * 100) / 100)));
  const days = [...new Map((Array.isArray(b.days) ? b.days : []).filter((r: Row) => r && day(r.day) && str(r.campaign, 120)).slice(0, 2000).map((r: Row) => [`${r.day}|${str(r.campaign, 120)}`, r])).values()] as Row[], of = (f: (r: Row) => unknown) => days.map(f);
  await tx(async () => {
    if (days.length) {
      await q(`INSERT INTO ads_other_days (net, day, campaign, clicks, views, cents, conv) SELECT $1, * FROM unnest($2::date[], $3::text[], $4::int[], $5::int[], $6::int[], $7::real[]) ON CONFLICT (net, day, campaign) DO UPDATE SET clicks = EXCLUDED.clicks, views = EXCLUDED.views, cents = EXCLUDED.cents, conv = EXCLUDED.conv`,
        [NET, of((r) => r.day), of((r) => str(r.campaign, 120)), of((r) => n(r.clicks)), of((r) => n(r.views)), of((r) => n(r.cents)), of((r) => conv(r.conv))]);
      // What a renamed campaign said about the same days goes, or the money would count twice (as for Google, money.ts).
      if (b.days.length <= 2000) await q(`DELETE FROM ads_other_days a WHERE net = $1 AND day BETWEEN (SELECT min(x) FROM unnest($2::date[]) x) AND (SELECT max(x) FROM unnest($2::date[]) x) AND NOT EXISTS (SELECT 1 FROM unnest($2::date[], $3::text[]) s(day, c) WHERE s.day = a.day AND s.c = a.campaign)`, [NET, of((r) => r.day), of((r) => str(r.campaign, 120))]);
    }
    if (Array.isArray(b.camps) && b.camps.length <= 200) {
      const camps = [...new Map(b.camps.filter((r: Row) => r && str(r.campaign, 120)).map((r: Row) => [str(r.campaign, 120), r])).values()] as Row[], word = (v: unknown) => (/^[A-Z_]{2,40}$/.test(String(v)) ? String(v) : null);
      const countries = (v: unknown) => JSON.stringify(Array.isArray(v) ? [...new Set(v.map(String).filter((c) => /^[A-Z]{2}$/.test(c)))].slice(0, 250) : null);
      await q(`DELETE FROM ads_other_camps WHERE net = $1`, [NET]);
      if (camps.length) await q(`INSERT INTO ads_other_camps (net, campaign, status, state, budget, countries) SELECT $1, c, s, st, bu, CASE WHEN jsonb_typeof(co) = 'array' THEN ARRAY(SELECT jsonb_array_elements_text(co)) END FROM unnest($2::text[], $3::text[], $4::text[], $5::int[], $6::jsonb[]) x(c, s, st, bu, co)`,
        [NET, camps.map((r) => str(r.campaign, 120)), camps.map((r) => word(r.status)), camps.map((r) => word(r.state)), camps.map((r) => (r.budget == null ? null : n(r.budget))), camps.map((r) => countries(r.countries))]);
    }
    await q(`INSERT INTO settings VALUES ('bing_seen', to_jsonb(now())) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`);
    await q(`INSERT INTO settings VALUES ('bing_first', to_jsonb(now())) ON CONFLICT (key) DO NOTHING`);
  });
  return json({ ok: true });
}

/**
 * The first day the script's numbers stand for, as SQL: its first day with costs, or 13 days before its first run, whichever is earlier; 'infinity' before it ever ran.
 * Weeks written down by hand count up to the day before (spend.ts): the script only ever sends the last 14 days.
 */
export const BING_FROM = `CASE WHEN EXISTS (SELECT 1 FROM settings WHERE key = 'bing_seen') THEN COALESCE(LEAST((SELECT min(day) FROM ads_other_days WHERE net = '${NET}'), (SELECT ((value #>> '{}')::timestamptz AT TIME ZONE ${TZ})::date - 13 FROM settings WHERE key = 'bing_first')), 'infinity'::date) ELSE 'infinity'::date END`;

/** What Microsoft's ads cost from one day to another, both included, or null while its script has never sent anything. SQL dates. For spend.ts. */
export async function bingSpent(from: string, to: string): Promise<number | null> {
  const r = await one(`SELECT EXISTS (SELECT 1 FROM settings WHERE key = 'bing_seen') AS on, (SELECT COALESCE(sum(cents), 0)::int FROM ads_other_days WHERE net = '${NET}' AND day >= ${from} AND day <= ${to}) AS cents`).catch(() => undefined);
  return r?.on ? r.cents : null;
}

/**
 * GET admin/bing: whether the script sends, the last 30 days, each campaign, and the free credit: how much, until when, how much of it is used.
 * POST { amount, ends }: the credit, typed once; an empty amount takes it away. What counts against it: everything spent on Microsoft from the first day up to its end.
 */
export async function bing(b: Record<string, any> | null) {
  if (b) {
    const said = String(b.amount ?? '').replace(/[$,\s]/g, ''), cents = said === '' ? 0 : Math.round(Number(said) * 100);
    if (!Number.isFinite(cents) || cents < 0 || cents > 10_000_000) throw new Fail(400, 'Write the credit in dollars, such as 1500.');
    if (cents && !day(b.ends)) throw new Fail(400, 'Add the day the credit ends.');
    // The Microsoft offer of the ad budget on Costs (adbudget.ts) keeps the same amount and last day, and says from which day the credit pays.
    // Typed here, it is read off Billing, so it is in the account: an offer that hadn't arrived arrives today, and spending counts against it from then on,
    // as this block promises. Before, it said "hasn't arrived yet" and counted nothing until the day was also typed on Costs.
    const offer = await one(`SELECT id, to_char(COALESCE(arrived, (now() AT TIME ZONE ${TZ})::date), 'YYYY-MM-DD') AS arrived FROM ad_offers WHERE net = '${NET}' ORDER BY id LIMIT 1`).catch(() => undefined);
    if (cents) await q(`INSERT INTO settings VALUES ('bing_credit', $1::jsonb) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [JSON.stringify({ cents, ends: b.ends, ...(offer ? { from: offer.arrived } : {}) })]);
    else await q(`DELETE FROM settings WHERE key = 'bing_credit'`);
    if (offer && cents) await q(`UPDATE ad_offers SET credit = $2, expires = $3, arrived = $4::date, at = now() WHERE id = $1`, [offer.id, cents, b.ends, offer.arrived]);
  }
  const [s, credit, camps, all] = await Promise.all([
    one(`SELECT value #>> '{}' AS at FROM settings WHERE key = 'bing_seen'`), one(`SELECT value FROM settings WHERE key = 'bing_credit'`),
    q(`SELECT c.campaign, c.status, c.state, c.budget, COALESCE(d.clicks, 0) AS clicks, COALESCE(d.views, 0) AS views, COALESCE(d.cents, 0) AS cents FROM ads_other_camps c
      LEFT JOIN (SELECT lower(campaign) AS k, sum(clicks)::int AS clicks, sum(views)::int AS views, sum(cents)::int AS cents FROM ads_other_days WHERE net = '${NET}' AND day > (now() AT TIME ZONE ${TZ})::date - 30 GROUP BY 1) d ON d.k = lower(c.campaign) WHERE c.net = '${NET}' ORDER BY 7 DESC, 1`),
    one(`SELECT COALESCE(sum(cents) FILTER (WHERE day > (now() AT TIME ZONE ${TZ})::date - 30), 0)::int AS month, COALESCE(sum(cents), 0)::int AS ever, to_char(min(day), 'YYYY-MM-DD') AS first FROM ads_other_days WHERE net = '${NET}'`),
  ]);
  // from: the day the credit arrived (adbudget.ts); null while it hasn't, so nothing of it is used yet. Without it, everything up to its last day counts, as first typed.
  const c = credit?.value as { cents: number; ends: string; from?: string | null } | undefined, wait = !!c && 'from' in c && !c.from;
  const used = c && !wait ? (await one(`SELECT COALESCE(sum(cents), 0)::int AS cents FROM ads_other_days WHERE net = '${NET}' AND day <= $1::date AND day >= COALESCE($2::date, '-infinity')`, [c.ends, c.from ?? null]))!.cents : 0;
  const today = (await one(`SELECT to_char((now() AT TIME ZONE ${TZ})::date, 'YYYY-MM-DD') AS d`))!.d as string;
  return { seen: s?.at ?? null, month: all?.month ?? 0, ever: all?.ever ?? 0, first: all?.first ?? null, camps, credit: c ? { cents: c.cents, ends: c.ends, used: Math.min(used, c.cents), over: Math.max(0, used - c.cents), left: Math.max(0, c.cents - used), done: used >= c.cents || c.ends < today, wait, days: Math.round((Date.parse(`${c.ends}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 864e5) } : null };
}
