import { one, q, readingOnly } from './db.js';
import { sha } from './util.js';

/**
 * Visits that were no people. Google opens every new ad's page from many places at once while it reviews the ad, with its click number in the address,
 * and leaves within a second or two. On December 17, 2026 that made "23 people came from your ads" out of 0 clicks: 12 from Afghanistan within a minute, 8 from the US within a second.
 * Such rows are kept, with what they were in `visits.robot`, and every count of people, ads, funnels and costs leaves them out:
 * - burst: 3 or more ad clicks from Google or Microsoft on the same page and campaign within 2 minutes, each under 4 seconds, without scrolling, a tap or a second page;
 * - place: an ad click from a country that no campaign is shown in;
 * - bot: an ad click from a browser that names no system at all, which every real browser does;
 * - owner: a browser in which the admin was opened (Alex's own), marked when it is opened and at every visit after that.
 * The first three are worked out again for the last days whenever the numbers are read, so a visit that turns out to be a person is counted again.
 * A browser that started the form or sent an idea is never a check, in none of its visits: an idea from a US visitor on a VPN abroad still counts, with the ad it came from.
 */
export const CHECKS = `('burst', 'place', 'bot')`;
/** A visit that counts as a person. */
export const PERSON = (v = 'visits') => `${v}.robot IS NULL`;
/** Where ads run when no campaign says it: the business serves the United States only. */
export const HOME = ['US'];
/** How long a visit stays open to a new note from its page. Before that, it may still turn out to be a person. */
const SETTLED = `interval '90 seconds'`;
/** A visit that did nothing: under 4 seconds, one page, no scroll past the first screen, no tap. */
const QUICK = (v: string) => `(${v}.seconds < 4 AND ${v}.pages <= 1 AND NOT ${v}.form_started AND NOT ${v}.lead AND cardinality(${v}.projects) = 0 AND ${v}.seen <@ ARRAY['stage']::text[]
  AND NOT EXISTS (SELECT 1 FROM visit_pages g LEFT JOIN LATERAL jsonb_array_elements(g.steps) e ON true WHERE g.visit_id = ${v}.id AND (g.n > 1 OR COALESCE(e->>0, 'stage') NOT IN ('stage', 'page'))))`;

/**
 * The countries the ads of one network are shown in, from what its script says about each campaign (ads_camps or ads_other_camps, countries: empty is everywhere, nothing is not known).
 * null: somewhere it shows everywhere, so no country is out of place.
 */
export async function shownIn(net = 'Google'): Promise<string[] | null> {
  // Only campaigns that are switched on: a paused one shows nowhere.
  const on = `COALESCE(status, 'ENABLED') = 'ENABLED'`, rows = await (net === 'Google' ? q(`SELECT countries FROM ads_camps WHERE ${on}`) : q(`SELECT countries FROM ads_other_camps WHERE net = $1 AND ${on}`, [net])).catch(() => []);
  if (rows.some((r) => Array.isArray(r.countries) && !r.countries.length)) return null;
  const known = rows.flatMap((r) => (Array.isArray(r.countries) ? r.countries : []));
  return [...new Set([...known, ...(!known.length || rows.some((r) => !Array.isArray(r.countries)) ? HOME : [])])];
}

/** What a new visit is, from what is known at its first note. The burst needs the visits around it, so it comes later. */
export function robotOf(o: { click: string; system: string | null; country: string | null; places: string[] | null }) {
  const ad = ['gclid', 'msclkid'].includes(o.click);
  if (ad && o.country && o.places && !o.places.includes(o.country)) return 'place';
  if (ad && !o.system) return 'bot';
  return null;
}

let at = 0, busy: Promise<void> | null = null;
/**
 * Marks the checks among the visits of the last three days, or of all of them the first time (the rows from before this rule).
 * Asked for before each count, at most every 20 seconds in one instance; `now` makes it look at once.
 * An agent key only reads (agentkeys.ts): it counts what the last marking left.
 */
export function markChecks(now = false): Promise<void> {
  if (readingOnly()) return Promise.resolve();
  if (busy) return busy;
  if (!now && Date.now() - at < 20_000) return Promise.resolve();
  at = Date.now();
  return (busy = mark().catch((e) => console.error('checks:', e.message)).finally(() => { busy = null; }));
}
async function mark() {
  const done = await one(`SELECT 1 FROM settings WHERE key = 'checks_marked'`), from = done ? `now() - interval '3 days'` : `'-infinity'::timestamptz`, google = await shownIn('Google'), bing = await shownIn('Bing');
  // Each visit with what it is now. A browser that started the form or sent an idea is a person in all its visits, also older ones: they are looked at again too.
  // A burst is a window of 2 minutes from one of its visits that holds 3 or more, only of ad clicks from Google or Microsoft, whose checks these are:
  // worked out with two windows over the visits in time order (ahead: how many in the 2 minutes from this one; most: the most of any that began up to 2 minutes before), not visit by visit.
  await q(`WITH w AS (SELECT v.id, v.started_at, v.landing, lower(COALESCE(v.ad_from, v.campaign, '')) AS camp, COALESCE(v.clicked, v.ad) AS paid, COALESCE(v.ad_source, v.source) AS net, v.country, v.system, v.device, v.robot, ${QUICK('v')} AS quick,
          (v.lead OR v.form_started OR (v.visitor_id IS NOT NULL AND EXISTS (SELECT 1 FROM visits o WHERE o.visitor_id = v.visitor_id AND (o.lead OR o.form_started)))) AS person
        FROM visits v WHERE v.id IN (SELECT id FROM visits WHERE started_at >= ${from} - interval '2 minutes' UNION SELECT o.id FROM visits p JOIN visits o ON o.visitor_id = p.visitor_id WHERE p.started_at >= ${from} AND (p.lead OR p.form_started))
          AND v.last_at < now() - ${SETTLED} AND (v.robot IS NULL OR v.robot IN ${CHECKS})),
      c AS (SELECT id, landing, camp, started_at FROM w WHERE quick AND paid AND net IN ('Google', 'Bing')),
      k AS (SELECT id, landing, camp, started_at, count(*) OVER (PARTITION BY landing, camp ORDER BY started_at RANGE BETWEEN CURRENT ROW AND interval '2 minutes' FOLLOWING) AS ahead FROM c),
      b AS (SELECT id FROM (SELECT id, max(ahead) OVER (PARTITION BY landing, camp ORDER BY started_at RANGE BETWEEN interval '2 minutes' PRECEDING AND CURRENT ROW) AS most FROM k) z WHERE most >= 3),
      n AS (SELECT w.id, w.robot AS was, CASE WHEN w.person THEN NULL WHEN w.id IN (SELECT id FROM b) THEN 'burst'
          WHEN w.paid AND w.country IS NOT NULL AND ((w.net = 'Google' AND $1::text[] IS NOT NULL AND NOT (w.country = ANY($1::text[]))) OR (w.net = 'Bing' AND $2::text[] IS NOT NULL AND NOT (w.country = ANY($2::text[])))) THEN 'place'
          WHEN w.paid AND w.net IN ('Google', 'Bing') AND w.system IS NULL AND w.device IS NOT NULL THEN 'bot' END AS robot FROM w WHERE w.started_at >= ${from} OR w.person)
    UPDATE visits v SET robot = n.robot FROM n WHERE v.id = n.id AND n.robot IS DISTINCT FROM n.was`, [google, bing]);
  if (!done) await q(`INSERT INTO settings VALUES ('checks_marked', to_jsonb(now())) ON CONFLICT (key) DO NOTHING`);
}

/** The admin was opened in this browser: its visits are Alex's own, before and after. */
export async function mine(visitor: unknown) {
  if (typeof visitor !== 'string' || !/^[\w-]{16,40}$/.test(visitor)) return { ok: false };
  await q(`INSERT INTO visitors (id, owner) VALUES ($1, true) ON CONFLICT (id) DO UPDATE SET owner = true`, [visitor]);
  await q(`UPDATE visits SET robot = 'owner' WHERE visitor_id = $1 AND robot IS DISTINCT FROM 'owner'`, [visitor]);
  return { ok: true };
}

/** The page was opened in a browser that is signed in to the admin. Read here and not in auth.ts, which would bring the mail into the counting of visits. */
export async function ownerHere(req: Request) {
  const t = (req.headers.get('cookie') ?? '').split(/;\s*/).map((c) => c.match(/^(?:__Host-)?gerz=([\w-]{20,100})$/)?.[1]).find(Boolean);
  return !!t && !!(await one(`SELECT 1 FROM sessions WHERE token_hash = $1 AND expires_at > now()`, [sha(t)]).catch(() => undefined));
}
