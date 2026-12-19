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
/**
 * A phone number as digits with its country code, so that only the same number matches: "+44 7700 900124" is 447700900124 and never (770) 090-0124.
 * Ten digits without a code are a US or Canadian number, as people type them here: "(555) 222-0000" and "+1 555 222 0000" are both 15552220000. Under ten digits it is nobody's ('').
 */
export const TEL = (x: string) => `(CASE WHEN length(regexp_replace(COALESCE(${x}, ''), '\\D', '', 'g')) < 10 THEN '' WHEN COALESCE(${x}, '') ~ '^\\s*\\+' THEN regexp_replace(${x}, '\\D', '', 'g')
  WHEN COALESCE(${x}, '') ~ '^\\s*00' THEN regexp_replace(regexp_replace(${x}, '\\D', '', 'g'), '^00', '') WHEN length(regexp_replace(${x}, '\\D', '', 'g')) = 10 THEN '1' || regexp_replace(${x}, '\\D', '', 'g') ELSE regexp_replace(${x}, '\\D', '', 'g') END)`;
export const likely = (id: number) => q(`WITH me AS (SELECT h.id, lower(btrim(regexp_replace(h.name, '\\s+', ' ', 'g'))) AS name, CASE WHEN COALESCE(c.phone, '') <> '' THEN ${TEL(`'+' || c.phone`)} ELSE ${TEL('h.phone')} END AS phone, c.apart, c.thread_id FROM people h JOIN threads t ON t.person_id = h.id JOIN contacts c ON c.thread_id = t.id WHERE h.id = $1 AND h.email IS NULL ORDER BY c.created_at LIMIT 1)
  SELECT x.* FROM (SELECT h.id::int, h.name, h.email, h.company, CASE WHEN strpos(said.text, ' ' || h.email || ' ') > 0 THEN 'They wrote this address' WHEN me.phone <> '' AND ${TEL('h.phone')} = me.phone THEN 'Same phone number' WHEN me.name LIKE '% %' AND lower(btrim(regexp_replace(h.name, '\\s+', ' ', 'g'))) = me.name THEN 'Same name' END AS why
    FROM me CROSS JOIN LATERAL (SELECT ' ' || regexp_replace(regexp_replace(COALESCE(lower(string_agg(body, ' ')), ''), '[^a-z0-9._%+@-]+', ' ', 'g'), '\\.*( |$)', ' ', 'g') AS text FROM messages WHERE thread_id = me.thread_id AND direction = 'in') said JOIN people h ON h.id <> me.id AND NOT h.id = ANY(me.apart)) x WHERE x.why IS NOT NULL ORDER BY x.why = 'Same name', x.id LIMIT 3`, [id]).then(async (l) => [...l, ...(await twins(id))]);
const twins = (id: number) => q(`SELECT x.* FROM (SELECT h.id::int, h.name, h.email, h.company, CASE WHEN me.phone <> '' AND ${TEL('h.phone')} = me.phone THEN 'Same phone number' WHEN me.name LIKE '% %' AND lower(btrim(regexp_replace(h.name, '\\s+', ' ', 'g'))) = me.name THEN 'Same name' END AS why
    FROM (SELECT id, lower(btrim(regexp_replace(name, '\\s+', ' ', 'g'))) AS name, ${TEL('phone')} AS phone FROM people WHERE id = $1 AND mail_bad = 'bounced') me JOIN people h ON h.id <> me.id) x WHERE x.why IS NOT NULL ORDER BY x.why = 'Same name', x.id LIMIT 3`, [id]);

/**
 * Whether somebody has, or ever had, a client page of their own (portal.ts): invited to it, signed in once, or a conversation on it (shapes.ts ON_PAGE).
 * Such a person is never joined into somebody else (Alex, December 19, 2026): their page conversation would move with them and show on the other person's page,
 * since a thread on the page channel shows to whoever it belongs to. A bounced invite counts too. Into them is fine: then the other one goes, and has no page.
 */
export const PAGE = (h = 'h') => `(${h}.invited_at IS NOT NULL OR EXISTS (SELECT 1 FROM portal_sessions WHERE person_id = ${h}.id) OR EXISTS (SELECT 1 FROM threads WHERE person_id = ${h}.id AND channel = 'portal')
  OR EXISTS (SELECT 1 FROM messages pm JOIN threads pt ON pt.id = pm.thread_id WHERE pt.person_id = ${h}.id AND pm.headers->>'portal' = ${h}.id::text))`;
const hasPage = async (id: number) => !!(await one(`SELECT 1 FROM people h WHERE h.id = $1 AND ${PAGE()}`, [id]));
/** Whether `id` can become a part of somebody else: only who wrote in a chat, or whose address came back, and who has nothing of their own yet: no project, no proposal, no client page (PAGE). */
export const loose = async (id: number) => !!(await one(`SELECT 1 FROM people h WHERE h.id = $1 AND (h.mail_bad = 'bounced' OR (h.email IS NULL AND EXISTS (SELECT 1 FROM contacts c JOIN threads t ON t.id = c.thread_id WHERE t.person_id = h.id))) AND NOT EXISTS (SELECT 1 FROM projects WHERE person_id = h.id) AND NOT EXISTS (SELECT 1 FROM proposals WHERE person_id = h.id) AND NOT ${PAGE()}`, [id]));
/** "Not them": isn't offered again, or with `no: false` is. For chats on their contacts as before, and for everybody in people_apart. */
export async function apart(id: number, b: Row) {
  const other = idOf(String(b.person ?? '')), no = b.no !== false;
  if (!other || other === id || (await q(`SELECT id FROM people WHERE id = ANY($1::bigint[])`, [[id, other]])).length < 2) throw new Fail(404, 'That person is gone.');
  await q(`UPDATE contacts SET apart = CASE WHEN $3 THEN array_append(array_remove(apart, $2::bigint), $2::bigint) ELSE array_remove(apart, $2::bigint) END WHERE thread_id IN (SELECT id FROM threads WHERE person_id = $1)`, [id, other, no]);
  const [a, z] = id < other ? [id, other] : [other, id];
  await q(no ? `INSERT INTO people_apart (a, b) VALUES ($1, $2) ON CONFLICT DO NOTHING` : `DELETE FROM people_apart WHERE a = $1 AND b = $2`, [a, z]);
  return { ok: true };
}
/** What a merge fills in on the person who stays, and an Undo gives back if nobody changed it since. */
const FILLED = ['phone', 'company', 'name', 'note', 'stage', 'one_time', 'monthly', 'won_at', 'visit_id', 'tax_rate', 'tax_why'];
const pick = (r: Row, keys: string[]) => Object.fromEntries(keys.map((k) => [k, r[k] ?? null]));
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
/**
 * Whether `id` can become a part of somebody else. As `loose`, or, when Alex says both addresses belong to one person (`emails`), somebody with an address of their own.
 * Never anybody with a client page (PAGE), a project, a proposal or a Stripe customer: their own things would end up with somebody else.
 */
export const joinable = async (id: number, emails: boolean) => (await loose(id)) || (emails && !!(await one(`SELECT 1 FROM people h WHERE h.id = $1 AND h.email IS NOT NULL AND NOT ${PAGE()} AND NOT EXISTS (SELECT 1 FROM projects WHERE person_id = h.id) AND NOT EXISTS (SELECT 1 FROM proposals WHERE person_id = h.id)
  AND NOT EXISTS (SELECT 1 FROM stripe_customers WHERE person_id = h.id)`, [id])));
/**
 * Brings two people together. What the other one has stays; only gaps are filled. Only Alex's press in the signed-in admin does this, never a message.
 * Everything moved is written down in `merges`, so that `unmerge` can take it back. The joined address goes to old_emails, which nobody can sign in with.
 */
export async function merge(id: number, b: Row) {
  const into = idOf(String(b.into ?? '')), emails = b.emails === true;
  if (await one(`SELECT 1 FROM people f, people h WHERE f.id = $1 AND h.id = $2 AND f.tax_rate IS NOT NULL AND h.tax_rate IS NULL`, [id, into])) await beforeTax(into); // As when Alex sets it there.
  return tx(async () => {
    const both = await q(`SELECT * FROM people WHERE id = ANY($1::bigint[]) ORDER BY id FOR UPDATE`, [[id, into]]), from = both.find((p) => Number(p.id) === id), to = both.find((p) => Number(p.id) === into);
    if (!from || !to || id === into) throw new Fail(404, 'That person is gone.');
    if (await hasPage(id)) throw new Fail(409, `They have a client page of their own (invited, even if the invite came back), so they stay apart: its messages would show on ${to.name || to.email || 'the other person'}'s page.`);
    if (!(await joinable(id, emails))) throw new Fail(409, 'They already have a project, a proposal or an email address of their own, so this stays apart.', from.email && (await joinable(id, true)) ? { emails: true } : {});
    const ids = async (t: string) => (await q(`SELECT id::int FROM ${t} WHERE person_id = $1`, [id])).map((r) => r.id);
    const moved: Row = { threads: await ids('threads'), events: await ids('events'), client_memory: await ids('client_memory'), talks: await ids('talks'), taught: await ids('taught'), letters: (await q(`SELECT delivery_id FROM letters_sent WHERE person_id = $1`, [id])).map((r) => r.delivery_id),
      facts: await q(`SELECT key, value, "by", updated_at FROM facts WHERE person_id = $1`, [id]) };
    for (const t of ['threads', 'events', 'client_memory', 'talks', 'taught', 'letters_sent']) await q(`UPDATE ${t} SET person_id = $2 WHERE person_id = $1`, [id, into]); // taught: what Alex's edits taught (taught.ts) would go with the deleted row.
    moved.added = (await q(`INSERT INTO facts (person_id, key, value, "by", updated_at) SELECT $2, key, value, "by", updated_at FROM facts WHERE person_id = $1 ON CONFLICT (person_id, key) DO NOTHING RETURNING key`, [id, into])).map((r) => r.key);
    await q(`UPDATE people h SET phone = COALESCE(NULLIF(h.phone, ''), f.phone), company = COALESCE(NULLIF(h.company, ''), f.company), name = COALESCE(NULLIF(h.name, ''), f.name), note = concat_ws(E'\\n', NULLIF(h.note, ''), NULLIF(f.note, '')), stage = CASE WHEN h.stage = 'new' THEN f.stage ELSE h.stage END,
      one_time = CASE WHEN h.one_time = 0 THEN f.one_time ELSE h.one_time END, monthly = CASE WHEN h.monthly = 0 THEN f.monthly ELSE h.monthly END, won_at = COALESCE(h.won_at, f.won_at), visit_id = COALESCE(h.visit_id, f.visit_id),
      old_emails = h.old_emails || f.old_emails || CASE WHEN f.email IS NULL THEN '{}' ELSE ARRAY[f.email] END,
      tax_rate = COALESCE(h.tax_rate, f.tax_rate), tax_why = CASE WHEN h.tax_rate IS NULL AND f.tax_rate IS NOT NULL THEN f.tax_why ELSE h.tax_why END FROM people f WHERE h.id = $2 AND f.id = $1`, [id, into]);
    await syncMoney(into); // With a project, the amounts are the project's.
    // What the assistant offered to remember names its person.
    moved.offers = await q(`SELECT id::int, offers FROM talks WHERE offers @> jsonb_build_array(jsonb_build_object('person', $1::bigint))`, [id]);
    await q(`UPDATE talks SET offers = (SELECT jsonb_agg(CASE WHEN o->'person' = to_jsonb($1::bigint) THEN o || jsonb_build_object('person', $2::bigint) ELSE o END ORDER BY n) FROM jsonb_array_elements(offers) WITH ORDINALITY x(o, n)) WHERE offers @> jsonb_build_array(jsonb_build_object('person', $1::bigint))`, [id, into]);
    // Who was joined into this one earlier stays undoable: those records now name the person who stays, and an Undo of this merge gives them back.
    moved.merges = (await q(`UPDATE merges SET into_id = $2 WHERE into_id = $1 RETURNING id::int`, [id, into])).map((r) => r.id);
    const was = await one(`SELECT row_to_json(f) AS r FROM people f WHERE id = $1`, [id]), after = (await one(`SELECT * FROM people WHERE id = $1`, [into]))!;
    await q(`DELETE FROM people WHERE id = $1`, [id]);
    const m = await one(`INSERT INTO merges (into_id, from_id, was, before, after, moved) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id::int`, [into, id, JSON.stringify(was!.r), JSON.stringify({ ...pick(to, FILLED), old_emails: to.old_emails }), JSON.stringify({ ...pick(after, FILLED), old_emails: after.old_emails }), JSON.stringify(moved)]);
    return { id: into, merge: m!.id };
  });
}

/**
 * Undo of a merge, at any time: the person comes back with their own number, conversations, chats, dates, notes and talk with the assistant.
 * What the merge filled in on the other one goes back where Alex hasn't changed it since. Afterwards the two count as not the same, so the suggestion doesn't come back.
 */
export async function unmerge(into: number, b: Row) {
  const mid = idOf(String(b.merge ?? '')), first = await one(`SELECT before, after FROM merges WHERE id = $1 AND into_id = $2 AND undone_at IS NULL`, [mid, into]);
  if (first && !same(first.before.tax_rate, first.after.tax_rate)) await beforeTax(into);
  const back = await tx(async () => {
    const m = await one(`SELECT * FROM merges WHERE id = $1 AND into_id = $2 AND undone_at IS NULL FOR UPDATE`, [mid, into]), to = await one(`SELECT * FROM people WHERE id = $1 FOR UPDATE`, [into]);
    if (!m || !to) throw new Fail(404, 'This was undone already, or the person is gone.');
    const from = Number(m.from_id), was: Row = m.was, moved: Row = m.moved, cols = Object.keys(was).filter((k) => /^[a-z_]+$/.test(k));
    if (await one(`SELECT 1 FROM people WHERE id = $1`, [from])) throw new Fail(409, 'They are back already.');
    if (was.email && (await one(`SELECT 1 FROM people WHERE email = $1`, [was.email]))) throw new Fail(409, `Somebody uses ${was.email} as their address now, so they can't come back as they were.`);
    await q(`INSERT INTO people (${cols.map((c) => `"${c}"`).join(', ')}) SELECT ${cols.map((c) => `r."${c}"`).join(', ')} FROM jsonb_populate_record(NULL::people, $1) r`, [JSON.stringify(was)]);
    for (const t of ['threads', 'events', 'client_memory', 'talks', 'taught']) await q(`UPDATE ${t} SET person_id = $1 WHERE person_id = $2 AND id = ANY($3::bigint[])`, [from, into, moved[t] ?? []]);
    await q(`UPDATE letters_sent SET person_id = $1 WHERE person_id = $2 AND delivery_id = ANY($3::text[])`, [from, into, moved.letters ?? []]);
    await q(`UPDATE merges SET into_id = $1 WHERE into_id = $2 AND id = ANY($3::bigint[])`, [from, into, moved.merges ?? []]);
    for (const f of moved.facts ?? []) {
      if ((moved.added ?? []).includes(f.key)) await q(`DELETE FROM facts WHERE person_id = $1 AND key = $2 AND value = $3`, [into, f.key, f.value]);
      await q(`INSERT INTO facts (person_id, key, value, "by", updated_at) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (person_id, key) DO NOTHING`, [from, f.key, f.value, f.by, f.updated_at]);
    }
    for (const o of moved.offers ?? []) {
      const now = await one(`SELECT offers FROM talks WHERE id = $1`, [o.id]); if (!now) continue;
      const offers = (now.offers as Row[]).map((x, n) => (Number(o.offers[n]?.person) === from && Number(x?.person) === into ? { ...x, person: from } : x));
      await q(`UPDATE talks SET offers = $2 WHERE id = $1`, [o.id, JSON.stringify(offers)]);
    }
    // Back what the merge filled in, unless Alex changed it since.
    const undo = FILLED.filter((k) => same(to[k] instanceof Date ? to[k].toISOString() : to[k], m.after[k]) && !same(m.before[k], m.after[k]));
    if (undo.length) await q(`UPDATE people h SET ${undo.map((k) => `"${k}" = r."${k}"`).join(', ')} FROM jsonb_populate_record(NULL::people, $2) r WHERE h.id = $1`, [into, JSON.stringify(m.before)]);
    const gained = (m.after.old_emails as string[]).filter((e) => !(m.before.old_emails as string[]).includes(e));
    await q(`UPDATE people SET old_emails = ARRAY(SELECT x FROM unnest(old_emails) x WHERE NOT x = ANY($2::text[])) WHERE id = $1`, [into, gained]);
    await syncMoney(into);
    await q(`UPDATE merges SET undone_at = now() WHERE id = $1`, [mid]);
    await apart(from, { person: into });
    return { ok: true, id: from };
  });
  return back;
}

/* ---------- One person, all channels ---------- */
/** The channel of a thread as Alex sees it: a site thread that came from a Google ad's form is "google". */
export const CHANNEL = (t: string) => `CASE WHEN ${t}.channel = 'site' AND EXISTS (SELECT 1 FROM google_leads g WHERE g.thread_id = ${t}.id) THEN 'google' ELSE ${t}.channel END`;
const WHY = ['Same email', 'Same phone number', 'They wrote this address', 'Same name'];
/** The conversations of one person, by channel, newest first. */
async function channelsOf(id: number, email: string | null) {
  const out: { channel: string; handle: string | null; threads: Row[] }[] = [];
  for (const t of await q(`SELECT t.id::int, t.subject, t.last_at, t.unread, t.folder, ${CHANNEL('t')} AS channel, COALESCE(NULLIF(c.username, ''), c.phone) AS handle FROM threads t LEFT JOIN contacts c ON c.thread_id = t.id WHERE t.person_id = $1 ORDER BY t.last_at DESC, t.id DESC`, [id])) {
    const handle = t.handle ?? (['email', 'site', 'google', 'portal'].includes(t.channel) ? email : null), at = out.find((x) => x.channel === t.channel && x.handle === handle);
    const row = { id: t.id, subject: t.subject, last_at: t.last_at, unread: t.unread, folder: t.folder };
    if (at) at.threads.push(row); else out.push({ channel: t.channel, handle, threads: [row] });
  }
  return out;
}
const NAME = (x: string) => `lower(btrim(regexp_replace(${x}, '\\s+', ' ', 'g')))`;
/**
 * What can tie two people together, one row each: an address (also an old one), a number they typed, a number WhatsApp gave ("chat"), a full name.
 * Two people match where a key is the same. Postgres joins these once, so the list of clients doesn't compare everybody with everybody.
 */
const KEYS = `SELECT h.id, 'e:' || lower(e) AS k, 'email' AS how FROM people h CROSS JOIN LATERAL unnest(array_append(h.old_emails, h.email)) e WHERE COALESCE(e, '') <> ''
  UNION SELECT h.id, 'p:' || ${TEL('h.phone')}, 'typed' FROM people h WHERE ${TEL('h.phone')} <> ''
  UNION SELECT t.person_id, 'p:' || ${TEL(`'+' || c.phone`)}, 'chat' FROM contacts c JOIN threads t ON t.id = c.thread_id WHERE ${TEL(`'+' || c.phone`)} <> ''
  UNION SELECT h.id, 'n:' || ${NAME('h.name')}, 'name' FROM people h WHERE ${NAME('h.name')} LIKE '% %' AND h.name !~ '^\\s*\\+?\\d' AND ${NAME('h.name')} NOT LIKE 'someone on %'`;
const OFF = `SELECT a, b FROM people_apart UNION SELECT b, a FROM people_apart UNION SELECT t.person_id, x FROM contacts c JOIN threads t ON t.id = c.thread_id, unnest(c.apart) x UNION SELECT x, t.person_id FROM contacts c JOIN threads t ON t.id = c.thread_id, unnest(c.apart) x`;
/** Everybody who shares a key with one of `ids`, unless Alex said they are not the same. `sure`: the same number, given by WhatsApp on both sides. */
const pairs = (ids: number[]) => q(`WITH k AS (${KEYS}), off AS (${OFF})
  SELECT a.id::int AS me, b.id::int AS other, array_agg(DISTINCT left(a.k, 1)) AS kinds, bool_or(left(a.k, 1) = 'p' AND a.how = 'chat' AND b.how = 'chat') AS sure
  FROM k a JOIN k b ON a.k = b.k AND a.id <> b.id WHERE a.id = ANY($1::bigint[]) AND NOT EXISTS (SELECT 1 FROM off WHERE off.a = a.id AND off.b = b.id) GROUP BY a.id, b.id`, [ids]);
/**
 * For the list of clients: how many "Same person?" suggestions each of these has, by address, number or name, and whether one of them is strong (as in STRENGTH).
 * Only weak ones (a name, a number typed into a form): the list marks them "maybe". Either way they are only suggestions, nothing joins without Alex's press.
 */
export async function sameCounts(ids: number[]): Promise<Map<number, { n: number; strong: boolean }>> {
  const out = new Map<number, { n: number; strong: boolean }>();
  for (const r of await pairs(ids)) { const was = out.get(r.me); out.set(r.me, { n: (was?.n ?? 0) + 1, strong: !!was?.strong || r.kinds.includes('e') || !!r.sure }); }
  return out;
}
/** How much a reason proves. Anybody can type a number, an address or a name into a form or a chat; WhatsApp checks a number itself. */
const STRENGTH: Record<string, ['strong' | 'weak', string]> = {
  'Same email': ['strong', 'One of their addresses is the same.'],
  'Same phone number sure': ['strong', 'WhatsApp gave this number on both sides.'],
  'Same phone number': ['weak', 'A number typed into a form or a chat proves nothing. Ask them first.'],
  'They wrote this address': ['weak', 'Anybody can type an address. Ask them first.'],
  'Same name': ['weak', 'Different people can have the same name. Ask them first.'],
};
/**
 * GET people/:id/same: their channels, who else they could be, and who was joined into them. Only suggestions: nothing happens without Alex's press.
 * Each suggestion says why, how much that proves, and warns before somebody is joined into a client with a project, a proposal or the portal.
 * Somebody without a number or an address (a WhatsApp username) is only ever suggested by a full name, never by an empty number.
 */
export async function sameAs(id: number) {
  const me = await one(`SELECT id::int, name, email, phone, old_emails FROM people WHERE id = $1`, [id]);
  if (!me) throw new Fail(404, 'That person is gone.');
  const found = new Map<number, { why: string; sure: boolean }>();
  for (const r of await pairs([id])) found.set(r.other, { why: r.kinds.includes('e') ? WHY[0] : r.kinds.includes('p') ? WHY[1] : WHY[3], sure: r.sure });
  // An address they wrote in their messages, and somebody else's chat in which this person's address stands.
  const said = String((await one(`SELECT lower(string_agg(body, ' ')) AS s FROM (SELECT m.body FROM messages m JOIN threads t ON t.id = m.thread_id WHERE t.person_id = $1 AND m.direction = 'in' AND m.warning IS NULL ORDER BY m.created_at DESC LIMIT 50) x`, [id]))?.s ?? '');
  const addresses = [...new Set(said.match(/[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/g) ?? [])].slice(0, 20), mine = [me.email, ...(me.old_emails ?? [])].filter(Boolean).map((e: string) => e.toLowerCase());
  const wrote = [...(addresses.length ? await q(`SELECT id::int FROM people WHERE id <> $1 AND (lower(email) = ANY($2::text[]) OR old_emails && $2::text[])`, [id, addresses]) : []),
    ...(mine.length ? await q(`SELECT DISTINCT t.person_id::int AS id FROM messages m JOIN threads t ON t.id = m.thread_id WHERE m.direction = 'in' AND m.warning IS NULL AND t.person_id <> $1 AND t.channel IN ('whatsapp','instagram') AND lower(m.body) LIKE ANY($2::text[])`, [id, mine.map((e) => `%${e.replace(/[%_\\]/g, '\\$&')}%`)]) : [])];
  const off = new Set((await q(`WITH off AS (${OFF}) SELECT b::int FROM off WHERE a = $1`, [id])).map((r) => r.b));
  for (const w of wrote) if (!off.has(w.id) && (!found.has(w.id) || found.get(w.id)!.why === WHY[3])) found.set(w.id, { why: WHY[2], sure: false });
  const ids = [id, ...found.keys()], all = await q(`SELECT h.id::int, h.name, h.email, h.company, ARRAY(SELECT DISTINCT ${CHANNEL('t')} FROM threads t WHERE t.person_id = h.id) AS channels,
      (${PAGE()} OR EXISTS (SELECT 1 FROM projects WHERE person_id = h.id) OR EXISTS (SELECT 1 FROM proposals WHERE person_id = h.id)) AS fixed, ${PAGE()} AS page FROM people h WHERE h.id = ANY($1::bigint[])`, [ids]), x = all.find((p) => p.id === id)!;
  const matches: Row[] = [];
  for (const y of all) {
    const f = found.get(y.id); if (!f) continue;
    // Who stays: the one with a project, a proposal or a client page (PAGE); else the one with an address; else the first.
    const [into, from] = x.fixed !== y.fixed ? (x.fixed ? [x, y] : [y, x]) : !!x.email !== !!y.email ? (x.email ? [x, y] : [y, x]) : x.id < y.id ? [x, y] : [y, x];
    const free = await loose(from.id), can = free || (await joinable(from.id, true)), [strength, proof] = STRENGTH[f.why === WHY[1] && f.sure ? `${WHY[1]} sure` : f.why];
    matches.push({ id: y.id, name: y.name, email: y.email, company: y.company, channels: y.channels, why: f.why, strength, proof, from: from.id, into: into.id, emails: !free && !!from.email,
      warn: into.fixed ? `Only merge if you're sure: drafts to them will know ${into.name || 'this client'}'s project, proposal and history.` : null,
      blocked: can ? null : from.page ? `${from.name || from.email || 'They'} ${from.name || from.email ? 'has' : 'have'} a client page of their own, so they stay apart: its messages would show on ${into.name || into.email || 'the other'}'s page.` : 'Both have a project, a proposal or the portal of their own, so they stay apart.' });
  }
  matches.sort((a, b) => Number(a.strength === 'weak') - Number(b.strength === 'weak') || WHY.indexOf(a.why) - WHY.indexOf(b.why) || a.id - b.id);
  const merges = await q(`SELECT id::int, at, from_id::int, was->>'name' AS name, was->>'email' AS email, moved->'threads' AS threads FROM merges WHERE into_id = $1 AND undone_at IS NULL ORDER BY id DESC LIMIT 20`, [id]);
  return {
    person: { id: me.id, name: me.name, email: me.email, phone: me.phone }, channels: await channelsOf(id, me.email), matches: matches.slice(0, 5),
    merges: await Promise.all(merges.map(async (m) => ({ id: m.id, at: m.at, from: { id: m.from_id, name: m.name, email: m.email }, channels: (await q(`SELECT DISTINCT ${CHANNEL('t')} AS c FROM threads t WHERE t.id = ANY($1::bigint[]) AND t.person_id = $2`, [m.threads ?? [], id])).map((r) => r.c) }))),
  };
}

/** GET people/:id/timeline: every message of every conversation of theirs as one chat, oldest first, 100 at a time. Junk stays out. */
export async function timeline(id: number, before: number) {
  if (!(await one(`SELECT 1 FROM people WHERE id = $1`, [id]))) throw new Fail(404, 'That person is gone.');
  const rows = await q(`SELECT m.id::int, m.thread_id::int, ${CHANNEL('t')} AS channel, m.direction, m.body, NULLIF(m.headers->>'note', '') AS note, m.status, m.created_at, m.from_name, m.headers ? 'robot' AS robot
    FROM messages m JOIN threads t ON t.id = m.thread_id WHERE t.person_id = $1 AND t.folder <> 'junk' AND ($2::bigint = 0 OR (m.created_at, m.id) < (SELECT created_at, id FROM messages WHERE id = $2)) ORDER BY m.created_at DESC, m.id DESC LIMIT 101`, [id, before]);
  return { messages: rows.slice(0, 100).reverse(), more: rows.length > 100 };
}

/* ---------- Joined by itself: the same number or address exactly (the rehearsal of December 18, 2026) ---------- */
/**
 * Somebody new whose phone number (as E.164 digits, TEL) or address (lower case) is exactly that of one other person is joined into them at once, and the conversation says so with Undo.
 * Only that: a name, an address somebody typed into a message, or two people with that number stay suggestions (sameAs). Never into a client with a project, a proposal or the portal,
 * whose drafts would know their history: there it stays a suggestion too. Of the two numbers, at least one comes from WhatsApp, which checked it, or the new one came through the form
 * and the chat it meets is still new (nobody answered it yet), so a number typed into the form can't pull in a conversation Alex already has. `fresh`: the person who just arrived.
 * Gives the merge, or null. Never throws: arriving must not fail because of this.
 */
export async function autoJoin(fresh: number): Promise<{ merge: number; into: number; why: string } | null> {
  if (process.env.AUTO_JOIN === 'off') return null;
  try {
    const rows = await q(`WITH k AS (${KEYS}), off AS (${OFF})
      SELECT DISTINCT b.id::int AS other, left(a.k, 1) AS kind, a.how AS mine, b.how AS theirs FROM k a JOIN k b ON a.k = b.k AND a.id <> b.id
      WHERE a.id = $1 AND left(a.k, 1) IN ('p', 'e') AND NOT EXISTS (SELECT 1 FROM off WHERE off.a = a.id AND off.b = b.id)`, [fresh]);
    const others = [...new Set(rows.map((r) => r.other))];
    if (others.length !== 1) return null;
    const other = others[0], why = rows.some((r) => r.kind === 'e') ? 'same email' : 'same phone';
    const fixed = async (id: number) => !!(await one(`SELECT 1 FROM people h WHERE h.id = $1 AND (${PAGE()} OR EXISTS (SELECT 1 FROM projects WHERE person_id = h.id) OR EXISTS (SELECT 1 FROM proposals WHERE person_id = h.id))`, [id]));
    if ((await fixed(fresh)) || (await fixed(other))) return null;
    // Who stays: the one with an address; else the one who was there first. Who goes must be free to go (loose): a chat or a bounced address, with nothing of their own.
    const both = await q(`SELECT id::int, email FROM people WHERE id = ANY($1::bigint[])`, [[fresh, other]]), f = both.find((x) => x.id === fresh), o = both.find((x) => x.id === other);
    if (!f || !o) return null;
    const [into, from] = !!f.email !== !!o.email ? (f.email ? [fresh, other] : [other, fresh]) : [other, fresh];
    if (!(await loose(from))) return null;
    if (why === 'same phone') {
      const checked = rows.some((r) => r.kind === 'p' && (r.mine === 'chat' || r.theirs === 'chat'));
      if (!checked) return null;
      // A number typed into the form meets a chat: only one that nobody has answered yet.
      const typedNew = rows.every((r) => r.kind !== 'p' || r.mine !== 'chat');
      if (typedNew && (await one(`SELECT 1 FROM messages m JOIN threads t ON t.id = m.thread_id WHERE t.person_id = $1 AND m.direction = 'out' AND NOT m.headers ? 'robot'`, [from]))) return null;
      // A chat meets a number somebody typed into the form: anybody can type anybody's number there, a robot in the trap or a spammer too. So only somebody Alex added or wrote to,
      // or whose own conversation came in the last 30 days and isn't in Junk (trusted). Else it stays a suggestion, and the chat never becomes part of a stranger's or a spammer's person.
      const typedOld = !rows.some((r) => r.kind === 'p' && r.mine === 'chat' && r.theirs === 'chat');
      if (typedOld && !typedNew && !(await trusted(other))) return null;
    }
    const r = await merge(from, { into });
    await q(`UPDATE merges SET moved = moved || jsonb_build_object('auto', $2::text) WHERE id = $1`, [r.merge, why]);
    return { merge: r.merge, into, why };
  } catch (e) { console.error('joining by itself:', (e as Error).message); return null; }
}
/** Whose typed number a chat may join by itself: Alex added them or wrote to them, or they wrote in the last 30 days and it isn't in Junk. */
const trusted = async (id: number) => !!(await one(`SELECT 1 FROM people h WHERE h.id = $1 AND (h.by_hand
  OR EXISTS (SELECT 1 FROM messages m JOIN threads t ON t.id = m.thread_id WHERE t.person_id = h.id AND m.direction = 'out' AND m.status <> 'failed' AND NOT m.headers ? 'robot')
  OR EXISTS (SELECT 1 FROM messages m JOIN threads t ON t.id = m.thread_id WHERE t.person_id = h.id AND t.folder <> 'junk' AND m.direction = 'in' AND m.created_at > now() - interval '30 days'))`, [id]));
/** For a conversation that was joined by itself: who it joined, why, and the merge for Undo (people/:id/unmerge). */
export const joinedBy = (thread: number) => one(`SELECT m.id::int AS merge, m.into_id::int AS into, COALESCE(NULLIF(h.name, ''), h.email) AS name, m.moved->>'auto' AS why FROM merges m JOIN people h ON h.id = m.into_id
  WHERE m.undone_at IS NULL AND m.moved ? 'auto' AND m.moved->'threads' @> to_jsonb(ARRAY[$1::int]) ORDER BY m.id DESC LIMIT 1`, [thread]);
