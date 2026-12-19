import { createPublicKey } from 'node:crypto';
import { secretIn } from '../src/shared/access.js';
import { KEPT_DAYS, labelOf, LIMITS, MOST_ROUNDS, PAD, ROUNDS, SEALED, type ClientBox, type Locked, type Sent } from '../src/shared/secretbox.js';
import { one, q, tx, type Row } from './db.js';
import { later } from './later.js';
import { alert } from './letters.js';
import { tellAlex } from './mail.js';
import { idOf, no } from './shapes.js';
import { Fail, limit, tally } from './util.js';

/**
 * "Send us a login": a client sends a login that can't come as an invite (a test account for the store reviewers, an old host). Invites stay the way for everything else.
 * The login is sealed in the client's browser for Alex's public key (src/shared/secretbox.ts), so this server only ever holds sealed text it can't open:
 * no passphrase, no private key and no login ever arrive here. Alex opens it once in the admin, in the browser, and from that moment it is gone from the database.
 * Unread, it goes after KEPT_DAYS (`sweep`, from the daily check and before every reading).
 *
 * The client's routes come from portal.ts after requireClient and our own origin, and every query names their person next to the project from the browser.
 * Alex's come from app.ts after requireOwner. The sealed text and the sealed key are only served by POST admin/secretbox/<id>/open and GET admin/secretbox/key,
 * which no agent key may read (agentkeys.ts READS), and nothing else reads these tables: not Today, not a person's page, not the assistant, not the backup, not a log.
 * What it is for (`label`) is the only thing in plain words, so it is checked like any text a client sends, and only it reaches an email or a notification.
 */
const LOST = "That isn't here. Reload the page to see what is new.", MOST_WAITING = 20;
const STATE = `CASE WHEN s.secret IS NOT NULL THEN 'waiting' WHEN s.opened_at IS NOT NULL THEN 'opened' WHEN s.gone_why = 'renewed' THEN 'renewed' ELSE 'expired' END`;
interface Me { id: number; email: string; name: string | null; company: string | null }

/** Unread logins past their days lose their sealed text; old rows go entirely. Before every reading too, so a day the daily check missed changes nothing. */
export async function sweep() {
  await q(`UPDATE secret_box SET secret = NULL, gone_at = now(), gone_why = 'expired' WHERE secret IS NOT NULL AND created_at < now() - $1 * interval '1 day'`, [KEPT_DAYS]);
  await q(`DELETE FROM secret_box WHERE created_at < now() - interval '180 days'`);
}
const current = () => one(`SELECT id::int, public_key, wrapped_secret AS wrapped, salt, iv, rounds, created_at, changed_at FROM secret_box_keys WHERE replaced_at IS NULL ORDER BY id DESC LIMIT 1`);

/* ---------- Base64 of a given size ---------- */
const B64 = /^[A-Za-z0-9+/]+={0,2}$/;
function bytes(v: unknown, least: number, most = least): Buffer {
  if (typeof v !== 'string' || v.length > Math.ceil(most / 3) * 4 || !B64.test(v)) no("That didn't arrive whole. Reload the page and try again.");
  const b = Buffer.from(v as string, 'base64');
  if (b.length < least || b.length > most || b.toString('base64') !== v) no("That didn't arrive whole. Reload the page and try again.");
  return b;
}
/** A label as the client's page wrote it. Never changed here: it is sealed in, so a changed one wouldn't open. */
function labelIn(v: unknown): string {
  const s = typeof v === 'string' ? v : '';
  if (!labelOf(s)) no("Say what it's for, for example: App Store test account.");
  if (s !== labelOf(s) || s.length > LIMITS.label) no(`Keep "What it's for" to one line of up to ${LIMITS.label} characters.`);
  const what = secretIn(s);
  if (what) throw new Fail(400, `That looks like ${what}. Put it in "Password or secret" below, never in "What it's for".`, { secret: true });
  return s;
}

/* ---------- The client's side: portal/secretbox ---------- */
async function mine(me: Me): Promise<ClientBox> {
  await sweep();
  const k = await current(), sent = await q(`SELECT s.id::int, s.project_id::int, s.label, ${STATE} AS state, s.created_at, s.opened_at FROM secret_box s JOIN projects p ON p.id = s.project_id WHERE p.person_id = $1 AND s.created_at > now() - interval '30 days' ORDER BY s.id DESC LIMIT 30`, [me.id]);
  return { box: k ? { id: k.id, public_key: k.public_key } : null, sent: sent as Sent[] };
}
/** One sealed login from the client's page. Sending the same again (the same `key`) gives back what is there. */
async function send(me: Me, b: Row): Promise<ClientBox> {
  try { await limit(`portal:secretbox:${me.id}`, 60, 3600); await limit(`portal:secretbox-day:${me.id}`, 200, 86_400); }
  catch (e) { throw e instanceof Fail ? new Fail(429, 'That was a lot in a short time. Wait an hour, or write to us at alex@gerz.dev.') : e; }
  const label = labelIn(b.label), key = /^[\w-]{16,64}$/.test(b.key ?? '') ? String(b.key) : no('Reload the page and try again.');
  const e = bytes(b.e, 65), ct = bytes(b.ct, PAD + 16, SEALED + 16);
  bytes(b.iv, 12);
  if (e[0] !== 4) no("That didn't arrive whole. Reload the page and try again.");
  if ((ct.length - 16) % PAD) no("That didn't arrive whole. Reload the page and try again.");
  const project = (await one(`SELECT p.id::int, p.name FROM projects p WHERE p.id = $1 AND p.person_id = $2`, [idOf(String(b.project_id ?? '')), me.id])) ?? (() => { throw new Fail(404, LOST); })();
  const fresh = await tx(async () => {
    await q(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`secretbox:${me.id}`]);
    // Never beside a Start over (`setUp`), which holds this lock alone: a login sealed for the old key would stay "waiting" and never open.
    await q(`SELECT pg_advisory_xact_lock_shared(hashtext('secretbox:key'))`);
    if (await one(`SELECT 1 FROM secret_box WHERE project_id = $1 AND send_key = $2`, [project.id, key])) return false;
    // Sealed for a key that is no longer ours: the page reads the new one and seals again (SendLogin.tsx).
    const k = await one(`SELECT id::int FROM secret_box_keys WHERE replaced_at IS NULL ORDER BY id DESC LIMIT 1`);
    if (!k) throw new Fail(409, "Our login box isn't ready yet. Please write to us in Messages, and we'll find another way.", { box: false });
    if (k.id !== Number(b.key_id)) throw new Fail(409, 'Our login box was renewed. Press Send once more.', { renewed: true });
    if ((await one(`SELECT count(*)::int AS n FROM secret_box WHERE project_id = $1 AND secret IS NOT NULL`, [project.id]))!.n >= MOST_WAITING) throw new Fail(409, `${MOST_WAITING} logins are already waiting for Alex. Please wait until Alex has opened them.`);
    await q(`INSERT INTO secret_box (project_id, key_id, label, secret, send_key) VALUES ($1,$2,$3,$4,$5)`, [project.id, k.id, label, JSON.stringify({ v: 1, e: b.e, iv: b.iv, ct: b.ct }), key]);
    return true;
  });
  // What it is for and who sent it, never more. One email in a quarter of an hour, however many they send.
  if (fresh && (await tally(`secretbox:told:${me.id}`, 900)) === 1) {
    const who = me.name || me.company || me.email;
    await later(tellAlex(alert({ subject: `A login arrived: ${label}, from ${who}`, title: 'A client sent a login.', name: `${who}, ${project.name}`, email: me.email, text: `${who} sent a login for: ${label}\n\nOpen it in the admin with your passphrase. It shows once, then it's deleted. Unopened, it deletes itself after ${KEPT_DAYS} days.`, url: 'https://www.gerz.dev/admin#today' }), me.email, 'clients', me.id), 4000);
  }
  return mine(me);
}
/** portal/secretbox: GET what they sent and Alex's public key; POST one sealed login. Also Alex's read-only look at their page (portal.ts asClient), with GET only. */
export async function secretPortal(me: Me, post: boolean, b: Row | null, more: string | undefined): Promise<ClientBox> {
  if (more !== undefined) throw new Fail(404, LOST);
  return post ? send(me, b ?? {}) : mine(me);
}

/* ---------- Alex's side: admin/secretbox ---------- */
/** A key pair from Alex's browser: the public half must be a P-256 key, the rest only of the right sizes. The passphrase never comes. */
function lockedIn(b: Row): Locked {
  const spki = bytes(b.public_key, 60, 200);
  try { const k = createPublicKey({ key: spki, format: 'der', type: 'spki' }); if (k.asymmetricKeyType !== 'ec' || k.asymmetricKeyDetails?.namedCurve !== 'prime256v1') throw new Error(); }
  catch { no("That key couldn't be read. Try again in another browser."); }
  bytes(b.wrapped, 100, 400); bytes(b.salt, 16); bytes(b.iv, 12);
  if (!Number.isInteger(b.rounds) || b.rounds < ROUNDS || b.rounds > MOST_ROUNDS) no('Reload the page and try again.');
  return { public_key: b.public_key, wrapped: b.wrapped, salt: b.salt, iv: b.iv, rounds: b.rounds };
}
/** Set up, a new passphrase for the same key, or starting over with a new key. Starting over: what waits for the old key can't be opened any more, so it goes, and its senders see "Send it again". */
async function setUp(b: Row) {
  await limit('secretbox:setup', 20, 3600);
  const l = lockedIn(b);
  await tx(async () => {
    await q(`SELECT pg_advisory_xact_lock(hashtext('secretbox:key'))`);
    const k = await current();
    if (b.mode === 'new') {
      if (k) throw new Fail(409, 'The login box is set up already. Reload the page.');
    } else if (b.mode === 'change') {
      if (!k || k.id !== b.id || k.public_key !== l.public_key) throw new Fail(409, 'The login box changed meanwhile. Reload the page.');
      await q(`UPDATE secret_box_keys SET wrapped_secret = $2, salt = $3, iv = $4, rounds = $5, changed_at = now() WHERE id = $1`, [k.id, l.wrapped, l.salt, l.iv, l.rounds]);
      return;
    } else if (b.mode === 'fresh') {
      if (!k || k.id !== b.id) throw new Fail(409, 'The login box changed meanwhile. Reload the page.');
      await q(`UPDATE secret_box_keys SET replaced_at = now(), wrapped_secret = '' WHERE id = $1`, [k.id]);
      await q(`UPDATE secret_box SET secret = NULL, gone_at = now(), gone_why = 'renewed' WHERE key_id = $1 AND secret IS NOT NULL`, [k.id]);
    } else no('Reload the page and try again.');
    await q(`INSERT INTO secret_box_keys (public_key, wrapped_secret, salt, iv, rounds) VALUES ($1,$2,$3,$4,$5)`, [l.public_key, l.wrapped, l.salt, l.iv, l.rounds]);
  });
  await told(b.mode);
  return overview(null);
}
/** Alex hears of every change to the key, also on a day the emails are used up: one Alex didn't make means somebody else has the admin. */
async function told(mode: string) {
  const what = mode === 'new' ? 'The login box was set up' : mode === 'change' ? 'The passphrase of the login box was changed' : 'The login box was started over with a new key';
  await later(tellAlex(alert({ subject: what, title: `${what}.`, name: 'Your admin', email: '', text: `${what} just now, in your admin.\n\nIf that wasn't you, somebody else is signed in to your admin: press Sign out everywhere on the Assistant page, then start the login box over with a new passphrase.`, url: 'https://www.gerz.dev/admin#assistant' }), undefined, 'always'), 4000);
}
/** What waits, for Today; or everything of one client, for their page. Names and labels only, never the sealed text. */
async function overview(person: number | null) {
  await sweep();
  const k = await current();
  const list = await q(`SELECT s.id::int, s.project_id::int, s.key_id::int, s.label, ${STATE} AS state, s.created_at, s.opened_at, s.saved_at, p.name AS project, h.id::int AS person, COALESCE(NULLIF(h.name, ''), NULLIF(h.company, ''), h.email, 'A client') AS who
    FROM secret_box s JOIN projects p ON p.id = s.project_id JOIN people h ON h.id = p.person_id WHERE ${person ? 'h.id = $1' : 's.secret IS NOT NULL OR s.opened_at > now() - interval \'1 day\''} ORDER BY s.id DESC LIMIT 50`, person ? [person] : []);
  return { box: k ? { id: k.id, created_at: k.created_at, changed_at: k.changed_at, waiting: (await one(`SELECT count(*)::int AS n FROM secret_box WHERE key_id = $1 AND secret IS NOT NULL`, [k.id]))!.n } : null, list };
}
/** Opening: the sealed text comes once, and in the same moment it is gone from the database. A second try finds nothing. */
async function open(id: number) {
  await sweep();
  return tx(async () => {
    const s = await one(`SELECT id::int, project_id::int, key_id::int, label, secret, opened_at, gone_why FROM secret_box WHERE id = $1 FOR UPDATE`, [id]);
    if (!s) throw new Fail(404, 'That login is gone. Reload the page.');
    if (!s.secret) throw new Fail(410, s.opened_at ? "It was opened already, and it showed only once. If you still need it, ask them to send it again." : s.gone_why === 'renewed' ? 'It was sealed for your old passphrase, so it was deleted. Ask them to send it again.' : `Nobody opened it within ${KEPT_DAYS} days, so it deleted itself. Ask them to send it again.`);
    await q(`UPDATE secret_box SET secret = NULL, opened_at = now() WHERE id = $1`, [id]);
    const sealed = JSON.parse(s.secret);
    return { id: s.id, project_id: s.project_id, key_id: s.key_id, label: s.label, sealed: { e: sealed.e, iv: sealed.iv, ct: sealed.ct } };
  });
}
/** admin/secretbox[?person=], admin/secretbox/key, and POST admin/secretbox/setup, admin/secretbox/<id>/open, admin/secretbox/<id>/saved. Only Alex: app.ts calls it after requireOwner. */
export async function secretAdmin(path: string, post: boolean, b: Row, url: URL): Promise<unknown> {
  const [x, y, more] = path.split('/'), id = idOf(x);
  if (more !== undefined) throw new Fail(404, 'Not found.');
  if (!post && !x) return overview(idOf(url.searchParams.get('person') ?? '') || null);
  if (!post && x === 'key' && !y) { const k = await current(); if (!k) throw new Fail(404, 'Set up the login box first.'); return { id: k.id, public_key: k.public_key, wrapped: k.wrapped, salt: k.salt, iv: k.iv, rounds: k.rounds }; }
  if (post && x === 'setup' && !y) return setUp(b);
  if (post && id && y === 'open') return open(id);
  if (post && id && y === 'saved') { await q(`UPDATE secret_box SET saved_at = COALESCE(saved_at, now()) WHERE id = $1 AND opened_at IS NOT NULL`, [id]); return { ok: true }; }
  throw new Fail(404, 'Not found.');
}
