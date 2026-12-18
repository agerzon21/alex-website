import { createSign } from 'node:crypto';
import { one, q, tx } from './db.js';
import { Fail } from './util.js';

/**
 * Google Search Console: what people searched on Google before they saw or opened gerz.dev, how often it was shown, clicked and at which place, and which pages.
 * Read once a day with the Search Console API (searchanalytics.query), as a Google Cloud service account that Alex added to the property as a user (Restricted).
 * GSC_SERVICE_ACCOUNT_JSON: the whole JSON key file of that account. GSC_SITE: the property, `sc-domain:gerz.dev` or `https://www.gerz.dev/`.
 * The steps for Alex: docs/redesign/SEARCH-CONSOLE.md. The key never leaves this file: not in a log, an error, the database or an answer.
 * Google's days are Pacific time, and its numbers come 2 to 3 days late; the last 30 days are read again each time, so late numbers come in too.
 */
const SCOPE = 'https://www.googleapis.com/auth/webmasters.readonly', TOKEN = 'https://oauth2.googleapis.com/token', API = 'https://searchconsole.googleapis.com/webmasters/v3/sites', BACK = 30;
type Fetch = typeof fetch;
interface Key { email: string; key: string }

/** Both values are there, and the key looks like a service account's. Says nothing about whether Google takes it. */
export const searchSet = () => !!key() && !!site();
const site = () => { const s = (process.env.GSC_SITE ?? '').trim(); return /^sc-domain:[a-z0-9.-]+$/i.test(s) || /^https?:\/\/[^\s/]+\/$/i.test(s) ? s : ''; };
function key(): Key | null {
  try { const j = JSON.parse(process.env.GSC_SERVICE_ACCOUNT_JSON ?? ''); return typeof j?.client_email === 'string' && typeof j?.private_key === 'string' && j.private_key.includes('PRIVATE KEY') ? { email: j.client_email, key: j.private_key } : null; } catch { return null; }
}
const b64 = (v: string | Buffer) => Buffer.from(v).toString('base64url');

/** A short-lived token for the account: a JWT signed with its key, exchanged at Google (developers.google.com/identity/protocols/oauth2/service-account). */
async function token(f: Fetch, k: Key) {
  const now = Math.floor(Date.now() / 1000), body = `${b64(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${b64(JSON.stringify({ iss: k.email, scope: SCOPE, aud: TOKEN, iat: now, exp: now + 3600 }))}`;
  let signed: string; try { signed = `${body}.${createSign('RSA-SHA256').update(body).sign(k.key).toString('base64url')}`; } catch { throw new Fail(400, 'The key in GSC_SERVICE_ACCOUNT_JSON can\'t be read. Paste the whole JSON file again.'); }
  const r = await f(TOKEN, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: signed }).toString(), signal: AbortSignal.timeout(10_000) });
  const j = await r.json().catch(() => ({})) as Record<string, any>;
  if (!r.ok || typeof j.access_token !== 'string') throw new Fail(502, `Google refused the key (${String(j.error ?? r.status).slice(0, 40)}). Check that the whole JSON file was pasted, and that the key wasn't deleted in Google Cloud.`);
  return j.access_token as string;
}
/** One report: rows of the given dimensions for the days, at most 25,000. */
async function ask(f: Fetch, t: string, from: string, to: string, dimensions: string[]) {
  const r = await f(`${API}/${encodeURIComponent(site())}/searchAnalytics/query`, { method: 'POST', headers: { authorization: `Bearer ${t}`, 'content-type': 'application/json' }, body: JSON.stringify({ startDate: from, endDate: to, dimensions, type: 'web', dataState: 'all', rowLimit: 25_000 }), signal: AbortSignal.timeout(25_000) });
  const j = await r.json().catch(() => ({})) as Record<string, any>, said = String(j.error?.message ?? '').slice(0, 300);
  if (r.status === 403 && /has not been used|disabled/i.test(said)) throw new Fail(502, 'The Google Search Console API is off in Google Cloud. Turn it on: APIs & Services, Library, Google Search Console API, Enable.');
  if (r.status === 403 || r.status === 404) throw new Fail(502, `Search Console doesn't let the service account read ${site()}. Add its email as a user of that property (Restricted), and check that GSC_SITE names the property exactly.`);
  if (!r.ok) throw new Fail(502, `Search Console answered ${r.status}${said ? `: ${said}` : ''}.`);
  return (Array.isArray(j.rows) ? j.rows : []) as { keys: string[]; clicks: number; impressions: number; position: number }[];
}
const pacific = (back: number) => new Date(Date.now() - back * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
const whole = (v: unknown) => Math.max(0, Math.round(Number(v) || 0)), place = (v: unknown) => (Number.isFinite(Number(v)) ? Math.round(Number(v) * 10) / 10 : null);

/**
 * Reads the last 30 days and replaces them. Once a day from the daily check (watch.ts), or at once from the admin. Without the two values it does nothing.
 * What went wrong is kept for the admin, in words that never hold the key.
 */
export async function readSearch(o: { fetch?: Fetch; now?: boolean } = {}) {
  if (!searchSet()) return { ok: false, set: false };
  if (!o.now && (await one(`SELECT 1 FROM settings WHERE key = 'search_seen' AND (value #>> '{}')::timestamptz > now() - interval '20 hours'`))) return { ok: true, set: true, skipped: true };
  const f = o.fetch ?? fetch, from = pacific(BACK), to = pacific(0);
  try {
    // The three at once: a function has 60 seconds in all (api/index.ts), and the daily check does more after this.
    const t = await token(f, key()!), [days, words, pages] = await Promise.all([ask(f, t, from, to, ['date']), ask(f, t, from, to, ['date', 'query']), ask(f, t, from, to, ['date', 'page'])]);
    const day = (r: { keys: string[] }) => (/^\d{4}-\d\d-\d\d$/.test(r.keys?.[0] ?? '') ? r.keys[0] : null), of = <T,>(l: T[], g: (r: T) => unknown) => l.map(g);
    const d = days.filter(day), w = words.filter((r) => day(r) && r.keys[1]), p = pages.filter((r) => day(r) && r.keys[1]);
    await tx(async () => {
      for (const t of ['search_days', 'search_words', 'search_pages']) await q(`DELETE FROM ${t} WHERE day BETWEEN $1::date AND $2::date`, [from, to]);
      if (d.length) await q(`INSERT INTO search_days SELECT * FROM unnest($1::date[], $2::int[], $3::int[], $4::real[]) ON CONFLICT (day) DO NOTHING`, [of(d, day), of(d, (r) => whole(r.clicks)), of(d, (r) => whole(r.impressions)), of(d, (r) => place(r.position))]);
      if (w.length) await q(`INSERT INTO search_words SELECT * FROM unnest($1::date[], $2::text[], $3::int[], $4::int[], $5::real[]) ON CONFLICT (day, words) DO NOTHING`, [of(w, day), of(w, (r) => String(r.keys[1]).slice(0, 300)), of(w, (r) => whole(r.clicks)), of(w, (r) => whole(r.impressions)), of(w, (r) => place(r.position))]);
      if (p.length) await q(`INSERT INTO search_pages SELECT * FROM unnest($1::date[], $2::text[], $3::int[], $4::int[], $5::real[]) ON CONFLICT (day, page) DO NOTHING`, [of(p, day), of(p, (r) => String(r.keys[1]).slice(0, 500)), of(p, (r) => whole(r.clicks)), of(p, (r) => whole(r.impressions)), of(p, (r) => place(r.position))]);
      await q(`INSERT INTO settings VALUES ('search_seen', to_jsonb(now())) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`);
      await q(`DELETE FROM settings WHERE key = 'search_error'`);
    });
    return { ok: true, set: true, days: d.length, words: w.length, pages: p.length };
  } catch (e) {
    const said = e instanceof Fail ? e.message : 'Search Console could not be reached. The next try is tomorrow.';
    await q(`INSERT INTO settings VALUES ('search_error', $1::jsonb) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [JSON.stringify({ at: new Date().toISOString(), said })]);
    console.error('search console:', said);
    return { ok: false, set: true, said };
  }
}

/** For Visitors: the searches, the pages and the sums of a period of Google's days. Position is weighed by how often each was shown. */
export async function searches(days: number) {
  const n = [7, 30, 90].includes(days) ? days : days === 1 ? 7 : 30, from = `$1::date`, start = pacific(n + 2);
  const sum = `sum(clicks)::int AS clicks, sum(views)::int AS views, round((sum(position * views) / NULLIF(sum(views), 0))::numeric, 1)::real AS position`;
  const [all, words, pages, seen, error, last] = await Promise.all([
    one(`SELECT ${sum} FROM search_days WHERE day >= ${from}`, [start]),
    q(`SELECT words, ${sum} FROM search_words WHERE day >= ${from} GROUP BY words ORDER BY 2 DESC, 3 DESC, 1 LIMIT 50`, [start]),
    q(`SELECT page, ${sum} FROM search_pages WHERE day >= ${from} GROUP BY page ORDER BY 2 DESC, 3 DESC, 1 LIMIT 20`, [start]),
    one(`SELECT value #>> '{}' AS at FROM settings WHERE key = 'search_seen'`), one(`SELECT value FROM settings WHERE key = 'search_error'`), one(`SELECT to_char(max(day), 'YYYY-MM-DD') AS day FROM search_days`),
  ]);
  return { set: searchSet(), days: n, seen: seen?.at ?? null, error: error?.value ?? null, last: last?.day ?? null, clicks: all?.clicks ?? 0, views: all?.views ?? 0, position: all?.position ?? null, words, pages };
}
