import { createHmac } from 'node:crypto';
import { one, q, tx, type Row } from './db.js';
import { later } from './later.js';
import { chatLetter } from './letters.js';
import { spare, tellAlex, wasAnswered } from './mail.js';
import { Fail, json, parsed, same, sha, str, tally } from './util.js';

/**
 * WhatsApp in the inbox, through Meta's Cloud API. One chat is one conversation (`contacts`). Alex presses Send for everything that goes out; nothing here answers by itself.
 * Without the four keys there is no address that answers and nothing in the admin. How to get them: docs/redesign/WHATSAPP-CLICKS.md.
 */
const env = (k: string) => process.env[`WHATSAPP_${k}`]?.trim() ?? '', KEYS = ['ACCESS_TOKEN', 'PHONE_NUMBER_ID', 'APP_SECRET', 'WEBHOOK_VERIFY_TOKEN'];
const lacking = () => KEYS.filter((k) => !env(k)).map((k) => `WHATSAPP_${k}`);
export const connected = () => !lacking().length;
/** For the admin. `part`: somebody has begun to put the keys in. */
export const stage = () => { const n = lacking().length; return n === KEYS.length ? undefined : n ? 'part' : 'on'; };
const ours = () => env('PHONE_NUMBER_ID'), WINDOW = 24 * 3_600_000, LONGEST = 4096, GONE = "WhatsApp isn't connected.";
/** A file larger than this isn't kept, as with emails. */
const LARGEST = 4_000_000;
/** So many messages from one person, and from everybody, are kept in a day. A full database would stop the whole site. */
const A_DAY = { one: 300, all: 5000 };

/* ---------- Talking to Meta ---------- */
const WHY: [number[], string][] = [
  [[131047], "The 24 hours are over. WhatsApp lets you write again when they do."],
  [[131026], "WhatsApp can't deliver to them. Perhaps they blocked the number, or their WhatsApp is very old."],
  [[131030], "This is Meta's test number. It only writes to phones on its list: add theirs under API Setup in Meta's dashboard."],
  [[0, 190], 'The key for WhatsApp has run out. Make a new one at Meta and put it into Vercel as WHATSAPP_ACCESS_TOKEN.'],
  [[3, 10, 200], 'This key may not write on WhatsApp. Make a new one at Meta with all three permissions.'],
  [[4, 80007, 130429, 131048, 131056], 'Too many messages in a short time. Wait a few minutes and try again.'],
  [[130472, 131049], 'WhatsApp decided not to deliver this one. Write to them another way.'],
  [[131042], "Meta wants a payment card for this number. Add it in WhatsApp Manager."],
  [[132000, 132001, 132005, 132007, 132012, 132015, 132016, 132018], "Meta hasn't approved the prepared sentence, or it has another name there. Check WHATSAPP_TEMPLATE."],
  [[368, 131031], 'Meta has locked this WhatsApp account. WhatsApp Manager says why.'], [[133010], "This number isn't registered with WhatsApp yet."],
];
const why = (e: Row | undefined) => WHY.find(([l]) => l.includes(Number(e?.code)))?.[1] ?? `WhatsApp said: ${str(e?.error_data?.details, 200) || str(e?.message, 200) || str(e?.title, 200) || "it didn't work"}`;
/** Meta said nothing, so nobody knows whether it happened. */
class Silent extends Fail {}
/** `WHATSAPP_URL` is only for tests. */
async function meta(path: string, body?: unknown): Promise<Row> {
  const form = body instanceof FormData, r = await fetch(`${process.env.WHATSAPP_URL ?? 'https://graph.facebook.com/v27.0'}/${path}`, {
    signal: AbortSignal.timeout(form ? 25_000 : 10_000), headers: { authorization: `Bearer ${env('ACCESS_TOKEN')}`, ...(body && !form ? { 'content-type': 'application/json' } : {}) }, ...(body ? { method: 'POST', body: form ? body : JSON.stringify(body) } : {}),
  }).catch(() => { throw new Silent(504, "WhatsApp didn't answer in time. The message may still arrive, so check before you send it again."); });
  const d: Row = await r.json().catch(() => ({}));
  if (!r.ok || d.error) { console.error('whatsapp:', r.status, d.error?.code, str(d.error?.message, 200)); throw new Fail(502, why(d.error)); }
  return d;
}

/* ---------- Receiving ---------- */
/** api/whatsapp. GET is Meta's question whether this address is ours, POST brings messages and states. Null: there is no such address. */
export async function whatsapp(req: Request, url: URL): Promise<Response | null> {
  if (!connected()) return null;
  if (req.method === 'GET') {
    const p = url.searchParams, hello = p.get('hub.challenge') ?? '';
    if (p.get('hub.mode') !== 'subscribe' || !same(p.get('hub.verify_token') ?? '', env('WEBHOOK_VERIFY_TOKEN')) || !/^[\w.-]{1,200}$/.test(hello)) throw new Fail(403, 'Not allowed.');
    return new Response(hello, { headers: { 'content-type': 'text/plain', 'x-content-type-options': 'nosniff', 'cache-control': 'no-store' } });
  }
  // Signed is what was sent, byte by byte. `same` takes equally long for every wrong answer.
  const raw = Buffer.from(await req.arrayBuffer()), want = `sha256=${createHmac('sha256', env('APP_SECRET')).update(raw).digest('hex')}`;
  if (!same(req.headers.get('x-hub-signature-256') ?? '', want)) throw new Fail(401, 'Not allowed.');
  let d: Row; try { d = parsed(raw.toString('utf8')); } catch { throw new Fail(400, 'That could not be read.'); }
  const came: Came[] = []; let fault: unknown;
  // One odd message must not hold up the others. What failed comes again: Meta repeats everything that got no 200, for up to seven days.
  const each = async (l: unknown, work: (x: Row) => Promise<unknown>) => { for (const x of Array.isArray(l) ? l : []) if (x && typeof x === 'object') await work(x).catch((e) => { fault = e; }); };
  if (d?.object === 'whatsapp_business_account') await each(d.entry, (e) => each(e.changes, async ({ field, value: v }) => {
    if (field !== 'messages' || String(v?.metadata?.phone_number_id) !== ours()) return;
    const who: Row[] = Array.isArray(v.contacts) ? v.contacts : [];
    await each(v.messages, async (m) => { const at = await take(m, who.find((c) => (m.from_user_id ? c.user_id === m.from_user_id : c.wa_id === m.from)) ?? (who.length === 1 ? who[0] : {})); if (at) came.push(at); });
    await each(v.statuses, state);
  }));
  if (came.length) await later(Promise.all([files(), ...came.map(notify)]), 4000);
  if (fault) throw fault;
  return json({ ok: true });
}

interface Came { thread: number; person: number; name: string; phone: string; text: string; sure: boolean }
/** The same message arrived twice at the same moment. The second one leaves nothing behind. */
class Twice extends Error {}
const digits = (v: unknown) => str(String(v ?? ''), 40).replace(/\D/g, ''), UNNAMED = 'Someone on WhatsApp';
const shown = (phone: string) => (/^1\d{10}$/.test(phone) ? `+1 ${phone.slice(1, 4)} ${phone.slice(4, 7)} ${phone.slice(7)}` : phone && `+${phone}`);
const line = (v: unknown, max: number) => str(String(v ?? '').replace(/\s+/g, ' '), max);
const FILES: Record<string, [string, string]> = { image: ['a photo', 'Photo'], sticker: ['a sticker', 'Sticker'], video: ['a video', 'Video'], audio: ['a voice note', 'Voice note'], document: ['a file', 'File'] };
const ENDING: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'video/mp4': 'mp4', 'audio/ogg': 'ogg', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/aac': 'aac', 'audio/amr': 'amr', 'application/pdf': 'pdf' };
/** What a message says: their words, a remark for Alex where there are none, and the file that belongs to it. */
function read(m: Row): { body: string; note: string; file?: { media: string; name: string; type: string } } {
  const x: Row = m[m.type] ?? {}, kind = FILES[m.type];
  if (m.type === 'text') return { body: str(x.body, 70_000), note: '' };
  if (kind && x.id) {
    const type = str(x.mime_type, 100).split(';')[0].trim().toLowerCase(), end = ENDING[type];
    return { body: str(x.caption, 10_000), note: m.type === 'audio' && x.voice === false ? 'Sent an audio file.' : `Sent ${kind[0]}.`, file: { media: str(String(x.id), 100), name: line(x.filename, 200) || `${kind[1]}${end ? `.${end}` : ''}`, type: /^[\w.+-]+\/[\w.+-]+$/.test(type) ? type : 'application/octet-stream' } };
  }
  if (m.type === 'location' && Number.isFinite(Number(x.latitude)) && Number.isFinite(Number(x.longitude))) return { body: [line(x.name, 200), line(x.address, 300), `https://www.google.com/maps?q=${Number(x.latitude)},${Number(x.longitude)}`].filter(Boolean).join('\n'), note: 'Sent a place.' };
  if (m.type === 'contacts' && Array.isArray(x)) return { body: x.slice(0, 10).map((c: Row) => [line(c?.name?.formatted_name, 200), ...(Array.isArray(c?.phones) ? c.phones.slice(0, 5).map((p: Row) => line(p?.phone, 40)) : [])].filter(Boolean).join(', ')).join('\n'), note: 'Sent a contact.' };
  const pressed = m.type === 'button' ? x.text : m.type === 'interactive' ? x.button_reply?.title ?? x.list_reply?.title : '';
  return pressed ? { body: str(pressed, 1000), note: '' } : { body: '', note: "Sent something we can't show. Ask them to send it as text or a photo." };
}
/** Keeps one message, once. Gives what Alex should hear about, or null. */
async function take(m: Row, c: Row): Promise<Came | null> {
  const id = str(m.id, 300), phone = digits(m.from ?? c.wa_id), theirs = str(m.from_user_id ?? c.user_id, 128) || phone, username = line(c.profile?.username, 100), to = `wa:${str(m[m.type]?.original_message_id ?? m[m.type]?.message_id, 300)}`;
  if (m.type === 'system') return moved(m.system ?? {}, theirs);
  if (!id || !theirs) return null;
  const about = `WHERE message_id = $1 AND direction = 'in' AND thread_id IN (SELECT thread_id FROM contacts WHERE theirs = $2)`;
  // Nothing new to answer, so these only change what is already here.
  if (m.type === 'reaction') { await q(`UPDATE messages SET headers = CASE WHEN $2::text = '' THEN headers - 'reaction' ELSE headers || jsonb_build_object('reaction', $2::text) END WHERE message_id = $1 AND thread_id IN (SELECT thread_id FROM contacts WHERE theirs = $3)`, [to, str(m.reaction?.emoji, 20), theirs]); return null; }
  if (m.type === 'revoke') { const r = await one(`UPDATE messages SET body = '', headers = '{"note": "They deleted this message."}' ${about} RETURNING id`, [to, theirs]); if (r) await q(`DELETE FROM attachments WHERE message_id = $1`, [r.id]); return null; }
  if (m.type === 'edit') { const x = read(m.edit?.message ?? {}); if (x.body) await q(`UPDATE messages SET body = $3, headers = headers || '{"edited": true}' ${about}`, [to, theirs, x.body]); return null; }
  if (await one(`SELECT 1 FROM messages WHERE message_id = $1`, [`wa:${id}`])) return null;
  const n = await tally(`wa:${sha(theirs).slice(0, 24)}`, 86_400);
  if (n > A_DAY.one + 1 || (await tally('wa:all', 86_400)) > A_DAY.all) { console.error('whatsapp: too many messages today, one was not kept'); return null; }
  // Meta gives whole seconds. Its end, so that an answer to something Alex sent in the same second comes after it.
  const x = n > A_DAY.one ? { body: '', note: `They sent more than ${A_DAY.one} messages today. What comes after this isn't kept.`, file: undefined } : read(m), sent = new Date(Math.min(Date.now(), Number(m.timestamp) * 1000 + 999 || Date.now()));
  return tx(async () => {
    await q(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`wa:${theirs}`]); // The first two messages of somebody new can arrive together.
    const t = await chat(theirs, phone, line(c.profile?.name, 100) || username || (phone ? `+${phone}` : UNNAMED), username);
    const row = await one(`INSERT INTO messages (thread_id, direction, from_name, subject, body, headers, message_id, in_reply_to, created_at) VALUES ($1,'in',$2,'WhatsApp',$3,$4,$5,$6,$7) ON CONFLICT (message_id) DO NOTHING RETURNING id`,
      [t.id, line(c.profile?.name, 100) || t.name, x.body, JSON.stringify({ ...(x.note ? { note: x.note } : {}), ...(x.file ? { media: x.file.media } : {}) }), `wa:${id}`, m.context?.id ? `wa:${str(m.context.id, 300)}` : null, sent]);
    if (!row) throw new Twice();
    if (x.file) await q(`INSERT INTO attachments (message_id, name, type, size) VALUES ($1,$2,$3,0)`, [row.id, x.file.name, x.file.type]); // The file itself comes in a moment, see `files`.
    await q(`UPDATE contacts SET last_in_at = GREATEST(last_in_at, $2::timestamptz) WHERE thread_id = $1`, [t.id, sent]);
    await q(`UPDATE threads SET last_at = now(), unread = true, folder = CASE WHEN folder = 'done' THEN 'inbox' ELSE folder END WHERE id = $1`, [t.id]);
    return t.folder === 'junk' ? null : { thread: Number(t.id), person: Number(t.person_id), name: t.name, phone: t.name.startsWith('+') ? '' : shown(phone), text: x.body || x.note, sure: t.client };
  }).catch((e) => { if (e instanceof Twice) return null; throw e; });
}
/** Their chat. Somebody new is a new person, even if the number looks known: only Alex says who they are (same.ts). */
async function chat(theirs: string, phone: string, name: string, username: string): Promise<Row> {
  const find = () => one(`SELECT t.id, t.folder, t.person_id, h.name, EXISTS (SELECT 1 FROM projects WHERE person_id = h.id) AS client FROM contacts c JOIN threads t ON t.id = c.thread_id JOIN people h ON h.id = t.person_id WHERE c.ours = $1 AND (c.theirs = $2 OR c.theirs = NULLIF($3, '') OR ($2 = $3 AND c.phone = $3)) ORDER BY c.theirs = $2 DESC LIMIT 1`, [ours(), theirs, phone]);
  const old = await find();
  if (old) {
    await q(`UPDATE contacts SET theirs = CASE WHEN $2 = $3 THEN theirs ELSE $2 END, phone = COALESCE(NULLIF($3, ''), phone), username = COALESCE(NULLIF($4, ''), username) WHERE thread_id = $1`, [old.id, theirs, phone, username]);
    if (phone) await q(`UPDATE people SET phone = $2 WHERE id = $1 AND COALESCE(phone, '') = ''`, [old.person_id, shown(phone)]);
    if (old.name === UNNAMED && name !== UNNAMED) { await q(`UPDATE people SET name = $2 WHERE id = $1`, [old.person_id, name]); old.name = name; }
    return old;
  }
  // Somebody who wrote to our number before this one is still the same person.
  const p = (await one(`SELECT t.person_id AS id FROM contacts c JOIN threads t ON t.id = c.thread_id WHERE c.theirs = $1 ORDER BY c.created_at DESC LIMIT 1`, [theirs])) ?? (await one(`INSERT INTO people (name, phone) VALUES ($1, $2) RETURNING id`, [name, shown(phone) || null]))!;
  const t = (await one(`INSERT INTO threads (person_id, subject, channel) VALUES ($1, 'WhatsApp', 'whatsapp') RETURNING id`, [p.id]))!;
  await q(`INSERT INTO contacts (thread_id, ours, theirs, phone, username) VALUES ($1,$2,$3,$4,$5)`, [t.id, ours(), theirs, phone || null, username || null]);
  return (await find())!;
}
/** They have a new phone number, and with it a new ID at Meta. The chat stays the same. If they hide the new number, the old one goes too: it may belong to somebody else soon, and the ID is enough. */
async function moved(s: Row, theirs: string): Promise<null> {
  const was = str(s.previous_user_id, 128) || theirs, phone = digits(s.wa_id), now = str(s.user_id, 128) || phone;
  if (was && now && was !== now) await q(`UPDATE contacts SET theirs = $3, phone = NULLIF($4, '') WHERE ours = $1 AND theirs = $2 AND NOT EXISTS (SELECT 1 FROM contacts WHERE ours = $1 AND theirs = $3)`, [ours(), was, now, phone]);
  return null;
}
/** States arrive in any order and more than once. They only ever go on: "sent" never replaces "failed", and nothing replaces "read". Our own number in it finds a message whose answer from Meta got lost. */
const ORDER = `ARRAY['sending','sent','failed','delivered','read']`;
async function state(s: Row) {
  const to = ({ sent: 'sent', delivered: 'delivered', read: 'read', played: 'read', failed: 'failed' } as Record<string, string>)[s.status], own = String(s.biz_opaque_callback_data ?? '').match(/^gerz-(\d{1,15})$/)?.[1] ?? null;
  if (to && s.id) await q(`UPDATE messages SET status = $3::text, error = $4, message_id = COALESCE(message_id, $1) WHERE direction = 'out' AND (message_id = $1 OR (id = $2::bigint AND message_id IS NULL AND thread_id IN (SELECT thread_id FROM contacts))) AND array_position(${ORDER}, status) < array_position(${ORDER}, $3::text)`, [`wa:${str(s.id, 300)}`, own, to, to === 'failed' ? why(s.errors?.[0]) : null]);
}
/** One email for a conversation in ten minutes: people write in many short messages. */
async function notify(c: Came) {
  if ((await tally(`wa:told:${c.thread}`, 600)) > 1) return;
  await tellAlex(chatLetter({ name: c.name, phone: c.phone, text: c.text, url: `https://www.gerz.dev/admin#${c.thread}` }), undefined, c.sure ? 'clients' : 'back', c.sure ? c.person : undefined);
}

/**
 * Fetches photos, voice notes and files. Meta keeps them for seven days. It runs after the answer, and again whenever the inbox opens, for what didn't work the first time.
 * Files of people who aren't clients count toward the same daily share as those in emails.
 */
export async function files() {
  if (!connected()) return;
  for (const f of await q(`UPDATE messages m SET headers = m.headers || jsonb_build_object('tries', COALESCE((m.headers->>'tries')::int, 0) + 1, 'tried', now()) WHERE m.id IN (SELECT id FROM messages WHERE headers ? 'media' AND COALESCE((headers->>'tried')::timestamptz, 'epoch') < now() - interval '1 minute' ORDER BY id LIMIT 10 FOR UPDATE SKIP LOCKED)
      RETURNING m.id, m.headers->>'media' AS media, (m.headers->>'tries')::int AS tries, (SELECT EXISTS (SELECT 1 FROM projects p WHERE p.person_id = t.person_id) FROM threads t WHERE t.id = m.thread_id) AS client`)) {
    const done = (size: number, data: Buffer | null) => tx(async () => { await q(`UPDATE attachments SET size = $2, data = $3 WHERE message_id = $1`, [f.id, size, data]); await q(`UPDATE messages SET headers = headers - 'media' - 'tries' - 'tried' WHERE id = $1`, [f.id]); });
    try {
      const at = await meta(`${encodeURIComponent(f.media)}?phone_number_id=${ours()}`), size = Number(at.file_size) || 0;
      if (size > LARGEST) { await done(size, null); continue; }
      const r = await fetch(String(at.url), { headers: { authorization: `Bearer ${env('ACCESS_TOKEN')}` }, signal: AbortSignal.timeout(20_000) }), data = r.ok ? Buffer.from(await r.arrayBuffer()) : null;
      if (!data?.length) throw new Error(`the file gave ${r.status}`);
      await done(data.length, data.length <= LARGEST && (f.client || (await spare(data.length))) ? data : null);
    } catch (e) { console.error('whatsapp: a file could not be fetched:', (e as Error).message); if (f.tries >= 5) await done(0, null); }
  }
}

/* ---------- Answering ---------- */
/** What Meta approved: "I have an answer about {{project}}. Reply here and I'll send it." Here it is only for showing; Meta sends its own. */
const project = async (person: number) => line((await one(`SELECT name FROM projects WHERE person_id = $1 AND phase <> 'ended' ORDER BY id DESC LIMIT 1`, [person]))?.name, 60) || 'your project';
const prepared = (about: string) => `I have an answer about ${about}. Reply here and I'll send it.`;
/** For the conversation in the admin: until when Alex can answer, what can go out after that, and when it last did. */
export async function chatOf(thread: number, person: number) {
  const c = await one(`SELECT c.*, (SELECT max(created_at) FROM messages WHERE thread_id = c.thread_id AND direction = 'out' AND headers ? 'template' AND status <> 'failed' AND created_at > COALESCE(c.last_in_at, 'epoch')) AS asked FROM contacts c WHERE c.thread_id = $1`, [thread]);
  return { phone: shown(c?.phone ?? ''), username: c?.username ?? null, until: c?.last_in_at && c.ours === ours() ? new Date(+new Date(c.last_in_at) + WINDOW).toISOString() : null, ask: env('TEMPLATE') ? prepared(await project(person)) : null, asked: c?.asked ?? null };
}
export interface Photo { name: string; type: string; data: Buffer }
/** Only ever called when Alex presses Send. `ask` sends the prepared sentence instead of a text, for after the 24 hours. */
export async function sendChat(threadId: number, text: string, o: { ask?: boolean; photo?: Photo } = {}): Promise<number> {
  if (!connected()) throw new Fail(503, GONE);
  if (text.length > LONGEST) throw new Fail(400, `WhatsApp takes ${LONGEST.toLocaleString('en-US')} characters at most. This has ${text.length.toLocaleString('en-US')}.`);
  if (o.ask && !env('TEMPLATE')) throw new Fail(409, "There is no prepared sentence yet. Write them an email.");
  // As with emails: the conversation is held for a moment, the message is written down first, and sending comes after that.
  const { c, m, about } = await tx(async () => {
    const t = await one(`SELECT id, person_id FROM threads WHERE id = $1 AND channel = 'whatsapp' FOR UPDATE`, [threadId]), c = t && (await one(`SELECT * FROM contacts WHERE thread_id = $1`, [threadId]));
    if (!t || !c) throw new Fail(404, 'That conversation is gone.');
    const about = o.ask ? await project(t.person_id) : '', body = o.ask ? prepared(about) : text;
    if (o.ask) { if (await one(`SELECT 1 FROM messages WHERE thread_id = $1 AND headers ? 'template' AND status <> 'failed' AND created_at > COALESCE($2::timestamptz, 'epoch')`, [threadId, c.last_in_at])) throw new Fail(409, 'You already asked them to write back.'); }
    else if (c.ours !== ours() || !c.last_in_at || Date.now() - +new Date(c.last_in_at) > WINDOW) throw new Fail(409, WHY[0][1]);
    else if (await one(`SELECT 1 FROM messages m WHERE thread_id = $1 AND direction = 'out' AND body = $2 AND status <> 'failed' AND created_at > now() - interval '15 minutes' AND COALESCE((SELECT max(size) FROM attachments WHERE message_id = m.id), 0) = $3`, [threadId, body, o.photo?.data.length ?? 0])) throw new Fail(409, 'You already sent exactly this a moment ago.');
    const m = (await one(`INSERT INTO messages (thread_id, direction, from_name, subject, body, headers, status) VALUES ($1,'out','Alex Gerzon','WhatsApp',$2,$3,'sending') RETURNING id`, [threadId, body, JSON.stringify({ ...(o.ask ? { template: env('TEMPLATE') } : {}), ...(o.photo && !body ? { note: 'A photo.' } : {}) })]))!;
    if (o.photo) await q(`INSERT INTO attachments (message_id, name, type, size, data) VALUES ($1,$2,$3,$4,$5)`, [m.id, o.photo.name, o.photo.type, o.photo.data.length, o.photo.data]);
    return { c, m: { ...m, person: t.person_id } as Row, about };
  });
  try {
    let what: Row = { type: 'text', text: { preview_url: false, body: text } };
    if (o.ask) what = { type: 'template', template: { name: env('TEMPLATE'), language: { code: env('TEMPLATE_LANGUAGE') || 'en_US' }, components: [{ type: 'body', parameters: [{ type: 'text', parameter_name: 'project', text: about }] }] } };
    if (o.photo) {
      const f = new FormData(); f.set('messaging_product', 'whatsapp'); f.set('type', o.photo.type); f.set('file', new Blob([new Uint8Array(o.photo.data)], { type: o.photo.type }), o.photo.name);
      what = { type: 'image', image: { id: (await meta(`${ours()}/media`, f).catch((e) => { throw e instanceof Silent ? new Fail(504, "The photo didn't get through. Try again.") : e; })).id, ...(text ? { caption: text } : {}) } };
    }
    // Without the plus Meta puts our own country in front of the number.
    const r = await meta(`${ours()}/messages`, { messaging_product: 'whatsapp', recipient_type: 'individual', ...(c.phone ? { to: `+${c.phone}` } : { recipient: c.theirs }), biz_opaque_callback_data: `gerz-${m.id}`, ...what }), id = str(r.messages?.[0]?.id, 300);
    // A state can be faster than this line, and it knows more.
    await q(`UPDATE messages SET status = CASE WHEN status = 'sending' THEN 'sent' ELSE status END, message_id = COALESCE(message_id, $2) WHERE id = $1`, [m.id, id ? `wa:${id}` : null]);
  } catch (e) {
    if (!(e instanceof Silent)) await q(`UPDATE messages SET status = 'failed', error = $2 WHERE id = $1 AND status = 'sending'`, [m.id, (e as Error).message]);
    throw e;
  }
  await wasAnswered(threadId, m.person);
  return Number(m.id);
}

/** The entry in the admin: whether it works, asked anew each time it is opened. */
export async function status() {
  const gone = lacking(), heard = (await one(`SELECT max(last_in_at) AS at FROM contacts`))?.at ?? null;
  if (gone.length) return { on: false, why: `Still missing in Vercel: ${gone.join(', ')}.`, heard };
  try { const n = await meta(`${ours()}?fields=display_phone_number,verified_name`); return { on: true, number: line(n.display_phone_number, 40), name: line(n.verified_name, 100), ask: !!env('TEMPLATE'), heard }; }
  catch (e) { return { on: false, why: e instanceof Silent ? "Meta didn't answer. Look again in a few minutes." : (e as Error).message, heard }; }
}
