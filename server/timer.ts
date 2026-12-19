import { tick } from './booking.js';
import { offsite, offsiteOn } from './offsite.js';
import { claim } from './util.js';
import { noticed, watch } from './watch.js';

/**
 * The clock on a host without crons (Cloady): what vercel.json's crons call on Vercel, by the same functions, plus the backup outside the host.
 * Started only by main.ts, never on Vercel, where the crons stay. Each run first claims its slot in the database (util.ts `claim`): however many servers run,
 * and however often one restarts, a slot runs once. A daily run that was missed (a restart at 11:00) still runs once within 6 hours.
 * TIMER=off turns it off (a rehearsal app); TIMER_JOBS=offsite,watch runs only those.
 */
type Job = { name: string; /** The slot `now` belongs to, or null when nothing is due. */ slot: (now: Date) => string | null; run: () => Promise<unknown> };
const day = (d: Date) => d.toISOString().slice(0, 10), HOUR = 3_600_000, LATE = 6 * HOUR;
/** A daily or weekly time in UTC, like a cron line: due from that minute for `LATE`, and named after the day it was due. */
const at = (hour: number, weekday?: number) => (now: Date) => {
  for (const back of [0, 1]) {
    const due = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - back, hour));
    if ((weekday === undefined || due.getUTCDay() === weekday) && +now >= +due && +now - +due < LATE) return day(due);
  }
  return null;
};
const every = () => Math.min(60, Math.max(5, Number(process.env.OFFSITE_EVERY_MIN) || 15));
export const JOBS: Job[] = [
  { name: 'watch', slot: at(11), run: () => watch() }, // vercel.json: "0 11 * * *"
  { name: 'tick', slot: at(23, 0), run: () => tick().catch((e) => noticed(e, 'tick')) }, // vercel.json: "0 23 * * 0"
  { name: 'offsite', slot: (now) => (offsiteOn() ? String(Math.floor(+now / (every() * 60_000))) : null), run: () => offsite() },
];

const done = new Map<string, string>(), running = new Set<string>();
/** One look: every job whose slot is due and not yet taken here runs, if this server claims it first. */
export async function look(now = new Date(), jobs = JOBS) {
  const only = (process.env.TIMER_JOBS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  await Promise.all(jobs.filter((j) => !only.length || only.includes(j.name)).map(async (j) => {
    const slot = j.slot(now);
    if (!slot || done.get(j.name) === slot || running.has(j.name)) return;
    running.add(j.name);
    try {
      const mine = await claim(`${j.name}:${slot}`);
      done.set(j.name, slot);
      if (mine) { console.log(`timer: ${j.name} for ${slot}`); await j.run(); }
    } catch (e) { console.error(`timer: ${j.name} failed:`, (e as Error)?.message ?? e); } // No slot taken: the next look tries again.
    finally { running.delete(j.name); }
  }));
}
let handle: ReturnType<typeof setInterval> | null = null;
export function startTimer() {
  if (handle || /^(off|0|false|no)$/i.test(process.env.TIMER ?? '')) return false;
  const ms = Math.max(100, Number(process.env.TIMER_EVERY_MS) || 60_000);
  handle = setInterval(() => void look(), ms);
  setTimeout(() => void look(), Math.min(ms, 5000));
  return true;
}
export function stopTimer() { if (handle) clearInterval(handle); handle = null; }
