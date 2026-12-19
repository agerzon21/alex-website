import { syncCosts } from './providers.js';
import { forgetLedger } from './ledger.js';
import { solved } from './care.js';
import { one, q, type Row } from './db.js';
import { later } from './later.js';
import { connected } from './instagram.js';
import { connected as whatsappOn } from './whatsapp.js';
import { report, stillWaiting } from './letters.js';
import { MISSED, sendEmail, tellAlex } from './mail.js';
import { backOn, open as openNow } from './platform.js';
import { unfinished } from './portal.js';
import { sweep as sweepLogins } from './secretbox.js';
import { tidy } from './stats.js';
import { pushes } from './push.js';
import { backfillSigned } from './signed.js';
import { careReminders } from './careflow.js';
import { Fail, json, limit as allow, sha, tally, who } from './util.js';
import { readSearch } from './search-console.js';
import * as checks from './watch-checks.js';
import { onVercel, production, release } from './host.js';
import type { Found, Seen } from './watch-checks.js';

/**
 * Looks after the site by itself: once a day through Vercel (vercel.json, GET /api/watch), whenever Alex asks for it, and at once when an error repeats.
 * What is wrong is written down in watch_problems, shown on top of the admin's first page, and sent to Alex: each problem at most once a day, and once more when it works again.
 * The sites of clients with care are looked at too (care.ts): of each problem there, Alex hears once, and once when it is over.
 * Every hour, `hourly` looks only at what a visitor's idea needs on its way to Alex.
 * Nothing wrong: no email. Anybody may call /api/watch. It answers the same every time, and more than one call an hour does nothing.
 */
type Name = Exclude<keyof typeof checks, 'SITE' | 'used' | 'recall' | 'STOPPED'>;
const NAMES: Name[] = ['database', 'form', 'email', 'notice', 'limit', 'lost', 'incoming', 'assistant', 'instagram', 'whatsapp', 'budget', 'requests', 'payments', 'site', 'hourly', 'care', 'errors'];
/** What an idea needs on its way from an ad to Alex. */
const QUICK: Name[] = ['database', 'form', 'email', 'notice', 'limit', 'site', 'errors'];
/** What isn't set up is neither looked at nor shown. */
const names = () => NAMES.filter((n) => (n !== 'instagram' || connected()) && (n !== 'whatsapp' || whatsappOn()));
/** These cost a little, so they rest for so many hours, unless Alex asks or they fail. */
const DEAR: Partial<Record<Name, number>> = { email: 5.5, assistant: 20 };
const AGAIN: Record<string, string> = { offsite: 'The backup outside our host works again.', database: 'The database answers again.', 'database.tables': 'The database has everything it needs again.', form: 'Ideas from the form are saved again.', email: 'Emails go out again.', notice: 'Emails reach you again.', assistant: 'The assistant works again.', instagram: 'Instagram messages arrive again.', whatsapp: 'WhatsApp messages arrive again.', requests: 'No change for a client is stuck any more.', payments: "Stripe's messages arrive again.", 'payments.keys': 'Clients can pay by card again.', site: 'All pages open again.', 'site.version': 'Every ad leads to its own page again.', 'site.certificate': 'The certificate is good again.', 'errors.page': "The page didn't stop in anybody's browser for a day.", 'errors.form': 'The idea form had no more errors for a day.', errors: 'The server had no more of these errors for a day.' };
/** Only the real site writes to Alex. A preview or this Mac shows problems in the admin and stays quiet. */
const real = () => (onVercel() ? process.env.VERCEL_ENV !== 'preview' : production()) || !!process.env.WATCH_SITE;
const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms)), soon = <T>(work: Promise<T>, ms: number): Promise<T> => Promise.race([work, wait(ms).then(() => { throw new Error('no answer'); })]);
const clock = (t: string | number) => new Date(t).toLocaleString('en-US', { weekday: 'long', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' });

/* ---------- Emails to Alex ---------- */
const broken = (l: Pick<Found, 'title' | 'means' | 'todo'>[]) => report(l.length === 1 ? l[0].title : `${l[0].title}, and ${l.length - 1} more`, l.map((p) => ({ title: p.title, lines: [['What it means', p.means], ['What to do', p.todo]] })));

/** The database can't be reached, so nothing can be counted or looked up. The key makes Resend drop every copy of this email for a day, whoever asks for it; for that, the words have to stay the same. */
const DARK: Pick<Found, 'title' | 'means' | 'todo'> = { title: "The database doesn't answer", means: "Ideas from the form can't be saved, and nobody can sign in. The pages themselves still open.", todo: 'Pause the ads. Open console.neon.tech, project gerz-dev-db: if it says that a limit is used up, choose the paid plan. Otherwise look at neonstatus.com. If you get no email about this tomorrow morning, it works again.' };
let dark: { since: string; told: boolean } | null = null;
async function outage() {
  if (!real()) return;
  dark ??= { since: new Date().toISOString(), told: false };
  if (dark.told) return;
  const day = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' }), to = (process.env.ADMIN_EMAIL ?? 'alex@gerz.dev').split(',').at(-1)!.trim();
  // Sending also counts the email in the database, which may take forever now. By then it is out.
  await soon(sendEmail({ ...broken([DARK]), to, from: 'gerz.dev <site@gerz.dev>', key: `gerz-watch-${sha(to).slice(0, 8)}-${day}` }), 12_000).then(() => { dark!.told = true; }, (e) => { if (e.message === 'no answer') dark!.told = true; else console.error('outage not told:', e.message); });
}
export const wasDark = () => !!dark;
/** Called as long as this server remembers an outage. Once the database answers, it is written down as a problem like any other, and so it also ends like one. */
export async function light() {
  const d = dark; if (!d) return;
  const r = await soon(one(`INSERT INTO watch_problems AS w (key, bad, title, means, todo, since, told_at) VALUES ('database', true, $1, $2, $3, $4, CASE WHEN $5 THEN now() END) ON CONFLICT (key) DO UPDATE SET open = true, since = EXCLUDED.since, told_at = EXCLUDED.told_at WHERE w.told_at IS NULL OR w.told_at < now() - interval '20 hours' RETURNING key`, [DARK.title, DARK.means, DARK.todo, d.since, d.told]), 6000).catch(() => null);
  if (r === null || dark !== d) return;
  dark = null;
  if (r) await conclude({ database: { said: '', found: [] } });
}

/**
 * The copy outside the host (offsite.ts): a problem like any other, so Alex hears it by email at most once a day and on their devices, and once more when copies work again.
 * `error` holds no secret (offsite.ts takes them out); null means the last copy worked.
 */
export function offsiteProblem(error: string | null) {
  const found: Found[] = error ? [{ key: 'offsite', bad: true, sig: 'offsite', title: 'The backup outside our host stopped', means: `No copy of the database reached the storage outside our host for 40 minutes or more. The site itself still works. What it said: ${error}`, todo: 'Look at the storage account (Cloudflare R2 or Backblaze B2): is the key still valid and the bucket there? Check the OFFSITE_ settings in the host\'s env. Copies start again by themselves every 15 minutes.' }] : [];
  return conclude({ offsite: { said: error ? 'failed' : 'fine', found } } as Partial<Record<Name, Seen>>);
}

/* ---------- What was found ---------- */
/** Writes down what is wrong now and what no longer is, and tells Alex what they don't know yet. Checks that didn't run leave their problems as they were. */
async function conclude(seen: Partial<Record<Name, Seen>>) {
  const found = Object.values(seen).flatMap((s) => s.found);
  for (const f of found) await q(`INSERT INTO watch_problems AS w (key, bad, sig, title, means, todo) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (key) DO UPDATE SET since = CASE WHEN w.open THEN w.since ELSE now() END, open = true, bad = EXCLUDED.bad, sig = EXCLUDED.sig, title = EXCLUDED.title, means = EXCLUDED.means, todo = EXCLUDED.todo`, [f.key, f.bad, f.sig ?? '', f.title, f.means, f.todo]);
  const over = await q(`UPDATE watch_problems SET open = false WHERE open AND split_part(key, '.', 1) = ANY($1) AND NOT key = ANY($2) RETURNING *`, [Object.keys(seen), found.map((f) => f.key)]);
  if (found.some((f) => f.bad)) await later(pushes()); // The site alarm on Alex's devices too (push.ts), here and on the real site alike.
  if (!real()) return;
  // Marked first, so two checks at the same moment don't both write. If the email doesn't go out, the mark is taken back.
  const news = await q(`UPDATE watch_problems w SET told_at = now(), told_sig = w.sig FROM (SELECT key, told_at, told_sig FROM watch_problems WHERE open AND (told_at IS NULL OR told_at < now() - interval '22 hours') AND ((bad AND key NOT LIKE 'care.%') OR told_sig IS DISTINCT FROM sig) FOR UPDATE) old WHERE w.key = old.key RETURNING w.*, old.told_at AS at_before, old.told_sig AS sig_before`);
  news.sort((a, b) => Number(b.bad) - Number(a.bad));
  if (news.length && !(await tellAlex(broken(news as Found[]), undefined, 'always'))) for (const p of news) await q(`UPDATE watch_problems SET told_at = $2, told_sig = $3 WHERE key = $1`, [p.key, p.at_before, p.sig_before]);
  const client = (p: Row) => p.key.startsWith('care.'), again = (p: Row) => AGAIN[p.key] ?? (client(p) ? solved(p as Found) : `Solved: ${p.title}`);
  // Email that was broken couldn't be told while it was, so it is told afterwards.
  const back = over.filter((p) => (p.bad || client(p)) && (p.key === 'email' || (p.told_at && +new Date(p.told_at) >= +new Date(p.since))));
  if (!back.length) return;
  const since = new Date(Math.min(...back.map((p) => +new Date(p.since)))).toISOString(), ideas = back.every(client) ? 0 : (await one(`SELECT count(*)::int AS n FROM messages WHERE subject = 'From your website' AND direction = 'in' AND created_at > $1`, [since]))!.n;
  // The email about it said to pause the ads, so this one says to start them again.
  const paused = back.some((p) => /Pause the ads/.test(String(p.todo)));
  const m = report(back.length === 1 ? again(back[0]) : 'It works again', back.map((p, i) => ({ title: again(p), lines: [['', `It was noticed on ${clock(p.since)}.`], ...(i === back.length - 1 && ideas ? [['', `Since then, ${ideas === 1 ? 'one idea' : `${ideas} ideas`} came in. Check in the inbox that everybody has an answer.`] as [string, string]] : []), ...(i === back.length - 1 && paused ? [['', 'If you paused the ads, turn them on again.'] as [string, string]] : [])] })));
  if (!(await tellAlex(m, undefined, 'always'))) await q(`UPDATE watch_problems SET open = true WHERE key = ANY($1)`, [back.map((p) => p.key)]);
}

interface State { at: string; /** When all of them were last looked at, not only those of every hour. */ whole?: string; checks: { name: string; said: string }[]; dear?: Partial<Record<string, string>>; used?: typeof checks.used }
const state = async () => (await one(`SELECT value FROM settings WHERE key = 'watch'`))?.value as State | undefined;
async function run(asked: boolean, only?: Name[]) {
  // Neon may be asleep, and one bad moment is no outage. It writes, because a full database still answers questions.
  for (let i = 0; ; i++) { try { await soon(q(`INSERT INTO settings VALUES ('pulse', to_jsonb(now())) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`), 8000); break; } catch (e) { if (i) { console.error('watch: no database:', (e as Error).message); return outage(); } await wait(4000); } }
  await light();
  const list = names().filter((n) => !only || only.includes(n)), missed = +((await one(`SELECT reset_at - interval '2 days' AS at FROM throttle WHERE key = $1 AND reset_at > now()`, [MISSED]))?.at ?? 0);
  const before = await state(), open = (await q(`SELECT split_part(key, '.', 1) AS name FROM watch_problems WHERE open`)).map((r) => r.name), dear = { ...before?.dear }, seen: Partial<Record<Name, Seen>> = {}, said: Record<string, string> = {};
  checks.recall(before?.used ?? null);
  const look = async (name: Name) => {
    if (DEAR[name] && !asked && !open.includes(name) && !(name === 'email' && missed > +new Date(dear.email ?? 0)) && Date.now() - +new Date(dear[name] ?? 0) < DEAR[name]! * 3_600_000) return;
    try { const s = await checks[name](); seen[name] = s; said[name] = s.said; if (DEAR[name]) dear[name] = new Date().toISOString(); }
    catch (e) { console.error(`watch, ${name}:`, e); said[name] = "Couldn't be checked"; await count(describe(e, `watch/${name}`), 3).catch(() => {}); }
  };
  await Promise.all(list.filter((n) => n !== 'limit' && n !== 'errors').map(look));
  await look('limit'); await look('errors');
  const at = new Date().toISOString(), now: State = { at, whole: only ? before?.whole ?? before?.at : at, dear, used: checks.used, checks: names().map((name) => ({ name, said: said[name] ?? before?.checks.find((c) => c.name === name)?.said ?? '' })) };
  await q(`INSERT INTO settings VALUES ('watch', $1::jsonb) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [JSON.stringify(now)]);
  await conclude(seen);
  if (only) return;
  await q(`DELETE FROM watch_errors WHERE day < current_date - 30`);
  await tidy();
  await unfinished().catch((e) => console.error('watch, unfinished steps:', e.message));
  await sweepLogins().catch((e) => console.error('watch, login box:', e.message)); // Unread logins delete themselves after 7 days (secretbox.ts).
  // A day without a check: the database was away at that hour, or Vercel skipped it. Either way Alex hears that it is over.
  if (before && real() && Date.now() - +new Date(before.whole ?? before.at) > 25.5 * 3_600_000) await tellAlex(report('The daily check runs again', [{ title: 'The daily check runs again.', lines: [['', `It last finished on ${clock(before.whole ?? before.at)}. If you got an email that the database doesn't answer: it does now.`]] }]), undefined, 'always');
  // Last, so a slow Google never keeps the steps above from their turn.
  await readSearch().catch((e) => console.error('watch, search console:', e.message)); // Once a day, what people searched on Google (search-console.ts).
}

/* ---------- Answers that wait ---------- */
const HOUR = 3_600_000;
/**
 * Everybody was promised an answer within 24 hours. A notice can be missed on a workday, or not arrive at all. So Alex hears again after 4 hours, 4 hours before the day is over, and a last time a day later.
 * Looks every hour while the ads run (they send their numbers then), and once in the morning with the daily check, which names everybody whose time is over before the next one. Not at night, and not while the calendar says that Alex is away.
 * Emails from strangers are left out, as in `heard` (mail.ts): most of those sell something.
 */
export async function waiting(daily = false, now = new Date()): Promise<void> {
  const hour = Number(now.toLocaleString('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: 'America/New_York' }));
  if (!real() || hour < 6 || hour >= 22) return;
  const told: string[] = [];
  try {
    if (await backOn()) return;
    const missed = !!(await one(`SELECT 1 FROM throttle WHERE key = $1 AND reset_at > now()`, [MISSED])), first = missed ? 0 : daily ? 0.5 : 4; // After a notice that didn't go out, everybody is named at once.
    const list = (await openNow(now)).filter((t) => t.by).map((t) => ({ ...t, since: +new Date(t.by!) - 24 * HOUR })), known = new Map((await q(`SELECT t.id::int, COALESCE(NULLIF(p.name, ''), p.email, p.phone) AS name, p.phone, p.mail_bad IS NOT NULL AND t.channel NOT IN ('whatsapp','instagram') AS bad FROM threads t JOIN people p ON p.id = t.person_id WHERE t.id = ANY($1)
      AND (t.channel <> 'email' OR EXISTS (SELECT 1 FROM messages m JOIN threads o ON o.id = m.thread_id WHERE o.person_id = p.id AND m.direction = 'out' AND m.status <> 'failed'))`, [list.map((t) => t.id)])).map((r) => [r.id, r]));
    const late = list.flatMap((t) => { const p = known.get(t.id), step = [first, 20, 44].filter((h) => +now - t.since >= h * HOUR).length; return p && step ? [{ ...t, step, name: String(p.name ?? ''), phone: String(p.phone ?? ''), bad: p.bad === true }] : []; });
    let news = false;
    for (const t of late) { const key = `waits:${t.id}:${t.since}:${t.step}`; if ((await tally(key, 5 * 86_400)) === 1) { news = true; told.push(key); } }
    if (!news || (await tellAlex(stillWaiting(late, now), undefined, 'always'))) { if (missed) await q(`DELETE FROM throttle WHERE key = $1`, [MISSED]); return; }
  } catch (e) { console.error('watch, waiting:', (e as Error).message); }
  if (told.length) await q(`DELETE FROM throttle WHERE key = ANY($1)`, [told]).catch(() => {}); // It didn't go out, so the next look tries again.
}

/* ---------- Errors ---------- */
/** The kind of error and the place in our code. Never its words: they can repeat what somebody typed. */
export function describe(e: unknown, path: string) {
  const x = (e ?? {}) as { name?: string; code?: unknown; table?: string; column?: string; constraint?: string; message?: string; stack?: string }, route = path.split('/').slice(0, 5).map((s) => (/^[a-z-]{1,20}$/.test(s) ? s : ':id')).join('/');
  const own = /^(Cannot read properties of (undefined|null) \(reading '[\w$]+'\)|[\w$.]+ is not (a function|defined|iterable))$/.test(x.message ?? '') ? x.message : '', place = x.stack?.split('\n').filter((l) => /^\s+at /.test(l)).map((l) => l.match(/\b((?:server|shared)\/[\w-]+\.[jt]s:\d+)/)?.[1]).find(Boolean);
  const word = (s: unknown) => (/^[\w-]{1,60}$/.test(String(s ?? '')) ? String(s) : '');
  return `${route}: ${[word(x.name) || 'Error', word(x.code), [x.table, x.column || x.constraint].map(word).filter(Boolean).join('.'), own, place && `at ${place}`].filter(Boolean).join(', ')}`;
}
const count = async (what: string, enough: number) => (await soon(one(`INSERT INTO watch_errors AS w (day, what, enough) VALUES (current_date, $1, $2) ON CONFLICT (day, what) DO UPDATE SET count = w.count + 1, last_at = now() RETURNING count`, [what, enough]), 6000))!.count >= enough;
/** Every unexpected error passes here (app.ts). Three of a kind in a day are told at once; of the idea form, the first, because each may be a lost client. */
export async function noticed(e: unknown, path: string) {
  for (const again of [true, false]) {
    try { if (await count(describe(e, path), path === 'lead' ? 1 : 3)) await conclude({ errors: await checks.errors() }); return; }
    catch (x) { console.error('watch:', (x as Error).message); if (again) await wait(3000); }
  }
  await outage();
}
/** POST /api/trouble: a visitor's browser says that sending an idea failed, or with the word "script", that the page's script stopped. Counts once a day per visitor and takes nothing else from them; two visitors are enough. One is enough to look whether everything works. */
export async function trouble(req: Request) {
  const from = who(req), script = (await req.text()).slice(0, 20) === 'script';
  await later((async () => {
    try { if ((await soon(tally(`trouble:${script ? 'script:' : ''}${from}`, 86_400), 6000)) === 1 && (await count(script ? checks.STOPPED : "browser: a visitor's browser couldn't send an idea", 2))) await conclude({ errors: await checks.errors() }); } catch (e) { await noticed(e, 'trouble'); }
    await hourly();
  })(), 8000);
  return json({ ok: true });
}

/* ---------- Asking for it ---------- */
let last = 0, lastQuick = 0;
/** One look an hour, whoever asks, and one right after each release, which is when things break. */
const turn = (what: string) => soon(tally(`${what}${release() ? `:${release().slice(-16)}` : ''}`, 3300), 8000).catch(() => 0);
/** Called by Google's script every hour, by visitors (`quiet`: only now and then, so that it costs them nothing), and when a browser had trouble. Costs no email but one to Resend's test address every six hours. */
export async function hourly(quiet = false) {
  if (!real() || (quiet && Date.now() - lastQuick < 600_000)) return;
  if (quiet) lastQuick = Date.now();
  const n = await turn('watch:quick');
  if (n > 1 || (!n && Date.now() - last < 600_000)) return;
  last = lastQuick = Date.now(); await run(false, QUICK).catch((e) => noticed(e, 'watch'));
}
/** What Google's script should write to Alex, because our own emails don't reach them: everything that is broken, at most once a day each, and how many ideas wait. Also ideas that nobody opened for eight hours, as when the notice is in spam. Numbers only, no names. */
export async function byGoogle(now = new Date()): Promise<Pick<Found, 'title' | 'means' | 'todo'>[]> {
  if (!real()) return [];
  const open = await q(`SELECT key, title, means, todo FROM watch_problems WHERE open AND bad AND key NOT LIKE 'care.%' ORDER BY key NOT IN ('email', 'notice'), since`), mute = open.some((p) => p.key === 'email' || p.key === 'notice'), tell: Pick<Found, 'title' | 'means' | 'todo'>[] = [];
  if (mute) for (const { key, ...p } of open) if ((await tally(`google:${key}`, 79_200)) === 1) tell.push(p as Found);
  const hour = Number(now.toLocaleString('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: 'America/New_York' }));
  if (!mute && (hour < 8 || hour >= 22)) return tell;
  let n = 0; for (const t of await q(`SELECT id FROM threads WHERE channel = 'site' AND folder = 'inbox' AND unread AND last_at BETWEEN now() - interval '3 days' AND now() - $1 * interval '1 hour'`, [mute ? 0 : 8])) if ((await tally(`google:idea:${t.id}`, 5 * 86_400)) === 1) n++;
  if (n) tell.push({ title: n === 1 ? 'A new idea is waiting in the admin' : `${n} new ideas are waiting in the admin`, means: mute ? 'You got no notice about it, because our own emails don\'t reach you right now.' : 'Nobody has opened it for eight hours. If you saw no notice, it may be in your spam.', todo: `Open www.gerz.dev/admin and answer.${mute ? '' : ' If the notice was in spam, mark it as not spam and add site@gerz.dev to your contacts.'}` });
  return tell;
}
/** GET /api/watch, for Vercel's daily call and for anybody else. Says nothing about what it finds, or whether it looked. */
export async function watch() {
  await later((async () => {
    const n = await turn('watch');
    if (n > 1 || (!n && Date.now() - last < 600_000)) return; // Without a database, this server remembers by itself.
    // What each provider's own API says a month cost, for those whose key is set (providers.ts), beside the rest so the 60 seconds are enough. It never throws and its notes name no key.
    last = Date.now(); const costs = syncCosts().then(() => forgetLedger()).catch(() => console.error('provider costs: the sync broke off'));
    await run(false).catch((e) => noticed(e, 'watch')); await waiting(true);
    await backfillSigned().catch((e) => noticed(e, 'signed copies')); // Accepted proposals without a signed copy get one (signed.ts).
    await careReminders().catch((e) => noticed(e, 'care reminders')); // A week before the first charge of care agreed with a proposal (careflow.ts).
    await costs;
  })(), 50_000);
  return json({ ok: true });
}
/** GET admin/watch: how things stand. POST: look again now. */
export async function watching(post: boolean) {
  if (post) { await allow('watch:asked', 12, 3600); await run(true); if (dark) throw new Fail(503, DARK.title); }
  const s = await state(), missed = !!s && Date.now() - +new Date(s.whole ?? s.at) > 25.5 * 3_600_000;
  // Vercel doesn't repeat a daily call that got lost.
  if (missed && real() && (await tally('watch', 3300)) === 1) await later(run(false));
  return { at: s?.at ?? null, missed, checks: s?.checks ?? [], problems: await q(`SELECT key, bad, title, means, todo, since, told_at IS NOT NULL AND told_at >= since AS told FROM watch_problems WHERE open ORDER BY bad DESC, since`), mails: real() };
}
