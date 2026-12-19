import { q, type Row } from './db.js';
import { hosted } from './host.js';

/**
 * What each provider's own API says a month cost (Alex, December 19, 2026; docs/redesign/PROVIDER-BILLING.md), so a typed price is only the fallback.
 * Each provider reads its key from one environment variable, set by Alex in Vercel, and does nothing while it is missing. The daily check (watch.ts) asks them all, and so does "Sync now" on Money.
 * A month a provider reported (money_synced) replaces the typed or estimated amount of that month on Money, Costs and Spend vs make: it is never added to it.
 * The key goes into one request header and nowhere else: never into a note, a log, an answer, the assistant or an agent's page. A note says only what went wrong, in our own words.
 * Numbers that make no sense (not a number, another currency, below zero, more than $100,000 a month, or 20 times a plan's typed price) are refused with a note, and the typed price stays.
 * Not synced, on purpose: Vercel (its billing API takes only a token with full power over the team) and Neon (only usage, on paid plans; it is billed through Vercel's marketplace). Their prices stay typed.
 */
const TZ = 'America/New_York';
export type ProviderKey = 'openai' | 'stripe' | 'anthropic' | 'elevenlabs' | 'improvmx';
export interface Provider {
  key: ProviderKey; name: string; env: string; cat: 'ai' | 'fees' | 'email';
  /** The line of month() it replaces, counted by the site itself; else the typed lines it owns. */ auto?: 'assistant' | 'card-fees';
  owns?: (l: Row) => boolean;
  /** Where the number comes from, said under the line. */ from: string;
  /** It says what is coming (a next invoice, a plan's price), not what was: a later month it no longer names is forgotten. */ forecast?: boolean;
}
const runsMonthly = (l: Row) => l.kind !== 'in' && (l.repeats === 'month' || l.repeats === 'year');
export const PROVIDERS: Provider[] = [
  { key: 'openai', name: 'OpenAI', env: 'OPENAI_ADMIN_KEY', cat: 'ai', auto: 'assistant', from: 'OpenAI\'s own bill' },
  { key: 'stripe', name: 'Stripe', env: 'STRIPE_BALANCE_KEY', cat: 'fees', auto: 'card-fees', from: 'Stripe\'s balance' },
  // The API only, by its name: "Anthropic API" or "Claude API". Claude Pro or Max, paid as a subscription, has no API and stays typed, also when called "Anthropic Claude Max".
  // A line belongs to a provider by its name (or service) each time it is read, never by an earlier sync: renamed, it is typed again.
  { key: 'anthropic', name: 'Anthropic API', env: 'ANTHROPIC_ADMIN_KEY', cat: 'ai', owns: (l) => runsMonthly(l) && /^(anthropic|claude)\s+api\b/i.test(String(l.label)), from: 'Anthropic\'s cost report' },
  { key: 'elevenlabs', name: 'ElevenLabs', env: 'ELEVENLABS_BILLING_KEY', cat: 'ai', owns: (l) => runsMonthly(l) && /^eleven\s?labs\b/i.test(String(l.label)), from: 'ElevenLabs\' next invoice', forecast: true },
  // Its price under Costs (service improvmx), or a line under Other and temporary (service 'other') called ImprovMX.
  { key: 'improvmx', name: 'ImprovMX', env: 'IMPROVMX_API_KEY', cat: 'email', owns: (l) => runsMonthly(l) && (l.service === 'improvmx' || ((!l.service || l.service === 'other') && /^improvmx\b/i.test(String(l.label)))), from: 'ImprovMX\'s plan', forecast: true },
];
/** Said where a price stays typed on purpose. */
export const TYPED_WHY: Record<string, string> = {
  vercel: 'No sync: Vercel\'s billing API takes only a token with full power over the team, so its price stays typed',
  neon: 'No sync: Neon\'s API gives only usage, on paid plans, and it is billed through Vercel, so its price stays typed',
};
export const byKey = (k: string) => PROVIDERS.find((p) => p.key === k);
const keyOf = (p: Provider) => process.env[p.env]?.trim() ?? '';
export const isOn = (p: Provider) => !!keyOf(p);

/** A message that may be shown: it never holds a key, a body from the provider or a stack. */
class Said extends Error {}
const MAX_BODY = 2_000_000, MAX_MONTH = 10_000_000, MIN_MONTH = -1_000_000;
/** The provider's address. A test stands in for them all on this computer only: never on Vercel. */
const at = (p: ProviderKey, real: string) => { const t = process.env.BILLING_TEST_BASE?.trim() ?? ''; return !hosted() && /^http:\/\/(127\.0\.0\.1|localhost)(:\d{1,5})?\/?$/.test(t) ? `${t.replace(/\/+$/, '')}/${p}` : real; };
/** All of one sync stops asking after 35 seconds, so the daily check (60 seconds in all) still writes what went wrong. */
let deadline = Infinity;
async function ask(p: Provider, url: string, headers: Record<string, string>): Promise<any> {
  let r: Response;
  if (Date.now() > deadline) throw new Said(`${p.name} took too long. The next daily check tries again`);
  try { r = await fetch(url, { headers: { accept: 'application/json', ...headers }, redirect: 'error', signal: AbortSignal.timeout(10_000) }); } catch { throw new Said(`${p.name} didn't answer`); }
  if (r.status === 401 || r.status === 403) { await r.body?.cancel().catch(() => {}); throw new Said(`${p.name} refused the key (${r.status}). Check ${p.env} in Vercel: it may be wrong, revoked or missing a permission`); }
  if (r.status === 429) { await r.body?.cancel().catch(() => {}); throw new Said(`${p.name} asked to wait (429). The next daily check tries again`); }
  if (!r.ok) { await r.body?.cancel().catch(() => {}); throw new Said(`${p.name} answered ${r.status}`); }
  // Read up to 2 MB: a provider that sends more is not believed.
  const reader = r.body?.getReader(), parts: Uint8Array[] = []; let n = 0;
  if (reader) for (;;) { const { done, value } = await reader.read().catch(() => { throw new Said(`${p.name} broke off its answer`); }); if (done) break; n += value.length; if (n > MAX_BODY) { await reader.cancel().catch(() => {}); throw new Said(`${p.name} sent more than expected`); } parts.push(value); }
  try { return JSON.parse(Buffer.concat(parts).toString('utf8')); } catch { throw new Said(`${p.name} sent something that isn't JSON`); }
}
const usdOnly = (p: Provider, c: unknown) => { if (c != null && String(c).toLowerCase() !== 'usd') throw new Said(`${p.name} reports in ${String(c).slice(0, 3).toUpperCase().replace(/[^A-Z]/g, '') || 'another currency'}, not dollars`); };
const num = (p: Provider, v: unknown, max: number, min = 0) => { const x = typeof v === 'string' && v.trim() !== '' ? Number(v) : typeof v === 'number' ? v : NaN; if (!Number.isFinite(x) || x < min || x > max) throw new Said(`${p.name} sent a number that doesn't look right`); return x; };
const monthOf = (unix: number, tz = 'UTC') => new Date(unix * 1000).toLocaleDateString('en-CA', { timeZone: tz }).slice(0, 7);
const shift = (m: string, n: number) => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5)) - 1 + n, 1)).toISOString().slice(0, 7);
const startOf = (m: string) => Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5)) - 1, 1) / 1000;
type Got = { months: Map<string, number>; say: string };

/** Each provider: what its API says, as cents by month. `months`: last month and this one, oldest first (New York). */
const READ: Record<ProviderKey, (p: Provider, key: string, months: string[]) => Promise<Got>> = {
  // GET /v1/organization/costs (developers.openai.com, December 19, 2026): daily buckets in UTC, amount.value in dollars. An admin key, read-only is enough.
  async openai(p, key, months) {
    const out = new Map(months.map((m) => [m, 0])); let page: string | null = null, i = 0;
    do {
      const u = new URL(at('openai', 'https://api.openai.com/v1/organization/costs')); u.searchParams.set('start_time', String(startOf(months[0]))); u.searchParams.set('bucket_width', '1d'); u.searchParams.set('limit', '62'); if (page) u.searchParams.set('page', page);
      const j = await ask(p, u.toString(), { authorization: `Bearer ${key}` });
      if (!Array.isArray(j?.data)) throw new Said(`${p.name} sent no days`);
      for (const b of j.data) {
        const m = monthOf(num(p, b?.start_time, 4e9)); if (!out.has(m)) continue;
        for (const r of Array.isArray(b?.results) ? b.results : []) { usdOnly(p, r?.amount?.currency); out.set(m, out.get(m)! + Math.round(num(p, r?.amount?.value, 1e5) * 100)); }
      }
      page = j.has_more && typeof j.next_page === 'string' ? j.next_page : null;
    } while (page && ++i < 6);
    if (page) throw new Said(`${p.name} has more days than expected`);
    return { months: out, say: 'from its daily costs' };
  },
  // GET /v1/balance_transactions (docs.stripe.com, December 19, 2026): the fee of every entry, and Stripe's own charges (stripe_fee, tax_fee, stripe_fx_fee) as entries of their own.
  // A restricted key with Balance: read. A dispute's $15 is the fee of its entry, so disputes are in it too.
  async stripe(p, key, months) {
    const out = new Map(months.map((m) => [m, 0])); let after: string | null = null, i = 0;
    do {
      const u = new URL(at('stripe', 'https://api.stripe.com/v1/balance_transactions')); u.searchParams.set('created[gte]', String(startOf(months[0]) - 86400)); u.searchParams.set('created[lt]', String(startOf(shift(months.at(-1)!, 1)) + 86400)); u.searchParams.set('limit', '100'); if (after) u.searchParams.set('starting_after', after);
      const j = await ask(p, u.toString(), { authorization: `Bearer ${key}` });
      if (!Array.isArray(j?.data)) throw new Said(`${p.name} sent no entries`);
      for (const t of j.data) {
        // In New York's month, as payments count on Money (paid_on). The day of margin on each side is left out here.
        const m = monthOf(num(p, t?.created, 4e9), TZ); if (!out.has(m)) continue; usdOnly(p, t?.currency);
        let c = Math.round(num(p, t?.fee ?? 0, 1e8, -1e8));
        if (['stripe_fee', 'tax_fee', 'stripe_fx_fee'].includes(t?.type)) c -= Math.round(num(p, t?.amount ?? 0, 1e8, -1e8));
        out.set(m, out.get(m)! + c);
      }
      after = j.has_more && typeof j.data.at(-1)?.id === 'string' ? j.data.at(-1).id : null;
    } while (after && ++i < 30);
    if (after) throw new Said(`${p.name} has more than 3,000 entries in these months`);
    return { months: out, say: 'from its fees' };
  },
  // GET /v1/organizations/analytics/cost (platform.claude.com, December 19, 2026; beta analytics-usage-cost-2026-08-24): one row for a range of up to 31 days, cost.amount in cents as a decimal string.
  // An admin key. Ranges begin on January 1, 2026 at the earliest.
  async anthropic(p, key, months) {
    const out = new Map<string, number>();
    for (const m of months) {
      if (m < '2026-01') continue;
      const u = new URL(at('anthropic', 'https://api.anthropic.com/v1/organizations/analytics/cost')); u.searchParams.set('starting_at', `${m}-01T00:00:00Z`);
      if (startOf(shift(m, 1)) * 1000 <= Date.now()) u.searchParams.set('ending_at', `${shift(m, 1)}-01T00:00:00Z`);
      let total = 0, page: string | null = null, i = 0;
      do {
        if (page) u.searchParams.set('page', page);
        const j = await ask(p, u.toString(), { authorization: `Bearer ${key}`, 'anthropic-version': '2023-06-01', 'anthropic-beta': 'analytics-usage-cost-2026-08-24' });
        if (!Array.isArray(j?.data)) throw new Said(`${p.name} sent no costs`);
        for (const r of j.data) { usdOnly(p, r?.cost?.currency); total += num(p, r?.cost?.amount, MAX_MONTH); }
        page = j.has_more && typeof j.next_page === 'string' ? j.next_page : null;
      } while (page && ++i < 5);
      if (page) throw new Said(`${p.name} has more rows than expected`);
      out.set(m, Math.round(total));
    }
    return { months: out, say: 'from its cost report' };
  },
  // GET /v1/user/subscription (elevenlabs.io, December 19, 2026), header xi-api-key: the next invoice in cents and when it is charged. It counts in the month it is charged.
  async elevenlabs(p, key) {
    const j = await ask(p, at('elevenlabs', 'https://api.elevenlabs.io/v1/user/subscription'), { 'xi-api-key': key }), inv = j?.next_invoice;
    if (!j || typeof j !== 'object' || typeof j.tier !== 'string') throw new Said(`${p.name} sent no plan`);
    usdOnly(p, j.currency);
    if (!inv || typeof inv !== 'object' || Number(inv.next_payment_attempt_unix) <= 0) return { months: new Map(), say: `no invoice coming on its ${j.tier.slice(0, 40)} plan` };
    const when = num(p, inv.next_payment_attempt_unix, 4e9), m = monthOf(when, TZ), c = Math.round(num(p, inv.amount_due_cents, MAX_MONTH));
    return { months: new Map([[m, c]]), say: `next invoice ${usd(c)} on ${new Date(when * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: TZ })}` };
  },
  // GET /v4/account (improvmx.com/api, December 19, 2026), Basic auth "api" and the key: the plan's price in dollars, monthly or yearly. A yearly one counts in the month it renews.
  async improvmx(p, key, months) {
    const j = await ask(p, at('improvmx', 'https://api.improvmx.com/v4/account'), { authorization: `Basic ${Buffer.from(`api:${key}`).toString('base64')}` }), a = j?.account, plan = a?.plan;
    if (!plan || typeof plan !== 'object') throw new Said(`${p.name} sent no plan`);
    const c = Math.round(num(p, plan.price ?? 0, 10_000) * 100), yearly = plan.yearly === true || /^(year|annual)/i.test(String(plan.billing_cycle ?? ''));
    if (!yearly) return { months: new Map([[months.at(-1)!, c]]), say: `${usd(c)} a month` };
    const renews = typeof a.renews_at === 'string' ? Date.parse(a.renews_at) / 1000 : Number(a.renew_date) > 1e11 ? Number(a.renew_date) / 1000 : NaN;
    if (!Number.isFinite(renews) || renews <= 0) throw new Said(`${p.name} sent a yearly plan without its renewal day`);
    return { months: new Map([[monthOf(renews, TZ), c]]), say: `${usd(c)} a year, renews in ${monthOf(renews, TZ)}` };
  },
};
const usd = (c: number) => `$${(c / 100).toLocaleString('en-US', { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: TZ });

/** Keeps a note short and free of the key, whatever happened. */
const clean = (s: string, key: string) => (key.length >= 6 ? s.split(key).join('[key]') : s).replace(/\s+/g, ' ').slice(0, 300);

/** Asks every provider whose key is set. Never throws: what went wrong is a note. Returns what each said, without keys. */
export async function syncCosts(): Promise<{ key: string; name: string; ok: boolean; note: string }[]> {
  const now = today().slice(0, 7), months = [shift(now, -1), now]; deadline = Date.now() + 35_000;
  const lines = await q(`SELECT id::int, kind, label, service, provider, repeats, cents, share_percent FROM money WHERE kind = 'out' AND repeats <> 'once'`).catch(() => [] as Row[]);
  return Promise.all(PROVIDERS.filter(isOn).map(async (p) => {
    const key = keyOf(p), mine = p.owns ? lines.filter(p.owns) : [];
    let ok = false, note: string;
    try {
      const got = await READ[p.key](p, key, months);
      for (const [m, c] of got.months) if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(m) || !Number.isInteger(c) || c > MAX_MONTH || c < (p.key === 'stripe' ? MIN_MONTH : 0)) throw new Said(`${p.name} sent a number that doesn't look right`);
      // A plan that suddenly costs twenty times its typed price is more likely a misread than a bill.
      const typed = Math.max(0, ...mine.map((l) => Number(l.cents)));
      for (const c of got.months.values()) if (typed > 0 && c > 20 * typed && c > 10_000) throw new Said(`${p.name} said ${usd(c)}, more than twenty times the typed ${usd(typed)}, so the typed price stays`);
      const list = [...got.months];
      // A next invoice or a plan that is no longer named (a plan cancelled) is forgotten for the months ahead. What a month really cost stays.
      if (p.forecast) await q(`DELETE FROM money_synced WHERE provider = $1 AND month > $2 AND NOT (month = ANY($3::text[]))`, [p.key, now, list.map(([m]) => m)]);
      if (list.length) await q(`INSERT INTO money_synced (provider, month, cents, note, synced_at) SELECT $1, m, c, $4, now() FROM unnest($2::text[], $3::int[]) x(m, c) ON CONFLICT (provider, month) DO UPDATE SET cents = EXCLUDED.cents, note = EXCLUDED.note, synced_at = now()`, [p.key, list.map(([m]) => m), list.map(([, c]) => c), clean(`${p.from}, ${got.say}`, key)]);
      ok = true; note = clean(`Synced ${got.say}`, key);
    } catch (e) { note = clean(e instanceof Said ? e.message : `Something went wrong while reading ${p.name}`, key); }
    await q(`INSERT INTO money_sync (provider, at, ok, note) VALUES ($1, now(), $2, $3) ON CONFLICT (provider) DO UPDATE SET at = now(), ok = EXCLUDED.ok, note = EXCLUDED.note`, [p.key, ok, note]).catch(() => {});
    if (mine.length) await q(`UPDATE money SET provider = $2, sync_note = $3${ok ? ', synced_at = now()' : ''} WHERE id = ANY($1::bigint[])`, [mine.map((l) => l.id), p.key, note]).catch(() => {});
    // A line renamed since belongs to nobody now.
    await q(`UPDATE money SET provider = NULL, sync_note = NULL WHERE provider = $1 AND NOT (id = ANY($2::bigint[]))`, [p.key, mine.map((l) => l.id)]).catch(() => {});
    return { key: p.key, name: p.name, ok, note };
  }));
}

/** Every provider, its variable's name, whether it is set, and its last try. Never a key. */
export async function syncState() {
  const rows = new Map((await q(`SELECT provider, at, ok, note FROM money_sync`).catch(() => [] as Row[])).map((r) => [r.provider, r]));
  return PROVIDERS.map((p) => { const r = rows.get(p.key); return { key: p.key, name: p.name, env: p.env, on: isOn(p), ok: r ? !!r.ok : null, at: r ? new Date(r.at).toISOString() : null, note: r?.note ?? null }; });
}

export type Synced = Map<string, Map<string, { cents: number; at: string; note: string | null }>>;
/** What the providers reported for these months: provider, then month. */
export async function syncedIn(months: string[]): Promise<Synced> {
  const out: Synced = new Map();
  for (const r of await q(`SELECT provider, month, cents, note, synced_at FROM money_synced WHERE month = ANY($1::text[])`, [months]).catch(() => [] as Row[])) {
    if (!byKey(r.provider)) continue;
    const m = out.get(r.provider) ?? new Map(); m.set(r.month, { cents: Number(r.cents), at: new Date(r.synced_at).toISOString(), note: r.note ?? null }); out.set(r.provider, m);
  }
  return out;
}
/**
 * Of a month Stripe or OpenAI reported (providers.ts) and what the site counts by itself: the report, once it was taken after the month ended.
 * Taken while the month still ran, a payment or a question after it isn't in it yet, so the larger of the two counts, and it says which.
 */
export function openSync(y: { cents: number; at: string } | undefined, own: number, m: string) {
  if (!y) return null;
  const ended = new Date(y.at).toLocaleDateString('en-CA', { timeZone: TZ }).slice(0, 7) > m;
  return { cents: ended ? y.cents : Math.max(y.cents, own), synced: ended || y.cents >= own, at: y.at };
}
/** Whether a typed line runs in month m: monthly every month from its start to its end, yearly in the month it renews. */
const runs = (l: Row, m: string) => { const s = String(l.since ?? l.starts).slice(0, 7), e = (l.until ?? l.ends) ? String(l.until ?? l.ends).slice(0, 7) : null; return s <= m && (!e || e >= m) && (l.repeats === 'month' || (l.repeats === 'year' && s.slice(5) === m.slice(5))); };
/**
 * Puts what a provider reported on the typed lines it owns: `l.synced[month]` is the full amount of that month, which priceIn (costs.ts) takes before any typed price.
 * When two lines of one provider run in the same month, the first carries the amount and the other counts $0 that month, so nothing counts twice.
 * Returns, by provider, the months reported that no typed line runs in, so the caller can show them as lines of their own.
 */
export function putSynced(lines: Row[], synced: Synced, months: string[], every: Row[] = lines) {
  const loose = new Map<ProviderKey, string[]>();
  for (const p of PROVIDERS) {
    if (!p.owns) continue;
    // `every`: all typed lines, also those that don't run in these months, so one that ended still says the provider is typed in.
    const got = synced.get(p.key), mine = lines.filter((l) => p.owns!(l)).sort((a, b) => Number(a.id) - Number(b.id)), typedAtAll = every.some((l) => p.owns!(l));
    if (!got) continue;
    for (const m of months) {
      const s = got.get(m); if (!s) continue;
      const on = mine.filter((l) => runs(l, m));
      // No typed line runs then: counted on its own only when there is no typed line for it at all. One that ended (or starts later) says it isn't paid for that month.
      if (!on.length) { if (!typedAtAll) loose.set(p.key, [...(loose.get(p.key) ?? []), m]); continue; }
      on.forEach((l, i) => { l.synced = { ...(l.synced ?? {}), [m]: i === 0 ? s.cents : 0 }; l.syncedAt = { ...(l.syncedAt ?? {}), [m]: s.at }; l.syncedBy = p.key; });
    }
  }
  return loose;
}
