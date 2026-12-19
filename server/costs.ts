import { q, tx, type Row } from './db.js';
import { inUse, SERVICES, type Service } from './services.js';
import { byKey, openSync, PROVIDERS, putSynced, syncedIn, TYPED_WHY } from './providers.js';
import { cardState } from './stripe.js';
import { GOT, TOTAL } from './tax.js';
import { Fail, str } from './util.js';
import { isCat, PARTNER } from '../src/shared/costcats.js';
import * as instagram from './instagram.js';
import * as whatsapp from './whatsapp.js';

const TZ = 'America/New_York', env = (k: string) => !!process.env[k]?.trim();
/** Stripe's standard price for a card from the US, and what Billing adds to a month of a plan. Only used where Stripe didn't say what it kept, so it is "about".
 * Affirm and Klarna cost more (stripe.com/pricing/local-payment-methods, December 18, 2026): 6% and 5.99%, with the same 30 cents. */
export const FEE = { percent: 2.9, cents: 30, monthly: 0.7, affirm: 6, klarna: 5.99 };
/** A payment `y` that a card paid. */
export const BY_CARD = `(y.paid_on IS NOT NULL AND (y.stripe_pi IS NOT NULL OR y.stripe_invoice IS NOT NULL))`;
/**
 * What Stripe kept of a payment `y` paid by card, in cents: what its balance transaction said (`card_fee_cents`, stripe.ts), or else the standard price of what came in.
 * A month of a plan without a payment intent (marked paid in Stripe, or paid from a credit) charged no card, so it has no card fee to guess.
 * A month of a plan adds Billing's share, which Stripe takes apart from the charge, so that part is always worked out. A refund or a lost dispute changes nothing: Stripe keeps its fee.
 */
export const CARD_FEE = `(COALESCE(y.card_fee_cents, CASE WHEN y.stripe_pi IS NOT NULL THEN round(${GOT} * (CASE y.method WHEN 'Affirm' THEN ${FEE.affirm} WHEN 'Klarna' THEN ${FEE.klarna} ELSE ${FEE.percent} END) / 100 + ${FEE.cents})::int ELSE 0 END) + CASE WHEN y.stripe_invoice IS NOT NULL THEN round(${TOTAL} * ${FEE.monthly} / 100)::int ELSE 0 END)`;
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: TZ }), thisMonth = () => today().slice(0, 7);
const dayName = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
/** money.service of a line written down under Costs, Other and temporary: no service owns it, whatever its name begins with. */
export const OTHER = 'other';
/**
 * A cost line in `money` carries the names of Vero Photography's business_costs table (December 19, 2026), so both admins read alike:
 * label, vendor, category (one of the eight groups, src/shared/costcats.ts; empty: guessed from the name), cents (the full amount; Vero's `amount` in dollars), repeats, starts, ends,
 * share_percent (gerz.dev's part, 100 when not shared) with shared_with, flag (typed, estimated or auto), and provider, synced_at and sync_note for a later sync with the provider's own API.
 * first_cents (Vero's first_amount, in cents): the price of the first period, the month (or year) it starts, when it differs (ElevenLabs: $11 the first month, then $22). note: anything to remember.
 * No sync exists yet: a line without a provider says "Not connected yet".
 */
/**
 * A line's price and gerz.dev's part in month `m`, from its history (money_prices, Alex December 19, 2026: a change counts from the month chosen, the months before keep theirs):
 * the latest row from `m` or before, else the first row, else the line's own price. A line that was never changed has no rows, so it reads exactly as before.
 * `l.prices`: [{ from: 'YYYY-MM', cents, share }], oldest first, as the queries below bring them. Without a month: the line's own, which is the price of this month.
 */
export const priceAt = (l: Row, m?: string): { cents: number; share: number } => {
  const rows: { from: string; cents: number; share: number }[] = Array.isArray(l.prices) ? l.prices : [], own = { cents: Number(l.cents), share: Number(l.share_percent ?? 100) };
  if (!m || !rows.length) return own;
  const r = rows.filter((x) => x.from <= m).at(-1) ?? rows[0];
  return { cents: Number(r.cents), share: Number(r.share ?? 100) };
};
/** The SQL that brings a line's history along as `prices`, for a query on money. */
export const PRICES = `(SELECT json_agg(json_build_object('from', to_char(mp.from_month, 'YYYY-MM'), 'cents', mp.cents, 'share', mp.share_percent) ORDER BY mp.from_month) FROM money_prices mp WHERE mp.money_id = money.id) AS prices`;
/** gerz.dev's part of a line: all of it, or its share of a cost shared with Vero Photography. Every sum counts this; the full amount shows beside it. */
export const shareOf = (l: Row, m?: string) => { const p = priceAt(l, m).share, c = priceIn(l, m); return p > 0 && p < 100 ? Math.round((c * p) / 100) : c; };
/**
 * What a line costs in month `m`: what its provider reported for that month (providers.ts putSynced), else its first price in the month it starts, if it has one,
 * else its price in that month. Without a month: its usual price.
 */
export const priceIn = (l: Row, m?: string) => (m && l.synced?.[m] != null ? Number(l.synced[m]) : m && l.first_cents != null && String(l.since ?? l.starts ?? '').slice(0, 7) === m ? Number(l.first_cents) : priceAt(l, m).cents);
/** Said under a shared line: "50% of $22, shared with Vero Photography". */
export const sharedSay = (l: Row, m?: string) => { const p = priceAt(l, m).share; return p > 0 && p < 100 ? `${p === 50 ? 'Half' : `${p}%`} of ${usd(priceIn(l, m))}, shared with ${l.shared_with || PARTNER}` : ''; };
/** "$22 until Nov 2026, $33 from Dec 2026": a line's prices over time, when it has more than one. Shares that changed say so too. */
export const historySay = (l: Row) => {
  const rows: { from: string; cents: number; share: number }[] = (Array.isArray(l.prices) ? l.prices : []).filter((r: Row, i: number, a: Row[]) => i === 0 || r.cents !== a[i - 1].cents || r.share !== a[i - 1].share);
  if (rows.length < 2) return null;
  const mon = (m: string) => new Date(`${m}-01T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
  const one = (r: { cents: number; share: number }) => `${usd(r.cents)}${r.share < 100 ? ` (${r.share}% ours)` : ''}`;
  return rows.map((r, i) => (i < rows.length - 1 ? `${one(r)} until ${mon(shift(rows[i + 1].from, -1))}` : `${one(r)} from ${mon(r.from)}`)).join(', ');
};
const shift = (m: string, n: number) => { const d = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5)) - 1 + n, 1)); return d.toISOString().slice(0, 7); };
const hoursSince = (at: string) => (Date.now() - Date.parse(at)) / 36e5;
const usd = (c: number) => `$${(c / 100).toLocaleString('en-US', { minimumFractionDigits: c % 100 ? 2 : 0 })}`;

type State = 'ok' | 'off' | 'bad' | 'look' | 'unknown';
/** What the site knows by itself, without asking the service and without showing a key. The daily check's open findings come first. */
async function stateOf(s: Service, found: Row[], seen: Row): Promise<[State, string]> {
  const mine = found.filter((f) => s.watch.some((w) => f.key === w || f.key.startsWith(`${w}.`))), worst = mine.find((f) => f.bad) ?? mine[0];
  if (worst) return [worst.bad ? 'bad' : 'look', worst.title];
  switch (s.key) {
    case 'vercel': return env('VERCEL') ? ['ok', 'The site runs there'] : ['unknown', 'This copy runs somewhere else, so it can\'t tell'];
    case 'neon': return env('DATABASE_URL') ? ['ok', 'The database answers'] : ['unknown', 'This copy keeps its data on this computer'];
    case 'resend': return env('RESEND_API_KEY') ? ['ok', seen.mail ? `Last email sent ${ago(seen.mail)}` : 'Ready to send'] : ['off', 'Its key is missing, so no email goes out'];
    case 'improvmx': return env('INBOX_TOKEN') ? ['ok', seen.got ? `Last email came in ${ago(seen.got)}` : 'Ready, no email has come in yet'] : ['off', 'Emails to you don\'t reach the inbox here'];
    case 'stripe': { const c = cardState(); return c === 'on' ? ['ok', 'Takes real payments'] : c === 'sandbox' ? ['ok', 'In test mode: no real money'] : c === 'off' ? ['off', 'Clients can\'t pay by card yet'] : ['bad', 'A setting is wrong, so clients can\'t pay by card']; }
    case 'ads': return !seen.ads ? ['off', 'Its script hasn\'t sent anything yet'] : hoursSince(seen.ads) > 26 ? ['look', `Its script last sent numbers ${ago(seen.ads)}`] : ['ok', `Its script sent numbers ${ago(seen.ads)}`];
    case 'openai': return ['ok', 'The assistant has its key'];
    case 'github': return env('WORKER_REPO') && env('WORKER_TOKEN') ? ['ok', 'Changes for clients start there'] : ['unknown', 'The site can\'t check this'];
    case 'meta': { const w = whatsapp.stage(), i = instagram.stage(), on = [w === 'on' && 'WhatsApp', i === 'on' && 'Instagram'].filter(Boolean); return w === 'part' || i === 'part' ? ['off', 'Some of its settings are missing'] : ['ok', `${on.join(' and ')} connected`]; }
    default: return ['unknown', 'The site can\'t check this'];
  }
}
function ago(at: string) { const h = hoursSince(at); return h < 1 ? 'less than an hour ago' : h < 48 ? `${Math.round(h)} h ago` : `${Math.round(h / 24)} days ago`; }

/** The tiles of the Integrations page. */
export async function integrations() {
  const [found, seen] = await Promise.all([
    q(`SELECT key, bad, title FROM watch_problems WHERE open AND key NOT LIKE 'care.%' ORDER BY bad DESC, since`).catch(() => [] as Row[]),
    q(`SELECT (SELECT value #>> '{}' FROM settings WHERE key = 'ads_seen') AS ads, (SELECT max(m.created_at) FROM messages m JOIN threads t ON t.id = m.thread_id WHERE m.direction = 'out' AND m.delivery_id IS NOT NULL AND t.channel NOT IN ('whatsapp','instagram')) AS mail,
      (SELECT max(m.created_at) FROM messages m JOIN threads t ON t.id = m.thread_id WHERE m.direction = 'in' AND t.channel = 'email') AS got`).then((r) => r[0]),
  ]);
  return { services: await Promise.all(inUse().map(async (s) => { const [state, said] = await stateOf(s, found, { ...seen, mail: seen.mail && new Date(seen.mail).toISOString(), got: seen.got && new Date(seen.got).toISOString() }); return { key: s.key, name: s.name, does: s.does, link: s.link(), button: s.button, state, said }; })) };
}

/** A written-down price belongs to a service when it says so, or when its name begins like the service. Only services in use: a price of one that isn't stays a line of its own, so it is still counted, as on the Money page. */
const ownerOf = (l: Row, of = SERVICES) => of.find((s) => s.key === l.service) ?? (l.service ? undefined : of.find((s) => s.also?.some((a) => l.label.toLowerCase().startsWith(a.toLowerCase()))));
/** Like the Money page: monthly lines every month they run, yearly ones in the month they renew, once in their month. */
const counts = (l: Row, m: string) => { const s = l.starts.slice(0, 7), e = l.ends?.slice(0, 7); return s <= m && (!e || e >= m) && (l.repeats === 'month' || (l.repeats === 'once' && s === m) || (l.repeats === 'year' && s.slice(5) === m.slice(5))); };

type Cell = { key: string; name: string; cents: number; about: boolean; basis: string };
/**
 * What each service costs, month by month, for up to twelve months, and what next month will likely cost.
 * Real where the site has the number (Google's own report, the fees Stripe reported), "about" where it counts by itself (other card fees, the assistant),
 * otherwise the price Alex entered. A service without a price is named and left out of the sums, never guessed.
 */
export async function costs() {
  const now = thisMonth(), used = inUse();
  const [lines, ads, ai, cards, mails, disputes] = await Promise.all([
    q(`SELECT id::int, label, cents, repeats, starts::text, ends::text, service, provider, category, share_percent, shared_with, first_cents, note, ${PRICES} FROM money WHERE kind = 'out' ORDER BY starts, id`),
    q(`SELECT to_char(day, 'YYYY-MM') AS m, sum(cents)::int AS c FROM ads_days GROUP BY 1`),
    q(`SELECT to_char(at AT TIME ZONE '${TZ}', 'YYYY-MM') AS m, sum(cents)::float8 AS c FROM ai_use GROUP BY 1`),
    q(`SELECT to_char(y.paid_on, 'YYYY-MM') AS m, count(*)::int AS n, sum(${CARD_FEE})::int AS c, count(*) FILTER (WHERE y.card_fee_cents IS NULL AND y.stripe_pi IS NOT NULL)::int AS guessed, count(*) FILTER (WHERE y.card_fee_cents IS NOT NULL)::int AS told, count(*) FILTER (WHERE y.stripe_invoice IS NOT NULL)::int AS monthly FROM payments y WHERE ${BY_CARD} GROUP BY 1`),
    q(`SELECT to_char(m.created_at AT TIME ZONE '${TZ}', 'YYYY-MM') AS m, count(*)::int AS n FROM messages m JOIN threads t ON t.id = m.thread_id WHERE m.direction = 'out' AND m.delivery_id IS NOT NULL AND m.status <> 'failed' AND t.channel NOT IN ('whatsapp','instagram') GROUP BY 1`),
    q(`SELECT to_char(day, 'YYYY-MM') AS m, sum(cents)::int AS c FROM dispute_fees GROUP BY 1`),
  ]);
  const by = (rows: Row[]) => new Map(rows.map((r) => [r.m, r])), A = by(ads), I = by(ai), C = by(cards), M = by(mails), D = by(disputes);
  const some = (n: number) => (n === 1 ? 'one card payment' : `${n} card payments`);
  /** Says what was reported and what was worked out. The words "2.9% + 30¢ of" stay as they were for payments Stripe said nothing about. */
  const feeBasis = (r: Row) => [r.told && `What Stripe reported it kept of ${some(r.told)}`, r.guessed && `${FEE.percent}% + ${FEE.cents}¢ of ${some(r.guessed)}: Stripe's standard price`, r.monthly && `${FEE.monthly}% more for monthly ones`].filter(Boolean).join('; ') + ', taken before the money arrives';
  const own = new Map<string, Row[]>(), other: Row[] = [];
  for (const l of lines) { const s = ownerOf(l, used); if (s) own.set(s.key, [...(own.get(s.key) ?? []), l]); else other.push(l); }
  const plain = (n: number) => n.toLocaleString('en-US');

  /** One service in one month. Null: nothing to say, the service wasn't paid for or not used. */
  const cell = (s: Service, m: string): Cell | null => {
    const base = { key: s.key, name: s.name };
    if (s.cost === 'ads') { const r = A.get(m); return r ? { ...base, cents: r.c, about: false, basis: 'As Google\'s script reported it' } : null; }
    if (s.cost === 'ai') { const y = openSync(got('openai', m), Math.round(I.get(m)?.c ?? 0), m); if (y) return { ...base, cents: y.cents, about: !y.synced, basis: y.synced ? `From OpenAI's own bill, synced ${syncDay(y.at)}` : `Counted by the site: more than OpenAI's bill said on ${syncDay(y.at)}` }; const r = I.get(m); return r && r.c >= 1 ? { ...base, cents: Math.round(r.c), about: true, basis: 'Counted by the site from what the assistant used. OpenAI\'s bill can differ a little' } : null; }
    if (s.cost === 'fees') { // Card fees, and what disputes cost (stripe.ts), as on the Money page. Stripe's own balance, once synced, holds both.
      const y = openSync(got('stripe', m), (C.get(m)?.c ?? 0) + (D.get(m)?.c ?? 0), m); if (y) return { ...base, cents: y.cents, about: !y.synced, basis: y.synced ? `From Stripe's balance: every fee it took, disputes too. Synced ${syncDay(y.at)}` : `Counted by the site: more than Stripe's balance said on ${syncDay(y.at)}, since payments came in after it` };
      const r = C.get(m), d = D.get(m), said = d && `${d.c < 0 ? 'Given back for a won dispute' : 'Dispute fees'}: ${usd(Math.abs(d.c))}, as Stripe reported them`;
      return r || d ? { ...base, cents: (r?.c ?? 0) + (d?.c ?? 0), about: !!r && (r.guessed > 0 || r.monthly > 0), basis: [r && feeBasis(r), said].filter(Boolean).join('. ') } : null;
    }
    const l = (own.get(s.key) ?? []).filter((x) => counts(x, m));
    if (!l.length) { const p = byKey(s.key), y = p && loose.get(p.key)?.includes(m) ? got(p.key, m) : undefined; return y ? { ...base, cents: y.cents, about: false, basis: `From ${p!.from}, synced ${syncDay(y.at)}. No price typed in` } : null; }
    const mail = s.key === 'resend' && M.get(m) ? `. ${plain(M.get(m)!.n)} emails to people this month, sign-in codes not counted` : '';
    const shared = l.map((x) => sharedSay(x, m)).filter(Boolean)[0];
    const sy = l.find((x) => x.synced?.[m] != null), by = sy && byKey(sy.syncedBy);
    return { ...base, cents: l.reduce((t, x) => t + shareOf(x, m), 0), about: false, basis: `${by ? `From ${by.from}, synced ${syncDay(sy.syncedAt[m])}` : l.some((x) => x.repeats === 'year') ? 'Yearly price you entered' : 'Price you entered'}${shared ? `. ${shared}` : ''}${mail}${!by && TYPED_WHY[s.key] ? `. ${TYPED_WHY[s.key]}` : ''}` };
  };
  const others = (m: string, once = true): Cell[] => other.filter((l) => (once || l.repeats !== 'once') && counts(l, m)).map((l) => ({ key: `money:${l.id}`, name: l.label, cents: shareOf(l, m), about: false, basis: [l.service === OTHER ? (l.repeats === 'once' ? `Once, ${dayName(l.starts)}` : `${l.repeats === 'year' ? 'Yearly' : 'Monthly'}, ${l.ends ? `${l.ends < today() ? 'ended' : 'until'} ${dayName(l.ends)}` : 'until you end it'}`) : l.repeats === 'year' ? 'Yearly, written down on the Money page' : l.repeats === 'once' ? 'Once, written down on the Money page' : 'Written down on the Money page', l.synced?.[m] != null ? `From ${byKey(l.syncedBy)?.from ?? 'its provider'}, synced ${syncDay(l.syncedAt[m])}` : l.first_cents != null && l.starts.slice(0, 7) === m ? `First ${l.repeats === 'year' ? 'year' : 'month'}, then ${usd(priceAt(l, shift(m, 1)).cents)}` : '', sharedSay(l, m), l.note ?? ''].filter(Boolean).join('. ') }));

  // From the first month with any cost, at most twelve.
  const firsts = [...lines.map((l) => l.starts.slice(0, 7)), ...[...ads, ...ai, ...cards, ...disputes].map((r) => r.m)].filter((m) => m <= now).sort();
  const start = firsts.length ? (firsts[0] > shift(now, -11) ? firsts[0] : shift(now, -11)) : now, list: string[] = [];
  for (let m = start; m <= now; m = shift(m, 1)) list.push(m);
  // What a provider's own API reported replaces the typed or worked-out amount of that month (providers.ts), here as on Money.
  const synced = await syncedIn([...list, shift(now, 1)]), loose = putSynced(lines, synced, [...list, shift(now, 1)]), got = (k: string, m: string) => synced.get(k)?.get(m);
  const syncDay = (at: string) => dayName(new Date(at).toLocaleDateString('en-CA', { timeZone: TZ }));
  // A provider that reported a month no typed line runs in, and that no service of the site stands for (Anthropic's API, ElevenLabs), is a line of its own.
  const unowned = (m: string): Cell[] => PROVIDERS.filter((p) => p.owns && !used.some((s) => s.key === p.key) && loose.get(p.key)?.includes(m)).map((p) => ({ key: `sync:${p.key}`, name: p.name, cents: got(p.key, m)!.cents, about: false, basis: `From ${p.from}, synced ${syncDay(got(p.key, m)!.at)}. No price typed in` }));
  const months = list.map((m) => { const rows = [...used.map((s) => cell(s, m)).filter((c): c is Cell => !!c), ...others(m), ...unowned(m)]; return { month: m, rows, cents: rows.reduce((t, r) => t + r.cents, 0), about: rows.some((r) => r.about) }; });

  // Next month: the prices that run then, and for what is used, the average of the last three whole months.
  const next = shift(now, 1), whole = list.filter((m) => m < now).slice(-3), avg = (f: (m: string) => number) => (whole.length ? Math.round(whole.reduce((t, m) => t + f(m), 0) / whole.length) : 0);
  const ahead = [...used.flatMap((s): Cell[] => {
    if (s.cost === 'plan') { const c = cell(s, next); return c ? [{ ...c, basis: c.basis.replace(/\. .*/, '') }] : []; }
    const cents = avg((m) => cell(s, m)?.cents ?? 0); return cents ? [{ key: s.key, name: s.name, cents, about: true, basis: `The average of ${whole.length === 1 ? 'the last month' : `the last ${whole.length} months`}` }] : [];
  }), ...others(next, false), ...unowned(next)];
  const priced = new Set(lines.filter((l) => l.repeats !== 'once').map((l) => ownerOf(l, used)?.key)), missing = used.filter((s) => s.cost === 'plan' && !priced.has(s.key)).map((s) => ({ key: s.key, name: s.name, per: s.per ?? 'month' }));
  const mailNow = M.get(now)?.n ?? 0;
  return {
    month: now, months, missing, fee: FEE,
    next: { month: next, rows: ahead, cents: ahead.reduce((t, r) => t + r.cents, 0), about: ahead.some((r) => r.about) },
    /** How much of the email plan is used. Resend's free plan: 3,000 a month and 100 a day. MAIL_A_DAY is set once the plan is bigger. */
    mail: { month: mailNow, plan: process.env.MAIL_A_DAY ? null : 3000 },
    services: used.map((s) => ({ key: s.key, name: s.name, cost: s.cost, per: s.per ?? 'month', prices: (own.get(s.key) ?? []).map((l) => ({ id: l.id, cents: Number(l.cents), repeats: l.repeats, from: l.starts.slice(0, 7), until: l.ends?.slice(0, 7) ?? null })) })),
    /** Other and temporary costs: every line that repeats and belongs to no service, as Fax.Plus until the EIN arrives. One that ended shows as ended for a year, then only in the months it ran. */
    others: other.filter((l) => l.repeats !== 'once' && (!l.ends || l.ends >= shift(now, -12))).map((l) => ({ id: l.id, label: l.label, cents: priceAt(l, now).cents, repeats: l.repeats, from: l.starts, ends: l.ends ?? null, ended: !!l.ends && l.ends < today(), mine: l.service === OTHER,
      /** `cents` is the full amount this month (from its history); `share_percent` gerz.dev's part (100: not shared), so the page can say both. */ share_percent: priceAt(l, now).share, service: l.service ?? null, shared_with: l.shared_with ?? null, category: l.category ?? null, first: l.first_cents == null ? null : Number(l.first_cents), note: l.note ?? null,
      /** "$22 until Nov 2026, $33 from Dec 2026" once its price or part changed (money_prices); null before. */ history: historySay(l), provider: l.provider ?? null })),
  };
}

/**
 * A service's price from a month on, until the next price that is already entered. The price before it ends the month before;
 * one that starts in the same month is replaced. Lines on the Money page that are paid once are never touched. 0 is a free plan.
 */
export async function setPrice(b: Record<string, any>) {
  const s = inUse().find((x) => x.key === b.service && x.cost === 'plan'), from = str(b.from, 7), dollars = Number(String(b.amount ?? '').replace(/[$,\s]/g, '')), cents = Math.round(dollars * 100), repeats = b.repeats === 'year' ? 'year' : 'month';
  if (!s) throw new Fail(400, 'That service has no price to enter.');
  if (String(b.amount ?? '').trim() === '' || !Number.isFinite(dollars) || cents < 0 || cents > 1e8) throw new Fail(400, 'Type what it costs. 0 is fine for a free plan.');
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(from) || from < shift(thisMonth(), -36) || from > shift(thisMonth(), 12)) throw new Fail(400, 'Choose the month this price starts.');
  return tx(async () => {
    const mine = (await q(`SELECT id::int, label, service, repeats, starts::text, ends FROM money WHERE kind = 'out' AND repeats <> 'once' ORDER BY starts FOR UPDATE`)).filter((l) => ownerOf(l)?.key === s.key), day = `${from}-01`;
    const same = mine.filter((l) => l.starts.slice(0, 7) === from).map((l) => l.id), before = mine.filter((l) => l.starts < day).map((l) => l.id), next = mine.find((l) => l.starts.slice(0, 7) > from);
    if (same.length) await q(`DELETE FROM money WHERE id = ANY($1)`, [same]);
    if (before.length) await q(`UPDATE money SET ends = $2::date - 1 WHERE id = ANY($1) AND (ends IS NULL OR ends >= $2::date)`, [before, day]);
    const row = (await q(`INSERT INTO money (kind, label, cents, repeats, starts, ends, service) VALUES ('out', $1, $2, $3, $4::date, $5::date - 1, $6) RETURNING id::int`, [s.name, cents, repeats, day, next ? `${next.starts.slice(0, 7)}-01` : null, s.key]))[0];
    return { ok: true, id: row.id, replaced: same.length };
  });
}

/**
 * Costs, Other and temporary, and "+ Add a cost" on Money: a line with a name, a price, how often (monthly unless said), the day it starts (today unless said) and, if it is known, the day it ends (Fax.Plus until the EIN arrives).
 * It counts on the Money page too, and after its last day it shows as ended. Nothing is deleted when it ends.
 * `first`: the price of the first month (or year) when it differs (ElevenLabs: $11 the first month, then $22); empty: the same. `note`: anything to remember, so it stays out of the name.
 * `category`: one of the eight groups, else guessed from the name. `shared`: shared with Vero Photography, `share` gerz.dev's part in percent (50 unless said).
 * `id`: change a line: only what is sent changes (`ends`, a day or null for no end; and name, price, first price, start, note, group, share), or `remove` it after a typing mistake. Only lines that no service owns.
 */
export async function saveOther(id: number | null, b: Record<string, any>) {
  const real = (d: string) => /^\d{4}-\d\d-\d\d$/.test(d) && new Date(`${d}T12:00:00Z`).toISOString().startsWith(d), day = (v: unknown) => (v == null || v === '' ? null : str(v, 10));
  const price = (v: unknown) => { const d = Number(String(v ?? '').replace(/[$,\s]/g, '')); return String(v ?? '').trim() !== '' && Number.isFinite(d) ? Math.round(d * 100) : NaN; };
  const has = (k: string) => Object.hasOwn(b, k), ends = day(b.ends), starts = day(b.starts);
  if (ends !== null && (!real(ends) || ends < shift(thisMonth(), -36) || ends > shift(thisMonth(), 120))) throw new Fail(400, 'Choose the day it ends, or no end.');
  const badStart = (d: string | null) => d !== null && (!real(d) || d < `${shift(thisMonth(), -36)}-01` || d > `${shift(thisMonth(), 12)}-01`);
  // A line's own start, sent back unchanged by the Change form, is never refused: else a line older than three years could no longer be ended.
  if (!id && badStart(starts)) throw new Fail(400, 'Choose the day it starts.');
  if (has('category') && b.category != null && b.category !== '' && !isCat(b.category)) throw new Fail(400, 'Choose one of the groups.');
  const share = b.shared === true ? (b.share == null || b.share === '' ? 50 : Number(b.share)) : 100;
  if (b.shared === true && (!Number.isInteger(share) || share < 1 || share > 99)) throw new Fail(400, 'Write gerz.dev\'s part in percent, 1 to 99.');
  const partner = b.shared === true ? PARTNER : null, category = isCat(b.category) ? b.category : null, note = str(b.note, 300).replace(/\s+/g, ' ').trim() || null;
  const label = str(b.label, 120).replace(/\s+/g, ' ').trim(), cents = price(b.amount), first = b.first == null || String(b.first).trim() === '' ? null : price(b.first);
  if (first !== null && (!(first >= 0) || first > 1e8)) throw new Fail(400, 'Type what the first month costs, or leave it empty.');
  if (id) {
    const l = (await q(`SELECT id::int, label, service, starts::text, ends::text, repeats, cents, share_percent, ${PRICES} FROM money WHERE id = $1 AND kind = 'out' AND repeats <> 'once'`, [id]))[0];
    if (!l || ownerOf(l, inUse())) throw new Fail(404, 'That cost is gone.');
    if (b.remove === true) { await q(`DELETE FROM money WHERE id = $1`, [id]); return { ok: true }; }
    if (starts !== l.starts && badStart(starts)) throw new Fail(400, 'Choose the day it starts.');
    if (has('label') && !label) throw new Fail(400, 'Name what it is.');
    if (has('amount') && (!(cents > 0) || cents > 1e8)) throw new Fail(400, 'Type what it costs.');
    const from = starts ?? l.starts, to = has('ends') ? ends : l.ends;
    if (to !== null && to < from) throw new Fail(400, 'It can\'t end before it started.');
    // A new price or part counts from a month on (Alex, December 19, 2026): this month unless said, never before the line starts. The months before keep theirs.
    const priced = has('amount') || typeof b.shared === 'boolean', first0 = from.slice(0, 7);
    let since = b.from == null || b.from === '' ? thisMonth() : str(b.from, 7);
    if (priced && (!/^\d{4}-(0[1-9]|1[0-2])$/.test(since) || since > shift(thisMonth(), 12))) throw new Fail(400, 'Choose the month the new price starts.');
    if (since < first0) since = first0;
    // Only what was sent changes: the End form sends the day alone, the Change form all of it.
    const set: [string, unknown][] = [];
    if (has('ends')) set.push(['ends', ends]);
    if (starts !== null && starts !== l.starts) set.push(['starts', starts]);
    if (has('label')) set.push(['label', label]);
    if (has('first')) set.push(['first_cents', has('amount') && first === cents ? null : first]);
    if (has('note')) set.push(['note', note]);
    if (has('category')) set.push(['category', category]);
    return tx(async () => {
      if (priced) {
        const was = priceAt(l, since), newCents = has('amount') ? cents : was.cents, newShare = typeof b.shared === 'boolean' ? share : was.share;
        if (newCents !== was.cents || newShare !== was.share) {
          // The first change keeps the price the line had until then, from its first month, so no month before `since` moves.
          if (!(l.prices ?? []).length && since > first0) await q(`INSERT INTO money_prices (money_id, from_month, cents, share_percent) VALUES ($1, $2::date, $3, $4) ON CONFLICT DO NOTHING`, [id, `${first0}-01`, Number(l.cents), Number(l.share_percent ?? 100)]);
          await q(`INSERT INTO money_prices (money_id, from_month, cents, share_percent) VALUES ($1, $2::date, $3, $4) ON CONFLICT (money_id, from_month) DO UPDATE SET cents = EXCLUDED.cents, share_percent = EXCLUDED.share_percent, at = now()`, [id, `${since}-01`, newCents, newShare]);
          // A later row that only carried the old value along takes the new one; one that changed it on purpose keeps its own.
          // Only the rows right after it that still had the old value; the first that differs, and all after it, keep theirs.
          const later = ((l.prices ?? []) as { from: string; cents: number; share: number }[]).filter((r) => r.from > since), run = <K extends 'cents' | 'share'>(k: K, old: number) => { const out: string[] = []; for (const r of later) { if (Number(r[k]) !== old) break; out.push(`${r.from}-01`); } return out; };
          if (newCents !== was.cents) { const d = run('cents', was.cents); if (d.length) await q(`UPDATE money_prices SET cents = $2 WHERE money_id = $1 AND from_month = ANY($3::date[])`, [id, newCents, d]); }
          if (newShare !== was.share) { const d = run('share', was.share); if (d.length) await q(`UPDATE money_prices SET share_percent = $2 WHERE money_id = $1 AND from_month = ANY($3::date[])`, [id, newShare, d]); }
          // The line itself says the price of this month (or its first, when it starts later): the Costs page and every sum without a month read it.
          const now = (await q(`SELECT cents, share_percent, (SELECT bool_or(share_percent < 100) FROM money_prices WHERE money_id = $1) AS shared FROM money_prices WHERE money_id = $1 ORDER BY from_month <= $2::date DESC, CASE WHEN from_month <= $2::date THEN from_month END DESC NULLS LAST, from_month LIMIT 1`, [id, `${thisMonth()}-01`]))[0];
          set.push(['cents', now.cents], ['share_percent', now.share_percent], ['shared_with', now.shared ? PARTNER : null]);
        }
      }
      if (set.length) await q(`UPDATE money SET ${set.map(([k], i) => `${k} = $${i + 2}`).join(', ')} WHERE id = $1`, [id, ...set.map(([, v]) => v)]);
      return { ok: true };
    });
  }
  const repeats = ['once', 'year'].includes(b.repeats) ? b.repeats : 'month', from = starts ?? today();
  if (!label) throw new Fail(400, 'Name what it is.');
  if (!(cents > 0) || cents > 1e8) throw new Fail(400, `Type what it costs${repeats === 'month' ? ' a month' : repeats === 'year' ? ' a year' : ''}.`);
  if (ends !== null && ends < (starts ? from : today())) throw new Fail(400, starts ? 'It can\'t end before it starts.' : 'Choose a day from today on, or no end.');
  return (await q(`INSERT INTO money (kind, label, cents, repeats, starts, ends, service, category, share_percent, shared_with, vendor, flag, first_cents, note) VALUES ('out', $1, $2, $3, $4::date, $5::date, $6, $7, $8, $9, $10, 'typed', $11, $12) RETURNING id::int`,
    [label, cents, repeats, from, repeats === 'once' ? null : ends, OTHER, category, share, partner, str(b.vendor, 120) || null, repeats === 'once' || first === cents ? null : first, note]))[0];
}
