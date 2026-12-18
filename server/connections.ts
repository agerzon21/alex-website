import { one, q, type Row } from './db.js';
import { keys as pushKeys } from './push.js';
import { cardState } from './stripe.js';
import * as instagram from './instagram.js';
import * as whatsapp from './whatsapp.js';

/**
 * GET admin/connections: one entry for every connection gerz.dev uses, for the Integrations page and the hint in More.
 * Only yes and no, times and counts: whether a setting is there (never what it says), when it was last used, how often in 30 days, and an open finding of the daily check.
 * No key, token, address, phone number or name leaves here. The words and the links are the page's own (src/admin/Integrations.tsx).
 */
const set = (k: string) => !!process.env[k]?.trim();
/** A time from a column or a setting, or null when there is none or it can't be read. */
const iso = (v: unknown) => { if (!v) return null; const t = new Date(v as string); return Number.isNaN(+t) ? null : t.toISOString(); };
const n = (v: unknown) => Number(v) || 0;

/** Which open findings of the daily check (watch-checks.ts) belong to which connection. The longest match wins, so site.certificate is the address's, not Vercel's. */
const WATCH: Record<string, string[]> = {
  site: ['form', 'errors.form', 'errors.page'], email_in: ['incoming'], email_out: ['email', 'notice', 'limit', 'lost'], whatsapp: ['whatsapp'], instagram: ['instagram'],
  ads_script: ['hourly'], stripe: ['payments'], openai: ['assistant', 'budget'], database: ['database'], github: ['requests'], vercel: ['site', 'errors'], domain: ['site.certificate'],
};
const owner = (key: string) => { let best = '', len = 0; for (const [k, l] of Object.entries(WATCH)) for (const w of l) if ((key === w || key.startsWith(`${w}.`)) && w.length > len) { best = k; len = w.length; } return best; };

const IN_30 = `now() - interval '30 days'`;
const chat = (c: string) => `(SELECT max(m.created_at) FILTER (WHERE m.direction = 'in') AS last, max(m.created_at) FILTER (WHERE m.direction = 'out' AND m.status <> 'failed') AS out,
  count(*) FILTER (WHERE m.created_at > ${IN_30})::int AS n, count(*) FILTER (WHERE m.direction = 'out' AND m.status = 'failed' AND m.created_at > ${IN_30})::int AS failed
  FROM messages m JOIN threads t ON t.id = m.thread_id WHERE t.channel = '${c}')`;

export async function connections() {
  const [found, r] = await Promise.all([
    q(`SELECT key, bad, since FROM watch_problems WHERE open AND key NOT LIKE 'care.%' ORDER BY bad DESC, since`).catch(() => [] as Row[]),
    one(`SELECT
      (SELECT row_to_json(x) FROM (SELECT max(m.created_at) AS last, count(*) FILTER (WHERE m.created_at > ${IN_30} AND t.folder <> 'junk')::int AS n FROM messages m JOIN threads t ON t.id = m.thread_id
        WHERE m.direction = 'in' AND t.channel = 'site' AND NOT EXISTS (SELECT 1 FROM google_leads g WHERE g.thread_id = t.id)) x) AS site,
      (SELECT row_to_json(x) FROM (SELECT max(m.created_at) AS last, count(*) FILTER (WHERE m.created_at > ${IN_30})::int AS n FROM messages m JOIN threads t ON t.id = m.thread_id WHERE m.direction = 'in' AND t.channel = 'email') x) AS email_in,
      (SELECT row_to_json(x) FROM (SELECT max(at) FILTER (WHERE state NOT IN ('failed','bounced')) AS last, count(*) FILTER (WHERE at > ${IN_30})::int AS n, count(*) FILTER (WHERE state IN ('failed','bounced') AND at > ${IN_30})::int AS failed
        FROM (SELECT m.created_at AS at, m.status AS state FROM messages m JOIN threads t ON t.id = m.thread_id WHERE m.direction = 'out' AND m.delivery_id IS NOT NULL AND t.channel NOT IN ('whatsapp','instagram')
          UNION ALL SELECT created_at, state FROM letters_sent) y) x) AS email_out,
      (SELECT row_to_json(x) FROM ${chat('whatsapp')} x) AS whatsapp,
      (SELECT row_to_json(x) FROM ${chat('instagram')} x) AS instagram,
      (SELECT value #>> '{}' FROM settings WHERE key = 'ads_seen') AS ads_seen,
      (SELECT COALESCE(sum(clicks), 0)::int FROM ads_days WHERE day > current_date - 30) AS ads_clicks,
      (SELECT row_to_json(x) FROM (SELECT value->>'at' AS last, COALESCE((value->>'lines')::int, 0) AS lines FROM settings WHERE key = 'google_password') x) AS conversions,
      (SELECT count(*)::int FROM ad_clicks WHERE kind IN ('gclid','gbraid','wbraid') AND at > ${IN_30}) AS ad_clicks,
      (SELECT row_to_json(x) FROM (SELECT max(at) FILTER (WHERE NOT test) AS last, count(*) FILTER (WHERE NOT test AND at > ${IN_30})::int AS n, bool_or(test) AS tested FROM google_leads) x) AS leads,
      (SELECT row_to_json(x) FROM (SELECT max(at) AS last, count(*) FILTER (WHERE at > ${IN_30})::int AS n FROM stripe_events) x) AS stripe,
      (SELECT row_to_json(x) FROM (SELECT max(at) AS last, count(*) FILTER (WHERE at > ${IN_30})::int AS n FROM ai_use) x) AS openai,
      (SELECT row_to_json(x) FROM (SELECT count(*)::int AS devices, count(*) FILTER (WHERE failed > 0)::int AS failed FROM push_devices) x) AS push_devices,
      (SELECT row_to_json(x) FROM (SELECT max(at) AS last, count(*) FILTER (WHERE at > ${IN_30})::int AS n FROM push_sent) x) AS push_sent,
      (SELECT value #>> '{}' FROM settings WHERE key = 'backup_at') AS backup,
      (SELECT row_to_json(x) FROM (SELECT max(started_at) AS last, count(*) FILTER (WHERE started_at > ${IN_30})::int AS n, count(*) FILTER (WHERE state = 'failed' AND started_at > ${IN_30})::int AS failed FROM worker_runs) x) AS github,
      (SELECT value->>'at' FROM settings WHERE key = 'watch') AS checked`),
  ]);
  const d = r ?? {}, o = (k: string): Row => d[k] ?? {}, wa = whatsapp.stage(), ig = instagram.stage(), cards = cardState(), push = o('push_devices'), sent = o('push_sent');
  const items: Row[] = [
    { key: 'site', on: true, last: iso(o('site').last), n: n(o('site').n) },
    { key: 'email_in', on: set('INBOX_TOKEN'), last: iso(o('email_in').last), n: n(o('email_in').n) },
    { key: 'email_out', on: set('RESEND_API_KEY'), reports: set('RESEND_WEBHOOK_SECRET'), last: iso(o('email_out').last), n: n(o('email_out').n), failed: n(o('email_out').failed) },
    { key: 'whatsapp', on: wa === 'on', part: wa === 'part', last: iso(o('whatsapp').last), out: iso(o('whatsapp').out), n: n(o('whatsapp').n), failed: n(o('whatsapp').failed) },
    { key: 'instagram', on: ig === 'on', part: ig === 'part', last: iso(o('instagram').last), out: iso(o('instagram').out), n: n(o('instagram').n), failed: n(o('instagram').failed) },
    { key: 'ads_script', on: set('ADS_TOKEN'), last: iso(d.ads_seen), n: n(d.ads_clicks) },
    { key: 'ads_conversions', on: !!d.conversions, last: iso(o('conversions').last), n: n(d.ad_clicks), lines: n(o('conversions').lines) },
    { key: 'ads_leads', on: (process.env.GOOGLE_LEAD_KEY ?? '').length >= 32, last: iso(o('leads').last), n: n(o('leads').n), tested: !!o('leads').tested },
    { key: 'stripe', on: cards === 'on' || cards === 'sandbox', live: cards === 'on', part: !['on', 'sandbox', 'off'].includes(cards), webhook: set('STRIPE_WEBHOOK_SECRET'), last: iso(o('stripe').last), n: n(o('stripe').n) },
    { key: 'openai', on: set('OPENAI_API_KEY'), last: iso(o('openai').last), n: n(o('openai').n) },
    { key: 'push', on: !!pushKeys(), devices: n(push.devices), failed: n(push.failed), last: iso(sent.last), n: n(sent.n) },
    { key: 'database', on: true, hosted: set('DATABASE_URL'), last: iso(d.backup) },
    { key: 'github', on: set('WORKER_REPO') && set('WORKER_TOKEN'), last: iso(o('github').last), n: n(o('github').n), failed: n(o('github').failed) },
    { key: 'vercel', on: set('VERCEL'), last: iso(d.checked) },
    { key: 'domain', on: true },
  ];
  for (const i of items) { i.part = !!i.part; i.problem = null; }
  // The worst open finding of each, with its own key only when it is a plain one.
  for (const f of found) { const i = items.find((x) => x.key === owner(f.key)); if (i && !i.problem) i.problem = { key: /^[a-z]+(\.[a-z]+){0,2}$/.test(f.key) ? f.key : owner(f.key), bad: !!f.bad, since: iso(f.since) }; }
  return { at: new Date().toISOString(), needs: items.filter((i) => i.problem || i.part).length, items };
}
