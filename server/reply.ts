/**
 * The 24-hour reply for clients on care (docs/redesign/CARE-PLAN.md, part e; Alex's #191): the rule itself, in one place, free of the database and of imports,
 * so the server, Today and the tests all count the same way. clocks.ts finds what runs; this file only counts time.
 *
 * Every day counts, weekends too (Alex, December 18). Alex's days off (the "I'm away" days in the calendar) pause the clock: it stands still on those days and goes on the next morning.
 */
export const HOURS = 24;
/** The second push comes when this many hours are left. */
export const WARN = 6;
const TZ = 'America/New_York';
/** Which days the clock runs on. Every day, weekends too. Business days only would be this one line:
 *  `export const COUNTS = (day: string) => ![0, 6].includes(new Date(`${day}T12:00:00Z`).getUTCDay());` */
export const COUNTS = (_day: string) => true;

/** Days off, whole days in New York, the first and the last included: ['2026-12-24', '2026-12-26']. */
export type Away = [first: string, last: string][];
const dayOf = (t: number) => new Date(t).toLocaleDateString('en-CA', { timeZone: TZ });
const nextDay = (day: string) => new Date(Date.parse(`${day}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
/** New York's offset from UTC at a moment, in milliseconds. */
const offset = (t: number) => Date.parse(`${new Date(t).toLocaleString('sv-SE', { timeZone: TZ }).replace(' ', 'T')}Z`) - (t - (((t % 1000) + 1000) % 1000));
/** Midnight at the start of a New York day. */
const midnight = (day: string) => { const u = Date.parse(`${day}T00:00:00Z`); return u - offset(u - offset(u)); };
export const counts = (day: string, away: Away = []) => COUNTS(day) && !away.some(([a, z]) => day >= a && day <= z);

/** The moment when `hours` of counted time have passed since `from`. Days that don't count are skipped whole. */
export function after(from: string | number | Date, hours: number, away: Away = []): string {
  let t = +new Date(from), left = hours * 3_600_000;
  for (let i = 0; i < 800; i++) {
    const d = dayOf(t), end = midnight(nextDay(d));
    if (counts(d, away)) { if (t + left <= end) return new Date(t + left).toISOString(); left -= end - t; }
    t = end;
  }
  return new Date(t + left).toISOString();
}
/** When the answer is due. */
export const answerBy = (arrived: string | number | Date, away: Away = []) => after(arrived, HOURS, away);
/** When the second push is due: WARN hours before the end, counted the same way. */
export const warnAt = (arrived: string | number | Date, away: Away = []) => after(arrived, HOURS - WARN, away);
/** 'late': the time is up. 'soon': WARN hours or less are left. */
export function stage(arrived: string | number | Date, away: Away = [], now: number | Date = Date.now()): 'running' | 'soon' | 'late' {
  const n = +now;
  return +new Date(answerBy(arrived, away)) <= n ? 'late' : +new Date(warnAt(arrived, away)) <= n ? 'soon' : 'running';
}
