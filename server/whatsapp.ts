import { ask, careful, credit, deleted, download, edited, fetchFiles, heard, LARGEST, lastHeard, line, named, notify, reacted, referral, Silent, take, type Came, type Channel, type Photo, type Prepared, type Said } from './chat.js';
import { one, q, type Row } from './db.js';
import { later } from './later.js';
import { Fail, json, str } from './util.js';

/**
 * WhatsApp in the inbox, through Meta's Cloud API. What it shares with Instagram is in chat.ts.
 * Without the four keys there is no address that answers and nothing in the admin. How to get them: docs/redesign/WHATSAPP-CLICKS.md.
 */
const env = (k: string) => process.env[`WHATSAPP_${k}`]?.trim() ?? '', KEYS = ['ACCESS_TOKEN', 'PHONE_NUMBER_ID', 'APP_SECRET', 'WEBHOOK_VERIFY_TOKEN'];
const lacking = () => KEYS.filter((k) => !env(k)).map((k) => `WHATSAPP_${k}`);
export const connected = () => !lacking().length;
/** For the admin. `part`: somebody has begun to put the keys in. */
export const stage = () => { const n = lacking().length; return n === KEYS.length ? undefined : n ? 'part' : 'on'; };
const ours = () => env('PHONE_NUMBER_ID'), LONGEST = 4096;

/* ---------- Talking to Meta ---------- */
const WHY: [number[], string][] = [
  [[131047], "The 24 hours are over, so WhatsApp only takes the prepared message now. Send that to ask them to write back, or wait until they write again."],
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
/** `WHATSAPP_URL` is only for tests. */
const meta = (path: string, body?: unknown) => ask(WA, `${process.env.WHATSAPP_URL ?? 'https://graph.facebook.com/v27.0'}/${path}`, env('ACCESS_TOKEN'), body);

/* ---------- Receiving ---------- */
/** api/whatsapp. GET is Meta's question whether this address is ours, POST brings messages and states. Null: there is no such address. */
export async function whatsapp(req: Request, url: URL): Promise<Response | null> {
  if (!connected()) return null;
  const d = await heard(req, url, env('WEBHOOK_VERIFY_TOKEN'), [env('APP_SECRET')]); if (d instanceof Response) return d;
  const came: Came[] = [], { each, end } = careful();
  if (d.object === 'whatsapp_business_account') await each(d.entry, (e) => each(e.changes, async ({ field, value: v }) => {
    if (field !== 'messages' || String(v?.metadata?.phone_number_id) !== ours()) return;
    const who: Row[] = Array.isArray(v.contacts) ? v.contacts : [];
    await each(v.messages, async (m) => { const at = await got(m, who.find((c) => (m.from_user_id ? c.user_id === m.from_user_id : c.wa_id === m.from)) ?? (who.length === 1 ? who[0] : {})); if (at) came.push(at); });
    await each(v.statuses, state);
  }));
  if (came.length) await later(Promise.all([files(), ...came.map((x) => notify(WA, x))]), 4000);
  end();
  return json({ ok: true });
}

const digits = (v: unknown) => str(String(v ?? ''), 40).replace(/\D/g, '');
const FILES: Record<string, [string, string]> = { image: ['a photo', 'Photo'], sticker: ['a sticker', 'Sticker'], video: ['a video', 'Video'], audio: ['a voice note', 'Voice note'], document: ['a file', 'File'] };
/** What a message says: their words, a remark for Alex where there are none, and the file that belongs to it. */
function read(m: Row): Said {
  const x: Row = m[m.type] ?? {}, kind = FILES[m.type];
  if (m.type === 'text') return { body: str(x.body, 70_000), note: '' };
  if (kind && x.id) {
    const type = str(x.mime_type, 100).split(';')[0].trim().toLowerCase();
    return { body: str(x.caption, 10_000), note: m.type === 'audio' && x.voice === false ? 'Sent an audio file.' : `Sent ${kind[0]}.`, files: [{ media: str(String(x.id), 100), name: line(x.filename, 200) || named(kind[1], type), type: /^[\w.+-]+\/[\w.+-]+$/.test(type) ? type : 'application/octet-stream' }] };
  }
  if (m.type === 'location' && Number.isFinite(Number(x.latitude)) && Number.isFinite(Number(x.longitude))) return { body: [line(x.name, 200), line(x.address, 300), `https://www.google.com/maps?q=${Number(x.latitude)},${Number(x.longitude)}`].filter(Boolean).join('\n'), note: 'Sent a place.' };
  if (m.type === 'contacts' && Array.isArray(x)) return { body: x.slice(0, 10).map((c: Row) => [line(c?.name?.formatted_name, 200), ...(Array.isArray(c?.phones) ? c.phones.slice(0, 5).map((p: Row) => line(p?.phone, 40)) : [])].filter(Boolean).join(', ')).join('\n'), note: 'Sent a contact.' };
  const pressed = m.type === 'button' ? x.text : m.type === 'interactive' ? x.button_reply?.title ?? x.list_reply?.title : '';
  return pressed ? { body: str(pressed, 1000), note: '' } : { body: '', note: "Sent something we can't show. Ask them to send it as text or a photo." };
}
/** One message, or something that happened to one. */
async function got(m: Row, c: Row): Promise<Came | null> {
  const phone = digits(m.from ?? c.wa_id), theirs = str(m.from_user_id ?? c.user_id, 128) || phone, about = str(m[m.type]?.original_message_id ?? m[m.type]?.message_id, 300);
  if (m.type === 'system') return moved(m.system ?? {}, theirs);
  if (m.type === 'reaction') { await reacted(WA, about, theirs, str(m.reaction?.emoji, 20)); return null; }
  if (m.type === 'revoke') { await deleted(WA, about, theirs); return null; }
  if (m.type === 'edit') { const x = read(m.edit?.message ?? {}); if (x.body) await edited(WA, about, theirs, x.body); return null; }
  // Meta gives whole seconds. Its end, so that an answer to something Alex sent in the same second comes after it.
  const sent = new Date(Math.min(Date.now(), Number(m.timestamp) * 1000 + 999 || Date.now())), came = await take(WA, { ...read(m), id: str(m.id, 300), theirs, phone, name: line(c.profile?.name, 100), username: line(c.profile?.username, 100), sent, answers: str(m.context?.id, 300) });
  // A click-to-WhatsApp ad, or the code a link from the site put in their words (src/site/track.ts): the visit it came from, for the reports and their Details.
  const code = String(m.text?.body ?? '').match(/\(ref ([A-Z2-7]{8})\)/)?.[1] ?? '';
  if (came) await credit(WA, theirs, referral(m.referral) ?? (code ? { ad: '', title: '', ref: code, url: '' } : null), sent);
  return came;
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
/** Meta keeps files for seven days, and gives a new link to them each time. */
export const files = () => fetchFiles(WA);

/* ---------- Answering ---------- */
/** What Meta approved: "I have an answer about {{project}}. Reply here and I'll send it." Here it is only for showing; Meta sends its own. */
const project = async (person: number) => line((await one(`SELECT name FROM projects WHERE person_id = $1 AND phase <> 'ended' ORDER BY id DESC LIMIT 1`, [person]))?.name, 60) || 'your project';
const prepared = (about: string) => `I have an answer about ${about}. Reply here and I'll send it.`;
async function out(to: Row, id: number, { text, photo, ready }: { text: string; photo?: Photo; ready?: Prepared | null }) {
  let what: Row = { type: 'text', text: { preview_url: false, body: text } };
  if (ready) what = { type: 'template', template: { name: ready.name, language: { code: env('TEMPLATE_LANGUAGE') || 'en_US' }, components: [{ type: 'body', parameters: [{ type: 'text', parameter_name: 'project', text: ready.about }] }] } };
  if (photo) {
    const f = new FormData(); f.set('messaging_product', 'whatsapp'); f.set('type', photo.type); f.set('file', new Blob([new Uint8Array(photo.data)], { type: photo.type }), photo.name);
    what = { type: 'image', image: { id: (await meta(`${ours()}/media`, f).catch((e) => { throw e instanceof Silent ? new Fail(504, "The photo didn't get through. Try again.") : e; })).id, ...(text ? { caption: text } : {}) } };
  }
  // Without the plus Meta puts our own country in front of the number.
  const r = await meta(`${ours()}/messages`, { messaging_product: 'whatsapp', recipient_type: 'individual', ...(to.phone ? { to: `+${to.phone}` } : { recipient: to.theirs }), biz_opaque_callback_data: `gerz-${id}`, ...what });
  return str(r.messages?.[0]?.id, 300);
}
export const WA: Channel = {
  key: 'whatsapp', mark: 'wa', on: connected, ours, why, over: WHY[0][1], out,
  fits: (text) => { if (text.length > LONGEST) throw new Fail(400, `WhatsApp takes ${LONGEST.toLocaleString('en-US')} characters at most. This has ${text.length.toLocaleString('en-US')}.`); },
  prepared: async (person) => { if (!env('TEMPLATE')) return null; const about = await project(person); return { name: env('TEMPLATE'), about, text: prepared(about) }; },
  file: async (media) => {
    const at = await meta(`${encodeURIComponent(media)}?phone_number_id=${ours()}`), size = Number(at.file_size) || 0;
    return size > LARGEST ? { size, data: null } : { ...(await download(String(at.url), { authorization: `Bearer ${env('ACCESS_TOKEN')}` })), type: undefined };
  },
};

/**
 * For the daily check: whether the key still works, and until when. A system user's key with "Never" doesn't end, but it can be taken back at Meta, and only a question shows that.
 * debug_token says when a key ends (developers.facebook.com/docs/graph-api/reference/debug_token); if Meta won't say, the key counts as one that doesn't end.
 */
export async function check(): Promise<{ number: string; ends: number | null }> {
  const n = await meta(`${ours()}?fields=display_phone_number`), d = await meta(`debug_token?input_token=${encodeURIComponent(env('ACCESS_TOKEN'))}`).catch((e) => { if (e instanceof Silent) throw e; return null; });
  const ends = Number(d?.data?.expires_at) || 0;
  return { number: line(n.display_phone_number, 40), ends: ends > 0 ? ends * 1000 : null };
}

/** The entry in the admin: whether it works, asked anew each time it is opened. */
export async function status() {
  const gone = lacking(), heard = await lastHeard(WA);
  if (gone.length) return { on: false, why: `Still missing in Vercel: ${gone.join(', ')}.`, heard };
  try { const n = await meta(`${ours()}?fields=display_phone_number,verified_name`); return { on: true, number: line(n.display_phone_number, 40), name: line(n.verified_name, 100), ask: !!env('TEMPLATE'), heard }; }
  catch (e) { return { on: false, why: e instanceof Silent ? "Meta didn't answer. Look again in a few minutes." : (e as Error).message, heard }; }
}
