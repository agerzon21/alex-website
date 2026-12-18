import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from 'node:crypto';
import { ask, careful, credit, deleted, download, edited, fetchFiles, heard, lastHeard, line, named, notify, reacted, referral, sendChat, Silent, take, took, unnamed, type Came, type Channel, type Photo, type Said } from './chat.js';
import { one, q, type Row } from './db.js';
import { later } from './later.js';
import { Fail, json, same, sha, str, tally } from './util.js';

/**
 * Instagram's direct messages in the inbox, through "Instagram API with Instagram Login". What it shares with WhatsApp is in chat.ts.
 * Without the three keys there is no address that answers and nothing in the admin. How to get them: docs/redesign/INSTAGRAM-CLICKS.md.
 */
const env = (k: string) => process.env[`INSTAGRAM_${k}`]?.trim() ?? '', KEYS = ['ACCESS_TOKEN', 'APP_SECRET', 'WEBHOOK_VERIFY_TOKEN'], DAY = 86_400_000;
const lacking = () => KEYS.filter((k) => !env(k)).map((k) => `INSTAGRAM_${k}`);
export const connected = () => !lacking().length;
/** For the admin. `part`: somebody has begun to put the keys in. */
export const stage = () => { const n = lacking().length; return n === KEYS.length ? undefined : n ? 'part' : 'on'; };
/** Meta has two secrets for such an app and doesn't say clearly which one signs. Both may be here, with a comma between them. */
const secrets = () => env('APP_SECRET').split(',').map((s) => s.trim()).filter(Boolean);

/* ---------- Talking to Meta ---------- */
/** By Meta's finer number first, then by the rough one. */
const WHY: [number[], string][] = [
  [[2534022, 2018278, 2018065], 'The 24 hours are over. Instagram lets you write from here again when they do.'],
  [[1545041, 551, 2018001, 2534014], "Instagram can't deliver to them. Perhaps they blocked you or closed their account."],
  [[2534041], 'Instagram doesn\'t let this inbox read or write. In the Instagram app, in the settings for messages, allow access to messages.'],
  [[2534037], 'Another tool is answering this chat right now. Answer in the Instagram app.'],
  [[2534029, 368], 'Meta has stopped this account from sending. The Instagram app says why.'],
  [[190], 'The key for Instagram no longer works. Make a new one at Meta and put it into Vercel as INSTAGRAM_ACCESS_TOKEN.'],
  [[3, 10, 200], 'This key may not write on Instagram. Make a new one at Meta and allow messages.'],
  [[4, 17, 32, 613, 2534040], 'Too many messages in a short time. Wait a few minutes and try again.'],
];
const why = (e: Row | undefined) => [e?.error_subcode, e?.code].map((n) => WHY.find(([l]) => l.includes(Number(n)))?.[1]).find(Boolean) ?? `Instagram said: ${str(e?.message, 200) || "it didn't work"}`;
/** `INSTAGRAM_URL` is only for tests. */
const HOST = () => process.env.INSTAGRAM_URL ?? 'https://graph.instagram.com';
const meta = async (path: string, body?: unknown, key?: string) => ask(IG, `${HOST()}/v27.0/${path}`, key ?? (await held()).key, body);

/* ---------- The key ---------- */
/**
 * Meta's key for Instagram lasts 60 days. It can be exchanged for a new one of 60 days once it is a day old and as long as it works
 * (developers.facebook.com/docs/instagram-platform/reference/refresh_access_token). Nothing here can change what is in Vercel, so the newest one is in the
 * database, locked with the app's secret, which is only in Vercel. `of` says which key from Vercel it grew from: a new one there always wins. The backup leaves it out.
 * `was` are the keys that stood in Vercel before: one of them never wins again, as after a rollback to an older deployment, which brings its old values back.
 * It is renewed when it is a week old, so 53 days are left for tries. One try a day at most, by one instance: `tried` is the lock. If Meta says no, the old key stays and Alex hears it (watch-checks.ts).
 */
interface Held { of: string; /** Marks of older keys from Vercel. */ was?: string[]; lock: string; /** Until when it works, once Meta has said so. */ until: string | null; /** When it was last renewed. */ at: string | null; id: string; username: string; /** When this key from Vercel was first seen here. */ first?: string; /** The last try to renew it, while it hasn't worked. */ tried?: string; /** What Meta said to the last try. */ failed?: string }
const NAME = 'instagram_token', KEEP = 7 * DAY, box = (secret: string) => createHash('sha256').update(`instagram:${secret}`).digest(), mark = () => sha(`instagram:${env('ACCESS_TOKEN')}`).slice(0, 32);
function seal(s: string) { const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', box(secrets()[0] ?? ''), iv), x = Buffer.concat([c.update(s, 'utf8'), c.final()]); return Buffer.concat([iv, c.getAuthTag(), x]).toString('base64'); }
/** Tries both secrets, so taking one of them away later doesn't cost the key. */
function unseal(s: string) { for (const secret of secrets()) try { const b = Buffer.from(s, 'base64'), d = createDecipheriv('aes-256-gcm', box(secret), b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'); } catch { /* the other one */ } return ''; }
/** The key to use. `seen`: what stood in the database at that moment, even if it doesn't count any more. */
async function held(): Promise<Partial<Held> & { key: string; seen: string | null }> {
  const h = (await one(`SELECT value FROM settings WHERE key = $1`, [NAME]))?.value as Held | undefined, m = mark(), was = Array.isArray(h?.was) ? h.was : [];
  const key = h && (h.of === m || was.includes(m)) ? unseal(h.lock) : '', seen = h?.lock ?? null;
  return key ? { ...h, was, key, seen } : { key: env('ACCESS_TOKEN'), seen, of: m, was: [...new Set([...was, ...(h?.of ? [h.of] : [])])].filter((x) => x !== m).slice(-20) };
}
/** Replaces only what was `seen`: if another instance has put a newer key there meanwhile, that one stays. Gives what stands there now, or null. A try and its answer are left behind. */
async function keep(key: string, h: Omit<Held, 'lock' | 'tried' | 'failed'>, seen: string | null): Promise<string | null> {
  const lock = seal(key);
  return (await one(`INSERT INTO settings AS s VALUES ($1, $2::jsonb) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value WHERE s.value->>'lock' = $3 RETURNING 1 AS ok`, [NAME, JSON.stringify({ of: h.of, was: h.was, lock, until: h.until, at: h.at, id: h.id, username: h.username, first: h.first }), seen])) ? lock : null;
}
/** Asks Meta whose key this is. Only that proves that it works. */
async function whose(key: string) {
  const r = await meta('me?fields=user_id,username', undefined, key), me: Row = Array.isArray(r.data) ? r.data[0] ?? {} : r, id = str(String(me.user_id ?? ''), 60);
  if (!id) throw new Fail(502, 'Meta didn\'t say which Instagram account this key belongs to.');
  return { id, username: line(me.username, 60) };
}
async function account() {
  const h = await held(), me = await whose(h.key), now = { of: h.of ?? mark(), was: h.was ?? [], until: h.until ?? null, at: h.at ?? null, first: h.first ?? new Date(h.lock ? 0 : Date.now()).toISOString(), ...me }; // A key kept from before `first` existed is old.
  return { ...now, tried: h.tried, failed: h.failed, key: h.key, seen: me.id !== h.id || me.username !== h.username ? await keep(h.key, now, h.seen) : h.seen };
}
/** Our account's ID, as it stands in everything Meta sends. Asked for once for each key. */
const ours = async () => (connected() ? (await held()).id ?? (await account()).id : '');
/** Exchanges the key for a new one. Only one instance, once a day, and the old one stays until Meta has answered to the new one. Gives until when the new one works, or null if everything stays. */
async function renew(a: Awaited<ReturnType<typeof account>>): Promise<string | null> {
  if (!(await one(`UPDATE settings SET value = value || jsonb_build_object('tried', now()) WHERE key = $1 AND value->>'lock' = $2 AND COALESCE((value->>'tried')::timestamptz, 'epoch') < now() - interval '20 hours' RETURNING 1 AS ok`, [NAME, a.seen]))) return null;
  let failed = '';
  try {
    // The key goes in the address, as Meta wants it. Neither the address nor the key is ever written to the log.
    const r = await ask(IG, `${HOST()}/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(a.key)}`, ''), key = str(r.access_token, 4000);
    if (key && (await whose(key).catch(() => null))?.id === a.id) { const n = Number(r.expires_in), until = new Date(Date.now() + (n >= 86_400 && n <= 90 * 86_400 ? n : 60 * 86_400) * 1000).toISOString(); /* A wrong number from Meta counts as 60 days. */ if (await keep(key, { ...a, until, at: new Date().toISOString() }, a.seen)) return until; return null; }
    failed = 'Meta gave a new key that doesn\'t work, so the old one stays.';
  } catch (e) { if (!(e instanceof Silent)) failed = (e as Error).message; }
  // Meta says no to a key that is less than a day old: that is no news, and it asks again next time. So does a moment without an answer.
  const young = !a.at && Date.now() - +new Date(a.first) < DAY;
  if (failed && !young) console.error('instagram: the key was not renewed, the old one stays');
  await q(`UPDATE settings SET value = CASE WHEN $3 = '' THEN value - 'tried' ELSE value || jsonb_build_object('failed', $3::text) END WHERE key = $1 AND value->>'lock' = $2`, [NAME, a.seen, young ? '' : failed]);
  return null;
}
/** Makes sure that the key works, renews it when it is a week old, and asks Meta to send us messages: one click less at Meta, and repeating it changes nothing. */
export async function keepAlive() {
  const a = await account(); let { until, at } = a, failed = a.failed ?? '';
  if (!a.at || Date.now() - +new Date(a.at) > KEEP) { const u = await renew(a); if (u) { until = u; at = new Date().toISOString(); failed = ''; } else failed = (await held()).failed ?? ''; }
  const deaf = await meta(`${a.id}/subscribed_apps?subscribed_fields=messages,message_reactions,messaging_postbacks,messaging_seen,messaging_referral`, {}).then(() => '', (e) => { if (e instanceof Silent) throw e; return (e as Error).message; });
  return { username: a.username, until, /** When it was last renewed. */ at, /** What Meta said when it was last asked for a new one, if that didn't work. */ failed, /** Why Meta sends us nothing. */ deaf };
}

/* ---------- Receiving ---------- */
/** api/instagram. GET is Meta's question whether this address is ours, POST brings messages. Null: there is no such address. */
export async function instagram(req: Request, url: URL): Promise<Response | null> {
  if (!connected()) return null;
  const d = await heard(req, url, env('WEBHOOK_VERIFY_TOKEN'), secrets()); if (d instanceof Response) return d;
  const came: Came[] = [], { each, end } = careful();
  if (d.object === 'instagram') {
    const me = await ours();
    // Messages come under `messaging`. Meta's examples for other ways to sign in have the same thing under `changes`.
    await each(d.entry, async (e) => { if (String(e.id) === me) await each([...(Array.isArray(e.messaging) ? e.messaging : []), ...(Array.isArray(e.changes) ? e.changes.map((c: Row) => c?.value) : [])], async (x) => { const at = await got(x, me); if (at) came.push(at); }); });
    await later(Promise.all([files(), names().then(() => Promise.all(came.map((x) => notify(IG, x))))]), 4000);
  }
  end();
  return json({ ok: true });
}
/** One message, or something that happened to one. */
async function got(x: Row, me: string): Promise<Came | null> {
  const id = (v: Row | undefined) => str(String(v?.id ?? ''), 100), mine = x.message?.is_echo === true || id(x.sender) === me, theirs = id(mine ? x.recipient : x.sender), n = Number(x.timestamp), sent = new Date(Math.min(Date.now(), (n < 1e12 ? n * 1000 : n) || Date.now())), about = (v: Row) => str(v.mid, 300);
  if (!theirs || theirs === me || x.message?.is_self) return null;
  if (x.reaction && !mine) {
    const r = x.reaction, on = r.action !== 'unreact';
    await reacted(IG, about(r), theirs, on ? str(r.emoji, 20) || str(r.reaction, 20) : '');
    if (on) await q(`UPDATE contacts SET last_in_at = GREATEST(last_in_at, $3::timestamptz) WHERE ours = $1 AND theirs = $2`, [me, theirs, sent]); // To Meta, that starts the 24 hours anew.
  }
  if (x.read && !mine) await q(`UPDATE messages m SET status = 'read' FROM messages r JOIN contacts c ON c.thread_id = r.thread_id WHERE r.message_id = $1 AND c.theirs = $2 AND m.thread_id = r.thread_id AND m.direction = 'out' AND m.status = 'sent' AND m.created_at <= r.created_at`, [`ig:${about(x.read)}`, theirs]);
  if (x.message_edit && !mine) { const t = str(x.message_edit.text, 70_000); if (t) await edited(IG, about(x.message_edit), theirs, t); }
  const m: Row | undefined = x.message ?? (x.postback && { mid: x.postback.mid, text: x.postback.title });
  // An ad or a link with our code that opened the chat (Meta's referral). For a chat that was already open, it comes alone, as a messaging_referral event.
  const from = mine ? null : referral(x.message?.referral ?? x.postback?.referral ?? x.referral);
  if (!m || !about(m)) { if (from) await credit(IG, theirs, from, sent); return null; }
  if (m.is_deleted) { await deleted(IG, about(m), theirs); return null; }
  const w = { ...read(m), id: about(m), theirs, sent, answers: about(m.reply_to ?? {}) };
  if (mine) { await took(IG, w); return null; }
  const came = await take(IG, w);
  if (from) await credit(IG, theirs, from, sent);
  return came;
}
const FILES: Record<string, [string, string, string]> = { image: ['photo', 'Photo', 'image/jpeg'], video: ['video', 'Video', 'video/mp4'], audio: ['voice note', 'Voice note', 'audio/mp4'], file: ['file', 'File', 'application/pdf'], ig_post: ['post', 'Post', 'image/jpeg'], share: ['post', 'Post', 'image/jpeg'] };
/** What can't be kept here: Meta doesn't send it, or asks that nobody keeps it. */
const REST: Record<string, string> = { ig_reel: 'Sent a reel. Watch it in the Instagram app.', reel: 'Sent a reel. Watch it in the Instagram app.', story_mention: 'Mentioned you in their story. Look at it in the Instagram app, it is gone after a day.', story: 'Sent a story. Look at it in the Instagram app.', ig_story: 'Sent a story. Look at it in the Instagram app.', ephemeral: 'Sent a photo or video that disappears. Only the Instagram app shows it.', like_heart: 'Sent a heart.' };
const ODD = "Sent something we can't show. Look at it in the Instagram app.";
/** What a message says: their words, a remark for Alex where there are none, and the files that belong to it. */
function read(m: Row): Said {
  const all: Row[] = (Array.isArray(m.attachments) ? m.attachments : m.attachments ? [m.attachments] : []).filter((a: unknown) => a && typeof a === 'object'), link = (a: Row) => str(a.payload?.url, 4000), seen = new Set<string>();
  // Meta sent a shared post twice for a while, under its old name and its new one.
  const kept = all.filter((a) => FILES[a.type] && /^https?:\/\//.test(link(a)) && !seen.has(link(a)) && seen.add(link(a))).slice(0, 10), kinds = kept.map((a) => FILES[a.type]), notes = [...new Set(all.map((a) => REST[a.type]).filter(Boolean))];
  for (const one of new Set(kinds.map((k) => k[0]))) { const n = kinds.filter((k) => k[0] === one).length; notes.push(`Sent ${n > 1 ? `${n} ${one}s` : `a ${one}`}.`); }
  if (m.reply_to?.story) notes.unshift('This answers your story.');
  if (m.is_unsupported || all.some((a) => !REST[a.type] && !kept.includes(a) && !seen.has(link(a)))) notes.push(ODD);
  const body = str(m.text, 70_000);
  return { body, note: notes.join(' ') || (body ? '' : ODD), files: kept.map((a) => ({ media: link(a), name: named(FILES[a.type][1], FILES[a.type][2]), type: FILES[a.type][2] })) };
}
/** Instagram's links to files stop working after a while, and there is no new one. */
const files = () => fetchFiles(IG);
/** A message only carries a number for its sender. Their name has to be asked for; if that fails, again whenever the inbox opens. */
async function names() {
  if (!connected()) return;
  for (const c of await q(`SELECT c.thread_id, c.theirs, t.person_id FROM contacts c JOIN threads t ON t.id = c.thread_id WHERE t.channel = 'instagram' AND c.ours = $1 AND c.username IS NULL ORDER BY c.last_in_at DESC NULLS LAST LIMIT 5`, [await ours()])) {
    if ((await tally(`ig:name:${c.thread_id}`, 600)) > 1) continue;
    const p = await meta(`${encodeURIComponent(c.theirs)}?fields=name,username`).catch(() => null), username = line(p?.username, 60).replace(/^@/, ''), name = line(p?.name, 100) || username;
    if (!name) continue;
    await q(`UPDATE contacts SET username = $2 WHERE thread_id = $1`, [c.thread_id, username || null]);
    await q(`UPDATE people SET name = $2 WHERE id = $1 AND name = $3`, [c.person_id, name, unnamed(IG)]);
    await q(`UPDATE messages SET from_name = $2 WHERE thread_id = $1 AND direction = 'in' AND from_name = $3`, [c.thread_id, name, unnamed(IG)]);
  }
}
/** Whenever the inbox opens: what didn't work the first time. */
export const catchUp = () => Promise.all([files(), names()]);

/* ---------- Answering ---------- */
/** Instagram fetches a photo from a link, so there is one, for ten minutes and only for this photo. */
const sign = (id: string, until: string) => createHmac('sha256', box(secrets()[0] ?? '')).update(`photo:${id}:${until}`).digest('hex').slice(0, 40);
/** api/instagram/<message>.<until>.<signature>.jpg */
export async function photo(path: string): Promise<Response | null> {
  const [, id, until, by] = path.match(/^(\d{1,15})\.(\d{13})\.([0-9a-f]{40})\.(?:jpg|png)$/) ?? [];
  if (!connected() || !id || !same(by, sign(id, until)) || Number(until) < Date.now()) return null;
  const f = await one(`SELECT a.type, encode(a.data, 'base64') AS b64 FROM attachments a JOIN messages m ON m.id = a.message_id WHERE m.id = $1 AND m.direction = 'out' AND a.data IS NOT NULL LIMIT 1`, [id]);
  return f ? new Response(new Uint8Array(Buffer.from(f.b64, 'base64')), { headers: { 'content-type': f.type, 'x-content-type-options': 'nosniff', 'cache-control': 'no-store' } }) : null;
}
async function out(to: Row, id: number, { text, photo }: { text: string; photo?: Photo }) {
  const until = String(Date.now() + 600_000), url = `https://www.gerz.dev/api/instagram/${id}.${until}.${sign(String(id), until)}.${photo?.type === 'image/png' ? 'png' : 'jpg'}`;
  const r = await meta('me/messages', { recipient: { id: to.theirs }, message: photo ? { attachment: { type: 'image', payload: { url } } } : { text } });
  return str(r.message_id, 300);
}
/** Meta counts bytes: a plain letter is one, an emoji four. */
const fits = (text: string) => { const n = Buffer.byteLength(text); if (n > 1000) throw new Fail(400, `Instagram takes about 1,000 letters at most. This has ${n.toLocaleString('en-US')}. Shorten it, or send it in two parts.`); };
export const IG: Channel = { key: 'instagram', mark: 'ig', on: connected, ours, why, over: WHY[0][1], fits, out, file: async (media) => { const f = await download(media); if (!/^(image|video|audio|application)\/[\w.+-]+$/.test(f.type ?? '')) throw new Error('that is a page, not a file'); return f; } };
/** On Instagram a photo can't have words with it, so it goes first and the words follow as their own message. */
export async function send(threadId: number, text: string, o: { photo?: Photo; seen?: number }): Promise<number> {
  fits(text);
  if (!o.photo || !text) return sendChat(IG, threadId, text, o);
  // If the words failed the last time, the photo is already there and doesn't go again.
  await sendChat(IG, threadId, '', o).catch((e) => { if (!(e instanceof Fail && e.status === 409)) throw e; });
  return sendChat(IG, threadId, text, { seen: o.seen });
}

/** The entry in the admin: whether it works, asked anew each time it is opened. */
export async function status() {
  const gone = lacking(), heard = await lastHeard(IG);
  if (gone.length) return { on: false, why: `Still missing in Vercel: ${gone.join(', ')}.`, heard };
  try { const s = await keepAlive(); return s.deaf ? { on: false, why: `Meta doesn't send us the messages yet. ${s.deaf}`, heard } : { on: true, name: `@${s.username}`, until: s.until, renewed: s.at, heard }; }
  catch (e) { return { on: false, why: e instanceof Silent ? "Meta didn't answer. Look again in a few minutes." : (e as Error).message, heard }; }
}
