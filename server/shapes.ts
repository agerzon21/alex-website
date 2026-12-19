import { PIECE } from '../src/shared/files.js';
import { one, q, type Row } from './db.js';
import { TZ } from './next.js';
import { GOT } from './tax.js';
import { Fail, str } from './util.js';

/**
 * How rows become the shapes in src/shared/platform.ts, for the admin and the portal alike.
 * Postgres hands out bigints as text and days as moments, so numbers and days are cast here, once.
 */
export const PROJECT = `p.id::int, p.person_id::int, p.name, p.kind, p.phase, p.summary, p.url, p.admin_url, p.preview_url, p.repo, p.start_on::text, p.due_on::text, p.live_on::text, p.one_time, p.monthly, p.care, p.private_note, p.created_at, p.paid_with::int, p.offer_group, p.app_name, p.care_size, p.care_plan, p.care_since::text, p.care_promo`;
/** A service the client pays directly (src/shared/careplan.ts). */
export const CARE_ITEM = `i.id::int, i.project_id::int, i.name, i.vendor, i.cents / 100.0::float8 AS price, i.every, i.needed, i.about, i.note, i.sort`;
export const STEP = `s.id::int, s.project_id::int, s.title, s.detail, s.who, s.due_on::text, s.done_at, s.sort, s.visible`;
export const DELIVERABLE = `d.id::int, d.project_id::int, d.title, d.note, d.kind, d.url, d.file_id::int, d.status, d.answer, d.answered_at, d.created_at`;
export const FILE = `f.id::int, f.project_id::int, f.name, f.type, f.size, f."by", f.created_at`;
export const PROPOSAL = `o.id::int, o.person_id::int, o.project_id::int, 'G-' || (100 + o.id) AS number, o.title, o.intro, o.items, o.needs, o.steps, o.without, o.after, o.one_time, o.monthly, o.deposit, o.tax, o.card_pricing, o.credit_line, o.line_free, o.weeks, o.valid_until::text, o.status, o.sent_at, o.seen_at, o.answered_at, o.accepted_name, (SELECT (k.copy->'agreement'->>'id')::int FROM acceptances k WHERE k.proposal_id = o.id) AS agreement, o.care_size, o.care_words, o.care_plan, o.care_normal, o.care_why, o.care_promo`;
export const PAYMENT = `y.id::int, y.project_id::int, y.label, y.amount, y.tax_cents / 100.0::float8 AS tax, y.tax_rate::float8, y.due_on::text, y.open_days, y.paid_on::text, y.method, y.monthly, y.link::text, y.stripe_pi IS NOT NULL AS card, y.refunded_cents / 100.0::float8 AS refunded, (y.failed_at AT TIME ZONE '${TZ}')::date::text AS failed_on, y.dual AND NOT y.monthly AS dual, y.card_cents / 100.0::float8 AS charged,
  CASE WHEN y.paid_on IS NULL THEN CASE WHEN y.failed_at IS NULL THEN 'open' ELSE 'failed' END WHEN y.dispute = 'lost' THEN 'lost' WHEN y.dispute = 'open' THEN 'disputed' WHEN y.refunded_cents >= ${GOT} AND y.refunded_cents > 0 THEN 'refunded' WHEN y.refunded_cents > 0 THEN 'part' ELSE 'paid' END AS state`;
/** What payment `y` comes to with its tax, as text. */
export const SUM = `CASE WHEN y.tax_cents % 100 = 0 THEN to_char(y.amount + y.tax_cents / 100, 'FM$999,999,999') ELSE to_char(y.amount + y.tax_cents / 100.0, 'FM$999,999,990.00') END`;
/** Needs projects p and people h beside requests r. */
export const REQUEST = `r.id::int, r.project_id::int, p.name AS project, COALESCE(h.name, h.email) AS person, r.title, r.body, r."by", r.status, r.level, r.reason, r.plan, r.changes, r.preview_url, r.commit, r.approved_at, r.created_at, r.updated_at, r.done_at, r.follows::int AS follows, (SELECT m.thread_id::int FROM messages m WHERE m.id = r.message_id) AS thread`;
/** A note of a request, as the admin sees it. `draft`: an update that waits for Alex (loop.ts). */
export const NOTE = `id::int, who, text, visible, draft, is_update AS update, url, answer, answered_at, answer_request::int, created_at`;
export const requests = (where: string, params: unknown[], limit = 300) => q(`SELECT ${REQUEST} FROM requests r JOIN projects p ON p.id = r.project_id JOIN people h ON h.id = p.person_id WHERE ${where} ORDER BY (r.status IN ('new','working','ready')) DESC, r.created_at DESC LIMIT ${limit}`, params);

export const TODAY = `(now() AT TIME ZONE '${TZ}')::date`;
/**
 * The messages a client sees under Messages on their page (portal.ts) and hears about in their app (client-push.ts), with `m` a message and `t` its thread:
 * their conversation on the page, and from their email conversations only what carries their own number under `portal`: what Alex sent them from the admin
 * while they had a page (mail.ts `prepared`), and what they wrote on their page that went into such a conversation (portal.ts `message`). Never one in Unrelated,
 * never one that didn't go out, never an email from another address, and never one whose conversation now belongs to somebody else.
 */
export const ON_PAGE = (m = 'm', t = 't') => `((${t}.channel = 'portal' OR (${m}.headers->>'portal' = ${t}.person_id::text AND ${t}.folder <> 'junk')) AND ${m}.status <> 'failed' AND NOT ${m}.headers ? 'other')`;
const start = (c: string) => `(${c}::timestamp AT TIME ZONE '${TZ}')`;
/** The calendar: its own events, and the dates that live in projects, steps, proposals and payments. Those are changed where they live, hence `from`. */
export async function calendar(from: string, to: string, only: { person?: number; project?: number } = {}): Promise<Row[]> {
  const mine = `($3::bigint IS NULL OR x.person_id = $3::bigint) AND ($4::bigint IS NULL OR x.project_id = $4::bigint)`;
  const rows = await q(`SELECT x.*, COALESCE(h.name, h.email) AS person, (SELECT c.outcome FROM events c WHERE c.id = x.id AND x."from" IS NULL) AS outcome FROM (
      SELECT e.id::int, e.person_id::int, e.project_id::int, e.kind, e.title, e.starts_at, e.ends_at, e.all_day, e.link, e.note, e.visible, NULL AS "from" FROM events e
      UNION ALL SELECT p.id::int, p.person_id::int, p.id::int, 'launch', p.name || ' is due', ${start('p.due_on')}, NULL, true, NULL, '', true, 'project' FROM projects p WHERE p.due_on IS NOT NULL AND p.phase NOT IN ('live','paused','ended')
      UNION ALL SELECT p.id::int, p.person_id::int, p.id::int, 'launch', p.name || ' went live', ${start('p.live_on')}, NULL, true, NULL, '', true, 'project' FROM projects p WHERE p.live_on IS NOT NULL AND p.phase <> 'ended'
      UNION ALL SELECT s.id::int, p.person_id::int, p.id::int, 'due', s.title || CASE WHEN s.who = 'client' THEN ' (their turn)' ELSE '' END, ${start('s.due_on')}, NULL, true, NULL, s.detail, s.visible, 'step' FROM steps s JOIN projects p ON p.id = s.project_id WHERE s.due_on IS NOT NULL AND s.done_at IS NULL AND p.phase NOT IN ('paused','ended')
      UNION ALL SELECT o.id::int, o.person_id::int, o.project_id::int, 'due', 'Proposal runs out: ' || o.title, ${start('o.valid_until')}, NULL, true, NULL, '', true, 'proposal' FROM proposals o WHERE o.valid_until IS NOT NULL AND o.status = 'sent'
      UNION ALL SELECT y.id::int, p.person_id::int, p.id::int, 'due', 'Payment due: ' || y.label || ', ' || ${SUM}, ${start('y.due_on')}, NULL, true, NULL, '', true, 'payment' FROM payments y JOIN projects p ON p.id = y.project_id WHERE y.due_on IS NOT NULL AND y.paid_on IS NULL
    ) x LEFT JOIN people h ON h.id = x.person_id WHERE x.starts_at < $2::timestamptz AND COALESCE(x.ends_at, x.starts_at) >= $1::timestamptz AND ${mine} ORDER BY x.starts_at, x.id LIMIT 1000`, [from, to, only.person ?? null, only.project ?? null]);
  return rows.map(({ from: f, ...r }) => (f ? { ...r, from: f } : r));
}

/* ---------- What comes in ---------- */
export type Parse = (v: unknown) => unknown;
export const text = (max: number): Parse => (v) => str(v, max);
export const maybe = (max: number): Parse => (v) => str(v, max) || null;
export const need = (max: number, message: string): Parse => (v) => str(v, max) || no(message);
export const flag: Parse = (v) => v === true;
export const oneOf = (...list: string[]): Parse => (v) => (list.includes(v as string) ? v : no(`Choose one of these: ${list.join(', ')}.`));
export const dollars: Parse = (v) => { const n = Math.round(Number(v ?? 0)); return Number.isFinite(n) && n >= 0 && n <= 10_000_000 ? n : no('An amount has to be a number of dollars, zero or more.'); };
export const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;
export const day: Parse = (v) => (v == null || v === '' ? null : isDay(v) ? v : no('That date could not be read.'));
/** A web address that is safe to show as a link. 'example.com' becomes https. */
export const web: Parse = (v) => {
  const s = str(v, 1000);
  if (!s) return null;
  try { const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(s) && !/^[^/]+:\d/.test(s) ? s : `https://${s}`); if (/^https?:$/.test(u.protocol) && u.hostname.includes('.') && !u.username) return u.href; } catch { /* below */ }
  return no('That web address could not be read. It should look like https://example.com.');
};
const offset = (t: number) => Date.parse(`${new Date(t).toLocaleString('sv-SE', { timeZone: TZ }).replace(' ', 'T')}Z`) - t;
/** A moment. Without a time zone, such as from a date field, it is meant as New York time. */
export const moment: Parse = (v) => {
  const s = str(v, 40);
  if (!s) return null;
  const bare = /^\d{4}-\d\d-\d\d([T ]\d\d:\d\d(:\d\d(\.\d+)?)?)?$/.test(s), t = Date.parse(bare ? `${s.slice(0, 10)}T${s.slice(11) || '00:00'}Z` : s);
  if (Number.isNaN(t) || Math.abs(t) > 8e12 || (bare && !isDay(s.slice(0, 10)))) return no('That date or time could not be read.');
  return new Date(bare ? t - offset(t - offset(t)) : t).toISOString();
};
export function no(message: string): never { throw new Fail(400, message); }

/** A number from the address. Anything else doesn't exist. */
export const idOf = (v: string | undefined) => (/^[1-9]\d{0,8}$/.test(v ?? '') ? Number(v) : 0);
/** Only the fields that were named and are known. The names come from our own lists, never from the request. */
export const pick = (body: Row, rules: Record<string, Parse>) => Object.fromEntries(Object.entries(rules).filter(([k]) => k in body).map(([k, f]) => [k, f(body[k])]));
export async function update(table: string, id: number, set: Row) {
  const k = Object.keys(set);
  if (k.length) await q(`UPDATE ${table} SET ${k.map((c, i) => `"${c}" = $${i + 2}`).join(', ')} WHERE id = $1`, [id, ...Object.values(set)]);
}
export async function insert(table: string, set: Row): Promise<number> {
  const k = Object.keys(set);
  return Number((await q(`INSERT INTO ${table} (${k.map((c) => `"${c}"`).join(', ')}) VALUES (${k.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING *`, Object.values(set)))[0].id);
}

/* ---------- Files ---------- */
/** A picture that came with an email and was kept. */
export const PICTURE = `data IS NOT NULL AND type ~* '^image/' AND type !~* 'svg'`;
export const MAX_FILE = PIECE, MAX_BODY = 4_300_000;
/** What a person sent with their emails and chats: files, and the photos inside an email, as phones send them. Small pictures there are mostly the logo under a signature. Needs attachments a, messages m and threads t. */
export const SENT = `t.folder <> 'junk' AND m.direction = 'in' AND m.warning IS NULL AND (a.cid IS NULL OR (a.type ~* '^image/' AND a.size > 50000))`;
/** What starts something when it is opened, on a Mac or on Windows. Nobody needs it to build a website. The first bytes tell it too, whatever the name says. */
const RUNS = /\.(app|dmg|m?pkg|exe|msi|bat|cmd|scr|hta|jar|apk|command|tool|terminal|workflow|action|scpt|applescript|zsh|bash|sh|webloc|inetloc|fileloc|lnk|iso|docm|xlsm|pptm)[. ]*$/i;
export const program = (name: string, start: Buffer | null) => RUNS.test(name) || (!!start && /^(4d5a|7f454c46|2321|feedfac[ef]|c[ef]faedfe|cafebabe)/.test(start.subarray(0, 4).toString('hex')));
/** What kind of picture it really is. */
const kind = (d: Buffer) => { const s = d.subarray(0, 12).toString('latin1'); return s.startsWith('\xff\xd8\xff') ? 'image/jpeg' : s.startsWith('\x89PNG') ? 'image/png' : s.startsWith('GIF8') ? 'image/gif' : s.startsWith('RIFF') && s.endsWith('WEBP') ? 'image/webp' : null; };
/** Without signs that turn the direction of writing: with them, "page.html" can look like a photo. */
export const honest = (name: string) => name.replace(/[\u202a-\u202e\u2066-\u2069]/g, '');
/** One file, or one piece of it, as the browser sends it. `first`: the beginning of the file is in it, so it can be looked at. */
export function given(b: Row, first = true): { name: string; type: string; data: Buffer } {
  const name = honest(str(b.name, 200)).replace(/[\u0000-\u001f\u007f/\\]/g, '_') || 'file', said = /^[\w.+-]+\/[\w.+-]+$/.test(str(b.type, 100)) ? str(b.type, 100) : 'application/octet-stream';
  const data = Buffer.from(typeof b.data === 'string' ? b.data.replace(/^data:[^,]*,/, '') : '', 'base64');
  if (!data.length) no('That file is empty.');
  if (data.length > MAX_FILE) throw new Fail(413, 'That file is larger than 3 MB.');
  return { name, type: (first && kind(data)) || said, data };
}
export async function saveFile(project: number, f: ReturnType<typeof given>, by: 'me' | 'client', key: string | null = null): Promise<Row> {
  return (await q(`INSERT INTO project_files AS f (project_id, name, type, size, "by", data, key) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING ${FILE}`, [project, f.name, f.type, f.data.length, by, f.data, key]))[0];
}
/** Sounds that a browser can play from here. */
export const SOUND = /^audio\/(ogg|mpeg|mp4|aac|amr)$/;
/** Always a download and never a page, whatever somebody uploaded. Only plain pictures and voice notes keep their type, so they can be shown and heard. */
const safe = (f: Row) => ({ 'content-type': SOUND.test(f.type) || /^image\/(png|jpeg|gif|webp)$/.test(f.type) ? f.type : 'application/octet-stream', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox", 'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(f.name)}`, 'cache-control': 'private, no-store' });
/** Safari plays a sound only when it can ask for a part of it (`range`). */
export function sendFile(f: Row, range?: string | null) {
  const all = Buffer.from(f.b64, 'base64'), sound = SOUND.test(f.type), m = sound ? range?.match(/^bytes=(\d{0,12})-(\d{0,12})$/) : null;
  const from = !m ? 0 : m[1] ? Number(m[1]) : Math.max(0, all.length - Number(m[2])), to = m?.[1] && m[2] ? Math.min(Number(m[2]), all.length - 1) : all.length - 1, partly = !!m && !!(m[1] || m[2]) && from <= to;
  return new Response(partly ? all.subarray(from, to + 1) : all, { status: partly ? 206 : 200, headers: { ...safe(f), ...(sound ? { 'accept-ranges': 'bytes' } : {}), ...(partly ? { 'content-range': `bytes ${from}-${to}/${all.length}` } : {}) } });
}
/** The columns `projectFile` needs. */
export const WHOLE = `f.id::int, f.name, f.type, octet_length(f.data) AS size`;
/**
 * A project's file, piece by piece: Vercel allows 4.5 MB for an answer, but not for one that is streamed. Whoever may see it was asked before.
 * A browser that has it already keeps it, because a file never changes. It still asks each time, so nothing shows after signing out. Neon's free plan sends 5 GB a month, and then stops the whole site.
 */
export function projectFile(req: Request, f: Row): Response {
  const tag = `"file-${f.id}"`, keep = { etag: tag, 'cache-control': 'private, no-cache' };
  if (req.headers.get('if-none-match')?.includes(tag)) return new Response(null, { status: 304, headers: keep });
  let at = 0;
  const body = new ReadableStream<Uint8Array>({
    async pull(c) {
      if (at >= f.size) return c.close();
      const r = await one(`SELECT encode(substring(data FROM $2 FOR $3), 'base64') AS b64 FROM project_files WHERE id = $1`, [f.id, at + 1, PIECE]);
      if (!r?.b64) return c.error(new Error('that file is gone'));
      at += PIECE; c.enqueue(new Uint8Array(Buffer.from(r.b64, 'base64')));
    },
  }, { highWaterMark: 1 });
  return new Response(body, { headers: { ...safe(f), ...keep, 'content-length': String(f.size) } });
}
