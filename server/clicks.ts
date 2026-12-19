import { owners } from './auth.js';
import { one, q, type Row } from './db.js';
import { mailbox } from './mail.js';
import { BACK } from './stats.js';
import { Fail, json, limit, same, sha, token, who } from './util.js';

/**
 * Tells Google Ads which ad clicks led to an inquiry, without any code from Google on the site: Google fetches a list from here once a day (Data Manager, source HTTPS).
 * Each line is the number of a click, the time and a code for the line itself, never a name, an address or a message. Nothing leaves until Alex creates a password in the admin, under Visitors.
 * The columns and the form of the time: support.google.com/google-ads-data-manager/answer/14184381, read on December 17, 2026. The address has to end in .csv (answer/14605515).
 */
export const LIST = 'google/inquiries.csv';
const ADDRESS = `https://www.gerz.dev/api/${LIST}`, USER = 'google', NAME = 'Inquiry', TRIES = 10;
/** The kinds of click numbers, each with its column. An iPhone sometimes gets one of the last two instead of the first. */
const COLUMNS: Record<string, string> = { gclid: 'Google Click ID', gbraid: 'GBRAID', wbraid: 'WBRAID' }, KINDS = Object.keys(COLUMNS);
/** Microsoft's, Reddit's and Meta's numbers are kept with the idea like Google's, but they are sent nowhere. */
const KEPT = [...KINDS, 'msclkid', 'rdt_cid', 'fbclid'];

export interface Click { kind: string; id: string; at: Date }
/** The click that comes along with an idea (src/site/track.ts), or null when anything about it is odd, it is too old, or the browser asks not to be tracked. */
export function clickOf(req: Request, v: any): Click | null {
  if (req.headers.get('sec-gpc') === '1' || req.headers.get('dnt') === '1') return null;
  if (!KEPT.includes(v?.kind) || typeof v.id !== 'string' || !/^[\w-]{20,200}$/.test(v.id) || typeof v.at !== 'number' || !(v.at > Date.now() - BACK * 86_400_000)) return null;
  return { kind: v.kind, id: v.id, at: new Date(Math.min(v.at, Date.now())) };
}
export const keepClick = (thread: number, c: Click) => q(`INSERT INTO ad_clicks (thread_id, kind, click, clicked_at) VALUES ($1, $2, $3, $4)`, [thread, c.kind, c.id, c.at]);

/** Alex's own mailboxes, whatever stands behind a plus, and addresses that can't belong to anybody. The practice client is one of the first. */
export const test = (email: string) => owners().map(mailbox).includes(mailbox(email)) || /@(.+\.)?(gerz\.dev|example\.(com|org|net)|example|test|invalid)$/i.test(email);
/**
 * Whether a GCLID can be one Google made, as a last check before it goes out. The iPhone kinds (GBRAID, WBRAID) are only checked as they arrive (clickOf). Google's numbers are random bytes written in base64url without padding:
 * 20 or more of A-Z, a-z, 0-9, _ and -, never a length that leaves one character over (4n + 1), and never fewer than 8 different characters (a random 20 has fewer about twice in a billion; Google's are about 90 long).
 * A made-up one like "test-gclid-0000000000" or "xxxxxxxxxxxxxxxxxxxx" fails; a real one does not. Google can't read the rest and counts each as a failed row in Data Manager.
 */
export const plausible = (id: unknown) => typeof id === 'string' && /^[A-Za-z0-9_-]{20,200}$/.test(id) && id.length % 4 !== 1 && new Set(id).size >= 8;
/** One line for each person and click, with the time of their first idea. It stays the same from day to day, so Google never counts one twice. Who has only junk isn't in it, and neither is a test client (people.is_test).
 * The order ID is a hash: the same for the same person and click, even when their first idea is deleted and the time moves, and nobody can read anything from it (support.google.com/google-ads/answer/14274408). */
async function lines(): Promise<string[]> {
  const rows = await q(`SELECT h.id, h.email, c.kind, c.click, min(c.at) AS at FROM ad_clicks c JOIN threads t ON t.id = c.thread_id JOIN people h ON h.id = t.person_id
    WHERE c.clicked_at > now() - interval '${BACK} days' AND c.kind = ANY($1) AND NOT h.is_test GROUP BY h.id, c.kind, c.click HAVING bool_or(t.folder <> 'junk') ORDER BY 4, 3`, [KINDS]);
  return rows.filter((r) => (!r.email || !test(r.email)) && (r.kind !== 'gclid' || plausible(r.click))).map((r) => [...KINDS.map((k) => (k === r.kind ? r.click : '')), sha(`${r.id}:${r.kind}:${r.click}`).slice(0, 24), NAME, `${new Date(r.at).toISOString().slice(0, 19)}Z`].join(','));
}

/** Google refuses a list without a single line, when it is connected and perhaps later too. So while there is no real one, this one stands there. Its click never happened, so Google finds nothing to count. It is in no table and not in the number of lines the admin shows, and goes as soon as there is a real one.
 * In Data Manager each daily run then says "0 rows imported, 1 row with an error: the imported Google click ID (GCLID) could not be decoded". That error is this line, and it is meant (seen December 17 and 18, 2026). */
const setup = () => ['SETUP-ROW-no-real-click-gerz-dev', '', '', 'SETUP-ROW', NAME, `${new Date().toISOString().slice(0, 10)}T00:00:00Z`].join(',');

const setting = async () => (await one(`SELECT value FROM settings WHERE key = 'google_password'`))?.value as Row | undefined;
/** GET /api/google/inquiries.csv, with the user name and the password in the usual way (Basic). Without a password in the admin, there is no such address. */
export async function inquiries(req: Request): Promise<Response> {
  const set = await setting(), hide = { 'x-robots-tag': 'noindex, nofollow' };
  if (!set) throw new Fail(404, 'Not found.');
  const given = req.headers.get('authorization')?.match(/^Basic +([\w+/=-]+)$/i)?.[1], key = `try:google:${who(req)}`, no = () => json({ error: 'Not allowed.' }, 401, { ...hide, 'www-authenticate': 'Basic realm="gerz.dev", charset="UTF-8"' });
  if (!given) return no(); // Many programs ask once without a password, to hear that one is needed.
  if (((await one(`SELECT count FROM throttle WHERE key = $1 AND reset_at > now()`, [key]))?.count ?? 0) >= TRIES) throw new Fail(429, 'Too many tries. Wait a little and try again.');
  if (!same(sha(Buffer.from(given, 'base64').toString()), set.hash)) { await limit(key, TRIES, 900); return no(); }
  const list = await lines(), look = req.method === 'HEAD';
  if (!look) await q(`UPDATE settings SET value = value || jsonb_build_object('at', now(), 'lines', $1::int) WHERE key = 'google_password'`, [list.length]);
  return new Response(look ? null : [[...Object.values(COLUMNS), 'Order ID', 'Conversion Name', 'Conversion Time'].join(','), ...(list.length ? list : [setup()])].join('\r\n'), { headers: { ...hide, 'content-type': 'text/csv; charset=utf-8', 'cache-control': 'no-store' } });
}
/** GET admin/google: whether it is on, and when Google last came. POST { on }: a new password, which is in this one answer and nowhere else, or none any more. */
export async function google(b: Row | null) {
  const password = b?.on === true ? token().slice(0, 32) : undefined;
  if (password) await q(`INSERT INTO settings AS s VALUES ('google_password', jsonb_build_object('hash', $1::text)) ON CONFLICT (key) DO UPDATE SET value = s.value || EXCLUDED.value`, [sha(`${USER}:${password}`)]);
  if (b?.on === false) await q(`DELETE FROM settings WHERE key = 'google_password'`);
  const set = await setting();
  return { on: !!set, address: ADDRESS, user: USER, at: set?.at ?? null, lines: set?.lines ?? 0, ...(password ? { password } : {}) };
}
