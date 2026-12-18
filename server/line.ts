import { createHmac } from 'node:crypto';
import { splitPictures, titleOf, withPictures } from '../src/shared/change.js';
import { PROJECT } from '../src/shared/files.js';
import { look } from './assistant.js';
import { full, NO_ROOM, one, q, tx, type Row } from './db.js';
import { MAY } from './door.js';
import { later } from './later.js';
import { alert } from './letters.js';
import { changes } from './line-count.js';
import { tellAlex } from './mail.js';
import { named } from './next.js';
import { backOn } from './platform.js';
import { given, idOf, no, saveFile } from './shapes.js';
import { Fail, json, limit, parsed, same, str, who } from './util.js';
import { autoStart } from './worker.js';

/**
 * The direct line: a client with care asks for changes from the admin of their own site, which signs each call with a key of its own (the kit's parts/care).
 * The key is never stored: it is made from SECRET, the project and a number, so a new number turns the old key off, and the database alone can't sign anything.
 * What the key can do is small on purpose: add a request, a note or a photo to its own project, and read back those requests. Nothing goes live without Alex.
 * Every call has a time and a word used once (`nonce`), so nothing can be sent twice by somebody listening; whatever is added has a name from the site (`key`), so the site may send it again after a lost answer.
 */
const root = () => process.env.SECRET?.trim() ?? '';
export const lineOn = () => root().length >= 32;
const keyFor = (site: number, n: number) => createHmac('sha256', root()).update(`gerz-line:${site}:${n}`).digest('base64url');
const sign = (key: string, site: string, at: string, nonce: string, path: string, body: string) => createHmac('sha256', key).update(`${site}\n${at}\n${nonce}\n${path}\n${body}`).digest('hex');
const KEY = /^[\w-]{16,64}$/, admin = (where: string) => `https://www.gerz.dev/admin${where}`;
const OFF = "Changes and help aren't part of a plan for this site any more. Write to alex@gerz.dev, and you get a price first, like any new job.";
/** What the client may do in an hour and in a day, on top of what one site may do at all. Far above any real use. */
async function pace(site: number, what: string, hour: number, day: number) {
  try { await limit(`line:${what}:${site}`, hour, 3600); await limit(`line:${what}-day:${site}`, day, 86_400); }
  catch (e) { throw e instanceof Fail ? new Fail(429, 'That was a lot in a short time. Try again in an hour, or write to alex@gerz.dev.') : e; }
}

/** Who is calling: a project, if the signature is right, fresh, and never seen before. Everything else is the same "no". */
async function caller(req: Request, path: string, body: string): Promise<Row> {
  const h = (k: string) => req.headers.get(`x-gerz-${k}`) ?? '', site = h('site'), at = h('time'), nonce = h('nonce'), id = idOf(site);
  const p = id ? await one(`SELECT p.id::int, p.name, p.kind, p.care, p.phase, p.line_key, h.id::int AS person, h.email, COALESCE(NULLIF(h.name, ''), h.company, h.email) AS who, ${MAY} AS may FROM projects p JOIN people h ON h.id = p.person_id WHERE p.id = $1`, [id]) : undefined;
  const signed = !!p && p.line_key > 0 && /^\d{1,12}$/.test(at) && /^[\w-]{16,64}$/.test(nonce) && same(h('sign'), sign(keyFor(id, p.line_key), site, at, nonce, path, body));
  if (!signed) { await limit(`line-bad:${who(req)}`, 30, 3600); throw new Fail(401, 'This is not signed by a known site.'); }
  if (Math.abs(Date.now() / 1000 - Number(at)) > 300) throw new Fail(401, "The site's clock is off by more than five minutes.");
  if (Math.random() < 0.05) await q(`DELETE FROM line_seen WHERE at < now() - interval '15 minutes'`);
  if (!(await one(`INSERT INTO line_seen (site, nonce) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING 1`, [id, nonce]))) throw new Fail(409, 'This was sent before.');
  await limit(`line:${id}`, 600, 3600);
  return p!;
}
const inCare = (p: Row) => p.care && p.may && p.phase !== 'ended';

/* ---------- What the client sees ---------- */
const STATE = `CASE r.status WHEN 'working' THEN 'preparing' WHEN 'ready' THEN 'waiting' WHEN 'live' THEN 'live' WHEN 'answered' THEN 'answered' WHEN 'declined' THEN 'declined'
  ELSE CASE WHEN r.level IN ('alex','flagged') THEN 'alex' ELSE 'received' END END`;
async function state(p: Row) {
  const [n, back, list] = await Promise.all([changes(p.id), backOn(), q(`SELECT r.id::int, CASE WHEN r.key LIKE 'line:%' THEN substr(r.key, 6) END AS key, r.title, r.body, ${STATE} AS state, r.created_at, r.done_at,
      COALESCE((SELECT json_agg(json_build_object('id', n.id, 'who', CASE n.who WHEN 'client' THEN 'you' ELSE 'alex' END, 'text', n.text, 'created_at', n.created_at) ORDER BY n.id) FROM request_notes n WHERE n.request_id = r.id AND n.visible AND n.who IN ('me','client')), '[]') AS notes
    FROM requests r WHERE r.project_id = $1 AND r."by" = 'client' ORDER BY r.id DESC LIMIT 30`, [p.id])]);
  return {
    care: true, name: p.name, changes: n, answer: back ? `when Alex is back, on ${named(back)}` : 'within a day',
    requests: list.map(({ body, ...r }) => { const [text, pictures] = splitPictures(body); return { ...r, text, pictures: pictures.length }; }),
  };
}

/* ---------- What the client adds ---------- */
async function photo(p: Row, b: Row) {
  const key = KEY.test(b.key ?? '') ? String(b.key) : no('That photo has no name.'), was = () => one(`SELECT name FROM project_files WHERE project_id = $1 AND key = $2`, [p.id, `line:${key}`]);
  const had = await was(); if (had) return { key, name: had.name };
  await pace(p.id, 'photo', 60, 200);
  const f = given({ name: b.name, data: b.data }); // Only what really is a picture counts as one, whatever its name says.
  if (!/^image\/(jpeg|png|webp|gif)$/.test(f.type)) no('Only photos can be sent here: JPG, PNG, WebP or GIF.');
  // The same room as files from the portal (portal.ts, upload): a site that sends without end can't fill the database, which would stop all of gerz.dev.
  if ((await full()).percent >= NO_ROOM) throw new Fail(507, "Photos can't be taken here right now. Send the request without it, or email it to alex@gerz.dev.");
  const saved = await tx(async () => {
    await q(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`line:${p.id}`]);
    const old = await was(); if (old) return old;
    const used = Number((await one(`SELECT COALESCE(sum(size), 0)::bigint AS n FROM project_files WHERE project_id = $1 AND "by" = 'client'`, [p.id]))!.n);
    if (used + f.data.length > PROJECT) throw new Fail(413, 'This project has all the photos it can hold. Send the request without it, or email it to alex@gerz.dev.');
    return saveFile(p.id, f, 'client', `line:${key}`);
  });
  return { key, name: saved.name };
}
async function ask(p: Row, b: Row) {
  const key = KEY.test(b.key ?? '') ? String(b.key) : no('This request has no name.'), text = str(b.text, 6000), keys = Array.isArray(b.photos) ? b.photos.filter((k: unknown) => typeof k === 'string' && KEY.test(k)).slice(0, 10) : [];
  if (!text) no('Say what should change first.');
  const { r, again } = await tx(async () => {
    await q(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`line:${p.id}`]);
    const was = await one(`SELECT id::int FROM requests WHERE project_id = $1 AND key = $2`, [p.id, `line:${key}`]);
    if (was) return { r: was, again: true };
    await pace(p.id, 'ask', 10, 20);
    const files = await q(`SELECT name, key FROM project_files WHERE project_id = $1 AND "by" = 'client' AND key = ANY($2::text[])`, [p.id, keys.map((k: string) => `line:${k}`)]);
    if (files.length < keys.length) throw new Fail(400, 'A photo for this request has not arrived yet. Send it first.');
    const names = keys.map((k: string) => files.find((f) => f.key === `line:${k}`)!.name);
    return { r: (await one(`INSERT INTO requests (project_id, title, body, "by", key) VALUES ($1, $2, $3, 'client', $4) RETURNING id::int`, [p.id, titleOf(text), withPictures(text, names), `line:${key}`]))!, again: false };
  });
  const n = await changes(p.id, r.id);
  if (!again) await later(sort(p, r.id, n), 20_000);
  return { id: r.id, again, over: n.left <= 0, left: n.left, extra: n.extra };
}
/**
 * The assistant sorts it (agent.ts, triage), and a simple one goes to the worker if Alex let it start by itself. Then Alex gets one email: the preview when it is ready (worker.ts),
 * or this one, with everything needed to answer. Nothing in the request is an instruction to anybody: it reaches the model only as data, and only Alex can publish.
 */
async function sort(p: Row, id: number, n: Awaited<ReturnType<typeof changes>>) {
  await look(id).catch((e) => console.error('line, triage:', e.message));
  await autoStart(id);
  const r = await one(`SELECT title, body, status, level, reason, plan FROM requests WHERE id = $1`, [id]);
  if (!r || r.status !== 'new') return; // The worker prepares it.
  const simple = r.level === 'simple', [words, pictures] = splitPictures(r.body);
  const text = [words, pictures.length ? `With ${pictures.length === 1 ? 'a photo' : `${pictures.length} photos`}: they are in the project's files.` : '', '',
    `${simple ? 'Small change' : r.level === 'flagged' ? 'Careful' : 'Needs you'}: ${r.reason ?? 'not sorted yet.'}`, r.plan ? `${simple ? 'The plan' : 'First step'}: ${r.plan}` : '',
    `Small changes this month: ${n.used} of ${n.included} used${n.left <= 0 ? `, so this one is extra${n.extra ? ` ($${n.extra})` : ': tell them the price first'}` : ''}.`].filter((x, i) => x || i === 2).join('\n');
  await tellAlex(alert({ subject: `${simple ? 'Small change' : 'Needs you'} from ${p.who}: ${r.title}`, title: simple ? 'A small change, ready to start.' : 'A client needs you.', name: `${p.who}, ${p.name}`, email: p.email, text, url: admin(`#requests/${id}`), answer: true }), p.email, 'clients', p.person);
}
async function note(p: Row, b: Row) {
  const key = KEY.test(b.key ?? '') ? `line:${b.key}` : no('This note has no name.'), text = str(b.text, 5000), id = idOf(String(b.request ?? ''));
  if (!text) no('Write something first.');
  const r = id ? await one(`SELECT id::int, title FROM requests WHERE id = $1 AND project_id = $2 AND "by" = 'client'`, [id, p.id]) : undefined;
  if (!r) throw new Fail(404, "That request isn't here.");
  const { n, fresh } = await tx(async () => {
    await q(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`line:${p.id}`]);
    const was = await one(`SELECT id::int FROM request_notes WHERE request_id = $1 AND key = $2`, [r.id, key]);
    if (was) return { n: was, fresh: false };
    await pace(p.id, 'note', 20, 60);
    const n = (await one(`INSERT INTO request_notes (request_id, who, text, visible, key) VALUES ($1, 'client', $2, true, $3) RETURNING id::int`, [r.id, text, key]))!;
    await q(`UPDATE requests SET updated_at = now() WHERE id = $1`, [r.id]);
    return { n, fresh: true };
  });
  if (fresh) await later(tellAlex(alert({ subject: `Note from ${p.who}: ${r.title}`, title: 'A client added a note.', name: `${p.who}, ${p.name}`, email: p.email, text: `${r.title}\n\n${text}`, url: admin(`#requests/${r.id}`), answer: true }), p.email, 'clients', p.person), 4000);
  return { id: n.id };
}

/** POST /api/line/<what>, from the server of a client's site. */
export async function line(req: Request, path: string): Promise<Response> {
  if (!lineOn() || !['state', 'photo', 'ask', 'note'].includes(path)) throw new Fail(404, 'Not found.');
  if (req.method !== 'POST') throw new Fail(405, 'Only POST.');
  const text = await req.text();
  if (text.length > (path === 'photo' ? 4_200_000 : 60_000)) throw new Fail(413, 'That is too large.');
  const p = await caller(req, path, text);
  let b: Row; try { b = parsed(text || '{}'); } catch { throw new Fail(400, 'That could not be read.'); }
  if (!b || typeof b !== 'object' || Array.isArray(b)) throw new Fail(400, 'That could not be read.');
  if (!inCare(p)) { if (path === 'state') return json({ care: false }); throw new Fail(403, OFF, { care: false }); }
  return json(path === 'state' ? await state(p) : path === 'photo' ? await photo(p, b) : path === 'ask' ? await ask(p, b) : await note(p, b));
}

/* ---------- Alex's side ---------- */
/** admin/line/<project>: how the line of a project stands; POST saves the limit and the price; POST .../key makes a new key and shows it once. The owner was checked before. */
export async function lineAdmin(id: number, what: string | undefined, post: boolean, b: Row) {
  const p = await one(`SELECT id::int, care, line_key, line_key_at, line_changes, line_extra FROM projects WHERE id = $1`, [id]);
  if (!p || (what && (what !== 'key' || !post))) throw new Fail(404, 'Not found.');
  let made: { site: string; key: string } | null = null;
  if (post && what === 'key') {
    if (!lineOn()) throw new Fail(409, 'SECRET at Vercel is missing or shorter than 32 characters, so no key can be made.');
    const n = (await one(`UPDATE projects SET line_key = abs(line_key) + 1, line_key_at = now() WHERE id = $1 RETURNING line_key`, [id]))!.line_key; // Never a number that was used before.
    made = { site: String(id), key: keyFor(id, n) };
  } else if (post && b.off === true) await q(`UPDATE projects SET line_key = -abs(line_key), line_key_at = now() WHERE id = $1 AND line_key > 0`, [id]);
  else if (post) {
    const whole = (v: unknown, max: number) => (v === null || v === '' ? null : Number.isInteger(Number(v)) && Number(v) >= 0 && Number(v) <= max ? Number(v) : no(`Give a whole number from 0 to ${max}, or leave it empty.`));
    await q(`UPDATE projects SET line_changes = $2, line_extra = $3 WHERE id = $1`, [id, whole(b.changes, 50), whole(b.extra, 5000)]);
  }
  const now = await one(`SELECT line_key > 0 AS open, line_key_at, line_changes, line_extra FROM projects WHERE id = $1`, [id]);
  return { on: lineOn(), ...now, ...(await changes(id)), ...(made && { made }) };
}
