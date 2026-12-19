import { switchAllOff } from './agentkeys.js';
import { one, q } from './db.js';
import { forget, jar, live, newCode, remember, useCode } from './door.js';
import { codeOut } from './later.js';
import { codeLetter } from './letters.js';
import { sendCodeMail } from './mail.js';
import { Fail, json, sha, token } from './util.js';

/** The owner's own addresses, with commas between them. Each of them may sign in, and the code goes to the one that was typed. */
export const owners = () => (process.env.ADMIN_EMAIL ?? 'alex@gerz.dev').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean);
/** The owner and the clients each have a cookie of their own, so neither sign-in is ever worth anything on the other side. */
const DAYS = 60, OWNER = 'owner', { set: cookie, read } = jar('gerz');
/** Whatever changes something has to come from our own pages. */
export function ownOrigin(req: Request) {
  const origin = req.headers.get('origin');
  if (req.method === 'GET' || !origin) return;
  let host = ''; try { host = new URL(origin).host; } catch { /* such as 'null' */ }
  if (!host || host !== (req.headers.get('x-forwarded-host') ?? req.headers.get('host'))) throw new Fail(403, 'Wrong origin.');
}

/** No password to lose: a six-digit code goes to the owner's mailbox. The answer is the same for any address. How guessing and flooding are held back: door.ts. */
export async function sendCode(req: Request, email: string) {
  ownOrigin(req);
  const to = email.toLowerCase(), { code, long, known, cookie: ask, sent } = await newCode(req, 'gerz', to, owners().includes(to) ? OWNER : null);
  // On this Mac, before email is connected, the sign-in page fills the code in by itself. Never on the real site.
  if (!process.env.RESEND_API_KEY && !live()) return json({ ok: true, ...(code && { code }), ...(long && { long }) }, 200, ask);
  await codeOut(known, async () => { if (code) { await sendCodeMail(codeLetter(code), to); await sent(); } });
  return json({ ok: true, ...(long && { long }) }, 200, ask);
}
export async function signIn(req: Request, code: string) {
  ownOrigin(req);
  await useCode(req, 'gerz', OWNER, code);
  const t = token();
  await q(`DELETE FROM sessions WHERE expires_at < now()`);
  await q(`INSERT INTO sessions (token_hash, expires_at) VALUES ($1, now() + $2 * interval '1 day')`, [sha(t), DAYS]);
  // When Sign out everywhere was pressed last, and the server's clock now, so a browser with another clock can compare. A browser that kept unsent words after its sign-in ended by itself
  // takes them away when the button was pressed after they were kept (src/admin/wipe.ts). Only a browser that just signed in with a code hears it.
  const e = await one(`SELECT (SELECT (value #>> '{}')::timestamptz FROM settings WHERE key = 'everywhere_at') AS at, now() AS now`);
  return json({ ok: true, everywhere_at: e?.at ? new Date(e.at).toISOString() : null, now: new Date(e?.now ?? Date.now()).toISOString() }, 200, { 'set-cookie': cookie(t, DAYS * 86400) });
}
/**
 * Opened at least once a month, the admin stays signed in, also as an app on a phone's Home Screen, which keeps its own cookies apart from the browser's.
 * A session with fewer than `RENEW` days left gets `DAYS` again, on the same token. Never past `MOST` days after its code was typed: then a code again, so a copied cookie runs out for sure.
 * Only a session that is still good is renewed, and signing out deletes it as before. The cookie for the answer, if it was renewed.
 */
const RENEW = 30, MOST = 365;
export async function keepOwner(req: Request): Promise<string | null> {
  const t = read(req);
  const r = t ? await one(`UPDATE sessions SET expires_at = LEAST(now() + $2 * interval '1 day', created_at + $3 * interval '1 day') WHERE token_hash = $1 AND expires_at > now() AND expires_at < now() + $4 * interval '1 day' AND expires_at < created_at + $3 * interval '1 day' RETURNING floor(extract(epoch FROM expires_at - now()))::int AS age`, [sha(t), DAYS, MOST, RENEW]) : undefined;
  return r && r.age > 0 ? cookie(t!, r.age) : null;
}
/** Lets this browser ask for codes later without sharing the limits that strangers can use up. */
export const rememberOwner = (req: Request) => remember(req, 'gerz', OWNER);
/** Every admin route passes through here, so none can forget to check. */
export async function requireOwner(req: Request) {
  const t = read(req);
  if (!t || !(await one(`SELECT 1 FROM sessions WHERE token_hash = $1 AND expires_at > now()`, [sha(t)]))) throw new Fail(401, 'Please sign in.');
  ownOrigin(req);
}
export async function signOut(req: Request) {
  const t = read(req);
  if (t) await q(`DELETE FROM sessions WHERE token_hash = $1`, [sha(t)]);
  return json({ ok: true }, 200, { 'set-cookie': cookie('', 0) });
}
/**
 * Sign out everywhere: every admin session ends, this one too, on every phone, laptop and Home Screen app. Only a new code from the mailbox lets anybody in again.
 * The browsers that were signed in lose their lasting token as well (door.ts), so a copied cookie jar is worth nothing afterwards. Clients' sessions are a table of their own and stay.
 * Reached only through requireOwner, like every admin route: a valid session and our own origin.
 */
export async function signOutEverywhere() {
  // The moment it was pressed, for the next sign-in on a browser that kept unsent words (signIn).
  await q(`INSERT INTO settings VALUES ('everywhere_at', to_jsonb(now())) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`);
  await q(`DELETE FROM sessions`);
  // A lost phone stops getting notifications too (push.ts). Each device shows them as off until Alex turns them on there again.
  await q(`DELETE FROM push_devices`);
  // And the read-only keys for agents (agentkeys.ts): a key on a lost or shared computer stops too.
  await switchAllOff();
  await forget('gerz', OWNER);
  return json({ ok: true }, 200, { 'set-cookie': cookie('', 0) });
}
