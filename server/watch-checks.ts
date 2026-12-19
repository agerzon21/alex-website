import { connect as tls } from 'node:tls';
import { ask, agentReady } from './agent.js';
import { lookAfter } from './care.js';
import { full, NO_ROOM, one, q } from './db.js';
import { hosted } from './host.js';
import { Silent } from './chat.js';
import { keepAlive } from './instagram.js';
import { check as waCheck } from './whatsapp.js';
import { checkComplaints, checkDeliveries, lastNotice, part, room, tryLead } from './mail.js';
import { SCHEMA } from './schema.js';
import { cards, cardState } from './stripe.js';
import { checkMark, Fail, str, tally } from './util.js';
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
const online = () => hosted() || !!process.env.WATCH_SITE;

/** Every table and column the code expects is there, and there is room for more. */
export const database: Check = async () => {
  const want = [...SCHEMA.matchAll(/CREATE TABLE IF NOT EXISTS (\w+)/g)].map((m) => [m[1], '']).concat([...SCHEMA.matchAll(/ALTER TABLE (\w+) ADD COLUMN IF NOT EXISTS (\w+)/g)].map((m) => [m[1], m[2]]));
  const have = new Set((await q(`SELECT table_name AS t, column_name AS c FROM information_schema.columns WHERE table_schema = current_schema()`)).flatMap((r) => [`${r.t}.`, `${r.t}.${r.c}`])), gone = want.filter(([t, c]) => !have.has(`${t}.${c}`)).map((x) => x.join('.').replace(/\.$/, ''));
  const { mb, percent } = await full();
  return { said: `Answers, every table is there, ${mb} MB used`, found: [
    ...(gone.length ? [{ key: 'database.tables', bad: true, title: 'The database is missing something', means: 'Parts of the site and the admin fail, perhaps the idea form too.', todo: `Give this to Claude Code: the database lacks ${gone.slice(0, 8).join(', ')}.` }] : []),
    ...(percent >= 80 ? [{ key: 'database.room', bad: false, sig: String(Math.floor(percent / 5)), title: `The database is ${percent}% full`, means: `Nothing is wrong yet. From ${NO_ROOM}% on, no files are taken any more, neither from clients nor with emails. When it is full, no new idea can be saved.`, todo: 'Download everything in the admin, then move Neon to its paid plan. It costs about $0.35 per GB a month, and a little for computing.' }] : []),
  ] };
};
/** Sends a marked idea through the real address, the way a visitor's browser does. The server writes it down as it would any other and takes it back at once (tryLead), so it is never an idea, never an email and never counted. Off the real site, and where an older release answers, the same without the way there. */
export const form: Check = async () => {
  const go = async () => {
    const r = await fetch(`${SITE()}/api/lead`, { method: 'POST', signal: AbortSignal.timeout(12_000), headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Check', email: 'check@gerz.dev', idea: 'Check', took: 0, check: checkMark() }) }).catch(() => null), b: any = await r?.json().catch(() => null); // Without the mark, `took: 0` passes for a robot, and nothing is kept either.
    return !r ? 'no answer from /api/lead' : !r.ok || !b?.ok ? `${r.status} from /api/lead` : typeof b.check === 'string' ? b.check : null;
  };
  let wrong = online() ? await go() : null;
  if (wrong) { await pause(4000); wrong = await go(); }
  wrong ??= await tryLead();
  return !wrong ? fine('An idea can be sent and saved') : { said: 'An idea could not be saved', found: [{ key: 'form', bad: true, title: 'Ideas from the form can\'t be saved', means: 'Visitors who press Send get an error and are asked to write an email instead. Some will just leave.', todo: `Pause the ads, then give this to Claude Code: saving an idea fails with ${wrong}.` }] };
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
/** Whether the last email to Alex arrived. Spam looks like arrived to everybody but Alex. */
export const notice: Check = async () => {
  const f = await lastNotice();
  if (f !== 'bounced' && f !== 'complained' && f !== 'failed') return fine(!f ? 'No email to you lately' : f === 'delivered' ? 'The last email to you arrived' : 'The last email to you is on its way');
  return { said: 'Emails to you come back', found: [{ key: 'notice', bad: true, title: 'Emails to you don\'t arrive', means: f === 'complained' ? 'One was marked as spam in your mailbox, and then Resend sends nothing more there. New ideas are in the admin, but you get no notice.' : 'New ideas are in the admin, but you get no notice.', todo: 'Open resend.com, Suppressions, and take your own address off that list. Until then, look in the admin.' }] };
};
/** Google's script brings the costs every hour, and with them comes the hourly check. When it stops, nobody would notice. */
export const hourly: Check = async () => {
  const at = (await one(`SELECT value #>> '{}' AS at FROM settings WHERE key = 'ads_seen'`))?.at as string | undefined, quiet = at ? (Date.now() - +new Date(at)) / 3_600_000 : 0;
  return { said: !at ? 'Google\'s script isn\'t connected, so this runs once a day' : quiet < 26 ? 'Google\'s script comes every hour' : `Google's script last came ${many(Math.floor(quiet / 24), 'day')} ago`, found: quiet > 26 ? [{ key: 'hourly', bad: false, sig: at, title: 'Google\'s script no longer comes', means: 'The costs in the admin stand still, and the site is checked once a day instead of every hour.', todo: 'If you stopped it, all is well. If not, open Tools, Bulk actions, Scripts in Google Ads and look at its last runs.' }] : [] };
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

/** Instagram's key lasts 60 days. This renews it when it is a week old (instagram.ts) and says when nothing comes in or goes out there any more. Only runs once its keys are in Vercel.
 * A renewal Meta says no to, and a key with less than a week left, are each told once. A key that stopped working is broken: told every day until it works. */
export const instagram: Check = async () => {
  const day = (t: string) => new Date(t).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'America/New_York' });
  const broken = (why: string): Seen => ({ said: `Doesn't work: ${why}`, found: [{ key: 'instagram', bad: true, title: 'Instagram has stopped working here', means: 'New messages there don\'t reach your inbox, and you can\'t answer from it. They are still in the Instagram app, so answer there.', todo: why }] });
  let s; try { s = await keepAlive(); } catch (e) { if (e instanceof Silent || !(e instanceof Fail)) throw e; return broken(e.message); } // A quiet moment at Meta is no news.
  if (s.deaf) return broken(`Meta doesn't send the messages. ${s.deaf}`);
  const left = s.until ? (+new Date(s.until) - Date.now()) / 86_400_000 : 60, ends = s.until ? `The key for Instagram ends on ${day(s.until)}` : 'The key for Instagram could not be renewed', sig = s.until?.slice(0, 10) ?? 'unknown';
  const todo = 'Make a new one at Meta and put it into Vercel as INSTAGRAM_ACCESS_TOKEN, then redeploy (INSTAGRAM-CLICKS.md). The site takes it over and renews it from then on.', found: Found[] = [];
  if (s.failed || left < 21) found.push({ key: 'instagram.key', bad: false, sig, title: ends, means: `${s.failed ? `Meta said no when the site asked for a new key: ${s.failed}` : 'It renews itself every week, but it hasn\'t for a while.'} It tries again every day, and the old key works until then.`, todo: `Nothing yet. If it hasn't renewed itself within a week: ${todo}` });
  if (s.until && left < 7) found.push({ key: 'instagram.ends', bad: false, sig, title: `The key for Instagram ends in ${Math.max(0, Math.ceil(left))} days`, means: `On ${day(s.until)} Instagram stops working in the inbox. Messages are still in the Instagram app.`, todo });
  return { said: `Connected as @${s.username}${s.until ? `, the key works until ${day(s.until)}${s.at ? `, renewed on ${day(s.at)}` : ''}` : ''}${s.failed ? '. The last renewal failed' : ''}`, found };
};

/** WhatsApp's key from a system user doesn't end by itself, but it can be taken back at Meta. So it is asked for every day. A key that ends (Meta's debug_token says when) is warned about a week before. */
export const whatsapp: Check = async () => {
  let s; try { s = await waCheck(); } catch (e) { if (e instanceof Silent || !(e instanceof Fail)) throw e; return { said: `Doesn't work: ${e.message}`, found: [{ key: 'whatsapp', bad: true, title: 'WhatsApp has stopped working here', means: 'New messages there don\'t reach your inbox, and you can\'t answer from it. Open WhatsApp Manager at Meta to answer meanwhile.', todo: `${e.message} The steps are in WHATSAPP-CLICKS.md.` }] }; }
  const day = (t: number) => new Date(t).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'America/New_York' }), left = s.ends ? (s.ends - Date.now()) / 86_400_000 : Infinity;
  return { said: `Connected as ${s.number}, the key ${s.ends ? `works until ${day(s.ends)}` : 'doesn\'t end'}`, found: left < 7 ? [{ key: 'whatsapp.key', bad: false, sig: new Date(s.ends!).toISOString().slice(0, 10), title: `The key for WhatsApp ends on ${day(s.ends!)}`, means: 'Then WhatsApp stops working in the inbox. This key was made with an end date; a system user\'s key with "Never" doesn\'t end.', todo: 'Make a new key for the system user at Meta with "Never" and put it into Vercel as WHATSAPP_ACCESS_TOKEN, then redeploy (WHATSAPP-CLICKS.md).' }] : [] };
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
  // A payment Stripe called "on its way" (stripe.ts `delayed_at`, Affirm or Klarna) may take days to end, so it counts only after three, and its two messages may be the ones not sent.
  const n = (await one(`SELECT count(*) FILTER (WHERE waiting_since < now() - interval '1 hour' AND delayed_at IS NULL)::int AS paid, count(*) FILTER (WHERE delayed_at < now() - interval '3 days')::int AS slow, count(*) FILTER (WHERE waiting_since IS NULL AND created_at < now() - interval '26 hours')::int AS old FROM checkouts WHERE status = 'open'`))!;
  if (!n.paid && !n.old && n.slow) return { said: 'A payment is on its way for days', found: [{ key: 'payments', bad: true, title: `${many(n.slow, 'payment')} on the way for over three days`, means: 'Stripe said the money was on its way. Their page still says "Confirming", and it isn\'t marked as paid.', todo: 'Look at the payment in Stripe. If it succeeded or failed there, open Developers, Webhooks: www.gerz.dev/api/stripe needs checkout.session.async_payment_succeeded and checkout.session.async_payment_failed. Add them, and send that message again.' }] };
  return { said: n.paid || n.old ? 'Stripe\'s messages don\'t arrive' : 'No payment is stuck', found: n.paid || n.old ? [{ key: 'payments', bad: true, title: n.paid ? `${many(n.paid, 'card payment')} not booked` : 'Stripe\'s messages don\'t arrive', means: n.paid ? 'A client paid, but their page still says the payment is on its way.' : 'When a client pays by card, it won\'t be marked as paid.', todo: 'In Stripe, open Developers, Webhooks. Look at the failed messages to www.gerz.dev/api/stripe and send them again.' }] : [] };
};

/** Days until the certificate ends, or null when nobody answers. It may be wrong in other ways; loading the pages notices that. */
const certificate = (site: string) => new Promise<number | null>((done) => {
  const u = new URL(site), s = tls({ host: u.hostname, port: Number(u.port) || 443, servername: /^[\d.]+$/.test(u.hostname) ? undefined : u.hostname, rejectUnauthorized: false, timeout: 8000 }, () => { const end = Date.parse(s.getPeerCertificate().valid_to); s.destroy(); done(Number.isFinite(end) ? (end - Date.now()) / 86_400_000 : null); });
  s.on('error', () => done(null)); s.on('timeout', () => { s.destroy(); done(null); });
});
/** The word in the third place stands in the finished page (data-page) and says which version it is. Names as in vercel.json. */
const PAGES: [path: string, name: string, version?: string][] = [['/', 'the home page'], ['/build', 'the page for ads', 'any'], ['/build?utm_campaign=Booking-sites', 'the page for ads (Booking-sites)', 'Booking-sites'], ['/build?utm_campaign=App-ideas', 'the page for ads (App-ideas)', 'App-ideas'], ['/build?utm_campaign=New-website', 'the page for ads (New-website)', 'New-website'], ['/build?utm_campaign=Picture-ads', 'the page for ads (Picture-ads)', 'film'], ['/build?utm_campaign=Instagram-ads', 'the page for ads (Instagram-ads)', 'film'], ['/build?utm_campaign=Reddit-ads', 'the page for ads (Reddit-ads)', 'film'], ['/build?utm_campaign=YouTube-ads', 'the page for ads (YouTube-ads)', 'film'], ['/build?utm_campaign=Video-ads', 'the page for ads (Video-ads)', 'film'], ['/build?utm_campaign=Local-visits&utm_content=Booking-sites', 'the page for ads (Local-visits, Booking-sites)', 'Booking-sites'], ['/build?utm_campaign=Local-visits&utm_content=App-ideas', 'the page for ads (Local-visits, App-ideas)', 'App-ideas'], ['/build?utm_campaign=Local-visits&utm_content=New-website', 'the page for ads (Local-visits, New-website)', 'New-website'], ['/build?utm_campaign=Local-visits', 'the page for ads (Local-visits)', 'any'], ['/examples/salon', 'the example salon'], ['/login', 'the client login'], ['/admin', 'the admin']];
/** Opens the main pages like a visitor, with the script each of them needs: without it the page stays empty although it answers. */
export const site: Check = async () => {
  if (!online()) return fine('Pages are only checked on the real site');
  const at = SITE(), get = (p: string, method = 'GET') => fetch(new URL(p, at), { method, signal: AbortSignal.timeout(8000), headers: { 'user-agent': 'gerz.dev daily check' } }).catch(() => null), scripts = new Map<string, Promise<boolean>>();
  const loads = (js: string) => scripts.get(js) ?? scripts.set(js, get(js, 'HEAD').then((r) => !!r?.ok && /javascript/.test(r.headers.get('content-type') ?? ''))).get(js)!;
  const wrong = new Set<string>(); // Opens, but with the headline of another campaign.
  const works = async ([p, , version]: (typeof PAGES)[number]) => { const r = await get(p), html = r?.ok ? await r.text().catch(() => '') : '', js = [...html.matchAll(/<script[^>]+type="module"[^>]+src="([^"]*(?:assets|src)\/[^"]+)"/g)].map((m) => m[1]); wrong.delete(p); if (version && r?.ok && !(html.includes(`data-page="${version}"`) && /<h1[^>]*>\s*(<[^>]+>\s*)*[^<\s]/.test(html))) wrong.add(p); return /id="root"/.test(html) && js.length > 0 && (await Promise.all(js.map(loads))).every(Boolean); };
  // Every hour means many chances for a bad moment, so the second look comes a little later.
  const look = async (l: typeof PAGES) => (await Promise.all(l.map(async (p) => ((await works(p)) && !wrong.has(p[0]) ? null : p)))).filter((p) => p !== null);
  let odd = await look(PAGES); if (odd.length) { await pause(6000); scripts.clear(); odd = await look(odd); }
  const other = odd.filter(([p]) => wrong.has(p)), down = odd.filter(([p]) => !wrong.has(p));
  const real = at === 'https://www.gerz.dev', days = at.startsWith('https:') ? (await Promise.all([at, ...(real ? ['https://gerz.dev'] : [])].map(certificate))).filter((d) => d !== null) : [], least = days.length ? Math.floor(Math.min(...days)) : null;
  const ads = down.some(([p]) => p.startsWith('/build')), home = down.some(([p]) => p === '/');
  return { said: `${PAGES.length - down.length} of ${PAGES.length} pages open${least === null ? '' : `, certificate good for ${many(least, 'day')}`}`, found: [
    ...(down.length ? [{ key: 'site', bad: true, title: down.length === PAGES.length ? 'gerz.dev doesn\'t open' : `${down[0][1][0].toUpperCase()}${down[0][1].slice(1)}${down.length > 1 ? ` and ${many(down.length - 1, 'more page')}` : ''} ${down.length > 1 ? 'don\'t' : 'doesn\'t'} open`, means: ads || home ? 'Visitors see an error or an empty page, also those you pay for.' : 'Visitors notice nothing, but you or your clients can\'t get in.', todo: `${ads || home ? 'Pause the ads. ' : ''}In Vercel, open Deployments and choose Instant Rollback to the last one that worked. These failed: ${down.map(([p]) => p).join(', ')}.` }] : []),
    ...(other.length ? [{ key: 'site.version', bad: true, title: `${other[0][1][0].toUpperCase()}${other[0][1].slice(1)}${other.length > 1 ? ` and ${many(other.length - 1, 'more page')}` : ''} ${other.length > 1 ? 'show' : 'shows'} the wrong version`, means: 'People who click the ad see a page that doesn\'t answer what they searched for.', todo: `Give this to Claude Code: ${other.map(([p]) => p).join(', ')} answers with the wrong page. In Vercel, Instant Rollback brings back the last release that was right.` }] : []),
    ...(least !== null && least < 7 ? [{ key: 'site.certificate', bad: true, title: least < 0 ? 'The certificate of gerz.dev has run out' : `The certificate of gerz.dev ends in ${many(least, 'day')}`, means: least < 0 ? 'Browsers warn visitors away from the site.' : 'After that, browsers warn visitors away from the site.', todo: 'In Vercel, open Settings, Domains. It normally renews by itself, so something there needs attention. Check that the DNS records at Namecheap are unchanged.' }] : []),
  ] };
};

/** The sites of clients with care. */
export const care: Check = () => lookAfter(online(), SITE());

/** A visitor's browser said that the script of the page stopped before the page came to life (src/early.js). */
export const STOPPED = "browser: the page's script stopped";
/** Where an error counts as repeated: see `noticed` in watch.ts. */
export const errors: Check = async () => {
  const rows = await q(`SELECT what, sum(count)::int AS n, max(enough) AS enough, bool_or(what LIKE 'lead:%' OR what LIKE 'browser:%') AS form FROM watch_errors WHERE last_at > now() - interval '24 hours' GROUP BY what ORDER BY n DESC`), over = rows.filter((r) => r.n >= r.enough), all = rows.reduce((t, r) => t + r.n, 0);
  const list = (l: typeof rows) => l.slice(0, 5).map((r) => `${r.what.replace(/^browser: /, '')} (${r.n === 1 ? 'once' : `${r.n} times`})`).join('; '), f = over.filter((r) => r.form && r.what !== STOPPED), page = over.filter((r) => r.what === STOPPED), rest = over.filter((r) => !r.form);
  return { said: all ? `${many(all, 'error')} in the last day` : 'No errors in the last day', found: [
    ...(f.length ? [{ key: 'errors.form', bad: true, title: 'The idea form fails for visitors', means: 'Somebody pressed Send and it didn\'t go through. Their idea may be lost, unless they tried again or wrote an email.', todo: `Send a test idea at www.gerz.dev first. If it arrives, this was only somebody's bad connection. If it doesn't, pause the ads and give this to Claude Code: ${list(f)}. This note leaves after a day without errors.` }] : []),
    ...(page.length ? [{ key: 'errors.page', bad: true, title: 'The page stops working in visitors\' browsers', means: `${page[0].n} visitors saw the page, but nothing on it moved. Whoever pressed Send was offered to write an email instead.`, todo: 'Open www.gerz.dev/build on your phone and tap a project. If it opens, these were old browsers. If nothing happens, pause the ads, and in Vercel, under Deployments, choose Instant Rollback. This note leaves after a day without it.' }] : []),
    ...(rest.length ? [{ key: 'errors', bad: true, title: 'Something on the server keeps failing', means: 'Whoever used it read "Something went wrong on our side". It may have been you or a client.', todo: `Give this to Claude Code: ${list(rest)}. This note leaves after a day without errors.` }] : []),
  ] };
};
