import { test } from './clicks.js';
import { markChecks, PERSON } from './checks.js';
import { one, q, type Row } from './db.js';
import { spent } from './spend.js';
import { GOT, KEPT_TAX } from './tax.js';
import { campaignKey, CHANNELS, channelOf, onYouTube, PAID, TESTS, verdict, type Channel, type Test } from '../src/shared/channels.js';

/**
 * "Where clients come from": for each channel, and inside it for each campaign or site, the people it brought and what became of them.
 * People count in the period in which they first wrote (form, email, WhatsApp, Instagram), or were added by hand; calls, proposals, clients and money are everything that came of them since.
 * A message is linked to a visit only where that is certain: the code in a link from the site (src/shared/channels.ts), or the form, which made the person
 * (mail.ts keeps the visit only for somebody new, because anyone can type a known address there). Every other message stays where it began, and is counted as not linked.
 */
const TZ = `'America/New_York'`, DAYS = [1, 2, 7, 30, 90];
/** The first moment of the day `back` days ago, in New York. */
const start = (back: number) => `(((now() AT TIME ZONE ${TZ})::date - ${back})::timestamp AT TIME ZONE ${TZ})`;
/** Only the code as the site writes it, in capitals and in brackets: "ref" before an ordinary word ("refurbished") would link a message to a visit that a stranger named after that word. */
const CODE = '\\(ref ([A-Z2-7]{8})\\)';
/** Visits of one browser that are read for a person: its first ones. Nobody real comes back this often, but a stranger can send that many with one browser number, and each person linked to it would read them all. */
const SAME = 300;
/** Campaigns or sites shown for a channel; the rest are summed up in one line. */
const PARTS = 30;

export type Touch = 'first' | 'last';
interface Way { channel: Channel; detail: string | null }
/** started: visitors who started the form at some visit, for the stop rule of the ads (src/shared/channels.ts). */
interface Sum { visitors: number; started: number; ideas: number; calls: number; proposals: number; won: number; cents: number; cost: number | null }
const zero = (): Sum => ({ visitors: 0, started: 0, ideas: 0, calls: 0, proposals: 0, won: 0, cents: 0, cost: null });

/** Where a visit came from. Visits from before December 18, 2026 have no channel yet, so it is read from what they kept, the same way. */
export function wayOf(v: Row): Way {
  if (v.channel && v.channel in CHANNELS) return { channel: v.channel, detail: v.detail ?? null };
  // Its own source was handed to an earlier ad (mail.ts): it came back by itself, and the ad is counted at its own visit.
  if (v.clicked === false && v.ad) return { channel: 'direct', detail: null };
  const own = v.clicked ?? v.ad, source = String((own && v.ad_source) || v.source || '');
  if (source === '?') return { channel: 'unknown', detail: null };
  if (!own && (!source || source === 'Direct')) return { channel: 'direct', detail: null };
  return channelOf({ source, medium: own ? 'cpc' : null, campaign: own ? v.campaign : null, click: own && source === 'Google' ? 'gclid' : null });
}
/** What brought a person: their linked visits up to the moment they first wrote, oldest first. */
export function touchOf(visits: Row[], at: Date, touch: Touch): Way | null {
  const before = visits.filter((v) => +new Date(v.started_at) <= +at + 60_000).sort((a, b) => +new Date(a.started_at) - +new Date(b.started_at)).map(wayOf);
  if (!before.length) return null;
  // The last way in that wasn't typing the address: coming back by itself doesn't take the credit from the ad or link before.
  return touch === 'first' ? before[0] : [...before].reverse().find((w) => w.channel !== 'direct') ?? before.at(-1)!;
}
const WROTE: Record<string, Channel> = { email: 'email', whatsapp: 'whatsapp', instagram: 'instagram-dm' };

/**
 * For the inbox list: where the people of the visits their ideas came with found Alex. The first way in of that browser, and the last one before
 * the idea (touchOf), only one where both are the same or the first says nothing. One query for the whole list, a dozen visits each at most.
 */
export async function cameFrom(ids: string[]) {
  const out = new Map<string, Way[]>(), all = [...new Set(ids.filter(Boolean))];
  if (!all.length) return out;
  const rows = await q(`SELECT f.id AS of, w.* FROM visits f CROSS JOIN LATERAL (
      SELECT f.id, f.started_at, f.channel, f.detail, f.source, f.campaign, f.clicked, f.ad, f.ad_source
      UNION ALL (SELECT id, started_at, channel, detail, source, campaign, clicked, ad, ad_source FROM visits WHERE visitor_id = f.visitor_id ORDER BY started_at LIMIT 1)
      UNION ALL (SELECT id, started_at, channel, detail, source, campaign, clicked, ad, ad_source FROM visits WHERE visitor_id = f.visitor_id AND started_at <= f.started_at ORDER BY started_at DESC LIMIT 10)) w
    WHERE f.id = ANY($1::text[])`, [all]);
  const by = new Map<string, Map<string, Row>>();
  for (const r of rows) { const m = by.get(r.of) ?? new Map(); m.set(r.id, r); by.set(r.of, m); }
  for (const [id, m] of by) {
    const list = [...m.values()], now = new Date(), a = touchOf(list, now, 'first'), b = touchOf(list, now, 'last');
    if (!a || !b) continue;
    out.set(id, a.channel === b.channel && a.detail === b.detail ? [b] : ['direct', 'unknown'].includes(a.channel) ? [b] : [a, b]);
  }
  return out;
}

/** A period: a number of days up to today, or this month so far ('month'). Anything else is all of the time. */
export type Period = number | 'month';
/**
 * With `tests`, also where each paid place stands against its plan (TESTS): counted since it began, by the last ad clicked, as the plans count.
 * That is a second count of all of the time, so only the page asks for it.
 */
export async function channels(days: Period, touch: Touch, o: { tests?: boolean } = {}) {
  const r = await count(days, touch);
  if (!o.tests) return r;
  const all = r.days === 0 && !r.month && touch === 'last' ? r : await count(0, 'last'), [t] = await q(`SELECT to_char((now() AT TIME ZONE ${TZ})::date, 'YYYY-MM-DD') AS today`);
  const tests = await Promise.all(Object.entries(TESTS as Record<string, Test>).map(async ([key, plan]) => {
    const row = all.rows.find((x) => x.key === key), done = { cost: row?.cost ?? 0, visitors: row?.visitors ?? 0, started: row?.started ?? 0, ideas: row?.ideas ?? 0, calls: row?.calls ?? 0, won: row?.won ?? 0, parts: row?.parts ?? [], ...(key === 'instagram-ads' ? { dms: await dms(plan) } : {}) };
    return { key, name: CHANNELS[key as Channel], plan, ...verdict(plan, done, t.today), spent: done.cost, ideas: done.ideas, won: done.won, ...(done.dms !== undefined ? { dms: done.dms } : {}) };
  }));
  return { ...r, today: t.today, tests };
}

/**
 * New people whose first message was an Instagram DM during an Instagram ads test, with no visit linked to them (no code in a link, no ad that Meta named): they may have come from the ad.
 * Junk doesn't count, nor what Alex's own test sent.
 */
async function dms(plan: Test): Promise<number> {
  const r = await one(`SELECT count(*)::int AS n FROM people h JOIN LATERAL (SELECT t.channel, m.created_at FROM messages m JOIN threads t ON t.id = m.thread_id WHERE t.person_id = h.id AND m.direction = 'in' AND t.folder <> 'junk' ORDER BY m.created_at, m.id LIMIT 1) f ON true
    WHERE f.channel = 'instagram' AND h.visit_id IS NULL AND NOT h.is_test AND f.created_at >= ($1::date::timestamp AT TIME ZONE ${TZ}) AND f.created_at < (($2::date + 1)::timestamp AT TIME ZONE ${TZ})
      AND NOT EXISTS (SELECT 1 FROM messages m JOIN threads t ON t.id = m.thread_id WHERE t.person_id = h.id AND m.direction = 'in' AND strpos(m.body, '(ref ') > 0)`, [plan.from, plan.to]);
  return r?.n ?? 0;
}

async function count(days: Period, touch: Touch) {
  await markChecks();
  const month = days === 'month', n = typeof days === 'number' && DAYS.includes(days) ? days : 0;
  const first = `date_trunc('month', now() AT TIME ZONE ${TZ})`, from = month ? `(${first} AT TIME ZONE ${TZ})` : n ? start(n - 1) : `'-infinity'::timestamptz`, day = month ? `${first}::date` : n ? `((now() AT TIME ZONE ${TZ})::date - ${n - 1})` : `'-infinity'::date`;
  const [people, links, seen, google, weeks] = await Promise.all([
    // Everybody who first wrote in this period, or was added by hand, and what came of them. A test client (people.is_test) is nobody here.
    q(`WITH h AS (SELECT h.id, h.email, h.name, h.by_hand, h.created_at, h.won_at IS NOT NULL OR h.stage = 'won' AS won,
        (SELECT m.created_at FROM messages m JOIN threads t ON t.id = m.thread_id WHERE t.person_id = h.id AND m.direction = 'in' AND t.folder <> 'junk' ORDER BY m.created_at, m.id LIMIT 1) AS first_in,
        (SELECT t.channel FROM messages m JOIN threads t ON t.id = m.thread_id WHERE t.person_id = h.id AND m.direction = 'in' AND t.folder <> 'junk' ORDER BY m.created_at, m.id LIMIT 1) AS first_way FROM people h WHERE NOT h.is_test)
      SELECT h.id::int, h.email, h.name, h.by_hand, h.won, h.first_way, COALESCE(h.first_in, h.created_at) AS at,
        EXISTS (SELECT 1 FROM events WHERE person_id = h.id AND kind = 'call') AS call, EXISTS (SELECT 1 FROM proposals WHERE person_id = h.id AND status <> 'draft') AS proposal,
        COALESCE((SELECT sum(CASE WHEN y.dispute = 'lost' THEN 0 ELSE ${GOT} - y.refunded_cents - (${KEPT_TAX}) END) FROM payments y JOIN projects p ON p.id = y.project_id WHERE p.person_id = h.id AND y.paid_on IS NOT NULL), 0)::int AS cents
      FROM h WHERE (h.first_in IS NOT NULL OR h.by_hand) AND COALESCE(h.first_in, h.created_at) >= ${from}`),
    // Their visits: the one the form came from, and those whose code stands in a message, each with every other visit of the same browser.
    // The codes are read once from each message, then looked up by the start of each visit's number in one pass: matching every message with every visit took minutes at 50,000 visits.
    q(`WITH c AS MATERIALIZED (SELECT DISTINCT t.person_id, lower(substring(m.subject || ' ' || m.body FROM $1)) AS code FROM messages m JOIN threads t ON t.id = m.thread_id
          WHERE m.direction = 'in' AND t.folder <> 'junk' AND strpos(m.subject || ' ' || m.body, '(ref ') > 0),
      l AS (SELECT id AS person_id, visit_id, 'form' AS how FROM people WHERE visit_id IS NOT NULL
        UNION SELECT c.person_id, v.id, 'code' FROM c JOIN visits v ON left(v.id, 8) = c.code
        UNION SELECT c.person_id, v.id, 'code' FROM c JOIN visits v ON substr(v.id, 6, 8) = c.code AND v.id LIKE 'early%'),
      lv AS MATERIALIZED (SELECT l.person_id, l.how, v.id, v.visitor_id FROM l JOIN visits v ON v.id = l.visit_id)
      SELECT lv.person_id::int, lv.how, w.id, w.started_at, w.channel, w.detail, w.source, w.campaign, w.clicked, w.ad, w.ad_source FROM lv JOIN visits w ON w.id = lv.id
      UNION SELECT lv.person_id::int, lv.how, w.* FROM lv CROSS JOIN LATERAL (SELECT id, started_at, channel, detail, source, campaign, clicked, ad, ad_source FROM visits WHERE visitor_id = lv.visitor_id ORDER BY started_at LIMIT ${SAME}) w`, [CODE]),
    // Everybody who visited in this period, with every visit of theirs, so that their first one is known too.
    // Google's own checks of the ads and Alex's own browser are no visitors (checks.ts).
    q(`SELECT COALESCE(visitor_id, id) AS who, started_at, channel, detail, source, campaign, clicked, ad, ad_source, form_started OR lead AS started FROM visits WHERE ${PERSON()} AND COALESCE(visitor_id, id) IN (SELECT COALESCE(visitor_id, id) FROM visits WHERE started_at >= ${from} AND ${PERSON()})`),
    // With each campaign's type, so that YouTube's campaigns count as YouTube ads.
    q(`SELECT d.campaign, max(c.kind) AS kind, sum(d.cents)::int AS cents FROM ads_days d LEFT JOIN ads_camps c ON lower(c.campaign) = lower(d.campaign) WHERE d.day >= ${day} GROUP BY d.campaign`),
    // What Alex wrote down for the weeks of this period, for each place.
    spent(day),
  ]);

  const rows = new Map<Channel, Sum & { parts: Map<string, Sum> }>(), total = zero();
  const at = (w: Way) => { let r = rows.get(w.channel); if (!r) rows.set(w.channel, (r = { ...zero(), parts: new Map() })); const k = w.detail ?? ''; let p = r.parts.get(k); if (!p) r.parts.set(k, (p = zero())); return [r, p]; };
  const add = (w: Way, f: (s: Sum) => void) => { for (const s of [...at(w), total]) f(s); };

  // Visitors: one each, by the first visit of their browser or by the last way in.
  // Lists grow in place: copying them for each visit took seconds for one browser with many visits.
  const byWho = new Map<string, Row[]>(); for (const v of seen) { const l = byWho.get(v.who); if (l) l.push(v); else byWho.set(v.who, [v]); }
  for (const list of byWho.values()) { const w = touchOf(list, new Date(), touch), on = list.some((v) => v.started); if (w) add(w, (s) => { s.visitors++; if (on) s.started++; }); }

  // People.
  const visits = new Map<number, Row[]>(), how = new Map<number, Set<string>>();
  for (const l of links) { const v = visits.get(l.person_id); if (v) v.push(l); else visits.set(l.person_id, [l]); how.set(l.person_id, (how.get(l.person_id) ?? new Set()).add(l.how)); }
  const wrote = { all: 0, code: 0, form: 0, none: 0 }, byAd: { id: number; name: string; at: string; campaign: string; call: boolean; won: boolean }[] = [];
  for (const h of people) {
    if (h.email && test(h.email)) continue;
    const mine = [...new Map((visits.get(h.id) ?? []).map((v) => [v.id, v])).values()], w = touchOf(mine, new Date(h.at), touch);
    const way: Way = w ?? { channel: WROTE[h.first_way] ?? (h.first_way ? 'unknown' : 'hand'), detail: null };
    if (WROTE[h.first_way]) { wrote.all++; if (!w) wrote.none++; else if (how.get(h.id)?.has('code')) wrote.code++; else wrote.form++; }
    // Each person from a Google ad, YouTube's included (they are Google Ads campaigns too), for the page's list of who came from which campaign.
    if (way.channel === 'google-ads' || way.channel === 'youtube-ads') byAd.push({ id: h.id, name: h.name || h.email, at: new Date(h.at).toJSON(), campaign: way.detail ?? '', call: h.call, won: h.won });
    add(way, (s) => { s.ideas++; if (h.call) s.calls++; if (h.proposal) s.proposals++; if (h.won) s.won++; s.cents += h.cents; });
  }

  // What the ads cost: Google's for each campaign (YouTube's campaigns as YouTube ads), the others for the whole place, from the weeks Alex wrote down.
  const cost = (s: Sum, c: number) => { s.cost = (s.cost ?? 0) + c; };
  for (const g of google) {
    if (!g.cents) continue;
    const channel: Channel = onYouTube(g.campaign, g.kind) ? 'youtube-ads' : 'google-ads', r = rows.get(channel), k = [...(r?.parts.keys() ?? [])].find((x) => campaignKey(x) === campaignKey(g.campaign)) ?? g.campaign;
    for (const s of [...at({ channel, detail: k }), total]) cost(s, g.cents);
  }
  for (const [c, cents] of weeks) { if (!(c in CHANNELS) || !cents) continue; const r = rows.get(c as Channel) ?? (at({ channel: c as Channel, detail: null }), rows.get(c as Channel)!); cost(r, cents); cost(total, cents); }

  const out = (s: Sum) => ({ visitors: s.visitors, started: s.started, ideas: s.ideas, calls: s.calls, proposals: s.proposals, won: s.won, cents: s.cents, cost: s.cost });
  const order = (a: Sum, b: Sum) => b.ideas - a.ideas || b.won - a.won || b.visitors - a.visitors || (b.cost ?? 0) - (a.cost ?? 0);
  // A stranger can send a source of their own with every visit: past the first ones, the rest of a channel is one line, so the page stays small.
  const few = (parts: (Sum & { name: string })[]) => {
    if (parts.length <= PARTS) return parts;
    const rest = parts.slice(PARTS - 1), sum = zero(); for (const p of rest) { for (const k of ['visitors', 'started', 'ideas', 'calls', 'proposals', 'won', 'cents'] as const) sum[k] += p[k]; if (p.cost != null) sum.cost = (sum.cost ?? 0) + p.cost; }
    return [...parts.slice(0, PARTS - 1), { name: `${rest.length.toLocaleString('en-US')} more`, ...out(sum) }];
  };
  const list = [...rows].map(([key, r]) => { const parts = [...r.parts].filter(([k]) => k || r.parts.size > 1).map(([k, p]) => ({ name: k, ...out(p) })).sort(order); return { key, name: CHANNELS[key], paid: PAID.includes(key), ...out(r), count: parts.length, parts: few(parts) }; }).sort(order);
  return { days: n, month, touch, rows: list, total: out(total), wrote, google: byAd.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 100) };
}
