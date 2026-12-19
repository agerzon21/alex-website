import { one, q, tx } from './db.js';
import { dayOf } from './next.js';
import { answerBy, warnAt, type Away } from './reply.js';
import { idOf } from './shapes.js';
import { Fail } from './util.js';

/**
 * The 24-hour clocks of clients on care (CARE-PLAN.md, part e). Nothing is stored when something arrives: like Today and the pushes (push.ts), the clocks are read from what is
 * in the database, so no way in (email, WhatsApp, Instagram, the portal) can forget to start one, and none of them can forget to stop one.
 *
 * What starts a clock, for somebody with a project on care that is live:
 * - a conversation in the inbox: their first message after Alex's last one (`thread`);
 * - a change they asked for on their page that is still new (`request`), or their newest note on one after Alex's last note (also `request`, with `note` set).
 * What stops it: a message from Alex in that conversation, a note Alex shows them, a request that is no longer new, or "Answered" (reply_marks), for what came before it.
 * A note of theirs after Alex's question on a change that is still new starts one too, and so does a note on a change Alex wrote down for them.
 * How long: reply.ts, the rule in one place. Alex's days off pause it.
 */
const REAL = (m: string) => `NOT ${m}.headers ? 'robot' AND COALESCE(${m}.headers->>'auto', '') <> 'true'`;
const NAME = `COALESCE(NULLIF(h.name, ''), h.email, h.phone, 'A client')`;
const CARE = `(SELECT DISTINCT person_id FROM projects WHERE care AND phase = 'live')`;
const EVER = `'-infinity'::timestamptz`;
/** When the clocks began (clock-tables.ts): nothing older starts one, so the first deploy doesn't turn old messages red. */
const FROM = `COALESCE((SELECT (value #>> '{}')::timestamptz FROM settings WHERE key = 'clocks_from'), ${EVER})`;
const SHOWN = (r: string, after: string) => `EXISTS (SELECT 1 FROM request_notes n WHERE n.request_id = ${r}.id AND n.visible AND NOT n.draft AND n.who <> 'client' AND n.created_at > ${after})`;
/** A change they asked for on their page that is new, unanswered and not marked "Answered": its own clock, from when they sent it. Otherwise their newest notes on it start one. */
const FRESH = `r."by" = 'client' AND r.message_id IS NULL AND r.status = 'new' AND (k.marked_at IS NULL OR k.marked_at < r.created_at) AND NOT ${SHOWN('r', 'r.created_at')} AND r.created_at >= ${FROM}`;

/** Alex's days off: whole days in the calendar, about nobody, that clients may see (the "I'm away" switch). The same as `backOn` in platform.ts. */
export async function awayDays(): Promise<Away> {
  const rows = await q(`SELECT starts_at, COALESCE(ends_at, starts_at) AS ends_at FROM events WHERE person_id IS NULL AND project_id IS NULL AND visible AND all_day AND COALESCE(ends_at, starts_at) > now() - interval '60 days' AND starts_at < now() + interval '400 days' ORDER BY starts_at`);
  return rows.map((r) => [dayOf(r.starts_at), dayOf(r.ends_at)]);
}
/** Days off that go on now or start within a week, for the client's page: the first and last day, and the day the answers come. */
export async function awaySoon(now = new Date()): Promise<{ from: string; to: string; back: string } | null> {
  const today = dayOf(now), week = dayOf(+now + 7 * 86_400_000), list = (await awayDays()).filter(([, z]) => z >= today).sort((a, b) => a[0].localeCompare(b[0]));
  if (!list.length || list[0][0] > week) return null;
  // Days off that touch each other are one stretch.
  let [from, to] = list[0];
  for (const [a, z] of list.slice(1)) { if (a <= dayOf(Date.parse(`${to}T12:00:00Z`) + 86_400_000)) to = z > to ? z : to; else break; }
  return { from, to, back: dayOf(Date.parse(`${to}T12:00:00Z`) + 86_400_000) };
}

export interface Clock { place: 'thread' | 'request'; id: number; person_id: number; name: string; /** What they wrote, the start of it. */ words: string; note: boolean; arrived: string; by: string; warn: string; late: boolean; soon: boolean }
/** Every clock that runs, the latest first. */
export async function clocks(now = new Date(), away?: Away): Promise<Clock[]> {
  const days = away ?? (await awayDays());
  const rows = await q(`SELECT * FROM (
      SELECT 'thread' AS place, t.id::int, t.person_id::int, ${NAME} AS name, f.at AS arrived, f.words, false AS note
        FROM threads t JOIN ${CARE} c ON c.person_id = t.person_id JOIN people h ON h.id = t.person_id LEFT JOIN reply_marks k ON k.place = 'thread' AND k.ref = t.id
        JOIN LATERAL (SELECT m.created_at AS at, left(COALESCE(NULLIF(m.body, ''), m.headers->>'note', ''), 300) AS words FROM messages m WHERE m.thread_id = t.id AND m.direction = 'in' AND ${REAL('m')}
          AND m.created_at > GREATEST(COALESCE((SELECT max(o.created_at) FROM messages o WHERE o.thread_id = t.id AND o.direction = 'out' AND o.status NOT IN ('failed','bounced') AND ${REAL('o')}), ${EVER}), COALESCE(k.marked_at, ${EVER}), ${FROM})
          ORDER BY m.created_at, m.id LIMIT 1) f ON true
        WHERE t.folder = 'inbox'
      UNION ALL SELECT 'request', r.id::int, p.person_id::int, ${NAME}, r.created_at, left(r.title, 300), false
        FROM requests r JOIN projects p ON p.id = r.project_id JOIN ${CARE} c ON c.person_id = p.person_id JOIN people h ON h.id = p.person_id LEFT JOIN reply_marks k ON k.place = 'request' AND k.ref = r.id
        WHERE ${FRESH}
      UNION ALL SELECT 'request', r.id::int, p.person_id::int, ${NAME}, f.at, f.words, true
        FROM requests r JOIN projects p ON p.id = r.project_id JOIN ${CARE} c ON c.person_id = p.person_id JOIN people h ON h.id = p.person_id LEFT JOIN reply_marks k ON k.place = 'request' AND k.ref = r.id
        JOIN LATERAL (SELECT n.created_at AS at, left(n.text, 300) AS words FROM request_notes n WHERE n.request_id = r.id AND n.who = 'client' AND n.visible
          AND n.created_at > GREATEST(COALESCE((SELECT max(o.created_at) FROM request_notes o WHERE o.request_id = r.id AND o.visible AND NOT o.draft AND o.who <> 'client'), ${EVER}), COALESCE(k.marked_at, ${EVER}), ${FROM})
          ORDER BY n.created_at, n.id LIMIT 1) f ON true
        WHERE NOT (${FRESH})
    ) x ORDER BY arrived`);
  return rows.map((r) => {
    const by = answerBy(r.arrived, days), warn = warnAt(r.arrived, days);
    return { place: r.place, id: r.id, person_id: r.person_id, name: String(r.name), words: String(r.words ?? ''), note: r.note === true, arrived: new Date(r.arrived).toISOString(), by, warn, late: +new Date(by) <= +now, soon: +new Date(warn) <= +now };
  });
}

/** POST admin/clock {place, id}: "Answered", for an answer that went another way. {undo: true} takes it back. */
export async function answered(b: Record<string, unknown>) {
  const place = b.place === 'thread' || b.place === 'request' ? b.place : null, id = idOf(String(b.id ?? ''));
  if (!place || !id) throw new Fail(400, 'Which one?');
  if (!(await one(place === 'thread' ? `SELECT 1 FROM threads WHERE id = $1` : `SELECT 1 FROM requests WHERE id = $1`, [id]))) throw new Fail(404, 'It is gone.');
  // Undo brings back the "Answered" before, if there was one, so an older message doesn't come back as late.
  if (b.undo === true) await tx(async () => { await q(`DELETE FROM reply_marks WHERE place = $1 AND ref = $2 AND was IS NULL`, [place, id]); await q(`UPDATE reply_marks SET marked_at = was, was = NULL WHERE place = $1 AND ref = $2`, [place, id]); });
  else await q(`INSERT INTO reply_marks (place, ref) VALUES ($1, $2) ON CONFLICT (place, ref) DO UPDATE SET was = reply_marks.marked_at, marked_at = now()`, [place, id]);
  return { ok: true };
}
