import { agentReady } from './agent.js';
import { owners } from './auth.js';
import { one, q, type Row } from './db.js';
import { first, reply } from './letters.js';
import { keepId, mailbox, room, sendEmail } from './mail.js';
import { named } from './next.js';
import { usable } from './reach.js';
import { KNOWN, sorting } from './sort.js';
import { isEmail, sha, tally } from './util.js';
import { later } from './later.js';

/**
 * One short automatic answer to somebody new who wrote first, by email, WhatsApp or Instagram, so they know that somebody is there (the rehearsal of December 18, 2026, ALEX-WORDS #179).
 * The form has its own confirmation (mail.ts confirm). Only once per person, only after the spam check (sort.ts and the draft's own verdict, mind.ts), and never to:
 * somebody Alex knows or a client (KNOWN), a robot, a newsletter or a no-reply address (Auto-Submitted, Precedence, List-* headers, mail.ts receive), a sender that couldn't be verified
 * (an answer to a forged sender would go to somebody who never wrote), or anybody who asks for answers elsewhere. It answers only people who wrote first: Resend allows no cold email.
 * It is kept in the conversation as the site's (headers.robot and .ack): it never counts as Alex's answer, and the draft for them is still written.
 */
const FRESH = 60; // minutes: an answer that comes later than this would only look odd.
const A_DAY = () => Number(process.env.ACKS_A_DAY ?? 60);
/** Addresses nobody reads, or that send by themselves. Their answers would go nowhere, or start a loop. */
const NOBODY = /^(no-?reply|do-?not-?reply|donotreply|notifications?|notify|alerts?|mailer(-daemon)?|postmaster|bounces?|news(letter)?|info-?noreply|auto(-?reply)?)([+._-][^@]*)?@/i;
/** The same anywhere in the name: voice-noreply@google.com (Google Voice's voicemails and missed calls), account-noreply@, ...-donotreply@. */
const NOREPLY = /(^|[._+-])(no-?reply|do-?not-?reply|donotreply)([._+-]|@)/i;
const OURS = /@([\w-]+\.)*gerz\.dev$/i;
// A Google Voice text forwarded by email: an email reply to it goes out as a text from Alex's number, which Voice forbids for automatic messages.
const VOICE = /@txt\.voice\.google\.com$/i;

/** What they read. "We", no price, and the day Alex is back while the calendar says he is away. */
export const ackText = (name: string, back: string, email: boolean) => {
  const who = first(name), when = back ? `We're away for a few days and will write back on ${back}.` : "We'll get back to you within a day.";
  return email ? `${who ? `Hi ${who},` : 'Hi,'}\n\nGot it, thanks for writing to gerz.dev. ${when}\n\nThis is an automatic reply, so you know your message arrived. No need to answer it.`
    : `Hi${who ? ` ${who}` : ''}, thanks for your message! This is gerz.dev. ${when} (This is an automatic reply.)`; // Meta asks that an automated message says so.
};

/** Called after each run of the drafts (mind.ts autoDrafts), so the sort and the spam verdict come first. Gives the conversations it answered. A fault answers nobody and stops nothing. */
export async function acks(): Promise<number[]> {
  if (process.env.AUTO_ACK === 'off') return [];
  const drafts = process.env.AUTO_DRAFTS !== 'off' && agentReady();
  const rows = await q(`SELECT t.id::int, t.channel, t.person_id::int AS person, h.name, h.email, m.from_email, m.from_name, m.subject, m.message_id, m.warning, m.headers AS mh, m.created_at,
      EXISTS (SELECT 1 FROM drafts d WHERE d.thread_id = t.id AND d.created_at >= x.created_at) AS drafted, EXISTS (SELECT 1 FROM drafts d WHERE d.thread_id = t.id AND (d.used->>'spam')::boolean) AS spam,
      x.created_at < now() - interval '2 minutes' AS late
    FROM threads t JOIN people h ON h.id = t.person_id
    JOIN LATERAL (SELECT * FROM messages WHERE thread_id = t.id AND direction = 'in' ORDER BY created_at, id LIMIT 1) m ON true
    JOIN LATERAL (SELECT created_at FROM messages WHERE thread_id = t.id AND direction = 'in' ORDER BY created_at DESC, id DESC LIMIT 1) x ON true
    WHERE t.folder = 'inbox' AND t.channel IN ('email','whatsapp','instagram') AND m.created_at > now() - interval '${FRESH} minutes' AND (t.kind IS NOT NULL OR NOT $1) AND NOT ${KNOWN('h', 't')}
      AND NOT EXISTS (SELECT 1 FROM threads o WHERE o.person_id = h.id AND o.id <> t.id AND o.folder <> 'junk')
      AND NOT EXISTS (SELECT 1 FROM messages y JOIN threads o ON o.id = y.thread_id WHERE o.person_id = h.id AND y.direction = 'out')
    ORDER BY m.created_at LIMIT 10`, [sorting()]);
  const out: number[] = [];
  for (const r of rows) {
    // The spam verdict comes with the draft. Without one after two minutes (the model failed, or the day's drafts are used up), the rules and the sort alone decide.
    if (r.spam || (drafts && !r.drafted && !r.late)) continue;
    if (r.channel === 'email' && !mailable(r)) continue;
    // Once per person, also across instances and runs, and a day's share for all of them.
    if ((await tally(`ack:${r.person}`, 30 * 86_400)) > 1) continue;
    if (r.channel === 'email' && (await tally(`ack:${sha(mailbox(r.from_email))}`, 30 * 86_400)) > 1) continue;
    if ((await tally('ack:day', 86_400)) > A_DAY()) break;
    const back = await (await import('./platform.js')).backOn().then((d) => (d ? named(d) : ''), () => '');
    // Not the reason's words in the log: those name the address (reach.ts usable, Resend's answer).
    const sent = await (r.channel === 'email' ? byEmail(r, back) : byChat(r, back)).catch((e) => { console.error(`automatic answer not sent, conversation ${r.id}:`, (e as { status?: number }).status ?? (e as Error).name); return false; });
    if (sent) out.push(r.id);
  }
  return out;
}
/** Only a person's own email from an address that works, never what a machine or a list sent, and never Alex's own (ADMIN_EMAIL), when he passes something on from another mailbox. */
function mailable(r: Row): boolean {
  const h = r.mh ?? {}, from = String(r.from_email ?? '').toLowerCase();
  return isEmail(from) && from === String(r.email ?? '').toLowerCase() && !r.warning && h.auto !== true && h.auto !== 'true' && !('bulk' in h) && !('reply' in h) && !('other' in h) && !('robot' in h) && !NOBODY.test(from) && !NOREPLY.test(from) && !OURS.test(from) && !VOICE.test(from) && !owners().map(mailbox).includes(mailbox(from));
}
async function byEmail(r: Row, back: string): Promise<boolean> {
  await usable(r.from_email);
  if (!(await room('acks'))) return false; // Strangers' emails can come by the dozen: the day's emails for the form's confirmations and Alex's notices stay free.
  const text = ackText(r.from_name || r.name || '', back, true), mail = reply(text), bare = String(r.subject ?? '').replace(/^((re|fwd?|aw):\s*)+/i, '').trim(), subject = bare ? `Re: ${bare}` : 'We got your message';
  // RFC 3834: an automatic answer says so, so that their answering machine doesn't answer it. It answers their email, so it stays in the same conversation in their mailbox.
  const theirs = /^<[^<>\s]+>$/.test(r.message_id ?? '') ? r.message_id : null;
  const id = await sendEmail({ to: r.from_email, subject, text: mail.text, html: mail.html, headers: { 'Auto-Submitted': 'auto-replied', 'X-Auto-Response-Suppress': 'All', ...(theirs ? { 'In-Reply-To': theirs, References: theirs } : {}) }, key: `ack-${r.person}` });
  const m = await one(`INSERT INTO messages (thread_id, direction, from_name, from_email, to_email, subject, body, html, headers, status, delivery_id) VALUES ($1,'out','gerz.dev',$2,$3,$4,$5,$6,'{"robot":true,"ack":true}','sent',$7) RETURNING id`,
    [r.id, (process.env.EMAIL_FROM ?? 'alex@gerz.dev').match(/[^<\s]+@[^>\s]+/)?.[0] ?? 'alex@gerz.dev', r.from_email, subject, text, mail.html, id]);
  await later(keepId(Number(m!.id), id));
  return true;
}
/** Inside the 24 hours Meta allows, which their first message has just opened. */
async function byChat(r: Row, back: string): Promise<boolean> {
  const c = r.channel === 'whatsapp' ? (await import('./whatsapp.js')).WA : (await import('./instagram.js')).IG;
  if (!c.on()) return false;
  const to = await one(`SELECT * FROM contacts WHERE thread_id = $1 AND last_in_at > now() - interval '23 hours'`, [r.id]);
  if (!to || to.ours !== (await c.ours())) return false;
  const text = ackText(r.name && !/^(\+|Someone on )/.test(r.name) ? r.name : '', back, false);
  const m = (await one(`INSERT INTO messages (thread_id, direction, from_name, subject, body, headers, status) VALUES ($1,'out','gerz.dev',$2,$3,'{"robot":true,"ack":true}','sending') RETURNING id`, [r.id, r.channel === 'whatsapp' ? 'WhatsApp' : 'Instagram', text]))!;
  try {
    const id = await c.out(to, Number(m.id), { text });
    await q(`UPDATE messages SET status = CASE WHEN status = 'sending' THEN 'sent' ELSE status END, message_id = COALESCE(message_id, $2) WHERE id = $1`, [m.id, id ? `${c.mark}:${id}` : null]);
    return true;
  } catch (e) { await q(`UPDATE messages SET status = 'failed', error = $2 WHERE id = $1 AND status = 'sending'`, [m.id, (e as Error).message]); throw e; }
}
