import { one, q, type Row } from './db.js';
import { channels, type Period, type Touch } from './channels.js';

/**
 * Google Ads, one campaign at a time, for decisions: what Google says it cost and brought (money.ts keeps what the script sends),
 * beside what came of it here, from "Where clients come from" (channels.ts): ideas, calls and clients by the campaign of the visit (utm_campaign, gclid).
 * Ideas can't be split by network: a click on Performance Max doesn't say where it was shown. Google's own count (conv) can.
 */
const TZ = `'America/New_York'`, TODAY = `(now() AT TIME ZONE ${TZ})::date`;
/** Google's names of networks, in plain words. */
export const NETS: Record<string, string> = { SEARCH: 'Google search', SEARCH_PARTNERS: 'Search partners', YOUTUBE: 'YouTube', CONTENT: 'Display (sites and apps)', GMAIL: 'Gmail', DISCOVER: 'Discover', MAPS: 'Maps', GOOGLE_TV: 'Google TV', GOOGLE_OWNED_CHANNELS: 'YouTube, Gmail and Discover', MIXED: 'Not split by Google' };
const sum = `sum(clicks)::int AS clicks, sum(views)::int AS views, sum(cents)::int AS cents, sum(conv)::real AS conv`;
const low = (s: unknown) => String(s ?? '').toLowerCase();
const nums = (r: Row | undefined) => ({ clicks: r?.clicks ?? 0, views: r?.views ?? 0, cents: r?.cents ?? 0, conv: r?.conv ?? null });

export async function adsReport(days: Period, touch: Touch) {
  const month = days === 'month', n = typeof days === 'number' && [7, 30, 90].includes(days) ? days : 0, from = month ? `date_trunc('month', now() AT TIME ZONE ${TZ})::date` : n ? `(${TODAY} - ${n - 1})` : `'-infinity'::date`;
  const [camps, sums, nets, words, seen, missing, here, places] = await Promise.all([
    q(`SELECT campaign, kind, status, state, reasons, budget, share, lost_budget, lost_rank FROM ads_camps`),
    q(`SELECT campaign, ${sum} FROM ads_days WHERE day >= ${from} GROUP BY campaign`),
    q(`SELECT campaign, net, ${sum} FROM ads_nets WHERE day >= ${from} GROUP BY campaign, net`),
    // The searches that cost the most. The page shows the first ones, the rest on request.
    q(`SELECT words, campaign, ${sum} FROM ads_words WHERE day >= ${from} GROUP BY words, campaign ORDER BY 5 DESC, 3 DESC, 1 LIMIT 300`),
    one(`SELECT value #>> '{}' AS at FROM settings WHERE key = 'ads_seen'`), one(`SELECT value FROM settings WHERE key = 'ads_missing'`),
    channels(month ? 'month' : n, touch),
    q(`SELECT place, name, type, url, views FROM ads_places ORDER BY views DESC, place LIMIT 100`),
  ]);
  // YouTube's campaigns are Google Ads campaigns too: their ideas stand beside their costs here, while the page above counts them as YouTube ads.
  const parts: { name: string; ideas: number; calls: number; won: number }[] = [];
  for (const p of here.rows.filter((r) => r.key === 'google-ads' || r.key === 'youtube-ads').flatMap((r) => r.parts)) { const x = parts.find((y) => low(y.name) === low(p.name)); if (x) { x.ideas += p.ideas; x.calls += p.calls; x.won += p.won; } else parts.push({ name: p.name, ideas: p.ideas, calls: p.calls, won: p.won }); }
  // One line for each campaign Google knows or an idea named, matched without regard to capitals, as channels.ts does.
  const names = new Map<string, string>(); for (const name of [...camps.map((c) => c.campaign), ...sums.map((s) => s.campaign), ...parts.map((p) => p.name)]) if (!names.has(low(name))) names.set(low(name), name);
  const list = [...names].map(([k, name]) => {
    const c = camps.find((x) => low(x.campaign) === k), g = sums.find((x) => low(x.campaign) === k), p = parts.find((x) => low(x.name) === k);
    return { name: name || '', kind: c?.kind ?? null, status: c?.status ?? null, state: c?.state ?? null, reasons: c?.reasons ?? [], budget: c?.budget ?? null, share: c?.share ?? null, lostBudget: c?.lost_budget ?? null, lostRank: c?.lost_rank ?? null,
      ...nums(g), ideas: p?.ideas ?? 0, calls: p?.calls ?? 0, won: p?.won ?? 0,
      nets: nets.filter((x) => low(x.campaign) === k).map((x) => ({ net: x.net, name: NETS[x.net] ?? 'Other', ...nums(x) })).sort((a, b) => b.cents - a.cents || b.views - a.views) };
  }).sort((a, b) => b.cents - a.cents || b.ideas - a.ideas || a.name.localeCompare(b.name));
  return { days: n, month, touch, seen: seen?.at ?? null, missing: (missing?.value ?? []) as string[], campaigns: seen ? list : list.filter((c) => c.ideas), words: words.map((w) => ({ words: w.words, campaign: w.campaign, ...nums(w) })), people: here.google ?? [], places };
}

/** For Today: what Google Ads cost yesterday and what it brought. Ideas are those of people who first wrote yesterday. */
export async function yesterday() {
  const [g, two, one_, seen] = await Promise.all([
    q(`SELECT campaign, sum(clicks)::int AS clicks, sum(cents)::int AS cents FROM ads_days WHERE day = ${TODAY} - 1 GROUP BY campaign`),
    channels(2, 'first'), channels(1, 'first'), one(`SELECT 1 FROM settings WHERE key = 'ads_seen'`),
  ]);
  const google = (d: Awaited<ReturnType<typeof channels>>) => d.rows.filter((r) => r.key === 'google-ads' || r.key === 'youtube-ads').flatMap((r) => r.parts);
  const ideas = (d: Awaited<ReturnType<typeof channels>>) => new Map(google(d).map((p) => [low(p.name), p.ideas]));
  const a = ideas(two), b = ideas(one_), each = [...new Set([...g.map((x) => low(x.campaign)), ...a.keys()])].map((k) => {
    const x = g.find((r) => low(r.campaign) === k);
    return { name: x?.campaign ?? google(two).find((p) => low(p.name) === k)?.name ?? k, cents: x?.cents ?? 0, clicks: x?.clicks ?? 0, ideas: (a.get(k) ?? 0) - (b.get(k) ?? 0) };
  }).filter((c) => c.name);
  // The best: most ideas, then the cheaper one; without ideas, most clicks.
  const best = [...each].sort((x, y) => y.ideas - x.ideas || (y.ideas ? x.cents - y.cents : y.clicks - x.clicks))[0];
  return { seen: !!seen, cents: each.reduce((s, c) => s + c.cents, 0), clicks: each.reduce((s, c) => s + c.clicks, 0), ideas: each.reduce((s, c) => s + c.ideas, 0), best: best && (best.ideas || best.clicks) ? best : null };
}
