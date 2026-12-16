import { randomInt } from 'node:crypto';
import { one, q } from './db.js';
import { sendEmail } from './mail.js';
import { Fail, json, limit, same, sha, token, who } from './util.js';

/** The owner's own addresses, with commas between them. Each of them may sign in, and the code goes to the one that was typed. */
export const owners = () => (process.env.ADMIN_EMAIL ?? 'alex@gerz.dev').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean);
const DAYS = 60, live = () => !!process.env.VERCEL;
const NAME = () => (live() ? '__Host-gerz' : 'gerz');
const cookie = (value: string, age: number) => `${NAME()}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${live() ? '; Secure' : ''}`;

/** No password to lose: a six-digit code goes to the owner's mailbox. The answer is the same for any address. */
export async function sendCode(req: Request, email: string) {
  await limit(`code:${who(req)}`, 5, 900);
  await limit('code:all', 12, 3600);
  const to = email.toLowerCase();
  if (owners().includes(to)) {
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    await q(`DELETE FROM login_codes`);
    await q(`INSERT INTO login_codes (hash, expires_at) VALUES ($1, now() + interval '10 minutes')`, [sha(code)]);
    // On this Mac, before email is connected, the sign-in page fills the code in by itself. Never on the real site.
    if (!process.env.RESEND_API_KEY && !live()) return json({ ok: true, code }); await sendEmail({ to, from: 'gerz.dev <login@gerz.dev>', subject: `${code} is your gerz.dev code`, text: `Your sign-in code is ${code}. It works for 10 minutes.\n\nIf you didn't ask for it, ignore this email.`, plain: true });
  }
  return json({ ok: true });
}
export async function signIn(req: Request, code: string) {
  await limit(`try:${who(req)}`, 10, 900);
  const row = await one(`UPDATE login_codes SET attempts = attempts + 1 WHERE expires_at > now() AND attempts < 5 RETURNING hash`);
  if (!row || !same(sha(code.replace(/\D/g, '')), row.hash)) throw new Fail(401, "That code isn't right, or it has expired.");
  await q(`DELETE FROM login_codes`);
  const t = token();
  await q(`INSERT INTO sessions (token_hash, expires_at) VALUES ($1, now() + $2 * interval '1 day')`, [sha(t), DAYS]);
  return json({ ok: true }, 200, { 'set-cookie': cookie(t, DAYS * 86400) });
}
const read = (req: Request) => (req.headers.get('cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(`${NAME()}=`))?.slice(NAME().length + 1);
/** Every admin route passes through here, so none can forget to check. */
export async function requireOwner(req: Request) {
  const t = read(req);
  if (!t || !(await one(`SELECT 1 FROM sessions WHERE token_hash = $1 AND expires_at > now()`, [sha(t)]))) throw new Fail(401, 'Please sign in.');
  if (req.method !== 'GET') {
    const origin = req.headers.get('origin');
    if (origin && new URL(origin).host !== (req.headers.get('x-forwarded-host') ?? req.headers.get('host'))) throw new Fail(403, 'Wrong origin.');
  }
}
export async function signOut(req: Request) {
  const t = read(req);
  if (t) await q(`DELETE FROM sessions WHERE token_hash = $1`, [sha(t)]);
  return json({ ok: true }, 200, { 'set-cookie': cookie('', 0) });
}
