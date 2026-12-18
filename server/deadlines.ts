import { known, reminders, sayDay, upcoming, type Due } from '../src/shared/deadlines.js';
import { q } from './db.js';
import { dayOf } from './next.js';
import { Fail, str } from './util.js';

/**
 * The business's own deadlines (src/shared/deadlines.ts): the Money page lists them, Today shows them from 14 days before, and push.ts
 * reminds Alex's own devices 14 and 3 days before. Nothing here ever emails anybody.
 */
export const doneSet = async () => new Set((await q(`SELECT key || '|' || period AS k FROM deadlines_done`)).map((r) => r.k as string));

/** GET admin/deadlines: the next one of each. POST { key, period }: done for that period; with `undo: true`, not done after all. */
export async function deadlinesAdmin(post: boolean, b: Record<string, any>, today = dayOf()) {
  if (post) {
    const key = str(b.key, 40), period = str(b.period, 20);
    if (!known(key, period, today)) throw new Fail(400, 'That deadline or period is not in the list.');
    if (b.undo === true) await q(`DELETE FROM deadlines_done WHERE key = $1 AND period = $2`, [key, period]);
    else await q(`INSERT INTO deadlines_done (key, period) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [key, period]);
  }
  return { today, list: upcoming(today, await doneSet()) };
}

/** For Today: what falls due within 14 days, or is late. */
export const soonDue = async (today = dayOf()): Promise<Due[]> => upcoming(today, await doneSet()).filter((d) => d.soon);

/** For push.ts: the reminders of today, worded for a notification. Without the year or amounts, which the lock screen would hide. */
export async function dueReminders(now = new Date()) {
  const today = dayOf(now);
  return reminders(today, await doneSet()).map((d) => ({ id: d.id, key: d.key, title: `${d.title}: ${d.days === 0 ? 'due today' : d.days === 1 ? 'due tomorrow' : `due in ${d.days} days`}`, body: `${d.where}, by ${sayDay(d.due, today).replace(/, \d{4}$/, '')}.` }));
}
