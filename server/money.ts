import { one, q, tx, type Row } from './db.js';
import { ranOn } from './stats.js';
import { spent } from './spend.js';
import { campaignKeySql, CHANNELS, type Channel } from '../src/shared/channels.js';
import { BY_CARD, CARD_FEE, FEE, PRICES, priceAt, priceIn, sharedSay, shareOf } from './costs.js';
import { byKey, openSync, PROVIDERS, putSynced, syncedIn } from './providers.js';
import { catOf } from '../src/shared/costcats.js';
import { cards, MONTHLY } from './stripe.js';
import { GOT, KEPT_TAX } from './tax.js';
import { how } from '../src/shared/platform.js';
import { Fail, json, limit, readJson, same, str, who } from './util.js';

const TZ = 'America/New_York';
const shift = (m: string, n: number) => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5)) - 1 + n, 1)).toISOString().slice(0, 7);
/** Numbers from Google Ads, sent by the small script that runs inside the ads account (docs/ads-script.js). Only kept for the admin to read: nothing else trusts them. */
export async function takeAds(req: Request, url: URL) {
  const want = process.env.ADS_TOKEN;
  // Google's scripts share their addresses with everybody else's: wrong tries count apart, so a stranger's script can't use up the hour of Alex's.
  if (!want || !same(url.searchParams.get('token') ?? '', want)) { await limit(`ads:no:${who(req)}`, 30, 3600); throw new Fail(401, 'Not allowed.'); }
  await limit(`ads:${who(req)}`, 30, 3600);
  const b = await readJson(req, 1_500_000), day = (v: unknown) => /^\d{4}-\d\d-\d\d$/.test(String(v)) && String(v) >= '2000' && new Date(`${v}T12:00:00Z`).toJSON()?.startsWith(String(v)) === true, n = (v: unknown) => Math.min(2e9, Math.max(0, Math.round(Number(v) || 0)));
  // Google's count of inquiries has decimals (a share of one). Nothing from an older script.
  const conv = (v: unknown) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Math.min(1e6, Math.max(0, Math.round(Number(v) * 100) / 100)));
  // A day that exists: Date.parse takes February 30, which the database refuses with an error.
  // Two weeks at a time, in two statements instead of thousands. A row that comes twice counts once.
  const rows = (v: unknown, max: number, key: (r: Row) => string) => [...new Map((Array.isArray(v) ? v : []).filter((r) => r && day(r.day) && key(r)).slice(0, max).map((r: Row) => [`${r.day}|${key(r)}`, r])).values()];
  const net = (r: Row) => (/^[A-Z_]{2,40}$/.test(String(r.net)) ? String(r.net) : '');
  const days = rows(b.days, 2000, (r) => str(r.campaign, 120)), words = rows(b.words, 3000, (r) => str(r.words, 200) && `${str(r.campaign, 120) || '-'}|${str(r.words, 200)}`), of = (l: Row[], f: (r: Row) => unknown) => l.map(f);
  const nets = rows(b.nets, 3000, (r) => str(r.campaign, 120) && net(r) && `${str(r.campaign, 120)}|${net(r)}`), missing = new Set(Array.isArray(b.missing) ? b.missing.map(String) : []);
  // After a campaign got a new name, Google says everything again under that name. So what it no longer says about these days goes, or the money would count twice.
  const old = (table: string, key: string, l: Row[], v: unknown[]) => q(`DELETE FROM ${table} a WHERE day BETWEEN (SELECT min(x) FROM unnest($1::date[]) x) AND (SELECT max(x) FROM unnest($1::date[]) x) AND NOT EXISTS (SELECT 1 FROM unnest($1::date[], $2::text[]) n(day, key) WHERE n.day = a.day AND n.key = ${key})`, [of(l, (r) => r.day), v]);
  await tx(async () => {
    if (days.length) await q(`INSERT INTO ads_days (day, campaign, clicks, views, cents, conv) SELECT * FROM unnest($1::date[], $2::text[], $3::int[], $4::int[], $5::int[], $6::real[]) ON CONFLICT (day, campaign) DO UPDATE SET clicks = EXCLUDED.clicks, views = EXCLUDED.views, cents = EXCLUDED.cents, conv = EXCLUDED.conv`, [of(days, (r) => r.day), of(days, (r) => str(r.campaign, 120)), of(days, (r) => n(r.clicks)), of(days, (r) => n(r.views)), of(days, (r) => n(r.cents)), of(days, (r) => conv(r.conv))]);
    if (words.length) await q(`INSERT INTO ads_words (day, campaign, words, clicks, cents, views, conv) SELECT * FROM unnest($1::date[], $2::text[], $3::text[], $4::int[], $5::int[], $6::int[], $7::real[]) ON CONFLICT (day, campaign, words) DO UPDATE SET clicks = EXCLUDED.clicks, cents = EXCLUDED.cents, views = EXCLUDED.views, conv = EXCLUDED.conv`, [of(words, (r) => r.day), of(words, (r) => str(r.campaign, 120) || '-'), of(words, (r) => str(r.words, 200)), of(words, (r) => n(r.clicks)), of(words, (r) => n(r.cents)), of(words, (r) => (r.views == null ? null : n(r.views))), of(words, (r) => conv(r.conv))]);
    if (days.length && b.days.length <= 2000) await old('ads_days', 'a.campaign', days, of(days, (r) => str(r.campaign, 120)));
    // A list Google refused halfway is no reason to forget what was there.
    if (words.length && b.words.length <= 3000 && !missing.has('words') && !missing.has('pmax words')) await old('ads_words', `a.campaign || '|' || a.words`, words, of(words, (r) => `${str(r.campaign, 120) || '-'}|${str(r.words, 200)}`));
    if (nets.length) {
      await q(`INSERT INTO ads_nets SELECT * FROM unnest($1::date[], $2::text[], $3::text[], $4::int[], $5::int[], $6::int[], $7::real[]) ON CONFLICT (day, campaign, net) DO UPDATE SET clicks = EXCLUDED.clicks, views = EXCLUDED.views, cents = EXCLUDED.cents, conv = EXCLUDED.conv`, [of(nets, (r) => r.day), of(nets, (r) => str(r.campaign, 120)), of(nets, net), of(nets, (r) => n(r.clicks)), of(nets, (r) => n(r.views)), of(nets, (r) => n(r.cents)), of(nets, (r) => conv(r.conv))]);
      if (b.nets.length <= 3000) await old('ads_nets', `a.campaign || '|' || a.net`, nets, of(nets, (r) => `${str(r.campaign, 120)}|${net(r)}`));
    }
    // What each campaign is now. Only a whole list replaces the one before.
    if (Array.isArray(b.camps) && b.camps.length <= 200) {
      const camps = [...new Map(b.camps.filter((r: Row) => r && str(r.campaign, 120)).map((r: Row) => [str(r.campaign, 120), r])).values()] as Row[], word = (v: unknown) => (/^[A-Z_]{2,40}$/.test(String(v)) ? String(v) : null);
      const part = (v: unknown) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Math.min(1, Math.max(0, Number(v))));
      await q('DELETE FROM ads_camps');
      // Since when campaigns are switched on, so that "not shown for a day" can be said only after a day (adsreport.ts).
      if (camps.some((r) => r.status === 'ENABLED')) await q(`INSERT INTO settings VALUES ('ads_first', to_jsonb(now())) ON CONFLICT (key) DO NOTHING`);
      // Where each is shown, as country codes: an empty list is everywhere, none is not known (an older script). checks.ts reads it.
      const countries = (v: unknown) => JSON.stringify(Array.isArray(v) ? [...new Set(v.map(String).filter((c) => /^[A-Z]{2}$/.test(c)))].slice(0, 250) : null);
      if (camps.length) await q(`INSERT INTO ads_camps (campaign, kind, status, state, reasons, budget, share, lost_budget, lost_rank, countries) SELECT c, k, s, st, ARRAY(SELECT jsonb_array_elements_text(r)), bu, sh, lb, lr, CASE WHEN jsonb_typeof(co) = 'array' THEN ARRAY(SELECT jsonb_array_elements_text(co)) END FROM unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::jsonb[], $6::int[], $7::real[], $8::real[], $9::real[], $10::jsonb[]) x(c, k, s, st, r, bu, sh, lb, lr, co)`,
        [of(camps, (r) => str(r.campaign, 120)), of(camps, (r) => word(r.kind)), of(camps, (r) => word(r.status)), of(camps, (r) => word(r.state)), of(camps, (r) => JSON.stringify((Array.isArray(r.reasons) ? r.reasons : []).map(word).filter(Boolean).slice(0, 12))), of(camps, (r) => (r.budget == null ? null : n(r.budget))), of(camps, (r) => part(r.share)), of(camps, (r) => part(r.lostBudget)), of(camps, (r) => part(r.lostRank)), of(camps, (r) => countries(r.countries))]);
    }
    // Where Performance Max showed: the whole list of the last 7 days, or nothing changes.
    if (Array.isArray(b.places) && b.places.length <= 500) {
      const places = [...new Map(b.places.filter((r: Row) => r && str(r.place, 300)).map((r: Row) => [str(r.place, 300), r])).values()] as Row[], link = (v: unknown) => (/^https?:\/\/[^\s"<>]+$/i.test(str(v, 500)) ? str(v, 500) : null);
      await q('DELETE FROM ads_places');
      if (places.length) await q(`INSERT INTO ads_places (place, name, type, url, views) SELECT * FROM unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::int[])`, [of(places, (r) => str(r.place, 300)), of(places, (r) => str(r.name, 200)), of(places, (r) => (['WEBSITE', 'MOBILE_APPLICATION', 'YOUTUBE_VIDEO'].includes(r.type) ? r.type : null)), of(places, (r) => link(r.url)), of(places, (r) => n(r.views))]);
    }
    if (Number(b.v) >= 2) await q(`INSERT INTO settings VALUES ('ads_missing', $1::jsonb) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [JSON.stringify([...missing].filter((m) => ['nets', 'words', 'pmax words', 'camps', 'share', 'places', 'countries'].includes(m)))]);
  });
  // Which name belongs to which campaign number: a lead from the form inside a Google ad only knows the number (leadform.ts).
  const names = Object.fromEntries(days.filter((r) => /^\d{1,20}$/.test(String(r.id ?? ''))).map((r) => [String(r.id), str(r.campaign, 120)]).slice(-200));
  if (Object.keys(names).length) await q(`INSERT INTO settings AS s VALUES ('ads_campaigns', $1::jsonb) ON CONFLICT (key) DO UPDATE SET value = s.value || EXCLUDED.value`, [JSON.stringify(names)]);
  await q(`INSERT INTO settings VALUES ('ads_seen', to_jsonb(now())) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`);
  return json({ ok: true });
}
/** What was spent on Google and what came of it there. Ideas are counted by this site, so a page reload can never pass for a client. */
export async function ads(days: number) {
  const n = [1, 7, 30, 90].includes(days) ? days : 7, from = `(now() AT TIME ZONE '${TZ}')::date - ${n}`;
  const [rows, words, seen, other, plans] = await Promise.all([
    // Somebody who writes twice is one idea. A campaign also shows when its idea came on a day without spending: people write days after their click.
    q(`SELECT COALESCE(a.campaign, v.name) AS campaign, COALESCE(a.clicks, 0) AS clicks, COALESCE(a.views, 0) AS views, COALESCE(a.cents, 0) AS cents, COALESCE(v.ideas, 0)::int AS ideas FROM (SELECT min(campaign) AS campaign, sum(clicks)::int AS clicks, sum(views)::int AS views, sum(cents)::int AS cents FROM ads_days WHERE day > ${from} GROUP BY ${campaignKeySql('campaign')}) a
       FULL JOIN (SELECT ${campaignKeySql('campaign')} AS c, max(campaign) AS name, count(DISTINCT COALESCE(visitor_id, id)) AS ideas FROM visits WHERE lead AND ad AND robot IS NULL AND campaign IS NOT NULL AND ${ranOn('visits')} = 'Google' AND (started_at AT TIME ZONE '${TZ}')::date > ${from} GROUP BY 1) v ON v.c = ${campaignKeySql('a.campaign')} ORDER BY 4 DESC`),
    q(`SELECT words, sum(clicks)::int AS clicks, sum(cents)::int AS cents FROM ads_words WHERE day > ${from} GROUP BY words ORDER BY cents DESC LIMIT 12`),
    one(`SELECT value FROM settings WHERE key = 'ads_seen'`),
    // What Microsoft's script sent for each campaign (bing.ts), so its campaigns have their own costs beside Google's.
    q(`SELECT net, campaign, sum(clicks)::int AS clicks, sum(views)::int AS views, sum(cents)::int AS cents FROM ads_other_days WHERE day > ${from} GROUP BY net, campaign`).catch(() => []),
    // Each campaign's plan from the ad budget on Costs (adbudget.ts): its budget for a day, so it stands beside what it spent. Not those on hold or for later.
    q(`SELECT net, campaign, daily, state FROM ad_plans WHERE state IN ('on', 'wait') ORDER BY id`).catch(() => []),
  ]);
  return { rows: seen ? rows : [], words, seen: seen?.value ?? null, other, plans };
}

/** The months of one year in which something came in or went out, and the sums for the whole year. */
export async function year(which: string) {
  const now = new Date().toLocaleDateString('en-CA', { timeZone: TZ }).slice(0, 7), y = /^\d{4}$/.test(which) ? which : now.slice(0, 4), all = [];
  // Nothing is asked about the months before the first dollar.
  const since = (await one(`SELECT to_char(least((SELECT min(starts) FROM money), (SELECT min(paid_on) FROM payments), (SELECT min(won_at AT TIME ZONE '${TZ}') FROM people)::date, (SELECT min(day) FROM ads_days), (SELECT min(at AT TIME ZONE '${TZ}') FROM ai_use)::date), 'YYYY-MM') AS m`))?.m ?? now;
  for (let i = 1; i <= 12; i++) { const m = `${y}-${String(i).padStart(2, '0')}`; if (m > now) break; if (m >= since) all.push(m); }
  const months = (await Promise.all(all.map(month))).map((x) => ({ month: x.month, in: x.in, agreed: x.agreed, out: x.out, tax: x.tax, fees: x.fees })), first = months.findIndex((x) => x.in || x.agreed || x.out || x.tax), list = first < 0 ? [] : months.slice(first), add = (k: 'in' | 'agreed' | 'out' | 'tax' | 'fees') => list.reduce((t, x) => t + x[k], 0);
  /** `fees`: what Stripe kept, already in `out`, said once more because it is a cost of its own on the tax return. */
  /** `in` is what was paid; `agreed` what was agreed with clients and not marked paid, in no sum (as on Spend vs make). */
  return { year: y, months: list, in: add('in'), agreed: add('agreed'), out: add('out'), tax: add('tax'), fees: add('fees') };
}

/**
 * One month, in plain sums: clients and extra income in; tools, ads, the assistant and what Stripe kept of card payments out.
 * Only what was paid is in `in`, the same rule as Spend vs make. A price agreed with a client and not marked paid is a line of `income` with `agreed`, summed apart in `agreed`.
 * Each client counts once. What was really paid, by card or marked by hand, beats what was agreed: as soon as a client has payments,
 * their price no longer counts, and as soon as they have monthly ones, neither does their monthly amount. Refunds and lost disputes are taken off. Sales tax is no income and stands by itself.
 * Card fees count in the month the card paid, also after a refund, because Stripe doesn't give them back. The sales tax is on what the client paid, so they don't touch it.
 * A test client (people.is_test) is in no sum: neither their price nor what they paid, nor its sales tax. What Stripe kept of a test card payment is real and stays in the card fees.
 * A dispute's fees count on the day Stripe took them, and a fee Stripe gives back after a won dispute comes off in the month it came back (`dispute_fees`, stripe.ts).
 */
export async function month(which: string) {
  const m = /^\d{4}-\d\d$/.test(which) ? which : new Date().toLocaleDateString('en-CA', { timeZone: TZ }).slice(0, 7), a = `'${m}-01'::date`, z = `(${a} + interval '1 month')::date`;
  const local = (c: string) => `(${c} AT TIME ZONE '${TZ}')::date`;
  // Care agreed counts in a month only when it could be charged in it: not before the yes that agreed it (care_since), and not while the card plan waits for a first charge after this month (the included first month).
  const notYet = `(EXISTS (SELECT 1 FROM projects p WHERE p.person_id = h.id AND p.care_since >= ${z}) OR EXISTS (SELECT 1 FROM plans e JOIN projects p ON p.id = e.project_id WHERE p.person_id = h.id AND e.status = 'trialing' AND e.ends_at IS NULL AND ${local('e.renews_at')} >= ${z}))`;
  const has = (monthly: boolean) => `EXISTS (SELECT 1 FROM payments y JOIN projects p ON p.id = y.project_id WHERE p.person_id = h.id AND ${monthly ? '' : 'NOT '}y.monthly)`;
  const [lines, allPaid, clients, adRows, ai, tools, synced, elsewhere, fees, disputes, bing] = await Promise.all([
    q(`SELECT *, ends::text AS until, starts::text AS since, ${PRICES} FROM money WHERE starts < ${z} AND (ends IS NULL OR ends >= ${a}) AND (repeats = 'month' OR (repeats = 'once' AND starts >= ${a}) OR (repeats = 'year' AND extract(month FROM starts) = extract(month FROM ${a}))) ORDER BY cents DESC, id`),
    q(`SELECT y.id::int AS pay, y.paid_on::text AS day, ${BY_CARD} AS card, COALESCE(h.name, h.email) || ', ' || y.label AS label, y.method, y.refunded_cents AS back, y.dispute, ${KEPT_TAX} AS tax, CASE WHEN y.dispute = 'lost' THEN 0 ELSE ${GOT} - y.refunded_cents - (${KEPT_TAX}) END AS cents, h.is_test AS test, COALESCE(NULLIF(h.name, ''), h.email) AS who FROM payments y JOIN projects p ON p.id = y.project_id JOIN people h ON h.id = p.person_id WHERE y.paid_on >= ${a} AND y.paid_on < ${z} ORDER BY y.paid_on, y.id`),
    q(`SELECT h.id, COALESCE(h.name, h.email) AS name, CASE WHEN ${local('h.won_at')} >= ${a} AND NOT ${has(false)} THEN h.one_time ELSE 0 END AS once, CASE WHEN ${has(true)} OR ${notYet} THEN 0 ELSE c.monthly END AS monthly, c.monthly AS every FROM people h, LATERAL (SELECT COALESCE((SELECT sum(${MONTHLY({ now: true, cents: true })}) FROM projects WHERE person_id = h.id), h.monthly * 100)::int AS monthly) c WHERE h.won_at IS NOT NULL AND NOT h.is_test AND ${local('h.won_at')} < ${z} AND (h.ended_at IS NULL OR ${local('h.ended_at')} >= ${a}) ORDER BY h.won_at`),
    one(`SELECT COALESCE(sum(cents), 0)::int AS cents FROM ads_days WHERE day >= ${a} AND day < ${z}`), one(`SELECT COALESCE(sum(cents), 0)::real AS cents FROM ai_use WHERE ${local('at')} >= ${a} AND ${local('at')} < ${z}`),
    q(`SELECT label, service, cents, share_percent, repeats, starts < ${z} AND ends IS NULL AS on, ${PRICES} FROM money WHERE kind = 'out'`),
    // What a provider's own API reported for this month (providers.ts): it replaces the typed or worked-out amount, never adds to it.
    syncedIn([m]),
    // Ads elsewhere, as Alex wrote down their weeks (spend.ts).
    spent(a, `(${z} - 1)`),
    one(`SELECT count(*)::int AS n, COALESCE(sum(${CARD_FEE}), 0)::int AS cents, count(*) FILTER (WHERE y.card_fee_cents IS NULL AND y.stripe_pi IS NOT NULL)::int AS guessed, count(*) FILTER (WHERE y.stripe_invoice IS NOT NULL)::int AS plans FROM payments y WHERE ${BY_CARD} AND y.paid_on >= ${a} AND y.paid_on < ${z}`),
    one(`SELECT count(*)::int AS n, COALESCE(sum(cents), 0)::int AS cents, COALESCE(-sum(cents) FILTER (WHERE cents < 0), 0)::int AS back FROM dispute_fees WHERE day >= ${a} AND day < ${z}`),
    one(`SELECT EXISTS (SELECT 1 FROM settings WHERE key = 'bing_seen') AS on, EXISTS (SELECT 1 FROM settings WHERE key = 'ads_seen') AS google`),
  ]);
  const bingOn = !!bing?.on, loose = putSynced(lines, synced, [m], tools), got = (k: string) => synced.get(k)?.get(m);
  const syncDay = (at: string) => new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: TZ });
  const usd = (c: number) => `$${(c / 100).toLocaleString('en-US', { minimumFractionDigits: c % 100 ? 2 : 0 })}`;
  // A test client's payments count nowhere, but the page names what was left out, so a real client switched to test by mistake shows (`left_out`).
  const paid = allPaid.filter((y) => !y.test), tests = allPaid.filter((y) => y.test);
  // `paid`, `card`, `day`, `flag`: for Spend vs make (ledger.ts). A card payment is reported by Stripe; another way is marked paid by Alex.
  const real = paid.map((y) => ({ label: y.label, cents: y.cents, paid: true, card: !!y.card, day: y.day, key: `pay:${y.pay}`, flag: y.card ? 'auto' : 'typed', note: [y.method ? `Paid, ${how(y.method)}` : 'Paid', y.dispute === 'lost' ? 'taken back by their bank' : y.back ? `${usd(y.back)} refunded` : y.dispute ? 'disputed' : '', y.tax ? `and ${usd(y.tax)} sales tax` : ''].filter(Boolean).join(', ') }));
  // `agreed`: a price agreed with a client who has no payment for it yet. It is listed, but in no sum: Money and Spend vs make both count only what was paid, and show it apart as "agreed, not marked paid".
  const income = [...real, ...clients.flatMap((c) => [...(c.once > 0 ? [{ label: `${c.name}, project`, cents: c.once * 100, agreed: true, key: `agreed:${c.id}:once` }] : []), ...(c.monthly > 0 ? [{ label: `${c.name}, monthly care`, cents: c.monthly, repeats: 'month', agreed: true, key: `agreed:${c.id}:month` }] : [])]), ...lines.filter((l) => l.kind === 'in').map((l) => ({ ...l, note: undefined, memo: l.note ?? null, flag: 'typed', key: `money:${l.id}` }))];
  // A line written down: gerz.dev's part of it counts (`cents`), the full amount beside it (`full`), with its group and how it is known. Several prices of one service are one line in Spend vs make.
  const typed = (l: Row) => ({ ...l, cents: shareOf(l, m), full: priceIn(l, m), shared: sharedSay(l, m) || null, note: undefined, memo: l.note ?? null, first: l.first_cents != null && l.since?.slice(0, 7) === m ? priceAt(l, shift(m, 1)).cents : null, cat: catOf(l.label, l.service, l.category), flag: l.synced?.[m] != null ? 'synced' : l.flag || 'typed', ...(l.synced?.[m] != null ? { sync_say: `From ${byKey(l.syncedBy)?.from ?? 'its provider'}, synced ${syncDay(l.syncedAt[m])}` } : {}), key: l.service && l.service !== 'other' ? `service:${l.service}` : `label:${String(l.label).toLowerCase()}` });
  // What Stripe reported, and what is worked out here: its standard price where it said nothing, and Billing's share of a month of a plan, which no charge says.
  const about = [fees!.guessed && `${FEE.percent}% + ${FEE.cents}¢ where Stripe didn't say`, fees!.plans && `${FEE.monthly}% more for monthly plans`].filter(Boolean);
  const stripe = openSync(got('stripe'), fees!.cents + disputes!.cents, m), openai = openSync(got('openai'), Math.round(ai!.cents), m);
  const fee = stripe ? [{ label: 'Card fees (Stripe)', cents: stripe.cents, auto: true, cat: 'fees', flag: stripe.synced ? 'synced' : 'estimated', key: 'card-fees', note: stripe.synced ? `From Stripe's balance: every fee it took this month, disputes too. Synced ${syncDay(stripe.at)}` : `Counted by the site: more than Stripe's balance said on ${syncDay(stripe.at)}, since payments came in after it` }] : fees!.n ? [{ label: 'Card fees (Stripe)', cents: fees!.cents, auto: true, about: about.length > 0, cat: 'fees', flag: about.length ? 'estimated' : 'auto', key: 'card-fees', note: about.length ? `Counted automatically, about: ${about.join(', ')}` : 'Counted automatically, as Stripe reported it' }] : [];
  const disputed = !stripe && disputes!.n ? [{ label: 'Card disputes (Stripe)', cents: disputes!.cents, auto: true, cat: 'fees', flag: 'auto', key: 'disputes', note: `Counted automatically, as Stripe reported it${disputes!.back ? `. ${usd(disputes!.back)} came back for a won dispute` : ''}` }] : [];
  // Microsoft's script sends its costs once it runs (bing.ts); before that, and for the other places, the weeks are typed in on Where clients come from (spend.ts).
  const costs = [...(adRows!.cents ? [{ label: 'Google Ads', cents: adRows!.cents, auto: true, cat: 'ads', flag: 'auto', key: 'google-ads' }] : []), ...fee, ...disputed, ...[...elsewhere].filter(([c, n]) => n > 0 && c in CHANNELS).map(([c, n]) => ({ label: CHANNELS[c as Channel], cents: n, auto: true, cat: 'ads', flag: c === 'microsoft-ads' && bingOn ? 'auto' : 'typed', key: c })), ...(openai ? [{ label: 'The assistant', cents: openai.cents, auto: true, cat: 'ai', flag: openai.synced ? 'synced' : 'estimated', key: 'assistant', note: openai.synced ? `From OpenAI's own bill, synced ${syncDay(openai.at)}` : `Counted by the site: more than OpenAI's bill said on ${syncDay(openai.at)}` }] : ai!.cents >= 1 ? [{ label: 'The assistant', cents: Math.round(ai!.cents), auto: true, cat: 'ai', flag: 'estimated', key: 'assistant' }] : []),
    // A second line of one provider in the same month counts nothing (putSynced), so it is left out.
    ...lines.filter((l) => l.kind === 'out' && !(l.synced?.[m] === 0 && l.syncedBy && lines.some((x) => x !== l && x.syncedBy === l.syncedBy && Number(x.id) < Number(l.id) && x.synced?.[m] != null))).map(typed),
    // A provider that reported this month with no typed line for it (Anthropic's API, ImprovMX, ElevenLabs): a line of its own.
    ...PROVIDERS.filter((p) => loose.get(p.key)?.includes(m)).map((p) => ({ label: p.name, cents: got(p.key)!.cents, auto: true, cat: p.cat, flag: 'synced', key: `sync:${p.key}`, note: `From ${p.from}, synced ${syncDay(got(p.key)!.at)}. No price typed in` }))];
  const sum = (l: Row[]): number => l.reduce((t, x) => t + Number(x.cents), 0);
  return { month: m, /** Google's ads script has sent something once (ads_seen): until then Google Ads is "Not connected yet", as under Every cost source (ledger.ts). */ google: !!bing?.google, /** Paid this month by test clients (people.is_test), in no sum here: how much, and who. */ left_out: { cents: tests.reduce((t, y) => t + Number(y.cents), 0), who: [...new Set(tests.map((y) => String(y.who)))] }, income, costs, /** Paid in this month, the same rule as Spend vs make (ledger.ts): an agreed price not marked paid is in `agreed`, not here. */ in: sum(income.filter((r) => !('agreed' in r))), /** Agreed with a client and not marked paid (the `agreed` lines of `income`): in no sum. */ agreed: sum(income.filter((r) => 'agreed' in r)), out: sum(costs), /** Of `out`: what Stripe kept, from its balance once synced. */ fees: stripe ? stripe.cents : fees!.cents, /** Whether the page names the line also while it is $0. */ cards: cards(), /** Collected for the state, so it is in no other sum. */ tax: paid.reduce((t, y) => t + y.tax, 0), every: clients.reduce((t, c) => t + c.every, 0), /** What the tools cost in an average month, yearly ones included. */ fixed: Math.round(tools.filter((t) => t.on && t.repeats !== 'once').reduce((n, t) => n + (t.repeats === 'year' ? shareOf(t, m) / 12 : shareOf(t, m)), 0)), tools: tools.map((t) => t.label), empty: !tools.length };
}
export async function saveMoney(id: number | null, b: Record<string, any>) {
  if (id) { if (b.remove) await q(`DELETE FROM money WHERE id = $1`, [id]); else if (b.stop) await q(`UPDATE money SET ends = (now() AT TIME ZONE '${TZ}')::date WHERE id = $1`, [id]); return { ok: true }; }
  const label = str(b.label, 120), cents = Math.round(Number(b.amount) * 100), repeats = ['once', 'month', 'year'].includes(b.repeats) ? b.repeats : 'once';
  if (!label || !Number.isFinite(cents) || cents <= 0 || cents > 1e9) throw new Fail(400, 'Add what it is and how much.');
  return one(`INSERT INTO money (kind, label, cents, repeats, starts) VALUES ($1,$2,$3,$4,COALESCE($5::date, (now() AT TIME ZONE '${TZ}')::date)) RETURNING *`, [b.kind === 'in' ? 'in' : 'out', label, cents, repeats, /^\d{4}-\d\d-\d\d$/.test(b.starts ?? '') ? b.starts : null]);
}
