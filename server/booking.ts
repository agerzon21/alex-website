import { randomBytes } from 'node:crypto';
import { AHEAD_DAYS, BOOK_HOURS, LONG, freeSlots, hoursFrom, nyDay, nyMoment, occurrences, plusDays, sameClock, weekdayOf, whenIn, zoneOf, ZONE, type BookHours, type Busy, type BusyTime } from '../src/shared/slots.js';
import { emailProblem, phoneOf } from '../src/shared/typed.js';
import { clickOf } from './clicks.js';
import { one, q, tx, type Row } from './db.js';
import { callLetter, first, type CallMail } from './letters.js';
import { lead, mailbox, part, patient, room } from './mail.js';
import { meet, meetState } from './meet.js';
import { sendTo } from './reach.js';
import { Fail, isEmail, json, limit, readJson, same, sha, str, tally, who } from './util.js';

/**
 * A free first call, booked by the visitor (Alex, December 18, 2026, #193). The page is gerz.dev/call (src/pages/call.tsx, src/site/call.ts); the times are counted in src/shared/slots.ts.
 *   GET  book/slots                      {on, slots, zone, long, ahead}       the free half hours of the next 7 days
 *   POST book       {slot, name, email, phone, idea, record, tz, key, …}  -> {token, at, …}   books one. A robot hears the same "booked" and nothing happens.
 *   POST book/manage {t}                 what the link in the email may see: the time, and whether it can still move
 *   POST book/move   {t, slot}           another free time, at most MOVES times
 *   POST book/cancel {t}                 cancelled; the time is free again
 *   GET  tick                            the reminders a day and an hour before, and what tidies up. Vercel's cron, the hourly look and visits call it; it says nothing.
 * Double booking: one lock for all bookings, the calendar checked again inside it, and the unique index on call_bookings (starts_at) (booking-tables.ts) under it all.
 * Admin (behind the owner's sign-in, app.ts): admin/booking (hours, the week), admin/booking/looked, admin/busy (blocked times).
 */
const MIN = 60_000, HOUR = 3_600_000, MOVES = 3;
const A_DAY = () => Math.max(1, Number(process.env.BOOKINGS_A_DAY) || 25);
const SITE = 'https://www.gerz.dev', PAGE = `${SITE}/call`;
const secret = () => process.env.SECRET ?? 'dev';
const sign = (id: number, nonce: string) => sha(`${secret()}:call:${id}:${nonce}`).slice(0, 32);
export const tokenOf = (r: Row) => `${r.id}-${sign(Number(r.id), r.nonce)}`;
const manageUrl = (r: Row) => `${PAGE}#manage=${tokenOf(r)}`;

/* ---------- Settings ---------- */
export async function hours(): Promise<BookHours> {
  const v = (await one(`SELECT value FROM settings WHERE key = 'booking'`))?.value;
  try { return v ? hoursFrom(v, BOOK_HOURS) : BOOK_HOURS; } catch { return BOOK_HOURS; }
}
const setting = async (key: string, value: unknown) => q(`INSERT INTO settings (key, value) VALUES ($1, $2::jsonb) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [key, JSON.stringify(value)]);

/* ---------- What is busy ---------- */
const rowsOf = (l: Row[]): BusyTime[] => l.map((r) => ({ id: Number(r.id), title: r.title, starts_at: new Date(r.starts_at).toISOString(), ends_at: new Date(r.ends_at).toISOString(), weekly: r.weekly, until: r.until ? String(r.until).slice(0, 10) : null }));
export const busyTimes = async () => rowsOf(await q(`SELECT id, title, starts_at, ends_at, weekly, until::text FROM busy_times ORDER BY starts_at`));
/**
 * Everything that keeps a time from being booked between now and the end of the booking window: the calendar's timed events (calls with room around them),
 * all-day events about nobody (away), booked calls, and Alex's busy times. `except`: a booking that is being moved doesn't stand in its own way.
 */
export async function busyNear(now: number, except?: Row): Promise<{ busy: Busy[]; away: string[] }> {
  const from = new Date(now - 2 * 86_400_000), to = new Date(now + (AHEAD_DAYS + 2) * 86_400_000);
  const events = await q(`SELECT id, kind, starts_at, ends_at, all_day FROM events WHERE COALESCE(ends_at, starts_at) > $1 AND starts_at < $2 AND (NOT all_day OR (person_id IS NULL AND project_id IS NULL AND kind = 'other')) AND ($3::bigint IS NULL OR id <> $3::bigint)`, [from, to, except?.event_id ?? null]);
  const booked = await q(`SELECT starts_at, ends_at FROM call_bookings WHERE cancelled_at IS NULL AND ends_at > $1 AND starts_at < $2 AND ($3::bigint IS NULL OR id <> $3::bigint)`, [from, to, except?.id ?? null]);
  const busy: Busy[] = [], away: string[] = [];
  for (const e of events) {
    const s = +new Date(e.starts_at);
    if (e.all_day) { for (let d = nyDay(s), last = nyDay(e.ends_at ? +new Date(e.ends_at) : s), n = 0; d <= last && n < 60; d = plusDays(d, 1), n++) away.push(d); continue; }
    busy.push({ start: s, end: Math.max(s + LONG * MIN, e.ends_at ? +new Date(e.ends_at) : 0), call: e.kind === 'call' });
  }
  for (const b of booked) busy.push({ start: +new Date(b.starts_at), end: +new Date(b.ends_at), call: true });
  for (const b of await busyTimes()) busy.push(...occurrences(b, +from, +to));
  for (const b of await meet().busyTimes(from.toISOString(), to.toISOString()).catch(() => [])) busy.push(b);
  return { busy, away };
}
export async function slotsNow(now = Date.now()) {
  const h = await hours(), { busy, away } = await busyNear(now);
  return { on: h.on, slots: freeSlots(h, busy, now, away), zone: ZONE, long: LONG, ahead: AHEAD_DAYS };
}

/* ---------- The calendar file ---------- */
const icsText = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const icsTime = (t: string | number | Date) => new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
/** Lines of at most 75 bytes, as RFC 5545 asks; a long one goes on after a space. */
const fold = (line: string) => { const out: string[] = []; let cur = ''; for (const ch of line) { if (Buffer.byteLength(cur + ch) > (out.length ? 74 : 75)) { out.push(cur); cur = ''; } cur += ch; } out.push(cur); return out.join('\r\n '); };
export function icsOf(r: Row, at: string, end: string, link: string | null, cancelled = false): string {
  const say = [link ? `Join: ${link}` : r.phone ? `Alex calls you at ${phoneOf(r.phone).phone || r.phone}.` : 'We send the link to join before the call.', `Move or cancel: ${manageUrl(r)}`].join('\n');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//gerz.dev//Free calls//EN', 'CALSCALE:GREGORIAN', `METHOD:${cancelled ? 'CANCEL' : 'PUBLISH'}`,
    'BEGIN:VEVENT', `UID:call-${r.id}@gerz.dev`, `SEQUENCE:${r.sequence ?? 0}`, `DTSTAMP:${icsTime(Date.now())}`, `DTSTART:${icsTime(at)}`, `DTEND:${icsTime(end)}`,
    `SUMMARY:${icsText('Free consultation with gerz.dev')}`, `DESCRIPTION:${icsText(say)}`, `LOCATION:${icsText(link ?? 'Phone or video, see the email')}`, `URL:${icsText(manageUrl(r))}`,
    `STATUS:${cancelled ? 'CANCELLED' : 'CONFIRMED'}`, 'ORGANIZER;CN=gerz.dev:mailto:alex@gerz.dev',
    ...(cancelled ? [] : ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsText('Free consultation with gerz.dev')}`, 'TRIGGER:-PT15M', 'END:VALARM']),
    'END:VEVENT', 'END:VCALENDAR', '',
  ].map(fold).join('\r\n');
}

/* ---------- Emails ---------- */
/** The time and link that count: the event's, since Alex may have moved it or pasted a link there. */
const current = async (r: Row) => { const e = r.event_id ? await one(`SELECT starts_at, ends_at, link FROM events WHERE id = $1`, [r.event_id]) : null; return { at: new Date(e?.starts_at ?? r.starts_at).toISOString(), end: new Date(e?.ends_at ?? r.ends_at).toISOString(), link: (e?.link as string | null) || r.link || null }; };
/**
 * One email about a booking, within the usual rules for email that strangers can cause (mail.ts): never to an address known not to work, at most a share of the day's emails,
 * at most six a day to one mailbox. A copy goes into their conversation as a robot message, so Alex sees what went out. Never throws: what went wrong is kept.
 */
export async function mailAbout(r: Row, kind: CallMail): Promise<string | null> {
  const box = sha(mailbox(r.email)).slice(0, 24), { at, end, link } = await current(r), tz = zoneOf(r.tz);
  const letter = callLetter(kind, { name: r.name, when: whenIn(at, tz, { zoneName: true }), ny: whenIn(at, ZONE, { zoneName: true }), same: sameClock(+new Date(at), tz, ZONE), link, phone: r.phone, record: r.record, idea: r.idea, manage: manageUrl(r), book: PAGE });
  let sent: string | null = null, error = '';
  try {
    if (!(await room('form'))) throw new Error("The day's emails are nearly used up.");
    if ((await tally(`callmail:${box}`, 86_400)) > 6) throw new Error('Six emails a day to one address at most.');
    if ((await tally('callmail:all', 86_400)) > part(0.2)) throw new Error("Today's share of emails for bookings is used up.");
    const attach = kind === 'booked' || kind === 'moved' || kind === 'cancelled' ? [{ filename: kind === 'cancelled' ? 'cancelled-call.ics' : 'call.ics', content: Buffer.from(icsOf(r, at, end, link, kind === 'cancelled')).toString('base64') }] : undefined;
    sent = await patient(() => sendTo({ ...letter, to: r.email, auto: true, attachments: attach, key: `call-${r.id}-${kind}-${r.sequence ?? 0}` }));
  } catch (e) { error = (e as Error).message.slice(0, 200); console.error('booking: email not sent'); }
  if (kind === 'booked') await q(`UPDATE call_bookings SET mail_id = $2, mail_error = $3 WHERE id = $1`, [r.id, sent, sent ? null : error]);
  const thread = r.person_id ? (await one(`SELECT id FROM threads WHERE person_id = $1 AND channel = 'site' ORDER BY id DESC LIMIT 1`, [r.person_id]))?.id : null;
  if (thread) {
    const from = (process.env.EMAIL_FROM ?? 'Alex Gerzon <alex@gerz.dev>').match(/<(.+)>/)?.[1] ?? 'alex@gerz.dev';
    await q(`INSERT INTO messages (thread_id, direction, from_name, from_email, to_email, subject, body, html, headers, status, delivery_id, error) VALUES ($1,'out','Alex Gerzon',$2,$3,$4,$5,$6,'{"robot":true,"call":true}',$7,$8,$9)`,
      [thread, from, r.email, letter.subject, letter.text, letter.html, sent ? 'sent' : 'failed', sent, sent ? null : `Not sent: ${error}`]).catch((e) => console.error('booking: copy not kept:', e.message));
  }
  return sent;
}

/* ---------- The visitor ---------- */
const bad = (m: string, more: object = {}): never => { throw new Fail(400, m, more); };
const slotOf = (v: unknown) => { const s = str(v, 40), t = Date.parse(s); return Number.isFinite(t) && new Date(t).toISOString() === s ? s : bad('Pick a time first.'); };
/** The booking a link points at, if its token is right. */
async function byToken(t: unknown): Promise<Row> {
  const m = /^([1-9]\d{0,12})-([a-f0-9]{32})$/.exec(str(t, 80));
  const r = m ? await one(`SELECT * FROM call_bookings WHERE id = $1`, [m[1]]) : null;
  if (!r || !same(m![2], sign(Number(r.id), r.nonce))) throw new Fail(404, "We can't find that call. Use the link in our latest email, or book a new time.");
  return r;
}
async function view(r: Row) {
  const { at, end, link } = await current(r), over = +new Date(end) < Date.now(), state = r.cancelled_at ? 'cancelled' : over ? 'over' : 'booked';
  return { state, at, end, zone: zoneOf(r.tz), name: first(r.name), email: r.email, link: state === 'booked' ? link : null, record: r.record, moves: Math.max(0, MOVES - r.moves), soon: +new Date(at) - Date.now() < HOUR, phone: !!r.phone };
}

export async function booking(req: Request, path: string): Promise<Response> {
  const ip = who(req);
  if (path === 'book/slots') { await limit(`book:slots:${ip}`, 300, 3600); return json(await slotsNow()); }
  if (req.method !== 'POST') throw new Fail(404, 'Not found.');
  const b = await readJson(req, 8000);
  if (path === 'book') return json(await book(req, b, ip));
  await limit(`book:manage:${ip}`, 120, 3600);
  const r = await byToken(b.t);
  if (path === 'book/manage') return json(await view(r));
  if (path === 'book/cancel') return json(await cancel(r));
  if (path === 'book/move') { await limit(`book:move:${ip}`, 10, 3600); return json(await move(r, slotOf(b.slot))); }
  throw new Fail(404, 'Not found.');
}

async function book(req: Request, b: Row, ip: string) {
  // A robot: too fast, or the hidden field filled in. It hears "booked", and nothing is saved or sent.
  if (!(typeof b.took === 'number' && b.took >= 2500) || str(b.website, 200)) return { ok: true, token: '', at: str(b.slot, 40), fake: true };
  const name = str(b.name, 100).replace(/[\p{Cc}\p{Cf}<>]/gu, '').replace(/\s+/g, ' '), email = str(b.email, 254).toLowerCase(), idea = str(b.idea, 300).replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim();
  if (!name) bad('Please add your name.', { field: 'name' });
  const wrong = emailProblem(email); if (wrong || !isEmail(email)) bad(wrong || 'Please add a working email.', { field: 'email' });
  const tel = phoneOf(str(b.phone, 40)); if (tel.error) bad(`Your phone number: ${tel.error}`, { field: 'phone' });
  if (idea.length < 2) bad('Please add a line about your idea.', { field: 'idea' });
  const slot = slotOf(b.slot), tz = zoneOf(b.tz), record = b.record === true;
  // The same press again, after an answer that got lost: the same booking.
  const key = /^[\w-]{16,64}$/.test(b.key ?? '') ? sha(`${email}:${b.key}`).slice(0, 40) : null;
  if (key) { const was = await one(`SELECT * FROM call_bookings WHERE key = $1`, [key]); if (was) return answer(was, null); }
  // Per caller, per mailbox and for everybody together, before anything is looked up. A flood can't fill Alex's week.
  const box = sha(mailbox(email)).slice(0, 24);
  await limit(`book:ip:${ip}`, 4, 3600); await limit(`book:ipday:${ip}`, 10, 86_400); await limit(`book:mail:${box}`, 3, 86_400);
  if ((await tally('book:day', 86_400)) > A_DAY()) throw new Fail(429, "We can't take more bookings online today. Please call or WhatsApp us instead.");
  if (await one(`SELECT 1 FROM call_bookings WHERE email = $1 AND cancelled_at IS NULL AND starts_at > now()`, [email])) throw new Fail(409, 'This email has a call booked already. To change it, use the link in our email.');
  const h = await hours();
  if (!h.on) throw new Fail(409, "Booking online is paused right now. Please call or WhatsApp us, and we'll find a time.");
  const label = first(name) || name.split(' ')[0] || 'them', link = h.link || null;
  let made: Row | null;
  try {
    made = await tx(async () => {
      await q(`SELECT pg_advisory_xact_lock(hashtext('gerz:booking'))`);
      const now = Date.now(), { busy, away } = await busyNear(now);
      if (!freeSlots(h, busy, now, away).includes(slot)) return null;
      const end = new Date(Date.parse(slot) + LONG * MIN).toISOString();
      const note = [`Booked at gerz.dev/call by ${name} <${email}>${tel.phone ? `, ${tel.phone}` : ''}.`, `About: ${idea}`, record ? 'Recording: they agreed when booking. Ask again at the start.' : 'Recording: they did not agree. Take notes instead.'].join('\n');
      const ev = await one(`INSERT INTO events (person_id, kind, title, starts_at, ends_at, link, note, visible) VALUES (NULL, 'call', $1, $2, $3, $4, $5, true) RETURNING id`, [`Call with ${label}`, slot, end, link, note]);
      return (await one(`INSERT INTO call_bookings (starts_at, ends_at, tz, name, email, phone, idea, record, nonce, key, visit, event_id, link) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
        [slot, end, tz, name, email, tel.phone, idea, record, randomBytes(16).toString('hex'), key, /^[\w-]{16,40}$/.test(b.visit ?? '') ? b.visit : null, ev!.id, link])) ?? null;
    });
  } catch (e: any) { if (e?.code === '23505') made = null; else throw e; } // The index caught a second booking of the same time.
  if (!made) throw new Fail(409, 'Somebody just took that time. Please pick another one.', { taken: true });
  // A lead in the inbox, linked to the call, so Alex has it even if the email goes wrong.
  try {
    const o = await lead({ name, email, said: `Booked a free consultation for ${whenIn(slot, ZONE, { zoneName: true })}.\n\n${idea}`, note: `Booked at gerz.dev/call.${record ? ' They agreed to recording.' : ''}`, key: '', campaign: str(b.campaign, 60).replace(/[^\p{L}\p{N} _-]/gu, ''), came: { source: str(b.came?.source, 40), click: str(b.came?.click, 10) }, click: clickOf(req, b.came?.ad), phone: tel.phone, visit: made.visit, booked: `Free call: ${whenIn(slot, ZONE)}` });
    if (o.person) { await q(`UPDATE call_bookings SET person_id = $2 WHERE id = $1`, [made.id, o.person]); await q(`UPDATE events SET person_id = $2 WHERE id = $1`, [made.event_id, o.person]); made.person_id = o.person; }
  } catch (e) { console.error('booking: lead not saved:', (e as Error).message); }
  // A Meet link of its own, once the integration exists (meet.ts). Until then the setting's link, or Alex pastes one into the event.
  if (!link && meet().ready()) {
    const m = await meet().createMeeting({ start: made.starts_at, end: made.ends_at, title: `Free consultation with ${label}`, guest: email }).catch(() => null);
    if (m) { await q(`UPDATE events SET link = $2 WHERE id = $1`, [made.event_id, m.link]); await q(`UPDATE call_bookings SET link = $2 WHERE id = $1`, [made.id, m.link]); made.link = m.link; }
  }
  return answer(made, await mailAbout(made, 'booked'));
}
async function answer(r: Row, mailed: string | null) {
  const { at, end, link } = await current(r);
  return { ok: true, token: tokenOf(r), at, end, zone: zoneOf(r.tz), email: r.email, link, mailed: !!(mailed ?? r.mail_id), ics: icsOf(r, at, end, link) };
}

async function cancel(r: Row) {
  if (r.cancelled_at) return view(r);
  const { end } = await current(r);
  if (+new Date(end) < Date.now()) throw new Fail(409, 'This call is over already.');
  const done = await tx(async () => {
    const x = await one(`UPDATE call_bookings SET cancelled_at = now(), cancelled_by = 'them', sequence = sequence + 1 WHERE id = $1 AND cancelled_at IS NULL RETURNING *`, [r.id]);
    if (x?.event_id) await q(`DELETE FROM events WHERE id = $1`, [x.event_id]);
    return x;
  });
  if (done) await mailAbout({ ...done, event_id: null }, 'cancelled');
  return view({ ...(done ?? r), cancelled_at: done?.cancelled_at ?? r.cancelled_at, event_id: null });
}
async function move(r: Row, slot: string) {
  if (r.cancelled_at) throw new Fail(409, 'This call was cancelled. Book a new time instead.');
  const was = await current(r);
  if (+new Date(was.at) - Date.now() < HOUR) throw new Fail(409, 'The call starts within the hour, so it can no longer move here. Call or WhatsApp us instead.');
  if (r.moves >= MOVES) throw new Fail(409, `A call can move ${MOVES} times. Please call or WhatsApp us to find another time.`);
  const h = await hours(), end = new Date(Date.parse(slot) + LONG * MIN).toISOString();
  let x: Row | null;
  try {
    x = await tx(async () => {
      await q(`SELECT pg_advisory_xact_lock(hashtext('gerz:booking'))`);
      const now = Date.now(), { busy, away } = await busyNear(now, r);
      if (!freeSlots(h, busy, now, away).includes(slot)) return null;
      const y = await one(`UPDATE call_bookings SET starts_at = $2, ends_at = $3, moved_at = now(), moves = moves + 1, sequence = sequence + 1, day_mailed_at = NULL, hour_mailed_at = NULL WHERE id = $1 AND cancelled_at IS NULL AND moves = $4 RETURNING *`, [r.id, slot, end, r.moves]);
      if (y?.event_id) await q(`UPDATE events SET starts_at = $2, ends_at = $3, outcome = NULL WHERE id = $1`, [y.event_id, slot, end]);
      return y ?? null;
    });
  } catch (e: any) { if (e?.code === '23505') x = null; else throw e; }
  if (!x) throw new Fail(409, 'Somebody just took that time. Please pick another one.', { taken: true });
  await mailAbout(x, 'moved');
  return { ...(await view(x)), ics: icsOf(x, x.starts_at, x.ends_at, (await current(x)).link) };
}

/* ---------- Every few minutes: reminders and tidying ---------- */
/** The reminders a day and an hour before, each once. A call booked less than a day ahead gets no day reminder, one booked within three hours no hour reminder. */
export async function remind(now = Date.now()) {
  const soon = await q(`SELECT b.*, e.starts_at AS at FROM call_bookings b JOIN events e ON e.id = b.event_id WHERE b.cancelled_at IS NULL AND e.starts_at > $1 AND e.starts_at < $2`, [new Date(now + 10 * MIN), new Date(now + 25 * HOUR)]);
  let n = 0;
  for (const r of soon) {
    const at = +new Date(r.at), ahead = at - +new Date(r.moved_at ?? r.created_at);
    let kind: CallMail | null = null;
    if (!r.hour_mailed_at && at - now <= 75 * MIN && ahead > 3 * HOUR) kind = (await one(`UPDATE call_bookings SET hour_mailed_at = now() WHERE id = $1 AND hour_mailed_at IS NULL RETURNING id`, [r.id])) ? 'hour' : null;
    else if (!r.day_mailed_at && at - now <= 24 * HOUR && at - now > 3 * HOUR && ahead > 26 * HOUR) kind = (await one(`UPDATE call_bookings SET day_mailed_at = now() WHERE id = $1 AND day_mailed_at IS NULL RETURNING id`, [r.id])) ? 'day' : null;
    if (kind) { await mailAbout(r, kind); n++; }
  }
  return n;
}
/** Bookings whose event Alex deleted count as cancelled by Alex, so they hold no time and get no reminder. Personal data of old bookings goes after a year. */
async function tidy() {
  await q(`UPDATE call_bookings SET cancelled_at = now(), cancelled_by = 'alex' WHERE cancelled_at IS NULL AND event_id IS NULL`);
  if (Math.random() < 0.05) await q(`DELETE FROM call_bookings WHERE ends_at < now() - interval '400 days'`);
}
/** GET /api/tick. At most once every four minutes does any work; it never says what it found. */
let ticked = 0;
export async function tick(force = false) {
  if (!force && (Date.now() - ticked < 240_000 || (await tally('tick', 240)) > 1)) return 0;
  ticked = Date.now();
  await tidy();
  const n = await remind();
  const { fetchDue } = await import('./transcripts.js'); await fetchDue().catch((e) => console.error('transcripts:', e.message));
  return n;
}

/* ---------- The week Alex fills in ---------- */
/** The last Sunday 6 PM in New York, at or before `now`: from then on Alex is asked to fill in the coming week. */
export function sundayEvening(now = Date.now()): number {
  let d = nyDay(now); while (weekdayOf(d) !== 0) d = plusDays(d, -1);
  const t = nyMoment(d, 18 * 60); return t <= now ? t : nyMoment(plusDays(d, -7), 18 * 60);
}
export async function week(now = Date.now()) {
  const looked = (await one(`SELECT value->>'looked' AS at FROM settings WHERE key = 'booking_week'`))?.at ?? null, since = sundayEvening(now);
  return { due: !looked || Date.parse(looked) < since, since: new Date(since).toISOString(), looked };
}
/** For push.ts: Sunday evening's notification, once a week, until Alex looked. */
export async function weekNote(now = Date.now()): Promise<{ key: string; at: Date } | null> {
  const w = await week(now), since = Date.parse(w.since);
  return w.due && now - since < 16 * HOUR ? { key: `wk:${nyDay(since)}`, at: new Date(since) } : null;
}

/* ---------- Alex ---------- */
const busyRow = (b: Row, old?: BusyTime) => {
  const s = Date.parse(str(b.starts_at ?? old?.starts_at, 40)), e = Date.parse(str(b.ends_at ?? old?.ends_at, 40));
  if (!Number.isFinite(s) || !Number.isFinite(e)) throw new Fail(400, 'Say when it starts and ends.');
  if (e <= s) throw new Fail(400, 'The end is before the start.');
  if (e - s > 14 * 86_400_000) throw new Fail(400, 'A busy time can be two weeks long at most. For a trip, add an all-day event and switch on "I\'m away".');
  const until = b.until === undefined ? old?.until ?? null : b.until === null || b.until === '' ? null : /^\d{4}-\d\d-\d\d$/.test(String(b.until)) ? String(b.until) : (() => { throw new Fail(400, 'That date could not be read.'); })();
  return { title: str(b.title ?? old?.title ?? '', 120), starts_at: new Date(s).toISOString(), ends_at: new Date(e).toISOString(), weekly: b.weekly === undefined ? old?.weekly ?? false : b.weekly === true, until };
};
/** The busy times as the admin's calendar shows them: each time one happens between `from` and `to`. */
export async function busyEvents(from: string, to: string): Promise<Row[]> {
  // Days are New York days, both included, as for the calendar's own events (platform.ts range). Without them: the last month and the next three.
  const day = /^\d{4}-\d\d-\d\d$/, now = Date.now();
  const a = !from ? now - 31 * 86_400_000 : day.test(from) ? nyMoment(from, 0) : Date.parse(from), z = !to ? now + 92 * 86_400_000 : day.test(to) ? nyMoment(plusDays(to, 1), 0) : Date.parse(to);
  if (!Number.isFinite(a) || !Number.isFinite(z) || z - a > 800 * 86_400_000) return [];
  return (await busyTimes()).flatMap((b) => occurrences(b, a, z).map((o) => ({ id: b.id, person_id: null, project_id: null, person: null, kind: 'other', title: b.title || 'Busy', starts_at: new Date(o.start).toISOString(), ends_at: new Date(o.end).toISOString(), all_day: false, link: null, note: b.weekly ? `Every week${b.until ? ` until ${b.until}` : ''}` : '', visible: false, from: 'busy', weekly: b.weekly, until: b.until })));
}
export async function bookingAdmin(a: string, id: string | undefined, rest: string | undefined, post: boolean, b: Row): Promise<unknown> {
  if (a === 'booking' && id === 'looked' && post) { await setting('booking_week', { looked: new Date().toISOString() }); return { week: await week() }; }
  if (a === 'booking' && id === 'slots' && !post) return slotsNow();
  if (a === 'booking' && !id) {
    if (post) { let h: BookHours; try { h = hoursFrom(b, await hours()); } catch (e) { throw new Fail(400, (e as Error).message); } await setting('booking', h); }
    const upcoming = (await one(`SELECT count(*)::int AS n FROM call_bookings b WHERE cancelled_at IS NULL AND starts_at > now() AND NOT EXISTS (SELECT 1 FROM people h WHERE h.id = b.person_id AND h.is_test)`))!.n;
    return { hours: await hours(), week: await week(), page: PAGE, upcoming, meet: meetState() };
  }
  if (a === 'busy' && !id && !post) return { busy: await busyTimes() };
  if (a === 'busy' && !id && post) { const x = busyRow(b); return one(`INSERT INTO busy_times (title, starts_at, ends_at, weekly, until) VALUES ($1,$2,$3,$4,$5) RETURNING id::int`, [x.title, x.starts_at, x.ends_at, x.weekly, x.until]); }
  const n = /^[1-9]\d{0,9}$/.test(id ?? '') ? Number(id) : 0, old = n ? (await busyTimes()).find((x) => x.id === n) : undefined;
  if (a === 'busy' && post && rest === 'remove') { if (!old) throw new Fail(404, 'That busy time is gone.'); await q(`DELETE FROM busy_times WHERE id = $1`, [n]); return { ok: true }; }
  if (a === 'busy' && post && !rest) { if (!old) throw new Fail(404, 'That busy time is gone.'); const x = busyRow(b, old); await q(`UPDATE busy_times SET title = $2, starts_at = $3, ends_at = $4, weekly = $5, until = $6 WHERE id = $1`, [n, x.title, x.starts_at, x.ends_at, x.weekly, x.until]); return { id: n }; }
  throw new Fail(404, 'Not found.');
}
