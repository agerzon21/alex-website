import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { one, q, tx, type Row } from './db.js';
import { Fail, limit, str, tally, who } from './util.js';

/**
 * Read-only keys for an agent of Alex's, such as the Claude session that coordinates the work, so it can look at live numbers without Alex's screen.
 * Made and switched off in the admin (Assistant page, "Agent access"), behind requireOwner and our own origin like every admin route. A key is shown once; only its SHA-256 is kept.
 * Used as `Authorization: Bearer <key>` on GET admin/... (app.ts). Then:
 *  - anything but GET is refused before any handler runs, and so is every page that isn't in READS below;
 *  - the page runs inside a transaction that Postgres holds to reading (db.ts readOnly), and what would change something in passing is left out (readingOnly);
 *  - no cookie is set or read, and no origin is asked for: the key is the credential, and no browser sends it by itself;
 *  - at most 120 calls a minute per key, and every call is written down without the key (agent_key_uses).
 * A key never opens the portal, a client's page, payments or these settings: app.ts refuses one outside admin/, and admin/agent-keys isn't in READS.
 */
const PREFIX = 'gzk_', MOST = 3, PER_MINUTE = 120, LOCK = 7_103_202_613;
const digest = (key: string) => createHash('sha256').update(key).digest();

/**
 * The pages a key may read, after admin/, and why each is safe. Exact, so a sub-page that writes, asks OpenAI or starts work can never come along by accident.
 * Left out on purpose: me (renews the cookie), every POST, threads' brief and draft and aside (OpenAI), people/:id/mind, suggest and prep (OpenAI), projects/:id/brief, files and the zip (whole files),
 * messages/:id/view (an email's HTML, which can load pictures), as/:id (a client's portal), knowledge and helper, push, watch, access, backup, connections and integrations (they ask other services), agent-keys.
 */
export const READS: [RegExp, string][] = [
  [/^today$/, 'Today: what waits, the next eight days, news, what is owed and the filing dates. The worker sweep that opening Today starts is left out.'],
  [/^people$/, 'Clients and leads, with ?stage= and ?find=. Only SELECTs.'],
  [/^people\/[1-9]\d{0,8}$/, "One person's page: facts, projects, proposals, requests, events, payments, conversations, visit. Only SELECTs."],
  [/^people\/[1-9]\d{0,8}\/timeline$/, 'Everything with one person in time order. Only SELECTs.'],
  [/^projects$/, 'All projects. Only SELECTs.'],
  [/^projects\/[1-9]\d{0,8}$/, "One project's page: steps, deliverables, file names, requests, payments, proposals, events. Only SELECTs."],
  [/^proposals$/, 'All proposals. Only SELECTs.'],
  [/^proposals\/[1-9]\d{0,8}$/, 'One proposal. Only SELECTs.'],
  [/^requests$/, "Clients' change requests, with ?status=. The worker sweep that opening Requests starts is left out."],
  [/^requests\/[1-9]\d{0,8}$/, 'One request with its notes. Only SELECTs.'],
  [/^events$/, 'The calendar, with ?from= and ?to=. Only SELECTs.'],
  [/^money$/, 'Money for a month (?month=) and what is owed now. Only SELECTs.'],
  [/^money\/year$/, 'Money for a year (?year=). Only SELECTs.'],
  [/^costs$/, 'What running the site costs, month by month. Only SELECTs.'],
  [/^stats$/, 'Visitors and ads for ?days=. Marking test visits, which Alex\'s Visitors page does first, is left out.'],
  [/^stats\/now$/, 'Who is on the site now. Only SELECTs.'],
  [/^stats\/visits$/, 'Recent visits. Marking test visits is left out.'],
  [/^threads$/, 'The inbox list, with ?folder=, ?find=, ?from=. Never Unrelated (folder=junk), also not in ?find=: sign-in codes and password resets of other services land there. Asking Resend about deliveries, fetching WhatsApp and Instagram, sorting with OpenAI and resetting the Spam count are left out.'],
  [/^threads\/[1-9]\d{0,8}$/, 'One conversation, not one in Unrelated. It is not marked read, Resend is not asked, no sample is offered and WhatsApp and Instagram are not asked.'],
];

/** The key in an `Authorization: Bearer` header, or null when there is none. */
export function bearer(req: Request): string | null {
  const m = /^Bearer[ \t]+(\S+)[ \t]*$/i.exec(req.headers.get('authorization') ?? '');
  return m ? m[1] : null;
}
/** Looks like one of ours. app.ts refuses such a header anywhere outside admin/. */
export const agentShaped = (req: Request) => bearer(req)?.startsWith(PREFIX) ?? false;

/** The key's number when it is switched on. Every key that is on is compared, in constant time and always all of them, so neither the answer nor its speed tells how close a guess was. */
async function keyOf(key: string): Promise<number | null> {
  const want = digest(key), rows = await q(`SELECT id::int, hash FROM agent_keys WHERE revoked_at IS NULL`);
  let found: number | null = null;
  for (const r of rows) { const have = Buffer.from(String(r.hash), 'hex'); if (have.length === want.length && timingSafeEqual(have, want) && found === null) found = r.id; }
  return found;
}

/**
 * Lets an agent's call in, or throws. `path` is after admin/. Refused: a key that isn't on (401, and after 30 wrong ones from one address in ten minutes 429),
 * more than 120 calls a minute (429), anything but GET (403), and a page that isn't in READS (403). Every call with a good key is written down, refused ones too.
 */
export async function letAgentIn(req: Request, path: string, url: URL): Promise<number> {
  const id = await keyOf(bearer(req) ?? '');
  if (id === null) {
    if ((await tally(`agent-wrong:${who(req)}`, 600)) > 30) throw new Fail(429, 'Too many tries. Wait a little and try again.');
    throw new Fail(401, "This key doesn't work. It may have been switched off.");
  }
  await limit(`agent:${id}`, PER_MINUTE, 60);
  const reads = req.method === 'GET' && READS.some(([r]) => r.test(path)), shown = new URLSearchParams(url.search); shown.delete('path'); // On Vercel the page comes as ?path= too.
  await q(`INSERT INTO agent_key_uses (key_id, method, path, allowed) VALUES ($1, $2, $3, $4)`, [id, req.method.slice(0, 10), `${path}${shown.size ? `?${shown}` : ''}`.slice(0, 300), reads]);
  await q(`UPDATE agent_keys SET last_used_at = now() WHERE id = $1`, [id]);
  if (Math.random() < 0.02) await q(`DELETE FROM agent_key_uses WHERE at < now() - interval '90 days'`);
  if (req.method !== 'GET') throw new Fail(403, 'An agent key only reads. Anything else needs Alex in the admin.');
  if (!reads) throw new Fail(403, "An agent key can't open this page.");
  return id;
}

/**
 * Agents' pages one after the other in this instance, at most four waiting. Each holds one of the pool's three connections for as long as it runs (db.ts readOnly),
 * so a key that asks for many pages at once, or a stolen one, still leaves two for Alex's admin and for clients.
 */
let line: Promise<unknown> = Promise.resolve(), waiting = 0; // waiting: the one that runs too.
export async function inTurn<T>(work: () => Promise<T>): Promise<T> {
  if (waiting >= 5) throw new Fail(429, 'An agent key reads one page at a time. Wait a moment and try again.');
  waiting++;
  const mine = line.then(work);
  line = mine.catch(() => {});
  try { return await mine; } finally { waiting--; }
}

/* ---------- The admin: admin/agent-keys ---------- */
async function list() {
  const keys = await q(`SELECT k.id::int, k.label, k.created_at, k.last_used_at, k.revoked_at, (SELECT count(*) FROM agent_key_uses u WHERE u.key_id = k.id AND u.at > now() - interval '1 day')::int AS today
    FROM agent_keys k WHERE k.revoked_at IS NULL OR k.revoked_at > now() - interval '30 days' ORDER BY k.revoked_at IS NOT NULL, k.id DESC LIMIT 20`);
  return { keys, most: MOST };
}
/**
 * GET: the keys, without anything of the key itself. POST: a new key, which this answer shows once and nothing ever shows again. POST :id/off: switches one off for good.
 * Only Alex: app.ts calls it after requireOwner, which also asks for our own origin on a POST. An agent key never gets here, because it isn't in READS.
 */
export async function agentKeysAdmin(id: number, what: string | undefined, post: boolean, b: Row) {
  if (!post) { if (id || what) throw new Fail(404, 'Not found.'); return list(); }
  if (id && what === 'off') {
    const r = await one(`UPDATE agent_keys SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL RETURNING id`, [id]);
    if (!r && !(await one(`SELECT 1 FROM agent_keys WHERE id = $1`, [id]))) throw new Fail(404, 'That key is gone.');
    return list();
  }
  if (id || what) throw new Fail(404, 'Not found.');
  const key = `${PREFIX}${randomBytes(32).toString('base64url')}`, label = str(b.label, 60).replace(/[^\p{L}\p{N} .,'()-]/gu, '') || 'Agent';
  // One at a time, so two presses at once can't make a fourth.
  await tx(async () => {
    await q(`SELECT pg_advisory_xact_lock(${LOCK})`);
    if ((await one(`SELECT count(*)::int AS n FROM agent_keys WHERE revoked_at IS NULL`))!.n >= MOST) throw new Fail(409, `${MOST} keys are on already. Switch one off first.`);
    await q(`INSERT INTO agent_keys (hash, label) VALUES ($1, $2)`, [digest(key).toString('hex'), label]);
  });
  return { ...(await list()), key };
}
/** Sign out everywhere (auth.ts) switches every key off too: it is the button for a lost or shared device. */
export const switchAllOff = () => q(`UPDATE agent_keys SET revoked_at = now() WHERE revoked_at IS NULL`);
