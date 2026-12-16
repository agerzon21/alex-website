import { one, q, type Row } from './db.js';
import { confirmation, FIRST_SUBJECT, notice, reply } from './letters.js';
import { esc, Fail, isEmail, limit, same, sha, signedBySvix, str } from './util.js';

const FROM = () => process.env.EMAIL_FROM ?? 'Alex Gerzon <alex@gerz.dev>';
const RESEND = () => process.env.RESEND_URL ?? 'https://api.resend.com';
/** Codes and notices don't come from alex@gerz.dev: mail from an address to itself tends to end up in spam. */
const ROBOTS = /^(login|site)@gerz\.dev$/i;
interface Outgoing { to: string; from?: string; subject: string; text: string; html: string; replyTo?: string; headers?: Record<string, string>; key?: string }
export async function sendEmail(m: Outgoing): Promise<string> {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Fail(503, "Sending isn't connected yet: the Resend key is missing.");
  const r = await fetch(`${RESEND()}/emails`, { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json', ...(m.key ? { 'idempotency-key': m.key } : {}) }, body: JSON.stringify({ from: m.from ?? FROM(), to: [m.to], subject: m.subject, text: m.text, html: m.html, ...(m.replyTo ? { reply_to: m.replyTo } : {}), ...(m.headers ? { headers: m.headers } : {}) }) });
  const body: any = await r.json().catch(() => ({}));
  if (!r.ok || !body.id) throw new Fail(502, `The email service said: ${str(body.message, 200) || r.status}`);
  return body.id;
}
/** Resend gives each email its own Message-ID. The client's reply will point at that one, so keep it. */
async function realId(id: string) {
  const r = await fetch(`${RESEND()}/emails/${id}`, { headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}` } }).catch(() => null);
  const b: any = r?.ok ? await r.json().catch(() => ({})) : {};
  return cleanId(b.message_id);
}
/**
 * Looks up what became of emails sent lately. Resend could report this by itself, but only for the whole account,
 * and that account also sends SpySocial's mail, whose addresses have no business here.
 */
export async function checkDeliveries() {
  if (!process.env.RESEND_API_KEY) return;
  const rows = await q(`SELECT id, delivery_id, message_id, status FROM messages WHERE direction = 'out' AND status = 'sent' AND delivery_id IS NOT NULL AND created_at > now() - interval '4 days' ORDER BY created_at DESC LIMIT 5`);
  await Promise.all(rows.map(fate));
}
async function fate(m: Row): Promise<string> {
  const r = await fetch(`${RESEND()}/emails/${m.delivery_id}`, { headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}` }, signal: AbortSignal.timeout(2500) }).catch(() => null);
  const b: any = r?.ok ? await r.json().catch(() => ({})) : {}, e = String(b.last_event ?? '');
  const status = /^(delivered|opened|clicked)$/.test(e) ? 'delivered' : /^(bounced|complained|suppressed)$/.test(e) ? 'bounced' : /^(failed|canceled)$/.test(e) ? 'failed' : 'sent';
  if (status !== 'sent' || (!m.message_id && b.message_id)) await q(`UPDATE messages SET status = $2, error = $3, message_id = COALESCE(message_id, $4) WHERE id = $1`, [m.id, status, /sent|delivered/.test(status) ? null : 'It did not arrive. Check the address.', cleanId(b.message_id)]);
  return status;
}
/** What the form tells the visitor about their confirmation. Only our own confirmations can be looked up. */
export async function confirmationStatus(id: string) {
  const m = /^[\w-]{6,80}$/.test(id) ? await one(`SELECT id, delivery_id, message_id, status FROM messages WHERE delivery_id = $1 AND headers ? 'robot' AND created_at > now() - interval '1 day'`, [id]) : undefined;
  if (!m) throw new Fail(404, 'Nothing here.');
  const now = m.status === 'sent' ? await fate(m) : m.status;
  return { status: now === 'delivered' ? 'delivered' : now === 'sent' ? 'sending' : 'failed' };
}
const cleanId = (v: unknown) => { const m = String(v ?? '').match(/<[^<>\s]+>/); return m ? m[0] : typeof v === 'string' && /^\S+@\S+$/.test(v.trim()) ? `<${v.trim()}>` : null; };

export async function sendReply(threadId: number, text: string) {
  const t = await one(`SELECT t.*, p.email, p.id AS person FROM threads t JOIN people p ON p.id = t.person_id WHERE t.id = $1`, [threadId]);
  if (!t) throw new Fail(404, 'That conversation is gone.');
  const twin = await one(`SELECT 1 FROM messages WHERE thread_id = $1 AND direction = 'out' AND body = $2 AND status <> 'failed' AND created_at > now() - interval '15 minutes'`, [threadId, text]);
  if (twin) throw new Fail(409, 'You already sent exactly this a moment ago.');
  const ids = await q(`SELECT message_id FROM messages WHERE thread_id = $1 AND message_id LIKE '<%' ORDER BY created_at`, [threadId]);
  const last = await one(`SELECT * FROM messages WHERE thread_id = $1 AND direction = 'in' ORDER BY created_at DESC LIMIT 1`, [threadId]);
  const refs = ids.map((r) => r.message_id), robot = await one(`SELECT 1 FROM messages WHERE thread_id = $1 AND headers ? 'robot'`, [threadId]);
  // Mail programs keep a conversation together by its subject too, so an answer to an idea repeats the one the confirmation had.
  const subject = robot ? `Re: ${FIRST_SUBJECT}` : /^re:/i.test(t.subject) ? t.subject : `Re: ${t.subject || 'your idea'}`, mail = reply(text, last), html = mail.html;
  // Saved first, so a message that fails to send is still here, marked as failed, and can be sent again.
  const m = (await one(`INSERT INTO messages (thread_id, direction, from_name, from_email, to_email, subject, body, html, in_reply_to, status) VALUES ($1,'out','Alex Gerzon',$2,$3,$4,$5,$6,$7,'sending') RETURNING id`, [threadId, FROM().match(/<(.+)>/)?.[1] ?? FROM(), t.email, subject, text, html, refs.at(-1) ?? null]))!;
  try {
    const id = await sendEmail({ to: t.email, subject, text: mail.text, html, key: `gerz-${m.id}`, headers: refs.length ? { 'In-Reply-To': refs.at(-1)!, References: refs.slice(-12).join(' ') } : undefined });
    await q(`UPDATE messages SET status = 'sent', delivery_id = $2, message_id = $3 WHERE id = $1`, [m.id, id, await realId(id)]);
  } catch (e) {
    await q(`UPDATE messages SET status = 'failed', error = $2 WHERE id = $1`, [m.id, (e as Error).message]);
    throw e;
  }
  await q(`UPDATE threads SET last_at = now(), unread = false, folder = 'inbox' WHERE id = $1`, [threadId]);
  await q(`UPDATE people SET stage = 'talking' WHERE id = $1 AND stage = 'new'`, [t.person]);
  return Number(m.id);
}

/* ---------- Receiving ---------- */
interface Incoming { fromName: string; from: string; to: string; subject: string; text: string; html: string; headers: Record<string, unknown>; messageId: string | null; inReplyTo: string | null; references: string[]; date: Date; files: { name: string; type: string; cid: string | null; data: Buffer }[] }
const header = (h: Record<string, unknown>, name: string) => { const k = Object.keys(h).find((x) => x.toLowerCase() === name); const v = k ? h[k] : undefined; return Array.isArray(v) ? v.map(String).join(' ') : v == null ? '' : String(v); };
const address = (v: any): { name: string; email: string } => {
  if (Array.isArray(v)) return address(v[0]);
  if (v && typeof v === 'object') return { name: str(v.name, 200), email: str(v.email ?? v.address, 254).toLowerCase() };
  const s = String(v ?? ''), m = s.match(/^\s*"?([^"<]*)"?\s*<([^>]+)>/);
  return m ? { name: m[1].trim(), email: m[2].trim().toLowerCase() } : { name: '', email: s.trim().toLowerCase() };
};
const toText = (html: string) => html.replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, '').replace(/<br\s*\/?>|<\/(p|div|tr|li|h\d)>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&rsquo;/g, "'").replace(/\n{3,}/g, '\n\n').trim();
/** What the person wrote this time, without the older emails below it. For the list, search and the agent. */
export const fresh = (text: string) => {
  const cut = text.search(/^(On .{5,200}wrote:|-{2,} ?(Original|Forwarded) message ?-{2,}|From: .+\n(Sent|Date): |_{20,})/im);
  return (cut > 0 ? text.slice(0, cut) : text).replace(/^>.*$/gm, '').replace(/\n{3,}/g, '\n\n').trim();
};

export async function fromImprovmx(req: Request, body: string): Promise<Incoming> {
  const want = process.env.INBOX_TOKEN;
  if (!want || !same(new URL(req.url).searchParams.get('token') ?? '', want)) throw new Fail(401, 'Not allowed.');
  const p: any = JSON.parse(body), h = p.headers && typeof p.headers === 'object' ? p.headers : {};
  const files = [...(p.inlines ?? []), ...(p.attachments ?? [])].filter((f: any) => f?.content).map((f: any) => ({ name: str(f.name, 200) || 'file', type: str(f.type, 100) || 'application/octet-stream', cid: str(f.cid, 200).replace(/[<>]/g, '') || null, data: Buffer.from(String(f.content), 'base64') }));
  const from = address(p.from);
  return { fromName: from.name, from: from.email, to: address(p.to).email, subject: str(p.subject, 500), text: String(p.text ?? ''), html: String(p.html ?? ''), headers: h, messageId: cleanId(p['message-id'] ?? header(h, 'message-id')), inReplyTo: cleanId(header(h, 'in-reply-to')), references: header(h, 'references').match(/<[^<>\s]+>/g) ?? [], date: new Date(), files };
}
export async function fromResend(req: Request, body: string): Promise<Incoming | null> {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  if (!secret || !signedBySvix(req, body, secret)) throw new Fail(401, 'Not allowed.');
  const e: any = JSON.parse(body), id = str(e.data?.email_id, 80);
  const state = ({ 'email.delivered': 'delivered', 'email.bounced': 'bounced', 'email.complained': 'bounced', 'email.failed': 'failed' } as Record<string, string>)[e.type];
  if (state) { await q(`UPDATE messages SET status = $2, error = $3 WHERE delivery_id = $1`, [id, state, state === 'delivered' ? null : str(e.data?.bounce?.message, 300) || 'It did not arrive.']); return null; }
  if (e.type !== 'email.received' || !/^[\w-]+$/.test(id)) return null;
  const auth = { authorization: `Bearer ${process.env.RESEND_API_KEY}` };
  const full: any = await (await fetch(`${RESEND()}/emails/receiving/${id}`, { headers: auth })).json(), list: any = await (await fetch(`${RESEND()}/emails/receiving/${id}/attachments`, { headers: auth })).json().catch(() => ({}));
  const files = [];
  for (const f of (list.data ?? []).slice(0, 15)) { const r = await fetch(f.download_url).catch(() => null); if (r?.ok) files.push({ name: str(f.filename, 200) || 'file', type: str(f.content_type, 100), cid: str(f.content_id, 200).replace(/[<>]/g, '') || null, data: Buffer.from(await r.arrayBuffer()) }); }
  const from = address(full.from), h = full.headers ?? {};
  return { fromName: from.name, from: from.email, to: address(full.to).email, subject: str(full.subject, 500), text: full.text ?? '', html: full.html ?? '', headers: h, messageId: cleanId(full.message_id ?? header(h, 'message-id')), inReplyTo: cleanId(header(h, 'in-reply-to')), references: header(h, 'references').match(/<[^<>\s]+>/g) ?? [], date: new Date(), files };
}

const person = async (email: string, name: string) => (await one(`INSERT INTO people (email, name) VALUES ($1, $2) ON CONFLICT (email) DO UPDATE SET name = COALESCE(NULLIF(people.name, ''), EXCLUDED.name) RETURNING *`, [email, name || null]))!;
export async function receive(m: Incoming) {
  if (!isEmail(m.from) || ROBOTS.test(m.from)) return;
  const id = m.messageId ?? `local-${sha(m.from + m.subject + m.text + m.html)}`;
  if (await one(`SELECT 1 FROM messages WHERE message_id = $1`, [id])) return;
  const h = (n: string) => header(m.headers, n), auto = /auto-(replied|generated)/i.test(h('auto-submitted')) || /^(mailer-daemon|postmaster|no-?reply|do-?not-?reply|notifications?)@/i.test(m.from) || /bulk|list|junk/i.test(h('precedence')) || !!h('list-unsubscribe');
  const p = await person(m.from, m.fromName), refs = [m.inReplyTo, ...m.references].filter(Boolean);
  const bare = m.subject.replace(/^((re|fwd?|aw):\s*)+/i, '').trim();
  // Same conversation if it answers one of our messages, even from another address; otherwise same sender and subject.
  const t = (refs.length ? await one(`SELECT thread_id AS id FROM messages WHERE message_id = ANY($1) ORDER BY created_at DESC LIMIT 1`, [refs]) : undefined)
    ?? (bare.toLowerCase() === FIRST_SUBJECT.toLowerCase() ? await one(`SELECT id FROM threads WHERE person_id = $1 AND channel = 'site' ORDER BY last_at DESC LIMIT 1`, [p.id]) : undefined)
    ?? (/^re:/i.test(m.subject) ? await one(`SELECT id FROM threads WHERE person_id = $1 AND lower(regexp_replace(subject, '^((re|fwd?):\\s*)+', '', 'i')) = lower($2) ORDER BY last_at DESC LIMIT 1`, [p.id, bare]) : undefined)
    ?? (await one(`INSERT INTO threads (person_id, subject, folder) VALUES ($1, $2, $3) RETURNING id`, [p.id, bare || '(no subject)', auto ? 'junk' : 'inbox']))!;
  const proof = h('authentication-results') + h('received-spf'), warning = /\b(spf|dkim|dmarc)=fail|^fail/i.test(proof) ? "This sender couldn't be verified. Be careful with links and payment requests." : null;
  const text = m.text.trim() || toText(m.html);
  const row = await one(`INSERT INTO messages (thread_id, direction, from_name, from_email, to_email, subject, body, html, headers, message_id, in_reply_to, warning, created_at) VALUES ($1,'in',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) ON CONFLICT (message_id) DO NOTHING RETURNING id`, [t.id, m.fromName, m.from, m.to, m.subject, fresh(text) || text, m.html || null, JSON.stringify({ text, auto }), id, m.inReplyTo, warning, m.date]);
  if (!row) return;
  for (const f of m.files.slice(0, 15)) await q(`INSERT INTO attachments (message_id, name, type, size, cid, data) VALUES ($1,$2,$3,$4,$5,$6)`, [row.id, f.name, f.type, f.data.length, f.cid, f.data.length <= 4_000_000 ? f.data : null]);
  await q(`UPDATE threads SET last_at = now(), unread = true, folder = CASE WHEN folder = 'done' THEN 'inbox' ELSE folder END WHERE id = $1`, [t.id]);
  return Number(t.id);
}
/**
 * An idea sent from the website. It is saved first; then Alex gets a notice and the client a confirmation.
 * Neither email can make the form fail. `said` is what the client typed, without our own remarks, because they get it back.
 */
export async function lead(o: { name: string; email: string; idea: string; said: string; phone: string; visit: string | null }): Promise<string | null> {
  const p = await person(o.email, o.name);
  if (o.phone) await q(`UPDATE people SET phone = $2 WHERE id = $1`, [p.id, o.phone]);
  if (o.visit) { await q(`UPDATE people SET visit_id = COALESCE(visit_id, $2) WHERE id = $1`, [p.id, o.visit]); await q(`UPDATE visits SET lead = true, form_started = true WHERE id = $1`, [o.visit]); }
  const t = (await one(`INSERT INTO threads (person_id, subject, channel) VALUES ($1, $2, 'site') RETURNING id`, [p.id, `Your idea: ${o.idea.replace(/\s+/g, ' ').slice(0, 60)}`]))!;
  await q(`INSERT INTO messages (thread_id, direction, from_name, from_email, subject, body) VALUES ($1,'in',$2,$3,'From your website',$4)`, [t.id, o.name, o.email, o.idea]);
  // The last address is the mailbox itself, so a notice doesn't come back into this inbox through forwarding.
  const to = (process.env.ADMIN_EMAIL ?? 'alex@gerz.dev').split(',').at(-1)!.trim(), mail = notice({ name: o.name, email: o.email, phone: o.phone, idea: o.idea, url: `https://www.gerz.dev/admin#${t.id}` });
  const [, id] = await Promise.all([
    sendEmail({ ...mail, to, from: 'gerz.dev <site@gerz.dev>', replyTo: o.email }).catch((e) => console.error('lead notice not sent:', e.message)),
    confirm(Number(t.id), o).catch((e) => { console.error('confirmation not sent:', e.message); return null; }),
  ]);
  return id;
}
async function confirm(threadId: number, o: { name: string; email: string; said: string }): Promise<string | null> {
  // Anyone can type anyone's address into a form, so one person gets at most two of these a day, and all of them together a hundred.
  await limit(`confirm:${sha(o.email)}`, 2, 86_400); await limit('confirm:all', 100, 86_400);
  const mail = confirmation(o.name, o.said), id = await sendEmail({ ...mail, to: o.email, headers: { 'Auto-Submitted': 'auto-generated' } });
  await q(`INSERT INTO messages (thread_id, direction, from_name, from_email, to_email, subject, body, html, headers, status, delivery_id) VALUES ($1,'out','Alex Gerzon',$2,$3,$4,$5,$6,'{"robot":true}','sent',$7)`, [threadId, FROM().match(/<(.+)>/)?.[1] ?? FROM(), o.email, mail.subject, mail.text, mail.html, id]);
  return id;
}

/** The email as it was sent, locked down: no scripts, no forms, and pictures from the internet only when allowed. */
export async function view(m: Row, pictures: boolean) {
  let html: string = m.html;
  const inline = await q(`SELECT cid, type, encode(data, 'base64') AS b64 FROM attachments WHERE message_id = $1 AND cid IS NOT NULL AND data IS NOT NULL`, [m.id]);
  for (const f of inline) html = html.split(`cid:${f.cid}`).join(`data:${f.type};base64,${f.b64.replace(/\s/g, '')}`);
  const remote = /(src|background)\s*=\s*["']?https?:|url\(\s*["']?https?:/i.test(html);
  html = html.replace(/<script[\s\S]*?(<\/script>|$)/gi, '').replace(/<(iframe|object|embed|base|meta|link)\b[^>]*>/gi, '').replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  const csp = `default-src 'none'; img-src data:${pictures ? ' https:' : ''}; style-src 'unsafe-inline'; font-src data:`;
  return { remote, doc: `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><meta name="referrer" content="no-referrer"><base target="_blank"><style>html{overflow-x:auto;overflow-y:hidden}body{margin:0;padding:2px;font:15px/1.55 -apple-system,'Segoe UI',Arial,sans-serif;color:#111;background:#fff;overflow-wrap:break-word}img{max-width:100%;height:auto}</style></head><body>${html}</body></html>` };
}
