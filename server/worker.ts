import { createHmac } from 'node:crypto';
import { SILENT_AFTER, type Report, type Work } from '../src/shared/worker.js';
import { personOf } from './assistant.js';
import { one, q, type Row } from './db.js';
import { later } from './later.js';
import { alert, liveLetter } from './letters.js';
import { MailFail, tellAlex } from './mail.js';
import { sendTo } from './reach.js';
import { Fail, json, same, str } from './util.js';

/**
 * Changes that clients ask for, made by an agent, published by Alex. This is the side of gerz.dev: it starts runs in the private repository gerz-worker,
 * listens to its signed reports, and tells the client once a change is live. Without all four keys it does nothing at all.
 *
 * Every start is one row in worker_runs with a number of its own (`attempt`), and every row is ended once: by a report, or by an hour of silence.
 * So a message that arrives twice, late or in the wrong order finds nothing left to change. A row to publish is only ever made from a commit Alex approved,
 * and the worker publishes that commit or nothing. This file can't touch a client's site: it only asks, and the worker checks again.
 */
const env = (k: string) => process.env[k]?.trim() ?? '';
const REPO = () => env('WORKER_REPO'), API = () => env('WORKER_GITHUB_URL') || 'https://api.github.com';
export const workerOn = () => /^[\w.-]+\/[\w.-]+$/.test(REPO()) && !!env('WORKER_TOKEN') && env('WORKER_JOB_SECRET').length >= 32 && env('WORKER_REPORT_SECRET').length >= 32 && env('WORKER_JOB_SECRET') !== env('WORKER_REPORT_SECRET');

const COMMIT = /^[0-9a-f]{40}$/, PREVIEW = /^https:\/\/[a-z0-9][a-z0-9-]*\.vercel\.app\/?$/;
/** At most this many previews a day for everybody together, and tries per request. Each one costs money. */
const A_DAY = 30, TRIES = 12;
const mac = (secret: string, to: string, at: string, body: string) => createHmac('sha256', secret).update(`${to}.${at}.${body}`).digest('hex');
/** Text from outside, without what nobody can see. */
const clean = (v: unknown, max: number) => str(typeof v === 'string' ? v.replace(/(?![\n\t])[\p{Cc}\p{Cf}]/gu, '') : '', max);
const runUrl = (v: unknown) => { const s = str(v, 300), start = `https://github.com/${REPO()}/actions/runs/`; return s.startsWith(start) && /^\d+$/.test(s.slice(start.length)) ? s : null; };

/* ---------- What is known ---------- */
const RUN = `w.id::int, w.request_id::int, w.project_id::int, w.attempt, w.kind, w.state, w.plan, w.commit, w.base, w.head, w.url, w.why, w.started_at, w.sent_at, w.ended_at`;
const openRun = (id: number) => one(`SELECT ${RUN} FROM worker_runs w WHERE w.request_id = $1 AND w.state = 'open'`, [id]);
/** The newest run that changed what is live in a project. `head` is what it left there. */
const MOVED = (project: string) => `(SELECT m.* FROM worker_runs m WHERE m.project_id = ${project} AND m.head IS NOT NULL ORDER BY m.ended_at DESC, m.id DESC LIMIT 1)`;
/** The preview that is shown right now, if the worker made it: what it was built on, and whether something else went live since. */
const prepared = (id: number) => one(`SELECT r.status, r.commit, r.approved_at, b.base, b.base IS NOT NULL AND m.id IS NOT NULL AND m.ended_at > b.started_at AND m.head <> b.base AND m.commit IS DISTINCT FROM r.commit AS stale,
    EXISTS (SELECT 1 FROM worker_runs w WHERE w.project_id = r.project_id AND w.state = 'open' AND w.kind <> 'request') AS busy
  FROM requests r LEFT JOIN LATERAL (SELECT base, started_at FROM worker_runs WHERE request_id = r.id AND kind = 'request' AND state = 'done' AND commit = r.commit ORDER BY attempt DESC LIMIT 1) b ON true
  LEFT JOIN LATERAL ${MOVED('r.project_id')} m ON true WHERE r.id = $1`, [id]);

async function work(id: number): Promise<Work> {
  const off: Work = { on: false, now: null, since: null, url: null, problem: null, can: { start: false, undo: null }, stale: false };
  if (!workerOn()) return off;
  const r = await one(`SELECT status, level, project_id FROM requests WHERE id = $1`, [id]);
  if (!r) throw new Fail(404, 'That request is gone.');
  const [last, p, m] = await Promise.all([one(`SELECT ${RUN} FROM worker_runs w WHERE w.request_id = $1 ORDER BY w.attempt DESC LIMIT 1`, [id]), prepared(id), one(`SELECT m.* FROM ${MOVED('$1::bigint')} m`, [r.project_id])]);
  const busy = last?.state === 'open', undo = !busy && !p?.busy && m && Number(m.request_id) === id && m.kind === 'publish' ? m.commit : null;
  return {
    on: true, now: busy ? last!.kind : null, since: busy ? last!.started_at : null, url: last?.url ?? null, problem: last && ['failed', 'silent'].includes(last.state) && !['live', 'answered', 'declined'].includes(r.status) ? last.why : null,
    can: { start: !busy && !undo && ['new', 'working', 'ready'].includes(r.status) && !(r.status === 'ready' && r.approved_at) && r.level !== 'flagged', undo }, stale: !!p?.stale && r.status === 'ready',
  };
}

/* ---------- Starting ---------- */
/** Sends one run to GitHub. A repeat is harmless: it has the same number, and only the first report about a number counts. Gives a reason if GitHub certainly didn't take it. */
async function send(w: Row): Promise<string | null> {
  const r = (await one(`SELECT title, body FROM requests WHERE id = $1`, [w.request_id]))!, about = { request: w.request_id, attempt: w.attempt, project: w.project_id };
  const body = JSON.stringify(w.kind === 'request' ? { ...about, title: clean(r.title, 200), body: clean(r.body, 4000), plan: w.plan ?? '' } : { ...about, commit: w.commit, base: w.base });
  let sure = '';
  for (let i = 0; i < 3; i++) {
    if (i) await new Promise((ok) => setTimeout(ok, 700 * i));
    const at = String(Math.floor(Date.now() / 1000)), inputs = { job: body, at, signature: mac(env('WORKER_JOB_SECRET'), `worker/${w.kind}`, at, body), ...(w.kind === 'request' ? {} : { what: w.kind }) };
    const a = await fetch(`${API()}/repos/${REPO()}/actions/workflows/${w.kind === 'request' ? 'request' : 'publish'}.yml/dispatches`, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8000), headers: { authorization: `Bearer ${env('WORKER_TOKEN')}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2026-03-10', 'content-type': 'application/json', 'user-agent': 'gerz.dev' }, body: JSON.stringify({ ref: 'main', inputs }),
    }).catch(() => null);
    if (a?.ok) { const b: any = await a.json().catch(() => ({})); await q(`UPDATE worker_runs SET sent_at = now(), url = COALESCE(url, $2) WHERE id = $1`, [w.id, runUrl(b?.html_url)]); return null; }
    if (a && a.status >= 400 && a.status < 500 && a.status !== 429) { sure = a.status === 401 || a.status === 403 ? "GitHub didn't accept the key. It may have run out." : `GitHub said no (${a.status}).`; break; }
  }
  return sure || null;
}
/** Sends it, or ends it at once when GitHub said no. No answer at all: it may have arrived, so it stays open until a report or the silence ends it. */
async function launch(w: Row, told: string) {
  const no = await send(w);
  if (!no) return;
  await failed(w, 'failed', no, {});
  throw new Fail(502, `${no} ${told}`);
}
const taken = (e: any): never => { if (e?.code === '23505') throw new Fail(409, 'This is already under way.'); throw e; };
/** Hands a request to the assistant, or asks for a new preview. Whatever was approved before is void. */
async function start(id: number, b: Row, auto = false) {
  if (await openRun(id)) throw new Fail(409, 'This is already under way.');
  const r = await one(`SELECT status, level, plan, body, (SELECT w.plan FROM worker_runs w WHERE w.request_id = r.id AND w.kind = 'request' ORDER BY w.attempt DESC LIMIT 1) AS before,
    (SELECT count(*) FROM worker_runs WHERE request_id = r.id AND kind = 'request')::int AS tries, (SELECT count(*) FROM worker_runs WHERE kind = 'request' AND started_at > now() - interval '1 day')::int AS today FROM requests r WHERE r.id = $1`, [id]);
  if (!r) throw new Fail(404, 'That request is gone.');
  if (r.level === 'flagged') throw new Fail(409, 'This one is marked as risky, so the assistant may not touch it.');
  if (r.body.length > 4000) throw new Fail(409, 'This is too long for the assistant. Please do it yourself.');
  if (r.tries >= TRIES) throw new Fail(409, 'The assistant tried this often enough. Please do it yourself.');
  if (r.today >= A_DAY) throw new Fail(429, 'The assistant reached its limit for today. Try again tomorrow.');
  // For a request that isn't simple, the plan on file is a question for Alex, not an instruction.
  const plan = clean(b.plan, 2000) || r.before || (r.level === 'simple' ? clean(r.plan, 2000) : '');
  const w = await one(`WITH r AS (UPDATE requests SET status = 'working', commit = NULL, preview_url = NULL, changes = NULL, approved_at = NULL, approved_commit = NULL, done_at = NULL, updated_at = now()
      WHERE id = $1 AND status IN ('new','working','ready') AND level IS DISTINCT FROM 'flagged' AND ($3::boolean = false OR (status = 'new' AND level = 'simple')) RETURNING id, project_id)
    INSERT INTO worker_runs AS w (request_id, project_id, attempt, kind, plan) SELECT r.id, r.project_id, 1 + COALESCE((SELECT max(attempt) FROM worker_runs WHERE request_id = r.id), 0), 'request', $2 FROM r RETURNING ${RUN}`, [id, plan, auto]).catch(taken);
  if (!w) throw new Fail(409, 'This request is already finished.');
  await launch(w, 'Nothing was started.');
}
/** After the assistant has judged a new request. Only with WORKER_AUTO=on, and only for simple ones; until then Alex starts each by hand. */
export async function autoStart(id: number) {
  if (!workerOn() || env('WORKER_AUTO') !== 'on') return;
  const r = await one(`SELECT status, level FROM requests WHERE id = $1`, [id]);
  if (r?.status === 'new' && r.level === 'simple') await start(id, {}, true).catch((e) => console.error('worker not started:', e.message));
}
/**
 * Wraps Alex's approval (platform.ts): the same approval as before, and then exactly that commit is sent off to be published.
 * A preview that wasn't made by the worker is only approved, as before.
 */
export async function publishing<T>(id: number, seen: unknown, approve: () => Promise<T>): Promise<T | void> {
  const p = workerOn() ? await prepared(id) : undefined;
  if (!p?.base) return approve();
  if (p.busy) throw new Fail(409, 'A change to this site is going live right now. Try again in a few minutes.');
  if (p.stale) throw new Fail(409, 'Something else went live since this preview was made. Prepare it again.');
  // Approved, but the connection broke before it was sent off: go on from there.
  if (!(p.status === 'ready' && p.approved_at && p.commit === seen)) await approve();
  const w = await one(`INSERT INTO worker_runs AS w (request_id, project_id, attempt, kind, commit, base)
    SELECT r.id, r.project_id, 1 + (SELECT max(attempt) FROM worker_runs WHERE request_id = r.id), 'publish', r.commit, b.base FROM requests r
      JOIN LATERAL (SELECT base FROM worker_runs WHERE request_id = r.id AND kind = 'request' AND state = 'done' AND commit = r.commit ORDER BY attempt DESC LIMIT 1) b ON true
    WHERE r.id = $1 AND r.status = 'ready' AND r.approved_at IS NOT NULL AND r.approved_commit = r.commit AND r.commit = $2 RETURNING ${RUN}`, [id, str(seen, 100)]).catch(taken);
  if (!w) throw new Fail(409, 'This changed since you looked at it.');
  await launch(w, 'Nothing was published. Try again.');
}
/** Puts the files back as they were before. Only for the newest change of a project; the worker checks that once more. */
async function undo(id: number, commit: string) {
  const w = await one(`INSERT INTO worker_runs AS w (request_id, project_id, attempt, kind, commit, base)
    SELECT r.id, r.project_id, 1 + (SELECT max(attempt) FROM worker_runs WHERE request_id = r.id), 'undo', m.commit, m.base FROM requests r JOIN LATERAL ${MOVED('r.project_id')} m ON true
    WHERE r.id = $1 AND m.request_id = r.id AND m.kind = 'publish' AND m.commit = $2 AND NOT EXISTS (SELECT 1 FROM worker_runs x WHERE x.project_id = r.project_id AND x.state = 'open' AND x.kind <> 'request') RETURNING ${RUN}`, [id, commit]).catch(taken);
  if (!w) throw new Fail(409, 'This can no longer be undone with one click. Something newer is live, or it was undone already.');
  await launch(w, 'Nothing was undone. Try again.');
}

/* ---------- Ending ---------- */
/**
 * Ends one run, and changes its request in the same statement, so neither can happen without the other. `from` are the states it may still be in.
 * Gives the run, with `did`: whether the request changed too. Gives nothing if that run was over already.
 */
async function end(w: Row, from: string[], to: { state: string; why?: string | null; head?: string | null; url?: string | null; commit?: string; base?: string; tell?: boolean; note?: string }, set = '', where = 'false', params: unknown[] = []) {
  return one(`WITH old AS (SELECT * FROM worker_runs WHERE request_id = $1 AND attempt = $2 AND kind = $3 AND state = ANY($4::text[]) FOR UPDATE),
    r AS (UPDATE requests r SET ${set ? `${set}, ` : ''}updated_at = now() FROM old WHERE r.id = old.request_id AND (${where}) RETURNING r.id, r."by"),
    n AS (INSERT INTO request_notes (request_id, who, text, visible) SELECT old.request_id, 'system', $12::text, false FROM old WHERE $12::text IS NOT NULL)
    UPDATE worker_runs w SET state = $5, why = $6::text, head = COALESCE($7::text, w.head), url = COALESCE($8::text, w.url), commit = COALESCE(w.commit, $9::text), base = COALESCE(w.base, $10::text), ended_at = now(),
      tell = CASE WHEN $11::boolean AND EXISTS (SELECT 1 FROM r WHERE "by" = 'client') THEN 'due' END
    FROM old WHERE w.id = old.id RETURNING ${RUN}, EXISTS (SELECT 1 FROM r) AS did`, [w.request_id, w.attempt, w.kind, from, to.state, to.why ?? null, to.head ?? null, to.url ?? null, to.commit ?? null, to.base ?? null, to.tell ?? false, to.note ?? null, ...params]);
}
/** The request still waits for this very run: it is being worked on, or the run was given up as silent and nothing happened since. */
const MINE = `(old.state = 'open' AND r.status = 'working') OR (old.state = 'silent' AND r.status = 'new' AND old.attempt = (SELECT max(attempt) FROM worker_runs WHERE request_id = r.id))`;
const CLEAR = `commit = NULL, preview_url = NULL, changes = NULL, approved_at = NULL, approved_commit = NULL`;
/** A run that didn't work out. The request goes back to where Alex can decide again; what is live stays as it is. */
async function failed(w: Row, state: 'failed' | 'silent', why: string, o: { code?: string | null; head?: string | null; url?: string | null; level?: string }) {
  const to = { state, why, head: o.head, url: o.url, note: why };
  if (w.kind === 'request') return o.level ? end(w, ['open', 'silent'], to, `status = 'new', ${CLEAR}, level = $13, reason = $14`, MINE, [o.level, why]) : end(w, ['open'], to, `status = 'new', ${CLEAR}`, `r.status = 'working'`);
  if (w.kind === 'undo') return end(w, ['open'], to);
  // This preview can never be published: something newer is live, or it isn't what the checker saw.
  if (['base', 'commit', 'check'].includes(o.code ?? '') && !o.head) return end(w, ['open'], to, `status = 'new', ${CLEAR}${o.code === 'base' ? '' : `, level = 'flagged', reason = $13`}`, `r.status = 'ready' AND r.commit = old.commit${o.code === 'base' ? '' : ' AND $13::text IS NOT NULL'}`, o.code === 'base' ? [] : [why]);
  return end(w, ['open'], to, `approved_at = NULL, approved_commit = NULL`, `r.status = 'ready' AND r.commit = old.commit`);
}

/** Reads a report, or refuses it. What is missing or odd in it turns it into a failure, never into a success. */
function read(text: string, req: Request): Report {
  const at = req.headers.get('x-gerz-time') ?? '', got = req.headers.get('x-gerz-signature') ?? '';
  if (!/^\d{1,12}$/.test(at) || !same(got, mac(env('WORKER_REPORT_SECRET'), 'gerz.dev', at, text)) || Math.abs(Date.now() / 1000 - Number(at)) > 300) throw new Fail(401, 'This report is not signed, or too old.');
  let b: Row; try { b = JSON.parse(text); } catch { throw new Fail(400, 'This report could not be read.'); }
  const results: Record<string, string[]> = { request: ['ready', 'alex', 'failed'], publish: ['live', 'failed'], undo: ['undone', 'failed'] }, whole = (v: unknown) => Number.isSafeInteger(v) && Number(v) > 0 && Number(v) < 2e9;
  if (!b || !whole(b.request) || !whole(b.attempt) || !Object.hasOwn(results, b.kind) || !results[b.kind].includes(b.result)) throw new Fail(400, 'This report could not be read.');
  const hash = (v: unknown) => (COMMIT.test(String(v)) ? String(v) : null), list = (v: unknown) => (Array.isArray(v) ? v.slice(0, 100) : []);
  const r: Report = { kind: b.kind, request: b.request, attempt: b.attempt, result: b.result, verdict: ['allowed', 'alex', 'blocked'].includes(b.verdict) ? b.verdict : null, commit: hash(b.commit), base: hash(b.base), head: hash(b.head), preview_url: PREVIEW.test(String(b.preview_url)) ? b.preview_url : null, run: runUrl(b.run),
    code: /^[a-z]{1,20}$/.test(String(b.code)) ? b.code : null, reason: clean(b.reason, 2000) || null, warnings: list(b.warnings).map((x) => clean(x, 300)).filter(Boolean), changes: list(b.changes).map((c) => ({ file: clean(c?.file, 200), before: clean(c?.before, 2100), after: clean(c?.after, 2100) })), agent_note: clean(b.agent_note, 1000) };
  const bad = r.result === 'ready' ? !r.commit || !r.base || r.commit === r.base || !r.preview_url || r.verdict !== 'allowed' || !r.changes.length && !r.warnings.length : (r.result === 'live' || r.result === 'undone') && (!r.commit || !r.head);
  return bad ? { ...r, result: 'failed', reason: 'The report of the worker was incomplete.' } : r;
}
/** POST /api/worker/report. Answers the same whether a report was new or a repeat, so the worker can simply send it again. */
export async function workerReport(req: Request): Promise<Response> {
  if (!workerOn()) throw new Fail(404, 'Not found.');
  const text = await req.text();
  if (text.length > 1_000_000) throw new Fail(413, 'That is too large.');
  const b = read(text, req), w = { request_id: b.request, attempt: b.attempt, kind: b.kind }, url = b.run, why = b.reason ?? 'It stopped without saying why.';
  let n: Row | undefined;
  if (b.result === 'ready') {
    n = await end(w, ['open', 'silent'], { state: 'done', url, commit: b.commit!, base: b.base! }, `status = 'ready', commit = $13, preview_url = $14, changes = $15, approved_at = NULL, approved_commit = NULL, done_at = NULL`, MINE, [b.commit, b.preview_url, JSON.stringify({ changes: b.changes, warnings: b.warnings })]);
    if (n?.did) await tell(b.request, 'A preview is waiting for you', 'A change is ready for your check.', 'Open the preview, then publish it or say no. Nothing is live yet.');
  } else if (b.result === 'live') {
    // It is live, so this is the truth even if it comes late. The approval is on the run itself: it was made from it.
    const known = await one(`SELECT 1 FROM worker_runs WHERE request_id = $1 AND attempt = $2 AND kind = 'publish' AND commit = $3`, [b.request, b.attempt, b.commit]);
    if (known) n = await end(w, ['open', 'silent', 'failed'], { state: 'done', url, head: b.head, tell: true, note: 'Published, and Vercel shows it.' }, `status = 'live', done_at = now(), approved_at = COALESCE(r.approved_at, old.started_at), approved_commit = r.commit`, `r.status = 'ready' AND r.commit = old.commit`);
    if (n && !n.did && (await one(`SELECT status FROM requests WHERE id = $1`, [b.request]))?.status !== 'live') await tell(b.request, 'A change went live after all', 'This went live, although the request was changed in the meantime.', 'You approved it, and publishing had already started. If it should not be live, press Undo. The client was not told.');
  } else if (b.result === 'undone') {
    n = await end(w, ['open', 'silent'], { state: 'done', url, head: b.head, note: 'Undone. The site is as it was before.' }, `status = 'new', ${CLEAR}, level = 'alex', reason = 'You took this change back after it was live.', done_at = NULL`, `r.status = 'live' OR (r.status = 'ready' AND r.commit = old.commit)`);
  } else {
    const level = b.kind === 'request' && b.result === 'alex' ? (b.verdict === 'blocked' ? 'flagged' : 'alex') : undefined;
    const moved = b.kind !== 'request' && b.head ? ` The files in the project did change, but visitors may still see the version from before.` : '';
    n = await failed(w, 'failed', `${why}${moved}`, { code: b.code, head: b.kind === 'request' ? null : b.head, url, level });
    if (n) await tell(b.request, level ? 'A request needs you' : b.kind === 'request' ? 'A change could not be prepared' : b.kind === 'undo' ? 'Undoing did not work' : 'Publishing did not work', level === 'flagged' ? 'The checker stopped this change.' : level ? 'This change needs you.' : 'Something did not work.', `${why}${moved}`);
  }
  if (n && b.agent_note) await q(`INSERT INTO request_notes (request_id, who, text, visible) VALUES ($1, 'agent', $2, false)`, [b.request, b.agent_note]);
  await tellClients();
  return json({ ok: true });
}
/** Ends what has been silent for an hour, lets go of an approval that never got sent off, and tries again to send emails that are still due. Called when the admin is opened; costs nothing while there is nothing to do. */
export async function sweep() {
  if (!workerOn()) return;
  for (const w of await q(`SELECT ${RUN} FROM worker_runs w WHERE w.state = 'open' AND w.started_at < now() - CASE WHEN w.sent_at IS NULL THEN 15 ELSE $1::int END * interval '1 minute' ORDER BY w.id LIMIT 10`, [SILENT_AFTER])) {
    const none = w.sent_at ? 'The worker did not answer for an hour.' : "GitHub could not be reached, or didn't answer.", why = w.kind === 'request' ? `${none} Start it again.` : `${none} Look at the site first: it may have worked. ${w.kind === 'undo' ? 'Undoing' : 'Publishing'} it again is safe.`;
    if (await failed(w, 'silent', why, {})) await tell(w.request_id, 'A change got no answer', 'The worker went silent.', why);
  }
  await q(`UPDATE requests r SET approved_at = NULL, approved_commit = NULL WHERE r.status = 'ready' AND r.approved_at < now() - interval '5 minutes' AND EXISTS (SELECT 1 FROM worker_runs w WHERE w.request_id = r.id AND w.kind = 'request' AND w.state = 'done' AND w.commit = r.commit)
    AND NOT EXISTS (SELECT 1 FROM worker_runs w WHERE w.request_id = r.id AND w.kind = 'publish' AND w.started_at > r.approved_at - interval '1 minute')`);
  await tellClients();
}

/* ---------- Telling people ---------- */
/** "Your change is live", once for every published change. The key makes the email service drop a second one, should two reports arrive at the same moment. */
async function tellClients() {
  for (const w of await q(`SELECT w.id::int, w.request_id::int, w.project_id::int, w.ended_at, r.title, r.status FROM worker_runs w JOIN requests r ON r.id = w.request_id WHERE w.tell = 'due' ORDER BY w.id LIMIT 5`)) {
    const h = await personOf(w.project_id), done = (tell: string | null) => one(`UPDATE worker_runs SET tell = $2 WHERE id = $1 AND tell = 'due' RETURNING id`, [w.id, tell]);
    if (!h || w.status !== 'live') { await done(null); continue; } // taken back before the email went out
    try { if (!h.email) throw new MailFail('They have no email address.', 0, true); const p = await one(`SELECT kind FROM projects WHERE id = $1 AND phase <> 'live' AND live_on IS NULL`, [w.project_id]); await sendTo({ ...liveLetter(h.name, w.title, w.request_id, !p ? '' : p.kind === 'app' ? 'app' : p.kind === 'other' ? 'project' : 'site'), to: h.email, key: `gerz-live-${w.id}`, auto: true }); await done('sent'); }
    catch (e) {
      console.error('email about a live change not sent:', (e as Error).message);
      if (((e instanceof MailFail && e.refused) || Date.now() - +new Date(w.ended_at) > 20 * 3_600_000) && (await done('failed'))) {
        await q(`INSERT INTO request_notes (request_id, who, text, visible) VALUES ($1, 'system', 'This is live, but the email to the client did not go out. Please tell them yourself.', false)`, [w.request_id]);
        await tell(w.request_id, 'A client was not told', 'The email to your client did not go out.', `"${w.title}" is live, but ${h.email ?? h.name} could not be reached. Please tell them another way.`);
      }
    }
  }
}
async function tell(request: number, subject: string, title: string, text: string) {
  const r = await one(`SELECT r.title, h.email, COALESCE(h.name, h.email) AS name, p.name AS project FROM requests r JOIN projects p ON p.id = r.project_id JOIN people h ON h.id = p.person_id WHERE r.id = $1`, [request]);
  if (r) await later(tellAlex(alert({ subject: `${subject}: ${r.title}`, title, name: r.name, email: r.email ?? '', text: `${r.project}: ${r.title}\n\n${text}`, url: `https://www.gerz.dev/admin#requests/${request}` }), undefined, 'always'), 4000);
}

/** The admin's routes: admin/worker/:request, with /start and /undo. The owner was checked before. */
export async function worker(id: number, what: string | undefined, post: boolean, b: Row): Promise<Work> {
  if (!Number.isSafeInteger(id) || id < 1 || post !== !!what || (what && !['start', 'undo'].includes(what))) throw new Fail(404, 'Not found.');
  if (post) { if (!workerOn()) throw new Fail(409, "The worker isn't connected yet."); await (what === 'start' ? start(id, b) : undo(id, str(b.commit, 100))); }
  return work(id);
}
