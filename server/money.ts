import { one, q, type Row } from './db.js';
import { Fail, json, limit, readJson, same, str, who } from './util.js';

const TZ = 'America/New_York';
/** Numbers from Google Ads, sent by the small script that runs inside the ads account (docs/ads-script.js). */
export async function takeAds(req: Request, url: URL) {
  const want = process.env.ADS_TOKEN;
  await limit(`ads:${who(req)}`, 30, 3600);
  if (!want || !same(url.searchParams.get('token') ?? '', want)) throw new Fail(401, 'Not allowed.');
  const b = await readJson(req, 1_500_000), day = (v: unknown) => (/^\d{4}-\d\d-\d\d$/.test(String(v)) ? String(v) : null), n = (v: unknown) => Math.max(0, Math.round(Number(v) || 0));
  for (const r of (Array.isArray(b.days) ? b.days : []).slice(0, 2000)) if (day(r.day) && str(r.campaign, 120)) await q(`INSERT INTO ads_days VALUES ($1,$2,$3,$4,$5) ON CONFLICT (day, campaign) DO UPDATE SET clicks = EXCLUDED.clicks, views = EXCLUDED.views, cents = EXCLUDED.cents`, [r.day, str(r.campaign, 120), n(r.clicks), n(r.views), n(r.cents)]);
  for (const r of (Array.isArray(b.words) ? b.words : []).slice(0, 3000)) if (day(r.day) && str(r.words, 200)) await q(`INSERT INTO ads_words VALUES ($1,$2,$3,$4,$5) ON CONFLICT (day, campaign, words) DO UPDATE SET clicks = EXCLUDED.clicks, cents = EXCLUDED.cents`, [r.day, str(r.campaign, 120) || '-', str(r.words, 200), n(r.clicks), n(r.cents)]);
  await q(`INSERT INTO settings VALUES ('ads_seen', to_jsonb(now())) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`);
  return json({ ok: true });
}
/** What was spent and what came of it. Ideas are counted by this site, so a page reload can never pass for a client. */
export async function ads(days: number) {
  const n = [1, 7, 30, 90].includes(days) ? days : 7, from = `(now() AT TIME ZONE '${TZ}')::date - ${n}`;
  const [rows, words, seen] = await Promise.all([
    q(`SELECT a.campaign, a.clicks, a.views, a.cents, COALESCE(v.ideas, 0)::int AS ideas FROM (SELECT campaign, sum(clicks)::int AS clicks, sum(views)::int AS views, sum(cents)::int AS cents FROM ads_days WHERE day > ${from} GROUP BY campaign) a
       LEFT JOIN (SELECT lower(campaign) AS c, count(*) AS ideas FROM visits WHERE lead AND ad AND (started_at AT TIME ZONE '${TZ}')::date > ${from} GROUP BY 1) v ON v.c = lower(a.campaign) ORDER BY a.cents DESC`),
    q(`SELECT words, sum(clicks)::int AS clicks, sum(cents)::int AS cents FROM ads_words WHERE day > ${from} GROUP BY words ORDER BY cents DESC LIMIT 12`),
    one(`SELECT value FROM settings WHERE key = 'ads_seen'`),
  ]);
  return { rows, words, seen: seen?.value ?? null };
}

/** One month, in plain sums: clients and extra income in; tools, ads and the assistant out. */
export async function month(which: string) {
  const m = /^\d{4}-\d\d$/.test(which) ? which : new Date().toLocaleDateString('en-CA', { timeZone: TZ }).slice(0, 7), a = `'${m}-01'::date`, z = `(${a} + interval '1 month')::date`;
  const local = (c: string) => `(${c} AT TIME ZONE '${TZ}')::date`;
  const [lines, clients, adRows, ai] = await Promise.all([
    q(`SELECT * FROM money WHERE starts < ${z} AND (ends IS NULL OR ends >= ${a}) AND (repeats = 'month' OR (repeats = 'once' AND starts >= ${a}) OR (repeats = 'year' AND extract(month FROM starts) = extract(month FROM ${a}))) ORDER BY cents DESC, id`),
    q(`SELECT id, COALESCE(name, email) AS name, CASE WHEN ${local('won_at')} >= ${a} THEN one_time ELSE 0 END AS once, monthly FROM people WHERE won_at IS NOT NULL AND ${local('won_at')} < ${z} AND (ended_at IS NULL OR ${local('ended_at')} >= ${a}) ORDER BY won_at`),
    one(`SELECT COALESCE(sum(cents), 0)::int AS cents FROM ads_days WHERE day >= ${a} AND day < ${z}`), one(`SELECT COALESCE(sum(cents), 0)::real AS cents FROM ai_use WHERE ${local('at')} >= ${a} AND ${local('at')} < ${z}`),
  ]);
  const income = [...clients.flatMap((c) => [...(c.once > 0 ? [{ label: `${c.name}, project`, cents: c.once * 100 }] : []), ...(c.monthly > 0 ? [{ label: `${c.name}, monthly care`, cents: c.monthly * 100, repeats: 'month' }] : [])]), ...lines.filter((l) => l.kind === 'in')];
  const costs = [...(adRows!.cents ? [{ label: 'Google Ads', cents: adRows!.cents, auto: true }] : []), ...(ai!.cents >= 1 ? [{ label: 'The assistant', cents: Math.round(ai!.cents), auto: true }] : []), ...lines.filter((l) => l.kind === 'out')];
  const sum = (l: Row[]): number => l.reduce((t, x) => t + Number(x.cents), 0);
  return { month: m, income, costs, in: sum(income), out: sum(costs), every: clients.reduce((t, c) => t + c.monthly * 100, 0), empty: !(await one(`SELECT 1 FROM money LIMIT 1`)) };
}
export async function saveMoney(id: number | null, b: Record<string, any>) {
  if (id) { if (b.remove) await q(`DELETE FROM money WHERE id = $1`, [id]); else if (b.stop) await q(`UPDATE money SET ends = (now() AT TIME ZONE '${TZ}')::date WHERE id = $1`, [id]); return { ok: true }; }
  const label = str(b.label, 120), cents = Math.round(Number(b.amount) * 100), repeats = ['once', 'month', 'year'].includes(b.repeats) ? b.repeats : 'once';
  if (!label || !Number.isFinite(cents) || cents <= 0 || cents > 1e9) throw new Fail(400, 'Add what it is and how much.');
  return one(`INSERT INTO money (kind, label, cents, repeats, starts) VALUES ($1,$2,$3,$4,COALESCE($5::date, (now() AT TIME ZONE '${TZ}')::date)) RETURNING *`, [b.kind === 'in' ? 'in' : 'out', label, cents, repeats, /^\d{4}-\d\d-\d\d$/.test(b.starts ?? '') ? b.starts : null]);
}
