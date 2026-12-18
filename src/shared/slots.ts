/**
 * Booking a free first call at gerz.dev/call (Alex, December 18, 2026, #193): which half hours are free, counted the same way by the server, the page and the tests.
 * Nothing here reads the database or the clock by itself: the server hands in Alex's hours, what is busy and the moment, so a test can try any day, DST and midnight.
 *
 * - Alex's hours are New York time, one span per weekday (`days` begins with Sunday), minutes since midnight. Default: every day 9 AM to 8 PM.
 * - A slot is LONG minutes, on a grid from the start of the day's span. It must begin at least `notice` minutes from now and at most AHEAD_DAYS days from now.
 * - A busy time (Alex's own block, an event in the calendar) takes exactly its span. Another call takes `gap` minutes before and after as well, so calls never touch.
 * - Days that are away (an all-day event about nobody) and the holidays of `HOLIDAY` have no slots.
 */
export const ZONE = 'America/New_York';
/** Minutes of a first call. */
export const LONG = 30;
/** Never further out than this: Alex doesn't know their work beyond a week (#193). */
export const AHEAD_DAYS = 7;
const MIN = 60_000, DAY = 86_400_000;

export type Span = [from: number, to: number];
export interface BookHours {
  /** People can book at all. Off: the page offers only calling and WhatsApp. */
  on: boolean;
  /** Sunday first. null: no calls that day. */
  days: (Span | null)[];
  /** Minutes between booking and the call, at least. */
  notice: number;
  /** Minutes kept free before and after another call. */
  gap: number;
  /** A meeting link that goes into every booked call, such as Alex's own Google Meet room. Empty: the call gets one later, or Alex calls their phone. */
  link: string;
}
export const BOOK_HOURS: BookHours = { on: true, days: Array.from({ length: 7 }, (): Span => [9 * 60, 20 * 60]), notice: 120, gap: 15, link: '' };
/** Days on which nobody can book, as in "Suggest a call" (server/talk.ts). */
export const HOLIDAY = /-(01-01|07-04|12-24|12-25|12-31)$/;

/** Anything that keeps a time from being booked. `call`: another call, which also takes `gap` around it. */
export interface Busy { start: number; end: number; call?: boolean }

/* ---------- Time in New York, without a library ---------- */
const parts = (t: number, zone = ZONE) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute), sec: Number(p.second) };
};
/** How far the zone's clock is ahead of UTC at that moment, in ms. */
const offset = (t: number, zone = ZONE) => { const p = parts(t, zone); return Date.parse(`${p.day}T00:00:00Z`) + p.min * MIN + p.sec * 1000 - Math.floor(t / 1000) * 1000; };
/** The calendar day in New York. */
export const nyDay = (t: number) => parts(t).day;
/** Minutes since midnight in New York. */
export const nyMin = (t: number) => parts(t).min;
/** The weekday of a day, 0 for Sunday. */
export const weekdayOf = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay();
export const plusDays = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
/**
 * The moment of a New York wall clock time. In the spring gap (2:00 to 3:00 AM) it is the moment an hour later on the clock; in the fall's double hour, the first one.
 * Minutes may run past midnight (1440 is the next day's 0:00).
 */
export function nyMoment(day: string, min: number): number {
  const d = plusDays(day, Math.floor(min / 1440)), m = ((min % 1440) + 1440) % 1440, wall = Date.parse(`${d}T00:00:00Z`) + m * MIN;
  const a = wall - offset(wall - offset(wall)), b = wall - offset(wall);
  // Two answers in the fall: the earlier. In the gap neither reads back: then the clock an hour on.
  const good = [a, b].filter((t) => parts(t).day === d && parts(t).min === m).sort((x, y) => x - y);
  return good[0] ?? wall - offset(wall - 6 * 3_600_000);
}

/* ---------- The free half hours ---------- */
/** Every slot that can be booked now, as ISO moments, in order. */
export function freeSlots(h: BookHours, busy: Busy[], now: number, away: string[] = []): string[] {
  if (!h.on) return [];
  const last = now + AHEAD_DAYS * DAY, out = new Set<number>(), today = nyDay(now);
  for (let n = 0; n <= AHEAD_DAYS; n++) {
    const day = plusDays(today, n), span = h.days[weekdayOf(day)];
    if (!span || HOLIDAY.test(day) || away.includes(day)) continue;
    for (let m = span[0]; m + LONG <= span[1]; m += LONG) {
      const t = nyMoment(day, m), end = t + LONG * MIN;
      if (t < now + h.notice * MIN || t > last) continue;
      // The slot must also end within the day's span on the clock, which a DST change could stretch.
      if (busy.some((b) => (b.call ? t < b.end + h.gap * MIN && end > b.start - h.gap * MIN : t < b.end && end > b.start))) continue;
      out.add(t);
    }
  }
  return [...out].sort((a, b) => a - b).map((t) => new Date(t).toISOString());
}
/** Whether one moment is free now: the server asks it again inside the booking's transaction. */
export const isFree = (h: BookHours, busy: Busy[], now: number, at: string, away: string[] = []) => freeSlots(h, busy, now, away).includes(at);

/* ---------- Alex's busy times ---------- */
/** A busy time as Alex entered it. Weekly ones come back at the same New York time every week, until `until` (a day, included) if there is one. */
export interface BusyTime { id: number; title: string; starts_at: string; ends_at: string; weekly: boolean; until: string | null }
/** Each time a busy time happens between `from` and `to` (ms), with its own start and end. Weekly ones keep their clock time across DST. */
export function occurrences(b: BusyTime, from: number, to: number): { start: number; end: number }[] {
  const s = Date.parse(b.starts_at), e = Date.parse(b.ends_at);
  if (!(e > s)) return [];
  if (!b.weekly) return s < to && e > from ? [{ start: s, end: e }] : [];
  const day = nyDay(s), min = nyMin(s), long = Math.round((e - s) / MIN), out: { start: number; end: number }[] = [];
  // The first week that can reach `from`, then week by week. At most a few years of weeks are ever asked for.
  const skip = Math.max(0, Math.floor((from - e) / (7 * DAY)) - 1);
  for (let k = skip; k < skip + 600; k++) {
    const d = plusDays(day, 7 * k);
    if (b.until && d > b.until) break;
    const a = nyMoment(d, min), z = a + long * MIN;
    if (a >= to) break;
    if (z > from) out.push({ start: a, end: z });
  }
  return out;
}

/** Checks hours that came from the admin. Throws a sentence Alex can read. */
export function hoursFrom(v: unknown, old: BookHours = BOOK_HOURS): BookHours {
  const x = (v && typeof v === 'object' ? v : {}) as Partial<Record<keyof BookHours, unknown>>, bad = (s: string): never => { throw new Error(s); };
  const days = x.days === undefined ? old.days : Array.isArray(x.days) && x.days.length === 7 ? x.days.map((d) => {
    if (d === null || d === false) return null;
    const [a, z] = Array.isArray(d) ? d.map(Number) : [NaN, NaN];
    if (!Number.isInteger(a) || !Number.isInteger(z) || a < 0 || z > 1440) return bad('That time could not be read.');
    if (z - a < LONG) return bad(`Leave at least ${LONG} minutes between the two times.`);
    return [a, z] as Span;
  }) : bad('Those days could not be read.');
  const minutes = (v: unknown, d: number, most: number, what: string) => (v === undefined ? d : Number.isInteger(v) && (v as number) >= 0 && (v as number) <= most ? (v as number) : bad(`${what}: a whole number of minutes from 0 to ${most}.`));
  const link = x.link === undefined ? old.link : typeof x.link === 'string' ? x.link.trim().slice(0, 300) : '';
  if (link && !/^https:\/\/[^\s/@]+\.[^\s/@]+(\/\S*)?$/i.test(link)) bad('The meeting link should start with https://, such as https://meet.google.com/abc-defg-hij.');
  return { on: x.on === undefined ? old.on : x.on === true, days, notice: minutes(x.notice, old.notice, 48 * 60, 'Notice'), gap: minutes(x.gap, old.gap, 120, 'Time between calls'), link };
}

/* ---------- Words ---------- */
/** A time zone the browser named, if this runtime knows it. Anything else is New York. */
export function zoneOf(v: unknown): string {
  const z = typeof v === 'string' ? v.trim().slice(0, 64) : '';
  if (!/^[A-Za-z_]+(\/[A-Za-z0-9_+-]+){0,2}$|^UTC$/.test(z)) return ZONE;
  try { new Intl.DateTimeFormat('en-US', { timeZone: z }).format(0); return z; } catch { return ZONE; }
}
/** "Tuesday, December 22 at 3:00 PM" in a zone, with the zone's short name when asked: "3:00 PM EST". */
export function whenIn(t: string | number, zone: string, o: { zoneName?: boolean; year?: boolean } = {}) {
  const d = new Date(t), date = d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', ...(o.year ? { year: 'numeric' } : {}), timeZone: zone });
  return `${date} at ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: zone, ...(o.zoneName ? { timeZoneName: 'short' } : {}) })}`;
}
/** "3:00 PM" */
export const clockIn = (t: string | number, zone: string) => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: zone });
/** Whether two zones show the same clock at that moment. */
export const sameClock = (t: number, a: string, b: string) => clockIn(t, a) === clockIn(t, b) && new Date(t).toLocaleDateString('en-CA', { timeZone: a }) === new Date(t).toLocaleDateString('en-CA', { timeZone: b });

/** What the booking page says about recording, and the line in the confirmation (18 Pa.C.S. § 5704(4): everybody on the call has to agree first). */
export const RECORD = {
  ask: 'You may record and transcribe the call, so we can write your estimate from it.',
  yes: "We record and transcribe the call to write your estimate. Tell us if you'd rather not.",
  no: "We won't record the call. We take notes instead.",
  /** For Alex, on the call sheet and in the event. */
  say: 'At the start, say: "We record and transcribe this call to write your estimate. Is that OK?" Record only after a yes.',
};
