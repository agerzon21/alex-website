import { one, q, type Row } from './db.js';
import { month } from './money.js';
import { costs, historySay } from './costs.js';
import { creditPays, NETS } from './adbudget.js';
import { byKey, isOn, PROVIDERS, syncState, TYPED_WHY } from './providers.js';
import { cards } from './stripe.js';
import { CHANNELS, type Channel } from '../src/shared/channels.js';
import { CATS, catOf, EXTRAS, type Flag } from '../src/shared/costcats.js';

/**
 * Spend vs make (Alex, December 19, 2026): what came in against what went out, for this month, last month and the year so far, on top of Money and small on Today.
 * Built from the same months as the Money page (money.ts month), so its sums are the Money page's: every cost line by line in eight groups (src/shared/costcats.ts),
 * how each amount is known (auto, typed, estimated; the words of Vero Photography's admin), and gerz.dev's part only of a cost shared with Vero Photography.
 * Revenue is what was received, by card or another way, without sales tax. A price agreed with a client and not marked paid is expected, not received.
 * `sources`: every cost the code knows about, and which of them are estimated or not connected yet, so a gap shows. Days in New York, money in cents.
 */
const TZ = 'America/New_York';
const shift = (m: string, n: number) => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5)) - 1 + n, 1)).toISOString().slice(0, 7);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const mName = (m: string) => MONTHS[Number(m.slice(5)) - 1], mShort = (m: string) => mName(m).slice(0, 3);
const dayName = (d: string) => `${mShort(d.slice(0, 7))} ${Number(d.slice(8, 10))}`;
const usd = (c: number) => `$${(c / 100).toLocaleString('en-US', { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;

type M = Awaited<ReturnType<typeof month>>;
/** One cost in a period, all its months together. `cents`: gerz.dev's part; `full`: what was charged, more only when shared. */
interface Cost { key: string; name: string; cat: string; flag: Flag; cents: number; full: number; shared: string | null; when: string; sync: string | null; then: number | null; months: string[]; repeats: string | null; ends: string | null; starts: string | null; note: string | null; history: string | null }
interface In { key: string; name: string; cents: number; card: boolean; flag: Flag; when: string; note: string | null }

/** What a line says about when: its rhythm for a line written down, the days so far for what is used. */
function when(c: Cost, now: string, today: string) {
  const n = c.months.length, span = n > 1 ? `${mShort(c.months[0])} to ${mShort(c.months[n - 1])}` : null;
  if (c.repeats === 'once') return `Once, ${c.starts ? dayName(c.starts) : mName(c.months[0])}`;
  if (c.repeats === 'year') return `Yearly, paid in ${mName(c.months[0])}`;
  if (c.then != null && n === 1) return `First ${c.repeats === 'year' ? 'year' : 'month'}, then ${usd(c.then)}`;
  if (c.repeats === 'month') return `Monthly${n > 1 ? `, ${n} months` : ''}${c.ends && c.ends.slice(0, 7) >= c.months[n - 1] ? `, until ${dayName(c.ends)}` : ''}`;
  if (span) return `${span}${c.months[n - 1] === now ? `, to ${dayName(today)}` : ''}`;
  return c.months[0] === now ? `${mShort(now)} 1 to ${Number(today.slice(8, 10))}` : mName(c.months[0]);
}

function period(id: string, title: string, list: string[], got: Map<string, M>, now: string, today: string) {
  const out = new Map<string, Cost>(), income: In[] = [];
  let agreed = 0, tax = 0;
  for (const m of list) {
    const x = got.get(m)!; tax += x.tax;
    for (const r of x.costs as Row[]) {
      const key = r.key ?? `label:${String(r.label).toLowerCase()}`, was = out.get(key);
      const c: Cost = was ?? { key, name: r.label, cat: r.cat ?? catOf(r.label), flag: r.flag ?? 'typed', cents: 0, full: 0, shared: null, when: '', sync: null, then: null, months: [], repeats: r.auto ? null : r.repeats ?? null, ends: r.until ?? null, starts: r.since ?? null, note: r.auto ? r.note ?? null : r.memo ?? null, history: r.auto ? null : historySay(r) };
      c.cents += Number(r.cents); c.full += Number(r.full ?? r.cents); c.name = r.label; if (r.shared) c.shared = r.shared; if (!c.months.includes(m)) c.months.push(m);
      // One month typed and another synced: the time as a whole is typed in, not reported.
      if (r.flag === 'estimated') c.flag = 'estimated'; else if (r.flag === 'typed' && c.flag === 'synced') c.flag = 'typed';
      if (!r.auto) { c.repeats = r.repeats ?? c.repeats; c.ends = r.until ?? null; c.sync = r.sync_say ? r.sync_say : r.provider ? (r.synced_at ? `Synced from ${r.provider} ${dayName(new Date(r.synced_at).toLocaleDateString('en-CA', { timeZone: TZ }))}` : `Connected to ${byKey(r.provider)?.name ?? r.provider}, not synced yet${r.sync_note ? `: ${r.sync_note}` : ''}`) : 'Not connected yet'; }
      if (r.auto && r.note) c.note = r.note;
      if (!r.auto && r.memo) c.note = r.memo;
      if (r.first != null) c.then = r.first;
      out.set(key, c);
    }
    for (const r of x.income as Row[]) {
      if (r.agreed) { agreed += Number(r.cents); continue; }
      income.push({ key: r.key ?? `in:${income.length}`, name: r.label, cents: Number(r.cents), card: !!r.card, flag: r.flag ?? 'typed', when: r.day ? dayName(r.day) : r.repeats === 'month' ? `Monthly, ${mName(m)}` : mName(m), note: r.note ?? null });
    }
  }
  const lines = [...out.values()].filter((c) => c.cents !== 0 || c.full !== 0).map((c) => ({ ...c, when: when(c, now, today) }));
  const groups = CATS.map(([cat, name]) => { const l = lines.filter((c) => c.cat === cat).sort((a, b) => b.cents - a.cents); return { cat, name, cents: l.reduce((t, c) => t + c.cents, 0), lines: l }; }).filter((g) => g.lines.length);
  const made = income.reduce((t, r) => t + r.cents, 0), spent = lines.reduce((t, c) => t + c.cents, 0);
  return {
    id, title, from: list[0], to: list.at(-1)!, made, spent, net: made - spent, card: income.filter((r) => r.card).reduce((t, r) => t + r.cents, 0), income, groups,
    /** Of `spent`: what was estimated by the site, so the page can say "about". */ estimated: lines.filter((c) => c.flag === 'estimated').reduce((t, c) => t + c.cents, 0),
    /** Shared costs: what was charged in all, and gerz.dev's part of it (in `spent`). */ shared: { full: lines.filter((c) => c.shared).reduce((t, c) => t + c.full, 0), part: lines.filter((c) => c.shared).reduce((t, c) => t + c.cents, 0) },
    /** Agreed with a client and not marked paid: in no sum here. */ agreed, /** Collected for the state: in no sum here. */ tax,
  };
}

/**
 * The overview asks about 130 questions of the database (every month of the year twice over), so it is kept for three minutes.
 * Any change through the site forgets it at once (app.ts handle: a POST to the admin, Stripe, the ads scripts; the providers' sync), and so does a new day. ?fresh=1 asks anew.
 */
let kept: { at: number; day: string; stamp: string; v: Awaited<ReturnType<typeof build>> } | null = null;
const KEEP_MS = 180_000;
/** Forgets the overview here at once, and on every other instance through a stamp in settings that each one reads before it serves what it kept. */
export async function forgetLedger() { kept = { at: Date.now(), day: '', stamp: '', v: null as never }; await q(`INSERT INTO settings VALUES ('money_seen', to_jsonb(clock_timestamp()::text)) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`).catch(() => {}); }
/** GET admin/money/overview. */
export async function ledger(fresh = false) {
  const day = new Date().toLocaleDateString('en-CA', { timeZone: TZ });
  const stamp = String((await one(`SELECT value #>> '{}' AS v FROM settings WHERE key = 'money_seen'`).catch(() => undefined))?.v ?? '');
  if (!fresh && kept && kept.day === day && kept.stamp === stamp && Date.now() - kept.at < KEEP_MS) return kept.v;
  const at = Date.now(), v = await build();
  // A change that came in while it was counted wins: what was counted before it is not kept.
  if (!kept || kept.at <= at) kept = { at, day, stamp, v };
  return v;
}
async function build() {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: TZ }), now = today.slice(0, 7), last = shift(now, -1), y = now.slice(0, 4);
  const year = Array.from({ length: Number(now.slice(5)) }, (_, i) => `${y}-${String(i + 1).padStart(2, '0')}`), all = [...new Set([last, ...year])];
  const got = new Map(await Promise.all(all.map(async (m) => [m, await month(m)] as const)));
  const periods = [period('month', mName(now), [now], got, now, today), period('last', mName(last), [last], got, now, today), period('year', `${y} so far`, year, got, now, today)];

  // This month, what is still to come: open payments due by its last day, and what ads and the assistant will likely spend in the days left.
  const end = new Date(Date.parse(`${shift(now, 1)}-01T12:00:00Z`) - 864e5).toISOString().slice(0, 10), left = Number(end.slice(8)) - Number(today.slice(8)), gone = Number(today.slice(8));
  const tomorrow = new Date(Date.parse(`${today}T12:00:00Z`) + 864e5).toISOString().slice(0, 10);
  const [due, plans, credit] = await Promise.all([
    q(`SELECT COALESCE(NULLIF(h.name, ''), h.email) || ', ' || y.label AS name, round(y.amount * 100)::int AS cents, y.due_on::text AS day FROM payments y JOIN projects p ON p.id = y.project_id JOIN people h ON h.id = p.person_id
       WHERE y.paid_on IS NULL AND y.due_on >= $1::date AND y.due_on <= $2::date AND p.phase NOT IN ('paused', 'ended') AND h.ended_at IS NULL AND NOT h.is_test ORDER BY y.due_on, y.id`, [`${now}-01`, end]),
    left > 0 ? q(`SELECT net, sum(daily * (LEAST(ends, $2::date) - GREATEST(starts, $1::date) + 1))::int AS cents FROM ad_plans WHERE state = 'on' AND starts IS NOT NULL AND ends IS NOT NULL AND LEAST(ends, $2::date) >= GREATEST(starts, $1::date) GROUP BY net`, [tomorrow, end]).catch(() => [] as Row[]) : Promise.resolve([] as Row[]),
    // What a free credit already in the account pays of those days (adbudget.ts): that part goes out of nobody's pocket.
    left > 0 ? creditPays(today, tomorrow, end).catch(() => new Map<string, number>()) : Promise.resolve(new Map<string, number>()),
  ]);
  const p0 = periods[0], lineOf = (key: string) => p0.groups.flatMap((g) => g.lines).find((c) => c.key === key);
  const days = left === 1 ? 'last day' : `last ${left} days`, paid = (net: string, c: number) => Math.min(c, credit.get(net) ?? 0);
  const rest: { name: string; cents: number; basis: string }[] = plans.filter((r) => r.cents > 0).map((r) => { const c = Number(r.cents), f = paid(r.net, c); return { name: NETS[r.net]?.name ?? r.net, cents: c - f, basis: `The ad budget's plan for the ${days}${f ? `, less ${usd(f)} a free credit pays` : ''}` }; }).filter((r) => r.cents > 0);
  const planned = new Set(plans.filter((r) => r.cents > 0).map((r) => NETS[r.net]?.name ?? r.net));
  const pace = (key: string, name: string, net?: string) => { const c = lineOf(key); if (left > 0 && c && c.cents > 0 && !planned.has(name)) { const n = Math.round((c.cents / gone) * left), f = net ? paid(net, n) : 0; if (n - f > 0) rest.push({ name, cents: n - f, basis: `At this month's pace, for the ${days}${f ? `, less ${usd(f)} a free credit pays` : ''}` }); } };
  pace('google-ads', 'Google Ads', 'Google'); pace('assistant', 'The assistant');
  const dueSum = due.reduce((t, r) => t + Number(r.cents), 0), restSum = rest.reduce((t, r) => t + r.cents, 0);
  const expected = {
    end, made: { received: p0.made, due: due.map((r) => ({ name: r.name, cents: Number(r.cents), day: r.day })), agreed: p0.agreed, total: p0.made + dueSum + p0.agreed },
    spent: { actual: p0.spent, rest, total: p0.spent + restSum },
  };
  return { today, periods, expected, sources: await sources(got.get(now)!), sync: (await syncState()).map(({ key, name, env, on, ok, at, note }) => ({ key, name, env, on, ok, at, note })) };
}

/** Every cost the code knows about, with how it is known and whether it is in: so nothing is left out without it showing. */
async function sources(m: M) {
  const [c, seen, planned, typedWeeks] = await Promise.all([
    costs(),
    one(`SELECT EXISTS (SELECT 1 FROM settings WHERE key = 'ads_seen') AS google, EXISTS (SELECT 1 FROM settings WHERE key = 'bing_seen') AS bing`),
    q(`SELECT DISTINCT net FROM ad_plans WHERE state IN ('on', 'wait')`).catch(() => [] as Row[]),
    q(`SELECT DISTINCT channel FROM ad_spend`).catch(() => [] as Row[]),
  ]);
  type S = { key: string; name: string; cat: string; flag: Flag | null; state: 'on' | 'missing' | 'off'; say: string };
  const list: S[] = [], plan = new Set(planned.map((r) => r.net)), typed = new Set(typedWeeks.map((r) => r.channel));
  const NOT = 'Not connected yet';
  list.push(seen?.google ? { key: 'google-ads', name: 'Google Ads', cat: 'ads', flag: 'auto', state: 'on', say: 'From Google\'s script, every hour' } : { key: 'google-ads', name: 'Google Ads', cat: 'ads', flag: null, state: 'missing', say: `${NOT}: its script hasn't sent anything` });
  list.push(seen?.bing ? { key: 'microsoft-ads', name: 'Microsoft Ads', cat: 'ads', flag: 'auto', state: 'on', say: 'From Microsoft\'s script' }
    : typed.has('microsoft-ads') ? { key: 'microsoft-ads', name: 'Microsoft Ads', cat: 'ads', flag: 'typed', state: 'on', say: `Weeks typed in on Where clients come from. Its script: ${NOT.toLowerCase()}` }
    : { key: 'microsoft-ads', name: 'Microsoft Ads', cat: 'ads', flag: null, state: 'missing', say: `${NOT}: its script hasn't sent anything, and no week is typed in${plan.has('Bing') ? '. Its campaigns are planned' : ''}` });
  for (const [net, ch] of [['Instagram', 'instagram-ads'], ['Facebook', 'facebook-ads'], ['Reddit', 'reddit-ads'], ['Other', 'other-ads']] as const) {
    if (!plan.has(net) && !typed.has(ch)) continue;
    list.push(typed.has(ch) ? { key: ch, name: CHANNELS[ch as Channel], cat: 'ads', flag: 'typed', state: 'on', say: 'Weeks typed in on Where clients come from' } : { key: ch, name: CHANNELS[ch as Channel], cat: 'ads', flag: null, state: 'missing', say: 'Planned, and no week is typed in yet' });
  }
  // What each provider's sync says (providers.ts): its last try, or the variable to add in Vercel.
  const st = new Map<string, Awaited<ReturnType<typeof syncState>>[number]>((await syncState()).map((x) => [x.key, x])), synced = (k: string) => { const x = st.get(k); if (!x) return null; return x.on && x.ok ? `Synced from ${byKey(k)?.from ?? k} ${x.at ? dayName(new Date(x.at).toLocaleDateString('en-CA', { timeZone: TZ })) : ''}`.trim() : null; };
  const toAdd = (k: string) => { const x = st.get(k); if (!x) return ''; return x.on ? `its sync failed: ${x.note ?? 'not tried yet'}` : `add ${x.env} in Vercel to sync it`; };
  list.push(synced('stripe') ? { key: 'card-fees', name: 'Card fees (Stripe)', cat: 'fees', flag: 'synced', state: 'on', say: `${synced('stripe')}: every fee it took, disputes too` }
    : cards() ? { key: 'card-fees', name: 'Card fees (Stripe)', cat: 'fees', flag: 'auto', state: 'on', say: `From each card payment: the fee Stripe reported, else 2.9% + 30¢, marked estimated. Disputes too. Stripe's balance: ${toAdd('stripe')}` }
    : { key: 'card-fees', name: 'Card fees (Stripe)', cat: 'fees', flag: null, state: 'off', say: 'Cards are not switched on here, so there are none' });
  list.push(synced('openai') ? { key: 'assistant', name: 'The assistant (OpenAI)', cat: 'ai', flag: 'synced', state: 'on', say: `${synced('openai')}` }
    : { key: 'assistant', name: 'The assistant (OpenAI)', cat: 'ai', flag: 'estimated', state: 'on', say: `Counted by the site from what the assistant used. OpenAI's own bill: ${NOT.toLowerCase()}, ${toAdd('openai')}` });
  const price = (cents: number, per: string) => `${usd(cents)} ${per === 'year' ? 'a year' : per === 'once' ? 'once' : 'a month'}`;
  for (const s of c.services.filter((x) => x.cost === 'plan')) {
    const p = s.prices.filter((x) => x.repeats !== 'once' && x.from <= c.month && (!x.until || x.until >= c.month)).at(-1);
    const pv = byKey(s.key);
    if (pv && (synced(pv.key) || m.costs.some((r: Row) => r.key === `sync:${pv.key}`))) { list.push({ key: `service:${s.key}`, name: s.name, cat: catOf(s.name, s.key), flag: 'synced', state: 'on', say: `${synced(pv.key) ?? `From ${pv.from}, synced before`}${p ? `. Typed ${price(p.cents, p.repeats)} as the fallback` : '. No price typed in'}` }); continue; }
    list.push(p ? { key: `service:${s.key}`, name: s.name, cat: catOf(s.name, s.key), flag: 'typed', state: 'on', say: `${price(p.cents, p.repeats)}${p.cents === 0 ? ', free plan' : ''}, typed in. ${TYPED_WHY[s.key] ?? `Its own API: ${NOT.toLowerCase()}${pv ? `, ${toAdd(pv.key)}` : ''}`}` }
      : { key: `service:${s.key}`, name: s.name, cat: catOf(s.name, s.key), flag: null, state: 'missing', say: 'No price typed in, so it is not counted' });
  }
  const others = (c.others ?? []).filter((l) => !l.ended), has = (name: string) => others.some((l) => l.label.toLowerCase().startsWith(name.toLowerCase())) || m.costs.some((r: Row) => !r.auto && String(r.label).toLowerCase().startsWith(name.toLowerCase()));
  for (const [name, , cat] of EXTRAS) if (!has(name)) list.push({ key: `extra:${name}`, name, cat, flag: null, state: 'missing', say: 'Not typed in yet' });
  for (const l of others) {
    const pv = PROVIDERS.find((p) => p.owns?.({ ...l, kind: 'out', starts: l.from })), ok = pv && synced(pv.key);
    list.push({ key: `money:${l.id}`, name: l.label, cat: catOf(l.label, null, l.category), flag: ok ? 'synced' : 'typed', state: 'on', say: `${price(l.cents, l.repeats)}${l.share_percent < 100 ? `, gerz.dev pays ${l.share_percent}%` : ''}, typed in${ok ? ` as the fallback. ${ok}` : `. ${NOT}${pv ? `: ${toAdd(pv.key)}` : ''}`}` });
  }
  // A provider with its key set and no line typed in for it: listed, so its sync shows.
  for (const pv of PROVIDERS.filter((p) => p.owns && isOn(p) && !list.some((x) => x.key === `service:${p.key}`) && !others.some((l) => p.owns!({ ...l, kind: 'out' }))))
    list.push({ key: `sync:${pv.key}`, name: pv.name, cat: pv.cat, flag: synced(pv.key) ? 'synced' : null, state: synced(pv.key) ? 'on' : 'missing', say: synced(pv.key) ?? `Not in yet: ${toAdd(pv.key)}` });
  return list;
}
