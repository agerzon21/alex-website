import { accessPortal, fromNeeds } from './access.js';
import { secretPortal } from './secretbox.js';
import { agreedTo, agreement, withAgreement } from './agreement.js';
import { agreedOf, newestCare, planFacts, proposalShown, proposalYes, shownFor, withCare } from './careterms.js';
import { runs } from '../src/shared/after.js';
import { agreedSaid, charged, planPrice, promoCard, promoText } from '../src/shared/careflow.js';
import { IN_A_DAY, IN_AN_HOUR, LARGEST, PIECE, PROJECT } from '../src/shared/files.js';
import { firstSteps, halves, letterOf, monthly, type FirstStep } from '../src/shared/parts.js';
import { careWords } from '../src/shared/carewords.js';
import { careTax, kindOf, kindOfGroup, payRate, plusTax, sums } from '../src/shared/tax.js';
import { groupsOf, MOST_GROUPS, stepGroups } from '../src/shared/groups.js';
import { isDiscount } from '../src/shared/discount.js';
import { READ_ONLY, type Proposal } from '../src/shared/platform.js';
import { dollars, NO_CREDIT } from '../src/site/pricing.js';
import { ownOrigin } from './auth.js';
import { look } from './assistant.js';
import { full, NO_ROOM, one, q, tx, type Row } from './db.js';
import { jar, live, MAY, newCode, remember, useCode } from './door.js';
import { acceptedLetter, alert, clientCode } from './letters.js';
import { codeOut, later } from './later.js';
import { titleOf } from '../src/shared/change.js';
import { sendCodeMail, tellAlex, tellClient } from './mail.js';
import { dayOf, inDays, named } from './next.js';
import { backOn, follows, onlyOpen, syncMoney } from './platform.js';
import { awaySoon } from './clocks.js';
import { CARE_ITEM, DELIVERABLE, FILE, given, idOf, MAX_BODY, no, ON_PAGE, PAYMENT, projectFile, PROPOSAL, program, saveFile, TODAY, WHOLE } from './shapes.js';
import { beforePrice, cards, plansOf, portalCards, withCards } from './stripe.js';
import { Fail, isEmail, json, limit, readJson, sha, str, tally, token } from './util.js';
import { autoStart } from './worker.js';
import { googleReview, leaveReview, reviewsOf } from './reviews.js';
import { signedAfterYes, signedCopy } from './signed.js';
import { ways } from './ways.js';
import { cardsOf, clientWays, twoPrices, WAY_NAMES, waysNamed } from '../src/shared/pay.js';
import { clientPush, forgetDevice } from './client-push.js';
import { inputDocsAs, inputDocsPortal } from './inputdocs.js';

/**
 * The clients' side. The rule here: every query names the signed-in person, in SQL, next to whatever id came from the browser.
 * Somebody else's project, file, request, step, proposal or payment is then simply not found, exactly like one that doesn't exist.
 * What never leaves the admin: private notes, repos, what the assistant thinks, invisible steps and notes, drafts, and files nobody shared yet.
 */
/**
 * A client stays signed in for DAYS after their code, also as an app on their Home Screen, which keeps its own cookies apart from the browser's. Opened again with fewer than RENEW days left, the same session gets DAYS again (`keepClient`),
 * but never past MOST days after the code was typed: then a code again, so a copied cookie runs out for sure. Signing out, a new address and ending access delete it at once, as before.
 */
const DAYS = 90, RENEW = 60, MOST = 365, { set: cookie, read } = jar('gerz-portal'), LOST = "That isn't here. Reload the page to see what is new.";
const missing = (): never => { throw new Fail(404, LOST); };
interface Me { id: number; email: string; name: string | null; company: string | null; read: number; /** Their payments open soon: nothing can be paid by card yet. */ pay_soon?: boolean; /** Alex opened them lately (two weeks), so their page says since when. */ opened?: string | null }
const called = (me: Me) => me.name || me.email;
const admin = (where = '') => `https://www.gerz.dev/admin${where}`;

/* ---------- Signing in ---------- */
const personAt = (email: string) => one(`SELECT h.id::text FROM people h WHERE h.email = $1 AND ${MAY}`, [email]);
/** How guessing and flooding are held back: door.ts. */
async function sendCode(req: Request, b: Row) {
  const email = str(b.email, 254).toLowerCase();
  if (!isEmail(email)) no('That email address could not be read.');
  const { code, long, known, cookie: ask, sent } = await newCode(req, 'gerz-portal', email, (await personAt(email))?.id ?? null);
  // On this Mac, before email is connected, the sign-in page fills the code in by itself. Never on the real site.
  if (!process.env.RESEND_API_KEY && !live()) return json({ ok: true, ...(code && { code }), ...(long && { long }) }, 200, ask);
  await codeOut(known, async () => { if (code) { await sendCodeMail(clientCode(code), email, 'alex@gerz.dev'); await sent(); } });
  return json({ ok: true, ...(long && { long }) }, 200, ask);
}
async function signIn(req: Request, b: Row) {
  const id: string | null = (await personAt(str(b.email, 254).toLowerCase()))?.id ?? null, t = token();
  await useCode(req, 'gerz-portal', id, str(b.code, 30));
  await q(`DELETE FROM portal_sessions WHERE expires_at < now()`);
  await q(`INSERT INTO portal_sessions (token_hash, person_id, expires_at) VALUES ($1, $2, now() + $3 * interval '1 day')`, [sha(t), id, DAYS]);
  return json({ ok: true }, 200, { 'set-cookie': cookie(t, DAYS * 86400) });
}
/** Signing out on a device also stops this person's notifications there (client-push.ts): the browser says which device it is. */
async function signOut(req: Request, b: Row) {
  const t = read(req), gone = t ? await one(`DELETE FROM portal_sessions WHERE token_hash = $1 RETURNING person_id::int AS person`, [sha(t)]) : undefined;
  if (gone) await forgetDevice(gone.person, b.device);
  return json({ ok: true }, 200, { 'set-cookie': cookie('', 0) });
}
/** The session of a client who opens their portal: as the owner's (auth.ts keepOwner). The cookie for the answer, if it was renewed. Only a session that is still good is renewed. */
async function keepClient(req: Request): Promise<string | null> {
  const t = read(req);
  const r = t ? await one(`UPDATE portal_sessions SET expires_at = LEAST(now() + $2 * interval '1 day', created_at + $3 * interval '1 day') WHERE token_hash = $1 AND expires_at > now() AND expires_at < now() + $4 * interval '1 day' AND expires_at < created_at + $3 * interval '1 day' RETURNING floor(extract(epoch FROM expires_at - now()))::int AS age`, [sha(t), DAYS, MOST, RENEW]) : undefined;
  return r && r.age > 0 ? cookie(t!, r.age) : null;
}
/** Every route below the sign-in passes through here. Checked anew each time, so taking somebody's access away works at once. */
async function requireClient(req: Request): Promise<Me> {
  const t = read(req), me = t ? await one(`SELECT h.id::int, h.email, h.name, h.company, h.read_message::int AS read, h.pay_soon, CASE WHEN NOT h.pay_soon AND h.pay_opened_at > now() - interval '14 days' THEN h.pay_opened_at END AS opened FROM portal_sessions s JOIN people h ON h.id = s.person_id WHERE s.token_hash = $1 AND s.expires_at > now() AND ${MAY}`, [sha(t)]) : undefined;
  if (!me) throw new Fail(401, 'Please sign in.');
  return me as Me;
}

/* ---------- Reading ---------- */
/** Alex's files are shown once they belong to something that was handed over. */
const SHARED = `(f."by" = 'client' OR EXISTS (SELECT 1 FROM deliverables d WHERE d.file_id = f.id AND d.project_id = f.project_id AND d.status <> 'draft'))`;
/** `look`: Alex looks at it from the admin (`asClient`), so nothing is marked as seen. */
async function home(me: Me, look = false) {
  const mine = [me.id];
  const [projects, steps, deliverables, files, asked, notes, payments, events, proposals, messages] = await Promise.all([
    q(`SELECT p.id::int, p.name, p.kind, p.phase, p.summary, p.url, p.admin_url, p.preview_url, p.due_on::text, p.live_on::text, p.monthly, p.care, (SELECT o.id::int FROM proposals o WHERE o.id = p.paid_with AND o.person_id = p.person_id) AS paid_with, p.offer_group, p.care_size FROM projects p WHERE p.person_id = $1 ORDER BY (p.phase = 'ended'), COALESCE((SELECT o.project_id FROM proposals o WHERE o.id = p.paid_with AND o.person_id = p.person_id), p.id) DESC, p.paid_with IS NOT NULL, p.id`, mine), // The projects of one yes stand together, the one with the payments first: their page opens on it (the rehearsal of December 18, 2026).
    q(`SELECT s.project_id::int, s.id::int, s.title, s.detail, s.who, s.due_on::text, s.done_at FROM steps s JOIN projects p ON p.id = s.project_id WHERE p.person_id = $1 AND s.visible ORDER BY s.sort, s.id`, mine),
    q(`SELECT ${DELIVERABLE} FROM deliverables d JOIN projects p ON p.id = d.project_id WHERE p.person_id = $1 AND d.status <> 'draft' ORDER BY d.id DESC`, mine),
    q(`SELECT ${FILE} FROM project_files f JOIN projects p ON p.id = f.project_id WHERE p.person_id = $1 AND ${SHARED} ORDER BY f.id DESC`, mine),
    q(`SELECT r.project_id::int, r.id::int, r.title, r.body, r.status, r.created_at, r.done_at, r.read_note::int AS read, r.follows::int AS follows FROM requests r JOIN projects p ON p.id = r.project_id WHERE p.person_id = $1 AND r."by" = 'client' ORDER BY r.id DESC`, mine),
    // An update to try (loop.ts) has its link and their answer. Drafts are never visible.
    q(`SELECT n.request_id::int, n.id::int, n.who, n.text, n.created_at, n.is_update AS update, n.url, n.answer, n.answer_request::int FROM request_notes n JOIN requests r ON r.id = n.request_id JOIN projects p ON p.id = r.project_id WHERE p.person_id = $1 AND r."by" = 'client' AND n.visible AND NOT n.draft ORDER BY n.id`, mine),
    q(`SELECT ${PAYMENT} FROM payments y JOIN projects p ON p.id = y.project_id WHERE p.person_id = $1 AND (y.paid_on IS NOT NULL OR y.due_on IS NOT NULL OR p.phase <> 'ended') ORDER BY y.paid_on IS NOT NULL, y.due_on, y.open_days IS NULL, y.label, y.id`, mine),
    // A call that isn't about one project shows with the newest one that is still going on.
    q(`SELECT COALESCE(e.project_id, (SELECT id FROM projects WHERE person_id = $1 ORDER BY (phase = 'ended'), id DESC LIMIT 1))::int AS project_id, e.id::int, e.kind, e.title, e.starts_at, e.ends_at, e.all_day, e.link FROM events e LEFT JOIN projects p ON p.id = e.project_id WHERE e.visible AND e.person_id = $1 AND (e.project_id IS NULL OR p.person_id = $1) ORDER BY e.starts_at`, mine),
    q(`SELECT ${PROPOSAL} FROM proposals o WHERE o.person_id = $1 AND o.status <> 'draft' ORDER BY o.id DESC`, mine),
    // An email from another address can end up in the same conversation. It isn't theirs, so it isn't shown as theirs. What Alex emailed them from the admin shows here too (shapes.ts ON_PAGE).
    q(`SELECT m.id::int, CASE WHEN m.direction = 'in' THEN 'me' ELSE 'alex' END AS "from", m.body AS text, m.created_at, m.headers->>'key' AS key FROM messages m JOIN threads t ON t.id = m.thread_id WHERE t.person_id = $1 AND ${ON_PAGE()} ORDER BY m.created_at, m.id`, mine),
  ]);
  // The services they pay directly, for "Your care plan" under Payments (src/shared/careplan.ts).
  const items = projects.length ? await q(`SELECT ${CARE_ITEM} FROM plan_items i WHERE i.project_id = ANY($1::bigint[]) AND i.paid_to = 'them' ORDER BY i.sort, i.id`, [projects.map((p) => p.id)]) : [];
  const [back, away] = await Promise.all([backOn(), awaySoon()]), rv = await reviewsOf(me.id), google = rv.open.size ? googleReview() : null;
  // Once a project is live: their review of it, or null while they can still write one (reviews.ts).
  const reviewed = (id: number) => (rv.open.has(id) ? { review: rv.mine.get(id) ?? null } : {});
  if (!look) {
    await q(`UPDATE proposals SET seen_at = now() WHERE person_id = $1 AND status = 'sent' AND seen_at IS NULL`, mine);
    await q(`UPDATE people SET portal_seen = now() WHERE id = $1`, mine);
  }
  const of = (list: Row[], id: number) => list.filter((x) => x.project_id === id), bare = (list: Row[]) => list.map(({ project_id: _, ...x }) => x);
  // Where else they can send money: only once they have a project, so a stranger with a proposal doesn't get the handles yet.
  const all = await ways(), w = projects.length ? all : null, other = w && WAY_NAMES.some(([k]) => w[k]) ? w : null, others = waysNamed(all); // Names only, for the two prices: those may show before a project.
  return {
    me: { name: me.name, email: me.email, company: me.company }, proposals, messages, read: me.read, ...(google ? { google_review: google } : {}), ...(back ? { back } : {}), ...(away ? { away } : {}), ...(me.pay_soon ? { soon: true } : me.opened ? { opened: new Date(me.opened).toISOString() } : {}), ...(other ? { ways: other } : {}), ...(others ? { others } : {}),
    // Only a project made by a proposal for several says which group it is, and which proposal pays for it.
    projects: projects.map(({ paid_with, offer_group, care_size, ...p }) => ({ ...p, ...(paid_with ? { paid_with } : {}), ...(offer_group ? { offer_group } : {}), ...(care_size ? { care_size } : {}), ...(of(items, p.id).length ? { care_items: of(items, p.id) } : {}), steps: bare(of(steps, p.id)), deliverables: bare(of(deliverables, p.id)), files: of(files, p.id), payments: of(payments, p.id), events: bare(of(events, p.id)), requests: bare(of(asked, p.id)).map(({ follows: after, ...r }) => ({ ...r, ...(after ? { follows: after } : {}), notes: notes.filter((n) => n.request_id === r.id).map(({ request_id: _, update, url, answer, answer_request, ...n }) => (update ? { ...n, update, url, answer, answer_request } : n)) })), ...reviewed(p.id) })),
  };
}

/**
 * The Care terms filled in for one of their projects, as its plan is now, or for a proposal with a plan agreed on the call (src/shared/careflow.ts), with the box of its accept part.
 * Only their own; nothing while none are published.
 */
async function careShown(me: Me, kind: string, id: number) {
  const t = await newestCare();
  if (kind === 'proposal') {
    const o = (await one(`SELECT ${PROPOSAL} FROM proposals o WHERE o.id = $1 AND o.person_id = $2 AND o.status <> 'draft'`, [id, me.id])) ?? missing();
    const s = proposalShown(t, o as Proposal, me.email);
    if (!s) return missing();
    const { plan: _p, care: _c, tax: _t, promo: _o, ...shown } = s;
    return shown;
  }
  if (kind !== 'project' || !t) return missing();
  const p = (await one(`SELECT p.id::int, p.monthly, to_jsonb(p)->>'care_size' AS care_size FROM projects p WHERE p.id = $1 AND p.person_id = $2`, [id, me.id])) ?? missing();
  return shownFor(t, planFacts(me.email, (await plansOf([id])).get(id), p as { monthly: number; care_size: string | null }), await agreedOf(me.id, id));
}

/* ---------- Writing ---------- */
/** How far they have read, so it isn't new again on their other device. It only moves forward, and never past what is there. */
async function seen(me: Me, request: number | null, upTo: number | null) {
  if (request) await q(`UPDATE requests r SET read_note = x.id FROM (SELECT n.request_id, max(n.id) AS id FROM request_notes n WHERE n.visible AND n.id <= $3 GROUP BY 1) x, projects p WHERE x.request_id = r.id AND p.id = r.project_id AND r.id = $1 AND p.person_id = $2 AND r."by" = 'client' AND x.id > r.read_note`, [request, me.id, upTo]);
  else await q(`UPDATE people h SET read_message = x.id FROM (SELECT max(m.id) AS id FROM messages m JOIN threads t ON t.id = m.thread_id WHERE t.person_id = $1 AND ${ON_PAGE()} AND m.id <= $2) x WHERE h.id = $1 AND x.id > h.read_message`, [me.id, upTo]);
  return { ok: true };
}
const tell = (me: Me, subject: string, title: string, text: string, url: string, always = false, answer = false) => later(tellAlex(alert({ subject, title, name: called(me), email: me.email, text, url, answer }), me.email, always ? 'always' : 'clients', me.id), 4000);
/** What one client may do in an hour and in a day. Far above any real use. */
async function pace(me: Me, what: string, hour: number, day: number) {
  try { await limit(`portal:${what}:${me.id}`, hour, 3600); await limit(`portal:${what}-day:${me.id}`, day, 86_400); }
  catch (e) { throw e instanceof Fail ? new Fail(429, 'That was a lot in a short time. Wait an hour, or write to us at alex@gerz.dev.') : e; }
}
/**
 * On a bad connection the answer can get lost although everything was saved. Sending the same again then gives back what is there, and Alex gets one email.
 * The browser gives each thing a name of its own (`key`), so this holds at any time, also after Alex answered in between. Pages that were opened before that have none: there, the same words within ten minutes count as the same.
 */
const keyOf = (b: Row) => (/^[\w-]{16,64}$/.test(b.key ?? '') ? String(b.key) : null);
const AGAIN = `now() - interval '10 minutes'`;
/** The second try can arrive while the first is still being written down. It waits here, and then finds it. Nothing but the database inside (see `tx`). */
const inTurn = <T>(me: Me, work: () => Promise<T>) => tx(async () => { await q(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`portal:${me.id}`]); return work(); });
/** What they send for a step, before they say that's everything. Alex gets one email about all of it then (`stepDone`), not one for each. */
const forStep = async (me: Me, v: unknown): Promise<number | null> => (await one(`SELECT s.id::int FROM steps s JOIN projects p ON p.id = s.project_id WHERE s.id = $1 AND p.person_id = $2 AND s.visible AND s.who = 'client' AND s.done_at IS NULL`, [idOf(String(v ?? '')), me.id]))?.id ?? null;
/** Their words for a step, as they go into that email. */
const wrote = async (step: number) => (await q(`SELECT body FROM messages WHERE direction = 'in' AND headers->>'step' = $1 ORDER BY id LIMIT 12`, [String(step)])).map((m) => m.body).join('\n\n').slice(0, 5000);
/** Called once a day: somebody sent things for a step and never said that's everything. Alex hears about each step once. */
export async function unfinished() {
  await q(`DELETE FROM file_parts WHERE created_at < now() - interval '1 day'`); // Uploads that nobody went on with.
  const open = await q(`SELECT s.id::int, s.title, s.project_id::int, h.id::int AS person, h.email, h.name, h.company, x.files FROM steps s JOIN projects p ON p.id = s.project_id JOIN people h ON h.id = p.person_id
      JOIN LATERAL (SELECT (SELECT array_agg(f.name ORDER BY f.id) FROM project_files f WHERE f.step_id = s.id) AS files, GREATEST((SELECT max(created_at) FROM project_files WHERE step_id = s.id), (SELECT max(created_at) FROM messages WHERE headers->>'step' = s.id::text)) AS at) x ON x.at BETWEEN now() - interval '7 days' AND now() - interval '2 hours'
    WHERE s.who = 'client' AND s.visible AND s.done_at IS NULL`);
  for (const s of open) {
    if ((await tally(`unfinished:${s.id}`, 30 * 86_400)) > 1) continue;
    const me: Me = { id: s.person, email: s.email ?? '', name: s.name, company: s.company, read: 0 }, words = await wrote(s.id), files: string[] = s.files ?? [];
    await tell(me, `${called(me)} sent you something for: ${s.title}`, 'A client sent something.', [s.title, "They haven't said yet that it's everything.", files.length ? `Files:\n${files.slice(0, 12).map((f) => `- ${f}`).join('\n')}` : '', words].filter(Boolean).join('\n\n'), admin(`#project/${s.project_id}`));
  }
}
async function message(me: Me, b: Row) {
  const text = str(b.text, 10_000);
  if (!text) no('Write something first.');
  await pace(me, 'message', 30, 100);
  const step = await forStep(me, b.step), key = keyOf(b);
  const { m, thread } = await inTurn(me, async () => {
    const old = key && (await one(`SELECT m.id::int, m.body AS text, m.created_at FROM messages m JOIN threads t ON t.id = m.thread_id WHERE m.headers ? 'key' AND m.headers->>'key' = $1 AND t.person_id = $2 AND m.direction = 'in' AND (t.channel = 'portal' OR m.headers->>'portal' = t.person_id::text)`, [key, me.id])); // Also once Alex moved that conversation to Unrelated: a retry is still the same message.
    if (old) return { m: old, thread: null };
    // Their answer goes where the newest message on their page is: after Alex emailed them from an email conversation, into that one, so Alex reads it there (shapes.ts ON_PAGE).
    const t = (await one(`SELECT t.id FROM messages m JOIN threads t ON t.id = m.thread_id WHERE t.person_id = $1 AND ${ON_PAGE()} ORDER BY m.created_at DESC, m.id DESC LIMIT 1`, [me.id]))
      ?? (await one(`SELECT id FROM threads WHERE person_id = $1 AND channel = 'portal' ORDER BY last_at DESC LIMIT 1`, [me.id])) ?? (await one(`INSERT INTO threads (person_id, subject, channel) VALUES ($1, 'Messages in the portal', 'portal') RETURNING id`, [me.id]))!;
    const was = key ? undefined : await one(`SELECT id::int, body AS text, direction, created_at, created_at > ${AGAIN} AS fresh FROM messages WHERE thread_id = $1 ORDER BY id DESC LIMIT 1`, [t.id]);
    if (was?.fresh && was.direction === 'in' && was.text === text) return { m: was, thread: null };
    const m = (await one(`INSERT INTO messages (thread_id, direction, from_name, from_email, subject, body, headers) VALUES ($1,'in',$2,$3,'From the portal',$4,$5) RETURNING id::int, body AS text, created_at`, [t.id, me.name, me.email, text, JSON.stringify({ portal: String(me.id), ...(step ? { step } : {}), ...(key ? { key } : {}) })]))!;
    await q(`UPDATE threads SET last_at = now(), unread = true, folder = 'inbox' WHERE id = $1`, [t.id]);
    return { m, thread: t.id };
  });
  if (thread && !step) await tell(me, `Message from ${called(me)}`, 'A client wrote to you.', text, admin(`#${thread}`), false, true);
  return { id: m.id, from: 'me', text: m.text, created_at: m.created_at };
}
async function ask(me: Me, b: Row) {
  const body = str(b.body, 8000), title = str(b.title, 160).replace(/\s+/g, ' ') || body.split('\n')[0].slice(0, 80), project = idOf(String(b.project_id ?? '')), key = keyOf(b);
  if (!title) no('Say what you would like to change.');
  await pace(me, 'request', 10, 20);
  const { r, again } = await inTurn(me, async () => {
    const was = await one(`SELECT r.id::int, r.title, r.body, r.status, r.created_at, r.done_at FROM requests r JOIN projects p ON p.id = r.project_id WHERE p.id = $1 AND p.person_id = $2 AND r."by" = 'client' AND ($5::text IS NOT NULL AND r.key = $5 OR $5::text IS NULL AND r.title = $3 AND r.body = $4 AND r.done_at IS NULL AND r.created_at > ${AGAIN}) LIMIT 1`, [project, me.id, title, body, key]);
    return { again: !!was, r: was ?? (await one(`INSERT INTO requests (project_id, title, body, "by", key) SELECT p.id, $3, $4, 'client', $5 FROM projects p WHERE p.id = $1 AND p.person_id = $2 RETURNING id::int, title, body, status, created_at, done_at`, [project, me.id, title, body, key])) ?? missing() };
  });
  if (again) return { ...r, notes: [] };
  await later(look(r.id).then(() => autoStart(r.id)), 20_000);
  await tell(me, `New request from ${called(me)}: ${title}`, 'A client asks for a change.', body.startsWith(title) ? body : `${title}${body ? `\n\n${body}` : ''}`, admin(`#requests/${r.id}`), false, true);
  return { ...r, notes: [] };
}
async function note(me: Me, id: number, b: Row) {
  const text = str(b.text, 5000);
  if (!text) no('Write something first.');
  await pace(me, 'note', 20, 60);
  const { n, title } = await inTurn(me, async () => {
    const key = keyOf(b), old = key && (await one(`SELECT n.id::int, n.who, n.text, n.created_at FROM request_notes n JOIN requests r ON r.id = n.request_id JOIN projects p ON p.id = r.project_id WHERE r.id = $1 AND p.person_id = $2 AND n.key = $3`, [id, me.id, key]));
    if (old) return { n: old, title: null };
    const was = key ? undefined : await one(`SELECT n.id::int, n.who, n.text, n.created_at, n.created_at > ${AGAIN} AS fresh FROM request_notes n JOIN requests r ON r.id = n.request_id JOIN projects p ON p.id = r.project_id WHERE r.id = $1 AND p.person_id = $2 AND n.visible ORDER BY n.id DESC LIMIT 1`, [id, me.id]);
    if (was?.fresh && was.who === 'client' && was.text === text) return { n: was, title: null };
    const n = (await one(`INSERT INTO request_notes (request_id, who, text, visible, key) SELECT r.id, 'client', $3, true, $4 FROM requests r JOIN projects p ON p.id = r.project_id WHERE r.id = $1 AND p.person_id = $2 AND r."by" = 'client' RETURNING id::int, who, text, created_at`, [id, me.id, text, key])) ?? missing();
    return { n, title: (await one(`UPDATE requests SET updated_at = now() WHERE id = $1 RETURNING title`, [id]))!.title as string };
  });
  if (title !== null) await tell(me, `Note from ${called(me)}: ${title}`, 'A client added a note.', `${title}\n\n${text}`, admin(`#requests/${id}`), false, true);
  return { id: n.id, who: n.who, text: n.text, created_at: n.created_at };
}
/**
 * Their answer to an update Alex showed them on a change (loop.ts): it looks good, or what they would like changed.
 * A change becomes a request of its own that follows this one, so the assistant judges it and Alex can copy a prompt for it, like for any other. Pressed twice, it gives back the first answer.
 * If a change to this one is open already (from "I'd like a change" on the delivery, `changeAgain`, or an earlier update), their words go to it as a note, as `note` adds one, and no second one is made.
 */
async function answerUpdate(me: Me, id: number, b: Row) {
  const answer = b.answer, words = str(b.note, 6000), n = idOf(String(b.update ?? ''));
  if (answer !== 'good' && answer !== 'change') no('Choose whether it looks good or needs a change.');
  if (answer === 'change' && !words) no('Write down what you would like to change.');
  await pace(me, 'answer', 20, 60); if (answer === 'change') await pace(me, 'request', 10, 20);
  const out = await inTurn(me, async () => {
    const u = (await one(`SELECT n.id::int, n.answer, n.answer_request::int AS made, r.title, r.project_id::int AS project FROM request_notes n JOIN requests r ON r.id = n.request_id JOIN projects p ON p.id = r.project_id
      WHERE n.id = $1 AND r.id = $2 AND p.person_id = $3 AND r."by" = 'client' AND n.visible AND NOT n.draft AND n.is_update`, [n, id, me.id])) ?? missing();
    if (u.answer) {
      if (u.answer !== answer) throw new Fail(409, 'You answered this already. Write below if something changed.');
      // A change made by this answer has the same moment as the answer (one transaction); one it was added to is older, so a lost answer sent again says the same.
      const made = u.made ? await one(`SELECT r.id::int, r.title, r.body, r.status, r.created_at, r.done_at, r.follows::int, r.created_at < n.answered_at AS added FROM requests r, request_notes n WHERE r.id = $1 AND n.id = $2`, [u.made, n]) : undefined;
      const { added, ...was } = made ?? {};
      return { again: true, added: !!added, title: u.title as string, made: made ? was : null };
    }
    const SHAPE = `id::int, title, body, status, created_at, done_at, follows::int`;
    // Locked, so that Alex closing it at this moment either waits for this note or is seen here, and then a new one is made.
    const open = answer === 'change' ? await one(`SELECT ${SHAPE} FROM requests WHERE follows = $1 AND project_id = $2 AND "by" = 'client' AND status IN ('new','working','ready') ORDER BY id DESC LIMIT 1 FOR UPDATE`, [id, u.project]) : null;
    if (open) {
      await q(`INSERT INTO request_notes (request_id, who, text, visible) VALUES ($1, 'client', $2, true)`, [open.id, words]);
      await q(`UPDATE requests SET updated_at = now() WHERE id = $1`, [open.id]);
      await q(`UPDATE request_notes SET answer = 'change', answered_at = now(), answer_request = $2 WHERE id = $1`, [n, open.id]);
      return { again: false, added: true, title: open.title as string, made: open };
    }
    const made = answer === 'change' ? await one(`INSERT INTO requests (project_id, title, body, "by", follows) VALUES ($1, $2, $3, 'client', $4) RETURNING ${SHAPE}`, [u.project, titleOf(words) || 'A change', words, id]) : null;
    await q(`UPDATE request_notes SET answer = $2, answered_at = now(), answer_request = $3 WHERE id = $1`, [n, answer, made?.id ?? null]);
    await q(`INSERT INTO request_notes (request_id, who, text, visible) VALUES ($1, $2, $3, true)`, [id, made ? 'system' : 'client', made ? 'A change was asked for' : 'Looks good.']);
    await q(`UPDATE requests SET updated_at = now() WHERE id = $1`, [id]);
    return { again: false, added: false, title: u.title as string, made };
  });
  const made: Row | null = out.made ? { ...out.made, notes: [] } : null;
  if (out.again) return { answer, request: made, ...(out.added ? { added: true } : {}) };
  // Added to the change that was open: Alex hears of it as of a note.
  if (out.added) { await tell(me, `Note from ${called(me)}: ${out.title}`, 'A client added a note.', `${out.title}\n\n${words}`, admin(`#requests/${made!.id}`), false, true); return { answer, request: made, added: true }; }
  if (made) { const m = made.id as number; await later(look(m).then(() => autoStart(m)), 20_000); }
  await tell(me, made ? `${called(me)} would like a change: ${out.title}` : `${called(me)} says it looks good: ${out.title}`, made ? 'A client asks for a change.' : 'A client approved an update.', made ? `${out.title}\n\n${words}` : `${out.title}\n\nIt can go live now.`, admin(`#requests/${made?.id ?? id}`), false, !!made);
  return { answer, request: made };
}
/**
 * "I'd like a change" on something that is live already, long after its update: a new request that follows it, as from an update (`answerUpdate`), with the same limits.
 * Only their own, and only one open at a time: while one is open, that one comes back, so a double click, a second tab or a lost answer make nothing new.
 */
async function changeAgain(me: Me, id: number, b: Row) {
  const words = str(b.note, 6000), key = keyOf(b);
  if (!words) no('Write down what you would like to change.');
  await pace(me, 'answer', 20, 60); await pace(me, 'request', 10, 20);
  const out = await inTurn(me, async () => {
    const r = (await one(`SELECT r.id::int, r.title, r.project_id::int AS project FROM requests r JOIN projects p ON p.id = r.project_id WHERE r.id = $1 AND p.person_id = $2 AND r."by" = 'client' AND r.status = 'live'`, [id, me.id])) ?? missing();
    const SHAPE = `id::int, title, body, status, created_at, done_at, follows::int`;
    const open = await one(`SELECT ${SHAPE} FROM requests WHERE follows = $1 AND project_id = $2 AND "by" = 'client' AND (status IN ('new','working','ready') OR $3::text IS NOT NULL AND key = $3) ORDER BY id DESC LIMIT 1`, [id, r.project, key]);
    if (open) return { again: true, title: r.title as string, made: open };
    const made = (await one(`INSERT INTO requests (project_id, title, body, "by", follows, key) VALUES ($1, $2, $3, 'client', $4, $5) RETURNING ${SHAPE}`, [r.project, titleOf(words) || 'A change', words, id, key]))!;
    await q(`INSERT INTO request_notes (request_id, who, text, visible) VALUES ($1, 'system', 'A change was asked for', true)`, [id]);
    await q(`UPDATE requests SET updated_at = now() WHERE id = $1`, [id]);
    return { again: false, title: r.title as string, made };
  });
  const made: Row = { ...out.made, notes: [] };
  if (out.again) return { again: true, request: made };
  const m = made.id as number; await later(look(m).then(() => autoStart(m)), 20_000);
  await tell(me, `${called(me)} would like a change: ${out.title}`, 'A client asks for a change.', `${out.title}\n\n${words}`, admin(`#requests/${m}`), false, true);
  return { again: false, request: made };
}
async function stepDone(me: Me, id: number) {
  await pace(me, 'step', 60, 200);
  const mine = `s.id = $1 AND p.person_id = $2 AND s.visible AND s.who = 'client'`, shape = `s.id::int, s.title, s.detail, s.who, s.due_on::text, s.done_at`;
  const s = await one(`UPDATE steps s SET done_at = now() FROM projects p WHERE p.id = s.project_id AND ${mine} AND s.done_at IS NULL RETURNING ${shape}, s.project_id::int AS project`, [id, me.id]);
  if (!s) return (await one(`SELECT ${shape} FROM steps s JOIN projects p ON p.id = s.project_id WHERE ${mine}`, [id, me.id])) ?? missing();
  const { project, ...out } = s, files = await q(`SELECT name FROM project_files WHERE project_id = $1 AND "by" = 'client' AND created_at > now() - interval '2 days' ORDER BY id LIMIT 12`, [project]), words = await wrote(id);
  await tell(me, `${called(me)} is done: ${s.title}`, 'A client finished their part.', `${s.title}${files.length ? `\n\nFiles they sent lately:\n${files.map((f) => `- ${f.name}`).join('\n')}` : ''}${words ? `\n\nThey wrote:\n${words}` : ''}`, admin(`#project/${project}`));
  return out;
}
async function judge(me: Me, id: number, b: Row) {
  const answer = b.answer, words = str(b.note, 5000);
  if (answer !== 'accepted' && answer !== 'changes') no('Choose whether it is fine or needs changes.');
  if (answer === 'changes' && !words) no('Write down what you would like to change.');
  await pace(me, 'answer', 20, 60);
  const now = await one(`SELECT ${DELIVERABLE} FROM deliverables d JOIN projects p ON p.id = d.project_id WHERE d.id = $1 AND p.person_id = $2 AND d.status = $3 AND d.answer IS NOT DISTINCT FROM $4`, [id, me.id, answer, words || null]);
  if (now) { const { project_id: _, ...same } = now; return same; } // Pressed again, because the first answer got lost on its way. Alex knows already.
  const d = await one(`UPDATE deliverables d SET status = $3, answer = $4, answered_at = now() FROM projects p WHERE p.id = d.project_id AND d.id = $1 AND p.person_id = $2 AND d.status IN ('ready','changes') RETURNING ${DELIVERABLE}, p.name AS project`, [id, me.id, answer, words || null]);
  if (!d) { if (await one(`SELECT 1 FROM deliverables d JOIN projects p ON p.id = d.project_id WHERE d.id = $1 AND p.person_id = $2 AND d.status = 'accepted'`, [id, me.id])) throw new Fail(409, 'You already approved this. Send us a request if something should change.'); return missing(); }
  const { project, project_id, ...out } = d;
  if (answer === 'accepted') await follows(d, 'accepted');
  await tell(me, `${called(me)} ${answer === 'accepted' ? 'approved' : 'wants changes in'}: ${d.title}`, answer === 'accepted' ? 'A client approved something.' : 'A client wants changes.', `${project}\n\n${d.title}${words ? `:\n${words}` : ''}`, admin(`#project/${project_id}`));
  return out;
}

/** For proposals that don't say how it goes. Alex changes them as needed. No dates, because nobody has agreed on any yet. */
const USUAL = (app: boolean): Parameters<typeof firstSteps>[1] => [
  ['client', 'Send texts, pictures and your logo', 'Whatever you have is a good start. You can upload it here.'], ['me', 'First design', 'How it will look, on a phone and on a computer.'], ['client', 'Say what you would change in the design', ''],
  ['me', 'Build and test everything', ''], ['client', 'Try everything and say what to change', 'On your own phone, the way your customers would.'], ['me', app ? 'Send it to the app stores and go live' : 'Go live', ''],
];
/**
 * Accepting is one single statement, so it happens completely or not at all, and only once: the proposal, an unchangeable copy of it,
 * the project with the steps that were agreed, the deposit and the person's stage. `sent_at` proves which version was on the client's screen.
 * It never starts anything monthly. The project only remembers what care would cost, and not even that when the client already has it.
 */
async function answerProposal(me: Me, id: number, b: Row) {
  if (b.answer !== 'accepted' && b.answer !== 'declined') no('Choose yes or no.');
  const o = (await one(`SELECT ${PROPOSAL} FROM proposals o WHERE o.id = $1 AND o.person_id = $2 AND o.status <> 'draft'`, [id, me.id])) ?? missing();
  if (o.status === 'accepted') throw new Fail(409, 'You already accepted this proposal.');
  if (o.status === 'declined') throw new Fail(409, 'You already said no to this proposal. Write to us if you changed your mind.');
  const changed = new Fail(409, 'This proposal has changed since you opened it. Reload the page and read it again.'), seen = str(b.sent_at, 40);
  if (b.answer === 'declined') {
    if (!(await one(`UPDATE proposals SET status = 'declined', answered_at = now() WHERE id = $1 AND person_id = $2 AND status = 'sent' RETURNING id`, [id, me.id]))) throw changed;
    await tell(me, `${called(me)} said no to the proposal: ${o.title}`, 'A proposal was declined.', `${o.number}: ${o.title}`, admin(`#proposal/${id}`), true);
    return now();
  }
  const name = str(b.name, 100).replace(/\s+/g, ' ');
  if ((name.match(/\p{L}/gu) ?? []).length < 2) no('Type your full name to accept.');
  if (o.valid_until && o.valid_until < dayOf()) throw new Fail(409, 'This proposal has run out. Write to us and we will renew it.');
  if (Number.isNaN(Date.parse(seen)) || +new Date(seen) !== +new Date(o.sent_at)) throw changed;
  // Care agreed on the call (src/shared/careflow.ts): accepting a proposal with a plan includes the Care terms, so the box under them has to be ticked, for the very words they were shown.
  const terms = charged(o.care_plan) ? await newestCare() : undefined, shown = proposalShown(terms, o as Proposal, me.email);
  if (charged(o.care_plan) && !shown) throw new Fail(409, 'This proposal has to be looked at again. Write to us, and we will send it once more.');
  const careYes = shown ? proposalYes(shown, b, o.number, terms) : null;
  const careMeans = !o.care_plan ? 'Not part of this acceptance. The client chooses after launch.' : o.care_plan === 'none' ? "The first 30 days are included: building, delivering and fixes. Care isn't included after that; we hand everything over then, or at launch if that is later."
    : `The first 30 days are included: building, delivering and fixes. Then care is ${planPrice(o.care_plan, shown!.care)}${shown!.tax ? ' plus sales tax' : ''}, from the later of 30 days after this yes or launch, never before the site is live, until they cancel on their page.${shown!.promo ? ` ${promoText(shown!.promo, shown!.care, promoCard(shown!.promo, o.tax?.care ?? 0))}${shown!.tax ? ', plus sales tax' : ''}, counted from the first charge.` : ''} ${shown!.id ? `Agreed to with the Care terms, version ${shown!.id}, by ticking the box with this yes.` : 'Agreed to by ticking the box with this yes; no Care terms were published yet.'}`;
  const others = clientWays(waysNamed(await ways())); // Two prices always name the other ways (src/shared/pay.ts).
  // A proposal for several projects (src/shared/groups.ts) makes one project per group. The first gets the money, the steps it is named in or no other is, and the yes.
  const groups = groupsOf(o as Proposal), split = groups.length > 1, kinds = groups.map(kindOfGroup), letter = letterOf(o as Proposal), kind = split ? kinds[0] : kindOf(o as Proposal), t = sums(o as Proposal), cash = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0 }), after = monthly(o as Proposal, NO_CREDIT), pay = halves(o as Proposal), card = cardsOf(o as Proposal), costs = runs(o as Proposal, o.project_id ? (await one(`SELECT live_on::text FROM projects WHERE id = $1`, [o.project_id]))?.live_on : null);
  if (groups.length > MOST_GROUPS) throw new Fail(409, 'This proposal has to be looked at again. Write to us, and we will send it once more.'); // Saving refuses more; only a proposal changed in the database itself has them.
  const all = firstSteps(letter, USUAL(kind === 'app')), to = split ? stepGroups(all.map((x) => x.title), groups) : all.map(() => 0), sorted = (l: FirstStep[]) => l.map((x, i) => ({ ...x, sort: i + 1 })), own = sorted(all.filter((_, i) => !to[i]));
  // A project that no step names gets its parts as its steps, so its page always says what comes next.
  const more = groups.slice(1).map((g, k) => ({ g, steps: ((l) => (l.length ? l : g.items.filter((x) => !isDiscount(x)).map((x): FirstStep => ({ who: 'me', title: x.text, detail: x.detail, done: false, sort: 0 }))))(all.filter((_, i) => to[i] === k + 1)) }));
  const r = await one(`WITH n AS (
      SELECT COALESCE(o.project_id, (SELECT p.id FROM projects p WHERE p.person_id = o.person_id AND p.phase = 'planning' AND p.paid_with IS NULL AND NOT EXISTS (SELECT 1 FROM proposals x WHERE x.project_id = p.id AND x.status = 'accepted') ORDER BY p.id DESC LIMIT 1), nextval(pg_get_serial_sequence('projects', 'id'))) AS id
      FROM proposals o WHERE o.id = $1 AND o.person_id = $2 AND o.status = 'sent'),
    a AS (UPDATE proposals o SET status = 'accepted', accepted_name = $3, answered_at = now(), seen_at = COALESCE(o.seen_at, now()), project_id = n.id FROM n
      WHERE o.id = $1 AND o.person_id = $2 AND o.status = 'sent' AND o.sent_at = $4::timestamptz AND (o.valid_until IS NULL OR o.valid_until >= ${TODAY}) RETURNING o.*),
    kept AS (INSERT INTO acceptances (proposal_id, person_id, email, name, at, copy) SELECT a.id, a.person_id, $5, $3, a.answered_at, jsonb_build_object('number', 'G-' || (100 + a.id), 'title', a.title, 'intro', a.intro, 'items', a.items, 'one_time', a.one_time, 'monthly', a.monthly, 'deposit', a.deposit, 'credit_line', a.credit_line, 'line_free', a.line_free, 'needs', a.needs, 'steps', a.steps, 'without', a.without, 'after', a.after, 'monthly_means', $19::text, 'care_plan', a.care_plan, 'care_normal', a.care_normal, 'care_why', NULLIF(a.care_why, ''), 'care_promo', CASE WHEN a.care_plan = 'month' THEN a.care_promo END, 'weeks', a.weeks, 'valid_until', a.valid_until, 'sent_at', a.sent_at) || $8::jsonb || $12::jsonb FROM a RETURNING proposal_id),
    made AS (INSERT INTO projects (id, person_id, name, kind, summary, start_on, due_on, one_time, monthly, care, offer_group, care_size, care_plan, care_since, care_promo) SELECT a.project_id, a.person_id, left(COALESCE($16::text, a.title), 120), $6, $9, ${TODAY}, CASE WHEN a.weeks IS NOT NULL THEN ${TODAY} + a.weeks * 7 END, a.one_time, a.monthly, false, $16::text, CASE WHEN a.monthly > 0 THEN a.care_size END, a.care_plan, CASE WHEN a.care_plan IS NOT NULL THEN ${TODAY} END, CASE WHEN a.care_plan = 'month' THEN a.care_promo END FROM a WHERE NOT EXISTS (SELECT 1 FROM projects WHERE id = a.project_id) RETURNING id),
    -- The other groups: new projects of this client, without money of their own. They name the proposal that pays for them. Made from 'a', so only by the one yes that counts.
    sib AS (INSERT INTO projects (person_id, name, kind, summary, start_on, due_on, one_time, monthly, care, paid_with, offer_group) SELECT a.person_id, left(g.name, 120), g.kind, g.summary, ${TODAY}, CASE WHEN a.weeks IS NOT NULL THEN ${TODAY} + a.weeks * 7 END, 0, 0, false, a.id, g.name
      FROM a, jsonb_to_recordset($17::jsonb) AS g(name text, kind text, summary text, n int) ORDER BY g.n RETURNING id, offer_group),
    sibsteps AS (INSERT INTO steps (project_id, title, detail, who, sort, done_at) SELECT sib.id, s.title, s.detail, s.who, s.sort, CASE WHEN s.done THEN now() END FROM sib JOIN jsonb_to_recordset($18::jsonb) AS s(g text, title text, detail text, who text, sort int, done boolean) ON s.g = sib.offer_group RETURNING id),
    grown AS (UPDATE projects p SET offer_group = COALESCE($16::text, p.offer_group), one_time = CASE WHEN p.phase = 'planning' AND f.first THEN a.one_time ELSE p.one_time + a.one_time END, monthly = CASE WHEN a.monthly > 0 AND NOT p.care AND p.line_at IS NULL AND NOT EXISTS (SELECT 1 FROM payments y WHERE y.project_id = p.id AND y.monthly) THEN a.monthly ELSE p.monthly END, care_size = CASE WHEN a.monthly > 0 AND a.care_size IS NOT NULL AND NOT p.care AND p.line_at IS NULL AND NOT EXISTS (SELECT 1 FROM payments y WHERE y.project_id = p.id AND y.monthly) THEN a.care_size ELSE p.care_size END,
        care_plan = CASE WHEN a.care_plan IS NOT NULL AND NOT p.care AND p.line_at IS NULL AND NOT EXISTS (SELECT 1 FROM payments y WHERE y.project_id = p.id AND y.monthly) THEN a.care_plan ELSE p.care_plan END,
        care_since = CASE WHEN a.care_plan IS NOT NULL AND NOT p.care AND p.line_at IS NULL AND NOT EXISTS (SELECT 1 FROM payments y WHERE y.project_id = p.id AND y.monthly) THEN ${TODAY} ELSE p.care_since END,
        care_promo = CASE WHEN a.care_plan IS NOT NULL AND NOT p.care AND p.line_at IS NULL AND NOT EXISTS (SELECT 1 FROM payments y WHERE y.project_id = p.id AND y.monthly) THEN CASE WHEN a.care_plan = 'month' THEN a.care_promo END ELSE p.care_promo END,
        self_at = CASE WHEN a.care_plan IS NOT NULL AND NOT p.care AND p.line_at IS NULL AND NOT EXISTS (SELECT 1 FROM payments y WHERE y.project_id = p.id AND y.monthly) THEN NULL ELSE p.self_at END, start_on = COALESCE(p.start_on, ${TODAY}), due_on = COALESCE(p.due_on, CASE WHEN a.weeks IS NOT NULL THEN ${TODAY} + a.weeks * 7 END)
      FROM a, (SELECT NOT EXISTS (SELECT 1 FROM proposals x, n WHERE x.project_id = n.id AND x.status = 'accepted') AS first) f WHERE p.id = a.project_id AND p.person_id = $2 RETURNING p.id),
    todo AS (INSERT INTO steps (project_id, title, detail, who, sort, done_at) SELECT a.project_id, s.title, s.detail, s.who, s.sort + COALESCE((SELECT max(sort) FROM steps WHERE project_id = a.project_id), 0), CASE WHEN s.done THEN now() END FROM a, jsonb_to_recordset($7::jsonb) AS s(title text, detail text, who text, sort int, done boolean) WHERE NOT EXISTS (SELECT 1 FROM steps WHERE project_id = a.project_id AND done_at IS NULL) RETURNING id),
    x AS (SELECT CASE WHEN EXISTS (SELECT 1 FROM payments y, a WHERE y.project_id = a.project_id AND NOT y.monthly) THEN ': ' || left(a.title, 60) ELSE '' END AS more FROM a),
    owed AS (INSERT INTO payments (project_id, label, amount, due_on, open_days, tax_rate, tax_cents, dual) SELECT a.project_id, $10 || x.more, a.deposit, CASE WHEN NOT h.pay_soon THEN ${TODAY} + 7 END, CASE WHEN h.pay_soon THEN 7 END, $13::numeric, $14::int, a.card_pricing = 'dual' FROM a, x, people h WHERE h.id = a.person_id AND a.deposit > 0 RETURNING id),
    rest AS (INSERT INTO payments (project_id, label, amount, tax_rate, tax_cents, dual) SELECT a.project_id, $11 || x.more, a.one_time - a.deposit, $13::numeric, $15::int, a.card_pricing = 'dual' FROM a, x WHERE a.one_time > a.deposit RETURNING id),
    won AS (UPDATE people h SET stage = 'won', won_at = COALESCE(h.won_at, now()), ended_at = NULL FROM a WHERE h.id = a.person_id RETURNING h.id),
    -- Their yes to the Care terms, with the plan agreed on the call (careterms.ts, proposalYes): kept with the yes to the proposal, or not at all.
    yes AS (INSERT INTO care_consents (person_id, project_id, terms_id, via, email, name, copy) SELECT a.person_id, a.project_id, COALESCE(($20::jsonb->'terms'->>'id')::int, 0), 'proposal', $5, $3, $20::jsonb FROM a WHERE $20::jsonb IS NOT NULL RETURNING id)
    SELECT a.project_id::int FROM a`, [id, me.id, name, new Date(seen).toISOString(), me.email, kind, JSON.stringify(own), await agreedTo(b.agreement), letter.intro.replace(/^(hi|hello|dear)\b[^\n]*\n+/i, '').replace(/(Thank you for telling me about your project\. )?This is what I would (build|do)( for (you|it))?\./, '').trim().slice(0, 2000), pay.first, pay.second,
    JSON.stringify({ ...(o.tax ? { tax: { ...o.tax, once: t.tax, total: t.total } } : {}), ...(card ? { card_pricing: 'dual', by_card: card, card_means: twoPrices(`$${cash(card.total)} together`, `$${cash(t.total)} together`, others) } : { card_pricing: 'single' }), ...(costs?.all ? { others: `Other companies charge ${costs.all}.` } : {}), ...(split ? { projects: groups.map((g) => g.name), projects_mean: `One project for each. The payments are one set, on "${groups[0].name}".` } : {}), ...(after.care && careWords(o as Proposal, after.line) ? { care_means: careWords(o as Proposal, after.line) } : {}), line_means: o.credit_line ? `Part of the price.${after.care ? ` Leaving it out adds ${dollars(NO_CREDIT)} a month to care, only while on care.` : ''} Without care the site is theirs, line and all.` : o.line_free ? `Left out, as they asked, at no extra charge.${after.care ? ` All of the ${dollars(after.care)} a month is care.` : ''}` : after.line ? `Left out, as they asked: ${dollars(after.line)} a month of the care price, only while on care.` : !after.care ? 'Left out, as they asked, at no charge: without care the site is theirs.' : '' }), payRate(o as Proposal), t.cents.first, t.cents.rest,
    split ? groups[0].name : null, JSON.stringify(more.map(({ g }, n) => ({ name: g.name, kind: kinds[n + 1], summary: g.items.filter((x) => !isDiscount(x)).map((x) => (x.detail ? `${x.text}: ${x.detail}` : x.text)).join('\n').slice(0, 2000), n }))), JSON.stringify(more.flatMap(({ g, steps }) => sorted(steps).map((x) => ({ ...x, g: g.name })))), careMeans, careYes && JSON.stringify(careYes)]);
  if (!r) throw changed;
  const asked = await fromNeeds(r.project_id, letter.needs).catch((e: Error) => (console.error('access from needs:', e.message), 0)); // The invites asked for, on the access list at once (access.ts).
  await signedAfterYes(id); // The signed copy (signed.ts), written once from what the yes just stored.
  // Prepaid care of an earlier yes for this project that hasn't been paid (careflow.ts prepaidDue): this yes says what care is now, so it goes. One being paid this moment stays.
  const stale = await q(`SELECT y.id::int, y.paid_on IS NOT NULL AS paid, y.label FROM payments y JOIN projects p ON p.id = y.project_id WHERE y.project_id = $1 AND y.care_for IS NOT NULL AND y.care_for IS DISTINCT FROM p.care_since`, [r.project_id]);
  const kept: string[] = [];
  for (const y of stale) if (y.paid || !(await one(`DELETE FROM payments y WHERE y.id = $1 AND y.paid_on IS NULL AND y.stripe_pi IS NULL AND NOT EXISTS (SELECT 1 FROM checkouts c WHERE c.target = 'pay:' || y.id AND c.status = 'open') RETURNING id`, [y.id]))) kept.push(`"${y.label}"${y.paid ? ' (paid)' : ' (its card page is open)'}`);
  if (kept.length) await tell(me, `Prepaid care from an earlier yes: ${o.title}`, 'Please look at it.', `${o.number} was accepted for a project that still has ${kept.join(' and ')} from an earlier proposal. This yes says what care is now: refund it, count it toward the new care, or remove it.`, admin(`#project/${r.project_id}`), true);
  if (o.monthly) await beforePrice(r.project_id).catch((e: Error) => console.error('plan page:', e.message)); // A page opened before may ask for another price.
  await syncMoney(me.id);
  await tell(me, `${called(me)} accepted your proposal: ${o.title}`, 'You have a yes.', `${o.number}: ${o.title}\n$${cash(t.total)} once${t.tax ? `, $${cash(t.tax)} of it sales tax` : ''}${card ? `, or $${cash(card.total)} by card` : ''}\nAccepted by ${name}.${me.pay_soon ? '\nTheir payments open soon: nobody can pay by card until you open them on their page.' : ''}${charged(o.care_plan) ? `\n\nCare as agreed on the call: ${planPrice(o.care_plan, shown!.care)}${plusTax(o.care_plan === 'year' ? undefined : shown!.tax)}, from the later of ${named(inDays(30))} or launch, with the first charge a week after launch at the earliest.${shown!.promo ? ` Promotion: ${promoText(shown!.promo, shown!.care, promoCard(shown!.promo, o.tax?.care ?? 0))}${shown!.promo.kind === 'prepaid' ? '. The prepaid payment shows on their page once it is live, due on the first charge day' : ''}.` : ''} ${shown!.id ? `They agreed to the Care terms (version ${shown!.id}) with this yes.` : 'They ticked the box for it with this yes. No Care terms were published yet: publish them under Money, so care that starts later has them.'} They add their card on their page once it is live; nothing is charged before.` : o.care_plan === 'none' ? `\n\nNo care after the first 30 days, as agreed on the call: hand everything over on ${named(inDays(30))}, or at launch if that is later. Today shows it then.` : after.care ? `\n\nNothing monthly starts with this. After launch they choose on their page: run it themselves, or care for $${after.care.toLocaleString('en-US')}${plusTax(careTax(after.care, o.tax))} a month.` : ''}${after.line ? `\n\nThey asked to leave out the gerz.dev line. That is $${after.line} a month of the care price, only while on care. Without care it costs nothing.` : ''}${split ? `\n\nIt makes ${groups.length} projects: ${groups.map((g) => `"${g.name}"`).join(', ')}. The payments are on the first.` : ''}\n\nThe project${split ? 's are' : ' is'} set up with ${split ? 'their' : 'its'} steps${split ? ', and the first with the' : ' and'} payments.${o.deposit && !cards() && !me.pay_soon ? ` Tell them how to pay the ${pay.first.toLowerCase()}, $${cash(t.first)}.` : ''}`, admin(`#project/${r.project_id}`), true);
  await later(tellClient(me.email, acceptedLetter(me.name ?? '', { ...(o as Proposal), later: !!costs, soon: !!me.pay_soon, others, access: asked > 0, care: agreedSaid(o.care_plan, shown?.care ?? 0, shown?.promo, promoCard(shown?.promo, o.tax?.care ?? 0)) ?? undefined }, cards(), named(inDays(7)), await onlyOpen(r.project_id)), true), 4000);
  return now();
  async function now() { return one(`SELECT ${PROPOSAL} FROM proposals o WHERE o.id = $1 AND o.person_id = $2`, [id, me.id]); }
}
/**
 * A file, whole or in pieces, because Vercel takes 4.5 MB at once. `key` is the browser's name for this upload: after a lost connection it sends the same again, and nothing is kept or told twice.
 * The pieces come one after the other and wait in file_parts. The last one turns them into a file. All but the last are exactly PIECE long, so the first bytes can be looked at and nobody says a wrong size.
 * What doesn't fit is refused before it is written: room in the database that was written to comes back only later, even if nothing stays.
 */
async function upload(me: Me, id: number, b: Row) {
  (await one(`SELECT 1 FROM projects WHERE id = $1 AND person_id = $2`, [id, me.id])) ?? missing();
  const key = /^[\w-]{16,64}$/.test(b.key ?? '') ? String(b.key) : null, count = (v: unknown, most: number) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= most ? (v as number) : no('That file could not be read. Try again.'));
  const of = key && b.of !== undefined ? Math.max(1, count(b.of, Math.ceil(LARGEST / PIECE))) : 1, n = of > 1 ? count(b.n, of - 1) : 0, f = given(b, !n), big = f.data.length, kept = () => one(`SELECT ${FILE} FROM project_files f WHERE f.project_id = $1 AND f.key = $2`, [id, key]);
  if (n < of - 1 && big !== PIECE) no('That file could not be read. Try again.');
  if (program(f.name, n ? null : f.data)) throw new Fail(415, `${f.name.length > 60 ? 'That file' : f.name} is a program, and we can't take those. Pictures, texts, PDFs and films are fine.`);
  const was = key ? await kept() : undefined; if (was) return was;
  if (!n) {
    await pace(me, 'file', IN_AN_HOUR, IN_A_DAY);
    if ((await full()).percent >= NO_ROOM) {
      if ((await tally('room:files', 86_400)) === 1) await tell(me, `${called(me)} couldn't send a file`, 'The database is nearly full.', `So the site takes no files any more, and it asked them to send it by email. Words still arrive.\n\nMove Neon to its paid plan, and it works again.`, admin(`#project/${id}`), true);
      throw new Fail(507, "We can't take files here right now, and we know about it. Please send it to alex@gerz.dev.");
    }
  }
  const saved = await inTurn(me, async () => {
    const old = key ? await kept() : undefined; if (old) return { f: old, fresh: false };
    const used = (await one(`SELECT ((SELECT COALESCE(sum(size), 0) FROM project_files WHERE project_id = $1 AND "by" = 'client') + (SELECT COALESCE(sum(octet_length(data)), 0) FROM file_parts WHERE project_id = $1 AND NOT (key = COALESCE($2, '') AND n = $3)))::int AS n`, [id, key, n]))!.n;
    if (used + big > PROJECT) throw new Fail(413, 'This project has all the files it can hold. Send us a link in a message instead.');
    if (of === 1) return { f: await saveFile(id, f, 'client', key), fresh: true };
    const before = (await one(`SELECT count(*)::int AS n FROM file_parts WHERE project_id = $1 AND key = $2 AND n < $3`, [id, key, n]))!.n, large = n * PIECE + big > LARGEST;
    if (before < n || large) { if (before) await q(`DELETE FROM file_parts WHERE project_id = $1 AND key = $2`, [id, key]); return large ? { big: true as const } : { again: true as const }; }
    await q(`INSERT INTO file_parts (project_id, key, n, data) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`, [id, key, n, f.data]);
    if (n < of - 1) return { f: null, fresh: false };
    const type = given({ ...b, data: (await one(`SELECT encode(substring(data FROM 1 FOR 32), 'base64') AS b64 FROM file_parts WHERE project_id = $1 AND key = $2 AND n = 0`, [id, key]))!.b64 }).type;
    const made = (await one(`INSERT INTO project_files AS f (project_id, name, type, size, "by", data, key) SELECT $1, $3, $4, sum(octet_length(x.data)), 'client', string_agg(x.data, ''::bytea ORDER BY x.n), $2 FROM file_parts x WHERE x.project_id = $1 AND x.key = $2 AND x.n <= $5 RETURNING ${FILE}`, [id, key, f.name, type, n]))!;
    await q(`DELETE FROM file_parts WHERE project_id = $1 AND key = $2`, [id, key]);
    return { f: made, fresh: true };
  });
  if ('again' in saved) throw new Fail(409, "A part of that file is missing. Try again, and it starts from the beginning.");
  if ('big' in saved) throw new Fail(413, 'That file is larger than 25 MB. Send us a link in a message instead.');
  if (!saved.f) return { next: n + 1 };
  if (!saved.fresh) return saved.f;
  const file = saved.f, step = await forStep(me, b.step);
  if (step) await q(`UPDATE project_files SET step_id = $2 WHERE id = $1`, [file.id, step]);
  // One email for a handful of files. Pictures that belong to a request come with the request, and what belongs to a step with the step.
  if (!step && b.with !== 'request' && b.with !== 'checkin' && !(await one(`SELECT 1 FROM project_files WHERE project_id = $1 AND "by" = 'client' AND step_id IS NULL AND id <> $2 AND created_at > now() - interval '30 minutes'`, [id, file.id]))) await tell(me, `${called(me)} sent you a file: ${file.name}`, 'A client sent something.', `${file.name}\n\nIf more arrive in the next half hour, you find them in the project.`, admin(`#project/${id}`));
  return file;
}

/**
 * admin/as/<person>/...: Alex sees a client's portal as they do, read only (src/admin/AsClient.tsx). The owner was checked in app.ts.
 * The same reading as the client's own routes, with the person from the address instead of a session: no client session or cookie is made, nothing is marked as seen or read,
 * nothing is sent, and every write is refused, whatever its path. Only what is theirs: every query below names that person, like the routes for a client.
 */
export async function asClient(req: Request, person: number, path: string): Promise<Response> {
  if (req.method !== 'GET') throw new Fail(403, READ_ONLY);
  const [a, b, more] = path.split('/'), id = idOf(b);
  const me = (await one(`SELECT h.id::int, h.email, h.name, h.company, h.read_message::int AS read, h.pay_soon, CASE WHEN NOT h.pay_soon AND h.pay_opened_at > now() - interval '14 days' THEN h.pay_opened_at END AS opened FROM people h WHERE h.id = $1`, [person])) as Me | undefined;
  if (a === 'care-terms' && me) { const [, kind, n, extra] = path.split('/'); return extra === undefined && idOf(n) ? json(await careShown({ ...me, email: me.email ?? '' }, kind, idOf(n))) : missing(); }
  if (a === 'checkins' && me) return inputDocsAs(me.id, path.slice(9)); // Their check-ins, read only; a draft too, as Alex's preview (inputdocs.ts).
  if (!me || more !== undefined) return missing();
  me.email ??= ''; // Somebody who only wrote on WhatsApp or Instagram can't sign in, but Alex can still see what their page would show.
  if (a === 'home' && !b) return json(await withCare(await withAgreement(await withCards(await home(me, true), true))), 200, { 'cache-control': 'no-store' });
  if (a === 'files' && id) return projectFile(req, (await one(`SELECT ${WHOLE} FROM project_files f JOIN projects p ON p.id = f.project_id WHERE f.id = $1 AND p.person_id = $2 AND ${SHARED}`, [id, me.id])) ?? missing());
  if (a === 'agreement' && id) return json((await agreement(id)) ?? missing());
  if (a === 'access' && !b) return json(await accessPortal(me, false, null, undefined, undefined));
  if (a === 'secretbox' && !b) return json(await secretPortal(me, false, null, undefined)); // What they sent and whether the box is ready; never anything sealed.
  if (a === 'receipt' && id) return (await portalCards(req, me, path, {})) ?? missing(); // Stripe's receipt of their own payment, only looked up.
  return missing(); // A card page, or how one stands: those belong to the client's own visit.
}

/** Every route under portal/. */
export async function portal(req: Request, path: string): Promise<Response> {
  const [a, b, c, more] = path.split('/'), post = req.method === 'POST', id = idOf(b);
  ownOrigin(req);
  if (post && path === 'code') return sendCode(req, await readJson(req, 2000));
  if (post && path === 'sign-in') return signIn(req, await readJson(req, 2000));
  if (post && path === 'sign-out') return signOut(req, await readJson(req, 2000).catch(() => ({})));
  const me = await requireClient(req);
  if (a === 'checkins') return inputDocsPortal(req, me, path.slice(9)); // Their check-ins (inputdocs.ts), with their pictures under checkins/<id>/images/<name>.
  if (more !== undefined) return missing();
  if (a === 'access') return json(await accessPortal(me, post, post ? await readJson(req, 2000) : null, b, c));
  if (a === 'push' && !c) return json(await clientPush(me.id, b ?? '', post, post ? await readJson(req, 4000) : {}, new URL(req.url))); // Notifications on their own devices.
  if (a === 'secretbox') return json(await secretPortal(me, post, post ? await readJson(req, 16_000) : null, b)); // "Send us a login", sealed in their browser (secretbox.ts).
  if (!post) {
    // One cookie per answer: a renewed session first, and a lasting token that is missing comes with the next one.
    if (path === 'home') { const kept = await keepClient(req); return json(await withCare(await withAgreement(await withCards(await home(me)))), 200, kept ? { 'set-cookie': kept } : await remember(req, 'gerz-portal', String(me.id))); }
    if (a === 'care-terms' && idOf(c)) return json(await careShown(me, b, idOf(c)));
    if (a === 'files' && id && !c) return projectFile(req, (await one(`SELECT ${WHOLE} FROM project_files f JOIN projects p ON p.id = f.project_id WHERE f.id = $1 AND p.person_id = $2 AND ${SHARED}`, [id, me.id])) ?? missing());
    if (a === 'agreement' && id && !c) return json((await agreement(id)) ?? missing());
    if (a === 'signed' && id && !c) return json(await signedCopy(id, me.id), 200, { 'x-robots-tag': 'noindex, nofollow' });
    return (await portalCards(req, me, path, {})) ?? missing();
  }
  const body = await readJson(req, a === 'projects' && c === 'files' ? MAX_BODY : 50_000);
  if (path === 'messages') return json(await message(me, body));
  if (path === 'messages/read') return json(await seen(me, null, idOf(String(body.id ?? ''))));
  if (path === 'requests') return json(await ask(me, body));
  if (!id) return missing();
  if (a === 'requests' && c === 'read') return json(await seen(me, id, idOf(String(body.id ?? ''))));
  if (a === 'requests' && c === 'note') return json(await note(me, id, body));
  if (a === 'requests' && c === 'answer') return json(await answerUpdate(me, id, body));
  if (a === 'requests' && c === 'change') return json(await changeAgain(me, id, body));
  if (a === 'steps' && c === 'done') return json(await stepDone(me, id));
  if (a === 'deliverables' && !c) return json(await judge(me, id, body));
  if (a === 'proposals' && !c) return json(await answerProposal(me, id, body));
  if (a === 'projects' && c === 'files') return json(await upload(me, id, body));
  if (a === 'projects' && c === 'review') return json(await leaveReview(me, id, body));
  return (await portalCards(req, me, path, body)) ?? missing();
}
