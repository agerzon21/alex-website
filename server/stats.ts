import { full, NO_ROOM, one, q } from './db.js';
import { json, limit, readJson, str, who } from './util.js';
import { geo } from './host.js';
import { campaignKeySql, channelOf, PAID_MEDIUM } from '../src/shared/channels.js';
import { CHECKS, markChecks, ownerHere, PERSON, robotOf, shownIn } from './checks.js';
/** For the tests, which can only reach files that every older folder has as well. */
export { markChecks };

const BOT = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|python|curl|wget|monitor|scan|google-|googleother|mediapartners|inspectiontool/i;
/** The parts of the home page and the page for ads, as track.ts names them. */
const SECTIONS = ['stage', 'about', 'proof', 'pricing', 'how', 'work', 'start', 'foot'], LIVING = `('/', '/build')`;
const ID = /^[\w-]{16,40}$/, STEP = /^(page|sent|mail|tel|text|whatsapp|instagram|copy:(tel|mail)|privacy|tick|phone|form:(quick|card|draft)|p:[a-z]{3,20}|pack:[a-z-]{2,50}|out:[a-z0-9.-]{3,60})$/;
/** Somebody who writes this many days after the click still counts for the ad. Google can look back as far. */
export const BACK = 90;
const KEEP_STEPS = 90, KEEP_VISITS = 400;
const TZ = `'America/New_York'`, HERE = (v: string) => `${v}.last_at > now() - interval '100 seconds' AND NOT ${v}.gone AND ${v}.device IS NOT NULL`;

const sourceOf = (referrer: string, utm: string, click: string) => {
  const names: [RegExp, string][] = [[/google\.|^google$/, 'Google'], [/bing\.|^bing$/, 'Bing'], [/instagram|^ig$/, 'Instagram'], [/facebook|fb\.|^fb$/, 'Facebook'], [/linkedin|lnkd/, 'LinkedIn'], [/reddit/, 'Reddit'], [/youtube|youtu\.be|^yt$/, 'YouTube'], [/spysocial/, 'SpySocial'], [/vero\.photography|^vero$/, 'Vero Photography'], [/wellinhaled/, 'Well Inhaled'], [/whathelped/, 'What Helped'], [/neptolab/, 'NeptoLab'], [/duotrackr/, 'DuoTrackr'], [/grumpyshib/, 'GrumpyShib'], [/chatgpt|openai|perplexity|claude\.ai/, 'AI assistants']], known = (s: string) => names.find(([r]) => r.test(s))?.[1];
  if (utm) return known(utm.toLowerCase()) ?? utm.slice(0, 40).replace(/^./, (c) => c.toUpperCase());
  if (click === 'gclid') return 'Google';
  if (click === 'msclkid') return 'Bing';
  if (click === 'rdt_cid') return 'Reddit';
  let host = ''; try { host = new URL(referrer).hostname.replace(/^www\./, ''); } catch { return click === 'fbclid' ? 'Facebook or Instagram' : 'Direct'; }
  if (!host || /(^|\.)gerz\.dev$|^localhost$/.test(host)) return 'Direct';
  return known(host) ?? host.slice(0, 60);
};
/** Where an ad ran, from what the visit says about itself. Only Google adds a gclid. When nothing says it, it is "An ad", never a guess. */
export const adSource = (referrer: string, utm: string, click: string) => { const s = click === 'gclid' ? 'Google' : click === 'msclkid' ? 'Bing' : click === 'rdt_cid' ? 'Reddit' : sourceOf(referrer, utm, click); return s === 'Direct' ? 'An ad' : s; };
/** The same for a row in visits, whose ad may be an earlier one. Rows from before ad_source can only be from Google, because no ad ran anywhere else. */
export const ranOn = (v: string) => `CASE WHEN ${v}.ad OR ${v}.ad_from IS NOT NULL THEN COALESCE(${v}.ad_source, CASE WHEN ${v}.ad THEN ${v}.source END, 'Google') END`;
const systemOf = (ua: string, touch: boolean) => /iPhone|iPod/.test(ua) ? 'iPhone' : /iPad/.test(ua) || (touch && /Macintosh/.test(ua)) ? 'iPad' : /Android/.test(ua) ? (/Mobile/.test(ua) ? 'Android phone' : 'Android tablet') : /Windows/.test(ua) ? 'Windows computer' : /Macintosh/.test(ua) ? 'Mac' : /CrOS/.test(ua) ? 'Chromebook' : /Linux|X11/.test(ua) ? 'Linux computer' : null;
/** One name for each page, whatever its address looks like. */
const pathOf = (v: unknown) => { const p = str(v, 120).replace(/\/index\.html$/, '/').replace(/(.)\/+$/, '$1'); return /^\/pages\/build/.test(p) ? '/build' : /^\/[\w./-]{0,80}$/.test(p) ? p : '/'; };
const whole = (v: unknown, max: number) => Math.min(max, Math.max(0, Math.round(Number(v) || 0)));

/**
 * Takes a note from the page (src/site/track.ts): first when it opens, then less and less often, and when it is left. Each one holds everything so far, so a lost one does no harm.
 * A visit that is already known costs one statement. Only new ones are limited, because only they make the tables grow.
 */
export async function track(req: Request) {
  const ua = req.headers.get('user-agent') ?? '', done = json({ ok: true });
  if (!ua || BOT.test(ua)) return done;
  const b = await readJson(req, 8000);
  if (!ID.test(b.visit ?? '')) return done;
  const visitor = ID.test(b.visitor ?? '') ? b.visitor : null, list = (v: unknown, ok: (s: string) => boolean) => (Array.isArray(v) ? [...new Set(v.map(String))].filter(ok).slice(0, 12) : []);
  const seen = list(b.seen, (s) => SECTIONS.includes(s)), projects = list(b.projects, (s) => /^[a-z]{3,20}$/.test(s)), last = SECTIONS.includes(b.last) ? b.last : null, seconds = whole(b.seconds, 7200), landing = pathOf(b.landing);
  // A page that was opened before the last release sends no `page`.
  const p = b.page && typeof b.page === 'object' ? b.page : null, n = p ? Math.max(1, whole(p.n, 60)) : 0, path = p ? pathOf(p.path) : null, steps = (Array.isArray(p?.steps) ? p.steps : []).slice(0, 41).filter((s: unknown): s is [string, number] => Array.isArray(s) && (SECTIONS.includes(String(s[0])) || STEP.test(String(s[0])))).map(([w, s]: [string, number]) => [String(w), whole(s, 7200)]);
  const page = [n, path, whole(p?.seconds, 7200), whole(p?.depth, 100), JSON.stringify(steps)], PAGE = (from: string, at: number) => `INSERT INTO visit_pages (visit_id, n, path, seconds, depth, steps) SELECT id, $${at}::int, $${at + 1}::text, $${at + 2}::int, $${at + 3}::int, $${at + 4}::jsonb FROM ${from} WHERE $${at}::int > 0
    ON CONFLICT (visit_id, n) DO UPDATE SET steps = CASE WHEN EXCLUDED.seconds >= visit_pages.seconds THEN EXCLUDED.steps ELSE visit_pages.steps END, seconds = GREATEST(visit_pages.seconds, EXCLUDED.seconds), depth = GREATEST(visit_pages.depth, EXCLUDED.depth)`;
  const click = ['gclid', 'fbclid', 'msclkid', 'rdt_cid'].includes(b.click) ? b.click : '', medium = str(b.medium, 40) || null, campaign = str(b.campaign, 80) || null;
  // A visit that turns into an ad click half way belongs to the campaign from then on. Facebook puts its click number on every link, so only Google's, Microsoft's and Reddit's say that it was an ad.
  const paid = ['gclid', 'msclkid', 'rdt_cid'].includes(click) || PAID_MEDIUM.test(medium ?? ''), ad = paid && !b.again, utm = str(b.from, 40) || str(b.source, 40), source = (paid ? adSource : sourceOf)(str(b.referrer, 500), utm, click);
  // Of the page before only its name is kept, never its path.
  let host: string | null = null; try { host = new URL(str(b.referrer, 500)).hostname.replace(/^www\./, '').slice(0, 100) || null; } catch { /* none */ }
  const way = channelOf({ source: utm, medium, campaign, host, click }), content = str(b.content, 80) || null;
  const known = await one(`WITH v AS (UPDATE visits SET last_at = now(), seconds = GREATEST(seconds, $2), seen = ARRAY(SELECT DISTINCT unnest(seen || $3::text[])), projects = ARRAY(SELECT DISTINCT unnest(projects || $4::text[])), form_started = form_started OR $5, visitor_id = COALESCE(visitor_id, $6),
      last_section = CASE WHEN $8::int > pages THEN $7::text WHEN $8::int = pages OR $8::int = 0 THEN COALESCE($7::text, last_section) ELSE last_section END, last_page = CASE WHEN $8::int >= pages THEN COALESCE($9::text, last_page) ELSE last_page END, gone = CASE WHEN $8::int >= pages THEN $13 ELSE gone END, pages = GREATEST(pages, $8::int),
      source = CASE WHEN $14 AND NOT ad THEN $15 ELSE source END, campaign = COALESCE(campaign, $16), medium = COALESCE(medium, $17), term = COALESCE(term, $18), content = COALESCE(content, $19), ad_from = CASE WHEN $14 AND NOT ad THEN COALESCE(campaign, $16, '') ELSE ad_from END, ad_source = CASE WHEN $14 AND NOT ad THEN $15 ELSE ad_source END, clicked = COALESCE(clicked, ad) OR $14, ad = ad OR $14
    WHERE id = $1 AND device IS NOT NULL RETURNING id), p AS (${PAGE('v', 8)}) SELECT id FROM v`, [b.visit, seconds, seen, projects, !!b.form, visitor, last, ...page, !!b.gone, ad, source, campaign, medium, str(b.term, 80) || null, content]);
  if (known) return done;

  if ((await full()).percent >= NO_ROOM) return done; // The last room is for ideas and messages.
  await limit(`t:${who(req)}`, 240, 86_400); // Without this, one computer could fill the database in an afternoon, and then no idea could be saved.
  // Google's own checks of an ad, and Alex's own browser, are kept but never counted (checks.ts).
  const system = systemOf(ua, !!b.touch), country = str(geo(req).country, 2) || null, robot = (await ownerHere(req)) ? 'owner' : robotOf({ click, system, country, places: ['gclid', 'msclkid'].includes(click) && country ? await shownIn(click === 'msclkid' ? 'Bing' : 'Google') : null });
  await q(`WITH old AS (SELECT 1 FROM visitors WHERE id = $2 AND first_seen < now() - interval '30 minutes'), who AS (INSERT INTO visitors (id, source, campaign) SELECT $2::text, $4::text, $6::text WHERE $2::text IS NOT NULL ON CONFLICT (id) DO NOTHING),
    click AS (SELECT COALESCE(ad_from, campaign, '') AS camp, COALESCE(ad_source, source) AS source FROM visits WHERE visitor_id = $2 AND COALESCE(clicked, ad) AND started_at > now() - interval '${BACK} days' ORDER BY campaign IS NULL, started_at DESC LIMIT 1),
    v AS (INSERT INTO visits (id, visitor_id, came_back, landing, source, medium, campaign, term, ad, clicked, ad_from, ad_source, device, system, country, seconds, seen, projects, last_section, form_started, pages, last_page, gone, channel, detail, content, ref_host, robot)
      VALUES ($1, $2, EXISTS (SELECT 1 FROM old), $3, $4, $5, $6, $7, $8, $8, CASE WHEN $9 THEN COALESCE($6, '') ELSE (SELECT camp FROM click) END, CASE WHEN $9 THEN $4 ELSE (SELECT source FROM click) END, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $23, $24, $25, $26, $27,
        CASE WHEN EXISTS (SELECT 1 FROM visitors WHERE id = $2 AND owner) THEN 'owner' ELSE $28::text END)
      ON CONFLICT (id) DO UPDATE SET last_at = now(), robot = COALESCE(visits.robot, EXCLUDED.robot), channel = COALESCE(visits.channel, EXCLUDED.channel), detail = COALESCE(visits.detail, EXCLUDED.detail), content = COALESCE(visits.content, EXCLUDED.content), ref_host = COALESCE(visits.ref_host, EXCLUDED.ref_host), visitor_id = COALESCE(visits.visitor_id, EXCLUDED.visitor_id), landing = EXCLUDED.landing, source = EXCLUDED.source, medium = EXCLUDED.medium, campaign = COALESCE(EXCLUDED.campaign, visits.campaign), term = EXCLUDED.term, ad = visits.ad OR EXCLUDED.ad, clicked = COALESCE(visits.clicked, visits.ad) OR EXCLUDED.clicked, ad_from = COALESCE(EXCLUDED.ad_from, visits.ad_from), ad_source = COALESCE(EXCLUDED.ad_source, visits.ad_source), device = EXCLUDED.device, system = EXCLUDED.system, country = EXCLUDED.country,
        seconds = GREATEST(visits.seconds, EXCLUDED.seconds), seen = EXCLUDED.seen, projects = EXCLUDED.projects, last_section = EXCLUDED.last_section, form_started = visits.form_started OR EXCLUDED.form_started, pages = GREATEST(visits.pages, EXCLUDED.pages), last_page = EXCLUDED.last_page, gone = EXCLUDED.gone RETURNING id), p AS (${PAGE('v', 18)}) SELECT 1`,
  [b.visit, visitor, landing, source, medium, campaign, str(b.term, 80) || null, ad, paid, b.width < 700 ? 'Phone' : b.width < 1100 ? 'Tablet' : 'Computer', system, country, seconds, seen, projects, last, !!b.form, ...page, !!b.gone, way.channel, way.detail, content, host, robot]);
  return done;
}
/** Once a day (watch.ts). What somebody did and the number of their ad click go after three months, the visit itself after thirteen, unless an idea came from it. The privacy page says so too. */
export async function tidy() {
  await markChecks(true);
  await q(`DELETE FROM ad_clicks WHERE clicked_at < now() - interval '${BACK} days'`);
  await q(`UPDATE google_leads SET click = NULL WHERE click IS NOT NULL AND at < now() - interval '${BACK} days'`);
  await q(`DELETE FROM google_leads WHERE at < now() - interval '${KEEP_VISITS} days'`); // Google keeps a lead for 60 days at most.
  await q(`DELETE FROM visit_pages WHERE at < now() - interval '${KEEP_STEPS} days'`);
  await q(`DELETE FROM visits WHERE started_at < now() - interval '${KEEP_VISITS} days' AND NOT lead`);
  await q(`DELETE FROM visitors v WHERE first_seen < now() - interval '${KEEP_VISITS} days' AND NOT EXISTS (SELECT 1 FROM visits WHERE visitor_id = v.id)`);
  await q(`DELETE FROM site_reviews WHERE created_at < now() - interval '12 months'`); // The free reviews (review.ts), as the privacy page says. The email with it stays in the conversation.
}

const today = `(now() AT TIME ZONE ${TZ})::date`, span = (days: number) => ([1, 7, 30, 90].includes(days) ? days : 7);
/** The first moment of the day `back` days ago, in New York. */
const start = (back: number) => `((${today} - ${back})::timestamp AT TIME ZONE ${TZ})`;
/** Visits of a period. who: the person, or the visit itself where the browser keeps no number. camp: the campaign that brought them, and ad_by where it ran. stayed: ten seconds, or anything beyond the first screen. */
const during = (from: string, to = 'now()') => `SELECT *, COALESCE(visitor_id, id) AS who, ${campaignKeySql(`COALESCE(ad_from, CASE WHEN ad THEN COALESCE(campaign, '') END)`)} AS camp, ${ranOn('visits')} AS ad_by, (seconds >= 10 OR form_started OR lead OR pages > 1 OR cardinality(seen) > 1 OR cardinality(projects) > 0) AS stayed,
  COALESCE(CASE WHEN COALESCE(last_page, landing) IN ${LIVING} THEN last_section ELSE COALESCE(last_page, landing) END, 'stage') AS left_at FROM visits WHERE started_at >= ${from} AND started_at <= ${to} AND ${PERSON()}`;
/** The same visits once for everybody, once for ads or the rest, once for Google's ads, because only those say what they cost, and once for their campaign. Two campaigns with one name in two places are two. */
const SCOPES = `s AS (SELECT 'all' AS scope, * FROM v UNION ALL SELECT CASE WHEN camp IS NULL THEN 'rest' ELSE 'ads' END, * FROM v UNION ALL SELECT 'google', * FROM v WHERE ad_by = 'Google' UNION ALL SELECT 'c:' || camp || CASE WHEN ad_by = 'Google' THEN '' ELSE '|' || ad_by END, * FROM v WHERE camp IS NOT NULL)`;

export async function report(days: number) {
  await markChecks();
  const n = span(days), now = during(start(n - 1)), before = during(start(2 * n - 1), start(n - 1));
  const total = `count(DISTINCT who)::int AS people, count(*)::int AS visits, count(DISTINCT who) FILTER (WHERE came_back)::int AS came_back, count(DISTINCT who) FILTER (WHERE lead)::int AS ideas, COALESCE(percentile_cont(0.5) WITHIN GROUP (ORDER BY seconds), 0)::int AS seconds`;
  // Three months are shown as weeks, or the bars get too thin.
  const step = n === 90 ? 7 : 1, bars = n === 90 ? 13 : Math.max(n, 7);
  const [sum, was, scopes, saw, left, sources, daily, pages, projects, devices, ticked, reached, countries, checks] = await Promise.all([
    one(`WITH v AS (${now}) SELECT ${total} FROM v`), one(`WITH v AS (${before}) SELECT ${total} FROM v`),
    q(`WITH v AS (${now}), ${SCOPES}, p AS (SELECT scope, who, bool_or(stayed) AS stayed, bool_or(form_started OR lead) AS started, bool_or(lead) AS sent, count(*) FILTER (WHERE COALESCE(clicked, ad)) AS clicks, max(NULLIF(COALESCE(ad_from, campaign), '')) AS name, max(ad_by) AS "by" FROM s GROUP BY scope, who)
      SELECT scope, max(name) AS name, CASE WHEN scope LIKE 'c:%' THEN max("by") END AS "by", sum(clicks)::int AS clicks, count(*)::int AS people, count(*) FILTER (WHERE stayed)::int AS stayed, count(*) FILTER (WHERE started)::int AS started, count(*) FILTER (WHERE sent)::int AS sent FROM p GROUP BY scope ORDER BY people DESC LIMIT 25`),
    q(`WITH v AS (${now}), ${SCOPES} SELECT scope, place, count(DISTINCT id)::int AS n FROM (SELECT scope, id, unnest(seen) AS place FROM s UNION ALL SELECT scope, id, 'stage' FROM s WHERE landing IN ${LIVING} UNION ALL SELECT s.scope, s.id, g.path FROM s JOIN visit_pages g ON g.visit_id = s.id WHERE g.path NOT IN ${LIVING}) x GROUP BY 1, 2`),
    q(`WITH v AS (${now}), ${SCOPES} SELECT scope, left_at AS place, count(*)::int AS n FROM s WHERE NOT lead AND device IS NOT NULL GROUP BY 1, 2`),
    q(`WITH v AS (${now}) SELECT CASE WHEN camp IS NOT NULL THEN 'ads' ELSE source END AS source, count(DISTINCT who)::int AS people, count(DISTINCT who) FILTER (WHERE came_back)::int AS came_back, count(DISTINCT who) FILTER (WHERE lead)::int AS ideas FROM v GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 12`),
    q(`WITH v AS (SELECT *, COALESCE(visitor_id, id) AS who, (started_at AT TIME ZONE ${TZ})::date AS day FROM visits WHERE started_at >= ${start(bars * step - 1)} AND ${PERSON()}) SELECT to_char(d, 'YYYY-MM-DD') AS day, count(DISTINCT v.who)::int AS people, count(DISTINCT v.who) FILTER (WHERE v.lead)::int AS ideas FROM generate_series((${today} - ${bars * step - 1})::timestamp, ${today}::timestamp, interval '${step} days') d LEFT JOIN v ON v.day >= d::date AND v.day < d::date + ${step} GROUP BY d ORDER BY d`),
    q(`WITH v AS (${now}) SELECT g.path, count(DISTINCT v.who)::int AS people, percentile_cont(0.5) WITHIN GROUP (ORDER BY g.seconds)::int AS seconds, count(*) FILTER (WHERE g.n = v.pages AND NOT v.lead)::int AS left FROM v JOIN visit_pages g ON g.visit_id = v.id GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 14`),
    q(`WITH v AS (${now}) SELECT p AS id, count(DISTINCT who)::int AS people FROM v, unnest(projects) p GROUP BY p ORDER BY 2 DESC, 1`),
    q(`WITH v AS (${now}) SELECT COALESCE(system, device, '?') AS device, count(DISTINCT who)::int AS people, count(DISTINCT who) FILTER (WHERE stayed)::int AS stayed, count(DISTINCT who) FILTER (WHERE lead)::int AS ideas FROM v GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 8`),
    // Whether the phone beside the form helps: who ticked something on it, and how many of them wrote.
    q(`WITH v AS (${now}), ${SCOPES} SELECT scope, count(DISTINCT who)::int AS people, count(DISTINCT who) FILTER (WHERE lead)::int AS sent FROM s WHERE EXISTS (SELECT 1 FROM visit_pages g WHERE g.visit_id = s.id AND g.steps @> '[["tick"]]') GROUP BY 1`),
    // Who tapped the phone number, a text, WhatsApp, Instagram or the email address, or copied one of them. way is empty for all of them together.
    q(`WITH v AS (${now}), ${SCOPES}, r AS (SELECT DISTINCT s.scope, s.who, replace(e->>0, 'copy:', '') AS way FROM s JOIN visit_pages g ON g.visit_id = s.id CROSS JOIN LATERAL jsonb_array_elements(g.steps) e WHERE e->>0 IN ('tel', 'text', 'whatsapp', 'instagram', 'linkedin', 'mail', 'copy:tel', 'copy:mail'))
      SELECT scope, way, count(DISTINCT who)::int AS people FROM r GROUP BY GROUPING SETS ((scope), (scope, way)) ORDER BY scope, way IS NOT NULL, people DESC, way`),
    q(`WITH v AS (${now}) SELECT country, count(DISTINCT who)::int AS people, count(DISTINCT who) FILTER (WHERE lead)::int AS ideas FROM v WHERE country IS NOT NULL GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 12`),
    // Google's own checks of the ads that were left out, for each campaign, so the page can say why its numbers differ from Google's.
    q(`SELECT ${campaignKeySql(`COALESCE(ad_from, campaign, '')`)} AS camp, ${ranOn('visits')} AS "by", count(*)::int AS n FROM visits WHERE started_at >= ${start(n - 1)} AND robot IN ${CHECKS} GROUP BY 1, 2 ORDER BY 3 DESC`),
  ]);
  return { days: n, step, now: sum, was, scopes, saw, left, sources, daily, pages, projects, devices, ticked, reached, countries, checks };
}

const JOURNEY = `v.id, v.started_at, v.last_at, v.came_back, v.landing, v.source, v.campaign, v.term, COALESCE(v.clicked, v.ad) AS ad, COALESCE(v.ad_from, CASE WHEN v.ad THEN COALESCE(v.campaign, '') END) AS ad_from, ${ranOn('v')} AS ad_source, v.device, v.system, v.country, v.seconds, v.device IS NULL AS blind, v.seen, v.projects, v.last_section, v.form_started, v.lead, (${HERE('v')}) AS here,
  (SELECT jsonb_agg(jsonb_build_object('path', g.path, 'seconds', g.seconds, 'depth', g.depth, 'steps', (SELECT COALESCE(jsonb_agg(e ORDER BY i), '[]') FROM jsonb_array_elements(g.steps) WITH ORDINALITY x(e, i) WHERE jsonb_typeof(e->0) = 'string')) ORDER BY g.n) FROM visit_pages g WHERE g.visit_id = v.id) AS pages,
  (SELECT count(*)::int FROM visits o WHERE o.visitor_id = v.visitor_id AND o.started_at < v.started_at) AS earlier, (SELECT min(o.started_at) FROM visits o WHERE o.visitor_id = v.visitor_id) AS first_at,
  (SELECT jsonb_build_object('id', h.id, 'name', COALESCE(h.name, h.email)) FROM people h WHERE h.visit_id = v.id LIMIT 1) AS person`;
/** Single visits, the newest first, each with its whole way through the site. */
export async function recent(days: number, kind: string, n: number) {
  await markChecks();
  // checks: only Google's own checks of the ads, with what made them one. Alex's own visits show nowhere.
  const many = Math.min(300, Math.max(1, Math.round(n) || 20)), kinds: Record<string, string> = { ads: `AND (v.ad OR v.ad_from IS NOT NULL)`, started: `AND v.form_started AND NOT v.lead`, sent: `AND v.lead` }, only = Object.hasOwn(kinds, kind) ? kinds[kind] : '' /* ?who=constructor would put a function into the SQL */, who = kind === 'checks' ? `v.robot IN ${CHECKS}` : PERSON('v');
  const rows = await q(`SELECT ${JOURNEY}, v.robot FROM visits v WHERE v.started_at >= ${start(span(days) - 1)} AND ${who} ${only} ORDER BY v.started_at DESC, v.id LIMIT ${many + 1}`);
  return { visits: rows.slice(0, many), more: rows.length > many };
}
/** Who is here at this moment, and today so far. Asked for every few seconds, so it stays small. */
export async function live() {
  const [here, day, ads, last, seen] = await Promise.all([
    q(`SELECT ${JOURNEY} FROM visits v WHERE ${HERE('v')} AND ${PERSON('v')} ORDER BY v.started_at DESC LIMIT 20`),
    one(`SELECT count(DISTINCT COALESCE(visitor_id, id))::int AS people, count(DISTINCT COALESCE(visitor_id, id)) FILTER (WHERE lead)::int AS ideas FROM visits WHERE started_at >= ${start(0)} AND ${PERSON()}`),
    one(`SELECT sum(cents)::int AS cents, sum(clicks)::int AS clicks FROM ads_days WHERE day = ${today}`),
    one(`SELECT max(last_at) AS at FROM visits WHERE device IS NOT NULL`), one(`SELECT value FROM settings WHERE key = 'ads_seen'`),
  ]);
  return { here, people: day!.people, ideas: day!.ideas, cents: ads?.cents ?? null, last: last?.at ?? null, ads_seen: seen?.value ?? null };
}
