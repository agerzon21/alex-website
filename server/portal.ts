import { agreedTo, agreement, withAgreement } from './agreement.js';
import { firstSteps, letterOf, monthly } from '../src/shared/parts.js';
import type { Proposal } from '../src/shared/platform.js';
import { NO_CREDIT, PACKAGES, RUNS } from '../src/site/pricing.js';
import { ownOrigin } from './auth.js';
import { look } from './assistant.js';
import { one, q, type Row } from './db.js';
import { jar, live, newCode, remember, useCode } from './door.js';
import { alert, clientCode } from './letters.js';
import { codeOut, later } from './later.js';
import { sendCodeMail, tellAlex } from './mail.js';
import { dayOf } from './next.js';
import { syncMoney } from './platform.js';
import { DELIVERABLE, FILE, idOf, MAX_BODY, no, PAYMENT, PROPOSAL, saveFile, sendFile, TODAY } from './shapes.js';
import { beforePrice, portalCards, withCards } from './stripe.js';
import { Fail, isEmail, json, limit, readJson, sha, str, token } from './util.js';

/**
 * The clients' side. The rule here: every query names the signed-in person, in SQL, next to whatever id came from the browser.
 * Somebody else's project, file, request, step, proposal or payment is then simply not found, exactly like one that doesn't exist.
 * What never leaves the admin: private notes, repos, what the assistant thinks, invisible steps and notes, drafts, and files nobody shared yet.
 */
const DAYS = 30, { set: cookie, read } = jar('gerz-portal'), LOST = "That isn't here. Reload the page to see what is new.";
const missing = (): never => { throw new Fail(404, LOST); };
/** Only people Alex works with may sign in: somebody with a project, a proposal that was sent, or an invitation. */
const MAY = `(h.invited_at IS NOT NULL OR EXISTS (SELECT 1 FROM projects WHERE person_id = h.id) OR EXISTS (SELECT 1 FROM proposals WHERE person_id = h.id AND sent_at IS NOT NULL))`;
interface Me { id: number; email: string; name: string | null; company: string | null }
const called = (me: Me) => me.name || me.email;
const admin = (where = '') => `https://www.gerz.dev/admin${where}`;

/* ---------- Signing in ---------- */
const personAt = (email: string) => one(`SELECT h.id::text FROM people h WHERE h.email = $1 AND ${MAY}`, [email]);
/** How guessing and flooding are held back: door.ts. */
async function sendCode(req: Request, b: Row) {
  const email = str(b.email, 254).toLowerCase();
  if (!isEmail(email)) no('That email address could not be read.');
  const { code, known, cookie: ask } = await newCode(req, 'gerz-portal', email, (await personAt(email))?.id ?? null);
  // On this Mac, before email is connected, the sign-in page fills the code in by itself. Never on the real site.
  if (!process.env.RESEND_API_KEY && !live()) return json(code ? { ok: true, code } : { ok: true }, 200, ask);
  await codeOut(known, async () => { if (code) await sendCodeMail(clientCode(code), email); });
  return json({ ok: true }, 200, ask);
}
async function signIn(req: Request, b: Row) {
  const id: string | null = (await personAt(str(b.email, 254).toLowerCase()))?.id ?? null, t = token();
  await useCode(req, 'gerz-portal', id, str(b.code, 12));
  await q(`DELETE FROM portal_sessions WHERE expires_at < now()`);
  await q(`INSERT INTO portal_sessions (token_hash, person_id, expires_at) VALUES ($1, $2, now() + $3 * interval '1 day')`, [sha(t), id, DAYS]);
  return json({ ok: true }, 200, { 'set-cookie': cookie(t, DAYS * 86400) });
}
async function signOut(req: Request) {
  const t = read(req);
  if (t) await q(`DELETE FROM portal_sessions WHERE token_hash = $1`, [sha(t)]);
  return json({ ok: true }, 200, { 'set-cookie': cookie('', 0) });
}
/** Every route below the sign-in passes through here. Checked anew each time, so taking somebody's access away works at once. */
async function requireClient(req: Request): Promise<Me> {
  const t = read(req), me = t ? await one(`SELECT h.id::int, h.email, h.name, h.company FROM portal_sessions s JOIN people h ON h.id = s.person_id WHERE s.token_hash = $1 AND s.expires_at > now() AND ${MAY}`, [sha(t)]) : undefined;
  if (!me) throw new Fail(401, 'Please sign in.');
  return me as Me;
}

/* ---------- Reading ---------- */
/** Alex's files are shown once they belong to something that was handed over. */
const SHARED = `(f."by" = 'client' OR EXISTS (SELECT 1 FROM deliverables d WHERE d.file_id = f.id AND d.project_id = f.project_id AND d.status <> 'draft'))`;
async function home(me: Me) {
  const mine = [me.id];
  const [projects, steps, deliverables, files, asked, notes, payments, events, proposals, messages] = await Promise.all([
    q(`SELECT p.id::int, p.name, p.kind, p.phase, p.summary, p.url, p.admin_url, p.preview_url, p.due_on::text, p.live_on::text, p.monthly, p.care FROM projects p WHERE p.person_id = $1 ORDER BY (p.phase = 'ended'), p.id DESC`, mine),
    q(`SELECT s.project_id::int, s.id::int, s.title, s.detail, s.who, s.due_on::text, s.done_at FROM steps s JOIN projects p ON p.id = s.project_id WHERE p.person_id = $1 AND s.visible ORDER BY s.sort, s.id`, mine),
    q(`SELECT ${DELIVERABLE} FROM deliverables d JOIN projects p ON p.id = d.project_id WHERE p.person_id = $1 AND d.status <> 'draft' ORDER BY d.id DESC`, mine),
    q(`SELECT ${FILE} FROM project_files f JOIN projects p ON p.id = f.project_id WHERE p.person_id = $1 AND ${SHARED} ORDER BY f.id DESC`, mine),
    q(`SELECT r.project_id::int, r.id::int, r.title, r.body, r.status, r.created_at, r.done_at FROM requests r JOIN projects p ON p.id = r.project_id WHERE p.person_id = $1 AND r."by" = 'client' ORDER BY r.id DESC`, mine),
    q(`SELECT n.request_id::int, n.id::int, n.who, n.text, n.created_at FROM request_notes n JOIN requests r ON r.id = n.request_id JOIN projects p ON p.id = r.project_id WHERE p.person_id = $1 AND r."by" = 'client' AND n.visible ORDER BY n.id`, mine),
    q(`SELECT ${PAYMENT} FROM payments y JOIN projects p ON p.id = y.project_id WHERE p.person_id = $1 ORDER BY y.paid_on IS NOT NULL, y.due_on, y.id`, mine),
    // A call that isn't about one project shows with the newest one that is still going on.
    q(`SELECT COALESCE(e.project_id, (SELECT id FROM projects WHERE person_id = $1 ORDER BY (phase = 'ended'), id DESC LIMIT 1))::int AS project_id, e.id::int, e.kind, e.title, e.starts_at, e.ends_at, e.all_day, e.link FROM events e LEFT JOIN projects p ON p.id = e.project_id WHERE e.visible AND e.person_id = $1 AND (e.project_id IS NULL OR p.person_id = $1) ORDER BY e.starts_at`, mine),
    q(`SELECT ${PROPOSAL} FROM proposals o WHERE o.person_id = $1 AND o.status <> 'draft' ORDER BY o.id DESC`, mine),
    // An email from another address can end up in the same conversation. It isn't theirs, so it isn't shown as theirs.
    q(`SELECT m.id::int, CASE WHEN m.direction = 'in' THEN 'me' ELSE 'alex' END AS "from", m.body AS text, m.created_at FROM messages m JOIN threads t ON t.id = m.thread_id WHERE t.person_id = $1 AND t.channel = 'portal' AND m.status <> 'failed' AND NOT m.headers ? 'other' ORDER BY m.created_at, m.id`, mine),
  ]);
  await q(`UPDATE proposals SET seen_at = now() WHERE person_id = $1 AND status = 'sent' AND seen_at IS NULL`, mine);
  await q(`UPDATE people SET portal_seen = now() WHERE id = $1`, mine);
  const of = (list: Row[], id: number) => list.filter((x) => x.project_id === id), bare = (list: Row[]) => list.map(({ project_id: _, ...x }) => x);
  return {
    me: { name: me.name, email: me.email, company: me.company }, proposals, messages,
    projects: projects.map((p) => ({ ...p, steps: bare(of(steps, p.id)), deliverables: bare(of(deliverables, p.id)), files: of(files, p.id), payments: of(payments, p.id), events: bare(of(events, p.id)), requests: bare(of(asked, p.id)).map((r) => ({ ...r, notes: notes.filter((n) => n.request_id === r.id).map(({ request_id: _, ...n }) => n) })) })),
  };
}

/* ---------- Writing ---------- */
const tell = (me: Me, subject: string, title: string, text: string, url: string, always = false) => later(tellAlex(alert({ subject, title, name: called(me), email: me.email, text, url }), me.email, always ? 'always' : 'clients', me.id), 4000);
/** What one client may do in an hour and in a day. Far above any real use. */
async function pace(me: Me, what: string, hour: number, day: number) { await limit(`portal:${what}:${me.id}`, hour, 3600); await limit(`portal:${what}-day:${me.id}`, day, 86_400); }
async function message(me: Me, b: Row) {
  const text = str(b.text, 10_000);
  if (!text) no('Write something first.');
  await pace(me, 'message', 30, 100);
  const t = (await one(`SELECT id FROM threads WHERE person_id = $1 AND channel = 'portal' ORDER BY last_at DESC LIMIT 1`, [me.id])) ?? (await one(`INSERT INTO threads (person_id, subject, channel) VALUES ($1, 'Messages in the portal', 'portal') RETURNING id`, [me.id]))!;
  const m = (await one(`INSERT INTO messages (thread_id, direction, from_name, from_email, subject, body) VALUES ($1,'in',$2,$3,'From the portal',$4) RETURNING id::int, body AS text, created_at`, [t.id, me.name, me.email, text]))!;
  await q(`UPDATE threads SET last_at = now(), unread = true, folder = 'inbox' WHERE id = $1`, [t.id]);
  await tell(me, `Message from ${called(me)}`, 'A client wrote to you.', text, admin(`#${t.id}`));
  return { id: m.id, from: 'me', text: m.text, created_at: m.created_at };
}
async function ask(me: Me, b: Row) {
  const body = str(b.body, 8000), title = str(b.title, 160).replace(/\s+/g, ' ') || body.split('\n')[0].slice(0, 80);
  if (!title) no('Say what you would like to change.');
  await pace(me, 'request', 10, 20);
  const r = (await one(`INSERT INTO requests (project_id, title, body, "by") SELECT p.id, $3, $4, 'client' FROM projects p WHERE p.id = $1 AND p.person_id = $2 RETURNING id::int, title, body, status, created_at, done_at`, [idOf(String(b.project_id ?? '')), me.id, title, body])) ?? missing();
  await later(look(r.id), 20_000);
  await tell(me, `New request from ${called(me)}: ${title}`, 'A client asks for a change.', `${title}${body && body !== title ? `\n\n${body}` : ''}`, admin());
  return { ...r, notes: [] };
}
async function note(me: Me, id: number, b: Row) {
  const text = str(b.text, 5000);
  if (!text) no('Write something first.');
  await pace(me, 'note', 20, 60);
  const n = (await one(`INSERT INTO request_notes (request_id, who, text, visible) SELECT r.id, 'client', $3, true FROM requests r JOIN projects p ON p.id = r.project_id WHERE r.id = $1 AND p.person_id = $2 AND r."by" = 'client' RETURNING id::int, who, text, created_at`, [id, me.id, text])) ?? missing();
  const r = (await one(`UPDATE requests SET updated_at = now() WHERE id = $1 RETURNING title`, [id]))!;
  await tell(me, `Note from ${called(me)}: ${r.title}`, 'A client added a note.', `${r.title}\n\n${text}`, admin());
  return n;
}
async function stepDone(me: Me, id: number) {
  await pace(me, 'step', 60, 200);
  const s = await one(`UPDATE steps s SET done_at = COALESCE(s.done_at, now()) FROM projects p WHERE p.id = s.project_id AND s.id = $1 AND p.person_id = $2 AND s.visible AND s.who = 'client' RETURNING s.id::int, s.title, s.detail, s.who, s.due_on::text, s.done_at`, [id, me.id]);
  return s ?? missing();
}
async function judge(me: Me, id: number, b: Row) {
  const answer = b.answer, words = str(b.note, 5000);
  if (answer !== 'accepted' && answer !== 'changes') no('Choose whether it is fine or needs changes.');
  if (answer === 'changes' && !words) no('Write down what you would like to change.');
  await pace(me, 'answer', 20, 60);
  const d = await one(`UPDATE deliverables d SET status = $3, answer = $4, answered_at = now() FROM projects p WHERE p.id = d.project_id AND d.id = $1 AND p.person_id = $2 AND d.status IN ('ready','changes') RETURNING ${DELIVERABLE}, p.name AS project`, [id, me.id, answer, words || null]);
  if (!d) { if (await one(`SELECT 1 FROM deliverables d JOIN projects p ON p.id = d.project_id WHERE d.id = $1 AND p.person_id = $2 AND d.status = 'accepted'`, [id, me.id])) throw new Fail(409, 'You already approved this. Send me a request if something should change.'); return missing(); }
  const { project, project_id, ...out } = d;
  await tell(me, `${called(me)} ${answer === 'accepted' ? 'approved' : 'wants changes in'}: ${d.title}`, answer === 'accepted' ? 'A client approved something.' : 'A client wants changes.', `${project}: ${d.title}${words ? `\n\n${words}` : ''}`, admin());
  return out;
}

/** For proposals that don't say how it goes. Alex changes them as needed. No dates, because nobody has agreed on any yet. */
const USUAL = (app: boolean): Parameters<typeof firstSteps>[1] => [
  ['client', 'Send texts, pictures and your logo', 'Whatever you have is a good start. You can upload it here.'], ['me', 'First design', 'How it will look, on a phone and on a computer.'], ['client', 'Say what you would change in the design', ''],
  ['me', 'Build and test everything', ''], ['client', 'Try everything and say what to change', 'On your own phone, the way your customers would.'], ['me', app ? 'Send it to the app stores and go live' : 'Go live', ''],
];
/** The kind of project: from the package it names, or else from its words. */
const KINDS: Record<string, string> = { [PACKAGES[0].name]: 'website', [PACKAGES[1].name]: 'business', [PACKAGES[2].name]: 'app', [RUNS.name]: 'business' };
const guess = (o: Row, opening: string) => { const pack = (o.items as Row[]).map((x) => KINDS[x.text]).find(Boolean), s = `${o.title} ${opening}`.toLowerCase(); return pack ?? (/\bapps?\b/.test(s) ? 'app' : /\b(book|order|pay|portal|shop|member)/.test(s) ? 'business' : /\b(site|website|page|google)/.test(s) ? 'website' : 'other'); };
/**
 * Accepting is one single statement, so it happens completely or not at all, and only once: the proposal, an unchangeable copy of it,
 * the project with the steps that were agreed, the deposit and the person's stage. `sent_at` proves which version was on the client's screen.
 * It never starts anything monthly. The project only remembers what care would cost, and not even that when the client already has it.
 */
async function answerProposal(me: Me, id: number, b: Row) {
  if (b.answer !== 'accepted' && b.answer !== 'declined') no('Choose yes or no.');
  const o = (await one(`SELECT ${PROPOSAL} FROM proposals o WHERE o.id = $1 AND o.person_id = $2 AND o.status <> 'draft'`, [id, me.id])) ?? missing();
  if (o.status === 'accepted') throw new Fail(409, 'You already accepted this proposal.');
  if (o.status === 'declined') throw new Fail(409, 'You already said no to this proposal. Write to me if you changed your mind.');
  const changed = new Fail(409, 'This proposal has changed since you opened it. Reload the page and read it again.'), seen = str(b.sent_at, 40);
  if (b.answer === 'declined') {
    if (!(await one(`UPDATE proposals SET status = 'declined', answered_at = now() WHERE id = $1 AND person_id = $2 AND status = 'sent' RETURNING id`, [id, me.id]))) throw changed;
    await tell(me, `${called(me)} said no to the proposal: ${o.title}`, 'A proposal was declined.', `${o.number}: ${o.title}`, admin(), true);
    return now();
  }
  const name = str(b.name, 100).replace(/\s+/g, ' ');
  if ((name.match(/\p{L}/gu) ?? []).length < 2) no('Type your full name to accept.');
  if (o.valid_until && o.valid_until < dayOf()) throw new Fail(409, 'This proposal has run out. Write to me and I will renew it.');
  if (Number.isNaN(Date.parse(seen)) || +new Date(seen) !== +new Date(o.sent_at)) throw changed;
  const letter = letterOf(o as Proposal), kind = guess(o, letter.intro), after = monthly(o as Proposal, NO_CREDIT);
  const r = await one(`WITH n AS (
      SELECT COALESCE(o.project_id, (SELECT p.id FROM projects p WHERE p.person_id = o.person_id AND p.phase = 'planning' AND NOT EXISTS (SELECT 1 FROM proposals x WHERE x.project_id = p.id AND x.status = 'accepted') ORDER BY p.id DESC LIMIT 1), nextval(pg_get_serial_sequence('projects', 'id'))) AS id
      FROM proposals o WHERE o.id = $1 AND o.person_id = $2 AND o.status = 'sent'),
    a AS (UPDATE proposals o SET status = 'accepted', accepted_name = $3, answered_at = now(), seen_at = COALESCE(o.seen_at, now()), project_id = n.id FROM n
      WHERE o.id = $1 AND o.person_id = $2 AND o.status = 'sent' AND o.sent_at = $4::timestamptz AND (o.valid_until IS NULL OR o.valid_until >= ${TODAY}) RETURNING o.*),
    kept AS (INSERT INTO acceptances (proposal_id, person_id, email, name, at, copy) SELECT a.id, a.person_id, $5, $3, a.answered_at, jsonb_build_object('number', 'G-' || (100 + a.id), 'title', a.title, 'intro', a.intro, 'items', a.items, 'one_time', a.one_time, 'monthly', a.monthly, 'deposit', a.deposit, 'credit_line', a.credit_line, 'needs', a.needs, 'steps', a.steps, 'without', a.without, 'after', a.after, 'monthly_means', 'Not part of this acceptance. The client chooses after launch.', 'weeks', a.weeks, 'valid_until', a.valid_until, 'sent_at', a.sent_at) || $8::jsonb FROM a RETURNING proposal_id),
    made AS (INSERT INTO projects (id, person_id, name, kind, summary, start_on, due_on, one_time, monthly, care) SELECT a.project_id, a.person_id, left(a.title, 120), $6, $9, ${TODAY}, CASE WHEN a.weeks IS NOT NULL THEN ${TODAY} + a.weeks * 7 END, a.one_time, a.monthly, false FROM a WHERE NOT EXISTS (SELECT 1 FROM projects WHERE id = a.project_id) RETURNING id),
    grown AS (UPDATE projects p SET one_time = CASE WHEN p.phase = 'planning' AND f.first THEN a.one_time ELSE p.one_time + a.one_time END, monthly = CASE WHEN a.monthly > 0 AND NOT p.care AND p.line_at IS NULL AND NOT EXISTS (SELECT 1 FROM payments y WHERE y.project_id = p.id AND y.monthly) THEN a.monthly ELSE p.monthly END, start_on = COALESCE(p.start_on, ${TODAY}), due_on = COALESCE(p.due_on, CASE WHEN a.weeks IS NOT NULL THEN ${TODAY} + a.weeks * 7 END)
      FROM a, (SELECT NOT EXISTS (SELECT 1 FROM proposals x, n WHERE x.project_id = n.id AND x.status = 'accepted') AS first) f WHERE p.id = a.project_id AND p.person_id = $2 RETURNING p.id),
    todo AS (INSERT INTO steps (project_id, title, detail, who, sort, done_at) SELECT a.project_id, s.title, s.detail, s.who, s.sort + COALESCE((SELECT max(sort) FROM steps WHERE project_id = a.project_id), 0), CASE WHEN s.done THEN now() END FROM a, jsonb_to_recordset($7::jsonb) AS s(title text, detail text, who text, sort int, done boolean) WHERE NOT EXISTS (SELECT 1 FROM steps WHERE project_id = a.project_id AND done_at IS NULL) RETURNING id),
    owed AS (INSERT INTO payments (project_id, label, amount, due_on) SELECT a.project_id, 'Deposit', a.deposit, ${TODAY} + 7 FROM a WHERE a.deposit > 0 RETURNING id),
    won AS (UPDATE people h SET stage = 'won', won_at = COALESCE(h.won_at, now()), ended_at = NULL FROM a WHERE h.id = a.person_id RETURNING h.id)
    SELECT a.project_id::int FROM a`, [id, me.id, name, new Date(seen).toISOString(), me.email, kind, JSON.stringify(firstSteps(letter, USUAL(kind === 'app'))), await agreedTo(b.agreement), letter.intro.replace(/^(hi|hello|dear)\b[^\n]*\n+/i, '').slice(0, 2000)]);
  if (!r) throw changed;
  if (o.monthly) await beforePrice(r.project_id).catch((e: Error) => console.error('plan page:', e.message)); // A page opened before may ask for another price.
  await syncMoney(me.id);
  await tell(me, `${called(me)} accepted your proposal: ${o.title}`, 'You have a yes.', `${o.number}: ${o.title}\n$${o.one_time.toLocaleString('en-US')} once\nAccepted by ${name}.${after.care ? `\n\nNothing monthly starts with this. After launch they choose on their page: run it themselves, or care for $${after.care.toLocaleString('en-US')} a month.` : ''}${after.line ? `\n\nThey asked to leave out the gerz.dev line. That is $${after.line} a month from launch, and they start it on their page.` : ''}\n\nThe project is set up with its first steps${o.deposit ? `, and the deposit of $${o.deposit.toLocaleString('en-US')} is an open payment` : ''}.`, admin(), true);
  return now();
  async function now() { return one(`SELECT ${PROPOSAL} FROM proposals o WHERE o.id = $1 AND o.person_id = $2`, [id, me.id]); }
}
async function upload(me: Me, id: number, b: Row) {
  const p = (await one(`SELECT p.id::int, (SELECT COALESCE(sum(size), 0) FROM project_files WHERE project_id = p.id AND "by" = 'client')::int AS used FROM projects p WHERE p.id = $1 AND p.person_id = $2`, [id, me.id])) ?? missing();
  await pace(me, 'file', 40, 60);
  if (p.used > 100_000_000) throw new Fail(413, 'This project has all the files it can hold. Send me a link in a message instead.');
  return saveFile(p.id, b, 'client');
}

/** Every route under portal/. */
export async function portal(req: Request, path: string): Promise<Response> {
  const [a, b, c, more] = path.split('/'), post = req.method === 'POST', id = idOf(b);
  ownOrigin(req);
  if (post && path === 'code') return sendCode(req, await readJson(req, 2000));
  if (post && path === 'sign-in') return signIn(req, await readJson(req, 2000));
  if (post && path === 'sign-out') return signOut(req);
  const me = await requireClient(req);
  if (more !== undefined) return missing();
  if (!post) {
    if (path === 'home') return json(await withAgreement(await withCards(await home(me))), 200, await remember(req, 'gerz-portal', String(me.id)));
    if (a === 'files' && id && !c) return sendFile((await one(`SELECT f.name, f.type, encode(f.data, 'base64') AS b64 FROM project_files f JOIN projects p ON p.id = f.project_id WHERE f.id = $1 AND p.person_id = $2 AND ${SHARED}`, [id, me.id])) ?? missing());
    if (a === 'agreement' && id && !c) return json((await agreement(id)) ?? missing());
    return (await portalCards(req, me, path, {})) ?? missing();
  }
  const body = await readJson(req, a === 'projects' && c === 'files' ? MAX_BODY : 50_000);
  if (path === 'messages') return json(await message(me, body));
  if (path === 'requests') return json(await ask(me, body));
  if (!id) return missing();
  if (a === 'requests' && c === 'note') return json(await note(me, id, body));
  if (a === 'steps' && c === 'done') return json(await stepDone(me, id));
  if (a === 'deliverables' && !c) return json(await judge(me, id, body));
  if (a === 'proposals' && !c) return json(await answerProposal(me, id, body));
  if (a === 'projects' && c === 'files') return json(await upload(me, id, body));
  return (await portalCards(req, me, path, body)) ?? missing();
}
