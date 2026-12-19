import { q, tx, type Row } from './db.js';
import { inUse, SERVICES, type Service } from './services.js';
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
/** gerz.dev's part of a line: all of it, or its share of a cost shared with Vero Photography. Every sum counts this; the full amount shows beside it. */
export const shareOf = (l: Row, m?: string) => { const p = Number(l.share_percent ?? 100), c = priceIn(l, m); return p > 0 && p < 100 ? Math.round((c * p) / 100) : c; };
/** What a line costs in month `m`: its first price in the month it starts, if it has one, else its price. Without a month: its usual price. */
export const priceIn = (l: Row, m?: string) => (m && l.first_cents != null && String(l.since ?? l.starts ?? '').slice(0, 7) === m ? Number(l.first_cents) : Number(l.cents));
/** Said under a shared line: "50% of $22, shared with Vero Photography". */
export const sharedSay = (l: Row, m?: string) => { const p = Number(l.share_percent ?? 100); return p > 0 && p < 100 ? `${p === 50 ? 'Half' : `${p}%`} of ${usd(priceIn(l, m))}, shared with ${l.shared_with || PARTNER}` : ''; };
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
    q(`SELECT id::int, label, cents, repeats, starts::text, ends::text, service, category, share_percent, shared_with, first_cents, note FROM money WHERE kind = 'out' ORDER BY starts, id`),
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
    if (s.cost === 'ai') { const r = I.get(m); return r && r.c >= 1 ? { ...base, cents: Math.round(r.c), about: true, basis: 'Counted by the site from what the assistant used. OpenAI\'s bill can differ a little' } : null; }
    if (s.cost === 'fees') { // Card fees, and what disputes cost (stripe.ts), as on the Money page.
      const r = C.get(m), d = D.get(m), said = d && `${d.c < 0 ? 'Given back for a won dispute' : 'Dispute fees'}: ${usd(Math.abs(d.c))}, as Stripe reported them`;
      return r || d ? { ...base, cents: (r?.c ?? 0) + (d?.c ?? 0), about: !!r && (r.guessed > 0 || r.monthly > 0), basis: [r && feeBasis(r), said].filter(Boolean).join('. ') } : null;
    }
    const l = (own.get(s.key) ?? []).filter((x) => counts(x, m)); if (!l.length) return null;
    const mail = s.key === 'resend' && M.get(m) ? `. ${plain(M.get(m)!.n)} emails to people this month, sign-in codes not counted` : '';
    const shared = l.map((x) => sharedSay(x, m)).filter(Boolean)[0];
    return { ...base, cents: l.reduce((t, x) => t + shareOf(x, m), 0), about: false, basis: `${l.some((x) => x.repeats === 'year') ? 'Yearly price you entered' : 'Price you entered'}${shared ? `. ${shared}` : ''}${mail}` };
  };
  const others = (m: string, once = true): Cell[] => other.filter((l) => (once || l.repeats !== 'once') && counts(l, m)).map((l) => ({ key: `money:${l.id}`, name: l.label, cents: shareOf(l, m), about: false, basis: [l.service === OTHER ? (l.repeats === 'once' ? `Once, ${dayName(l.starts)}` : `${l.repeats === 'year' ? 'Yearly' : 'Monthly'}, ${l.ends ? `${l.ends < today() ? 'ended' : 'until'} ${dayName(l.ends)}` : 'until you end it'}`) : l.repeats === 'year' ? 'Yearly, written down on the Money page' : l.repeats === 'once' ? 'Once, written down on the Money page' : 'Written down on the Money page', l.first_cents != null && l.starts.slice(0, 7) === m ? `First ${l.repeats === 'year' ? 'year' : 'month'}, then ${usd(Number(l.cents))}` : '', sharedSay(l, m), l.note ?? ''].filter(Boolean).join('. ') }));

  // From the first month with any cost, at most twelve.
  const firsts = [...lines.map((l) => l.starts.slice(0, 7)), ...[...ads, ...ai, ...cards, ...disputes].map((r) => r.m)].filter((m) => m <= now).sort();
  const start = firsts.length ? (firsts[0] > shift(now, -11) ? firsts[0] : shift(now, -11)) : now, list: string[] = [];
  for (let m = start; m <= now; m = shift(m, 1)) list.push(m);
  const months = list.map((m) => { const rows = [...used.map((s) => cell(s, m)).filter((c): c is Cell => !!c), ...others(m)]; return { month: m, rows, cents: rows.reduce((t, r) => t + r.cents, 0), about: rows.some((r) => r.about) }; });

  // Next month: the prices that run then, and for what is used, the average of the last three whole months.
  const next = shift(now, 1), whole = list.filter((m) => m < now).slice(-3), avg = (f: (m: string) => number) => (whole.length ? Math.round(whole.reduce((t, m) => t + f(m), 0) / whole.length) : 0);
  const ahead = [...used.flatMap((s): Cell[] => {
    if (s.cost === 'plan') { const c = cell(s, next); return c ? [{ ...c, basis: c.basis.replace(/\. .*/, '') }] : []; }
    const cents = avg((m) => cell(s, m)?.cents ?? 0); return cents ? [{ key: s.key, name: s.name, cents, about: true, basis: `The average of ${whole.length === 1 ? 'the last month' : `the last ${whole.length} months`}` }] : [];
  }), ...others(next, false)];
  const priced = new Set(lines.filter((l) => l.repeats !== 'once').map((l) => ownerOf(l, used)?.key)), missing = used.filter((s) => s.cost === 'plan' && !priced.has(s.key)).map((s) => ({ key: s.key, name: s.name, per: s.per ?? 'month' }));
  const mailNow = M.get(now)?.n ?? 0;
  return {
    month: now, months, missing, fee: FEE,
    next: { month: next, rows: ahead, cents: ahead.reduce((t, r) => t + r.cents, 0), about: ahead.some((r) => r.about) },
    /** How much of the email plan is used. Resend's free plan: 3,000 a month and 100 a day. MAIL_A_DAY is set once the plan is bigger. */
    mail: { month: mailNow, plan: process.env.MAIL_A_DAY ? null : 3000 },
    services: used.map((s) => ({ key: s.key, name: s.name, cost: s.cost, per: s.per ?? 'month', prices: (own.get(s.key) ?? []).map((l) => ({ id: l.id, cents: Number(l.cents), repeats: l.repeats, from: l.starts.slice(0, 7), until: l.ends?.slice(0, 7) ?? null })) })),
    /** Other and temporary costs: every line that repeats and belongs to no service, as Fax.Plus until the EIN arrives. One that ended shows as ended for a year, then only in the months it ran. */
    others: other.filter((l) => l.repeats !== 'once' && (!l.ends || l.ends >= shift(now, -12))).map((l) => ({ id: l.id, label: l.label, cents: Number(l.cents), repeats: l.repeats, from: l.starts, ends: l.ends ?? null, ended: !!l.ends && l.ends < today(), mine: l.service === OTHER,
      /** `cents` is the full amount; `share_percent` gerz.dev's part (100: not shared), so the page can say both. */ share_percent: Number(l.share_percent ?? 100), shared_with: l.shared_with ?? null, category: l.category ?? null, first: l.first_cents == null ? null : Number(l.first_cents), note: l.note ?? null })),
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
    const l = (await q(`SELECT id::int, label, service, starts::text, ends::text, repeats FROM money WHERE id = $1 AND kind = 'out' AND repeats <> 'once'`, [id]))[0];
    if (!l || ownerOf(l, inUse())) throw new Fail(404, 'That cost is gone.');
    if (b.remove === true) { await q(`DELETE FROM money WHERE id = $1`, [id]); return { ok: true }; }
    if (starts !== l.starts && badStart(starts)) throw new Fail(400, 'Choose the day it starts.');
    if (has('label') && !label) throw new Fail(400, 'Name what it is.');
    if (has('amount') && (!(cents > 0) || cents > 1e8)) throw new Fail(400, 'Type what it costs.');
    const from = starts ?? l.starts, to = has('ends') ? ends : l.ends;
    if (to !== null && to < from) throw new Fail(400, 'It can\'t end before it started.');
    // Only what was sent changes: the End form sends the day alone, the Change form all of it.
    const set: [string, unknown][] = [];
    if (has('ends')) set.push(['ends', ends]);
    if (starts !== null && starts !== l.starts) set.push(['starts', starts]);
    if (has('label')) set.push(['label', label]);
    if (has('amount')) set.push(['cents', cents]);
    if (has('first')) set.push(['first_cents', has('amount') && first === cents ? null : first]);
    if (has('note')) set.push(['note', note]);
    if (has('category')) set.push(['category', category]);
    if (typeof b.shared === 'boolean') set.push(['share_percent', share], ['shared_with', partner]);
    if (set.length) await q(`UPDATE money SET ${set.map(([k], i) => `${k} = $${i + 2}`).join(', ')} WHERE id = $1`, [id, ...set.map(([, v]) => v)]);
    return { ok: true };
  }
  const repeats = ['once', 'year'].includes(b.repeats) ? b.repeats : 'month', from = starts ?? today();
  if (!label) throw new Fail(400, 'Name what it is.');
  if (!(cents > 0) || cents > 1e8) throw new Fail(400, `Type what it costs${repeats === 'month' ? ' a month' : repeats === 'year' ? ' a year' : ''}.`);
  if (ends !== null && ends < (starts ? from : today())) throw new Fail(400, starts ? 'It can\'t end before it starts.' : 'Choose a day from today on, or no end.');
  return (await q(`INSERT INTO money (kind, label, cents, repeats, starts, ends, service, category, share_percent, shared_with, vendor, flag, first_cents, note) VALUES ('out', $1, $2, $3, $4::date, $5::date, $6, $7, $8, $9, $10, 'typed', $11, $12) RETURNING id::int`,
    [label, cents, repeats, from, repeats === 'once' ? null : ends, OTHER, category, share, partner, str(b.vendor, 120) || null, repeats === 'once' || first === cents ? null : first, note]))[0];
}
