import { one, q, tx, type Row } from './db.js';
import { syncMoney } from './platform.js';
import { idOf } from './shapes.js';
import { beforeTax } from './stripe.js';
import { Fail } from './util.js';

/**
 * "Same person?": somebody who wrote on WhatsApp or Instagram is a new person at first, because a name or a number proves nothing.
 * Here are the people it could be, with the reason. Only Alex's click brings them together.
 * The same for somebody whose address came back: often they wrote once more with the right one.
 */
export const likely = (id: number) => q(`WITH me AS (SELECT h.id, lower(btrim(regexp_replace(h.name, '\\s+', ' ', 'g'))) AS name, right(regexp_replace(COALESCE(c.phone, h.phone, ''), '\\D', '', 'g'), 10) AS phone, c.apart, c.thread_id FROM people h JOIN threads t ON t.person_id = h.id JOIN contacts c ON c.thread_id = t.id WHERE h.id = $1 AND h.email IS NULL ORDER BY c.created_at LIMIT 1)
  SELECT x.* FROM (SELECT h.id::int, h.name, h.email, h.company, CASE WHEN strpos(said.text, ' ' || h.email || ' ') > 0 THEN 'They wrote this address' WHEN length(me.phone) = 10 AND right(regexp_replace(COALESCE(h.phone, ''), '\\D', '', 'g'), 10) = me.phone THEN 'Same phone number' WHEN me.name LIKE '% %' AND lower(btrim(regexp_replace(h.name, '\\s+', ' ', 'g'))) = me.name THEN 'Same name' END AS why
    FROM me CROSS JOIN LATERAL (SELECT ' ' || regexp_replace(regexp_replace(COALESCE(lower(string_agg(body, ' ')), ''), '[^a-z0-9._%+@-]+', ' ', 'g'), '\\.*( |$)', ' ', 'g') AS text FROM messages WHERE thread_id = me.thread_id AND direction = 'in') said JOIN people h ON h.id <> me.id AND NOT h.id = ANY(me.apart)) x WHERE x.why IS NOT NULL ORDER BY x.why = 'Same name', x.id LIMIT 3`, [id]).then(async (l) => [...l, ...(await twins(id))]);
const twins = (id: number) => q(`SELECT x.* FROM (SELECT h.id::int, h.name, h.email, h.company, CASE WHEN length(me.phone) = 10 AND right(regexp_replace(COALESCE(h.phone, ''), '\\D', '', 'g'), 10) = me.phone THEN 'Same phone number' WHEN me.name LIKE '% %' AND lower(btrim(regexp_replace(h.name, '\\s+', ' ', 'g'))) = me.name THEN 'Same name' END AS why
    FROM (SELECT id, lower(btrim(regexp_replace(name, '\\s+', ' ', 'g'))) AS name, right(regexp_replace(COALESCE(phone, ''), '\\D', '', 'g'), 10) AS phone FROM people WHERE id = $1 AND mail_bad = 'bounced') me JOIN people h ON h.id <> me.id) x WHERE x.why IS NOT NULL ORDER BY x.why = 'Same name', x.id LIMIT 3`, [id]);

/** Whether `id` can become a part of somebody else: only who wrote in a chat, or whose address came back, and who has nothing of their own yet. */
export const loose = async (id: number) => !!(await one(`SELECT 1 FROM people h WHERE h.id = $1 AND (h.mail_bad = 'bounced' OR (h.email IS NULL AND EXISTS (SELECT 1 FROM contacts c JOIN threads t ON t.id = c.thread_id WHERE t.person_id = h.id))) AND NOT EXISTS (SELECT 1 FROM projects WHERE person_id = h.id) AND NOT EXISTS (SELECT 1 FROM proposals WHERE person_id = h.id)`, [id]));
/** "Not them": isn't offered again, or with `no: false` is. */
export async function apart(id: number, b: Row) {
  const other = idOf(String(b.person ?? ''));
  await q(`UPDATE contacts SET apart = CASE WHEN $3 THEN array_append(array_remove(apart, $2::bigint), $2::bigint) ELSE array_remove(apart, $2::bigint) END WHERE thread_id IN (SELECT id FROM threads WHERE person_id = $1)`, [id, other, b.no !== false]);
  return { ok: true };
}
/** Brings two people together. What the other one has stays; only gaps are filled. The admin waits with this until the time for Undo is over. */
export async function merge(id: number, b: Row) {
  const into = idOf(String(b.into ?? ''));
  if (await one(`SELECT 1 FROM people f, people h WHERE f.id = $1 AND h.id = $2 AND f.tax_rate IS NOT NULL AND h.tax_rate IS NULL`, [id, into])) await beforeTax(into); // As when Alex sets it there.
  return tx(async () => {
    const both = await q(`SELECT * FROM people WHERE id = ANY($1::bigint[]) ORDER BY id FOR UPDATE`, [[id, into]]), from = both.find((p) => Number(p.id) === id), to = both.find((p) => Number(p.id) === into);
    if (!from || !to || id === into) throw new Fail(404, 'That person is gone.');
    if (!(await loose(id))) throw new Fail(409, 'They already have a project, a proposal or an email address of their own, so this stays apart.');
    for (const t of ['threads', 'events', 'client_memory', 'talks']) await q(`UPDATE ${t} SET person_id = $2 WHERE person_id = $1`, [id, into]);
    await q(`INSERT INTO facts (person_id, key, value, "by", updated_at) SELECT $2, key, value, "by", updated_at FROM facts WHERE person_id = $1 ON CONFLICT (person_id, key) DO NOTHING`, [id, into]);
    await q(`UPDATE people h SET phone = COALESCE(NULLIF(h.phone, ''), f.phone), company = COALESCE(NULLIF(h.company, ''), f.company), name = COALESCE(NULLIF(h.name, ''), f.name), note = concat_ws(E'\\n', NULLIF(h.note, ''), NULLIF(f.note, '')), stage = CASE WHEN h.stage = 'new' THEN f.stage ELSE h.stage END,
      one_time = CASE WHEN h.one_time = 0 THEN f.one_time ELSE h.one_time END, monthly = CASE WHEN h.monthly = 0 THEN f.monthly ELSE h.monthly END, won_at = COALESCE(h.won_at, f.won_at), visit_id = COALESCE(h.visit_id, f.visit_id),
      old_emails = h.old_emails || f.old_emails || CASE WHEN f.email IS NULL THEN '{}' ELSE ARRAY[f.email] END,
      tax_rate = COALESCE(h.tax_rate, f.tax_rate), tax_why = CASE WHEN h.tax_rate IS NULL AND f.tax_rate IS NOT NULL THEN f.tax_why ELSE h.tax_why END FROM people f WHERE h.id = $2 AND f.id = $1`, [id, into]);
    await syncMoney(into); // With a project, the amounts are the project's.
    // What the assistant offered to remember names its person.
    await q(`UPDATE talks SET offers = (SELECT jsonb_agg(CASE WHEN o->'person' = to_jsonb($1::bigint) THEN o || jsonb_build_object('person', $2::bigint) ELSE o END ORDER BY n) FROM jsonb_array_elements(offers) WITH ORDINALITY x(o, n)) WHERE offers @> jsonb_build_array(jsonb_build_object('person', $1::bigint))`, [id, into]);
    await q(`DELETE FROM people WHERE id = $1`, [id]);
    return { id: into };
  });
}
