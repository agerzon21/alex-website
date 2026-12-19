import { ACCOUNTS, appName, howTo, SECRET_REFUSED, secretIn, SERVICES, serviceOf, settled, stateOf, TEMPLATES, type AccessLine, type AccessPage, type Accounts, type AdminLine, type ClientAccess, type Service } from '../src/shared/access.js';
import { one, q, tx, type Row } from './db.js';
import { later } from './later.js';
import { alert } from './letters.js';
import { tellAlex } from './mail.js';
import { dayOf } from './next.js';
import { idOf, isDay, no } from './shapes.js';
import { Fail, isEmail, limit, str, tally } from './util.js';

/**
 * The access list of a project: which invites we asked the client for, which arrived, and which were given back at the handoff.
 * Each line is an invite, never a password or a key: every text Alex saves is checked (`secretIn`), and the client can only say "I sent the invite".
 * Alex edits everything here through admin/access/... (behind requireOwner and our own origin, app.ts). The client reads their own lines through portal/access (portal.ts),
 * where every query names the signed-in person next to the id from the browser, so somebody else's line is simply not found.
 */
const COLS = `l.id::int, l.project_id::int, l.service, l.name, l.role, l.note, l.step, l.why, l.asked_on::text, l.sent_on::text, l.got_on::text, l.removed_on::text`;
const KEYS = SERVICES.map((s) => s.key) as string[], LOST = "That isn't here. Reload the page to see what is new.";
const GITHUB = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;

/** A text Alex typed, refused when it looks like a password or a key. */
function clean(v: unknown, max: number): string {
  // The whole of what came, before it is cut to size: half a key is still a key.
  const s = str(v, max), what = secretIn(typeof v === 'string' ? v.slice(0, 20_000) : '');
  if (what) throw new Fail(400, SECRET_REFUSED(what), { secret: true });
  return s;
}
const serviceIn = (v: unknown): Service => (KEYS.includes(v as string) ? (v as Service) : no('Choose a service from the list.'));
const dayIn = (v: unknown, may: boolean) => {
  if (v == null || v === '') return may ? null : no('That date is needed.');
  if (!isDay(v)) no('That date could not be read.');
  if (v > dayOf()) no("A date on the access list can't be in the future.");
  return v;
};

export async function accounts(): Promise<Accounts> {
  const v = (await one(`SELECT value FROM settings WHERE key = 'access_accounts'`))?.value ?? {};
  return Object.fromEntries(Object.entries(ACCOUNTS).map(([k, d]) => [k, typeof v[k] === 'string' ? v[k] : d])) as unknown as Accounts;
}
async function saveAccounts(b: Row) {
  const now = await accounts(), next = { ...now };
  if ('email' in b) { const e = str(b.email, 254).toLowerCase(); if (!isEmail(e)) no('Give the email address that clients invite.'); next.email = e; }
  if ('github' in b) { const g = str(b.github, 40).replace(/^@/, ''); if (g && !GITHUB.test(g)) no('A GitHub name has letters, digits and single dashes, up to 39.'); next.github = g; }
  for (const k of ['apple', 'google'] as const) if (k in b) { const e = str(b[k], 254).toLowerCase(); if (e && !isEmail(e)) no(`The ${k === 'apple' ? 'Apple' : 'Google'} account has to be an email address, or empty for ${next.email}.`); next[k] = e; }
  await q(`INSERT INTO settings VALUES ('access_accounts', $1::jsonb) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [JSON.stringify(next)]);
  return { accounts: next };
}

const steps = (l: Row, a: Accounts, project: string) => (l.step.trim() ? l.step.split(/\n+/).map((s: string) => s.trim()).filter(Boolean) : howTo(l.service, a, project));
const forAdmin = (l: Row, a: Accounts, project: string): AdminLine => { const { project_id: _, ...x } = l; return { ...x, state: stateOf(l as any), how: steps(l, a, project) } as AdminLine; };
const forClient = (l: Row, a: Accounts, project: string): AccessLine => { const { project_id: _, note: _n, step: _s, ...x } = l; return { ...x, state: stateOf(l as any), how: steps(l, a, project) } as AccessLine; };
const lines = (project: number) => q(`SELECT ${COLS} FROM access_lines l WHERE l.project_id = $1 ORDER BY l.sort, l.id`, [project]);
/** One change to a project's list at a time: the handoff, Undo, a new line and an edit wait for each other, so a handoff never stands on a line that was just opened again. */
const locked = <T>(project: number, work: () => Promise<T>) => tx(async () => { await q(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`access:${project}`]); return work(); });
/** A handoff only stands while every line is still given back or explained. Called inside `locked`. */
const recheck = (project: number) => q(`DELETE FROM access_handoffs WHERE project_id = $1 AND EXISTS (SELECT 1 FROM access_lines WHERE project_id = $1 AND removed_on IS NULL AND btrim(why) = '')`, [project]);

async function page(p: Row): Promise<AccessPage> {
  const [list, a, h] = await Promise.all([lines(p.id), accounts(), one(`SELECT done_on::text, checklist FROM access_handoffs WHERE project_id = $1`, [p.id])]);
  return { lines: list.map((l) => forAdmin(l, a, appName(p as { name: string }))), accounts: a, handoff: (h as AccessPage['handoff']) ?? null, open: list.filter((l) => !settled(l as any)).length, phase: p.phase, name: appName(p as { name: string }), app_name: p.app_name ?? '' };
}

/** One line, or a whole template. A template adds only the services that aren't on the list yet, also when pressed twice at once. */
async function add(p: Row, b: Row) {
  const today = dayOf();
  await locked(p.id, async () => {
    const had = new Set((await q(`SELECT service FROM access_lines WHERE project_id = $1`, [p.id])).map((r) => r.service)), next = async () => Number((await one(`SELECT COALESCE(max(sort), 0)::int + 1 AS n FROM access_lines WHERE project_id = $1`, [p.id]))!.n);
    const put = async (service: Service, name: string, role: string, note = '', step = '') => q(`INSERT INTO access_lines (project_id, service, name, role, note, step, asked_on, sort) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`, [p.id, service, name, role, note, step, today, await next()]);
    if (b.template !== undefined) {
      const t = TEMPLATES.find((x) => x.key === b.template) ?? no('There is no such template.');
      for (const s of t.services) if (s === 'other' ? !had.has('other') : !had.has(s) && !(s === 'host' && ['netlify', 'vercel'].some((h) => had.has(h)))) { const d = serviceOf(s); await put(s, d.name, d.role); }
    } else {
      const service = serviceIn(b.service), d = serviceOf(service), name = clean(b.name, 80) || d.name, role = clean(b.role, 160) || d.role;
      await put(service, name, role, clean(b.note, 1000), clean(b.step, 2000));
    }
    await recheck(p.id);
  });
}

/** Which services a line of "What we need from you" asks an invite for. Only a line that asks for one ("add us", "invite us", a role) counts, so "Pay Google Play's $25" adds nothing. */
const ASKED: [Service, RegExp][] = [['github', /\bgithub\b/i], ['netlify', /\bnetlify\b/i], ['vercel', /\bvercel\b/i], ['apple', /\bapp store connect\b|\bapple developer\b/i], ['google', /\b(google )?play console\b|\bgoogle play\b/i], ['expo', /\bexpo\b/i]];
// A role counts only as one we are given ("as Developer"): "the $25 developer fee" and "your old developer's GitHub" ask for nothing.
const INVITE = /\b(invite[sd]?|inviting|add (us|me|our)|share\b.{0,40}\bwith us|collaborators?|members?|access|app manager|as (an? )?(developer|admin|member))\b/i;
const LOGIN = /\b(test|demo|review(er)?) (login|log-in|logins|account|user|sign-in|credentials)\b|\b(login|log-in|account|sign-in|credentials|login details)\b.{0,24}\b(store |app )?review(ers?)?\b/i;
/**
 * After a yes: the access list begins with the invites the proposal asked for under "What we need from you", so the client gets the steps for each at once
 * and Alex doesn't have to fill the list by hand (the walk after G-101, December 18, 2026). A service already on the list isn't added again. The line it came from is Alex's note.
 */
export async function fromNeeds(project: number, needs: string[]): Promise<number> {
  const want: { service: Service; note: string }[] = [];
  for (const n of needs) {
    const note = secretIn(n) ? '' : str(n, 1000), add = (service: Service) => { if (!want.some((w) => w.service === service)) want.push({ service, note }); };
    if (LOGIN.test(n)) add('login');
    const rest = n.replace(LOGIN, ' '); // "Invite us to GitHub, and a test login for the reviewers" asks for both.
    if (INVITE.test(rest)) for (const [service, re] of ASKED) if (re.test(rest)) add(service);
  }
  if (!want.length) return 0;
  let made = 0;
  await locked(project, async () => {
    const had = new Set((await q(`SELECT service FROM access_lines WHERE project_id = $1`, [project])).map((r) => r.service));
    for (const w of want) {
      if (had.has(w.service)) continue;
      const d = serviceOf(w.service);
      await q(`INSERT INTO access_lines (project_id, service, name, role, note, asked_on, sort) VALUES ($1,$2,$3,$4,$5,$6,(SELECT COALESCE(max(sort), 0)::int + 1 FROM access_lines WHERE project_id = $1))`, [project, w.service, d.name, d.role, w.note, dayOf()]);
      made++;
    }
    await recheck(project);
  });
  return made;
}

/** Alex moves a line on (Got it, Removed) or back, fixes a date, or changes its words. The dates that come after the new state go. */
async function edit(p: Row, id: number, b: Row) { await locked(p.id, () => change(p, id, b)); }
async function change(p: Row, id: number, b: Row) {
  const l = (await one(`SELECT ${COLS} FROM access_lines l WHERE l.id = $1 AND l.project_id = $2`, [id, p.id])) ?? (() => { throw new Fail(404, 'That line is gone. Reload the page.'); })();
  const set: Row = {}, today = dayOf();
  if ('state' in b) {
    const s = ['asked', 'sent', 'got', 'removed'].includes(b.state) ? b.state : no('Choose asked, sent, got or removed.');
    set.sent_on = s === 'asked' ? null : s === 'sent' ? l.sent_on ?? today : l.sent_on;
    set.got_on = s === 'got' ? l.got_on ?? today : s === 'removed' ? l.got_on : null;
    set.removed_on = s === 'removed' ? l.removed_on ?? today : null;
  }
  for (const k of ['asked_on', 'sent_on', 'got_on', 'removed_on']) if (k in b) set[k] = dayIn(b[k], k !== 'asked_on');
  if ('service' in b) set.service = serviceIn(b.service);
  if ('name' in b) set.name = clean(b.name, 80) || no('Give it a name.');
  if ('role' in b) set.role = clean(b.role, 160);
  if ('note' in b) set.note = clean(b.note, 1000);
  if ('step' in b) set.step = clean(b.step, 2000);
  // A reason is words: only dots or an invisible character explain nothing.
  if ('why' in b) { const why = clean(b.why, 300); set.why = /[\p{L}\p{N}]/u.test(why) ? why : ''; }
  const keys = Object.keys(set);
  if (keys.length) await q(`UPDATE access_lines SET ${keys.map((k, i) => `${k} = $${i + 2}`).join(', ')} WHERE id = $1`, [id, ...keys.map((k) => set[k])]);
  await recheck(p.id);
}

const long = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
/** The checklist that goes into the handoff: every line, given back or with the reason it stays. */
export function checklist(project: string, list: Row[], on: string) {
  return [`Access handed back: ${project}, ${long(on)}`, '',
    ...list.map((l) => `${l.removed_on ? '[x]' : '[ ]'} ${l.name}${l.role ? ` (${l.role})` : ''}: ${l.removed_on ? `removed ${long(l.removed_on)}` : `stays. ${l.why.trim()}`}`)].join('\n');
}
async function handoff(p: Row, b: Row) {
  if (b.undo === true) { await q(`DELETE FROM access_handoffs WHERE project_id = $1`, [p.id]); return; }
  await locked(p.id, async () => {
    const list = await lines(p.id), open = list.filter((l) => !settled(l as any));
    if (!list.length) no('There is nothing on the access list of this project.');
    if (open.length) throw new Fail(409, `Not removed yet, and no reason why it stays: ${open.map((l) => l.name).join(', ')}. Mark each one Removed, or say why it stays.`, { open: open.map((l) => l.id) });
    const on = dayOf();
    await q(`INSERT INTO access_handoffs (project_id, done_on, checklist) VALUES ($1, $2, $3) ON CONFLICT (project_id) DO UPDATE SET done_on = EXCLUDED.done_on, checklist = EXCLUDED.checklist, created_at = now()`, [p.id, on, checklist(p.name, list, on)]);
  });
}

/** admin/access/...: `accounts`; `<project>` (GET; POST adds a line or a template); `<project>/handoff`; `<project>/lines/<line>`; `<project>/lines/<line>/remove`. The owner was checked before. */
export async function accessAdmin(path: string, post: boolean, b: Row): Promise<unknown> {
  const [x, y, z, w, more] = path.split('/');
  if (x === 'accounts' && y === undefined) return post ? saveAccounts(b) : { accounts: await accounts() };
  const pid = idOf(x), line = idOf(z);
  if (!pid || more !== undefined || (y !== undefined && !post)) throw new Fail(404, 'Not found.');
  const p = (await one(`SELECT id::int, name, kind, phase, app_name FROM projects WHERE id = $1`, [pid])) ?? (() => { throw new Fail(404, 'That project is gone.'); })();
  if (y === undefined) { if (post) await add(p, b); return page(p); }
  if (y === 'handoff' && z === undefined) { await handoff(p, b); return page(p); }
  if (y === 'lines' && line && w === undefined) { await edit(p, line, b); return page(p); }
  if (y === 'lines' && line && w === 'remove') { await locked(pid, async () => { if (!(await one(`DELETE FROM access_lines WHERE id = $1 AND project_id = $2 RETURNING 1`, [line, pid]))) throw new Fail(404, 'That line is gone. Reload the page.'); }); return page(p); }
  throw new Fail(404, 'Not found.');
}

/* ---------- The client's side ---------- */
interface Me { id: number; email: string; name: string | null; company: string | null }
async function mine(person: number): Promise<ClientAccess> {
  const [ps, ls, a] = await Promise.all([
    q(`SELECT p.id::int, p.name, p.kind, p.app_name, h.done_on::text, h.checklist FROM projects p LEFT JOIN access_handoffs h ON h.project_id = p.id WHERE p.person_id = $1 AND EXISTS (SELECT 1 FROM access_lines WHERE project_id = p.id) ORDER BY (p.phase = 'ended'), p.id DESC`, [person]),
    q(`SELECT ${COLS} FROM access_lines l JOIN projects p ON p.id = l.project_id WHERE p.person_id = $1 ORDER BY l.sort, l.id`, [person]),
    accounts(),
  ]);
  return { projects: ps.map((p) => ({ id: p.id, name: p.name, kind: p.kind, handoff: p.done_on ? { done_on: p.done_on, checklist: p.checklist } : null, lines: ls.filter((l) => l.project_id === p.id).map((l) => forClient(l, a, appName(p as { name: string }))) })) };
}
/** "I sent the invite", or taken back. Only for a line of their own that Alex hasn't confirmed yet. Alex hears about it once. */
async function sent(me: Me, id: number, b: Row) {
  if (typeof b.sent !== 'boolean') no('Say whether you sent it.');
  try { await limit(`portal:access:${me.id}`, 60, 3600); } catch (e) { throw e instanceof Fail ? new Fail(429, 'That was a lot in a short time. Wait an hour, or write to us at alex@gerz.dev.') : e; }
  const l = (await one(`SELECT l.id::int, l.service, l.name, l.role, l.sent_on::text, l.got_on::text, l.removed_on::text, p.id::int AS project, p.name AS project_name, EXISTS (SELECT 1 FROM access_handoffs h WHERE h.project_id = p.id) AS done FROM access_lines l JOIN projects p ON p.id = l.project_id WHERE l.id = $1 AND p.person_id = $2`, [id, me.id])) ?? (() => { throw new Fail(404, LOST); })();
  if (l.got_on || l.removed_on || l.done) throw new Fail(409, l.removed_on || l.done ? 'That access was already given back.' : 'We already have this one. Nothing more to do.');
  // Only the tap that really marks it sent tells Alex, also when two arrive at once.
  const fresh = b.sent ? !!(await one(`UPDATE access_lines SET sent_on = $2::date WHERE id = $1 AND sent_on IS NULL AND got_on IS NULL AND removed_on IS NULL RETURNING 1`, [id, dayOf()])) : (await q(`UPDATE access_lines SET sent_on = NULL WHERE id = $1 AND got_on IS NULL AND removed_on IS NULL`, [id]), false);
  // Sent, not sent, sent again: Alex hears about a line once a day, however often it is tapped.
  if (fresh && (await tally(`access:told:${id}`, 86_400)) === 1) {
    const who = me.name || me.company || me.email;
    const link = l.service === 'login';
    await later(tellAlex(alert({ subject: `${link ? 'Login sent' : 'Invite sent'}: ${l.name}, from ${who}`, title: link ? 'A client sent the test login.' : 'A client sent an invite.', name: `${who}, ${l.project_name}`, email: me.email, text: link ? `${who} says the test login for ${l.name} is in the login box. Open it on Today with your passphrase, keep it in your own Bitwarden, then press Got it on the access list.` : `${who} says the invite for ${l.name}${l.role ? ` (${l.role})` : ''} is on its way. Accept it, then press Got it on the access list.`, url: `https://www.gerz.dev/admin#project/${l.project}` }), me.email, 'clients', me.id), 4000);
  }
  return mine(me.id);
}
/** portal/access (GET) and portal/access/<line>/sent (POST). The person comes from requireClient in portal.ts; the origin was checked there too. */
export async function accessPortal(me: Me, post: boolean, b: Row | null, line: string | undefined, what: string | undefined): Promise<unknown> {
  if (!post && line === undefined) return mine(me.id);
  const id = idOf(line);
  if (post && id && what === 'sent') return sent(me, id, b ?? {});
  throw new Fail(404, LOST);
}
