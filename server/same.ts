import { one, q, tx, type Row } from './db.js';
import { idOf } from './shapes.js';
import { Fail } from './util.js';

/**
 * "Same person?": somebody who wrote on WhatsApp is a new person at first, because a name or a number proves nothing.
 * Here are the people it could be, with the reason. Only Alex's click brings them together.
 */
export const likely = (id: number) => q(`WITH me AS (SELECT h.id, lower(btrim(regexp_replace(h.name, '\\s+', ' ', 'g'))) AS name, right(regexp_replace(COALESCE(c.phone, h.phone, ''), '\\D', '', 'g'), 10) AS phone, c.apart, c.thread_id FROM people h JOIN threads t ON t.person_id = h.id JOIN contacts c ON c.thread_id = t.id WHERE h.id = $1 AND h.email IS NULL ORDER BY c.created_at LIMIT 1)
  SELECT x.* FROM (SELECT h.id::int, h.name, h.email, h.company, CASE WHEN strpos(said.text, ' ' || h.email || ' ') > 0 THEN 'They wrote this address' WHEN length(me.phone) = 10 AND right(regexp_replace(COALESCE(h.phone, ''), '\\D', '', 'g'), 10) = me.phone THEN 'Same phone number' WHEN me.name LIKE '% %' AND lower(btrim(regexp_replace(h.name, '\\s+', ' ', 'g'))) = me.name THEN 'Same name' END AS why
    FROM me CROSS JOIN LATERAL (SELECT ' ' || regexp_replace(regexp_replace(COALESCE(lower(string_agg(body, ' ')), ''), '[^a-z0-9._%+@-]+', ' ', 'g'), '\\.*( |$)', ' ', 'g') AS text FROM messages WHERE thread_id = me.thread_id AND direction = 'in') said JOIN people h ON h.id <> me.id AND NOT h.id = ANY(me.apart)) x WHERE x.why IS NOT NULL ORDER BY x.why = 'Same name', x.id LIMIT 3`, [id]);

/** Whether `id` can become a part of somebody else: only who wrote on WhatsApp and has nothing of their own yet. */
export const loose = async (id: number) => !!(await one(`SELECT 1 FROM people h WHERE h.id = $1 AND h.email IS NULL AND EXISTS (SELECT 1 FROM contacts c JOIN threads t ON t.id = c.thread_id WHERE t.person_id = h.id) AND NOT EXISTS (SELECT 1 FROM projects WHERE person_id = h.id) AND NOT EXISTS (SELECT 1 FROM proposals WHERE person_id = h.id)`, [id]));
/** "Not them": isn't offered again, or with `no: false` is. */
export async function apart(id: number, b: Row) {
  const other = idOf(String(b.person ?? ''));
  await q(`UPDATE contacts SET apart = CASE WHEN $3 THEN array_append(array_remove(apart, $2::bigint), $2::bigint) ELSE array_remove(apart, $2::bigint) END WHERE thread_id IN (SELECT id FROM threads WHERE person_id = $1)`, [id, other, b.no !== false]);
  return { ok: true };
}
/** Brings two people together. What the other one has stays; only gaps are filled. The admin waits with this until the time for Undo is over. */
export async function merge(id: number, b: Row) {
  const into = idOf(String(b.into ?? ''));
  return tx(async () => {
    const both = await q(`SELECT * FROM people WHERE id = ANY($1::bigint[]) ORDER BY id FOR UPDATE`, [[id, into]]), from = both.find((p) => Number(p.id) === id), to = both.find((p) => Number(p.id) === into);
    if (!from || !to || id === into) throw new Fail(404, 'That person is gone.');
    if (!(await loose(id))) throw new Fail(409, 'They already have a project, a proposal or an email address of their own, so this stays apart.');
    for (const t of ['threads', 'events', 'client_memory', 'talks']) await q(`UPDATE ${t} SET person_id = $2 WHERE person_id = $1`, [id, into]);
    await q(`INSERT INTO facts (person_id, key, value, "by", updated_at) SELECT $2, key, value, "by", updated_at FROM facts WHERE person_id = $1 ON CONFLICT (person_id, key) DO NOTHING`, [id, into]);
    await q(`UPDATE people h SET phone = COALESCE(NULLIF(h.phone, ''), f.phone), company = COALESCE(NULLIF(h.company, ''), f.company), name = COALESCE(NULLIF(h.name, ''), f.name), note = concat_ws(E'\\n', NULLIF(h.note, ''), NULLIF(f.note, '')), stage = CASE WHEN h.stage = 'new' THEN f.stage ELSE h.stage END,
      one_time = CASE WHEN h.one_time = 0 THEN f.one_time ELSE h.one_time END, monthly = CASE WHEN h.monthly = 0 THEN f.monthly ELSE h.monthly END, won_at = COALESCE(h.won_at, f.won_at) FROM people f WHERE h.id = $2 AND f.id = $1`, [id, into]);
    await q(`DELETE FROM people WHERE id = $1`, [id]);
    return { id: into };
  });
}
