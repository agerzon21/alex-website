import { one, q } from './db.js';
import { json, limit, readJson, str, who } from './util.js';

const BOT = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|python|curl|wget|monitor|scan/i;
export const SECTIONS = ['stage', 'about', 'proof', 'pricing', 'start', 'foot'];
const ID = /^[\w-]{16,40}$/;

const sourceOf = (referrer: string, utm: string, click: string) => {
  if (utm) return utm.slice(0, 40).replace(/^./, (c) => c.toUpperCase());
  if (click === 'gclid') return 'Google'; if (click === 'fbclid') return 'Facebook or Instagram';
  let host = ''; try { host = new URL(referrer).hostname.replace(/^www\./, ''); } catch { return 'Direct'; }
  if (!host || /(^|\.)gerz\.dev$|^localhost$/.test(host)) return 'Direct';
  const names: [RegExp, string][] = [[/google\./, 'Google'], [/bing\./, 'Bing'], [/instagram/, 'Instagram'], [/facebook|fb\./, 'Facebook'], [/linkedin|lnkd/, 'LinkedIn'], [/spysocial/, 'SpySocial'], [/vero\.photography/, 'Vero Photography'], [/wellinhaled/, 'Well Inhaled'], [/whathelped/, 'What Helped'], [/neptolab/, 'NeptoLab'], [/chatgpt|openai|perplexity|claude\.ai/, 'AI assistants']];
  return names.find(([r]) => r.test(host))?.[1] ?? host.slice(0, 60);
};
/** One small note per visit, updated as the person moves down the page. No address, no name, no third party. */
export async function track(req: Request) {
  if (BOT.test(req.headers.get('user-agent') ?? '') || !req.headers.get('user-agent')) return json({ ok: true });
  const b = await readJson(req, 4000);
  if (!ID.test(b.visit ?? '')) return json({ ok: true });
  await limit(`t:${who(req)}`, 240, 600);
  const visitor = ID.test(b.visitor ?? '') ? b.visitor : null;
  const list = (v: unknown, ok: (s: string) => boolean) => (Array.isArray(v) ? [...new Set(v.map(String))].filter(ok).slice(0, 12) : []);
  const seen = list(b.seen, (s) => SECTIONS.includes(s)), projects = list(b.projects, (s) => /^[a-z]{3,20}$/.test(s)), last = SECTIONS.includes(b.last) ? b.last : null;
  const click = ['gclid', 'fbclid'].includes(b.click) ? b.click : '', source = sourceOf(str(b.referrer, 500), str(b.from, 40) || str(b.source, 40), click);
  const known = visitor ? await one(`SELECT 1 FROM visitors WHERE id = $1 AND first_seen < now() - interval '30 minutes'`, [visitor]) : undefined;
  if (visitor) await q(`INSERT INTO visitors (id, source, campaign) VALUES ($1,$2,$3) ON CONFLICT (id) DO NOTHING`, [visitor, source, str(b.campaign, 80) || null]);
  await q(`INSERT INTO visits (id, visitor_id, came_back, landing, source, medium, campaign, term, ad, device, country, seconds, seen, projects, last_section, form_started)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
    ON CONFLICT (id) DO UPDATE SET last_at = now(), seconds = GREATEST(visits.seconds, EXCLUDED.seconds), seen = ARRAY(SELECT DISTINCT unnest(visits.seen || EXCLUDED.seen)), projects = ARRAY(SELECT DISTINCT unnest(visits.projects || EXCLUDED.projects)), last_section = COALESCE(EXCLUDED.last_section, visits.last_section), form_started = visits.form_started OR EXCLUDED.form_started,
      source = CASE WHEN EXCLUDED.ad AND NOT visits.ad THEN EXCLUDED.source ELSE visits.source END, campaign = COALESCE(visits.campaign, EXCLUDED.campaign), medium = COALESCE(visits.medium, EXCLUDED.medium), term = COALESCE(visits.term, EXCLUDED.term), ad = visits.ad OR EXCLUDED.ad`,
  [b.visit, visitor, !!known, str(b.landing, 120) || '/', source, str(b.medium, 40) || null, str(b.campaign, 80) || null, str(b.term, 80) || null, !!click || /cpc|paid|ads?/i.test(str(b.medium, 40)), b.width < 700 ? 'Phone' : b.width < 1100 ? 'Tablet' : 'Computer', str(req.headers.get('x-vercel-ip-country'), 2) || null, Math.min(7200, Math.max(0, Math.round(Number(b.seconds) || 0))), seen, projects, last, !!b.form]);
  return json({ ok: true });
}

export async function report(days: number) {
  const n = [1, 7, 30, 90].includes(days) ? days : 7, tz = `'America/New_York'`;
  const day = (c: string) => `(${c} AT TIME ZONE ${tz})::date`, today = day('now()'), range = `${day('started_at')} > ${today} - ${n}`, before = `${day('started_at')} <= ${today} - ${n} AND ${day('started_at')} > ${today} - ${2 * n}`;
  const total = `count(DISTINCT COALESCE(visitor_id, id))::int AS people, count(*)::int AS visits, count(DISTINCT COALESCE(visitor_id, id)) FILTER (WHERE came_back)::int AS came_back, count(*) FILTER (WHERE form_started)::int AS started, count(*) FILTER (WHERE lead)::int AS leads, COALESCE(percentile_cont(0.5) WITHIN GROUP (ORDER BY seconds), 0)::int AS seconds`;
  const [now, was, sources, steps, daily, projects, devices, money] = await Promise.all([
    one(`SELECT ${total} FROM visits WHERE ${range}`), one(`SELECT ${total} FROM visits WHERE ${before}`),
    q(`SELECT source, campaign, bool_or(ad) AS ad, ${total} FROM visits WHERE ${range} GROUP BY source, campaign ORDER BY people DESC LIMIT 20`),
    one(`SELECT count(*)::int AS all, ${SECTIONS.map((s) => `count(*) FILTER (WHERE '${s}' = ANY(seen))::int AS "${s}", count(*) FILTER (WHERE last_section = '${s}' AND NOT lead)::int AS "left_${s}"`).join(', ')} FROM visits WHERE ${range}`),
    q(`SELECT to_char(d, 'YYYY-MM-DD') AS day, count(DISTINCT COALESCE(v.visitor_id, v.id))::int AS people, count(v.id) FILTER (WHERE v.lead)::int AS leads FROM generate_series((${today} - ${Math.max(n, 7) - 1})::timestamp, ${today}::timestamp, interval '1 day') d LEFT JOIN visits v ON ${day('v.started_at')} = d::date GROUP BY d ORDER BY d`),
    q(`SELECT p AS id, count(*)::int AS visits FROM visits, unnest(projects) p WHERE ${range} GROUP BY p ORDER BY 2 DESC`),
    q(`SELECT device, count(*)::int AS visits FROM visits WHERE ${range} GROUP BY device ORDER BY 2 DESC`),
    one(`SELECT COALESCE(sum(monthly) FILTER (WHERE stage = 'won'), 0)::int AS monthly, COALESCE(sum(one_time) FILTER (WHERE stage = 'won'), 0)::int AS won, COALESCE(sum(one_time) FILTER (WHERE stage = 'quoted'), 0)::int AS quoted FROM people`),
  ]);
  return { days: n, now, was, sources, steps, daily, projects, devices, money };
}
