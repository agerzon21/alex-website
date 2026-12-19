import { chatName } from '../src/shared/chats.js';
import { GOOGLE_FORM } from '../src/shared/leadform.js';
import { keepClick, type Click } from './clicks.js';
import { full, NO_ROOM, one, q, tx, type Row } from './db.js';
import { still, toText } from './html.js';
import { later } from './later.js';
import { CAME, mailKind, VOICE, type Kind } from './sort.js';
import { named } from './next.js';
import { confirmation, cut, FIRST_SUBJECT, FIRST_SUBJECTS, moreWaiting, notice, reply, report, tame, wroteBack, type Letter } from './letters.js';
import { became, fateOf, renamed, sendTo, usable, type Fate } from './reach.js';
import { values, verified } from './sender.js';
import { MAY } from './door.js';
import { honest } from './shapes.js';
import { shownPhone } from '../src/shared/typed.js';
import { adSource } from './stats.js';
import { Fail, isEmail, limit, NO_EMAIL, parsed, same, sha, signedBySvix, str, tally } from './util.js';

const FROM = () => process.env.EMAIL_FROM ?? 'Alex Gerzon <alex@gerz.dev>';
/** For the log: Resend's message can quote an address, and nothing personal goes into the log. */
const hidden = (s: string) => s.replace(/[^\s<>"'`]+@[^\s<>"'`]+/g, '[address]');
export const RESEND = () => process.env.RESEND_URL ?? 'https://api.resend.com';
/** Codes and notices don't come from alex@gerz.dev: mail from an address to itself tends to end up in spam. */
const ROBOTS = /^(login|site)@gerz\.dev$/i;
export interface Outgoing { to: string; from?: string; subject: string; text: string; html: string; replyTo?: string; headers?: Record<string, string>; key?: string; /** Files that go along, such as an estimate's PDF: base64, as Resend takes them. */ attachments?: { filename: string; content: string }[]; /** Nobody pressed a button for it. Then answering machines leave it alone. Always so from login@ and site@. */ auto?: boolean }
/** `code` is Resend's answer (0: none at all). `refused` means it won't take this address, so asking for another one helps. */
export class MailFail extends Fail { constructor(message: string, public code: number, public refused = false) { super(code ? 502 : 504, message); } }
/** Resend calls many things a validation error, a bad key or sender too. Only a complaint about the recipient counts. */
const aboutThem = (code: number, message: string) => (code === 400 || code === 422) && /\bto\b[`'"]? field|recipient|address/i.test(message) && !/\bfrom\b|reply|api key|domain/i.test(message);
/**
 * How many emails may go out in a day, all together. Resend's free plan allows 100, and SpySocial uses the same account, so that is what we count on until we know more.
 * Emails that strangers can cause stop first, then those of clients. What is left belongs to Alex's own emails, to codes for browsers that were signed in before, and to one code a day for a new browser of Alex's: those never stop here.
 */
/** MAIL_A_DAY raises every share at once. */
const A_DAY = () => Math.max(20, Number(process.env.MAIL_A_DAY) || 100), UP_TO = { /** The automatic first answer to an email (ack.ts): it stops well before the form's share, so it never takes the confirmations and Alex's notices of new ideas. */ acks: 0.25, form: 0.4, clients: 0.55, codes: 0.6, /** One for each client, when strangers have used up the codes, see door.ts. */ long: 0.7 };
const today = () => `mail:${new Date().toISOString().slice(0, 10)}`; // Resend's day begins at midnight in UTC.
/** So many of a day's emails. */
export const part = (share: number) => Math.round(A_DAY() * share);
export const room = async (kind: keyof typeof UP_TO) => ((await one(`SELECT count FROM throttle WHERE key = $1 AND reset_at > now()`, [today()]))?.count ?? 0) < A_DAY() * UP_TO[kind];
export async function sendEmail(m: Outgoing): Promise<string> {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Fail(503, "Sending isn't connected yet: the Resend key is missing.");
  const headers = { ...m.headers, ...(m.auto || ROBOTS.test(address(m.from ?? '').email) ? { 'Auto-Submitted': 'auto-generated' } : {}) };
  const r = await fetch(`${RESEND()}/emails`, { method: 'POST', signal: AbortSignal.timeout(8000), headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json', ...(m.key ? { 'idempotency-key': m.key } : {}) }, body: JSON.stringify({ from: m.from ?? FROM(), to: [m.to], subject: m.subject.replace(/\s+/g, ' ').trim(), text: m.text, html: m.html, ...(m.replyTo ? { reply_to: m.replyTo } : {}), ...(m.attachments?.length ? { attachments: m.attachments } : {}), ...(Object.keys(headers).length ? { headers } : {}) }) }).catch(() => { throw new MailFail("The email service didn't answer in time. The email may still arrive, so check before you send it again.", 0); });
  const body: any = await r.json().catch(() => ({}));
  if (r.ok) await tally(today(), 2 * 86_400).catch(() => {});
  if (!r.ok || !body.id) throw new MailFail(`The email service said: ${str(body.message, 200) || r.status}`, r.status, aboutThem(r.status, str(body.message, 500)));
  return body.id;
}
/** Resend gives each email its own Message-ID. The client's reply will point at that one, so keep it. */
async function realId(id: string) {
  const r = await fetch(`${RESEND()}/emails/${id}`, { headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}` }, signal: AbortSignal.timeout(2500) }).catch(() => null);
  const b: any = r?.ok ? await r.json().catch(() => ({})) : {};
  return cleanId(b.message_id);
}
/** Sometimes that ID is only known a little later. Asks again a few times, after the answer is out. */
export async function keepId(message: number, delivery: string) {
  for (const pause of [0, 2000, 6000, 12_000, 20_000]) {
    await new Promise((ok) => setTimeout(ok, pause));
    const id = await realId(delivery);
    if (id) { await ownId(message, id); return; }
  }
}
/** The net below that: an answer came in that points at an email we don't know, so look up the IDs still missing. */
async function findIds() {
  const rows = await q(`SELECT id, delivery_id FROM messages WHERE direction = 'out' AND message_id IS NULL AND delivery_id IS NOT NULL AND status <> 'failed' AND created_at > now() - interval '30 days' ORDER BY created_at DESC LIMIT 20`);
  for (let i = 0; i < rows.length; i += 5) await Promise.all(rows.slice(i, i + 5).map(async (m) => { const id = await realId(m.delivery_id); if (id) await ownId(m.id, id); }));
  return rows.length > 0;
}
/**
 * Looks up what became of emails sent lately. Resend could report this by itself, but only for the whole account,
 * and that account also sends SpySocial's mail, whose addresses have no business here.
 */
export async function checkDeliveries() {
  if (!process.env.RESEND_API_KEY) return;
  await Promise.all((await q(`${OUT} WHERE x.state IN ('sent','late') AND x.at > now() - interval '4 days' ORDER BY x.at DESC LIMIT 5`)).map((m) => fate(m.delivery_id)));
}
const OUT = `SELECT * FROM (SELECT delivery_id, status AS state, created_at AS at FROM messages WHERE direction = 'out' AND delivery_id IS NOT NULL UNION ALL SELECT delivery_id, state, created_at FROM letters_sent) x`;
/** Somebody can mark an email as spam days after it arrived. The daily check asks about the newest of those once more, a few at a time, because Resend allows only a few questions a second. */
export async function checkComplaints() {
  if (!process.env.RESEND_API_KEY) return;
  const rows = await q(`${OUT} WHERE x.state = 'delivered' AND x.at > now() - interval '14 days' ORDER BY x.at DESC LIMIT 20`);
  for (let i = 0; i < rows.length; i += 4) { if (i) await new Promise((ok) => setTimeout(ok, 1000)); await Promise.all(rows.slice(i, i + 4).map((m) => fate(m.delivery_id))); }
}
async function fate(delivery: string): Promise<Fate> {
  const r = await fetch(`${RESEND()}/emails/${delivery}`, { headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}` }, signal: AbortSignal.timeout(2500) }).catch(() => null);
  const b: any = r?.ok ? await r.json().catch(() => ({})) : {}, state = fateOf(b.last_event);
  await became(delivery, state, false, cleanId(b.message_id));
  return state;
}
/** What the form tells the visitor about their confirmation. Only our own confirmations can be looked up. */
export async function confirmationStatus(id: string) {
  const m = /^[\w-]{6,80}$/.test(id) ? await one(`SELECT delivery_id, status FROM messages WHERE delivery_id = $1 AND headers ? 'robot' AND created_at > now() - interval '1 day'`, [id]) : undefined;
  if (!m) throw new Fail(404, 'Nothing here.');
  const now = /^(sent|late)$/.test(m.status) ? await fate(m.delivery_id) : m.status;
  return { status: /^(delivered|complained)$/.test(now) ? 'delivered' : /^(sent|late)$/.test(now) ? 'sending' : 'failed' };
}
/** Keeps the real Message-ID of an email we sent. Whoever got it can send us one under the same ID first; then ours stays without, or every later look for missing IDs would fail, and with it the email that asked for it. */
const ownId = (message: unknown, id: string) => q(`UPDATE messages SET message_id = $2 WHERE id = $1 AND message_id IS NULL AND NOT EXISTS (SELECT 1 FROM messages WHERE message_id = $2)`, [message, id]);
const cleanId = (v: unknown) => { v = Array.isArray(v) ? v[0] : v; if (String(v ?? '').length > 1000) return null; const m = String(v ?? '').match(/<[^<>\s]+>/); return m ? m[0] : typeof v === 'string' && /^\S+@\S+$/.test(v.trim()) ? `<${v.trim()}>` : null; };

/** Sent by a program: an answering machine, a bounce, a newsletter. */
const AUTO = `COALESCE(headers->>'auto', '') = 'true'`;
/** Until December 16, 2026, our own remarks stood in the client's text, and cut short in the subject. They are for Alex only. */
const REMARK = '(Sent from the small card: wants to know what it would cost.)';
const unremarked = (s: string) => { let n = REMARK.length; while (n && !s.endsWith(REMARK.slice(0, n))) n--; return s.slice(0, s.length - n).trimEnd().replace(/(^|: )No idea written yet\. Ask what they have in mind\.$/, ''); };
export async function sendReply(threadId: number, text: string, seen?: number) {
  // The conversation is held for a moment, so the same reply from two tabs is written down once. Sending comes after that.
  const { t, m, mail, subject, html, refs } = await tx(() => prepared(threadId, text));
  try {
    const id = await sendEmail({ to: t.email, subject, text: mail.text, html, key: `gerz-${m.id}`, headers: refs.length ? { 'In-Reply-To': refs.at(-1)!, References: refs.slice(-12).join(' ') } : undefined });
    const known = await realId(id);
    await q(`UPDATE messages SET status = 'sent', delivery_id = $2 WHERE id = $1`, [m.id, id]);
    if (known) await ownId(m.id, known); else await later(keepId(Number(m.id), id));
  } catch (e) {
    await q(`UPDATE messages SET status = 'failed', error = $2 WHERE id = $1`, [m.id, (e as Error).message]);
    throw e;
  }
  await wasAnswered(threadId, t.person, Math.min(seen ?? Infinity, Number(m.id)));
  return Number(m.id);
}
/** Whether they wrote after the message with this number. Asked while the conversation is held, so that one arriving right now counts too. */
export async function newer(threadId: number, seen: number): Promise<boolean> {
  await q(`SELECT 1 FROM threads WHERE id = $1 FOR UPDATE`, [threadId]);
  return !!(await one(`SELECT 1 FROM messages WHERE thread_id = $1 AND direction = 'in' AND id > $2 LIMIT 1`, [threadId, seen]));
}
/** After anything Alex sent, whichever way. `seen`: the last message Alex can have read. What came after it, while the answer was on its way, stays unread. */
export async function wasAnswered(threadId: number, person: number, seen?: number) {
  await tx(async () => { const more = seen !== undefined && (await newer(threadId, seen)); await q(`UPDATE threads SET last_at = now(), unread = unread AND $2, folder = 'inbox' WHERE id = $1`, [threadId, more]); });
  await q(`UPDATE people SET stage = 'talking' WHERE id = $1 AND stage = 'new'`, [person]);
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
async function prepared(threadId: number, text: string) {
  const t = await one(`SELECT t.*, p.email, p.id AS person FROM threads t JOIN people p ON p.id = t.person_id WHERE t.id = $1 FOR UPDATE OF t`, [threadId]);
  if (!t || chatName(t.channel)) throw new Fail(404, 'That conversation is gone.'); // A chat goes out in chat.ts.
  if (!t.email) throw new Fail(400, NO_EMAIL);
  await usable(t.email);
  const twin = await one(`SELECT 1 FROM messages WHERE thread_id = $1 AND direction = 'out' AND body = $2 AND status <> 'failed' AND created_at > now() - interval '15 minutes'`, [threadId, text]);
  if (twin) throw new Fail(409, 'You already sent exactly this a moment ago.');
  const ids = await q(`SELECT message_id FROM messages WHERE thread_id = $1 AND message_id LIKE '<%' AND NOT ${AUTO} ORDER BY created_at`, [threadId]);
  const found = await one(`SELECT * FROM messages WHERE thread_id = $1 AND direction = 'in' AND NOT ${AUTO} ORDER BY created_at DESC LIMIT 1`, [threadId]), said = unremarked(found?.body ?? '');
  // Anybody can type somebody else's address into the form, or forge a sender. What they wrote goes back under Alex's name, so without links.
  const loose = !!found && (!!found.warning || (t.channel === 'site' && !found.message_id)), last = !said ? undefined : loose ? { ...found, body: tame(said, 6000), from_name: tame(found.from_name ?? '', 80) } : { ...found, body: said };
  const topic = t.channel === 'site' ? tame(unremarked(t.subject)) : unremarked(t.subject);
  const refs = ids.map((r) => r.message_id), robot = await one(`SELECT subject FROM messages WHERE thread_id = $1 AND headers ? 'robot' ORDER BY headers ? 'ack', created_at LIMIT 1`, [threadId]);
  const before = robot ?? (await one(`SELECT 1 FROM messages WHERE thread_id = $1 AND status <> 'failed' AND (direction = 'out' OR message_id IS NOT NULL) LIMIT 1`, [threadId]));
  // Mail programs keep a conversation together by its subject too, so an answer to an idea repeats the one the confirmation had. "Re:" only when an email went before: without one it looks like a trick, to people and to spam filters.
  // Somebody with a page (portal.ts) finds this email under Messages there too, as Alex wrote it, and can answer it there (shapes.ts ON_PAGE): the email itself stays the only one.
  // Marked with their own number, so it shows to nobody else, also if the conversation ever moves. Never from Unrelated.
  const page = t.channel !== 'portal' && t.folder !== 'junk' && !!(await one(`SELECT 1 FROM people h WHERE h.id = $1 AND ${MAY}`, [t.person]));
  const subject = t.channel === 'portal' ? 'Alex answered your message' : t.channel === 'care' && !refs.length ? topic : robot ? `Re: ${FIRST_SUBJECTS.find((s) => s.toLowerCase() === String(robot.subject ?? '').toLowerCase()) ?? FIRST_SUBJECT}` : /^re:/i.test(topic) ? topic : before ? `Re: ${topic || 'your idea'}` : cap(topic || 'your idea'), mail = reply(text, last, t.channel === 'portal' || page), html = mail.html;
  // Saved first, so a message that fails to send is still here, marked as failed, and can be sent again.
  const m = (await one(`INSERT INTO messages (thread_id, direction, from_name, from_email, to_email, subject, body, html, in_reply_to, status, headers) VALUES ($1,'out','Alex Gerzon',$2,$3,$4,$5,$6,$7,'sending',$8) RETURNING id`, [threadId, FROM().match(/<(.+)>/)?.[1] ?? FROM(), t.email, subject, text, html, refs.at(-1) ?? null, JSON.stringify(page ? { portal: String(t.person) } : {})]))!;
  return { t, m, mail, subject, html, refs: refs as string[] };
}

/** When Resend is busy with other emails, it is asked again a little later. */
export async function patient(send: () => Promise<string>) {
  for (let i = 0; ; i++) {
    try { return await send(); }
    catch (e) { if (!(e instanceof MailFail) || e.code !== 429 || /quota/i.test(e.message) || i > 2) throw e; await new Promise((ok) => setTimeout(ok, 700 * (i + 1))); }
  }
}
/**
 * Notices to Alex, with a share a day for the public form, one for emails from people who aren't clients (`back`) and one for clients, so a flood from outside can't silence a client, and none uses up what sign-in codes need.
 * The last one says that more is waiting. Everything is saved either way. The address is the last of ADMIN_EMAIL, the mailbox itself, so a notice doesn't come back into this inbox through forwarding.
 */
const share = () => ({ form: part(0.15), back: part(0.1), clients: part(0.2), client: part(0.1) });
const WHOM = { form: 'the form on your website', back: 'people who wrote back', clients: 'your clients' };
export async function tellAlex(m: Letter, replyTo: string | undefined, from: 'form' | 'back' | 'clients' | 'always', client?: number): Promise<boolean> {
  const to = (process.env.ADMIN_EMAIL ?? 'alex@gerz.dev').split(',').at(-1)!.trim(), send = async (x: Letter, r?: string) => {
    const id = await patient(() => sendEmail({ ...x, to, from: 'gerz.dev <site@gerz.dev>', replyTo: r }));
    await q(`INSERT INTO settings VALUES ('notice', jsonb_build_object('id', $1::text, 'at', now())) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [id]).catch(() => {}); // So that the hourly check can ask what became of it.
    return id;
  };
  try {
    const SHARE = share();
    if (from !== 'always') {
      // No room for this one. Alex still hears once that something is waiting.
      if (!(await room(from === 'back' ? 'form' : from))) { console.error('notice not sent: the day\'s emails are nearly used up'); return (await tally(`notice:full:${from}`, 86_400)) === 1 && !!(await send(moreWaiting(WHOM[from]))); }
      const mine = client ? await tally(`notice:client:${client}`, 86_400) : 0;
      if (mine > SHARE.client + 1) return false;
      const n = mine > SHARE.client ? 0 : await tally(`notice:${from}`, 86_400);
      if (n > SHARE[from] + 1) return false;
      if (mine > SHARE.client || n > SHARE[from]) return !!(await send(moreWaiting(mine > SHARE.client ? 'one client' : WHOM[from])));
    }
    // An address Resend won't take can't be answered to either. Alex still has to hear about it.
    await send(m, replyTo).catch((e) => { if (replyTo && (e.code === 400 || e.code === 422)) return send(m); throw e; });
    return true;
  } catch (e) { console.error('notice not sent:', hidden((e as Error).message)); await tally(MISSED, 2 * 86_400).catch(() => {}); return false; }
}
/** An email to Alex didn't go out. The next check tries the email service at once, and names everybody who waits (watch.ts). */
export const MISSED = 'notice:missed';
/** What became of the last email to Alex, or null when there was none lately. An address that once marked one as spam gets nothing more from Resend, without any error. */
export async function lastNotice(): Promise<Fate | null> {
  const n = (await one(`SELECT value->>'id' AS id FROM settings WHERE key = 'notice' AND (value->>'at')::timestamptz > now() - interval '4 days'`))?.id;
  return n ? fate(n) : null;
}
/** A code is worth nothing if it comes late, so it is sent with patience. */
export const sendCodeMail = (m: Letter, to: string, /** Where an answer goes, such as "I can't sign in". */ replyTo?: string) => patient(() => sendTo({ ...m, to, replyTo, from: 'gerz.dev <login@gerz.dev>' }));
/** An email to a client about something that is already saved. Says whether it went out. */
export const tellClient = (email: string | null, m: Letter, /** Nobody pressed a button for it. */ auto = false) => (!email ? Promise.resolve(false) : sendTo({ ...m, to: email, auto })).then(() => !!email, (e) => { console.error('email to a client not sent:', e.message); return false; });

/* ---------- Receiving ---------- */
interface Incoming { /** The second copy without its files, see LOST. */ light?: boolean; /** How far this email was checked on its way here, see sender.ts. */ sure: boolean; proof: unknown; fromName: string; from: string; to: string; subject: string; text: string; html: string; headers: Record<string, unknown>; messageId: string | null; inReplyTo: string | null; references: string[]; date: Date; files: { name: string; type: string; cid: string | null; data: Buffer }[] }
const header = (h: Record<string, unknown>, name: string) => values(h, name).join(' ');
const address = (v: any): { name: string; email: string } => {
  if (Array.isArray(v)) v = v[0];
  if (v && typeof v === 'object') return { name: str(v.name, 200), email: str(v.email ?? v.address, 254).toLowerCase() };
  const s = str(v, 600), a = s.lastIndexOf('<'), z = a < 0 ? -1 : s.indexOf('>', a);
  return z < 0 ? { name: '', email: s.toLowerCase() } : { name: str(s.slice(0, a).replace(/"/g, ''), 200), email: str(s.slice(a + 1, z), 254).toLowerCase() };
};
/** Long enough for any real email, short enough for the database to search. */
const LONGEST = 100_000, words = (v: unknown, max = LONGEST) => str(String(v ?? ''), max);
/** So many files of one email are kept. Of the rest only the names, so that Alex knows to look in Gmail. */
const FILES = 15;
const ids = (h: Record<string, unknown>) => (header(h, 'references').match(/<[^<>\s]+>/g) ?? []).slice(-50);
/**
 * What the person wrote this time, for the list, search and the agent: without the older email below it. Some people answer under that or between its lines, which begin with ">", and that stays.
 * An email that somebody passes on stays whole. Where this is wrong, the admin offers the whole text.
 */
export const fresh = (text: string, subject = '') => {
  const l = text.split(/\r?\n/), filled = (i: number) => { while (i < l.length && !l[i].trim()) i++; return i; };
  /** Where the older email begins if its heading starts in this line, or 0. A heading has a date in it, or "From", "Date" and "Subject" together: people write "From: 5 pm" too. */
  const older = (i: number): number => {
    if (/^-{2,} ?original message ?-{2,}/i.test(l[i])) return i + 1;
    if (/^On /i.test(l[i])) for (let n = 1, s = l[i]; n <= 3 && s.length < 400; s += ` ${l[i + n++] ?? ''}`) if (/wrote:\s*$/i.test(s)) return /[\d@]/.test(s) ? i + n : 0;
    if (/^_{20,}\s*$/.test(l[i])) { const n = filled(i + 1); return n < l.length && /^\*?From:/i.test(l[n]) ? older(n) : 0; }
    if (/^\*?From:/i.test(l[i])) { const n = l.slice(i + 1, i + 7).join('\n'); return /^\*?(Sent|Date):/im.test(n) && /^\*?Subject:/im.test(n) ? i + 1 : 0; }
    return 0;
  };
  let end = l.length, from = l.length;
  if (!/^\s*(fwd?|wg|tr):/i.test(subject)) for (let i = 0; i < l.length; i++) {
    if (/^-{2,} ?forwarded message ?-{2,}|^Begin forwarded message:/i.test(l[i])) break;
    const n = older(i); if (!n) continue;
    end = i; if (/^>/.test(l[filled(n)] ?? '')) from = n; break;
  }
  return [...l.slice(0, end), ...l.slice(from)].filter((x) => !x.startsWith('>')).join('\n').replace(/\n{3,}/g, '\n\n').trim();
};

/**
 * Vercel takes 4.5 MB at once, so an email with a few photos never gets here: ImprovMX tries three times, gives up, and tells nobody. So it sends every email twice, the second time to the same address with "&attachments=false".
 * That copy fits, unless large pictures stand inside the text. Where only it arrives, the words are here, and Alex reads this. When the whole email comes too, earlier or later, it is one message with its files.
 */
export const LOST = 'Too large to come here whole. The files or pictures in it are in your Gmail.';
/** Whether something is missing without them. Without the note about its parts, better one remark too many. */
const hadFiles = (h: Record<string, unknown>, html: string) => { const t = header(h, 'content-type').trim(); return /\bcid:/i.test(html) || !/^(text\/|multipart\/alternative)/i.test(t); };
/** How long the whole email gets before Alex hears that it didn't come. */
const WHOLE_IN = () => Number(process.env.MAIL_WHOLE_IN) || 25_000;
export async function fromImprovmx(req: Request, body: string): Promise<Incoming> {
  const want = process.env.INBOX_TOKEN;
  if (!want || !same(new URL(req.url).searchParams.get('token') ?? '', want)) throw new Fail(401, 'Not allowed.');
  const p: any = parsed(body) ?? {}, h = p.headers && typeof p.headers === 'object' ? p.headers : {}, path = address(p['return-path']).email;
  const files = [...(p.inlines ?? []), ...(p.attachments ?? [])].filter((f: any) => f?.content || f?.name).map((f: any) => ({ name: str(f.name, 200) || 'file', type: str(f.type, 100) || 'application/octet-stream', cid: str(f.cid, 200).replace(/[<>]/g, '') || null, data: Buffer.from(String(f.content ?? ''), 'base64') }));
  const from = address(p.from);
  return { ...(new URL(req.url).searchParams.get('attachments') === 'false' ? { light: true } : {}), ...check(from.email, h, path, /(^|\.)improvmx\.com$/i), fromName: from.name, from: from.email, to: address(p.to).email, subject: str(p.subject, 500).replace(/\s+/g, ' '), text: words(p.text), html: words(p.html, 2_000_000), headers: h, messageId: cleanId(p['message-id'] ?? header(h, 'message-id')), inReplyTo: cleanId(header(h, 'in-reply-to')), references: ids(h), date: new Date(), files };
}
/** The notes themselves are kept too: they show why an email was trusted or not. */
const check = (from: string, h: Record<string, unknown>, path: string, service: RegExp) => ({ sure: verified(from, h, path, service), proof: { results: values(h, 'authentication-results').slice(0, 5).map((v) => str(v, 600)), spf: values(h, 'received-spf').slice(0, 5).map((v) => str(v, 600)), path } });
export async function fromResend(req: Request, body: string): Promise<Incoming | null> {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  if (!secret || !signedBySvix(req, body, secret)) throw new Fail(401, 'Not allowed.');
  const e: any = parsed(body), id = str(e.data?.email_id, 80);
  if (e.type !== 'email.received' && id) { await became(id, fateOf(e.type), /^(temporary|transient)$/i.test(str(e.data?.bounce?.type, 40))); return null; }
  if (e.type !== 'email.received' || !/^[\w-]+$/.test(id)) return null;
  const auth = { authorization: `Bearer ${process.env.RESEND_API_KEY}` };
  // Without a good answer this fails as a whole, and Resend rings again. Otherwise the email would be gone.
  const get = async (path: string) => { const r = await fetch(`${RESEND()}/emails/receiving/${id}${path}`, { headers: auth, signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error(`the email service gave ${r.status} for an email`); return parsed(await r.text()); };
  const full: any = await get(''), list: any = await get('/attachments');
  const files = [];
  for (const [i, f] of (list.data ?? []).entries()) { const r = i < FILES ? await fetch(f.download_url, { signal: AbortSignal.timeout(15_000) }).catch(() => null) : null; files.push({ name: str(f.filename, 200) || 'file', type: str(f.content_type, 100), cid: str(f.content_id, 200).replace(/[<>]/g, '') || null, data: r?.ok ? Buffer.from(await r.arrayBuffer()) : Buffer.alloc(0) }); }
  const from = address(full.from), h = full.headers ?? {};
  return { ...check(from.email, h, address(header(h, 'return-path')).email, /(^|\.)(amazonses|amazonaws|resend)\.com$/i), fromName: from.name, from: from.email, to: address(full.to).email, subject: str(full.subject, 500).replace(/\s+/g, ' '), text: words(full.text), html: words(full.html, 2_000_000), headers: h, messageId: cleanId(full.message_id ?? header(h, 'message-id')), inReplyTo: cleanId(header(h, 'in-reply-to')), references: ids(h), date: new Date(), files };
}

/** Finds or adds somebody, also by an address they had before. A missing name is only filled in when it is certain that they wrote it themselves. */
const person = async (email: string, name: string, sure: boolean) => (await one(`SELECT * FROM people p WHERE $1 = ANY(old_emails) AND NOT EXISTS (SELECT 1 FROM people WHERE email = $1) ORDER BY id DESC LIMIT 1`, [email])) ?? (await one(`INSERT INTO people (email, name) VALUES ($1, $2) ON CONFLICT (email) DO UPDATE SET name = CASE WHEN $3 THEN COALESCE(NULLIF(people.name, ''), EXCLUDED.name) ELSE people.name END RETURNING *`, [email, name || null, sure]))!;
/** Without a link to one of our emails: the same sender and the same subject, or else a new conversation. Never a portal conversation: anybody can write any sender and any subject, and clients see those. And never a chat: an answer there would go to WhatsApp or Instagram. */
async function ownThread(p: Row, subject: string, kind: Kind | null): Promise<Row> {
  const bare = subject.replace(/^((re|fwd?|aw):\s*)+/i, '').trim();
  return (FIRST_SUBJECTS.some((s) => s.toLowerCase() === bare.toLowerCase()) ? await one(`SELECT id FROM threads WHERE person_id = $1 AND channel = 'site' ORDER BY last_at DESC LIMIT 1`, [p.id]) : undefined)
    ?? (/^re:/i.test(subject) ? await one(`SELECT id FROM threads WHERE person_id = $1 AND channel NOT IN ('portal','whatsapp','instagram') AND lower(regexp_replace(subject, '^((re|fwd?):\\s*)+', '', 'i')) = lower($2) ORDER BY last_at DESC LIMIT 1`, [p.id, bare]) : undefined)
    ?? (await one(`INSERT INTO threads (person_id, subject, folder, kind) VALUES ($1, $2, $3, $4) RETURNING id`, [p.id, bare || '(no subject)', kind ? 'junk' : 'inbox', kind]))!;
}
/** Addresses that nobody reads. */
const NOBODY = /^(no-?reply|do-?not-?reply|notifications?)@/i;
export async function receive(m: Incoming): Promise<number | undefined> {
  if (ROBOTS.test(m.from)) return;
  const own = `local-${sha(m.from + m.subject + m.text + m.html)}`, text = (m.text || words(toText(m.html))).replace(/\r\n/g, '\n'), was = m.messageId ? await one(`SELECT direction, from_email, headers->>'text' AS text, headers ? 'cut' AS cut FROM messages WHERE message_id = $1`, [m.messageId]) : undefined;
  // Some printers and shops give every email the same ID. Only the same words from the same sender are the same email. Of a long one, perhaps only the beginning was kept.
  const kept = (was?.text ?? text).replace(/\r\n/g, '\n'), id = !m.messageId || (was?.direction === 'in' && (was.from_email !== m.from || (was.cut ? !text.startsWith(kept) : kept !== text))) ? own : m.messageId;
  const here = await one(`SELECT id FROM messages WHERE message_id = $1`, [id]);
  if (here) { if (!m.light) await filled(here.id, m); return; }
  const h = (n: string) => header(m.headers, n);
  const refs = [m.inReplyTo, ...m.references].filter(Boolean), answered = () => one(`SELECT m.thread_id AS id, p.email FROM messages m JOIN threads t ON t.id = m.thread_id JOIN people p ON p.id = t.person_id WHERE m.message_id = ANY($1) AND (t.channel <> 'portal' OR m.direction = 'out') ORDER BY m.created_at DESC LIMIT 1`, [refs]);
  // Same conversation if it answers one of our messages, even from another address. That address is then no new person, and neither is a robot's.
  const known = refs.length ? (await answered()) ?? ((await findIds()) ? await answered() : undefined) : undefined;
  // Where they want the answer, if that is another mailbox, as with forms and shared addresses. Alex's answer still goes to the sender, because a forged email would name the forger here; the admin shows both.
  const wish = address(h('reply-to')).email, elsewhere = isEmail(wish) && mailbox(wish) !== mailbox(m.from) ? wish : '';
  // What Google Voice passes on from Alex's number (sort.ts VOICE) is a person who texted or called, whatever headers Google puts on it.
  const voice = VOICE.test(m.from), robot = !voice && (/auto-(replied|generated)/i.test(h('auto-submitted')) || !!h('x-autoreply') || !!h('x-autorespond') || /^(mailer-daemon|postmaster)@/i.test(m.from)), mass = !voice && (/bulk|list|junk/i.test(h('precedence')) || !!h('list-unsubscribe'));
  // Customers' mail can look like a newsletter too: their company sends it through a list or a program, or a service such as Yelp passes it on with a Reply-To. So only a stranger's counts as one.
  const friend = !!known || !!(await one(`SELECT 1 FROM people p WHERE (p.email = $1 OR $1 = ANY(p.old_emails)) AND (p.by_hand OR EXISTS (SELECT 1 FROM threads WHERE person_id = p.id AND folder <> 'junk') OR EXISTS (SELECT 1 FROM projects WHERE person_id = p.id))`, [m.from]));
  const listy = mass || (NOBODY.test(m.from) && !(elsewhere && !NOBODY.test(elsewhere))), bulk = !robot && listy && !friend, auto = robot || bulk;
  // Only a person's own words bring back what the assistant moved to Spam. An answer to the spam itself counts as known above, so a follow-up from a mailing tool (List-Unsubscribe, Precedence: bulk, a no-reply sender) would pass for a friend's: it stays where it is.
  const wrote = !robot && !listy;
  // Where a new conversation goes (sort.ts): Unrelated and its kind, or the inbox. Somebody known stays in the inbox, unless it is Alex himself. An answer to one of ours always continues where it is.
  const kind = known ? null : (await mailKind({ channel: 'email', from: m.from, name: m.fromName, subject: m.subject, mass, robot, elsewhere }, friend)) ?? (auto ? (robot ? 'other' : 'spam') : null);
  const nameless = !isEmail(m.from), warning = nameless ? "The sender's address can't be used, so you can't answer from here. Look at this email in your Gmail." : m.sure ? null : "This sender couldn't be verified. Be careful with links and payment requests.", whole = await fits(m), most = await longest(m, text), cut = text.length > most;
  const note = [elsewhere && `They ask for answers at ${elsewhere}.`, (cut || text.length >= LONGEST - 1) && 'This email is so long that only its beginning is kept here. All of it is in your Gmail.'].filter(Boolean).join(' ');
  // All of it or nothing. If the database fails halfway, ImprovMX sends the email again, and then it has to arrive as if for the first time.
  const at = await tx(async () => {
    let who: Row | undefined; // Whose it is, when it starts or continues a conversation by its sender.
    const t = known ?? (await ownThread(who = nameless ? (await one(`INSERT INTO people (name) VALUES ($1) RETURNING *`, [str(m.fromName || m.from, 100) || 'Somebody without an address']))! : await person(m.from, m.fromName, m.sure), m.subject, kind)), theirs = known?.email ?? who?.email;
    if (known?.email === m.from) await person(m.from, m.fromName, m.sure);
    const row = await one(`INSERT INTO messages (thread_id, direction, from_name, from_email, to_email, subject, body, html, headers, message_id, in_reply_to, warning, created_at) VALUES ($1,'in',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) ON CONFLICT (message_id) DO NOTHING RETURNING id`, [t.id, m.fromName, m.from, m.to, m.subject, words(fresh(text, m.subject) || text, most), (whole && m.html) || null, JSON.stringify({ text: words(text, most), ...(cut ? { cut } : {}), auto, ...(bulk ? { bulk } : {}), proof: m.proof, ...(elsewhere ? { reply: elsewhere } : {}), ...(note ? { note } : {}), ...((known || theirs) && theirs !== m.from ? { other: true } : {}), ...(m.light ? { light: hadFiles(m.headers, m.html) } : {}) }), id, m.inReplyTo, warning, m.date]);
    if (!row) throw new Twice();
    if (m.sure) await q(`UPDATE people SET mail_bad = NULL, mail_bad_at = NULL WHERE email = $1 AND mail_bad = 'bounced'`, [m.from]); // They write from it, so it works.
    await attach(row.id, m, whole);
    await q(`UPDATE threads SET ${CAME(wrote)} WHERE id = $1` /* Done, and the assistant's own Spam, come back to the inbox (sort.ts). */, [t.id]);
    return { thread: Number(t.id), message: Number(row.id) };
  }).catch((e) => { if (e instanceof Twice) return undefined; throw e; });
  if (!at) return receive(m); // Another one under this ID was written down at the same moment. Now it is there, and it shows whether it is the same email.
  const said = fresh(text, m.subject) || text, files = m.files.filter((f) => !f.cid).length;
  if (at && !auto) await later(m.light && hadFiles(m.headers, m.html) ? half(at, m, said, warning) : heard(at, m, said, files, warning), 4000);
  // The code a link from the site put in the subject (src/site/track.ts): somebody new gets the visit it came from, as from the form, so their Details and the inbox name the ad too.
  const code = at && !auto ? `${m.subject} ${text}`.match(/\(ref ([A-Z2-7]{8})\)/)?.[1]?.toLowerCase() : undefined;
  if (code) await q(`UPDATE people h SET visit_id = v.id FROM (SELECT id FROM visits WHERE left(id, 8) = $2 OR (id LIKE 'early%' AND substr(id, 6, 8) = $2) ORDER BY started_at DESC LIMIT 1) v
    WHERE h.id = (SELECT person_id FROM threads WHERE id = $1) AND h.visit_id IS NULL AND NOT h.by_hand AND NOT EXISTS (SELECT 1 FROM projects WHERE person_id = h.id)`, [at!.thread, code]);
  return at?.thread;
}
const attach = async (message: unknown, m: Incoming, whole: boolean) => { for (const [i, f] of m.files.slice(0, 100).entries()) await q(`INSERT INTO attachments (message_id, name, type, size, cid, data) VALUES ($1,$2,$3,$4,$5,$6)`, [message, honest(f.name), f.type, f.data.length, f.cid, i < FILES && whole && f.data.length && f.data.length <= 4_000_000 ? f.data : null]); };
/** The whole email, after its copy without files: the files go where they belong. ImprovMX may leave pictures inside the text in that copy, so those are replaced, not added. A copy that nobody could verify adds nothing to an email that was verified: whoever got that email too knows its ID and its words. */
async function filled(message: unknown, m: Incoming) {
  const whole = await fits(m);
  await tx(async () => { if (await one(`UPDATE messages SET headers = headers - 'light', html = COALESCE($2, html) WHERE id = $1 AND headers ? 'light' AND (warning IS NOT NULL OR $3) RETURNING id`, [message, (whole && m.html) || null, m.sure])) { await q(`DELETE FROM attachments WHERE message_id = $1`, [message]); await attach(message, m, whole); } });
}
/** Only the copy without files is here so far. Alex hears about it once it is clear whether the rest comes. */
async function half(at: { thread: number; message: number }, m: Incoming, text: string, warning: string | null) {
  await new Promise((ok) => setTimeout(ok, WHOLE_IN()));
  const r = await one(`SELECT headers->>'light' = 'true' AS light, (SELECT count(*)::int FROM attachments WHERE message_id = m.id AND cid IS NULL) AS files FROM messages m WHERE id = $1`, [at.message]);
  if (r) await heard(at, m, r.light ? `${text}\n\n(${LOST})`.trim() : text, r.files, warning);
}
/**
 * Somebody who already got an email from here wrote again. Their email is in Alex's mailbox too, but only this notice leads to the conversation. Strangers are just listed in the inbox.
 * Anybody gets an email from here by using the form, and anybody can write a client's address as the sender. So only a verified email from a client counts as theirs.
 */
async function heard(at: { thread: number; message: number }, m: Incoming, text: string, files: number, warning: string | null) {
  if ((process.env.ADMIN_EMAIL ?? 'alex@gerz.dev').toLowerCase().split(',').some((x) => x.trim() === m.from)) return;
  const p = await one(`SELECT h.id::int, h.name, $3 AND h.email = $4 AND (EXISTS (SELECT 1 FROM projects WHERE person_id = h.id) OR EXISTS (SELECT 1 FROM proposals WHERE person_id = h.id AND status <> 'draft')) AS client
    FROM threads t JOIN people h ON h.id = t.person_id WHERE t.id = $1 AND t.folder <> 'junk' AND EXISTS (SELECT 1 FROM messages x JOIN threads o ON o.id = x.thread_id WHERE o.person_id = h.id AND x.direction = 'out' AND x.status <> 'failed' AND x.id < $2)`, [at.thread, at.message, m.sure, m.from]);
  if (p) await tellAlex(wroteBack({ name: p.name ?? m.fromName, email: m.from, text, files, warning, url: `https://www.gerz.dev/admin#${at.thread}` }), m.from, p.client ? 'clients' : 'back', p.client ? p.id : undefined);
}
/**
 * Anybody can send emails, and a full database stops the whole site. So strangers get this many bytes a day for files and layout. After that only their words are kept, and the rest is in Gmail.
 * Clients are never cut short, as long as it is certain that the email is theirs and the database isn't nearly full.
 */
const STRANGERS = 60_000_000;
const client = async (m: Incoming) => m.sure && !!(await one(`SELECT 1 FROM people h JOIN projects p ON p.person_id = h.id WHERE h.email = $1 LIMIT 1`, [m.from]));
async function fits(m: Incoming): Promise<boolean> {
  if ((await full()).percent >= NO_ROOM) return false;
  if (await client(m)) return true;
  return spare(m.html.length + m.files.reduce((t, f) => t + f.data.length, 0));
}
/**
 * Words have a share a day too, or somebody could fill the database with long emails and nothing else. No email is ever refused, and none is cut that has up to `PAGE` letters, about two pages, until strangers sent 20 MB in a day.
 * Longer ones stay whole until this sender has used 1 MB or all strangers 5 MB, far more than a busy day brings. Then their beginning is kept, and Alex reads that the rest is in Gmail. A client's email stays whole.
 */
const PAGE = 4000;
async function longest(m: Incoming, text: string): Promise<number> {
  if (text.length <= 500 || (await client(m))) return LONGEST;
  // What it takes on the disk, read without opening the texts.
  const r = (await one(`SELECT COALESCE(sum(size), 0)::float8 AS all, COALESCE(sum(size) FILTER (WHERE from_email = $1), 0)::float8 AS mine FROM (SELECT m.from_email, pg_column_size(m.body) + pg_column_size(m.headers) AS size FROM messages m
    WHERE m.direction = 'in' AND m.created_at > now() - interval '1 day' AND NOT (m.warning IS NULL AND EXISTS (SELECT 1 FROM people h JOIN projects p ON p.person_id = h.id WHERE h.email = m.from_email))) x`, [m.from]))!;
  return r.all > 20_000_000 ? 500 : r.all > 5_000_000 || r.mine > 1_000_000 || (await full()).percent >= NO_ROOM ? PAGE : LONGEST;
}
/** Whether the day's share still has room for so many bytes. Files from chats count too. */
export async function spare(bytes: number): Promise<boolean> {
  const r = await one(`SELECT (SELECT COALESCE(sum(octet_length(html)), 0) FROM messages WHERE direction = 'in' AND created_at > now() - interval '1 day') + (SELECT COALESCE(sum(octet_length(a.data)), 0) FROM attachments a JOIN messages m ON m.id = a.message_id WHERE m.created_at > now() - interval '1 day') AS n`);
  return Number(r!.n) + bytes <= STRANGERS;
}
/** The same email arrived twice at the same moment. The second one leaves nothing behind. */
class Twice extends Error {}
/** What the address of the visit said: utm_source, and which kind of click number it had. */
interface Came { source: string; click: string }
/** A lead from the form inside a Google ad (leadform.ts). `id` is a hash of Google's lead_id, `click` Google's number of the click, kept beside it and never in Google's list (clicks.ts). */
export interface FromGoogle { id: string; campaignId: string; click: string; test: boolean }
/**
 * Marks the visit an idea came from, and gives it back to the ad that paid for it. Three ways it would get lost otherwise: the note about the visit never arrived
 * (a blocker, a bad connection), or the visitor clicked an ad, left, and came back by themselves up to 90 days later, as long as their browser kept its number.
 */
async function fromAd(visit: string, campaign: string, came: Came) {
  if (campaign) await q(`INSERT INTO visits (id, landing, source, medium, campaign, ad) VALUES ($1, '/build', $3, 'cpc', $2, true) ON CONFLICT (id) DO NOTHING`, [visit, campaign, adSource('', came.source, came.click)]);
  // Pages other than the ones for ads (/, /yours, /seo) send no campaign. Google's, Microsoft's or Reddit's click number alone still says which ad place it was (the rehearsal of December 18, 2026).
  else if (['gclid', 'msclkid', 'rdt_cid'].includes(came.click)) await q(`INSERT INTO visits (id, landing, source, medium, ad) VALUES ($1, '/', $2, 'cpc', true) ON CONFLICT (id) DO NOTHING`, [visit, adSource('', came.source, came.click)]);
  else await q(`INSERT INTO visits (id, source) VALUES ($1, '?') ON CONFLICT (id) DO NOTHING`, [visit]);
  await q(`UPDATE visits SET lead = true, form_started = true WHERE id = $1`, [visit]);
  await q(`UPDATE visits v SET source = a.source, medium = a.medium, campaign = a.campaign, term = a.term, ad = true
    FROM (SELECT b.source, b.medium, b.campaign, b.term FROM visits b JOIN visits me ON me.id = $1 AND b.visitor_id = me.visitor_id AND b.started_at <= me.started_at AND b.started_at > me.started_at - interval '90 days'
      WHERE COALESCE(b.clicked, b.ad) AND b.campaign IS NOT NULL ORDER BY b.started_at DESC LIMIT 1) a WHERE v.id = $1 AND NOT v.ad AND v.campaign IS NULL`, [visit]);
}
/**
 * An idea sent from the website. It is saved first; then Alex gets a notice and the client a confirmation.
 * Neither email can make the form fail. `said` is what the client typed and nothing else, because they get it back. `note` is our own remark:
 * it is kept beside the message and only ever shown to Alex. `refused` says that the address itself can't be right.
 */
export async function lead(o: { name: string; email: string; said: string; note: string; /** The same for every try of one idea. */ key: string; /** What the page for ads says, in case the visit wasn't counted. */ campaign: string; came: Came; /** The ad click at Google, for clicks.ts. */ click: Click | null; phone: string; visit: string | null; /** The first try, whose confirmation came back: they pressed "Correct the address". */ was?: { key: string; email: string }; /** Looks like a robot: it goes to Junk, and nobody gets an email because of it but Alex, once a day. */ trap?: boolean; /** From the form inside a Google ad. Then the email may be empty, when the form only asked for a phone number. */ google?: FromGoogle; /** From the short form on the page for ads, whose button says "Book your free consultation" (letters.ts confirmation). */ book?: boolean;
  /** A free website review (review.ts): the subject of the conversation. They get the review by email instead of the usual confirmation. */ review?: string;
  /** A free call booked at gerz.dev/call (booking.ts): the subject of the conversation. They get the booking's own email instead of the usual confirmation, and push.ts tells about the booking, not the message. */ booked?: string }): Promise<{ mail: string | null; refused: boolean; /** The day Alex is back, while the calendar says they are away. The page says it instead of 24 hours. */ back?: string; /** Only for a review or a booking: the conversation it is in. */ thread?: number; /** Only for a booking: whose it is. */ person?: number }> {
  const key = o.key && sha(`${o.email}:${o.key}`).slice(0, 40), made = await saved(o, key);
  const day = o.trap ? null : await (await import('./platform.js')).backOn().catch(() => null), back = day ? named(day) : '', away = back ? { back } : {};
  // Already here. The page only wants to know which email to follow, if it went out.
  if (!made) return { mail: (await one(`SELECT c.delivery_id FROM messages m JOIN messages c ON c.thread_id = m.thread_id AND c.headers ? 'robot' WHERE m.headers->>'key' = $1 AND m.from_email = $2 ORDER BY c.id DESC LIMIT 1`, [key, o.email]))?.delivery_id ?? null, refused: false, ...away };
  const { t, warning, fixed, person } = made;
  // A number typed here that is exactly the one of a new WhatsApp chat: the chat joins this person (same.ts autoJoin). Not for an address anyone could have typed.
  if (o.phone && !warning && !o.trap && !o.google?.test) await (await import('./same.js')).autoJoin(person);
  if (o.trap) {
    if ((await tally('notice:trap', 86_400)) === 1) await tellAlex(report('An idea is in Junk', [{ title: 'An idea is in Junk.', lines: [[tame(o.name, 100) || o.email, tame(o.said, 1000)], ['', o.note], ['', 'You hear about this at most once a day. The others are only in Junk.']] }]), undefined, 'always');
    return { mail: null, refused: false };
  }
  if (o.google?.test) return { mail: null, refused: false }; // Google's "Send test data": it waits in Junk, and nobody gets an email.
  const from = o.visit ? await one(`SELECT campaign, COALESCE(term, '') AS term FROM visits WHERE id = $1 AND ad AND campaign IS NOT NULL`, [o.visit]).catch(() => undefined) : undefined, by = String(from?.campaign ?? o.campaign), ad = by ? { campaign: by.replace(/-/g, ' '), term: String(from?.term ?? '') } : undefined;
  const mail = notice({ name: o.name || (o.email ? '' : o.phone), email: o.email, phone: o.phone, said: o.said, ad, idea: [o.said, o.note && `(${o.note})`, warning && `(${warning})`, fixed && '(They corrected their address. This is the right one.)'].filter(Boolean).join('\n\n'), url: `https://www.gerz.dev/admin#${t.id}`, profile: person ? `https://www.gerz.dev/admin#client/${person}` : '', got: o.booked ? 'booked' : o.review ? 'review' : undefined });
  if (o.review || o.booked) { await tellAlex(mail, o.email || undefined, 'form'); return { mail: null, refused: false, ...away, thread: Number(t.id), person }; }
  const [, sent] = await Promise.all([
    tellAlex(mail, o.email || undefined, 'form'),
    (o.email ? confirm(Number(t.id), o, back) : Promise.resolve(null)).then((id) => ({ mail: id, refused: false }), (e) => { console.error('confirmation not sent:', hidden(String(e.message))); return { mail: null, refused: e instanceof MailFail && e.refused }; }),
  ]);
  return { ...sent, ...away };
}
/** Writes the idea down, all of it or nothing. Null: it is here already. */
const saved = (o: Parameters<typeof lead>[0], key: string) => tx(async () => {
  // When no answer came, the page sends the idea again. The second try waits here until the first is written down, and then finds it.
  if (key) { await q(`SELECT pg_advisory_xact_lock(hashtext($1))`, [key]); if (await one(`SELECT 1 FROM messages WHERE headers->>'key' = $1 AND from_email = $2 AND created_at > now() - interval '2 days'`, [key, o.email])) return null; }
  // Google sends a lead again when it heard no answer. Its number says whether it is here already, also after Alex deleted it.
  const g = o.google;
  if (g) {
    await q(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`google:${g.id}`]); if (await one(`SELECT 1 FROM google_leads WHERE id = $1`, [g.id])) return null;
    if (o.visit) await q(`INSERT INTO visits (id, landing, source, medium, campaign, ad, clicked, ad_from, ad_source) VALUES ($1, $3, 'Google', 'cpc', NULLIF($2, ''), true, true, $2, 'Google') ON CONFLICT (id) DO NOTHING`, [o.visit, o.campaign, GOOGLE_FORM]);
  }
  const same = o.was && !o.trap ? await corrected(o, o.was, key) : null; if (same) return same;
  // Anyone can type a client's address into the form. So it never adds to or replaces what is known about them, and Alex is told.
  const busy = !!o.email && !!(await one(`SELECT 1 FROM people p WHERE (p.email = $1 OR $1 = ANY(p.old_emails)) AND (p.by_hand OR p.invited_at IS NOT NULL OR EXISTS (SELECT 1 FROM threads WHERE person_id = p.id) OR EXISTS (SELECT 1 FROM projects WHERE person_id = p.id) OR EXISTS (SELECT 1 FROM proposals WHERE person_id = p.id))`, [o.email]));
  // Without an address (a lead from Google that only asked for a phone number) it is always somebody new: anyone can type anyone's number.
  const p = o.email ? await person(o.email, o.name, !busy) : (await one(`INSERT INTO people (name) VALUES ($1) RETURNING *`, [o.name || null]))!, warning = busy ? `Sent through ${g ? 'the form in a Google ad' : 'the public form'}. Anyone can type this address there.` : null, note = [o.note, busy && o.phone && shownPhone(p.phone) !== shownPhone(o.phone) ? `Phone typed into the form: ${shownPhone(o.phone)}` : '', o.campaign && !(o.visit && (await one(`SELECT 1 FROM visits WHERE id = $1`, [o.visit]))) ? `From the page for ads: ${o.campaign.replace(/-/g, ' ')}.` : ''].filter(Boolean).join(' ');
  if (o.phone && !busy) await q(`UPDATE people SET phone = $2 WHERE id = $1 AND COALESCE(phone, '') = ''`, [p.id, o.phone]);
  if (o.visit && !o.trap) { if (!busy) await q(`UPDATE people SET visit_id = COALESCE(visit_id, $2) WHERE id = $1`, [p.id, o.visit]); await fromAd(o.visit, o.campaign, o.came); }
  const t = (await one(`INSERT INTO threads (person_id, subject, channel, folder, kind) VALUES ($1, $2, 'site', $3, $4) RETURNING id`, [p.id, o.review ? cut(o.review, 100) : o.booked ? cut(o.booked, 100) : o.said ? `Your idea: ${cut(o.said.replace(/\s+/g, ' '), 60)}` : 'Your idea', o.trap || g?.test ? 'junk' : 'inbox', o.trap ? 'spam' : g?.test ? 'other' : null]))!;
  if (o.click) await keepClick(t.id, o.click);
  if (g) await q(`INSERT INTO google_leads (id, thread_id, campaign_id, click, test) VALUES ($1, $2, $3, NULLIF($4, ''), $5)`, [g.id, t.id, g.campaignId, g.click, g.test]);
  await q(`INSERT INTO messages (thread_id, direction, from_name, from_email, subject, body, headers, warning) VALUES ($1,'in',$2,$3,'From your website',$4,$5,$6)`, [t.id, o.name || null, o.email || null, o.said, JSON.stringify({ ...(note ? { note } : {}), ...(key ? { key } : {}), ...(o.booked ? { booked: true } : {}) }), warning]);
  return { t, warning, fixed: '', person: Number(p.id) };
});
class Back extends Error {}
/** Writes a made-up idea exactly as a real one, with a click and a visit, and takes all of it back before anybody can see it. No email. Gives what went wrong, or nothing. */
export const tryLead = () => tx(async () => {
  await saved({ name: 'Check', email: 'check@gerz.dev', said: 'Check', note: '', key: 'check', campaign: 'Check', came: { source: '', click: '' }, click: { kind: 'gclid', id: 'check', at: new Date() }, phone: '1', visit: 'check-check-check-check' }, 'check');
  throw new Back();
}).catch((e) => (e instanceof Back ? '' : String(e.code ?? e.name)));
/**
 * They corrected their address on the page, after our email to it came back. That is the same person with the same idea, not a second one. Only the browser that sent the idea knows its key.
 * Somebody Alex already works with is left alone. If the right address is already in the list, the idea moves there, and the wrong address isn't remembered: anyone can type a client's address there.
 * Only when our email to the first address really bounced, as Resend told us. Otherwise a stranger could type somebody else's address, "correct" it to their own, and get Alex's answers to that person.
 */
async function corrected(o: Parameters<typeof lead>[0], was: { key: string; email: string }, key: string) {
  if (was.email === o.email) return null;
  const m = await one(`SELECT m.id, m.body, t.id AS thread, h.id AS person, h.note = '' AND h.one_time = 0 AND h.monthly = 0 AND NOT EXISTS (SELECT 1 FROM events WHERE person_id = h.id UNION ALL SELECT 1 FROM facts WHERE person_id = h.id UNION ALL SELECT 1 FROM client_memory WHERE person_id = h.id UNION ALL SELECT 1 FROM talks WHERE person_id = h.id) AS bare FROM messages m JOIN threads t ON t.id = m.thread_id JOIN people h ON h.id = t.person_id
    WHERE m.headers->>'key' = $1 AND m.from_email = $2 AND h.email = $2 AND m.direction = 'in' AND m.warning IS NULL AND m.created_at > now() - interval '2 days' AND t.folder <> 'junk' AND h.mail_bad = 'bounced' AND NOT h.by_hand AND h.invited_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM threads WHERE person_id = h.id AND id <> t.id) AND NOT EXISTS (SELECT 1 FROM projects WHERE person_id = h.id) AND NOT EXISTS (SELECT 1 FROM proposals WHERE person_id = h.id) FOR UPDATE OF h`, [sha(`${was.email}:${was.key}`).slice(0, 40), was.email]);
  if (!m) return null;
  const there = await one(`SELECT id FROM people WHERE email = $1`, [o.email]), warning = there ? 'Sent through the public form. Anyone can type this address there.' : null, fixed = `They corrected their address. It was ${was.email}.`;
  if (there && !m.bare) return null;
  if (there) { await q(`UPDATE threads SET person_id = $2 WHERE id = $1`, [m.thread, there.id]); await q(`DELETE FROM people WHERE id = $1`, [m.person]); }
  else {
    await q(`UPDATE people SET email = $2, name = COALESCE($3, name), phone = COALESCE($4, phone), mail_bad = NULL, mail_bad_at = NULL WHERE id = $1`, [m.person, o.email, o.name || null, o.phone || null]);
    await renamed(Number(m.person), was.email, o.email);
  }
  const headers = JSON.stringify({ note: [o.note, fixed].filter(Boolean).join(' '), ...(key ? { key } : {}) });
  if (m.body === o.said) await q(`UPDATE messages SET from_email = $2, from_name = COALESCE($3, from_name), headers = headers || $4::jsonb, warning = $5 WHERE id = $1`, [m.id, o.email, o.name || null, headers, warning]);
  else await q(`INSERT INTO messages (thread_id, direction, from_name, from_email, subject, body, headers, warning) VALUES ($1,'in',$2,$3,'From your website',$4,$5,$6)`, [m.thread, o.name || null, o.email, o.said, headers, warning]);
  await q(`UPDATE threads SET unread = true, folder = 'inbox', last_at = now() WHERE id = $1`, [m.thread]);
  return { t: { id: m.thread } as Row, warning, fixed, person: Number(there?.id ?? m.person) };
}
/** What the database says when a connection died while it rested, or while the database starts again. Asking once more helps. */
const dropped = (e: any) => /^(57P0[123]|08\w{3}|ECONN\w+|EPIPE|ETIMEDOUT)$/.test(e?.code ?? '') || /connection terminated/i.test(e?.message ?? '');
let spared = 0;
/**
 * `lead`, also on a bad day. A connection that died costs the visitor nothing: the idea's key makes a second try safe. While the database is away for longer, the idea goes to Alex as an email
 * and is only there. The visitor then hears the truth too, that it is in Alex's inbox. Only if that fails as well do they hear that it didn't go through. `trouble` hears what went wrong.
 */
export async function leadAnyway(from: string, o: Parameters<typeof lead>[0], trouble: (e: unknown) => Promise<unknown>): Promise<Awaited<ReturnType<typeof lead>>> {
  const pause = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));
  const save = async () => { for (let i = 0; ; i++) { try { await limit(`lead:${from}`, 5, 3600); return await lead(o); } catch (e) { if (i > 1 || !dropped(e)) throw e; await pause(i ? 1200 : 300); } } };
  try { return await Promise.race([save(), pause(20_000).then(() => { throw new Error('the database took too long'); })]); }
  catch (e) {
    if (e instanceof Fail || o.trap || ++spared > 30) throw e;
    console.error('idea not saved, sent as an email:', (e as Error).message);
    const m = report(`New idea from ${tame(o.name, 60) || o.email}, only in this email`, [{ title: 'Somebody has an idea.', lines: [[tame(o.name, 100), `${o.email}${o.phone ? `\n${o.phone}` : ''}`], ['', tame(o.said, 6000) || o.note], ['', "The database didn't answer, so this idea is only here and not in the admin, and they got no confirmation. Answer this email: it goes to them."]] }]);
    const to = (process.env.ADMIN_EMAIL ?? 'alex@gerz.dev').split(',').at(-1)!.trim();
    // Sending also counts the email in the database, which may take forever now. By then it is out.
    await Promise.race([sendEmail({ ...m, to, from: 'gerz.dev <site@gerz.dev>', replyTo: o.email, key: `idea-${sha(`${o.email}:${o.key || o.said}`).slice(0, 40)}` }), pause(9000)]).catch((x) => { console.error('nor as an email:', x.message); throw e; });
    await later(trouble(e), 2000);
    return { mail: null, refused: false };
  }
}
/** The mailbox behind an address: what follows a plus, and dots at Gmail, make no difference there. Only for counting; emails go to the address as typed. */
export const mailbox = (email: string) => { const [, user, host] = email.toLowerCase().match(/^(.*)@([^@]*)$/) ?? ['', email, ''], gmail = /^(gmail|googlemail)\.com$/.test(host), bare = user.replace(/(?!^)\+.*$/, ''); return `${gmail ? bare.replace(/\./g, '') : bare}@${gmail ? 'gmail.com' : host}`; };
async function confirm(threadId: number, o: { name: string; email: string; said: string; google?: FromGoogle; book?: boolean }, back: string): Promise<string | null> {
  // Anyone can type anyone's address into a form, so one person gets at most two of these a day, and all of them together a seventh of the day's emails.
  await usable(o.email); await limit(`confirm:${sha(mailbox(o.email))}`, 2, 86_400); await limit('confirm:all', part(0.15), 86_400);
  if (!(await room('form'))) throw new Fail(429, "The day's emails are nearly used up.");
  const mail = confirmation(o.name, o.said, back, !!o.google, !!o.book), id = await patient(() => sendEmail({ ...mail, to: o.email, auto: true }));
  const m = await one(`INSERT INTO messages (thread_id, direction, from_name, from_email, to_email, subject, body, html, headers, status, delivery_id) VALUES ($1,'out','Alex Gerzon',$2,$3,$4,$5,$6,'{"robot":true}','sent',$7) RETURNING id`, [threadId, FROM().match(/<(.+)>/)?.[1] ?? FROM(), o.email, mail.subject, mail.text, mail.html, id]);
  await later(keepId(Number(m!.id), id));
  return id;
}

/** The email as it was sent, locked down: no scripts, no forms, and pictures from the internet only when allowed. */
export async function view(m: Row, pictures: boolean) {
  let html: string = m.html;
  const inline = await q(`SELECT cid, type, encode(data, 'base64') AS b64 FROM attachments WHERE message_id = $1 AND cid IS NOT NULL AND data IS NOT NULL`, [m.id]);
  let room = 4_000_000 - Buffer.byteLength(html); // Vercel sends 4.5 MB at most. And one picture named a thousand times must not become a thousand pictures.
  for (const f of inline) { const parts = html.split(`cid:${f.cid}`), data = `data:${/^image\/[\w.+-]+$/.test(f.type) ? f.type : 'image/png'};base64,${f.b64.replace(/\s/g, '')}`, more = (parts.length - 1) * data.length; if (more < room) { room -= more; html = parts.join(data); } }
  const remote = /(src|background)\s*=\s*["']?https?:|url\(\s*["']?https?:/i.test(html);
  html = still(html);
  const csp = `default-src 'none'; img-src data:${pictures ? ' https:' : ''}; style-src 'unsafe-inline'; font-src data:`;
  return { remote, doc: `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><meta name="referrer" content="no-referrer"><base target="_blank"><style>html{overflow-x:auto;overflow-y:hidden}body{margin:0;padding:2px;font:15px/1.55 -apple-system,'Segoe UI',Arial,sans-serif;color:#111;background:#fff;overflow-wrap:break-word}img{max-width:100%;height:auto}</style></head><body>${html}</body></html>` };
}
