import { randomInt } from 'node:crypto';
import { one, q, tx } from './db.js';
import { part, room } from './mail.js';
import { Fail, limit, same, sha, tally, token, who } from './util.js';
import { hosted } from './host.js';

/**
 * Sign-in codes, for the owner and for clients alike.
 *
 * A code only works in the browser that asked for it, which holds a random cookie. So a stranger's guesses can only hit codes that the stranger asked for,
 * never use up or replace somebody else's. What a stranger can still do to one address, from any number of places:
 *   - cause 8 emails an hour and `DAY` a day, the long code below included;
 *   - try each of those codes a few times until `FREE` guesses a day are spent, and once each after that.
 * Together that is about 30 guesses a day at codes with a million possibilities: one chance in 30,000. And all strangers together cause at most a fifth of the day's emails, see `room` in mail.ts.
 *
 * Those limits are shared, so a stranger can use them up. That never locks anybody out: the last email of the day has a long code, which works once, in any browser, for `OPEN_FOR` hours.
 * While it is open no other email goes out. It has 32^12 possibilities, so it needs no limit that strangers could use up: a million computers that try all day have one chance in a billion.
 * When it was used or has run out, the next one who asks causes a new one: 12 more emails a day at most. Not longer, because it works for whoever sees it, unlike six digits: on a locked phone, in a forwarded email,
 * or told to somebody who writes "what does the code say?". And an email that got lost keeps nobody out for longer than that.
 * A browser that was signed in before has a lasting token and shares none of this.
 */
export type Side = 'gerz' | 'gerz-portal';
const DAY: Record<Side, number> = { gerz: 8, 'gerz-portal': 12 }; // Alex has two addresses. When a stranger has used up one, the other still works.
const HOUR = 8, FREE = 8, TRIES = 5, MINUTES = 10, OPEN = 2, OPEN_FOR = 2, LASTING = 400 * 86_400;
/** No I, O, 0 or 1, which look alike. */
const LETTERS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ', LONG = 12;

/** A real host (host.ts): Vercel, Cloady or our Node server. The cookie names must be the same on all of them, or a move signs everybody out. */
export const live = () => hosted();
/** A function and not a const: auth.ts and portal.ts use it while they load, and they and this file import each other (by way of mail.ts). */
export function jar(name: string) {
  const full = () => (live() ? `__Host-${name}` : name);
  return {
    set: (value: string, age: number) => `${full()}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${live() ? '; Secure' : ''}`,
    read: (req: Request) => (req.headers.get('cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(`${full()}=`))?.slice(full().length + 1),
  };
}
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
 * The limits count what was typed, so they give nothing away either, and neither does `long`, which says that the address has had its codes and the last email has the long one.
 * Call `sent` once the email is out.
 */
export interface Code { code: string | null; long: boolean; known: boolean; cookie: Record<string, string>; sent: () => Promise<unknown> }
export async function newCode(req: Request, side: Side, email: string, subject: string | null): Promise<Code> {
  const device = await known(req, side, subject), address = sha(email).slice(0, 32); let long = false;
  if (device) { await limit(`ask:${side}:d:${device}:${subject}`, 10, 3600); await limit(`ask-day:${side}:d:${device}:${subject}`, 12, 86_400); }
  // One less than allowed, because the long code is an email too.
  else { await limit(`ask:${side}:${who(req)}`, 5, 900); long = (await tally(`ask:${side}:a:${address}`, 3600)) >= HOUR || (await tally(`ask-day:${side}:a:${address}`, 86_400)) >= DAY[side]; }
  const browser = asker(side, req) ?? token(), answer = { long, known: !!device, cookie: { 'set-cookie': jar(`${side}-ask`).set(browser, (MINUTES + 5) * 60) }, sent: async () => {} };
  if (!subject) return { ...answer, code: null };
  // Over the limit for everybody together, nobody is told, because that would say who is a client. The email has the long code then.
  if (!device && (long || (side === 'gerz-portal' && (await tally('ask-day:gerz-portal:all', 86_400)) > part(0.2)) || !(await room('codes')))) return { ...answer, ...(await longCode(side, subject, address)) };
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  await q(`INSERT INTO sign_codes (side, subject, browser, hash, device, expires_at) VALUES ($1,$2,$3,$4,$5, now() + $6 * interval '1 minute')`, [side, subject, sha(browser), secret(side, subject, browser, code), !!device, MINUTES]);
  // The first email is sometimes slow, so the code before this one still works too.
  await q(`DELETE FROM sign_codes WHERE expires_at < now() OR (side = $1 AND subject = $2 AND browser = $3 AND id NOT IN (SELECT id FROM sign_codes WHERE side = $1 AND subject = $2 AND browser = $3 ORDER BY id DESC LIMIT ${OPEN}))`, [side, subject, sha(browser)]);
  return { ...answer, code };
}
/** The code for any browser. There is one per address, so asking again causes no second email. Its hours begin once its email is out. Until then it has only minutes: a failed email must not keep anybody waiting. */
async function longCode(side: Side, subject: string, address: string): Promise<Pick<Code, 'code' | 'sent'>> {
  const nothing = { code: null, sent: async () => {} };
  // Alex always gets one. What clients' codes may take leaves room for Alex's own emails.
  if (side === 'gerz-portal' && !(await room('long'))) { console.error('code not sent: too many for today'); return nothing; }
  const hours = (await room('long')) ? OPEN_FOR : 24; // Few emails left today: what is left belongs to Alex's own, so this one has to do.
  const code = Array.from({ length: LONG }, () => LETTERS[randomInt(LETTERS.length)]).join(''), at = sha(`long:${address}`);
  const id = await tx(async () => {
    await q(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`long:${side}:${address}`]);
    await q(`DELETE FROM sign_codes WHERE expires_at < now()`);
    if (await one(`SELECT 1 FROM sign_codes WHERE side = $1 AND subject = $2 AND browser = $3`, [side, subject, at])) return null;
    return (await one(`INSERT INTO sign_codes (side, subject, browser, hash, expires_at) VALUES ($1,$2,$3,$4, now() + $5 * interval '1 minute') RETURNING id`, [side, subject, at, secret(side, subject, 'long', code), MINUTES]))!.id;
  });
  return id === null ? nothing : { code: code.match(/.{4}/g)!.join('-'), sent: () => q(`UPDATE sign_codes SET expires_at = now() + $2 * interval '1 hour' WHERE id = $1`, [id, hours]) };
}
/** Throws unless this browser has an open code for this person and it is this one, or it is the long code. A code works once. */
export async function useCode(req: Request, side: Side, subject: string | null, typed: string): Promise<void> {
  const wrong = new Fail(401, "That code isn't right, or it has expired."), browser = asker(side, req), device = await known(req, side, subject), code = typed.replace(/\D/g, '');
  await limit(device ? `try:${side}:d:${device}` : `try:${side}:${who(req)}`, 10, 900);
  const long = typed.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (subject && long.length === LONG) { if (await one(`DELETE FROM sign_codes WHERE side = $1 AND subject = $2 AND hash = $3 AND expires_at > now() RETURNING 1 AS ok`, [side, subject, secret(side, subject, 'long', long)])) return; throw wrong; }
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
