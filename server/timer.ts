import { tick } from './booking.js';
import { clientPushes } from './client-push.js';
import { abortOffsite, offsite, offsiteOn } from './offsite.js';
import { production } from './host.js';
import { pushes } from './push.js';
import { claim } from './util.js';
import { noticed, watch } from './watch.js';

/**
 * The clock on a host without crons (Cloady): what vercel.json's crons call on Vercel, by the same functions, plus the backup outside the host.
 * Started only by main.ts, never on Vercel, where the crons stay. Each run first claims its slot in the database (util.ts `claim`): however many servers run,
 * and however often one restarts, a slot runs once. A daily run that was missed (a restart at 11:00) still runs once within 6 hours.
 * It runs on the real site (SITE_ENV=production) unless TIMER=off, and elsewhere (a rehearsal on the real data) only with TIMER=on. TIMER_JOBS=offsite,watch runs only those.
 * A job that claimed its slot and then broke off runs again only in its next slot: the daily check tomorrow (and watching() notices a missed day), the backup in 15 minutes.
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
  // What quiet hours held overnight, as GET /api/morning does: vercel.json "0 13 * * *" and "/api/morning?at=16" at "0 16 * * *". Both never throw.
  { name: 'morning', slot: at(13), run: () => Promise.all([clientPushes(), pushes()]) },
  { name: 'morning16', slot: at(16), run: () => Promise.all([clientPushes(), pushes()]) },
  { name: 'offsite', slot: (now) => (offsiteOn() ? String(Math.floor(+now / (every() * 60_000))) : null), run: () => offsite() },
];

const done = new Map<string, string>(), running = new Set<string>(), inflight = new Set<Promise<unknown>>();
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
      if (mine) { console.log(`timer: ${j.name} for ${slot}`); const p = j.run(); inflight.add(p); try { await p; } finally { inflight.delete(p); } }
    } catch (e) { console.error(`timer: ${j.name} failed:`, (e as Error)?.message ?? e); } // No slot taken: the next look tries again.
    finally { running.delete(j.name); }
  }));
}
let handle: ReturnType<typeof setInterval> | null = null;
export function startTimer() {
  const t = (process.env.TIMER ?? '').trim();
  if (handle || /^(off|0|false|no)$/i.test(t) || (!production() && !/^(on|1|true|yes)$/i.test(t))) return false;
  const ms = Math.max(100, Number(process.env.TIMER_EVERY_MS) || 60_000);
  handle = setInterval(() => void look(), ms);
  setTimeout(() => void look(), Math.min(ms, 5000));
  return true;
}
/** No new runs; a backup under way stops at once. Resolves when the job that runs now is over. */
export function stopTimer(): Promise<unknown> { if (handle) clearInterval(handle); handle = null; abortOffsite(); return Promise.allSettled([...inflight]); }
