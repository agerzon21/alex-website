import { randomInt } from 'node:crypto';
import { one, q } from './db.js';
import { part, room } from './mail.js';
import { Fail, limit, same, sha, tally, token, who } from './util.js';

/**
 * Sign-in codes, for the owner and for clients alike.
 *
 * A code only works in the browser that asked for it, which holds a random cookie. So a stranger's guesses can only hit codes that the stranger asked for,
 * never use up or replace somebody else's. What a stranger can still do to one address, from any number of places:
 *   - cause 8 emails an hour and `DAY` a day;
 *   - try each of those codes a few times until `FREE` guesses a day are spent, and once each after that.
 * Together that is about 30 guesses a day at codes with a million possibilities: one chance in 30,000. And all strangers together cause at most a fifth of the day's emails, see `room` in mail.ts.
 *
 * Those limits are shared, so a stranger could use them up. A browser that was signed in before has a lasting token and doesn't share them.
 */
export type Side = 'gerz' | 'gerz-portal';
const DAY: Record<Side, number> = { gerz: 8, 'gerz-portal': 12 }; // Alex has two addresses. When a stranger has used up one, the other still works.
const FREE = 8, TRIES = 5, MINUTES = 10, OPEN = 2, LASTING = 400 * 86_400;

export const live = () => !!process.env.VERCEL;
export const jar = (name: string) => {
  const full = () => (live() ? `__Host-${name}` : name);
  return {
    set: (value: string, age: number) => `${full()}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${live() ? '; Secure' : ''}`,
    read: (req: Request) => (req.headers.get('cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(`${full()}=`))?.slice(full().length + 1),
  };
};
const real = (t: string | undefined) => (/^[\w-]{43}$/.test(t ?? '') ? t! : undefined);
const asker = (side: Side, req: Request) => real(jar(`${side}-ask`).read(req));
const secret = (...parts: string[]) => sha([process.env.SECRET ?? 'dev', ...parts].join(':'));

/** The token of a browser in which this very person was signed in before. */
async function known(req: Request, side: Side, subject: string | null): Promise<string | null> {
  const t = real(jar(`${side}-device`).read(req));
  return t && subject && (await one(`SELECT 1 FROM devices WHERE token_hash = $1 AND side = $2 AND subject = $3 AND expires_at > now()`, [sha(t), side, subject])) ? sha(t).slice(0, 32) : null;
}
/** Given to a browser that is signed in, with the first page it loads. Headers to add to the answer, if any. */
export async function remember(req: Request, side: Side, subject: string): Promise<Record<string, string>> {
  if (await known(req, side, subject)) return {};
  const old = real(jar(`${side}-device`).read(req)), mine = old && (await one(`SELECT 1 FROM devices WHERE token_hash = $1 AND expires_at > now()`, [sha(old)])) ? old : token(); // Two people can share a browser.
  await q(`DELETE FROM devices WHERE expires_at < now()`);
  await q(`INSERT INTO devices (token_hash, side, subject, expires_at) VALUES ($1,$2,$3, now() + $4 * interval '1 second') ON CONFLICT (token_hash, side, subject) DO UPDATE SET expires_at = EXCLUDED.expires_at`, [sha(mine), side, subject, LASTING]);
  return { 'set-cookie': jar(`${side}-device`).set(mine, LASTING) };
}

/**
 * Makes a code. `subject` is null for an address that may not sign in: then everything happens the same way, limits included, but there is no code.
 * The limits count what was typed, so they give nothing away either.
 */
export async function newCode(req: Request, side: Side, email: string, subject: string | null): Promise<{ code: string | null; known: boolean; cookie: Record<string, string> }> {
  const device = await known(req, side, subject), address = sha(email).slice(0, 32);
  if (device) { await limit(`ask:${side}:d:${device}:${subject}`, 10, 3600); await limit(`ask-day:${side}:d:${device}:${subject}`, 12, 86_400); }
  else { await limit(`ask:${side}:${who(req)}`, 5, 900); await limit(`ask:${side}:a:${address}`, 8, 3600); await limit(`ask-day:${side}:a:${address}`, DAY[side], 86_400); }
  const browser = asker(side, req) ?? token(), code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  if (subject) {
    await q(`INSERT INTO sign_codes (side, subject, browser, hash, device, expires_at) VALUES ($1,$2,$3,$4,$5, now() + $6 * interval '1 minute')`, [side, subject, sha(browser), secret(side, subject, browser, code), !!device, MINUTES]);
    // The first email is sometimes slow, so the code before this one still works too.
    await q(`DELETE FROM sign_codes WHERE expires_at < now() OR (side = $1 AND subject = $2 AND browser = $3 AND id NOT IN (SELECT id FROM sign_codes WHERE side = $1 AND subject = $2 AND browser = $3 ORDER BY id DESC LIMIT ${OPEN}))`, [side, subject, sha(browser)]);
  }
  // Over the limit for everybody together, nothing is sent, and nobody is told, because that would say who is a client.
  const quiet = !device && subject && ((side === 'gerz-portal' && (await tally('ask-day:gerz-portal:all', 86_400)) > part(0.2)) || !(await room('codes')));
  if (quiet) console.error('code not sent: too many for today');
  return { code: subject && !quiet ? code : null, known: !!device, cookie: { 'set-cookie': jar(`${side}-ask`).set(browser, (MINUTES + 5) * 60) } };
}
/** Throws unless this browser has an open code for this person and it is this one. A code works once. */
export async function useCode(req: Request, side: Side, subject: string | null, typed: string): Promise<void> {
  const wrong = new Fail(401, "That code isn't right, or it has expired."), browser = asker(side, req), device = await known(req, side, subject), code = typed.replace(/\D/g, '');
  await limit(device ? `try:${side}:d:${device}` : `try:${side}:${who(req)}`, 10, 900);
  if (!browser || !subject) throw wrong;
  const mine = [side, subject, sha(browser)];
  if (!(await one(`SELECT 1 FROM sign_codes WHERE side = $1 AND subject = $2 AND browser = $3 AND expires_at > now() AND attempts < ${TRIES}`, mine))) throw wrong;
  // Counted before looking, so guesses sent at the same moment can't slip through.
  const tries = device || (await tally(`guess:${side}:${subject}`, 86_400)) <= FREE ? TRIES : 1;
  const open = await q(`UPDATE sign_codes SET attempts = attempts + 1 WHERE side = $1 AND subject = $2 AND browser = $3 AND expires_at > now() AND attempts < $4 RETURNING id, hash`, [...mine, tries]);
  const hit = open.find((r) => same(secret(side, subject, browser, code), r.hash));
  if (!hit || !(await one(`DELETE FROM sign_codes WHERE id = $1 RETURNING 1 AS ok`, [hit.id]))) throw wrong;
  await q(`DELETE FROM sign_codes WHERE side = $1 AND subject = $2 AND browser = $3`, mine);
}
/** Only people Alex works with may sign in to the portal: somebody with a project, a proposal that was sent, or an invitation. Not once Alex ended it, until the next invitation. */
export const MAY = `(h.access_ended_at IS NULL AND (h.invited_at IS NOT NULL OR EXISTS (SELECT 1 FROM projects WHERE person_id = h.id) OR EXISTS (SELECT 1 FROM proposals WHERE person_id = h.id AND sent_at IS NOT NULL)))`;
/** When somebody's address changes, or their access ends: whoever reads the old mailbox starts from nothing. */
export async function forget(side: Side, subject: string) {
  await q(`DELETE FROM sign_codes WHERE side = $1 AND subject = $2`, [side, subject]); await q(`DELETE FROM devices WHERE side = $1 AND subject = $2`, [side, subject]);
}
