import { HOURS, type Hours, type Talk } from '../src/shared/talk.js';
import { keepBoth } from './clash.js';
import { one, q, type Row } from './db.js';
import { dayOf, inDays } from './next.js';
import { moment } from './shapes.js';
import { Fail } from './util.js';

/** When Alex can talk: one setting, and two or three free moments from it for "Suggest a call" and the assistant. There is no booking page; Alex confirms every call. */
const LONG = 30, MIN = 60_000, AHEAD = 16 * 60 * MIN;
const setting = async (): Promise<Hours> => ({ ...HOURS, ...((await one(`SELECT value FROM settings WHERE key = 'talk'`))?.value ?? {}) });
/** Days on which nobody suggests a call, also when they aren't in the calendar. */
const HOLIDAY = /-(01-01|07-04|12-24|12-25|12-31)$/;
const weekday = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay(), at = (day: string, min: number) => Date.parse(String(moment(`${day}T${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`)));

/**
 * At most three, on different days, not before they had time to answer, and free in the calendar. An event of whole days about nobody (away, a trip) takes its days.
 * Two come from the next days and the third from the other end of the week, so that people who work in the evening find one too.
 */
export async function freeTimes(now = new Date(), hours?: Hours): Promise<string[]> {
  const h = hours ?? (await setting()), busy = await q(`SELECT starts_at, ends_at, all_day FROM events WHERE COALESCE(ends_at, starts_at) > $1::timestamptz - interval '2 days' AND starts_at < $1::timestamptz + interval '30 days' AND (NOT all_day OR (person_id IS NULL AND project_id IS NULL AND kind = 'other'))`, [now]);
  const away = busy.filter((e) => e.all_day).map((e) => [dayOf(e.starts_at), dayOf(e.ends_at ?? e.starts_at)]), taken = busy.filter((e) => !e.all_day).map((e) => { const s = +new Date(e.starts_at); return [s, Math.max(s + LONG * MIN, e.ends_at ? +new Date(e.ends_at) : 0)]; });
  const days: { weekend: boolean; free: number[] }[] = [];
  for (let n = 0; n <= 21; n++) {
    const day = inDays(n, now), w = weekday(day), weekend = w === 0 || w === 6, [from, to] = weekend ? h.weekend : h.week;
    if (!h.days[w] || HOLIDAY.test(day) || away.some(([a, z]) => day >= a && day <= z)) continue;
    const free: number[] = []; for (let m = from; m + LONG <= to; m += LONG) { const t = at(day, m); if (t >= +now + AHEAD && !taken.some(([a, z]) => t < z && t + LONG * MIN > a)) free.push(t); }
    if (free.length) days.push({ weekend, free });
  }
  const two = days.slice(0, 2), rest = days.slice(2), third = rest.slice(0, 6).find((d) => two.every((x) => x.weekend !== d.weekend)) ?? rest[0];
  // Not always the same hour: the first one early, the second one late.
  return [...two, ...(third ? [third] : [])].map((d, i) => new Date(i === 1 ? d.free.at(-1)! : d.free[0]).toISOString());
}

const span = (v: unknown, old: [number, number]): [number, number] => {
  if (v === undefined) return old;
  const [a, z] = Array.isArray(v) ? v.map(Number) : [];
  if (!Number.isInteger(a) || !Number.isInteger(z) || a < 0 || z > 1440) throw new Fail(400, 'That time could not be read.');
  if (z - a < LONG) throw new Fail(400, 'Leave at least half an hour between the two times.');
  return [a, z];
};
export async function talk(b: Row | null): Promise<Talk> {
  let hours = await setting();
  if (b) {
    keepBoth(b, hours);
    if (b.days !== undefined && !(Array.isArray(b.days) && b.days.length === 7)) throw new Fail(400, 'Those days could not be read.');
    hours = { days: b.days ? b.days.map((x: unknown) => x === true) : hours.days, week: span(b.week, hours.week), weekend: span(b.weekend, hours.weekend) };
    await q(`INSERT INTO settings (key, value) VALUES ('talk', $1::jsonb) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [JSON.stringify(hours)]);
  }
  return { hours, times: await freeTimes(new Date(), hours) };
}
