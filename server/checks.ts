import { one, q } from './db.js';
import { sha } from './util.js';

/**
 * Visits that were no people. Google opens every new ad's page from many places at once while it reviews the ad, with its click number in the address,
 * and leaves within a second or two. On December 17, 2026 that made "23 people came from your ads" out of 0 clicks: 12 from Afghanistan within a minute, 8 from the US within a second.
 * Such rows are kept, with what they were in `visits.robot`, and every count of people, ads, funnels and costs leaves them out:
 * - burst: 3 or more visits on the same page and campaign within 2 minutes, each under 4 seconds, without scrolling, a tap or a second page;
 * - place: an ad click from a country that no campaign is shown in;
 * - bot: an ad click from a browser that names no system at all, which every real browser does;
 * - owner: a browser in which the admin was opened (Alex's own), marked when it is opened and at every visit after that.
 * The first three are worked out again for the last days whenever the numbers are read, so a visit that turns out to be a person is counted again.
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
 */
export function markChecks(now = false): Promise<void> {
  if (busy) return busy;
  if (!now && Date.now() - at < 20_000) return Promise.resolve();
  at = Date.now();
  return (busy = mark().catch((e) => console.error('checks:', e.message)).finally(() => { busy = null; }));
}
async function mark() {
  const done = await one(`SELECT 1 FROM settings WHERE key = 'checks_marked'`), from = done ? `now() - interval '3 days'` : `'-infinity'::timestamptz`, google = await shownIn('Google'), bing = await shownIn('Bing');
  // Each visit with what it is now; a burst is a window of 2 minutes from one of its visits that holds 3 or more.
  await q(`WITH w AS (SELECT v.id, v.started_at, v.landing, lower(COALESCE(v.ad_from, v.campaign, '')) AS camp, COALESCE(v.clicked, v.ad) AS paid, COALESCE(v.ad_source, v.source) AS net, v.country, v.system, v.device, v.robot, ${QUICK('v')} AS quick
        FROM visits v WHERE v.started_at >= ${from} - interval '2 minutes' AND v.last_at < now() - ${SETTLED} AND (v.robot IS NULL OR v.robot IN ${CHECKS})),
      c AS (SELECT * FROM w WHERE quick AND (paid OR camp <> '')),
      b AS (SELECT DISTINCT y.id FROM c x JOIN c y ON y.landing IS NOT DISTINCT FROM x.landing AND y.camp = x.camp AND y.started_at >= x.started_at AND y.started_at <= x.started_at + interval '2 minutes'
        WHERE (SELECT count(*) FROM c z WHERE z.landing IS NOT DISTINCT FROM x.landing AND z.camp = x.camp AND z.started_at >= x.started_at AND z.started_at <= x.started_at + interval '2 minutes') >= 3),
      n AS (SELECT w.id, w.robot AS was, CASE WHEN w.id IN (SELECT id FROM b) THEN 'burst'
          WHEN w.paid AND w.country IS NOT NULL AND ((w.net = 'Google' AND $1::text[] IS NOT NULL AND NOT (w.country = ANY($1::text[]))) OR (w.net = 'Bing' AND $2::text[] IS NOT NULL AND NOT (w.country = ANY($2::text[])))) THEN 'place'
          WHEN w.paid AND w.net IN ('Google', 'Bing') AND w.system IS NULL AND w.device IS NOT NULL THEN 'bot' END AS robot FROM w WHERE w.started_at >= ${from})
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
