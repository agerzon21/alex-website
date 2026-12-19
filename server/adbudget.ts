import { one, q, tx, type Row } from './db.js';
import { BING_FROM } from './bing.js';
import { channels } from './channels.js';
import { campaignKey } from '../src/shared/channels.js';
import { Fail, str } from './util.js';

/**
 * The ad budget on Costs (src/admin/AdBudget.tsx; Alex, December 18, 2026, #193): what each campaign is planned to cost, what it spent, and the free credits next to it,
 * so it is plain how much of the money comes back. Only a plan: nothing here changes an ad account, and no network is ever asked anything.
 * Spending comes from what is already here: Google's script (ads_days), Microsoft's (ads_other_days, bing.ts), and the weeks written down by hand (ad_spend, spend.ts).
 * Days in New York, money in cents.
 */
const TZ = `'America/New_York'`;
/** The networks, their names, and the channels of "Where clients come from" whose ideas they bring. */
export const NETS: Record<string, { name: string; ch: string[] }> = {
  Google: { name: 'Google Ads', ch: ['google-ads', 'youtube-ads'] }, Bing: { name: 'Microsoft Ads', ch: ['microsoft-ads'] }, Instagram: { name: 'Instagram', ch: ['instagram-ads'] },
  Reddit: { name: 'Reddit', ch: ['reddit-ads'] }, Facebook: { name: 'Facebook', ch: ['facebook-ads'] }, Other: { name: 'Other ads', ch: ['other-ads'] },
};
/** Written down by hand for the whole place, not per campaign (spend.ts). */
const HAND: Record<string, string> = { Bing: 'microsoft-ads', Instagram: 'instagram-ads', Reddit: 'reddit-ads', Facebook: 'facebook-ads', Other: 'other-ads' };
const STATES = ['on', 'wait', 'hold', 'later'];

/** What Alex decided by December 18, 2026, and what runs that night (docs/redesign: index.html "instagramads" and "channels", QUEUE.md, CHROME-NEXT.md, ads/PLAN.md), written in once. */
const SEED_PLANS: [string, string, number, string | null, string | null, string, boolean, string][] = [
  ['Google', 'Booking-sites', 1000, '2026-12-17', '2027-02-14', 'on', true, ''],
  ['Google', 'App-ideas', 800, '2026-12-17', '2027-02-14', 'on', true, ''],
  ['Google', 'New-website', 400, '2026-12-17', '2027-02-14', 'on', true, ''],
  ['Google', 'Picture-ads', 800, '2026-12-17', '2027-02-14', 'wait', true, 'Waiting for the first lead: Performance Max barely spends until a lead is imported, so its $8 a day isn’t counted on'],
  ['Google', 'Local-visits', 500, '2026-12-18', '2027-02-14', 'on', true, 'Search within 50 miles, running since December 18'],
  ['Google', 'Video-ads', 800, '2026-12-19', '2027-02-16', 'on', false, 'Demand Gen, Maximize clicks. To confirm until Alex presses Publish. Until its links say Video-ads, visits from YouTube-ads count as it'],
  ['Bing', 'Booking-sites', 1100, '2026-12-26', '2027-01-24', 'on', false, 'Sized so the $750 of the offer is spent inside its 30 days'],
  ['Bing', 'App-ideas', 800, '2026-12-26', '2027-01-24', 'on', false, ''],
  ['Bing', 'New-website', 600, '2026-12-26', '2027-01-24', 'on', false, ''],
  ['Instagram', 'Instagram-ads', 1000, null, null, 'hold', true, 'On hold, not set up. Comes back later, together with Reddit'],
  ['Reddit', 'Reddit-ads', 1000, null, null, 'later', true, 'Later, together with Instagram'],
];
const SEED_OFFERS: [string, string, number, string, string, number, number | null, boolean, string][] = [
  ['Google', 'New-advertiser offer', 150000, '2026-12-16', '2027-02-14', 100000, 60, true, 'Active since Dec 16 (Billing, Promotions). Likely, not certain: one credit per customer, and Google checks after the spending. It arrives within 42 days after the $1,500, then lasts about 60 days. Taxes don’t count'],
  ['Bing', 'Sign-up offer', 75000, '2026-12-26', '2027-01-24', 150000, null, false, 'To confirm when the account exists: how many days to spend the $750 (from sign-up or from the first ad), when the credit expires, new accounts only. The credit only pays for later clicks'],
];
async function seed() {
  await tx(async () => {
    const fresh = await q(`INSERT INTO settings VALUES ('adbudget_seeded', to_jsonb(now())) ON CONFLICT (key) DO NOTHING RETURNING key`);
    if (!fresh.length) return;
    for (const p of SEED_PLANS) await q(`INSERT INTO ad_plans (net, campaign, daily, starts, ends, state, sure, note) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`, p);
    // Microsoft's amount and last day, if already typed on "Where clients come from" (bing.ts), win over the guess.
    // It was read off Billing, so it is in the account: it counts from Microsoft's first day of spending, as the Microsoft Ads block has counted it, so its numbers stay as they were.
    const typed = (await one(`SELECT value FROM settings WHERE key = 'bing_credit'`))?.value as { cents?: number; ends?: string } | undefined;
    const since = typed?.cents ? (await one(`SELECT to_char(COALESCE(min(day), (now() AT TIME ZONE ${TZ})::date), 'YYYY-MM-DD') AS d FROM ads_other_days WHERE net = 'Bing'`))?.d ?? null : null;
    for (const [net, name, spend, from, by, credit, lasts, sure, note] of SEED_OFFERS) {
      const t = net === 'Bing' && typed?.cents ? typed : null;
      await q(`INSERT INTO ad_offers (net, name, spend, spend_from, spend_by, credit, arrived, expires, lasts, sure, note) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`, [net, name, spend, from, by, t?.cents ?? credit, t ? since : null, t?.ends ?? null, lasts, sure, note]);
    }
  });
}

/* Days as YYYY-MM-DD. */
const ms = (d: string) => Date.parse(`${d}T12:00:00Z`);
const add = (d: string, n: number) => new Date(ms(d) + n * 864e5).toISOString().slice(0, 10);
/** Days from a to b, both included; 0 when b is before a. */
const span = (a: string, b: string) => Math.max(0, Math.round((ms(b) - ms(a)) / 864e5) + 1);
const lo = (a: string, b: string) => (a < b ? a : b), hi = (a: string, b: string) => (a > b ? a : b);
const real = (d: unknown): d is string => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && d >= '2000' && d <= '2100' && new Date(`${d}T12:00:00Z`).toJSON()?.startsWith(d) === true;
const dollars = (c: number) => `$${(Math.round(c) / 100).toLocaleString('en-US', { minimumFractionDigits: Math.round(c) % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

/** Spending by day: for each network, and for each of its campaigns where the network says them. */
type Days = Map<string, number>;
const sum = (m: Days | undefined, from: string, to: string) => { let n = 0; if (m && from <= to) for (const [d, c] of m) if (d >= from && d <= to) n += c; return n; };
async function spending(today: string) {
  const net = new Map<string, Days>(), camp = new Map<string, Map<string, Days>>(), loose = new Map<string, Days>();
  const put = (n: string, c: string | null, d: string, cents: number) => {
    if (!cents) return;
    const a = net.get(n) ?? new Map(); a.set(d, (a.get(d) ?? 0) + cents); net.set(n, a);
    if (c != null) { const k = campaignKey(c), all = camp.get(n) ?? new Map(), b = all.get(k) ?? new Map(); b.set(d, (b.get(d) ?? 0) + cents); all.set(k, b); camp.set(n, all); }
    else { const b = loose.get(n) ?? new Map(); b.set(d, (b.get(d) ?? 0) + cents); loose.set(n, b); }
  };
  const [g, o, hand, from] = await Promise.all([
    q(`SELECT to_char(day, 'YYYY-MM-DD') AS d, campaign, cents FROM ads_days WHERE cents > 0`),
    q(`SELECT net, to_char(day, 'YYYY-MM-DD') AS d, campaign, cents FROM ads_other_days WHERE cents > 0`),
    q(`SELECT channel, to_char(week, 'YYYY-MM-DD') AS w, cents FROM ad_spend`),
    one(`SELECT (${BING_FROM})::text AS d`),
  ]);
  for (const r of g) put('Google', r.campaign, r.d, r.cents);
  for (const r of o) if (Object.hasOwn(NETS, r.net)) put(r.net, r.campaign, r.d, r.cents);
  // A week written down by hand counts evenly over its days, up to today while it still runs (spend.ts); Microsoft's only before its script's first day.
  const nets = Object.fromEntries(Object.entries(HAND).map(([k, v]) => [v, k]));
  for (const r of hand) {
    const n = nets[r.channel]; if (!n) continue;
    const last = lo(add(r.w, 6), today), days = span(r.w, last);
    for (let i = 0; i < days; i++) { const d = add(r.w, i); if (n === 'Bing' && real(from?.d) && d >= from!.d) continue; put(n, null, d, r.cents / days); }
  }
  return { net, camp, loose };
}

interface Plan { id: number; net: string; campaign: string; daily: number; starts: string | null; ends: string | null; state: string; sure: boolean; note: string }
interface Offer { id: number; net: string; name: string; spend: number; spend_from: string | null; spend_by: string | null; credit: number; arrived: string | null; expires: string | null; lasts: number | null; sure: boolean; note: string }
const counts = (p: Plan) => p.state === 'on' && !!p.starts && !!p.ends;
/** What the plans of a network give from one day to another, both included. */
const planned = (l: Plan[], from: string, to: string) => l.filter(counts).reduce((n, p) => n + p.daily * span(hi(p.starts!, from), lo(p.ends!, to)), 0);

export interface Warning { tone: 'bad' | 'look'; net: string; text: string }

/** GET admin/adbudget, and POST { plan } or { offer }: one plan or offer, new (no id), changed, or taken away ({ id, remove: true }). */
export async function adBudget(b: Record<string, any> | null) {
  if (b?.plan) await savePlan(b.plan); else if (b?.offer) await saveOffer(b.offer); else if (b) throw new Fail(400, 'Nothing to save.');
  await seed();
  const today = (await one(`SELECT to_char((now() AT TIME ZONE ${TZ})::date, 'YYYY-MM-DD') AS d`))!.d as string;
  const [plans, offers, s, ch] = await Promise.all([
    q(`SELECT id, net, campaign, daily, to_char(starts, 'YYYY-MM-DD') AS starts, to_char(ends, 'YYYY-MM-DD') AS ends, state, sure, note FROM ad_plans ORDER BY array_position(ARRAY['Google','Bing','Instagram','Reddit','Facebook','Other'], net), id`) as Promise<Plan[]>,
    q(`SELECT id, net, name, spend, to_char(spend_from, 'YYYY-MM-DD') AS spend_from, to_char(spend_by, 'YYYY-MM-DD') AS spend_by, credit, to_char(arrived, 'YYYY-MM-DD') AS arrived, to_char(expires, 'YYYY-MM-DD') AS expires, lasts, sure, note FROM ad_offers ORDER BY id`) as Promise<Offer[]>,
    spending(today), channels(0, 'last'),
  ]);
  const of = (net: string) => plans.filter((p) => p.net === net), yesterday = add(today, -1);

  // Each campaign: what its days plan, and what it spent in them so far. Spending a script sent by campaign goes to that campaign, also Microsoft's;
  // what was only written down by hand for the whole network (spend.ts) goes to the network's first plan.
  const rows = plans.map((p) => {
    const total = counts(p) ? p.daily * span(p.starts!, p.ends!) : 0, to = lo(p.ends ?? today, today), from = p.starts ?? '2000-01-01';
    const spent = Math.round(sum(s.camp.get(p.net)?.get(campaignKey(p.campaign)), from, to) + (of(p.net)[0] === p ? sum(s.loose.get(p.net), from, to) : 0));
    return { ...p, planned: total, spent, left: total - spent };
  });
  // What a network spent that no plan's line shows: campaigns in no plan, and days outside a plan's first and last day (a campaign switched on early,
  // YouTube-ads before Video-ads starts). A network may count it toward its offer, so it shows, and the network's lines add up to what it spent.
  const other = Object.keys(NETS).map((n) => ({ net: n, cents: Math.max(0, Math.round(sum(s.net.get(n), '2000-01-01', today)) - rows.filter((p) => p.net === n).reduce((x, p) => x + p.spent, 0)) })).filter((x) => x.cents > 0);

  const warnings: Warning[] = [];
  const out = offers.map((o) => {
    const l = of(o.net), name = NETS[o.net]?.name ?? o.net, say = `${name}${o.name ? `, ${o.name.toLowerCase()}` : ''}`, net = s.net.get(o.net), from = o.spend_from ?? '2000-01-01', by = o.spend_by ?? '2100-01-01';
    const progress = Math.round(sum(net, from, lo(by, today))), reached = progress >= o.spend;
    const left = Math.max(0, o.spend - progress), daysLeft = today <= by ? span(hi(today, from), by) : 0;
    const future = planned(l, hi(today, from), by), byPlan = progress + future;
    const need = daysLeft ? Math.ceil(left / daysLeft) : 0, planDaily = daysLeft ? Math.round(future / daysLeft) : 0;
    // The pace of the last complete days, up to 7, since the window and the network's plans began.
    const began = l.filter((p) => p.starts && p.state !== 'later' && p.state !== 'hold').map((p) => p.starts!).sort()[0];
    const paceFrom = began ? hi(hi(from, began), add(today, -7)) : null, paceDays = paceFrom && paceFrom <= yesterday ? span(paceFrom, lo(yesterday, by)) : 0;
    const pace = paceDays ? Math.round(sum(net, paceFrom!, lo(yesterday, by)) / paceDays) : null;
    const status = o.arrived ? 'in' : reached ? 'earned' : today > by ? 'lost' : byPlan >= o.spend ? 'planned' : 'short';
    // The day the plan reaches the spending, the day after which the credit could pay, and its last day.
    let reach: string | null = null;
    if (!reached && status === 'planned') { let n = progress; for (let d = hi(today, from); d <= by; d = add(d, 1)) { n += planned(l, d, d); if (n >= o.spend) { reach = d; break; } } }
    const arrives = o.arrived ?? (reached ? today : reach ? add(reach, 1) : null), ends = o.expires ?? (arrives && o.lasts ? add(arrives, o.lasts - 1) : null);
    // A credit whose last day comes before it could arrive pays for nothing, so it isn't counted.
    const dead = !o.arrived && !!arrives && !!ends && ends < arrives, counted = ['in', 'earned', 'planned'].includes(status) && !dead;
    if (dead) warnings.push({ tone: 'bad', net: o.net, text: `${say}: the credit ends ${day(ends!)}, before it would arrive (about ${day(arrives!)}), so it pays for nothing. Check its last day, or spend sooner.` });
    const used = o.arrived ? Math.min(o.credit, Math.round(sum(net, o.arrived, lo(ends ?? today, today)))) : 0;
    const last = l.filter(counts).map((p) => p.ends!).sort().at(-1);
    const planUse = arrives && last ? planned(l, hi(arrives, today), ends ? lo(ends, last) : last) : 0, room = o.credit - used;
    const total = planned(l, '2000-01-01', '2100-01-01');
    if (status === 'short' && today >= from && o.spend) warnings.push({ tone: 'bad', net: o.net, text: `${say}: the plan reaches only ${dollars(byPlan)} of the ${dollars(o.spend)} by ${day(by)}, so the ${dollars(o.credit)} credit would be lost. It needs ${dollars(need)} a day from today; the plan gives ${dollars(planDaily)}.` });
    else if (status === 'short' && o.spend) warnings.push({ tone: 'bad', net: o.net, text: `${say}: the plan spends only ${dollars(byPlan)} of the ${dollars(o.spend)} from ${day(from)} to ${day(by)}, so the ${dollars(o.credit)} credit would be lost.` });
    else if (status === 'lost') warnings.push({ tone: 'bad', net: o.net, text: `${say}: ${dollars(progress)} of the ${dollars(o.spend)} was spent by ${day(by)}, so the ${dollars(o.credit)} credit didn't come.` });
    else if (status === 'planned' && pace != null && progress + pace * daysLeft < o.spend) warnings.push({ tone: daysLeft <= 14 ? 'bad' : 'look', net: o.net, text: `${say} is behind: ${dollars(progress)} of ${dollars(o.spend)} so far, ${dollars(pace)} a day over the last ${paceDays === 1 ? 'day' : `${paceDays} days`}. To get the ${dollars(o.credit)} it needs ${dollars(need)} a day until ${day(by)}, ${daysLeft === 1 ? 'only today left' : `${daysLeft} days left`}.` });
    else if (status === 'planned' && byPlan < o.spend * 1.03) warnings.push({ tone: 'look', net: o.net, text: `${say}: the plan reaches the ${dollars(o.spend)} with only ${dollars(byPlan - o.spend)} to spare. A day that spends less than its budget loses the ${dollars(o.credit)}: plan a little more.` });
    if (counted && last && arrives) {
      if (planUse > room) {
        let n = 0, at = arrives; for (let d = hi(arrives, today); d <= last; d = add(d, 1)) { n += planned(l, d, d); if (n > room) { at = d; break; } }
        warnings.push({ tone: 'look', net: o.net, text: `${say}: from about ${day(at)} the plan spends ${dollars(planUse - room)} more than the credit. That part is real money.` });
      } else if (room - planUse > 0) warnings.push({ tone: 'look', net: o.net, text: `${say}: the plan uses ${planUse ? `only ${dollars(planUse)} of` : 'none of'} the ${dollars(room)} credit${o.arrived ? '' : ` once it comes (about ${day(arrives)}${o.net === 'Google' ? ', up to 42 days after the spending' : ''})`}${ends ? ` before it ends ${day(ends)}` : ''}. Plan ads for those days, or ${dollars(room - planUse)} goes unused.` });
      if (ends && last > ends) warnings.push({ tone: 'look', net: o.net, text: `${say}: the credit ends ${day(ends)}, and the plan goes on until ${day(last)}. From then on ${name}'s ads (${dollars(planned(l, add(ends, 1), last))}) are real money.` });
    }
    return { ...o, progress, reached, daysLeft, need, planDaily, pace, paceDays, byPlan, status, counted, reach, arrives, ends, used, left: o.credit - used, planUse, total, pay: Math.max(0, total - (counted ? o.credit : 0)) };
  });

  // Cost per idea, for each network with spending: ideas are people (robots and Google's checks left out), counted by the last ad they clicked, since the start.
  const ideas = Object.entries(NETS).map(([net, n]) => {
    const r = ch.rows.filter((x: Row) => n.ch.includes(x.key)), cost = r.reduce((a: number, x: Row) => a + (x.cost ?? 0), 0), count = r.reduce((a: number, x: Row) => a + x.ideas, 0);
    const credit = out.filter((o) => o.net === net && o.counted).reduce((a, o) => a + o.credit, 0), plan = planned(of(net), '2000-01-01', '2100-01-01');
    const share = credit && plan ? Math.max(0, plan - credit) / plan : 1;
    // Nothing spent: no cost per idea to speak of.
    return { net, name: n.name, cost, ideas: count, per: count && cost ? Math.round(cost / count) : null, after: count && cost && credit ? Math.round((cost * share) / count) : null, credit };
  }).filter((x) => x.cost > 0 || x.ideas > 0 || x.credit > 0);

  // The whole plan, and month by month.
  const on = plans.filter(counts), first = on.map((p) => p.starts!).sort()[0] ?? null, last = on.map((p) => p.ends!).sort().at(-1) ?? null;
  const months: { month: string; cents: number }[] = [];
  if (first && last) for (let m = first.slice(0, 7); m <= last.slice(0, 7); m = add(`${m}-28`, 7).slice(0, 7)) { const end = add(`${add(`${m}-28`, 7).slice(0, 7)}-01`, -1); months.push({ month: m, cents: on.reduce((n, p) => n + p.daily * span(hi(p.starts!, `${m}-01`), lo(p.ends!, end)), 0) }); }
  const total = on.reduce((n, p) => n + p.daily * span(p.starts!, p.ends!), 0), credits = out.filter((o) => o.counted).reduce((n, o) => n + o.credit, 0);
  const spent = Math.round([...s.net.values()].reduce((n, m) => n + sum(m, '2000-01-01', today), 0));
  return { today, nets: Object.entries(NETS).map(([k, v]) => ({ net: k, name: v.name })), plans: rows, other, offers: out, warnings, ideas,
    sum: { from: first, to: last, planned: total, credits, real: Math.max(0, total - credits), spent, months } };
}

/* Typed by Alex: dollars such as "$1,500" or "8.50". */
function cents(v: unknown, what: string, max: number) {
  const t = String(v ?? '').replace(/[$,\s]/g, '');
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(t)) throw new Fail(400, `Write ${what} in dollars, such as 10.`);
  const c = Math.round(Number(t) * 100); if (c > max) throw new Fail(400, `That's more than ${dollars(max)} for ${what}.`); return c;
}
const date = (v: unknown, what: string) => { if (v == null || v === '') return null; if (!real(v)) throw new Fail(400, `${what} isn't a day.`); return v; };
const id = (v: unknown) => (Number.isInteger(v) && (v as number) > 0 ? (v as number) : null);
const net = (v: unknown) => { if (typeof v !== 'string' || !Object.hasOwn(NETS, v)) throw new Fail(400, 'That network is unknown.'); return v; };

async function savePlan(p: Record<string, any>) {
  const k = id(p.id); if (p.id != null && !k) throw new Fail(400, 'That plan is unknown.');
  if (p.remove) { if (!k || !(await q(`DELETE FROM ad_plans WHERE id = $1 RETURNING id`, [k])).length) throw new Fail(404, 'That plan is gone already.'); return; }
  const campaign = str(p.campaign, 60), state = String(p.state ?? 'on'), starts = date(p.starts, 'The first day'), ends = date(p.ends, 'The last day');
  if (!campaign) throw new Fail(400, 'Name the campaign.');
  if (!STATES.includes(state)) throw new Fail(400, 'That state is unknown.');
  if (state === 'on' && (!starts || !ends)) throw new Fail(400, 'A running plan needs its first and last day.');
  if (starts && ends && ends < starts) throw new Fail(400, 'The last day comes before the first.');
  if (starts && ends && span(starts, ends) > 730) throw new Fail(400, 'Plan two years at most.');
  const v = [net(p.net), campaign, cents(p.daily, 'the daily budget', 100_000), starts, ends, state, p.sure !== false, str(p.note, 300)];
  if (k) { if (!(await q(`UPDATE ad_plans SET net = $2, campaign = $3, daily = $4, starts = $5, ends = $6, state = $7, sure = $8, note = $9, at = now() WHERE id = $1 RETURNING id`, [k, ...v])).length) throw new Fail(404, 'That plan is gone already.'); }
  else { if (Number((await one(`SELECT count(*) AS n FROM ad_plans`))!.n) >= 200) throw new Fail(400, 'That’s 200 plans already.'); await q(`INSERT INTO ad_plans (net, campaign, daily, starts, ends, state, sure, note) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`, v); }
}

async function saveOffer(o: Record<string, any>) {
  const k = id(o.id); if (o.id != null && !k) throw new Fail(400, 'That offer is unknown.');
  await tx(async () => {
    const was = k ? (await one(`SELECT net FROM ad_offers WHERE id = $1`, [k]))?.net : null;
    if (o.remove) { if (!k || !(await q(`DELETE FROM ad_offers WHERE id = $1 RETURNING id`, [k])).length) throw new Fail(404, 'That offer is gone already.'); }
    else {
      const credit = cents(o.credit, 'the credit', 10_000_000), spend = o.spend == null || o.spend === '' ? 0 : cents(o.spend, 'what has to be spent', 10_000_000);
      const from = date(o.spend_from, 'The first day to spend'), by = date(o.spend_by, 'The last day to spend'), arrived = date(o.arrived, 'The day it arrived'), expires = date(o.expires, 'Its last day');
      const lasts = o.lasts == null || o.lasts === '' ? null : Number(o.lasts);
      if (!credit) throw new Fail(400, 'Write the credit in dollars, such as 1500.');
      if (spend && !by) throw new Fail(400, 'Add the last day to spend it.');
      if (from && by && by < from) throw new Fail(400, 'The last day to spend comes before the first.');
      if (arrived && expires && expires < arrived) throw new Fail(400, 'It ends before it arrived.');
      if (lasts != null && (!Number.isInteger(lasts) || lasts < 1 || lasts > 730)) throw new Fail(400, 'How many days it lasts: 1 to 730.');
      const v = [net(o.net), str(o.name, 60), spend, from, by, credit, arrived, expires, lasts, o.sure !== false, str(o.note, 400)];
      if (k) { if (!(await q(`UPDATE ad_offers SET net = $2, name = $3, spend = $4, spend_from = $5, spend_by = $6, credit = $7, arrived = $8, expires = $9, lasts = $10, sure = $11, note = $12, at = now() WHERE id = $1 RETURNING id`, [k, ...v])).length) throw new Fail(404, 'That offer is gone already.'); }
      else { if (Number((await one(`SELECT count(*) AS n FROM ad_offers`))!.n) >= 50) throw new Fail(400, 'That’s 50 offers already.'); await q(`INSERT INTO ad_offers (net, name, spend, spend_from, spend_by, credit, arrived, expires, lasts, sure, note) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`, v); }
    }
    if (was === 'Bing' || o.net === 'Bing') await syncBing();
  });
}

/**
 * Microsoft's credit is also on "Where clients come from" (bing.ts, settings 'bing_credit'). The first Microsoft offer here keeps it: its amount, its last day,
 * and `from`, the day it arrived (empty: not yet, so nothing of it is used). Without a last day there is nothing to show there. Without a Microsoft offer here, what was typed there stays.
 */
export async function syncBing() {
  if (!(await q(`SELECT 1 FROM ad_offers WHERE net = 'Bing' LIMIT 1`)).length) return;
  const o = await one(`SELECT credit, to_char(COALESCE(expires, arrived + lasts - 1), 'YYYY-MM-DD') AS ends, to_char(arrived, 'YYYY-MM-DD') AS arrived FROM ad_offers WHERE net = 'Bing' ORDER BY id LIMIT 1`);
  if (o?.ends) await q(`INSERT INTO settings VALUES ('bing_credit', $1::jsonb) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [JSON.stringify({ cents: o.credit, ends: o.ends, from: o.arrived })]);
  else await q(`DELETE FROM settings WHERE key = 'bing_credit'`);
}

/**
 * For Spend vs make (ledger.ts, December 19, 2026): of the plan's days from `from` to `to`, what a free credit already in the account pays, by network, in cents.
 * Only a credit that arrived (its day is written down) and hasn't ended: one that is only expected pays nothing yet. What was spent since it arrived comes off first.
 * Read only: no seeding, nothing written, so an agent's page may ask too.
 */
export async function creditPays(today: string, from: string, to: string): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  const offers = await q(`SELECT net, credit, to_char(arrived, 'YYYY-MM-DD') AS arrived, to_char(expires, 'YYYY-MM-DD') AS expires, lasts FROM ad_offers WHERE arrived IS NOT NULL AND arrived <= $1::date ORDER BY arrived, id`, [to]) as Offer[];
  if (!offers.length) return out;
  const [plans, s] = await Promise.all([q(`SELECT id, net, campaign, daily, to_char(starts, 'YYYY-MM-DD') AS starts, to_char(ends, 'YYYY-MM-DD') AS ends, state, sure, note FROM ad_plans WHERE state = 'on'`) as Promise<Plan[]>, spending(today)]);
  const left = new Map<string, number>(); // What a day's plan still needs after an earlier credit paid part of it: `${net}|${day}`.
  for (const o of offers) {
    const ends = o.expires ?? (o.lasts ? add(o.arrived!, o.lasts - 1) : null), l = plans.filter((p) => p.net === o.net);
    let room = o.credit - Math.min(o.credit, Math.round(sum(s.net.get(o.net), o.arrived!, lo(ends ?? today, today))));
    for (let d = hi(from, o.arrived!); room > 0 && d <= (ends ? lo(to, ends) : to); d = add(d, 1)) {
      const k = `${o.net}|${d}`, need = left.get(k) ?? planned(l, d, d), pay = Math.min(need, room);
      left.set(k, need - pay); room -= pay; out.set(o.net, (out.get(o.net) ?? 0) + pay);
    }
  }
  return out;
}
