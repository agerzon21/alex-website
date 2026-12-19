import { createHmac } from 'node:crypto';
import { toPlain, toWhatsApp } from '../src/shared/markup.js';
import { CHATS, type Chat } from '../src/shared/chats.js';
import { one, q, tx, type Row } from './db.js';
import { chatLetter } from './letters.js';
import { spare, tellAlex, wasAnswered } from './mail.js';
import { honest } from './shapes.js';
import { CAME, chatKind } from './sort.js';
import { Fail, parsed, same, sha, str, tally } from './util.js';

/**
 * What WhatsApp (whatsapp.ts) and Instagram (instagram.ts) have in common. Both come from Meta: signed notes in, a key to answer with, and 24 hours for it.
 * One chat is one conversation (`contacts`). Alex presses Send for everything that goes out; nothing here answers by itself.
 */
export interface Channel {
  key: Chat;
  /** Stands before every ID and counter of this channel, so two channels never meet. */ mark: string;
  on: () => boolean;
  /** Meta's ID of our own number or account. Empty without keys. */ ours: () => string | Promise<string>;
  /** Meta's error in plain words. */ why: (e: Row | undefined) => string;
  /** What Alex reads when the 24 hours are over. */ over: string;
  /** Throws if a text is too long. */ fits: (text: string) => void;
  /** What can still go out after the 24 hours, if anything. */ prepared?: (person: number) => Promise<Prepared | null>;
  /** Gives one message to Meta and returns Meta's ID for it. */ out: (to: Row, id: number, what: { text: string; photo?: Photo; ready?: Prepared | null }) => Promise<string>;
  /** One file, wherever Meta keeps it. Without data it was too large. */ file: (media: string) => Promise<{ size: number; data: Buffer | null; type?: string }>;
}
export interface Prepared { name: string; about: string; text: string }
export interface Photo { name: string; type: string; data: Buffer }
/** One message as both channels give it on: their words, a remark for Alex where there are none, and the files that belong to it. */
export interface Said { body: string; note: string; files?: { media: string; name: string; type: string }[] }
export interface Word extends Said { id: string; theirs: string; phone?: string; name?: string; username?: string; sent: Date; answers?: string }
export interface Came { thread: number; person: number; phone: string; text: string; sure: boolean }

const WINDOW = 24 * 3_600_000;
/** A file larger than this isn't kept, as with emails. */
export const LARGEST = 4_000_000;
/** So many messages from one person, and from everybody, are kept in a day. A full database would stop the whole site. */
const A_DAY = { one: 300, all: 5000 };
export const line = (v: unknown, max: number) => str(String(v ?? '').replace(/\s+/g, ' '), max);
export const unnamed = (c: Channel) => `Someone on ${CHATS[c.key]}`;
export const shown = (phone: string) => (/^1\d{10}$/.test(phone) ? `+1 ${phone.slice(1, 4)} ${phone.slice(4, 7)} ${phone.slice(7)}` : phone && `+${phone}`);

/* ---------- Talking to Meta ---------- */
/** Meta said nothing, so nobody knows whether it happened. */
export class Silent extends Fail {}
export async function ask(c: Channel, url: string, key: string, body?: unknown): Promise<Row> {
  const form = body instanceof FormData, r = await fetch(url, {
    signal: AbortSignal.timeout(form ? 25_000 : 10_000), headers: { ...(key ? { authorization: `Bearer ${key}` } : {}), ...(body && !form ? { 'content-type': 'application/json' } : {}) }, ...(body ? { method: 'POST', body: form ? body : JSON.stringify(body) } : {}),
  }).catch(() => { throw new Silent(504, `${CHATS[c.key]} didn't answer in time. The message may still arrive, so check before you send it again.`); });
  const d: Row = await r.json().catch(() => ({}));
  if (!r.ok || d.error) { console.error(`${c.key}:`, r.status, d.error?.code, d.error?.error_subcode ?? '', str(d.error?.message, 200)); throw new Fail(502, c.why(d.error)); }
  return d;
}
/** Where Meta keeps files. Nothing is ever fetched from anywhere else, whatever a message or a redirect says. The two addresses are only for tests. */
const metas = (u: URL) => (u.protocol === 'https:' && !u.port && /\.(fbsbx\.com|fbcdn\.net|cdninstagram\.com)$/.test(u.hostname)) || [process.env.WHATSAPP_URL, process.env.INSTAGRAM_URL].some((t) => t && new URL(t).origin === u.origin);
/** Fetches what lies behind a link from Meta. Every redirect is checked like the link itself, and the key only goes to the first address. */
export async function download(url: string, headers: Record<string, string> = {}): Promise<{ size: number; data: Buffer | null; type?: string }> {
  const signal = AbortSignal.timeout(20_000); let at = new URL(url), r!: Response;
  for (let hop = 0; ; hop++) {
    if (!metas(at) || hop > 3) throw new Error(`no file is fetched from ${at.hostname}`);
    r = await fetch(at, { headers: hop ? {} : headers, signal, redirect: 'manual' });
    const next = r.status >= 300 && r.status < 400 && r.headers.get('location'); if (!next) break;
    await r.body?.cancel(); at = new URL(next, at);
  }
  const type = (r.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase() || undefined, size = Number(r.headers.get('content-length')) || 0;
  if (r.ok && size > LARGEST) { await r.body?.cancel(); return { size, data: null, type }; }
  const data = r.ok ? Buffer.from(await r.arrayBuffer()) : null;
  if (!data?.length) throw new Error(`the file gave ${r.status}`);
  return { size: data.length, data: data.length <= LARGEST ? data : null, type };
}

/* ---------- Receiving ---------- */
/** GET is Meta's question whether this address is ours: the answer is ready. POST brings news, and only what Meta signed comes back from here. */
export async function heard(req: Request, url: URL, word: string, secrets: string[]): Promise<Response | Row> {
  if (req.method === 'GET') {
    const p = url.searchParams, hello = p.get('hub.challenge') ?? '';
    if (p.get('hub.mode') !== 'subscribe' || !same(p.get('hub.verify_token') ?? '', word) || !/^[\w.-]{1,200}$/.test(hello)) throw new Fail(403, 'Not allowed.');
    return new Response(hello, { headers: { 'content-type': 'text/plain', 'x-content-type-options': 'nosniff', 'cache-control': 'no-store' } });
  }
  // Signed is what was sent, byte by byte. `same` takes equally long for every wrong answer.
  const raw = Buffer.from(await req.arrayBuffer()), signed = req.headers.get('x-hub-signature-256') ?? '';
  if (!secrets.map((s) => same(signed, `sha256=${createHmac('sha256', s).update(raw).digest('hex')}`)).includes(true)) throw new Fail(401, 'Not allowed.');
  try { return parsed(raw.toString('utf8')) ?? {}; } catch { throw new Fail(400, 'That could not be read.'); }
}
/** One odd message must not hold up the others. What failed comes again: Meta repeats everything that got no 200, for days. */
export function careful() {
  let fault: unknown;
  return { each: async (l: unknown, work: (x: Row) => Promise<unknown>) => { for (const x of Array.isArray(l) ? l : []) if (x && typeof x === 'object') await work(x).catch((e) => { fault = e; }); }, end: () => { if (fault) throw fault; } };
}

/** The same message arrived twice at the same moment. The second one leaves nothing behind. */
class Twice extends Error {}
async function put(c: Channel, thread: number, w: Word, from: string, out = false) {
  const row = await one(`INSERT INTO messages (thread_id, direction, from_name, subject, body, headers, message_id, in_reply_to, created_at, status) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT (message_id) DO NOTHING RETURNING id`,
    [thread, out ? 'out' : 'in', from, CHATS[c.key], w.body, JSON.stringify({ ...(w.note ? { note: w.note } : {}), ...(out ? { app: true } : {}), ...(w.files?.length ? { media: w.files.map((f) => f.media) } : {}) }), `${c.mark}:${w.id}`, w.answers ? `${c.mark}:${w.answers}` : null, w.sent, out ? 'sent' : 'received']);
  if (!row) throw new Twice();
  for (const f of w.files ?? []) await q(`INSERT INTO attachments (message_id, name, type, size) VALUES ($1,$2,$3,0)`, [row.id, honest(f.name), f.type]); // The files themselves come in a moment, see `files`.
}
const once = (e: unknown) => { if (e instanceof Twice) return null; throw e; };
/** Keeps one message, once. Gives what Alex should hear about, or null. */
export async function take(c: Channel, w: Word): Promise<Came | null> {
  if (!w.id || !w.theirs || (await one(`SELECT 1 FROM messages WHERE message_id = $1`, [`${c.mark}:${w.id}`]))) return null;
  const n = await tally(`${c.mark}:${sha(w.theirs).slice(0, 24)}`, 86_400);
  if (n > A_DAY.one + 1 || (await tally(`${c.mark}:all`, 86_400)) > A_DAY.all) { console.error(`${c.key}: too many messages today, one was not kept`); return null; }
  const x: Word = n > A_DAY.one ? { ...w, body: '', note: `They sent more than ${A_DAY.one} messages today. What comes after this isn't kept.`, files: [] } : w, phone = w.phone ?? '';
  const ours = await c.ours(), name = w.name || w.username || (phone ? `+${phone}` : unnamed(c));
  const came = await tx(async () => {
    await q(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`${c.mark}:${w.theirs}`]); // The first two messages of somebody new can arrive together.
    const t = await chat(c, ours, w, phone, name);
    await put(c, t.id, x, w.name || t.name);
    await q(`UPDATE contacts SET last_in_at = GREATEST(last_in_at, $2::timestamptz) WHERE thread_id = $1`, [t.id, w.sent]);
    const now = await one(`UPDATE threads SET ${CAME(true)} WHERE id = $1 RETURNING folder` /* Done, and the assistant's own Spam, come back to the inbox (sort.ts). */, [t.id]);
    return now?.folder === 'junk' ? null : { thread: Number(t.id), person: Number(t.person_id), phone: t.name.startsWith('+') ? '' : shown(phone), text: x.body || x.note, sure: t.client };
  }).catch(once);
  // Somebody new whose number WhatsApp gave is exactly somebody else's: one person at once, and the conversation says so with Undo (same.ts autoJoin).
  if (came && phone && (await one(`SELECT count(*)::int AS n FROM messages m JOIN threads t ON t.id = m.thread_id WHERE t.person_id = $1`, [came.person]))?.n === 1) {
    const j = await (await import('./same.js')).autoJoin(came.person);
    if (j && j.into !== came.person) return { ...came, person: j.into };
  }
  return came;
}
/** Their chat. Somebody new is a new person, even if the number or the name looks known: only Alex says who they are (same.ts). */
async function chat(c: Channel, ours: string, { theirs, username }: Word, phone: string, name: string): Promise<Row> {
  const find = () => one(`SELECT t.id, t.folder, t.person_id, h.name, EXISTS (SELECT 1 FROM projects WHERE person_id = h.id) AS client FROM contacts c JOIN threads t ON t.id = c.thread_id JOIN people h ON h.id = t.person_id WHERE t.channel = $4 AND c.ours = $1 AND (c.theirs = $2 OR c.theirs = NULLIF($3, '') OR ($2 = $3 AND c.phone = $3)) ORDER BY c.theirs = $2 DESC LIMIT 1`, [ours, theirs, phone, c.key]);
  const old = await find();
  if (old) {
    await q(`UPDATE contacts SET theirs = CASE WHEN $2 = $3 THEN theirs ELSE $2 END, phone = COALESCE(NULLIF($3, ''), phone), username = COALESCE(NULLIF($4, ''), username) WHERE thread_id = $1`, [old.id, theirs, phone, username ?? '']);
    if (phone) await q(`UPDATE people SET phone = $2 WHERE id = $1 AND COALESCE(phone, '') = ''`, [old.person_id, shown(phone)]);
    if (old.name === unnamed(c) && name !== old.name) { await q(`UPDATE people SET name = $2 WHERE id = $1`, [old.person_id, name]); old.name = name; }
    return old;
  }
  // Somebody who wrote to our number before this one is still the same person.
  const p = (await one(`SELECT t.person_id AS id FROM contacts c JOIN threads t ON t.id = c.thread_id WHERE c.theirs = $1 AND t.channel = $2 ORDER BY c.created_at DESC LIMIT 1`, [theirs, c.key])) ?? (await one(`INSERT INTO people (name, phone) VALUES ($1, $2) RETURNING id`, [name, shown(phone) || null]))!;
  const kind = await chatKind(c.key, name, phone); // Alex trying his own number goes straight to Unrelated (sort.ts).
  const t = (await one(`INSERT INTO threads (person_id, subject, channel, folder, kind) VALUES ($1, $2, $3, $4, $5) RETURNING id`, [p.id, CHATS[c.key], c.key, kind ? 'junk' : 'inbox', kind]))!;
  await q(`INSERT INTO contacts (thread_id, ours, theirs, phone, username) VALUES ($1,$2,$3,$4,$5)`, [t.id, ours, theirs, phone || null, username || null]);
  return (await find())!;
}
/** What Alex wrote in the app itself, so that the conversation here is whole. Only in chats that are already here. */
export async function took(c: Channel, w: Word): Promise<void> {
  const ours = await c.ours();
  await tx(async () => {
    const t = await one(`SELECT t.id, t.person_id FROM contacts c JOIN threads t ON t.id = c.thread_id WHERE t.channel = $1 AND c.ours = $2 AND c.theirs = $3 FOR UPDATE OF t`, [c.key, ours, w.theirs]);
    if (!t || !w.id || (await one(`SELECT 1 FROM messages WHERE message_id = $1`, [`${c.mark}:${w.id}`]))) return;
    // Sent from here, and Meta's note is faster than its answer, or the answer got lost.
    if (await one(`UPDATE messages SET message_id = $2, status = CASE WHEN status = 'read' THEN status ELSE 'sent' END, error = NULL WHERE id = (SELECT id FROM messages WHERE thread_id = $1 AND direction = 'out' AND message_id IS NULL AND status IN ('sending','sent') AND body = $3 AND created_at > now() - interval '1 hour' ORDER BY id LIMIT 1) RETURNING id`, [t.id, `${c.mark}:${w.id}`, w.body])) return;
    await put(c, t.id, w, 'Alex Gerzon', true);
    if (!(await one(`SELECT 1 FROM messages WHERE thread_id = $1 AND direction = 'in' AND created_at > $2`, [t.id, w.sent]))) await wasAnswered(t.id, t.person_id);
  }).catch(once);
}
/* These only change what is already here, because there is nothing new to answer. */
const OF = `message_id = $1 AND thread_id IN (SELECT thread_id FROM contacts WHERE theirs = $2)`;
export const reacted = (c: Channel, id: string, theirs: string, sign: string) => q(`UPDATE messages SET headers = CASE WHEN $3::text = '' THEN headers - 'reaction' ELSE headers || jsonb_build_object('reaction', $3::text) END WHERE ${OF}`, [`${c.mark}:${id}`, theirs, sign]);
export const edited = (c: Channel, id: string, theirs: string, body: string) => q(`UPDATE messages SET body = $3, headers = headers || '{"edited": true}' WHERE ${OF} AND direction = 'in'`, [`${c.mark}:${id}`, theirs, body]);
export async function deleted(c: Channel, id: string, theirs: string) {
  const r = await one(`UPDATE messages SET body = '', headers = jsonb_build_object('note', CASE WHEN direction = 'in' THEN 'They' ELSE 'You' END || ' deleted this message.') WHERE ${OF} RETURNING id`, [`${c.mark}:${id}`, theirs]);
  if (r) await q(`DELETE FROM attachments WHERE message_id = $1`, [r.id]);
}
/** One email for a conversation in ten minutes: people write in many short messages. */
export async function notify(c: Channel, x: Came) {
  if ((await tally(`${c.mark}:told:${x.thread}`, 600)) > 1) return;
  const name = (await one(`SELECT name FROM people WHERE id = $1`, [x.person]))?.name ?? unnamed(c);
  await tellAlex(chatLetter({ on: CHATS[c.key], name, phone: x.phone, text: x.text, url: `https://www.gerz.dev/admin#${x.thread}` }), undefined, x.sure ? 'clients' : 'back', x.sure ? x.person : undefined);
}
/**
 * Fetches photos, voice notes and files, which Meta keeps only for a while. It runs after the answer, and again whenever the inbox opens, for what didn't work the first time.
 * Files of people who aren't clients count toward the same daily share as those in emails.
 */
export async function fetchFiles(c: Channel) {
  if (!c.on()) return;
  for (const m of await q(`UPDATE messages m SET headers = m.headers || jsonb_build_object('tries', COALESCE((m.headers->>'tries')::int, 0) + 1, 'tried', now()) WHERE m.id IN (SELECT x.id FROM messages x JOIN threads t ON t.id = x.thread_id WHERE x.headers ? 'media' AND t.channel = $1 AND COALESCE((x.headers->>'tried')::timestamptz, 'epoch') < now() - interval '1 minute' ORDER BY x.id LIMIT 10 FOR UPDATE OF x SKIP LOCKED)
      RETURNING m.id, m.headers->'media' AS media, (m.headers->>'tries')::int AS tries, (SELECT EXISTS (SELECT 1 FROM projects p WHERE p.person_id = t.person_id) FROM threads t WHERE t.id = m.thread_id) AS client`, [c.key])) {
    const list = await q(`SELECT id, name, type, size FROM attachments WHERE message_id = $1 ORDER BY id`, [m.id]); let left = false;
    for (const [i, media] of (Array.isArray(m.media) ? m.media : [m.media]).entries()) {
      const a = list[i]; if (!a || a.size) continue;
      try {
        const f = await c.file(String(media)), keep = f.data && (m.client || (await spare(f.size))) ? f.data : null, type = !f.type || (a.type.startsWith('audio/') && f.type === 'video/mp4') ? a.type : f.type; // A voice note can come as a film without a picture.
        await q(`UPDATE attachments SET size = $2, data = $3, type = $4, name = $5 WHERE id = $1`, [a.id, f.size, keep, type, named(a.name, type)]);
      } catch (e) { left = true; console.error(`${c.key}: a file could not be fetched:`, (e as Error).message); }
    }
    if (!left || m.tries >= 5) await q(`UPDATE messages SET headers = headers - 'media' - 'tries' - 'tried' WHERE id = $1`, [m.id]);
  }
}
const ENDING: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'video/mp4': 'mp4', 'audio/ogg': 'ogg', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/aac': 'aac', 'audio/amr': 'amr', 'application/pdf': 'pdf' };
/** A file that came without a name gets an ending that fits. */
export const named = (name: string, type: string) => (/\.\w+$/.test(name) || !ENDING[type] ? name : `${name}.${ENDING[type]}`);

/* ---------- Answering ---------- */
/** For the conversation in the admin: until when Alex can answer, what can go out after that, and when it last did. */
export async function chatOf(c: Channel, thread: number, person: number) {
  const r = await one(`SELECT c.*, (SELECT max(created_at) FROM messages WHERE thread_id = c.thread_id AND direction = 'out' AND headers ? 'template' AND status <> 'failed' AND created_at > COALESCE(c.last_in_at, 'epoch')) AS asked FROM contacts c WHERE c.thread_id = $1`, [thread]), ours = await Promise.resolve(c.ours()).catch(() => '');
  return { phone: shown(r?.phone ?? ''), username: r?.username ?? null, until: r?.last_in_at && r.ours === ours ? new Date(+new Date(r.last_in_at) + WINDOW).toISOString() : null, ask: (await c.prepared?.(person))?.text ?? null, asked: r?.asked ?? null };
}
/** Only ever called when Alex presses Send. `ask` sends the prepared sentence instead of a text, for after the 24 hours. */
export async function sendChat(c: Channel, threadId: number, text: string, o: { ask?: boolean; photo?: Photo; /** The last message Alex had on the screen. */ seen?: number } = {}): Promise<number> {
  if (!c.on()) throw new Fail(503, `${CHATS[c.key]} isn't connected.`);
  // What is stored is what Alex typed; what goes out is the channel's own version of its formatting (src/shared/markup.ts).
  const said = c.key === 'whatsapp' ? toWhatsApp(text) : toPlain(text);
  c.fits(said);
  const ours = await c.ours();
  // As with emails: the conversation is held for a moment, the message is written down first, and sending comes after that.
  const { to, m, ready } = await tx(async () => {
    const t = await one(`SELECT id, person_id FROM threads WHERE id = $1 AND channel = $2 FOR UPDATE`, [threadId, c.key]), to = t && (await one(`SELECT * FROM contacts WHERE thread_id = $1`, [threadId]));
    if (!t || !to) throw new Fail(404, 'That conversation is gone.');
    const ready = o.ask ? await c.prepared?.(t.person_id) : null, body = ready?.text ?? text;
    if (o.ask) {
      if (!ready) throw new Fail(409, 'There is no prepared sentence yet. Write them an email.');
      if (await one(`SELECT 1 FROM messages WHERE thread_id = $1 AND headers ? 'template' AND status <> 'failed' AND created_at > COALESCE($2::timestamptz, 'epoch')`, [threadId, to.last_in_at])) throw new Fail(409, 'You already asked them to write back.');
    } else if (to.ours !== ours || !to.last_in_at || Date.now() - +new Date(to.last_in_at) > WINDOW) throw new Fail(409, c.over);
    else if (await one(`SELECT 1 FROM messages m WHERE thread_id = $1 AND direction = 'out' AND body = $2 AND status <> 'failed' AND created_at > now() - interval '15 minutes' AND COALESCE((SELECT max(size) FROM attachments WHERE message_id = m.id), 0) = $3`, [threadId, body, o.photo?.data.length ?? 0])) throw new Fail(409, 'You already sent exactly this a moment ago.');
    const m = (await one(`INSERT INTO messages (thread_id, direction, from_name, subject, body, headers, status) VALUES ($1,'out','Alex Gerzon',$4,$2,$3,'sending') RETURNING id`, [threadId, body, JSON.stringify({ ...(ready ? { template: ready.name } : {}), ...(o.photo && !body ? { note: 'A photo.' } : {}) }), CHATS[c.key]]))!;
    if (o.photo) await q(`INSERT INTO attachments (message_id, name, type, size, data) VALUES ($1,$2,$3,$4,$5)`, [m.id, o.photo.name, o.photo.type, o.photo.data.length, o.photo.data]);
    return { to, m: { ...m, person: t.person_id } as Row, ready };
  });
  try {
    const id = await c.out(to, Number(m.id), { text: said, photo: o.photo, ready }), full = id ? `${c.mark}:${id}` : null;
    if (full) await q(`DELETE FROM messages WHERE message_id = $1 AND id <> $2 AND headers ? 'app'`, [full, m.id]); // Meta's own note about this message was faster and looked like one from the app.
    // A state can be faster than this line, and it knows more.
    await q(`UPDATE messages SET status = CASE WHEN status = 'sending' THEN 'sent' ELSE status END, message_id = COALESCE(message_id, $2) WHERE id = $1`, [m.id, full]);
  } catch (e) {
    if (!(e instanceof Silent)) await q(`UPDATE messages SET status = 'failed', error = $2 WHERE id = $1 AND status = 'sending'`, [m.id, (e as Error).message]);
    throw e;
  }
  await wasAnswered(threadId, m.person, Math.min(o.seen ?? Infinity, Number(m.id)));
  return Number(m.id);
}
/** When the last message came in on this channel. */
export const lastHeard = async (c: Channel) => (await one(`SELECT max(c.last_in_at) AS at FROM contacts c JOIN threads t ON t.id = c.thread_id WHERE t.channel = $1`, [c.key]))?.at ?? null;

/* ---------- Where a chat came from ---------- */
/** What Meta says about how a chat began: an ad (click-to-message; `ad` is its ID, no campaign is sent), or a link with our code (ig.me/m/…?ref=, wa.me with the code in its words). */
export interface Referral { ad: string; title: string; ref: string; url: string }
/**
 * Instagram puts `referral` in the message, or, for a chat that was already open, in a `messaging_referral` event of its own: { ref, ad_id, source: 'ADS' | 'SHORTLINK(S)', type: 'OPEN_THREAD', ads_context_data: { ad_title, … } }.
 * WhatsApp puts it in the message: { source_url, source_id, source_type: 'ad' | 'post', headline, ctwa_clid }.
 */
export const referral = (r: Row | undefined): Referral | null => {
  if (!r || typeof r !== 'object') return null;
  const ad = str(String(r.ad_id ?? (r.source_type === 'ad' ? r.source_id ?? '' : '')), 40).replace(/[^\w-]/g, ''), x: Referral = { ad, title: line(r.ads_context_data?.ad_title ?? r.headline, 100), ref: str(String(r.ref ?? ''), 100), url: str(String(r.source_url ?? ''), 300) };
  return x.ad || /^[A-Z2-7]{8}$/i.test(x.ref) ? x : null;
};
/**
 * Gives the person of this chat the visit it came from, as the form does (people.visit_id), unless they already have one: the visit whose code the link carried,
 * or, for an ad, a visit of its own that stands for the click (channel instagram-ads, or facebook-ads for a WhatsApp ad shown on Facebook). The reports then count them there.
 */
export async function credit(c: Channel, theirs: string, r: Referral | null, at: Date): Promise<void> {
  if (!r || !theirs) return;
  // As for an email with the code (mail.ts receive): never somebody Alex added or a client with a project, whose ideas and money came long before this ad. Nor anybody who has a visit already.
  const t = await one(`SELECT t.person_id FROM contacts x JOIN threads t ON t.id = x.thread_id JOIN people h ON h.id = t.person_id WHERE x.ours = $1 AND x.theirs = $2 AND t.channel = $3 AND t.folder <> 'junk'
    AND h.visit_id IS NULL AND NOT h.by_hand AND NOT EXISTS (SELECT 1 FROM projects WHERE person_id = h.id)`, [await c.ours(), theirs, c.key]);
  if (!t) return;
  const code = /^[A-Z2-7]{8}$/i.test(r.ref) ? r.ref.toLowerCase() : '', v = code ? await one(`SELECT id FROM visits WHERE left(id, 8) = $1 OR (id LIKE 'early%' AND substr(id, 6, 8) = $1) ORDER BY started_at DESC LIMIT 1`, [code]) : undefined;
  if (v) { await q(`UPDATE people SET visit_id = $2 WHERE id = $1 AND visit_id IS NULL`, [t.person_id, v.id]); return; }
  if (!r.ad) return;
  const channel = c.key === 'instagram' || /instagram/i.test(r.url) ? 'instagram-ads' : 'facebook-ads', id = `${c.mark}ad-${sha(`${theirs}:${r.ad}`).slice(0, 24)}`, name = r.title || `Ad ${r.ad}`, source = channel === 'instagram-ads' ? 'Instagram' : 'Facebook';
  // A person who wrote is no robot: it counts as a visit with time on it and an idea.
  await q(`INSERT INTO visits (id, started_at, last_at, landing, source, medium, campaign, ad, clicked, ad_source, channel, detail, seconds, lead) VALUES ($1, $2, $2, $3, $4, 'cpc', $5, true, true, $4, $6, $5, 60, true) ON CONFLICT (id) DO NOTHING`,
    [id, new Date(+at - 1000), `${CHATS[c.key]} message from an ad (${r.ad})`, source, name, channel]);
  await q(`UPDATE people SET visit_id = $2 WHERE id = $1 AND visit_id IS NULL`, [t.person_id, id]);
}
