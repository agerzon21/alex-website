import { answerOf, AnswerError, answerText, boxWaits, withProject, DocError, imagesOf, IMAGE_NAME, isAnswered, MAX_IMAGE, minutesOf, parseDoc, progressOf, type AdminDoc, type Answer, type Answers, type ClientDoc, type InputDoc, type Question } from '../src/shared/inputdocs.js';
import { full, NO_ROOM, one, q, tx, type Row } from './db.js';
import { later } from './later.js';
import { alert, checkInLetter, checkInsLetter } from './letters.js';
import { tellAlex, tellClient } from './mail.js';
import { idOf, no } from './shapes.js';
import { Fail, json, limit, readJson, str, tally } from './util.js';

/**
 * Input documents, which clients know as a "Check-in" (Alex #242, #243, December 19, 2026). The shapes and the rules are in src/shared/inputdocs.ts, the JSON format in docs/redesign/INPUT-DOCS.md.
 *
 * Alex (and only Alex, behind requireOwner and our own origin in app.ts) makes one for a project under admin/inputdocs/..., uploads its pictures, and sends it: the client gets an email whose button
 * opens gerz.dev/login#checkin/<id>. The client reads and answers through portal/checkins/... (portal.ts), where every query names the signed-in person next to the id from the browser,
 * so somebody else's document, picture or file is simply not found. A draft is never theirs to see.
 *
 * Answers are only ever added (input_answers): the newest for a question counts, who and when stay. Send freezes them: the document is 'done', what was sent is kept in input_sends,
 * and the database itself refuses a new answer, a changed send and a changed document after that (inputdocs-tables.ts). To ask again, Alex makes a new version.
 * Nothing here goes into any assistant's prompt: answers and "I can't" words stay on this project (the privacy rules of thread2).
 * An agent key reads admin/inputdocs/project/<id> and admin/inputdocs/<id> (agentkeys.ts READS); both only SELECT. Every write here is a POST, which a key never gets.
 */
const LOST = "That isn't here. Reload the page to see what is new.", gone = (): never => { throw new Fail(404, LOST); };
const COLS = `d.id::int, d.project_id::int, d.parent_id::int, d.version, d.status, d.title, d.body, d.created_at, d.updated_at, d.emailed_at, d.reminded_at, d.opened_at, d.sent_at, d.seen_at`;
/** The newest answer for each question, with who gave it. */
const latest = (ids: number[]) => (ids.length ? q(`SELECT DISTINCT ON (a.doc_id, a.question) a.doc_id::int, a.question, a.value, a.created_at, a."by", COALESCE(NULLIF(h.name, ''), h.email) AS who FROM input_answers a LEFT JOIN people h ON h.id = a.person_id WHERE a.doc_id = ANY($1::bigint[]) ORDER BY a.doc_id, a.question, a.id DESC`, [ids]) : Promise.resolve([] as Row[]));
const answersOf = (rows: Row[], doc: number): Answers => Object.fromEntries(rows.filter((r) => r.doc_id === doc).map((r) => [r.question, r.value as Answer]));
/** What a picture really is, from its first bytes. Only these four: never SVG or anything that can run. */
const kind = (d: Buffer) => { const s = d.subarray(0, 12).toString('latin1'); return s.startsWith('\xff\xd8\xff') ? 'image/jpeg' : s.startsWith('\x89PNG\r\n\x1a\n') ? 'image/png' : s.startsWith('GIF8') ? 'image/gif' : s.startsWith('RIFF') && s.slice(8, 12) === 'WEBP' ? 'image/webp' : null; };
function picture(r: Row | undefined): Response {
  if (!r) return gone();
  const type = /^image\/(png|jpeg|gif|webp)$/.test(r.type) ? r.type : 'application/octet-stream';
  return new Response(Buffer.from(r.b64, 'base64'), { headers: { 'content-type': type, 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox", 'content-disposition': 'inline', 'cache-control': 'private, no-cache' } });
}
const docOf = (v: unknown): InputDoc => { try { return parseDoc(v); } catch (e) { if (e instanceof DocError) throw new Fail(400, e.message); throw e; } };
/**
 * Our login box is set up (secretbox.ts). Then "I'll send it there once it's ready" on an open check-in is no answer any more: the login has to come through the box before Send.
 * A check-in already sent keeps what it was sent with. `ready(d)` says it for one check-in.
 */
const boxReady = () => one(`SELECT 1 AS on FROM secret_box_keys WHERE replaced_at IS NULL LIMIT 1`).then((r) => !!r, () => false);
const readyFor = (box: boolean) => (d: Row) => box && d.status !== 'done';
/** One document's work at a time: answers, Send, edits and a new version wait for each other, so Send never misses an answer that arrives in the same moment. */
const locked = <T>(doc: number, work: () => Promise<T>) => tx(async () => { await q(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`inputdoc:${doc}`]); return work(); });

/* ---------- Alex's side ---------- */
async function adminDocs(project: number): Promise<AdminDoc[]> {
  const docs = await q(`SELECT ${COLS} FROM input_docs d WHERE d.project_id = $1 ORDER BY d.id DESC`, [project]), ids = docs.map((d) => d.id);
  const [ans, imgs, sends, box] = await Promise.all([latest(ids), ids.length ? q(`SELECT doc_id::int, name, octet_length(data)::int AS size FROM input_doc_images WHERE doc_id = ANY($1::bigint[]) ORDER BY name`, [ids]) : [], ids.length ? q(`SELECT id::int, doc_id::int, created_at AS at, name, email, answers FROM input_sends WHERE doc_id = ANY($1::bigint[]) ORDER BY id`, [ids]) : [], boxReady()]), ready = readyFor(box);
  return docs.map((d) => {
    const doc = d.body as InputDoc, answers = answersOf(ans, d.id), images = imgs.filter((i) => i.doc_id === d.id).map(({ name, size }) => ({ name, size })), have = new Set(images.map((i) => i.name));
    return { id: d.id, project_id: d.project_id, parent_id: d.parent_id, version: d.version, status: d.status, title: d.title, doc, created_at: d.created_at, updated_at: d.updated_at, emailed_at: d.emailed_at, reminded_at: d.reminded_at, opened_at: d.opened_at, sent_at: d.sent_at, seen_at: d.seen_at,
      answers: Object.fromEntries(ans.filter((r) => r.doc_id === d.id).map((r) => [r.question, { value: r.value, at: r.created_at, by: r.by === 'carried' ? 'From the version before' : r.who ?? 'The client' }])),
      images, missing: imagesOf(doc).filter((n) => !have.has(n)), sends: sends.filter((s) => s.doc_id === d.id).map(({ doc_id: _, ...s }) => s), ...progressOf(doc, answers, ready(d)), box_ready: ready(d) } as AdminDoc;
  });
}
const projectOf = async (id: number) => (await one(`SELECT p.id::int, p.name, p.url, p.person_id::int, h.email, h.name AS person FROM projects p JOIN people h ON h.id = p.person_id WHERE p.id = $1`, [id])) ?? (() => { throw new Fail(404, 'That project is gone.'); })();
const docRow = async (id: number) => (await one(`SELECT ${COLS} FROM input_docs d WHERE d.id = $1`, [id])) ?? (() => { throw new Fail(404, 'That check-in is gone. Reload the page.'); })();
const where = (p: Row) => (p.url ? String(p.url).replace(/^https?:\/\/(www\.)?/, '').replace(/\/.*$/, '') : p.name) as string;
/** A client's check-ins not sent back yet, on all their projects, oldest first, with where each one is ("neptolab.com", or the project's name). */
const pending = (person: number, status: 'draft' | 'open' | 'both') => q(`SELECT ${COLS}, p.name, p.url FROM input_docs d JOIN projects p ON p.id = d.project_id WHERE p.person_id = $1 AND ${status === 'both' ? `d.status IN ('draft', 'open')` : 'd.status = $2'} ORDER BY d.id`, status === 'both' ? [person] : [person, status]);
const page = async (project: number) => {
  const p = await projectOf(project), ids = (await pending(p.person_id, 'draft')).map((d) => d.id as number);
  // drafts: on all their projects, so the project's page can offer to send them together in one email. draft_ids: exactly those go, never one added since the page loaded.
  return { docs: await adminDocs(project), person: { id: p.person_id, name: p.person, email: p.email, drafts: ids.length, draft_ids: ids } };
};

async function mail(d: Row, again: boolean) {
  const p = await projectOf(d.project_id);
  if (!p.email) throw new Fail(409, 'Add their email address first: the check-in goes out by email.');
  const sent = await tellClient(p.email, checkInLetter(p.person ?? '', { id: d.id, title: d.title, on: where(p), minutes: minutesOf(d.body), again }));
  if (!sent) throw new Fail(502, "The email didn't go out. Try again in a moment.");
}

/** The one email for several check-ins (rows of `pending`): built here for Send together, Remind and its preview alike. */
const manyLetter = (person: string | null, docs: Row[], again: boolean) => checkInsLetter(person ?? '', docs.map((d) => ({ id: d.id, title: d.title, on: where(d), project: d.name as string, minutes: minutesOf(d.body) })), again);
async function mailMany(p: Row, docs: Row[], again: boolean) {
  if (!p.email) throw new Fail(409, 'Add their email address first: the check-ins go out by email.');
  const sent = await tellClient(p.email, manyLetter(p.person, docs, again));
  if (!sent) throw new Fail(502, "The email didn't go out. Try again in a moment.");
}
/** On the client's page: their drafts (to send together) and open check-ins, on all their projects. */
async function together(person: number) {
  const who = (await one(`SELECT id::int, email, name FROM people WHERE id = $1`, [person])) ?? (() => { throw new Fail(404, 'That person is gone.'); })();
  const docs = await pending(person, 'both'), ids = docs.filter((d) => d.status === 'draft').map((d) => d.id);
  const have = ids.length ? await q(`SELECT doc_id::int, name FROM input_doc_images WHERE doc_id = ANY($1::bigint[])`, [ids]) : [];
  const row = (d: Row) => ({ id: d.id, project_id: d.project_id, project: d.name as string, on: where(d), title: d.title as string, minutes: minutesOf(d.body), total: (d.body as InputDoc).questions.length, missing: d.status === 'draft' ? imagesOf(d.body).filter((n) => !have.some((h) => h.doc_id === d.id && h.name === n)) : [] });
  return { person: { id: who.id, name: who.name, email: who.email }, drafts: docs.filter((d) => d.status === 'draft').map(row), open: docs.filter((d) => d.status === 'open').map(row) };
}
/** The drafts Send together would send: two or more, each a draft of this person. */
async function chosen(person: number, ids: unknown) {
  const t = await together(person), want = Array.isArray(ids) ? [...new Set(ids.map((x) => idOf(String(x))))] : t.drafts.map((d) => d.id);
  if (want.length < 2) throw new Fail(409, 'Send together needs two check-ins or more. One goes with its own Send.');
  const pick = want.map((id) => t.drafts.find((d) => d.id === id) ?? (() => { throw new Fail(409, "One of these isn't a draft of theirs any more. Reload the page."); })());
  return { t, want, pick };
}
/**
 * Send together (Alex #254): two or more drafts of one client, on their projects, in one email. Each check-in stays with its own project. `ids`: the drafts Alex saw;
 * each must be a draft of this person with its pictures, or nothing goes. They turn open first, so a second press finds nothing to send, and back to drafts if the email fails.
 */
async function sendTogether(person: number, ids: unknown) {
  const { t, want, pick } = await chosen(person, ids);
  const lack = pick.find((d) => d.missing.length);
  if (lack) throw new Fail(409, `Upload the pictures of "${lack.title}" first: ${lack.missing.join(', ')}`);
  if (!t.person.email) throw new Fail(409, 'Add their email address first: the check-ins go out by email.');
  const turned = (await q(`UPDATE input_docs SET status = 'open', emailed_at = now(), updated_at = now() WHERE id = ANY($1::bigint[]) AND status = 'draft' RETURNING id::int`, [want])).map((r) => r.id);
  // Back to drafts, unless they opened one meanwhile (they were on their page while the email went): that one is theirs now, with any answers, and stays open.
  const back = () => q(`UPDATE input_docs SET status = 'draft', emailed_at = NULL WHERE id = ANY($1::bigint[]) AND status = 'open' AND opened_at IS NULL`, [turned]);
  if (turned.length !== want.length) { await back(); throw new Fail(409, 'One of these was sent a moment ago. Reload the page.'); }
  try { await mailMany({ email: t.person.email, person: t.person.name }, await pending(person, 'open').then((r) => r.filter((d) => want.includes(d.id))), false); } catch (e) { await back(); throw e; }
}

/** admin/inputdocs/...: `person/<id>` (GET: their drafts and open check-ins on all projects), `person/<id>/send` (POST `{ ids }`: send together), `person/<id>/email/<ids>` (GET: its email, nothing sent); `project/<id>` (GET: the list; POST: a new draft from JSON); `<id>` (GET; POST: changed JSON); `<id>/send|remind|version|seen|remove|images`; `<id>/images/<name>` (GET). */
export async function inputDocsAdmin(path: string, post: boolean, b: Row): Promise<unknown> {
  const [x, y, z, more] = path.split('/');
  // The one email Send together would send, before it goes (Alex looks first): `person/<id>/email/<id>,<id>` (the drafts its Send names; left out: all their drafts).
  // Built by the same letter from the same rows, in the same order. Nothing is sent and nothing changes.
  if (x === 'person' && idOf(y) && z === 'email' && !post && path.split('/').length <= 4) {
    const { t, want } = await chosen(idOf(y), more === undefined ? undefined : more.split(','));
    const l = manyLetter(t.person.name, (await pending(idOf(y), 'draft')).filter((d) => want.includes(d.id)), false);
    return { to: t.person.email ?? null, subject: l.subject, html: l.html, text: l.text };
  }
  if (x === 'person' && idOf(y) && more === undefined && (z === undefined || z === 'send')) {
    if (post !== (z === 'send')) throw new Fail(404, 'Not found.');
    if (post) await sendTogether(idOf(y), b.ids);
    return together(idOf(y));
  }
  if (x === 'project' && idOf(y) && z === undefined) {
    const pid = idOf(y);
    if (post) { await projectOf(pid); const doc = docOf(b.doc ?? b); await q(`INSERT INTO input_docs (project_id, title, body) VALUES ($1, $2, $3)`, [pid, doc.title, JSON.stringify(doc)]); }
    return page(pid);
  }
  const id = idOf(x);
  if (!id || more !== undefined && y !== 'images') throw new Fail(404, 'Not found.');
  if (y === 'images' && z !== undefined && !post) return picture(await one(`SELECT type, encode(data, 'base64') AS b64 FROM input_doc_images WHERE doc_id = $1 AND name = $2`, [id, z]));
  if (y === undefined && !post) { const d = await docRow(id); return (await adminDocs(d.project_id)).find((e) => e.id === id) ?? gone(); }
  // The email as the client will get it, before Send (Alex looks first): built by the same letter, and nothing is sent.
  if (y === 'email' && z === undefined && !post) {
    const d = await docRow(id), p = await projectOf(d.project_id), l = checkInLetter(p.person ?? '', { id: d.id, title: d.title, on: where(p), minutes: minutesOf(d.body) });
    return { to: p.email ?? null, subject: l.subject, html: l.html, text: l.text };
  }
  if (!post || z !== undefined) throw new Fail(404, 'Not found.');
  const d = await docRow(id);
  if (y === undefined) {
    if (d.status === 'done') throw new Fail(409, 'They sent their answers already, so this one stays as it is. Make a new version to ask again.');
    const doc = docOf(b.doc ?? b);
    await locked(id, () => q(`UPDATE input_docs SET title = $2, body = $3, updated_at = now() WHERE id = $1 AND status <> 'done'`, [id, doc.title, JSON.stringify(doc)]));
  } else if (y === 'images') {
    const name = str(b.name, 80), data = Buffer.from(typeof b.data === 'string' ? b.data.replace(/^data:[^,]*,/, '') : '', 'base64');
    if (!IMAGE_NAME.test(name)) no('A picture needs a plain name that ends in .png, .jpg, .webp or .gif, as the document names it.');
    if (!data.length) no('That picture is empty.');
    if (data.length > MAX_IMAGE) throw new Fail(413, 'That picture is larger than 3 MB. Make it smaller first.');
    const type = kind(data) ?? no('That is not a PNG, JPG, WebP or GIF picture.');
    await locked(id, async () => {
      if ((await one(`SELECT status FROM input_docs WHERE id = $1`, [id]))?.status !== d.status || d.status === 'done') throw new Fail(409, 'They sent their answers already. Make a new version to change a picture.');
      if ((await one(`SELECT count(*)::int AS n FROM input_doc_images WHERE doc_id = $1 AND name <> $2`, [id, name]))!.n >= 60) no('A check-in holds 60 pictures at most.');
      await q(`INSERT INTO input_doc_images (doc_id, name, type, data) VALUES ($1, $2, $3, $4) ON CONFLICT (doc_id, name) DO UPDATE SET type = EXCLUDED.type, data = EXCLUDED.data, created_at = now()`, [id, name, type, data]);
    });
  } else if (y === 'send') {
    if (d.status !== 'draft') throw new Fail(409, d.status === 'open' ? 'It was sent already. Use Remind to email them again.' : 'They sent their answers already.');
    const have = new Set((await q(`SELECT name FROM input_doc_images WHERE doc_id = $1`, [id])).map((r) => r.name)), lack = imagesOf(d.body).filter((n) => !have.has(n));
    if (lack.length) throw new Fail(409, `Upload these pictures first: ${lack.join(', ')}`);
    await mail(d, false);
    await q(`UPDATE input_docs SET status = 'open', emailed_at = now(), updated_at = now() WHERE id = $1 AND status = 'draft'`, [id]);
  } else if (y === 'remind') {
    if (d.status !== 'open') throw new Fail(409, d.status === 'draft' ? 'Send it first.' : 'They sent their answers already.');
    // One email for every check-in of theirs that is open, on all their projects (Alex #254): one reminder, one sitting.
    const p = await projectOf(d.project_id), open = await pending(p.person_id, 'open');
    const key = `inputdoc:remind:p${p.person_id}`;
    if ((await tally(key, 6 * 3600)) > 1) throw new Fail(429, 'You reminded them less than six hours ago.');
    // A reminder that didn't go out (no address yet, the email failed) doesn't count: Alex may try again at once, not in six hours, for any of their check-ins.
    // Only the press that counted 1 sends, so when it fails nobody reminded them in this window: the whole count goes.
    try { if (open.length > 1) await mailMany(p, open, true); else await mail(d, true); } catch (e) { await q(`DELETE FROM throttle WHERE key = $1`, [key]).catch(() => {}); throw e; }
    await q(`UPDATE input_docs SET reminded_at = now() WHERE id = ANY($1::bigint[])`, [open.length > 1 ? open.map((x) => x.id) : [id]]);
  } else if (y === 'version') {
    if (d.status !== 'done') throw new Fail(409, 'Only a check-in they sent gets a new version. Change this one instead.');
    await locked(id, async () => {
      if (await one(`SELECT 1 FROM input_docs WHERE parent_id = $1`, [id])) throw new Fail(409, 'There is a newer version already.');
      const n = (await one(`INSERT INTO input_docs (project_id, parent_id, version, title, body) VALUES ($1, $2, $3, $4, $5) RETURNING id::int`, [d.project_id, id, d.version + 1, d.title, JSON.stringify(d.body)]))!.id;
      // What they sent stays as the starting point, so they only change what is new.
      const sent = (await one(`SELECT answers FROM input_sends WHERE doc_id = $1 ORDER BY id DESC LIMIT 1`, [id]))?.answers ?? {};
      for (const [k, v] of Object.entries(sent)) await q(`INSERT INTO input_answers (doc_id, question, value, "by") VALUES ($1, $2, $3, 'carried')`, [n, k, JSON.stringify(v)]);
      await q(`INSERT INTO input_doc_images (doc_id, name, type, data) SELECT $1, name, type, data FROM input_doc_images WHERE doc_id = $2`, [n, id]);
    });
  } else if (y === 'seen') {
    await q(`UPDATE input_docs SET seen_at = now() WHERE id = $1 AND status = 'done' AND seen_at IS NULL`, [id]);
  } else if (y === 'remove') {
    await locked(id, async () => {
      if (d.status === 'done') throw new Fail(409, 'They sent their answers. Those stay.');
      if (d.status === 'open' && (await one(`SELECT 1 FROM input_answers WHERE doc_id = $1 AND "by" = 'client'`, [id]))) throw new Fail(409, 'They began answering it already, so it stays. Change it instead.');
      await q(`DELETE FROM input_docs WHERE id = $1 AND status <> 'done'`, [id]);
    });
  } else throw new Fail(404, 'Not found.');
  return page(d.project_id);
}

/* ---------- The client's side ---------- */
interface Me { id: number; email: string; name: string | null; company: string | null }
/** Theirs only, and never a draft. `look`: Alex in the admin (portal.ts asClient), who may also see a draft as a preview. */
const MINE = (look: boolean) => `JOIN projects p ON p.id = d.project_id WHERE p.person_id = $1${look ? '' : ` AND d.status <> 'draft'`}`;
async function list(person: number) {
  const docs = await q(`SELECT ${COLS}, p.name AS project, p.url FROM input_docs d ${MINE(false)} ORDER BY d.status = 'done', d.id DESC LIMIT 50`, [person]), ans = await latest(docs.map((d) => d.id)), ready = readyFor(await boxReady());
  // on and minutes: for "Next: neptolab.com (1 question)" after a Send, and for Home, where every open one is their turn.
  return { docs: docs.map((d) => ({ id: d.id, project_id: d.project_id, project: d.project, on: where({ name: d.project, url: d.url }), minutes: minutesOf(d.body), version: d.version, status: d.status, title: d.title, sent_at: d.sent_at, opened_at: d.opened_at, ...progressOf(d.body, answersOf(ans, d.id), ready(d)) })) };
}
async function mineOne(person: number, id: number, look: boolean): Promise<ClientDoc> {
  const d = (await one(`SELECT ${COLS}, p.name AS project FROM input_docs d ${MINE(look)} AND d.id = $2`, [person, id])) ?? gone();
  // What they sent, as they sent it: once done, the questions and answers of the send, never a later change.
  const sent = d.status === 'done' ? await one(`SELECT answers, body FROM input_sends WHERE doc_id = $1 ORDER BY id DESC LIMIT 1`, [id]) : undefined;
  const doc: InputDoc = sent?.body ?? d.body, answers: Answers = sent?.answers ?? answersOf(await latest([id]), id);
  const ready = readyFor(await boxReady())(d);
  return { id: d.id, project_id: d.project_id, project: d.project, version: d.version, status: d.status, title: d.title, doc, answers, sent_at: d.sent_at, opened_at: d.opened_at, ...progressOf(doc, answers, ready), box_ready: ready };
}
async function pace(me: Me) {
  try { await limit(`portal:checkin:${me.id}`, 600, 3600); await limit(`portal:checkin-day:${me.id}`, 3000, 86_400); }
  catch (e) { throw e instanceof Fail ? new Fail(429, 'That was a lot in a short time. Wait an hour, or write to us at alex@gerz.dev.') : e; }
}
/** The document, open and theirs, inside the lock. */
const openOne = async (me: Me, id: number) => {
  const d = (await one(`SELECT d.id::int, d.status, d.body, d.title, d.project_id::int, p.name AS project FROM input_docs d ${MINE(false)} AND d.id = $2`, [me.id, id])) ?? gone();
  if (d.status !== 'open') throw new Fail(409, 'You sent this check-in already. Thank you.');
  return d;
};
async function answer(me: Me, id: number, b: Row) {
  await pace(me);
  if ((await full()).percent >= NO_ROOM) throw new Fail(507, "We can't save answers right now, and we know about it. Please try again later, or write to us at alex@gerz.dev.");
  await locked(id, async () => {
    const d = await openOne(me, id), doc = d.body as InputDoc, question = doc.questions.find((x) => x.id === b.question) ?? no('That question is not in this check-in any more. Reload the page.');
    let v: Answer;
    try { v = answerOf(question, b.value); } catch (e) { if (e instanceof AnswerError) throw new Fail(400, e.message, e.secret ? { secret: true } : undefined); throw e; }
    // Files only of their own, sent to this project.
    if ('files' in v && v.files?.length) {
      // Their names as they were kept, not as the page says.
      const kept = new Map((await q(`SELECT f.id::int, f.name FROM project_files f WHERE f.project_id = $1 AND f."by" = 'client' AND f.id = ANY($2::bigint[])`, [d.project_id, v.files.map((f) => f.id)])).map((r) => [r.id, String(r.name).slice(0, 200)]));
      v = { files: v.files.filter((f) => kept.has(f.id)).map((f) => ({ id: f.id, name: kept.get(f.id)! })) };
    }
    // A login sent through the login box: only its number is kept, and it must be one sent to this project. The login itself never comes here.
    if ('box' in v && v.box === 'sent' && !(await one(`SELECT 1 FROM secret_box WHERE id = $1 AND project_id = $2`, [v.login, d.project_id]))) no('Send the login through the login box first.');
    if ((await one(`SELECT count(*)::int AS n FROM input_answers WHERE doc_id = $1`, [id]))!.n >= 600) throw new Fail(429, 'This check-in has had a great many changes. Press Send, or write to us.');
    const was = (await latest([id])).find((r) => r.question === question.id)?.value;
    if (JSON.stringify(was ?? null) !== JSON.stringify(v)) await q(`INSERT INTO input_answers (doc_id, question, value, person_id) VALUES ($1, $2, $3, $4)`, [id, question.id, JSON.stringify(v), me.id]);
  });
  return mineOne(me.id, id, false);
}
/** "Use all recommended": every choice not answered yet gets its recommended option. Needs stay theirs. */
async function recommended(me: Me, id: number) {
  await pace(me);
  await locked(id, async () => {
    const d = await openOne(me, id), doc = d.body as InputDoc, now = answersOf(await latest([id]), id);
    for (const x of doc.questions) if (x.kind === 'choice' && !isAnswered(x, now[x.id])) await q(`INSERT INTO input_answers (doc_id, question, value, person_id) VALUES ($1, $2, $3, $4)`, [id, x.id, JSON.stringify({ pick: x.options.find((o) => o.recommended)!.id }), me.id]);
  });
  return mineOne(me.id, id, false);
}
/** Send: every question answered (or "I can't"), then frozen. Pressed twice, or on a second device, the second hears that it was sent. Alex gets an email and a push (push.ts). */
async function send(me: Me, id: number) {
  await pace(me);
  const out = await locked(id, async () => {
    const d = await openOne(me, id), doc = d.body as InputDoc, answers = answersOf(await latest([id]), id);
    // Each answer is checked again against the questions as they are now: Alex may have changed an open check-in since it was given.
    // A login they said they'd send once our box was ready: now that it is, it has to come through the box first.
    const box = await boxReady(), valid = (x: Question) => { try { return isAnswered(x, answerOf(x, answers[x.id]), box); } catch { return false; } }, open = doc.questions.filter((x) => !isAnswered(x, answers[x.id], box) || !valid(x));
    const waits = open.filter((x) => boxWaits(x, answers[x.id], box));
    if (open.length) throw new Fail(409, open.length === 1 ? (waits.length ? `Our login box is ready now. Send the login there first: ${open[0].title}` : `One answer is still missing: ${open[0].title}`) : `${open.length} answers are still missing.`, { missing: open.map((x) => x.id) });
    const kept = Object.fromEntries(doc.questions.map((x) => [x.id, answers[x.id]]));
    await q(`INSERT INTO input_sends (doc_id, person_id, name, email, answers, body) VALUES ($1, $2, $3, $4, $5, $6)`, [id, me.id, me.name, me.email, JSON.stringify(kept), JSON.stringify(doc)]);
    await q(`UPDATE input_docs SET status = 'done', sent_at = now() WHERE id = $1 AND status = 'open'`, [id]);
    return { d, doc, kept };
  });
  const who = me.name || me.company || me.email, text = [withProject(out.d.project, out.d.title), '', ...out.doc.questions.map((x) => `${x.title}\n${answerText(x, out.kept[x.id]).split('\n').map((l) => `  ${l}`).join('\n')}`)].join('\n').slice(0, 8000);
  await later(tellAlex(alert({ subject: `${who} sent their answers: ${out.d.title}`, title: 'Answers arrived.', name: `${who}, ${out.d.project}`, email: me.email, text, url: `https://www.gerz.dev/admin#project/${out.d.project_id}` }), me.email, 'always', me.id), 4000);
  return mineOne(me.id, id, false);
}

/** portal/checkins (GET), portal/checkins/<id> (GET), /answer, /recommended, /send (POST), /images/<name> (GET). The person and the origin were checked in portal.ts. */
export async function inputDocsPortal(req: Request, me: Me, path: string): Promise<Response> {
  const [x, y, z, more] = path.split('/'), post = req.method === 'POST', id = idOf(x);
  if (more !== undefined) return gone();
  if (!post && x === '' && y === undefined) return json(await list(me.id));
  if (!id) return gone();
  if (!post && y === 'images' && z) return picture(await one(`SELECT i.type, encode(i.data, 'base64') AS b64 FROM input_doc_images i JOIN input_docs d ON d.id = i.doc_id ${MINE(false)} AND d.id = $2 AND i.name = $3`, [me.id, id, z]));
  if (z !== undefined) return gone();
  if (!post && y === undefined) {
    // The first time they open it (not when Alex looks from the admin).
    await q(`UPDATE input_docs d SET opened_at = now() FROM projects p WHERE p.id = d.project_id AND p.person_id = $1 AND d.id = $2 AND d.status = 'open' AND d.opened_at IS NULL`, [me.id, id]);
    return json(await mineOne(me.id, id, false));
  }
  if (!post) return gone();
  const b = await readJson(req, 20_000);
  if (y === 'answer') return json(await answer(me, id, b));
  if (y === 'recommended') return json(await recommended(me, id));
  if (y === 'send') return json(await send(me, id));
  return gone();
}
/** admin/as/<person>/checkins/...: the same reading for Alex, read only, drafts included as a preview. portal.ts refuses anything but GET there. */
export async function inputDocsAs(person: number, path: string): Promise<Response> {
  const [x, y, z, more] = path.split('/'), id = idOf(x);
  if (more !== undefined) return gone();
  if (x === '' && y === undefined) return json(await list(person));
  if (!id) return gone();
  if (y === 'images' && z) return picture(await one(`SELECT i.type, encode(i.data, 'base64') AS b64 FROM input_doc_images i JOIN input_docs d ON d.id = i.doc_id ${MINE(true)} AND d.id = $2 AND i.name = $3`, [person, id, z]));
  if (y === undefined) return json(await mineOne(person, id, true));
  return gone();
}
