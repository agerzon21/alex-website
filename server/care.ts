import type { CareInfo } from '../src/shared/platform.js';
import { monthly } from '../src/shared/parts.js';
import { NO_CREDIT } from '../src/site/pricing.js';
import { one, q, tx, type Row } from './db.js';
import { WHOLE, walk } from './html.js';
import { first, tame } from './letters.js';
import { dayOf, named, TZ } from './next.js';
import { day, no, TODAY } from './shapes.js';
import { publicUrl, Shut, siteGet, type Page } from './site-get.js';
import { Fail } from './util.js';
import type { Found, Seen } from './watch-checks.js';

/**
 * Looks after the sites of clients with care: part of the daily check (watch.ts), which also writes to Alex. One email when something is wrong, one when it is fine again.
 * Clients are told nothing by themselves. What was seen each day is kept, and a note about the month is written from it, which waits until Alex opens and sends it.
 * The addresses lead to computers of other people, so they are only opened through site-get.ts.
 */
const DAY = 86_400_000, MANY = 25, TIME = 32_000, pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const IN_CARE = `p.care AND p.phase = 'live'`;
/** In the app stores only the page itself is ours to look at. */
const STORE = /^(apps\.apple\.com|play\.google\.com)$/;
/** Addresses under somebody else's name: their date says nothing about the client. */
const LENT = /\.(vercel\.app|netlify\.app|pages\.dev|workers\.dev|github\.io|web\.app|firebaseapp\.com|wixsite\.com|squarespace\.com|myshopify\.com|webflow\.io|onrender\.com|fly\.dev|herokuapp\.com)$/;
const https = (url: string) => url.replace(/^http:/, 'https:'), hostOf = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; } };
async function each<T>(list: T[], many: number, work: (x: T) => Promise<void>) { let i = 0; await Promise.all(Array.from({ length: Math.min(many, list.length) }, async () => { while (i < list.length) await work(list[i++]); })); }

/* ---------- One site ---------- */
interface Look { state: 'ok' | 'bad' | 'unsure'; why: string; note: string[]; ms: number | null; cert: Page['cert'] }
const WHY: Record<string, [title: string, means: string, todo: string]> = {
  name: ["doesn't open", 'The address leads nowhere.', 'Check that the address is still paid for and that its DNS records are unchanged.'],
  cert: ['has a certificate problem', 'Browsers warn visitors away from the site.', 'Open the domain settings at the hosting company. The certificate normally renews by itself, so something there needs attention.'],
  silent: ["doesn't open", "The server doesn't answer.", 'Look at the hosting company: is it down, or is the project paused?'],
  plain: ["isn't secure", 'It sends visitors to an address without https, and browsers call it "Not secure".', 'Check the redirects and the certificate at the hosting company.'],
  loop: ["doesn't open", 'It sends visitors around in circles.', 'Check the redirects, usually between the address with www and the one without.'],
  closed: ["doesn't open", "It sends visitors to an address that isn't public.", 'Check the redirects at the hosting company. If nobody changed them, the site may have been broken into.'],
  empty: ['is empty', 'It answers, but with an empty page.', 'Look at the last change to the site and go back to the version before.'],
};
const reason = (why: string) => WHY[why] ?? ['shows an error', `It answers with error ${why}.`, 'Look at the last change to the site and go back to the version before. Then look at its logs.'];
const CANT = "The check can't see this site. Open it yourself now and then.";
/** `known`: it opened for us before. Some sites turn every program away, and that alone is no problem; if one that let us in stops doing so, it is. */
export function judge(r: Page | Shut, known: boolean, line: boolean | null): Look {
  const look = (state: Look['state'], why = '', note: string[] = []): Look => ({ state, why, note, ms: null, cert: r instanceof Shut ? null : r.cert });
  if (r instanceof Shut) return (r.why === 'closed' && !r.hop) || (r.why === 'loop' && !known) ? look('unsure', r.why, [CANT]) : look('bad', r.why);
  const h = (k: string) => String(r.headers[k] ?? ''), s = r.status;
  if (s === 429 || /challenge|deny/.test(h('cf-mitigated') + h('x-vercel-mitigated')) || (s === 403 && !known)) return look('unsure', String(s), [CANT]);
  if (s < 200 || s >= 300) return look('bad', String(s));
  const words = walk(r.body, (tag) => (/^(script|style|noscript)$/.test(tag) ? WHOLE : ' ')).replace(/\s+/g, ' ').trim(), zipped = !!h('content-encoding') && h('content-encoding') !== 'identity';
  if (!zipped && !words && !/<(script|img|iframe|svg|canvas|video|meta)\b/i.test(r.body)) return look('bad', 'empty');
  const note = r.plain ? ['On the way to the page, it passes an address without https.'] : [];
  // A page that is put together in the browser, or wasn't read to its end, can't be judged.
  if (line !== null && !STORE.test(r.url.hostname)) {
    const there = /gerz\.dev/i.test(r.body);
    if (line && !there && !zipped && !r.cut && words.length > 200) note.push("The gerz.dev line isn't on the page, though it was agreed.");
    if (!line && there) note.push('gerz.dev stands on the page, though they asked to leave the line out.');
  }
  return { ...look('ok', '', note), ms: r.ms };
}
/** When the address ends, from the registry that keeps it (RDAP). undefined: it can't be read. null: it isn't the client's own. */
let registries: Promise<[string[], string[]][]> | null = null;
export async function runsOut(host: string, ms: number): Promise<string | null | undefined> {
  if (LENT.test(`.${host}`) || STORE.test(host)) return null;
  registries ??= siteGet('https://data.iana.org/rdap/dns.json', { ms, accept: 'application/json' }).then((p) => JSON.parse(p.body).services);
  const parts = host.split('.'), at = (await registries.catch(() => { registries = null; return []; })).find(([ends]) => ends.includes(parts.at(-1)!))?.[1].find((u) => u.startsWith('https:'));
  // The shortest name the registry knows is the one that was bought: not co.uk, but salon.co.uk, and not book.salon.co.uk.
  for (let n = 2; at && n <= Math.min(3, parts.length); n++) {
    const name = parts.slice(-n).join('.'), p = await siteGet(`${at.replace(/\/?$/, '/')}domain/${name}`, { ms, accept: 'application/rdap+json' }).catch(() => null);
    if (p?.status === 404 || p?.status === 400) continue;
    if (p?.status !== 200) return undefined;
    try {
      const d = JSON.parse(p.body), end = Date.parse(d.events?.find((e: Row) => e.eventAction === 'expiration')?.eventDate);
      if (String(d.ldhName).toLowerCase().replace(/\.$/, '') !== name) return undefined;
      if (Number.isFinite(end)) return new Date(end).toISOString().slice(0, 10); // co.uk is known too, but it never ends.
    } catch { return undefined; }
  }
  return undefined;
}

/* ---------- The daily look ---------- */
const middle = (l: number[]) => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)];
/** Above this many milliseconds it is clearly slower than usual. Needs a week to compare with. */
export const tooSlow = (days: { day: string; ms: number }[], from: string, before: string) => { const l = days.filter((d) => d.day >= from && d.day < before).slice(0, 30).map((d) => d.ms); return l.length < 7 ? Infinity : Math.max(middle(l) * 2.5, middle(l) + 1500); };
const SITES = `SELECT p.id::int, p.name, p.url, s.url AS old, s.state, s.checked_at, s.since, s.why, s.note, s.ms, s.cert_until::text, s.cert_soon, s.domain_until::text, s.domain_at, s.slow_since, s.speed_from::text,
    (SELECT json_build_object('credit_line', o.credit_line, 'line_free', o.line_free, 'monthly', o.monthly) FROM proposals o WHERE o.project_id = p.id AND o.status = 'accepted' ORDER BY o.answered_at DESC NULLS LAST, o.id DESC LIMIT 1) AS deal,
    COALESCE((SELECT json_agg(json_build_object('day', d.day::text, 'ms', d.ms) ORDER BY d.day DESC) FROM care_days d WHERE d.project_id = p.id AND d.ok AND d.ms IS NOT NULL AND d.day < ${TODAY}), '[]') AS days
  FROM projects p LEFT JOIN care_sites s ON s.project_id = p.id WHERE ${IN_CARE} AND p.url IS NOT NULL ORDER BY s.checked_at NULLS FIRST, p.id`;
/** `real`: not on a computer, where the sites of made-up clients would be looked for. `home`: our own site. If that can't be reached either, the fault is here. */
export async function lookAfter(real: boolean, home: string): Promise<Seen> {
  await prepare();
  if (!real) return { said: 'Client sites are only checked on the real site', found: [] };
  const end = Date.now() + TIME, left = () => end - Date.now(), today = dayOf(), now = new Date().toISOString(), sites = await q(SITES), looks = new Map<number, Look>(), blind = new Set<number>(), tries = new Map<number, number>();
  // Whoever left care is not "working again". They are just no longer looked at.
  await q(`DELETE FROM watch_problems WHERE key LIKE 'care.%' AND NOT split_part(key, '.', 2) = ANY($1)`, [sites.map((s) => String(s.id))]); await q(`DELETE FROM care_sites WHERE NOT project_id = ANY($1)`, [sites.map((s) => s.id)]); await q(`DELETE FROM care_days WHERE day < ${TODAY} - 100`);
  if (!sites.length) return { said: 'No client site in care yet', found: [] };
  for (const s of sites) if (s.old !== s.url) Object.assign(s, { state: null, since: null, domain_until: null, domain_at: null, slow_since: null, speed_from: s.old ? today : '2000-01-01' });
  const limit = (s: Row) => tooSlow(s.days, s.speed_from, s.slow_since ? dayOf(s.slow_since) : today), again = (s: Row) => { const l = looks.get(s.id); return !l || l.state === 'bad' || (l.ms ?? 0) > limit(s); };
  for (let turn = 0; turn < 3; turn++) {
    const list = turn ? sites.filter((s) => tries.has(s.id) && again(s)) : sites, ms = turn ? 6000 : 8000;
    if (!list.length || (turn && left() < ms + 3000)) break;
    if (turn) await pause(3000);
    await each(list, MANY, async (s) => {
      if (left() < ms) return; // Not looked at this time. It stands first in the line tomorrow.
      const deal = s.deal as { credit_line: boolean; line_free?: boolean; monthly: number } | null, line = !deal ? null : deal.credit_line ? true : deal.line_free || monthly(deal, NO_CREDIT).line ? false : null;
      const l = judge(await siteGet(https(s.url), { ms, turn }).catch((e) => (e instanceof Shut ? e : new Shut('silent'))), s.state === 'ok' || s.state === 'bad', line), was = looks.get(s.id);
      tries.set(s.id, turn + 1);
      if (!was || was.state !== 'ok') looks.set(s.id, l); else if (l.state === 'ok') looks.set(s.id, { ...l, ms: Math.min(l.ms!, was.ms!) }); // It opened once, so it opens.
    });
  }
  // One failed try says nothing.
  for (const [id, l] of looks) if (l.state === 'bad' && tries.get(id)! < 2) looks.delete(id);
  if (looks.size && [...looks.values()].every((l) => l.state === 'bad') && !(await fetch(home, { signal: AbortSignal.timeout(5000) }).then((r) => r.ok, () => false))) throw new Fail(504, 'No way out of here.');

  const due = sites.filter((s) => { const u = publicUrl(https(s.url)), rest = s.domain_until ? (Date.parse(s.domain_until) - Date.now()) / DAY : 999; return u && looks.has(s.id) && (!s.domain_at || Date.now() - +new Date(s.domain_at) > (rest < 45 ? 0.5 : 7) * DAY); });
  await each(due, 10, async (s) => { if (left() < 5000) return; const d = await runsOut(hostOf(https(s.url)), 4000).catch(() => undefined); if (d !== undefined) { s.domain_until = d; s.domain_at = now; } });

  const rows: Row[] = [];
  for (const s of sites) {
    const l = looks.get(s.id); if (!l) continue;
    if (l.state === 'unsure' && s.state === 'bad') { l.state = 'bad'; l.why = s.why; blind.add(s.id); } // Being turned away doesn't prove that it works again.
    const most = limit(s), slow = l.state === 'ok' && l.ms! > most;
    if (l.state === 'ok') {
      if (!slow) s.slow_since = null; else if (!s.slow_since && s.days[0]?.ms > most) s.slow_since = now; // Two days in a row.
      // After two weeks this is how fast it is now. Nobody has to hear that it "works again".
      if (s.slow_since && Date.now() - +new Date(s.slow_since) > 14 * DAY) { s.speed_from = dayOf(s.slow_since); s.slow_since = null; await q(`DELETE FROM watch_problems WHERE key = $1`, [`care.${s.id}.slow`]); }
      const c = l.cert; s.cert_until = c && !STORE.test(hostOf(s.url)) ? dayOf(c.until) : null; s.cert_soon = !!s.cert_until && c!.until - Date.now() < Math.min(7 * DAY, (c!.until - c!.from) / 5);
    }
    Object.assign(s, { since: s.state === l.state ? s.since : now, state: l.state, why: l.why, note: l.note.join('\n'), ms: l.ms, checked_at: now });
    rows.push({ project_id: s.id, url: s.url, state: s.state, checked_at: now, since: s.since, why: s.why, note: s.note, ms: s.ms, cert_until: s.cert_until, cert_soon: s.cert_soon ?? false, domain_until: s.domain_until, domain_at: s.domain_at, slow_since: s.slow_since, speed_from: s.speed_from });
  }
  const COLS = 'url, state, checked_at, since, why, note, ms, cert_until, cert_soon, domain_until, domain_at, slow_since, speed_from';
  await q(`INSERT INTO care_sites (project_id, ${COLS}) SELECT r.project_id, ${COLS.replace(/\w+/g, 'r.$&')} FROM jsonb_populate_recordset(NULL::care_sites, $1::jsonb) r JOIN projects p ON p.id = r.project_id ON CONFLICT (project_id) DO UPDATE SET ${COLS.split(', ').map((c) => `${c} = EXCLUDED.${c}`).join(', ')}`, [JSON.stringify(rows)]);
  await q(`INSERT INTO care_days AS d (project_id, day, ok, ms) SELECT r.project_id, $2::date, r.state = 'ok', r.ms FROM jsonb_populate_recordset(NULL::care_sites, $1::jsonb) r JOIN projects p ON p.id = r.project_id WHERE r.state <> 'unsure' AND NOT r.project_id = ANY($3) ON CONFLICT (project_id, day) DO UPDATE SET ok = d.ok AND EXCLUDED.ok, ms = LEAST(d.ms, EXCLUDED.ms)`, [JSON.stringify(rows), today, [...blind]]);

  const open = new Set((await q(`SELECT key FROM watch_problems WHERE open AND key LIKE 'care.%'`)).map((r) => r.key)), found = sites.filter((s) => s.state).flatMap((s) => wrong(s, open)), bad = new Set(found.map((f) => f.key.split('.')[1])).size, missed = sites.length - looks.size;
  return { said: `${bad ? `${bad} of ${sites.length} need a look` : sites.length === 1 ? 'The one client site is fine' : `All ${sites.length} client sites are fine`}${missed ? `, ${missed} not reached in time` : ''}`, found };
}
/** What Alex hears about. `sig` is the day it began, so the same trouble is told once, and the next one again. */
function wrong(s: Row, open: Set<string>): Found[] {
  const host = hostOf(s.url), key = (k: string) => `care.${s.id}.${k}`, whose = `This is ${s.name}, a site in your care.`, ends = s.domain_until ? Math.floor((Date.parse(s.domain_until) - Date.now()) / DAY) : 999, fresh = s.domain_at && Date.now() - +new Date(s.domain_at) < 2 * DAY;
  const [title, means, todo] = reason(s.why);
  return [
    ...(s.state === 'bad' ? [{ key: key('open'), bad: true, sig: new Date(s.since).toISOString(), title: `${host} ${title}`, means: `${means} ${whose} It was tried more than once.`, todo: `Open ${host} on your phone first. ${todo} The client hasn't been told.` }] : []),
    ...(s.state === 'ok' && s.cert_soon ? [{ key: key('cert'), bad: false, sig: s.cert_until, title: `${host}: the certificate ends on ${named(s.cert_until)}`, means: `Nothing is broken yet. After that day, browsers warn visitors away. ${whose}`, todo: 'It should have renewed itself by now. Open the domain settings at the hosting company.' }] : []),
    ...(ends <= 21 && (fresh || open.has(key('domain'))) ? [{ key: key('domain'), bad: false, sig: s.domain_until, title: `${host}: the address ${ends < 0 ? 'has run out' : `runs out on ${named(s.domain_until)}`}`, means: `${ends < 0 ? 'The site and its email can stop any day.' : 'Nothing is broken yet. If nobody renews it, the site and its email stop.'} ${whose}`, todo: 'Ask the client whether it renews itself. Many do so only in the last days, and then nothing is left to do.' }] : []),
    ...(s.state === 'ok' && s.slow_since ? [{ key: key('slow'), bad: false, sig: new Date(s.slow_since).toISOString(), title: `${host} is much slower than usual`, means: `It opens, but took ${(s.ms / 1000).toFixed(1)} seconds to answer, also yesterday. ${whose}`, todo: 'Look at the last changes and at how busy its server and database are.' }] : []),
  ];
}
/** The subject of the email once it is over. */
export const solved = (p: { key: string; title: string }) => `${p.title.split(/:? /)[0]} ${({ open: 'works again', cert: 'has a new certificate', domain: 'is renewed', slow: 'is as fast as usual again' } as Record<string, string>)[p.key.split('.')[2]] ?? 'is fine again'}.`;

/* ---------- The note about a month ---------- */
/** For Today, beside the other matters in platform.ts. */
export const CARE_MATTERS = `SELECT p.person_id::int, p.id::int, p.name, p.backup_on::timestamptz, NULL, NULL, 'backup' FROM projects p WHERE ${IN_CARE} AND COALESCE(p.backup_on, p.live_on, p.created_at::date) < ${TODAY} - 35
      UNION ALL SELECT p.person_id::int, p.id::int, p.name, NULL, NULL, NULL, 'monthly' FROM care_notes n JOIN projects p ON p.id = n.project_id WHERE ${IN_CARE} AND ${waits('n')}`;
/** The newest note of a project that was neither sent nor put aside. */
function waits(n: string) { return `${n}.skipped_at IS NULL AND ${n}.month = (SELECT max(month) FROM care_notes WHERE project_id = ${n}.project_id) AND NOT EXISTS (SELECT 1 FROM messages m WHERE m.thread_id = ${n}.thread_id AND m.direction = 'out' AND m.status <> 'failed' AND m.created_at > ${n}.opened_at)`; }
const inMonth = (at: string, month: string) => `(${at} AT TIME ZONE '${TZ}')::date >= ${month} AND (${at} AT TIME ZONE '${TZ}')::date < (${month} + interval '1 month')::date`;
/** Once a month is over, its note is ready. Only for a site that was looked at for at least a week of it, or changed, if it has no address. */
const prepare = () => q(`INSERT INTO care_notes (project_id, month) SELECT p.id, x.month FROM projects p, (SELECT (date_trunc('month', ${TODAY}) - interval '1 month')::date AS month) x
  WHERE ${IN_CARE} AND ((SELECT count(*) FROM care_days d WHERE d.project_id = p.id AND d.day >= x.month AND d.day < (x.month + interval '1 month')::date) >= 7 OR (p.url IS NULL AND EXISTS (SELECT 1 FROM requests r WHERE r.project_id = p.id AND r.status = 'live' AND ${inMonth('r.done_at', 'x.month')})))
  ON CONFLICT DO NOTHING`);
const list = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`), date = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' }), dated = (d: string) => `${date(d)}, ${d.slice(0, 4)}`, monthName = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });
/** Written from what is stored, at the moment Alex opens it. Every sentence stands for something that happened; what isn't known isn't mentioned. */
export async function noteText(id: number, month: string): Promise<string> {
  const p = (await one(`SELECT p.name, p.kind, p.url, p.backup_on::text, COALESCE(h.name, '') AS who, s.domain_until::text, s.domain_at, s.state FROM projects p JOIN people h ON h.id = p.person_id LEFT JOIN care_sites s ON s.project_id = p.id AND s.url = p.url WHERE p.id = $1`, [id]))!, M = monthName(month);
  const [changes, days, soon] = await Promise.all([
    q(`SELECT title FROM requests r WHERE project_id = $1 AND status = 'live' AND "by" = 'client' AND ${inMonth('r.done_at', '$2::date')} ORDER BY done_at LIMIT 30`, [id, month]),
    q(`SELECT day::text, ok FROM care_days WHERE project_id = $1 AND day >= $2::date AND day < ($2::date + interval '1 month')::date ORDER BY day`, [id, month]),
    q(`SELECT x.* FROM (SELECT (e.starts_at AT TIME ZONE '${TZ}')::date::text AS day, e.title FROM events e WHERE e.project_id = $1 AND e.visible UNION ALL SELECT s.due_on::text, s.title FROM steps s WHERE s.project_id = $1 AND s.visible AND s.done_at IS NULL AND s.who = 'client' AND s.due_on IS NOT NULL) x WHERE x.day::date BETWEEN ${TODAY} AND ${TODAY} + 31 ORDER BY x.day LIMIT 8`, [id]),
  ]);
  const site = p.url && !STORE.test(hostOf(p.url)) ? hostOf(p.url) : tame(p.name, 80), all = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0)).getUTCDate(), off = days.filter((d) => !d.ok).map((d) => date(d.day)), hi = first(p.who), out = [hi ? `Hi ${hi},` : 'Hi,'];
  const ran = days.length === all ? 'every day' : `on ${days.length} ${days.length === 1 ? 'day' : 'days'}`;
  const checked = !days.length ? '' : !off.length ? `My automatic check opened ${site} ${ran}, and it worked each time.` : off.length > 5 ? `My automatic check opened ${site} ${ran}. On ${off.length} of them something was wrong.` : `My automatic check opened ${site} ${ran}. On ${list(off)} something was wrong.`;
  const fixed = off.length && p.state === 'ok' ? ' It works now.' : '', backup = p.backup_on?.slice(0, 7) === month.slice(0, 7) ? `I made a backup on ${date(p.backup_on)}.` : '', ends = p.domain_until && p.domain_at && Date.now() - +new Date(p.domain_at) < 8 * DAY ? (Date.parse(p.domain_until) - Date.now()) / DAY : 999;
  const next = [...soon.map((x) => `${date(x.day)}: ${tame(x.title, 160)}`), ...(ends > 0 && ends <= 60 ? [`Your web address is registered until ${dated(p.domain_until)}. Please make sure that it renews.`] : [])];
  if (changes.length) out.push(`This is what I changed for you in ${M}:`, changes.map((r) => `- ${tame(r.title.replace(/\s+/g, ' '), 160)}`).join('\n'));
  else out.push(`Here is my short note about ${M}.`);
  const care = [checked + fixed, backup].filter(Boolean).join(' '); if (care) out.push(care);
  if (next.length) out.push('Coming up:', next.map((x) => `- ${x}`).join('\n'));
  out.push('If something should change, just reply.');
  return out.join('\n\n');
}
/** Puts the note into the reply box of a conversation kept for these notes. Nothing is sent; that is the same button as for every other email. */
async function openNote(id: number) {
  const n = await one(`SELECT n.month::text, n.thread_id::int, n.opened_at, p.person_id::int, p.name, p.url FROM care_notes n JOIN projects p ON p.id = n.project_id WHERE n.project_id = $1 AND ${IN_CARE} AND ${waits('n')}`, [id]);
  if (!n) throw new Fail(404, 'There is no note to send.');
  const text = await noteText(id, n.month), was = n.thread_id && n.opened_at ? await one(`SELECT text FROM drafts WHERE thread_id = $1 AND status = 'open' ORDER BY id DESC LIMIT 1`, [n.thread_id]) : undefined;
  if (was) return { thread: n.thread_id, text: was.text, fresh: false };
  return tx(async () => {
    const thread = (await one(`SELECT t.id::int FROM care_notes n JOIN threads t ON t.id = n.thread_id WHERE n.project_id = $1 AND t.person_id = $2 AND t.folder <> 'junk' ORDER BY n.month DESC LIMIT 1`, [id, n.person_id]))?.id
      ?? (await one(`INSERT INTO threads (person_id, subject, channel, unread) VALUES ($1, $2, 'care', false) RETURNING id::int`, [n.person_id, `Looking after ${n.url && !STORE.test(hostOf(n.url)) ? hostOf(n.url) : n.name}`]))!.id;
    await q(`UPDATE drafts SET status = 'dropped' WHERE thread_id = $1 AND status = 'open'`, [thread]); await q(`INSERT INTO drafts (thread_id, text) VALUES ($1, $2)`, [thread, text]);
    await q(`UPDATE care_notes SET thread_id = $2, opened_at = now() WHERE project_id = $1 AND month = $3::date`, [id, thread, n.month]);
    return { thread, text, fresh: true };
  });
}

/* ---------- The project page ---------- */
async function info(id: number): Promise<CareInfo> {
  const p = await one(`SELECT p.url, p.backup_on::text, COALESCE(p.backup_on, p.live_on, p.created_at::date) < ${TODAY} - 35 AS late, s.state, s.checked_at, s.since, s.why, s.note, s.ms, s.cert_until::text, s.domain_until::text, (SELECT n.month::text FROM care_notes n WHERE n.project_id = p.id AND ${waits('n')}) AS month FROM projects p LEFT JOIN care_sites s ON s.project_id = p.id AND s.url = p.url WHERE p.id = $1`, [id]);
  if (!p) throw new Fail(404, 'That project is gone.');
  const [title, means, todo] = reason(p.why ?? '');
  return { url: !!p.url, site: p.state ? { state: p.state, at: p.checked_at, since: p.since, wrong: p.state === 'bad' ? `${hostOf(p.url)} ${title}. ${means}` : '', todo: p.state === 'bad' ? todo : '', notes: p.note ? p.note.split('\n') : [], ms: p.ms, cert_until: p.cert_until, domain_until: p.domain_until } : null, backup_on: p.backup_on, backup_late: p.late, note: p.month ? monthName(p.month) : null };
}
/** GET admin/care/:project; POST {backup_on}; POST admin/care/:project/note opens the monthly note, /skip puts it aside. */
export async function careRoute(id: number, what: string | undefined, post: boolean, b: Row) {
  if (post && what === 'note') return openNote(id);
  if (post && what === 'skip') await q(`UPDATE care_notes n SET skipped_at = now() WHERE project_id = $1 AND ${waits('n')}`, [id]);
  else if (post && 'backup_on' in b) { const d = day(b.backup_on) as string | null; if (d && d > dayOf()) no("That day hasn't come yet. Note a backup once it is made."); await q(`UPDATE projects SET backup_on = $2 WHERE id = $1`, [id, d]); }
  return info(id);
}
