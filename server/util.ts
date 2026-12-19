import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { q } from './db.js';
import { clientIp } from './host.js';

export class Fail extends Error { constructor(public status: number, message: string, /** Sent along with the message. */ public more: object = {}) { super(message); } }
/** Somebody who only wrote on WhatsApp or Instagram has no address. What can only go out by email says so. */
export const NO_EMAIL = 'Add their email first.';
export const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers } });
export const sha = (s: string) => createHash('sha256').update(s).digest('hex');
export const token = () => randomBytes(32).toString('base64url');
export const same = (a: string, b: string) => { const x = Buffer.from(sha(a)), y = Buffer.from(sha(b)); return timingSafeEqual(x, y); };
export const str = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\u0000/g, '').trim().slice(0, max).replace(/[\uD800-\uDBFF]$/, '') : ''); // Never half an emoji at the end.
/** An apostrophe is fine in front of the @: pat.o'brien@example.com. */
/** The same as unref in src/shared/channels.ts, in SQL: a message's words without the code a link from the site put in them. */
export const UNREF = (x: string) => `btrim(regexp_replace(${x}, '[ \t]*\\(ref [A-Z2-7]{8}\\)', '', 'g'))`;
export const isEmail = (s: string) => s.length < 255 && /^[^\s@<>",;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/.test(s);
export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Reads JSON, with real text only: no empty characters and no half emoji. JSON can carry both, but the database refuses them. And no {"toString":1}, which breaks wherever it is read as text: one such idea set off the alarm that the form fails. */
export const parsed = (text: string): any => JSON.parse(text, (k, v) => (k === 'toString' || k === 'valueOf' ? undefined : typeof v === 'string' ? v.replace(/\u0000/g, '').replace(/[\uD800-\uDFFF]/gu, '\uFFFD') : v));
export async function readJson(req: Request, max = 100_000): Promise<Record<string, any>> {
  const text = await req.text();
  if (text.length > max) throw new Fail(413, 'That is too large.');
  try { const v = parsed(text || '{}'); return v && typeof v === 'object' ? v : {}; } catch { throw new Fail(400, 'That request could not be read.'); }
}
/** The caller's address, hashed so it is never stored as such. */
export const who = (req: Request) => sha(`${process.env.SECRET ?? 'dev'}:${clientIp(req)}`).slice(0, 24); // Which header counts on which host: host.ts.

/** Marks the test idea that the site sends to itself (watch-checks.ts). It changes every ten minutes, and without SECRET nobody can make one. */
const mark = (ago: number) => sha(`${process.env.SECRET ?? token()}:check:${Math.floor(Date.now() / 600_000) - ago}`);
export const checkMark = () => mark(0), isCheck = (v: unknown) => typeof v === 'string' && v.length === 64 && (same(v, mark(0)) || same(v, mark(1)));

/** Counts a call and says how many there were in this window, this one included. */
export async function tally(key: string, seconds: number): Promise<number> {
  if (Math.random() < 0.02) await q(`DELETE FROM throttle WHERE reset_at < now()`); // Strangers can make up any number of keys.
  const [r] = await q(`INSERT INTO throttle (key, count, reset_at) VALUES ($1, 1, now() + $2 * interval '1 second')
    ON CONFLICT (key) DO UPDATE SET count = CASE WHEN throttle.reset_at < now() THEN 1 ELSE throttle.count + 1 END, reset_at = CASE WHEN throttle.reset_at < now() THEN EXCLUDED.reset_at ELSE throttle.reset_at END
    RETURNING count`, [key, seconds]);
  return r.count;
}
/** True for exactly one caller per slot, in every instance and after restarts, for `seconds`: the timer's jobs (timer.ts) run once per slot however many servers run. */
export const claim = async (slot: string, seconds = 8 * 86_400) => (await tally(`clock:${slot}`, seconds)) === 1;
/** Allows `max` calls per window; throws after that. */
export async function limit(key: string, max: number, seconds: number) {
  if ((await tally(key, seconds)) > max) throw new Fail(429, 'Too many tries. Wait a little and try again.');
}
/** Checks a Svix signature, which is how Resend signs its webhooks. */
export function signedBySvix(req: Request, body: string, secret: string) {
  const id = req.headers.get('svix-id'), ts = req.headers.get('svix-timestamp'), sig = req.headers.get('svix-signature');
  if (!id || !ts || !sig || Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false;
  const want = createHmac('sha256', Buffer.from(secret.replace(/^whsec_/, ''), 'base64')).update(`${id}.${ts}.${body}`).digest('base64');
  return sig.split(' ').some((s) => s.startsWith('v1,') && same(s.slice(3), want));
}
