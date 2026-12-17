import { connect as tls } from 'node:tls';
import { ask, agentReady } from './agent.js';
import { lookAfter } from './care.js';
import { one, q, tx } from './db.js';
import { Silent } from './chat.js';
import { keepAlive } from './instagram.js';
import { checkComplaints, checkDeliveries, part, room } from './mail.js';
import { SCHEMA } from './schema.js';
import { cards, cardState } from './stripe.js';
import { Fail, str, tally } from './util.js';
import { sweep, workerOn } from './worker.js';
import { SILENT_AFTER } from '../src/shared/worker.js';

/**
 * What watch.ts looks at. Every check says in a few words what it saw, and what is wrong, if anything: what it means for clients and what Alex can do.
 * `bad` is broken: Alex hears about it daily until it works, and once when it does. The rest is worth knowing: told once, and again only when `sig` changes.
 * A key starts with the name of its check. Nothing here reaches a visitor or a client.
 */
export interface Found { key: string; bad: boolean; sig?: string; title: string; means: string; todo: string }
export interface Seen { said: string; found: Found[] }
type Check = () => Promise<Seen>;
const fine = (said: string): Seen => ({ said, found: [] }), many = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
const pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
export const SITE = () => (process.env.WATCH_SITE ?? 'https://www.gerz.dev').replace(/\/$/, '');
const online = () => !!process.env.VERCEL || !!process.env.WATCH_SITE;

/** Every table and column the code expects is there, and there is room for more. */
export const database: Check = async () => {
  const want = [...SCHEMA.matchAll(/CREATE TABLE IF NOT EXISTS (\w+)/g)].map((m) => [m[1], '']).concat([...SCHEMA.matchAll(/ALTER TABLE (\w+) ADD COLUMN IF NOT EXISTS (\w+)/g)].map((m) => [m[1], m[2]]));
  const have = new Set((await q(`SELECT table_name AS t, column_name AS c FROM information_schema.columns WHERE table_schema = current_schema()`)).flatMap((r) => [`${r.t}.`, `${r.t}.${r.c}`])), gone = want.filter(([t, c]) => !have.has(`${t}.${c}`)).map((x) => x.join('.').replace(/\.$/, ''));
  // Neon's free plan holds 1 GB per project.
  const mb = Math.round(Number((await one(`SELECT pg_database_size(current_database())::bigint AS n`))!.n) / 1048576), most = Number(process.env.DB_LIMIT_MB) || 1024, full = Math.round((mb / most) * 100);
  return { said: `Answers, every table is there, ${mb} MB used`, found: [
    ...(gone.length ? [{ key: 'database.tables', bad: true, title: 'The database is missing something', means: 'Parts of the site and the admin fail, perhaps the idea form too.', todo: `Give this to Claude Code: the database lacks ${gone.slice(0, 8).join(', ')}.` }] : []),
    ...(full >= 80 ? [{ key: 'database.room', bad: false, sig: String(Math.floor(full / 5)), title: `The database is ${full}% full`, means: 'Nothing is wrong yet. When it is full, no new idea or email can be saved.', todo: 'Download everything in the admin, then delete large files there or move Neon to a paid plan.' }] : []),
  ] };
};
class Back extends Error {}
/** Writes an idea the way the form does, and takes it back before anybody can see it. */
export const form: Check = async () => {
  const email = 'check@gerz.dev', saved = await tx(async () => {
    const p = await one(`INSERT INTO people (email, name) VALUES ($1, 'Check') ON CONFLICT (email) DO UPDATE SET name = people.name RETURNING id`, [email]), t = await one(`INSERT INTO threads (person_id, subject, channel) VALUES ($1, 'Check', 'site') RETURNING id`, [p!.id]);
    await q(`INSERT INTO messages (thread_id, direction, from_name, from_email, subject, body, headers) VALUES ($1, 'in', 'Check', $2, 'From your website', 'Check', '{"key":"check"}')`, [t!.id, email]);
    throw new Back();
  }).catch((e) => { if (e instanceof Back) return ''; return String(e.code ?? e.name); });
  return saved === '' ? fine('An idea can be saved') : { said: 'An idea could not be saved', found: [{ key: 'form', bad: true, title: 'Ideas from the form can\'t be saved', means: 'Visitors who press Send get an error and are asked to write an email instead. Some will just leave.', todo: `Pause the ads, then give this to Claude Code: saving an idea fails with ${saved}.` }] };
};

const utc = (ago = 0) => new Date(Date.now() - ago * 86_400_000).toISOString().slice(0, 10);
/** How much of the day's emails the whole Resend account has used, as Resend said with the last test. SpySocial sends from the same account. */
export let used: { day: string; count: number } | null = null;
export const recall = (u: typeof used) => { if (u && (!used || u.day > used.day)) used = u; };
/** Sends a real email to the address Resend keeps for tests. Only that proves that the key, the sender and the account all work. It costs one of the day's emails. */
export const email: Check = async () => {
  const key = process.env.RESEND_API_KEY, broken = (why: string, todo: string): Seen => ({ said: `Sending fails: ${why}`, found: [{ key: 'email', bad: true, title: 'No email goes out', means: 'Visitors get no confirmation, you get no notice about new ideas, and nobody can get a code to sign in. Ideas are still saved.', todo }] });
  if (!key) return online() ? broken('the key is missing', 'Add RESEND_API_KEY in Vercel and redeploy.') : fine('Email isn\'t connected on this computer');
  for (let again = true; ; again = false) {
    const r = await fetch(`${process.env.RESEND_URL ?? 'https://api.resend.com'}/emails`, { method: 'POST', signal: AbortSignal.timeout(8000), headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify({ from: 'gerz.dev <site@gerz.dev>', to: ['delivered@resend.dev'], subject: 'Daily check', text: 'Daily check' }) }).catch(() => null);
    const b: any = await r?.json().catch(() => null), n = Number(r?.headers.get('x-resend-daily-quota') || NaN);
    if (Number.isFinite(n)) used = { day: utc(), count: n };
    if (r?.ok && b?.id) { await tally(`mail:${utc()}`, 2 * 86_400); return fine('Email goes out'); }
    if (again && (!r || r.status >= 500 || (r.status === 429 && !/quota/i.test(`${b?.name} ${b?.message}`)))) { await pause(2500); continue; }
    if (/quota/i.test(`${b?.name} ${b?.message}`)) return broken('the limit is used up', `${/month/i.test(`${b?.name} ${b?.message}`) ? 'This month\'s' : 'Today\'s'} emails are used up, together with SpySocial's. ${/month/i.test(`${b?.name} ${b?.message}`) ? 'It stays like this until next month' : 'It starts again at midnight UTC, which is 7 PM in New York, 8 PM in summer'}, or at once with Resend's paid plan. Answer new ideas from your Gmail until then.`);
    return broken(r ? `Resend answers ${r.status}` : 'Resend doesn\'t answer', r && r.status < 500 ? `Open resend.com and check the API key and the domain gerz.dev. Resend says: "${str(b?.message, 160) || r.status}"` : 'Look at resend-status.com. If Resend is down, it comes back by itself. Answer new ideas from your Gmail until then.');
  }
};
/** Confirmations to visitors stop at 40% of the day's emails (UP_TO in mail.ts), so that is where it starts to hurt. */
export const limit: Check = async () => {
  const days = await q(`SELECT key, count FROM throttle WHERE key = ANY($1) AND reset_at > now()`, [[`mail:${utc()}`, `mail:${utc(1)}`]]);
  const all = part(1), [today, before] = [utc(), utc(1)].map((d) => Number(days.find((r) => r.key === `mail:${d}`)?.count ?? 0)), most = Math.max(today, before), both = used?.day === utc() ? used.count : null;
  return { said: `${today} of ${all} emails used today, ${before} yesterday${both === null ? '' : `; with SpySocial ${both} today`}`, found: [
    ...(!(await room('form')) || most >= part(0.4) ? [{ key: 'limit', bad: false, sig: today >= before ? utc() : utc(1), title: `${most} of ${all} emails used in one day`, means: `From ${part(0.4)} on, visitors get no confirmation and you get no notice about new ideas that day. Ideas are still saved. Your replies and sign-in codes go on until ${all}.`, todo: 'Look through the inbox for ideas without an answer. If this wasn\'t spam, Resend\'s paid plan ends the daily limit; then set MAIL_A_DAY in Vercel.' }] : []),
    ...(both !== null && both >= part(0.8) ? [{ key: 'limit.account', bad: false, sig: utc(), title: `Resend has sent ${both} of ${all} emails today`, means: 'SpySocial and gerz.dev share this limit. At the end of it no email goes out, not even sign-in codes.', todo: 'It starts again at midnight UTC, which is 7 PM in New York, 8 PM in summer. If this happens often, switch Resend to the paid plan and set MAIL_A_DAY in Vercel.' }] : []),
  ] };
};
/** Emails that didn't arrive, or that somebody marked as spam. Alex's own count one by one; confirmations bounce whenever somebody mistypes their address, so there only a pattern counts. */
export const lost: Check = async () => {
  for (let i = 0, left = Infinity; i < 4; i++) { await checkDeliveries(); const n = (await one(`SELECT count(*)::int AS n FROM messages WHERE direction = 'out' AND status = 'sent' AND delivery_id IS NOT NULL AND created_at > now() - interval '4 days'`))!.n; if (!n || n >= left) break; left = n; }
  await checkComplaints();
  const talk = await q(`SELECT m.id::int, COALESCE(NULLIF(p.name, ''), p.email) AS who, CASE t.channel WHEN 'whatsapp' THEN 'WhatsApp' WHEN 'instagram' THEN 'Instagram' END AS chat FROM messages m JOIN threads t ON t.id = m.thread_id JOIN people p ON p.id = t.person_id WHERE m.direction = 'out' AND NOT m.headers ? 'robot' AND m.created_at > now() - interval '3 days' AND t.folder = 'inbox'
    AND (m.status IN ('failed','bounced') OR (m.status = 'sending' AND m.created_at < now() - interval '15 minutes')) AND NOT EXISTS (SELECT 1 FROM messages x WHERE x.thread_id = m.thread_id AND x.direction = 'out' AND x.created_at > m.created_at AND x.status IN ('sent','delivered','read')) ORDER BY m.id DESC`);
  // Proposals, invitations and the like, unless the same one went out again.
  const letters = await q(`SELECT extract(epoch FROM s.created_at)::bigint::text AS id, COALESCE(NULLIF(p.name, ''), p.email) AS who, NULL AS chat FROM letters_sent s JOIN people p ON p.id = s.person_id WHERE s.state IN ('failed','bounced') AND s.what <> 'Your sign-in code' AND s.created_at > now() - interval '3 days'
    AND NOT EXISTS (SELECT 1 FROM letters_sent n WHERE n.person_id = s.person_id AND n.what = s.what AND n.created_at > s.created_at) ORDER BY s.created_at DESC`);
  const spam = await q(`SELECT COALESCE(NULLIF(name, ''), email) AS who, extract(epoch FROM mail_bad_at)::bigint::text AS at FROM people WHERE mail_bad = 'complained' AND mail_bad_at > now() - interval '3 days' ORDER BY mail_bad_at DESC`);
  const mine = [...talk, ...letters], chats = mine.filter((m) => m.chat).length, kind = !chats ? 'email' : chats === mine.length && new Set(mine.map((m) => m.chat)).size === 1 ? `${mine[0].chat} message` : 'message';
  const c = (await one(`SELECT count(*)::int AS ideas, count(*) FILTER (WHERE r.status IS NULL)::int AS none, count(*) FILTER (WHERE r.status IN ('failed','bounced'))::int AS back, max(t.id)::int AS last FROM threads t LEFT JOIN LATERAL (SELECT status FROM messages WHERE thread_id = t.id AND headers ? 'robot' LIMIT 1) r ON true
    WHERE t.channel = 'site' AND t.last_at > now() - interval '3 days' AND EXISTS (SELECT 1 FROM messages WHERE thread_id = t.id AND subject = 'From your website' AND created_at BETWEEN now() - interval '3 days' AND now() - interval '2 minutes')`))!, missed = c.none + c.back, names = [...new Set(mine.map((m) => String(m.who)))];
  return { said: `${mine.length ? `${many(mine.length, kind)} of yours didn't arrive` : 'Your emails arrived'}; ${missed ? `${missed} of ${many(c.ideas, 'confirmation')} didn't` : `${many(c.ideas, 'confirmation')} in 3 days`}`, found: [
    ...(mine.length ? [{ key: 'lost', bad: false, sig: String(mine[0].id), title: `${mine.length === 1 ? `${/^[eI]/.test(kind) ? 'An' : 'A'} ${kind}` : `${mine.length} ${kind}s`} from you didn't arrive`, means: `${names.slice(0, 5).join(', ')}${names.length > 5 ? ` and ${names.length - 5} more` : ''} may be waiting for an answer.`, todo: !talk.length ? 'Open their page under Clients, correct the address and send it again, or call them.' : chats === mine.length ? 'Open the conversation in the inbox, where it says why, or call them.' : 'Open the conversation in the inbox, check the address and send it again, or call them.' }] : []),
    ...(spam.length ? [{ key: 'lost.spam', bad: false, sig: spam[0].at, title: `${spam.length === 1 ? spam[0].who : `${spam.length} people`} marked an email from you as spam`, means: `No more emails go ${spam.length === 1 ? 'there' : `to ${spam.slice(0, 5).map((x) => x.who).join(', ')}`}. One is no reason to worry; many would push your other emails into spam too.`, todo: 'If you are working together, call or text them.' }] : []),
    ...(missed >= 3 && missed * 2 >= c.ideas ? [{ key: 'lost.confirmations', bad: false, sig: String(c.last), title: `${missed} of ${c.ideas} new ideas got no confirmation`, means: 'These visitors don\'t know whether their idea arrived.', todo: 'Answer them from the inbox today. If the ideas look real, check at resend.com why their emails came back; if they look made up, somebody is playing with the form.' }] : []),
  ] };
};
/** Whether emails still come in. WhatsApp and Instagram come another way, so they prove nothing here. Nobody writes every day, so it compares with how long it was usually quiet, and says nothing without enough to compare with. */
export const incoming: Check = async () => {
  const at = (await q(`SELECT created_at FROM messages WHERE direction = 'in' AND message_id IS NOT NULL AND message_id NOT LIKE ALL (ARRAY['wa:%','ig:%']) AND created_at > now() - interval '90 days' ORDER BY created_at DESC LIMIT 60`)).map((r) => +new Date(r.created_at)), DAY = 86_400_000, quiet = (Date.now() - at[0]) / DAY;
  if (!at.length) return fine('No email has come in yet');
  const last = `The last email came in ${quiet < 1 ? 'less than a day' : many(Math.floor(quiet), 'day')} ago`, usual = Math.max(...at.slice(1).map((t, i) => (at[i] - t) / DAY));
  if (at.length < 10 || (at[0] - at.at(-1)!) / DAY < 14) return fine(`${last}, too few so far to judge`);
  return { said: last, found: quiet > Math.max(5, usual * 2) ? [{ key: 'incoming', bad: false, sig: String(at[0]), title: `No email has come in for ${Math.floor(quiet)} days`, means: `The longest quiet time before was ${many(Math.max(1, Math.round(usual)), 'day')}. If the connection broke, answers from clients reach your Gmail but not the admin.`, todo: 'Send an email to alex@gerz.dev from another address. If it isn\'t in the admin after a minute, open improvmx.com and check the line for gerz.dev.' }] : [] };
};

/** Asks the assistant for one word, with the same key, model and settings it always uses. Costs a small part of a cent. */
export const assistant: Check = async () => {
  if (!agentReady() && !online()) return fine('The assistant isn\'t connected on this computer');
  const go = () => Promise.race([ask('check', 'Answer with the word ok.', 'ok', { type: 'object', properties: { word: { type: 'string' } }, required: ['word'], additionalProperties: false }, 'low').then(() => null, (e) => e as Error), pause(18_000).then(() => new Fail(504, 'The assistant took too long.'))]);
  let e = await go();
  if (e && !(e instanceof Fail && e.status === 503)) { await pause(2000); e = await go(); } // A moment of trouble at OpenAI is no news.
  return e ? { said: e.message, found: [{ key: 'assistant', bad: true, title: 'The assistant doesn\'t work', means: 'Clients notice nothing. You write replies and proposals without drafts, and new change requests aren\'t sorted.', todo: `${e.message} ${e instanceof Fail && e.status === 503 ? 'Look at platform.openai.com, project gerz.dev: key, credit and limit.' : 'If it lasts, look at status.openai.com.'}` }] } : fine('The assistant answers');
};
/** The limit set at OpenAI for the project gerz.dev, by calendar month in UTC. */
export const budget: Check = async () => {
  const most = Number(process.env.AI_BUDGET) || 20, spent = Number((await one(`SELECT COALESCE(sum(cents), 0)::float AS n FROM ai_use WHERE at >= date_trunc('month', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'`))!.n) / 100, pct = Math.round((spent / most) * 100);
  return { said: `$${spent.toFixed(2)} of $${most} used this month`, found: pct >= 80 ? [{ key: 'budget', bad: false, sig: `${utc().slice(0, 7)} ${pct >= 100 ? 'all' : 'most'}`, title: `The assistant used $${spent.toFixed(2)} of its $${most} this month`, means: 'Clients notice nothing. At the limit, the assistant stops until next month.', todo: 'If you need it, raise the limit at platform.openai.com, project gerz.dev, and set AI_BUDGET in Vercel to the same number.' }] : [] };
};

/** Instagram's key lasts 60 days. This renews it once a week and says when nothing comes in or goes out there any more. Only runs once its keys are in Vercel. */
export const instagram: Check = async () => {
  const day = (t: string) => new Date(t).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'America/New_York' });
  const broken = (why: string): Seen => ({ said: `Doesn't work: ${why}`, found: [{ key: 'instagram', bad: true, title: 'Instagram has stopped working here', means: 'New messages there don\'t reach your inbox, and you can\'t answer from it. They are still in the Instagram app, so answer there.', todo: why }] });
  let s; try { s = await keepAlive(); } catch (e) { if (e instanceof Silent || !(e instanceof Fail)) throw e; return broken(e.message); } // A quiet moment at Meta is no news.
  if (s.deaf) return broken(`Meta doesn't send the messages. ${s.deaf}`);
  const left = s.until ? (+new Date(s.until) - Date.now()) / 86_400_000 : 60;
  return { said: `Connected as @${s.username}${s.until ? `, the key works until ${day(s.until)} and renews itself before` : ''}`, found: left < 21 ? [{ key: 'instagram.key', bad: false, sig: s.until!.slice(0, 10), title: `The key for Instagram ends on ${day(s.until!)}`, means: 'It should renew itself every week, but Meta says no. Until then everything works.', todo: 'Make a new one at Meta and put it into Vercel as INSTAGRAM_ACCESS_TOKEN, then redeploy.' }] : [] };
};

/** Runs of the request worker that should long be over. `sweep` ends the silent ones itself and tells Alex, so what is left is really stuck. */
export const requests: Check = async () => {
  if (!workerOn()) return fine('The request worker is off');
  await sweep();
  const r = (await one(`SELECT count(*) FILTER (WHERE state = 'open' AND started_at < now() - ($1::int + 30) * interval '1 minute')::int AS stuck, count(*) FILTER (WHERE tell = 'due' AND ended_at < now() - interval '2 hours')::int AS untold FROM worker_runs`, [SILENT_AFTER]))!;
  return { said: r.stuck || r.untold ? `${r.stuck} stuck, ${r.untold} clients not told` : 'No change is stuck', found: r.stuck || r.untold ? [{ key: 'requests', bad: true, title: r.stuck ? `${many(r.stuck, 'change')} for clients got stuck` : 'Clients weren\'t told that their change is live', means: r.stuck ? 'What they asked for isn\'t done, and their page says it is being worked on.' : 'It is done, but the email about it didn\'t go out.', todo: r.stuck ? 'Open Requests in the admin and start it again. If it sticks once more, look at the runs on GitHub.' : 'Open Requests in the admin and tell them yourself.' }] : [] };
};
/** Stripe ends a checkout after a day at the latest and says so. One that is older, or paid and not booked, means that its messages don't arrive. */
export const payments: Check = async () => {
  const s = cardState();
  if (s === 'off') return fine('Card payments are off');
  if (!cards()) return { said: 'Card payments are not set up right', found: [{ key: 'payments.keys', bad: true, title: 'Clients can\'t pay by card', means: 'Their page shows no way to pay by card.', todo: `Run stripe.sh again and redeploy. What is wrong: ${({ 'no-key': 'the key is missing', 'no-secret': 'the webhook secret is missing', 'live-key-here': 'a live key on a computer', 'test-key-there': 'a test key on the real site' } as Record<string, string>)[s] ?? 'the key looks wrong'}.` }] };
  const n = (await one(`SELECT count(*) FILTER (WHERE waiting_since < now() - interval '1 hour')::int AS paid, count(*) FILTER (WHERE waiting_since IS NULL AND created_at < now() - interval '26 hours')::int AS old FROM checkouts WHERE status = 'open'`))!;
  return { said: n.paid || n.old ? 'Stripe\'s messages don\'t arrive' : 'No payment is stuck', found: n.paid || n.old ? [{ key: 'payments', bad: true, title: n.paid ? `${many(n.paid, 'card payment')} not booked` : 'Stripe\'s messages don\'t arrive', means: n.paid ? 'A client paid, but their page still says the payment is on its way.' : 'When a client pays by card, it won\'t be marked as paid.', todo: 'In Stripe, open Developers, Webhooks. Look at the failed messages to www.gerz.dev/api/stripe and send them again.' }] : [] };
};

/** Days until the certificate ends, or null when nobody answers. It may be wrong in other ways; loading the pages notices that. */
const certificate = (site: string) => new Promise<number | null>((done) => {
  const u = new URL(site), s = tls({ host: u.hostname, port: Number(u.port) || 443, servername: /^[\d.]+$/.test(u.hostname) ? undefined : u.hostname, rejectUnauthorized: false, timeout: 8000 }, () => { const end = Date.parse(s.getPeerCertificate().valid_to); s.destroy(); done(Number.isFinite(end) ? (end - Date.now()) / 86_400_000 : null); });
  s.on('error', () => done(null)); s.on('timeout', () => { s.destroy(); done(null); });
});
const PAGES: [string, string][] = [['/', 'the home page'], ['/build', 'the page for ads'], ['/build?utm_campaign=Booking-sites', 'the page for ads (Booking-sites)'], ['/build?utm_campaign=App-ideas', 'the page for ads (App-ideas)'], ['/build?utm_campaign=New-website', 'the page for ads (New-website)'], ['/pages/build-film.html', 'the page for ads (pictures and film)'], ['/examples/salon', 'the example salon'], ['/login', 'the client login'], ['/admin', 'the admin']];
/** Opens the main pages like a visitor, with the script each of them needs: without it the page stays empty although it answers. */
export const site: Check = async () => {
  if (!online()) return fine('Pages are only checked on the real site');
  const at = SITE(), get = (p: string, method = 'GET') => fetch(new URL(p, at), { method, signal: AbortSignal.timeout(8000), headers: { 'user-agent': 'gerz.dev daily check' } }).catch(() => null), scripts = new Map<string, Promise<boolean>>();
  const loads = (js: string) => scripts.get(js) ?? scripts.set(js, get(js, 'HEAD').then((r) => !!r?.ok && /javascript/.test(r.headers.get('content-type') ?? ''))).get(js)!;
  const works = async (p: string) => { const r = await get(p), html = r?.ok ? await r.text().catch(() => '') : '', js = [...html.matchAll(/<script[^>]+type="module"[^>]+src="([^"]*(?:assets|src)\/[^"]+)"/g)].map((m) => m[1]); return /id="root"/.test(html) && js.length > 0 && (await Promise.all(js.map(loads))).every(Boolean); };
  let down = (await Promise.all(PAGES.map(async (p) => ((await works(p[0])) ? null : p)))).filter((p) => p !== null);
  if (down.length) { await pause(3000); scripts.clear(); down = (await Promise.all(down.map(async (p) => ((await works(p[0])) ? null : p)))).filter((p) => p !== null); }
  const real = at === 'https://www.gerz.dev', days = at.startsWith('https:') ? (await Promise.all([at, ...(real ? ['https://gerz.dev'] : [])].map(certificate))).filter((d) => d !== null) : [], least = days.length ? Math.floor(Math.min(...days)) : null;
  const ads = down.some(([p]) => p.startsWith('/build')), home = down.some(([p]) => p === '/');
  return { said: `${PAGES.length - down.length} of ${PAGES.length} pages open${least === null ? '' : `, certificate good for ${many(least, 'day')}`}`, found: [
    ...(down.length ? [{ key: 'site', bad: true, title: down.length === PAGES.length ? 'gerz.dev doesn\'t open' : `${down[0][1][0].toUpperCase()}${down[0][1].slice(1)}${down.length > 1 ? ` and ${many(down.length - 1, 'more page')}` : ''} ${down.length > 1 ? 'don\'t' : 'doesn\'t'} open`, means: ads || home ? 'Visitors see an error or an empty page, also those you pay for.' : 'Visitors notice nothing, but you or your clients can\'t get in.', todo: `${ads || home ? 'Pause the ads. ' : ''}In Vercel, open Deployments and choose Instant Rollback to the last one that worked. These failed: ${down.map(([p]) => p).join(', ')}.` }] : []),
    ...(least !== null && least < 7 ? [{ key: 'site.certificate', bad: true, title: least < 0 ? 'The certificate of gerz.dev has run out' : `The certificate of gerz.dev ends in ${many(least, 'day')}`, means: least < 0 ? 'Browsers warn visitors away from the site.' : 'After that, browsers warn visitors away from the site.', todo: 'In Vercel, open Settings, Domains. It normally renews by itself, so something there needs attention. Check that the DNS records at Namecheap are unchanged.' }] : []),
  ] };
};

/** The sites of clients with care. */
export const care: Check = () => lookAfter(online(), SITE());

/** Where an error counts as repeated: see `noticed` in watch.ts. */
export const errors: Check = async () => {
  const rows = await q(`SELECT what, sum(count)::int AS n, max(enough) AS enough, bool_or(what LIKE 'lead:%' OR what LIKE 'browser:%') AS form FROM watch_errors WHERE last_at > now() - interval '24 hours' GROUP BY what ORDER BY n DESC`), over = rows.filter((r) => r.n >= r.enough), all = rows.reduce((t, r) => t + r.n, 0);
  const list = (l: typeof rows) => l.slice(0, 5).map((r) => `${r.what.replace(/^browser: /, '')} (${r.n === 1 ? 'once' : `${r.n} times`})`).join('; '), f = over.filter((r) => r.form), rest = over.filter((r) => !r.form);
  return { said: all ? `${many(all, 'error')} in the last day` : 'No errors in the last day', found: [
    ...(f.length ? [{ key: 'errors.form', bad: true, title: 'The idea form fails for visitors', means: 'Somebody pressed Send and it didn\'t go through. Their idea may be lost, unless they tried again or wrote an email.', todo: `Send a test idea at www.gerz.dev first. If it arrives, this was only somebody's bad connection. If it doesn't, pause the ads and give this to Claude Code: ${list(f)}. This note leaves after a day without errors.` }] : []),
    ...(rest.length ? [{ key: 'errors', bad: true, title: 'Something on the server keeps failing', means: 'Whoever used it read "Something went wrong on our side". It may have been you or a client.', todo: `Give this to Claude Code: ${list(rest)}. This note leaves after a day without errors.` }] : []),
  ] };
};
