import { owners } from './auth.js';
import { one, q } from './db.js';
import { MailFail, RESEND, sendEmail, type Outgoing } from './mail.js';
import { Fail, str } from './util.js';

/**
 * What became of the emails to people, and which addresses no longer get any.
 * Replies and confirmations are in `messages`. Everything else that goes to somebody (a proposal, an invitation, a code) is noted in `letters_sent`, so that Alex sees when it came back.
 */
export type Fate = 'sent' | 'late' | 'delivered' | 'failed' | 'bounced' | 'complained';
/** Resend's words for it. 'bounced' there always means for good; what is only full or busy is 'delivery_delayed'. 'suppressed': it came back before, so Resend didn't even try. */
const KNOWN: Record<string, Fate> = { delivered: 'delivered', opened: 'delivered', clicked: 'delivered', delivery_delayed: 'late', failed: 'failed', canceled: 'failed', bounced: 'bounced', suppressed: 'bounced', complained: 'complained' };
export const fateOf = (event: unknown): Fate => KNOWN[String(event ?? '').replace(/^email\./, '')] ?? 'sent';
const SAID: Partial<Record<Fate, string>> = { late: "Their mail service hasn't taken it yet. It is tried again by itself for a while.", failed: 'It could not be sent. Send it again.', bounced: 'It did not arrive. Check the address.', complained: 'They marked this email as spam.' };
/** News can come twice or in the wrong order, so each one only follows what can have been before it. */
const AFTER: Record<Fate, Fate[]> = { sent: [], late: ['sent'], delivered: ['sent', 'late'], failed: ['sent', 'late'], bounced: ['sent', 'late', 'delivered'], complained: ['sent', 'late', 'delivered'] };

/** Writes down what Resend says about one email. `soft`: the mailbox was only full or busy, so the address stays good. */
export async function became(delivery: string, state: Fate, soft = false, messageId: string | null = null) {
  const from = [...AFTER[state], ...(state === 'sent' ? [] : ['sending'])];
  if (messageId) await q(`UPDATE messages SET message_id = $2 WHERE delivery_id = $1 AND message_id IS NULL AND NOT EXISTS (SELECT 1 FROM messages WHERE message_id = $2)`, [delivery, messageId]);
  if (state === 'sent') return;
  const hit = (await one(`UPDATE messages SET status = $2, error = $3 WHERE delivery_id = $1 AND status = ANY($4) RETURNING to_email AS email`, [delivery, state, soft && state === 'bounced' ? 'Their mailbox was full or busy. Try again tomorrow.' : SAID[state] ?? null, from]))
    ?? (await one(`UPDATE letters_sent SET state = $2 WHERE delivery_id = $1 AND state = ANY($3) RETURNING email`, [delivery, state, from]));
  // Alex's own address is never shut: codes and notices have to go on.
  if (hit?.email && !owners().includes(hit.email) && ((state === 'bounced' && !soft) || state === 'complained')) await q(`UPDATE people SET mail_bad = $2, mail_bad_at = now() WHERE email = $1`, [hit.email, state]);
}
/** Throws if an address is known not to work. Resend would drop the email anyway, and every one that comes back makes the others look worse. */
export async function usable(to: string) {
  const p = await one(`SELECT mail_bad FROM people WHERE email = $1 AND mail_bad IS NOT NULL`, [to.toLowerCase()]);
  if (p) throw Object.assign(new MailFail(p.mail_bad === 'complained' ? `Not sent. They marked an email from you as spam, so nothing more goes to ${to}. Call or text them instead.` : `Not sent. Emails to ${to} come back. Correct the address on their page first.`, 409, true), { status: 409 });
}
/** An email to somebody that isn't part of a conversation. Its way can be followed afterwards. */
export async function sendTo(m: Outgoing): Promise<string> {
  await usable(m.to);
  const id = await sendEmail(m), what = /<login@/.test(m.from ?? '') ? CODE : m.subject;
  await q(`INSERT INTO letters_sent (delivery_id, person_id, email, what) SELECT $1, id, email, $3 FROM people WHERE email = $2 ON CONFLICT DO NOTHING`, [id, m.to.toLowerCase(), what]).catch((e) => console.error('not noted as sent:', e.message));
  return id;
}
const CODE = 'Your sign-in code';
/** After a correction: the old address stays with them. `was` is null for somebody who had none. */
export const renamed = (id: number, was: string | null, now: string) => q(`UPDATE people SET old_emails = array_remove(CASE WHEN $2::text IS NULL THEN old_emails ELSE array_append(array_remove(old_emails, $2), $2) END, $3) WHERE id = $1`, [id, was, now]);

/** For their page: whether emails reach them, and what lately got lost and wasn't sent again. */
export const unreached = (id: number) => q(`SELECT s.what, s.state, s.email, s.created_at FROM letters_sent s WHERE s.person_id = $1 AND s.state IN ('late','failed','bounced') AND s.what <> '${CODE}' AND s.created_at > now() - interval '14 days'
  AND NOT EXISTS (SELECT 1 FROM letters_sent n WHERE n.person_id = s.person_id AND n.what = s.what AND n.created_at > s.created_at) ORDER BY s.created_at DESC LIMIT 5`, [id]);
/**
 * Alex says that the address is right. Resend has a list of its own, shared with SpySocial, and drops every email to an address on it. So this one address, and nothing else, is taken off that list first.
 * If Resend refuses, because its key may only send, the address stays closed here too, and Alex can take it off by hand. `byHand`: that is done, so Resend isn't asked again.
 */
export async function again(id: number, byHand = false): Promise<{ ok: boolean; refused?: string }> {
  const p = await one(`SELECT email FROM people WHERE id = $1 AND mail_bad IS NOT NULL AND email IS NOT NULL`, [id]), key = process.env.RESEND_API_KEY;
  if (p && key && !byHand) {
    const r = await fetch(`${RESEND()}/suppressions/${encodeURIComponent(p.email)}`, { method: 'DELETE', headers: { authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(5000) }).catch(() => null);
    if (r && [400, 401, 403].includes(r.status)) return { ok: false, refused: str((await r.json().catch(() => null) as any)?.message, 160) || `Error ${r.status}` };
    if (!r || (!r.ok && r.status !== 404)) throw new Fail(502, `Resend didn't answer, so ${p.email} is still closed. Try again in a minute.`); // 404: it wasn't on the list.
  }
  if (p) await q(`UPDATE people SET mail_bad = NULL, mail_bad_at = NULL WHERE id = $1 AND email = $2`, [id, p.email]);
  return { ok: true };
}
