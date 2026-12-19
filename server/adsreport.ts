import { one, q, type Row } from './db.js';
import { channels, type Period, type Touch } from './channels.js';
import { CHECKS } from './checks.js';
import { ranOn } from './stats.js';
import { campaignKey } from '../src/shared/channels.js';

/**
 * Google Ads, one campaign at a time, for decisions: what Google says it cost and brought (money.ts keeps what the script sends),
 * beside what came of it here, from "Where clients come from" (channels.ts): ideas, calls and clients by the campaign of the visit (utm_campaign, gclid).
 * Ideas can't be split by network: a click on Performance Max doesn't say where it was shown. Google's own count (conv) can.
 */
const TZ = `'America/New_York'`, TODAY = `(now() AT TIME ZONE ${TZ})::date`;
/** Google's names of networks, in plain words. */
export const NETS: Record<string, string> = { SEARCH: 'Google search', SEARCH_PARTNERS: 'Search partners', YOUTUBE: 'YouTube', CONTENT: 'Display (sites and apps)', GMAIL: 'Gmail', DISCOVER: 'Discover', MAPS: 'Maps', GOOGLE_TV: 'Google TV', GOOGLE_OWNED_CHANNELS: 'YouTube, Gmail and Discover', MIXED: 'Not split by Google' };
const sum = `sum(clicks)::int AS clicks, sum(views)::int AS views, sum(cents)::int AS cents, sum(conv)::real AS conv`;
/** Campaigns match without capitals, and through their other names (YouTube-ads is Video-ads). */
const low = campaignKey;
const nums = (r: Row | undefined) => ({ clicks: r?.clicks ?? 0, views: r?.views ?? 0, cents: r?.cents ?? 0, conv: r?.conv ?? null });

export async function adsReport(days: Period, touch: Touch) {
  const month = days === 'month', n = typeof days === 'number' && [7, 30, 90].includes(days) ? days : 0, from = month ? `date_trunc('month', now() AT TIME ZONE ${TZ})::date` : n ? `(${TODAY} - ${n - 1})` : `'-infinity'::date`;
  const [camps, sums, nets, words, seen, missing, here, places, checks] = await Promise.all([
    q(`SELECT campaign, kind, status, state, reasons, budget, share, lost_budget, lost_rank FROM ads_camps`),
    q(`SELECT campaign, ${sum} FROM ads_days WHERE day >= ${from} GROUP BY campaign`),
    q(`SELECT campaign, net, ${sum} FROM ads_nets WHERE day >= ${from} GROUP BY campaign, net`),
    // The searches that cost the most. The page shows the first ones, the rest on request.
    q(`SELECT words, campaign, ${sum} FROM ads_words WHERE day >= ${from} GROUP BY words, campaign ORDER BY 5 DESC, 3 DESC, 1 LIMIT 300`),
    one(`SELECT value #>> '{}' AS at FROM settings WHERE key = 'ads_seen'`), one(`SELECT value FROM settings WHERE key = 'ads_missing'`),
    channels(month ? 'month' : n, touch),
    q(`SELECT place, name, type, url, views FROM ads_places ORDER BY views DESC, place LIMIT 100`),
    // Google's own checks of each campaign's ads, which this site left out (checks.ts): they are why its count of visits can be higher than Google's of clicks.
    q(`SELECT max(COALESCE(NULLIF(ad_from, ''), campaign, '')) AS campaign, count(*)::int AS n FROM visits WHERE robot IN ${CHECKS} AND ${ranOn('visits')} = 'Google' AND (started_at AT TIME ZONE ${TZ})::date >= ${from} GROUP BY lower(COALESCE(NULLIF(ad_from, ''), campaign, ''))`),
  ]);
  // YouTube's campaigns are Google Ads campaigns too: their ideas stand beside their costs here, while the page above counts them as YouTube ads.
  const parts: { name: string; visitors: number; ideas: number; calls: number; won: number }[] = [];
  for (const p of here.rows.filter((r) => r.key === 'google-ads' || r.key === 'youtube-ads').flatMap((r) => r.parts)) { const x = parts.find((y) => low(y.name) === low(p.name)); if (x) { x.visitors += p.visitors; x.ideas += p.ideas; x.calls += p.calls; x.won += p.won; } else parts.push({ name: p.name, visitors: p.visitors, ideas: p.ideas, calls: p.calls, won: p.won }); }
  // One line for each campaign Google knows or an idea named, matched without regard to capitals, as channels.ts does.
  const names = new Map<string, string>(); for (const name of [...camps.map((c) => c.campaign), ...sums.map((s) => s.campaign), ...parts.map((p) => p.name), ...checks.map((c) => c.campaign)]) if (!names.has(low(name))) names.set(low(name), name);
  const list = [...names].map(([k, name]) => {
    // A campaign's cost under each of its names together (YouTube-ads and Video-ads).
    const gs = sums.filter((x) => low(x.campaign) === k), g = gs.length ? { clicks: gs.reduce((n, x) => n + x.clicks, 0), views: gs.reduce((n, x) => n + x.views, 0), cents: gs.reduce((n, x) => n + x.cents, 0), conv: gs.some((x) => x.conv != null) ? gs.reduce((n, x) => n + (x.conv ?? 0), 0) : null } : undefined;
    const c = camps.find((x) => low(x.campaign) === k), p = parts.find((x) => low(x.name) === k), robots = checks.filter((x) => low(x.campaign) === k).reduce((n, x) => n + x.n, 0);
    return { name: name || '', kind: c?.kind ?? null, status: c?.status ?? null, state: c?.state ?? null, reasons: c?.reasons ?? [], budget: c?.budget ?? null, share: c?.share ?? null, lostBudget: c?.lost_budget ?? null, lostRank: c?.lost_rank ?? null,
      ...nums(g), /** People seen here from it, and Google's own checks that were left out. */ visitors: p?.visitors ?? 0, checks: robots, ideas: p?.ideas ?? 0, calls: p?.calls ?? 0, won: p?.won ?? 0,
      nets: nets.filter((x) => low(x.campaign) === k).map((x) => ({ net: x.net, name: NETS[x.net] ?? 'Other', ...nums(x) })).sort((a, b) => b.cents - a.cents || b.views - a.views) };
  }).sort((a, b) => b.cents - a.cents || b.ideas - a.ideas || a.name.localeCompare(b.name));
  return { days: n, month, touch, seen: seen?.at ?? null, missing: (missing?.value ?? []) as string[], campaigns: seen ? list : list.filter((c) => c.ideas || c.checks), words: words.map((w) => ({ words: w.words, campaign: w.campaign, ...nums(w) })), people: here.google ?? [], places };
}

/** For Today: what Google Ads cost yesterday and what it brought. Ideas are those of people who first wrote yesterday. */
export async function yesterday() {
  const [g, two, one_, seen, dark] = await Promise.all([
    q(`SELECT campaign, sum(clicks)::int AS clicks, sum(cents)::int AS cents FROM ads_days WHERE day = ${TODAY} - 1 GROUP BY campaign`),
    channels(2, 'first'), channels(1, 'first'), one(`SELECT 1 FROM settings WHERE key = 'ads_seen'`), unseen(),
  ]);
  const google = (d: Awaited<ReturnType<typeof channels>>) => d.rows.filter((r) => r.key === 'google-ads' || r.key === 'youtube-ads').flatMap((r) => r.parts);
  const ideas = (d: Awaited<ReturnType<typeof channels>>) => new Map(google(d).map((p) => [low(p.name), p.ideas]));
  const a = ideas(two), b = ideas(one_), each = [...new Set([...g.map((x) => low(x.campaign)), ...a.keys()])].map((k) => {
    const x = g.find((r) => low(r.campaign) === k);
    return { name: x?.campaign ?? google(two).find((p) => low(p.name) === k)?.name ?? k, cents: x?.cents ?? 0, clicks: x?.clicks ?? 0, ideas: (a.get(k) ?? 0) - (b.get(k) ?? 0) };
  }).filter((c) => c.name);
  // The best: most ideas, then the cheaper one; without ideas, most clicks.
  const best = [...each].sort((x, y) => y.ideas - x.ideas || (y.ideas ? x.cents - y.cents : y.clicks - x.clicks))[0];
  return { seen: !!seen, dark, cents: each.reduce((s, c) => s + c.cents, 0), clicks: each.reduce((s, c) => s + c.clicks, 0), ideas: each.reduce((s, c) => s + c.ideas, 0), best: best && (best.ideas || best.clicks) ? best : null };
}

/**
 * Google shows none of the ads: campaigns are switched on, but none of them was shown yesterday or today, for at least a day since Google first sent them, while its script still runs.
 * With what Google says about each campaign now (ads_camps), so Today can say why. Nothing when the script is quiet: then the hourly check says that.
 */
export async function unseen() {
  const r = await one(`SELECT (SELECT COALESCE(sum(views), 0) FROM ads_days WHERE day >= ${TODAY} - 1)::int AS views,
      LEAST((SELECT (value #>> '{}')::timestamptz FROM settings WHERE key = 'ads_first'), (SELECT min(day)::timestamptz FROM ads_days)) AS since,
      (SELECT (value #>> '{}')::timestamptz FROM settings WHERE key = 'ads_seen') AS seen,
      (SELECT jsonb_agg(jsonb_build_object('name', campaign, 'state', state, 'reasons', reasons) ORDER BY campaign) FROM ads_camps WHERE status = 'ENABLED') AS camps`);
  const camps = (r?.camps ?? []) as { name: string; state: string | null; reasons: string[] }[];
  if (!r || !camps.length || r.views > 0 || !r.since || !r.seen || Date.now() - +new Date(r.since) < 24 * 3_600_000 || Date.now() - +new Date(r.seen) > 6 * 3_600_000) return null;
  return { camps };
}
