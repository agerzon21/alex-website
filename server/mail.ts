import { one, q, type Row } from './db.js';
import { esc, Fail, isEmail, same, sha, signedBySvix, str } from './util.js';

const FROM = () => process.env.EMAIL_FROM ?? 'Alex Gerzon <alex@gerz.dev>';
const RESEND = () => process.env.RESEND_URL ?? 'https://api.resend.com';
const COLORS = ['#f39a1d', '#6f7f4e', '#3a3580', '#0a7784', '#7a5cf0', '#58b82c', '#0069b8'], WIDTHS = [23, 23, 15, 15, 8, 8, 8];

const linked = (s: string) => esc(s).replace(/\bhttps?:\/\/[^\s<]+[^\s<.,;:!?)]/g, (u) => `<a href="${u}" style="color:#2b4fd8">${u.replace(/^https?:\/\//, '')}</a>`);
/** Plain writing in, a tidy letter out. Lines that start with "- " become a list. */
const letter = (text: string) => text.trim().split(/\n{2,}/).map((p) => {
  const lines = p.split('\n');
  return lines.every((l) => /^[-•] /.test(l))
    ? `<ul style="margin:0 0 16px;padding-left:22px">${lines.map((l) => `<li style="margin:0 0 6px">${linked(l.slice(2))}</li>`).join('')}</ul>`
    : `<p style="margin:0 0 16px">${lines.map(linked).join('<br>')}</p>`;
}).join('');
const signature = `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin-top:28px"><tr>${COLORS.map((c, i) => `<td width="${WIDTHS[i]}%" height="4" bgcolor="${c}" style="font-size:0;line-height:4px">&nbsp;</td>`).join('')}</tr></table>
<p style="margin:16px 0 0;font-size:17px;font-weight:700;color:#10131c">Alex Gerzon</p><p style="margin:2px 0 0;font-size:14px;color:#555d6c">Apps, games and websites, from idea to launch<br><a href="https://www.gerz.dev/?utm_source=email&amp;utm_medium=signature" style="color:#2b4fd8">gerz.dev</a></p>`;
const quote = (m: Row) => `<div class="gmail_quote" style="margin-top:28px;color:#555d6c;font-size:14px">On ${new Date(m.created_at).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/New_York' })}, ${esc(m.from_name || m.from_email)} wrote:<blockquote style="margin:8px 0 0;padding-left:14px;border-left:2px solid #c9ced7">${esc(m.body.slice(0, 6000)).replace(/\n/g, '<br>')}</blockquote></div>`;
export const compose = (text: string, reply?: Row, plain = false) => `<!doctype html><html><body style="margin:0;padding:24px 16px;background:#ffffff"><div style="max-width:600px;margin:0 auto;font:16px/1.6 -apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#10131c">${letter(text)}${plain ? '' : signature}${reply ? quote(reply) : ''}</div></body></html>`;

/** Codes and notices don't come from alex@gerz.dev: mail from an address to itself tends to end up in spam. */
const ROBOTS = /^(login|site)@gerz\.dev$/i;
interface Outgoing { to: string; from?: string; subject: string; text: string; html?: string; plain?: boolean; replyTo?: string; headers?: Record<string, string>; key?: string }
export async function sendEmail(m: Outgoing): Promise<string> {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Fail(503, "Sending isn't connected yet: the Resend key is missing.");
  const r = await fetch(`${RESEND()}/emails`, { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json', ...(m.key ? { 'idempotency-key': m.key } : {}) }, body: JSON.stringify({ from: m.from ?? FROM(), to: [m.to], subject: m.subject, text: m.text, html: m.html ?? compose(m.text, undefined, m.plain), ...(m.replyTo ? { reply_to: m.replyTo } : {}), ...(m.headers ? { headers: m.headers } : {}) }) });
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
  const rows = await q(`SELECT id, delivery_id, message_id FROM messages WHERE direction = 'out' AND status = 'sent' AND delivery_id IS NOT NULL AND created_at > now() - interval '4 days' ORDER BY created_at DESC LIMIT 5`);
  await Promise.all(rows.map(async (m) => {
    const r = await fetch(`${RESEND()}/emails/${m.delivery_id}`, { headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}` }, signal: AbortSignal.timeout(2500) }).catch(() => null);
    const b: any = r?.ok ? await r.json().catch(() => ({})) : {}, e = String(b.last_event ?? '');
    const status = /^(delivered|opened|clicked)$/.test(e) ? 'delivered' : /^(bounced|complained|suppressed)$/.test(e) ? 'bounced' : e === 'failed' ? 'failed' : 'sent';
    if (status !== 'sent' || (!m.message_id && b.message_id)) await q(`UPDATE messages SET status = $2, error = $3, message_id = COALESCE(message_id, $4) WHERE id = $1`, [m.id, status, /sent|delivered/.test(status) ? null : 'It did not arrive. Check the address.', cleanId(b.message_id)]);
  }));
}
const cleanId = (v: unknown) => { const m = String(v ?? '').match(/<[^<>\s]+>/); return m ? m[0] : typeof v === 'string' && /^\S+@\S+$/.test(v.trim()) ? `<${v.trim()}>` : null; };

export async function sendReply(threadId: number, text: string) {
  const t = await one(`SELECT t.*, p.email, p.id AS person FROM threads t JOIN people p ON p.id = t.person_id WHERE t.id = $1`, [threadId]);
  if (!t) throw new Fail(404, 'That conversation is gone.');
  const twin = await one(`SELECT 1 FROM messages WHERE thread_id = $1 AND direction = 'out' AND body = $2 AND status <> 'failed' AND created_at > now() - interval '15 minutes'`, [threadId, text]);
  if (twin) throw new Fail(409, 'You already sent exactly this a moment ago.');
  const ids = await q(`SELECT message_id FROM messages WHERE thread_id = $1 AND message_id LIKE '<%' ORDER BY created_at`, [threadId]);
  const last = await one(`SELECT * FROM messages WHERE thread_id = $1 AND direction = 'in' ORDER BY created_at DESC LIMIT 1`, [threadId]);
  const refs = ids.map((r) => r.message_id), subject = /^re:/i.test(t.subject) ? t.subject : `Re: ${t.subject || 'your idea'}`, html = compose(text, last);
  // Saved first, so a message that fails to send is still here, marked as failed, and can be sent again.
  const m = (await one(`INSERT INTO messages (thread_id, direction, from_name, from_email, to_email, subject, body, html, in_reply_to, status) VALUES ($1,'out','Alex Gerzon',$2,$3,$4,$5,$6,$7,'sending') RETURNING id`, [threadId, FROM().match(/<(.+)>/)?.[1] ?? FROM(), t.email, subject, text, html, refs.at(-1) ?? null]))!;
  try {
    const id = await sendEmail({ to: t.email, subject, text, html, key: `gerz-${m.id}`, headers: refs.length ? { 'In-Reply-To': refs.at(-1)!, References: refs.slice(-12).join(' ') } : undefined });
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
/** An idea sent from the website. */
export async function lead(name: string, email: string, idea: string, phone: string, visit: string | null) {
  const p = await person(email, name);
  if (phone) await q(`UPDATE people SET phone = $2 WHERE id = $1`, [p.id, phone]);
  if (visit) { await q(`UPDATE people SET visit_id = COALESCE(visit_id, $2) WHERE id = $1`, [p.id, visit]); await q(`UPDATE visits SET lead = true, form_started = true WHERE id = $1`, [visit]); }
  const t = (await one(`INSERT INTO threads (person_id, subject, channel) VALUES ($1, $2, 'site') RETURNING id`, [p.id, `Your idea: ${idea.replace(/\s+/g, ' ').slice(0, 60)}`]))!;
  await q(`INSERT INTO messages (thread_id, direction, from_name, from_email, subject, body) VALUES ($1,'in',$2,$3,'From your website',$4)`, [t.id, name, email, idea]);
  // The last address is the mailbox itself, so a notice doesn't come back into this inbox through forwarding.
  const to = (process.env.ADMIN_EMAIL ?? 'alex@gerz.dev').split(',').at(-1)!.trim();
  await sendEmail({ to, from: 'gerz.dev <site@gerz.dev>', replyTo: email, subject: `New idea from ${name}`, text: `${name} (${email}${phone ? `, ${phone}` : ''}) wrote:\n\n${idea}\n\nAnswer it here: https://www.gerz.dev/admin#${t.id}`, plain: true }).catch((e) => console.error('lead notice not sent:', e.message));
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
