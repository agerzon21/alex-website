import { runs } from '../src/shared/after.js';
import { titleOf, withPictures } from '../src/shared/change.js';
import { DESIGN, EMPTY, JUDGE, LAUNCH, letterOf, monthly as careParts, partsClash, partsSum, type Letter } from '../src/shared/parts.js';
import { groupName, MOST_GROUPS } from '../src/shared/groups.js';
import { isDiscount, withDiscount } from '../src/shared/discount.js';
import { QUOTE, type Next } from '../src/shared/platform.js';
import { chartMonthly, SIZES } from '../src/shared/careplan.js';
import { charged, fixAfterLine, isPromo, needsWhy, planPrice, promoWrong, type CarePlan } from '../src/shared/careflow.js';
import { careReminders } from './careflow.js';
import { NO_CREDIT } from '../src/site/pricing.js';
import { byCard, waysNamed } from '../src/shared/pay.js';
import { offerTax, whole } from '../src/shared/tax.js';
import { assistant, gather, look, personOf } from './assistant.js';
import { CARE_MATTERS } from './care.js';
import { awaySoon, clocks as careClocks } from './clocks.js';
import { asShown, keepBoth } from './clash.js';
import { one, q, tx, type Row } from './db.js';
import { forget, MAY } from './door.js';
import { later } from './later.js';
import { deliverableLetter, invitation, launchLetter, liveLetter, noteLetter, openedLetter, proposalLetter } from './letters.js';
import { MailFail, tellClient } from './mail.js';
import { again, renamed, sendTo, unreached } from './reach.js';
import { bare, dayOf, inDays, named, nextPer, things, TZ, type Matter } from './next.js';
import { CARE_ITEM, calendar, day, DELIVERABLE, NOTE, dollars, FILE, flag, idOf, insert, isDay, maybe, moment, need, no, oneOf, PAYMENT, pick, PICTURE, PROJECT, PROPOSAL, REQUEST, requests, given, projectFile, saveFile, STEP, SUM, text, TODAY, update, web, WHOLE, type Parse } from './shapes.js';
import { beforePrice, beforeSoon, beforeTax, cards, followLaunch, MONTHLY, plansOf } from './stripe.js';
import { freeTimes } from './talk.js';
import { paymentTax, percent, taxOn } from './tax.js';
import { ways } from './ways.js';
import { owed } from './owed.js';
import { apart, CHANNEL, likely, loose, merge, sameCounts, unmerge } from './same.js';
import { unname } from './samples.js';
import { Fail, isEmail, json, NO_EMAIL, str, UNREF } from './util.js';
import { nameOf } from '../src/shared/names.js';
import { autoStart, publishing } from './worker.js';
import { googleReview } from './reviews.js';
import { consentsOf } from './careterms.js';
import { MOVED_TO_SPAM } from './sort.js';
import { soonDue } from './deadlines.js';

const DAY = 86_400_000, STAGES = ['new', 'talking', 'quoted', 'won', 'lost'], STATUSES = ['new', 'working', 'ready', 'live', 'answered', 'declined'];
const gone = (what: string): never => { throw new Fail(404, `That ${what} is gone.`); };
/** Written by a person. Our automatic confirmation, bounces and answering machines don't count as contact. */
const REAL = `NOT m.headers ? 'robot' AND COALESCE(m.headers->>'auto', '') <> 'true'`;
/** A closed email address says nothing about WhatsApp or Instagram: whoever was last written to there can still be reached. */
const CHATTED = (thread: string) => `EXISTS (SELECT 1 FROM threads WHERE id = ${thread} AND channel IN ('whatsapp','instagram'))`;
/** The newest real message of a conversation, or our remark when somebody only asked for a price. */
const LAST = `(SELECT COALESCE(NULLIF(${UNREF('m.body')}, ''), m.headers->>'note', '') AS body, m.direction, m.status, m.created_at FROM messages m WHERE m.thread_id = t.id AND ${REAL} ORDER BY m.created_at DESC, m.id DESC LIMIT 1)`;
const ACTIVE = `('planning','design','building','review')`;
/**
 * New people without a proposal where Alex wrote last: since when, in which conversation, and how often. Emails within two days of each other are one time, so a "PS" is no reminder.
 * A call after it was an answer. One that is still to come asks for nothing. Proposals have a reminder of their own.
 */
const SILENT = `(SELECT h.id::int AS person_id, h.name, w.at, w.thread::int, w.times, EXISTS (SELECT 1 FROM events WHERE person_id = h.id AND kind = 'call' AND starts_at > now()) AS call
    FROM people h JOIN LATERAL (SELECT max(o.created_at) AS at, (array_agg(o.thread_id ORDER BY o.created_at DESC, o.id DESC))[1] AS thread, count(*) FILTER (WHERE o.before IS NULL OR o.before <= o.heard OR o.created_at - o.before > interval '2 days')::int AS times
      FROM (SELECT m.id, m.thread_id, m.created_at, m.direction, lag(m.created_at) OVER (PARTITION BY m.direction ORDER BY m.created_at, m.id) AS before, max(m.created_at) FILTER (WHERE m.direction = 'in') OVER () AS heard
        FROM messages m JOIN threads t ON t.id = m.thread_id WHERE t.person_id = h.id AND t.folder <> 'junk' AND m.status NOT IN ('failed','bounced') AND ${REAL}) o
      WHERE o.direction = 'out' AND (o.heard IS NULL OR o.created_at > o.heard)) w ON w.at IS NOT NULL
    WHERE h.stage IN ('new','talking') AND (h.mail_bad IS NULL OR ${CHATTED('w.thread')}) AND NOT EXISTS (SELECT 1 FROM proposals WHERE person_id = h.id) AND NOT EXISTS (SELECT 1 FROM projects WHERE person_id = h.id) AND NOT EXISTS (SELECT 1 FROM events WHERE person_id = h.id AND kind = 'call' AND starts_at BETWEEN w.at AND now()))`;

/* ---------- Reading ---------- */
/** Everything open for these people, or for everybody. What it means is decided in next.ts. */
async function matters(ids: number[] | null): Promise<Matter[]> {
  const rows = await q(`SELECT x.* FROM (
      SELECT t.person_id::int, t.id::int, CASE WHEN t.channel IN ('site','whatsapp','instagram') THEN 'their message' ELSE COALESCE(NULLIF(t.subject, ''), 'their message') END AS title, m.created_at AS at, NULL::text AS due, (SELECT left(CASE WHEN t.channel IN ('whatsapp','instagram') THEN COALESCE(NULLIF(${UNREF('m.body')}, ''), m.headers->>'note', '') ELSE ${UNREF('m.body')} END, 400) FROM messages m WHERE m.thread_id = t.id AND m.direction = 'in' AND ${REAL} ORDER BY m.created_at DESC, m.id DESC LIMIT 1) AS words, CASE WHEN t.unread THEN 'unread' WHEN m.direction = 'in' THEN 'unanswered' WHEN t.channel IN ('whatsapp','instagram') THEN 'lost' ELSE 'failed' END AS kind
        FROM threads t JOIN LATERAL ${LAST} m ON true WHERE t.folder = 'inbox' AND (m.status IN ('failed','bounced') OR ((t.unread OR m.direction = 'in') AND NOT (m.direction = 'in' AND EXISTS (SELECT 1 FROM proposals WHERE person_id = t.person_id AND status <> 'draft' AND sent_at > m.created_at AND (NOT t.unread OR created_at > m.created_at))) AND NOT EXISTS (SELECT 1 FROM events WHERE person_id = t.person_id AND kind = 'call' AND outcome IN ('proposal','again','done') AND starts_at > m.created_at))) -- A proposal is an answer too, and so is a call. What nobody has opened is only answered by a proposal that was begun after it.
      UNION ALL SELECT p.person_id::int, r.id::int, r.title, r.created_at, NULL, NULL, CASE WHEN r.status = 'ready' THEN 'preview' WHEN r.level = 'flagged' THEN 'flagged' ELSE 'request' END
        FROM requests r JOIN projects p ON p.id = r.project_id WHERE r.status = 'new' OR (r.status = 'ready' AND r.approved_at IS NULL)
      UNION ALL SELECT p.person_id::int, r.id::int, r.title, n.created_at, NULL, NULL, 'note'
        FROM requests r JOIN projects p ON p.id = r.project_id JOIN LATERAL (SELECT who, created_at FROM request_notes WHERE request_id = r.id AND visible ORDER BY id DESC LIMIT 1) n ON n.who = 'client' WHERE r.status <> 'new' AND (r.done_at IS NULL OR n.created_at > r.done_at)
      UNION ALL SELECT p.person_id::int, p.id::int, d.title, d.answered_at, NULL, NULL, 'changes' FROM deliverables d JOIN projects p ON p.id = d.project_id WHERE d.status = 'changes'
      UNION ALL SELECT p.person_id::int, p.id::int, s.title, NULL, s.due_on::text, NULL, CASE WHEN s.who = 'me' THEN 'mine' ELSE 'theirs' END
        FROM steps s JOIN projects p ON p.id = s.project_id WHERE s.done_at IS NULL AND p.phase NOT IN ('paused','ended') AND (s.due_on IS NOT NULL OR (s.who = 'me' AND s.id = (SELECT id FROM steps WHERE project_id = p.id AND done_at IS NULL ORDER BY sort, id LIMIT 1)))
      UNION ALL SELECT p.person_id::int, p.id::int, p.name, p.created_at, NULL, NULL, 'plan' FROM projects p WHERE p.phase IN ${ACTIVE} AND NOT EXISTS (SELECT 1 FROM steps WHERE project_id = p.id AND done_at IS NULL)
      UNION ALL SELECT p.person_id::int, p.id::int, p.name, NULL, p.due_on::text, NULL, 'project' FROM projects p WHERE p.due_on IS NOT NULL AND p.phase IN ${ACTIVE}
      UNION ALL SELECT p.person_id::int, p.id::int, y.label || ', ' || ${SUM}, NULL, y.due_on::text, NULL, 'payment' FROM payments y JOIN projects p ON p.id = y.project_id WHERE y.paid_on IS NULL AND y.due_on IS NOT NULL AND p.phase NOT IN ('paused','ended') AND NOT (y.failed_at IS NOT NULL AND (y.stripe_invoice IS NULL OR EXISTS (SELECT 1 FROM plans WHERE id = y.stripe_plan AND status IN ('past_due','unpaid')))) -- A declined card says it already, below.
      UNION ALL SELECT p.person_id::int, p.id::int, y.label || ', ' || ${SUM}, y.failed_at, NULL, COALESCE(y.failed_by, ''), 'card' FROM payments y JOIN projects p ON p.id = y.project_id WHERE y.paid_on IS NULL AND y.failed_at IS NOT NULL AND y.stripe_invoice IS NULL AND p.phase NOT IN ('paused','ended')
      UNION ALL SELECT p.person_id::int, p.id::int, CASE n.what WHEN 'care' THEN 'care plan, ' ELSE 'plan without the gerz.dev line, ' END || to_char(n.cents / 100.0, CASE WHEN n.cents % 100 = 0 THEN 'FM$999,999,999' ELSE 'FM$999,999,990.00' END) || ' a month', n.failed_at, NULL, NULL, 'card' FROM plans n JOIN projects p ON p.id = n.project_id WHERE n.status IN ('past_due','unpaid')
      ${cards() ? '' : `UNION ALL SELECT p.person_id::int, p.id::int, y.label || ', ' || ${SUM}, NULL, y.due_on::text, NULL, 'details' FROM payments y JOIN projects p ON p.id = y.project_id
        WHERE y.paid_on IS NULL AND NOT y.monthly AND y.due_on IS NOT NULL AND p.phase NOT IN ('paused','ended') AND NOT EXISTS (SELECT 1 FROM messages m JOIN threads o ON o.id = m.thread_id WHERE o.person_id = p.person_id AND m.direction = 'out' AND m.status <> 'failed' AND ${REAL} AND m.created_at > GREATEST(y.created_at, (y.due_on - 7)::timestamptz))`}
      UNION ALL SELECT p.person_id::int, p.id::int, string_agg(l.name, ', ' ORDER BY l.sort, l.id), (min(l.sent_on) + time '12:00')::timestamptz, NULL, NULL, 'invite' FROM access_lines l JOIN projects p ON p.id = l.project_id
        WHERE l.sent_on IS NOT NULL AND l.got_on IS NULL AND l.removed_on IS NULL AND p.phase <> 'ended' AND NOT EXISTS (SELECT 1 FROM access_handoffs h WHERE h.project_id = p.id) GROUP BY p.person_id, p.id
      -- A check-in they sent (inputdocs.ts), until Alex opens the answers.
      UNION ALL SELECT p.person_id::int, p.id::int, d.title, d.sent_at, NULL, NULL, 'answers' FROM input_docs d JOIN projects p ON p.id = d.project_id WHERE d.status = 'done' AND d.seen_at IS NULL
      -- Without care, or care cancelled: the handover. With care agreed on the proposal (src/shared/careflow.ts) not before the 30 included days are over, or launch if that is later.
      UNION ALL SELECT p.person_id::int, p.id::int, p.name, p.self_at, NULL, NULL, 'handover' FROM projects p WHERE p.phase = 'live' AND (p.self_at IS NOT NULL OR p.care_plan = 'none' OR EXISTS (SELECT 1 FROM plans WHERE project_id = p.id AND status = 'canceled')) AND NOT p.care
        AND (p.care_since IS NULL OR GREATEST(p.care_since + 30, COALESCE(p.live_on, ${TODAY})) <= ${TODAY}) AND NOT EXISTS (SELECT 1 FROM deliverables WHERE project_id = p.id AND kind = 'guide')
      UNION ALL SELECT p.person_id::int, t.id::int, p.name, NULL, NULL, NULL, 'review' FROM projects p JOIN LATERAL (SELECT id FROM threads WHERE person_id = p.person_id AND folder <> 'junk' ORDER BY last_at DESC LIMIT 1) t ON true
        WHERE p.phase = 'live' AND p.live_on BETWEEN (now() - interval '45 days')::date AND (now() - interval '10 days')::date AND NOT EXISTS (SELECT 1 FROM payments WHERE project_id = p.id AND paid_on IS NULL AND NOT (monthly AND due_on > now()::date)) AND NOT EXISTS (SELECT 1 FROM messages m JOIN threads o ON o.id = m.thread_id WHERE o.person_id = p.person_id AND m.direction = 'out' AND m.body ~* '\\mreview') AND NOT EXISTS (SELECT 1 FROM reviews WHERE project_id = p.id)
      UNION ALL SELECT h.id::int, h.id::int, '', h.mail_bad_at, NULL, NULL, CASE h.mail_bad WHEN 'complained' THEN 'spam' ELSE 'address' END FROM people h WHERE h.mail_bad_at > now() - interval '14 days' AND h.stage <> 'lost' AND ${SEEN('h')} -- Two weeks on Today, for good on their page.
      UNION ALL ${CARE_MATTERS}
      UNION ALL SELECT e.person_id::int, e.id::int, e.title, e.starts_at, NULL, NULL, 'call' FROM events e WHERE e.kind = 'call' AND NOT e.all_day AND e.person_id IS NOT NULL AND e.outcome IS NULL AND e.starts_at > now() - interval '1 hour' AND e.starts_at < now() + interval '9 days'
      -- The last call with somebody, until Alex says how it went, writes to them or begins a proposal. 'write': the email about it isn't sent yet. A call that was only noted down later asks nothing.
      UNION ALL SELECT h.id::int, e.id::int, COALESCE(h.name, h.email), e.starts_at, NULL, e.outcome, 'called' FROM people h
        JOIN LATERAL (SELECT id, starts_at, created_at, outcome FROM events WHERE person_id = h.id AND kind = 'call' AND NOT all_day AND (starts_at <= now() - interval '30 minutes' OR outcome IS NOT NULL) ORDER BY starts_at DESC, id DESC LIMIT 1) e ON true
        WHERE h.stage <> 'lost' AND COALESCE(e.outcome, 'write') = 'write' AND e.created_at < e.starts_at + interval '1 hour' AND NOT EXISTS (SELECT 1 FROM proposals WHERE person_id = h.id AND created_at > e.starts_at)
          AND NOT EXISTS (SELECT 1 FROM messages m JOIN threads t ON t.id = m.thread_id WHERE t.person_id = h.id AND m.direction = 'out' AND m.status <> 'failed' AND ${REAL} AND m.created_at > e.starts_at)
      UNION ALL SELECT o.person_id::int, o.id::int, o.title, CASE WHEN o.status = 'sent' THEN GREATEST(o.sent_at, w.at) ELSE o.answered_at END, o.valid_until::text, CASE WHEN w.at > o.sent_at + interval '2 days' THEN 'again' END, o.status
        FROM proposals o LEFT JOIN LATERAL (SELECT max(m.created_at) AS at FROM messages m JOIN threads t ON t.id = m.thread_id WHERE t.person_id = o.person_id AND m.direction = 'out' AND m.status <> 'failed' AND ${REAL}) w ON true
        WHERE o.status IN ('draft','sent') OR (o.status = 'declined' AND COALESCE(w.at, o.sent_at) < o.answered_at AND NOT EXISTS (SELECT 1 FROM proposals n WHERE n.person_id = o.person_id AND n.id > o.id AND n.status <> 'declined'))
      UNION ALL SELECT h.id::int, CASE WHEN c.at IS NULL AND h.stage = 'new' THEN h.id ELSE COALESCE(c.thread, h.id) END::int, '', COALESCE(c.at, h.created_at), NULL, NULL, CASE WHEN c.at IS NULL AND h.stage = 'new' THEN 'hello' WHEN c.thread IS NULL THEN 'quiet' ELSE 'quiet_thread' END
        FROM people h JOIN LATERAL (SELECT (SELECT id FROM threads WHERE person_id = h.id AND folder <> 'junk' ORDER BY last_at DESC LIMIT 1) AS thread, GREATEST(
            (SELECT max(m.created_at) FROM messages m JOIN threads t ON t.id = m.thread_id WHERE t.person_id = h.id AND m.status <> 'failed' AND ${REAL}),
            (SELECT max(starts_at) FROM events WHERE person_id = h.id AND kind = 'call' AND starts_at < now()), (SELECT max(sent_at) FROM proposals WHERE person_id = h.id),
            (SELECT max(n.created_at) FROM request_notes n JOIN requests r ON r.id = n.request_id JOIN projects p ON p.id = r.project_id WHERE p.person_id = h.id AND n.visible)) AS at) c ON true
        WHERE (h.stage IN ('new','talking','quoted') OR (h.stage = 'won' AND EXISTS (SELECT 1 FROM projects WHERE person_id = h.id AND phase IN ${ACTIVE}))) AND (h.mail_bad IS DISTINCT FROM 'complained' OR ${CHATTED('c.thread')}) AND ${SEEN('h')} AND NOT EXISTS (SELECT 1 FROM ${SILENT} z WHERE z.person_id = h.id)
      UNION ALL SELECT z.person_id, z.thread, COALESCE(z.name, ''), z.at, NULL, NULL, CASE z.times WHEN 1 THEN 'silent' ELSE 'reminded' END FROM ${SILENT} z WHERE z.times < 3 AND NOT z.call
      -- A free website review promised a mock-up (review.ts), until Alex has written to them in that conversation, or moved it out of the inbox. A week after the promise it goes.
      UNION ALL SELECT t.person_id::int, t.id::int, r.shown, r.promised_by, NULL, NULL, 'mockup' FROM site_reviews r JOIN threads t ON t.id = r.thread_id
        WHERE t.folder = 'inbox' AND r.promised_by > now() - interval '7 days' AND NOT EXISTS (SELECT 1 FROM messages m WHERE m.thread_id = t.id AND m.direction = 'out' AND m.status <> 'failed' AND ${REAL} AND m.created_at > r.created_at)
    ) x WHERE $1::bigint[] IS NULL OR x.person_id = ANY($1::bigint[])`, [ids]);
  return rows as Matter[];
}
/** What waits for Alex right now, as on Today. */
export const open = async (now = new Date()) => things(await matters(null), now);
/** People Alex works with: somebody who wrote (and not into junk), or whom Alex added, or who has a project or a proposal. A robot, or a second address somebody answered from, is none of these. */
function SEEN(h: string) { return `(${h}.by_hand OR EXISTS (SELECT 1 FROM threads WHERE person_id = ${h}.id AND folder <> 'junk') OR EXISTS (SELECT 1 FROM projects WHERE person_id = ${h}.id) OR EXISTS (SELECT 1 FROM proposals WHERE person_id = ${h}.id))`; }

async function people(where: string, params: unknown[]): Promise<Row[]> {
  const rows = await q(`SELECT h.id::int, h.email, h.name, h.phone, h.company, h.stage, h.note, h.created_at, h.one_time, h.monthly, h.tax_rate::float8, h.tax_why, h.pay_soon, h.is_test, h.pay_open_told_at, h.mail_bad, h.mail_bad_at, v.source, v.campaign,
      GREATEST((SELECT max(m.created_at) FROM messages m JOIN threads t ON t.id = m.thread_id WHERE t.person_id = h.id AND ${REAL}), (SELECT max(starts_at) FROM events WHERE person_id = h.id AND kind = 'call' AND starts_at < now())) AS last_at,
      (SELECT id FROM threads WHERE person_id = h.id ORDER BY last_at DESC LIMIT 1)::int AS thread, ARRAY(SELECT x.c FROM (SELECT ${CHANNEL('t')} AS c, max(t.last_at) AS at FROM threads t WHERE t.person_id = h.id GROUP BY 1 ORDER BY 2 DESC) x) AS channels, (SELECT count(*) FROM threads WHERE person_id = h.id AND unread AND folder = 'inbox')::int AS unread,
      (SELECT count(*) FROM projects WHERE person_id = h.id)::int AS projects, (SELECT count(*) FROM requests r JOIN projects p ON p.id = r.project_id WHERE p.person_id = h.id AND r.status IN ('new','working','ready'))::int AS open_requests,
      COALESCE((SELECT status = 'declined' FROM proposals WHERE person_id = h.id AND status <> 'draft' ORDER BY id DESC LIMIT 1), false) AS said_no
    FROM people h LEFT JOIN visits v ON v.id = h.visit_id WHERE ${where} ORDER BY COALESCE(GREATEST(h.created_at, (SELECT max(last_at) FROM threads WHERE person_id = h.id)), h.created_at) DESC LIMIT 300`, params);
  const next = rows.length ? nextPer(await matters(rows.map((r) => r.id))) : new Map(), twins = rows.length ? await sameCounts(rows.map((r) => r.id)) : new Map<number, { n: number; strong: boolean }>();
  // What they owe now (owed.ts), for the filter "Owes money" on Clients.
  const debts = new Map(rows.length ? (await owed(rows.map((r) => r.id))).people.map((o) => [o.id, { sum: o.sum, keep: o.keep, late: o.late }]) : []);
  return rows.map((r) => ({ ...r, same: twins.get(r.id)?.n ?? 0, same_maybe: twins.has(r.id) && !twins.get(r.id)!.strong, next: next.has(r.id) ? bare(next.get(r.id)) : null, owes: debts.get(r.id) ?? null }));
}
export const person = async (id: number) => (await people('h.id = $1', [id]))[0] ?? gone('person');
export const facts = (id: number) => q(`SELECT key, value, "by", updated_at FROM facts WHERE person_id = $1 ORDER BY key`, [id]);
const project = async (id: number) => (await one(`SELECT ${PROJECT} FROM projects p WHERE p.id = $1`, [id])) ?? gone('project');
const YEARS = [new Date(Date.UTC(2000, 0)).toISOString(), new Date(Date.UTC(2100, 0)).toISOString()] as const;

export async function personPage(id: number) {
  const p = await person(id);
  const [f, projects, proposals, asked, events, payments, threads, visit, portal, lost] = await Promise.all([
    facts(id), q(`SELECT ${PROJECT} FROM projects p WHERE p.person_id = $1 ORDER BY p.id DESC`, [id]), q(`SELECT ${PROPOSAL} FROM proposals o WHERE o.person_id = $1 ORDER BY o.id DESC`, [id]), requests('p.person_id = $1', [id]), calendar(...YEARS, { person: id }),
    q(`SELECT ${PAYMENT} FROM payments y JOIN projects p ON p.id = y.project_id WHERE p.person_id = $1 ORDER BY y.paid_on IS NOT NULL, y.due_on, y.open_days IS NULL, y.label, y.id`, [id]),
    q(`SELECT t.id::int, t.subject, t.last_at, t.unread, t.channel, COALESCE(left(${UNREF('m.body')}, 160), '') AS last, COALESCE(m.direction = 'out', false) AS mine, COALESCE((SELECT left(string_agg(x.body, E'\\n' ORDER BY x.created_at), 4000) FROM messages x WHERE x.thread_id = t.id AND x.direction = 'in'), '') AS said FROM threads t LEFT JOIN LATERAL ${LAST} m ON true WHERE t.person_id = $1 AND t.folder <> 'junk' ORDER BY t.last_at DESC`, [id]),
    one(`SELECT v.source, v.campaign, v.landing, v.device, v.country, v.seconds, v.projects, v.started_at FROM visits v JOIN people h ON h.visit_id = v.id WHERE h.id = $1`, [id]), one(`SELECT h.invited_at, h.portal_seen AS last_seen, h.access_ended_at AS ended_at, ${MAY} AS open FROM people h WHERE h.id = $1`, [id]), unreached(id),
  ]);
  return { person: p, facts: f, projects, proposals, requests: asked, events, payments, threads, visit: visit ?? null, portal, lost, cards: cards(), tax: await taxOn(), times: await freeTimes(), ways: await ways(), reviewed: (await q(`SELECT project_id::int AS id FROM reviews WHERE person_id = $1`, [id])).map((r) => r.id), care_consents: await consentsOf(id), google_review: googleReview(), ...(p.email && p.mail_bad !== 'bounced' ? {} : { same: await likely(id), loose: await loose(id) }) };
}
async function projectPage(id: number) {
  const p = await project(id);
  const [who, steps, deliverables, files, asked, payments, proposals, events] = await Promise.all([
    person(p.person_id), q(`SELECT ${STEP} FROM steps s WHERE s.project_id = $1 ORDER BY s.sort, s.id`, [id]), q(`SELECT ${DELIVERABLE} FROM deliverables d WHERE d.project_id = $1 ORDER BY d.id DESC`, [id]), q(`SELECT ${FILE} FROM project_files f WHERE f.project_id = $1 ORDER BY f.id DESC`, [id]),
    requests('r.project_id = $1', [id]), q(`SELECT ${PAYMENT} FROM payments y WHERE y.project_id = $1 ORDER BY y.paid_on IS NOT NULL, y.due_on, y.open_days IS NULL, y.label, y.id`, [id]), q(`SELECT ${PROPOSAL} FROM proposals o WHERE o.project_id = $1 OR (o.id = $2 AND o.person_id = $3) ORDER BY o.id DESC`, [id, p.paid_with ?? null, p.person_id]), calendar(...YEARS, { project: id }),
  ]);
  return { project: p, person: who, steps, deliverables, files, requests: asked, payments, proposals, events, cards: cards(), tax: await taxOn(), plan: (await plansOf([id])).get(id) ?? null, siblings: await siblings(p), care_items: await careItems(id) };
}
/** The services a client pays directly, in the order Alex put them. */
export async function careItems(project: number | number[]) {
  return q(`SELECT ${CARE_ITEM} FROM plan_items i WHERE i.project_id = ANY($1::bigint[]) AND i.paid_to = 'them' ORDER BY i.sort, i.id`, [[project].flat()]);
}
/** The other projects one yes made, when a proposal was for several (src/shared/groups.ts): the first one, which has the payments, and those that name it. Only this client's. */
async function siblings(p: Row): Promise<Row[]> {
  return q(`SELECT ${PROJECT} FROM projects p, (SELECT o.id, o.project_id FROM proposals o WHERE o.status = 'accepted' AND o.person_id = $2 AND (o.id = $3 OR (o.project_id = $1 AND EXISTS (SELECT 1 FROM projects x WHERE x.paid_with = o.id)))) o
    WHERE p.person_id = $2 AND p.id <> $1 AND (p.paid_with = o.id OR p.id = o.project_id) ORDER BY p.id`, [p.id, p.person_id, p.paid_with ?? null]);
}
export async function today() {
  const now = new Date(), midnight = String(moment(dayOf(now))), week = String(moment(inDays(8, now)));
  const [open, names, events, counts, news, deadlines, clocks, away] = await Promise.all([
    matters(null), q(`SELECT id::int, name, email FROM people`), calendar(midnight, week),
    one(`SELECT count(*) FILTER (WHERE h.stage IN ('new','talking','quoted') AND ${SEEN('h')} AND NOT h.is_test)::int AS leads, count(*) FILTER (WHERE h.stage = 'won' AND NOT h.is_test)::int AS clients, COALESCE(sum(h.monthly) FILTER (WHERE h.stage = 'won' AND NOT h.is_test), 0)::int AS monthly,
      (SELECT count(*) FROM projects p WHERE phase IN ${ACTIVE} AND NOT EXISTS (SELECT 1 FROM people x WHERE x.id = p.person_id AND x.is_test))::int AS building, (SELECT count(*) FROM requests WHERE status IN ('new','working','ready'))::int AS requests, ((SELECT count(*) FROM knowledge WHERE status = 'proposed') + (SELECT count(*) FROM client_memory WHERE status = 'proposed'))::int AS lessons, ${MOVED_TO_SPAM}::int AS spam FROM people h`),
    q(`SELECT x."when", x.text, x."where", x.id, x.person_id::int AS person FROM (
        SELECT m.created_at AS "when", CASE WHEN ${UNREF('m.body')} = '' AND t.channel = 'whatsapp' THEN 'wrote on WhatsApp' WHEN ${UNREF('m.body')} = '' AND t.channel = 'instagram' THEN 'wrote on Instagram' WHEN m.body = '' AND m.headers->>'note' LIKE '%Book your free consultation%' THEN 'asked for a free consultation' WHEN m.body = '' THEN 'asked what it would cost' ELSE 'wrote: ' || left(regexp_replace(${UNREF('m.body')}, '\\s+', ' ', 'g'), 90) END AS text, 'thread' AS "where", t.id::int, t.person_id FROM messages m JOIN threads t ON t.id = m.thread_id WHERE m.direction = 'in' AND t.folder <> 'junk' AND ${REAL}
        UNION ALL SELECT r.created_at, 'asked for a change: ' || r.title, 'request', r.id::int, p.person_id FROM requests r JOIN projects p ON p.id = r.project_id WHERE r."by" = 'client' AND r.message_id IS NULL -- Their message is there already.
        UNION ALL SELECT n.created_at, 'added a note to: ' || r.title, 'request', r.id::int, p.person_id FROM request_notes n JOIN requests r ON r.id = n.request_id JOIN projects p ON p.id = r.project_id WHERE n.who = 'client'
        UNION ALL SELECT o.answered_at, CASE o.status WHEN 'accepted' THEN 'accepted the proposal: ' ELSE 'said no to the proposal: ' END || o.title, 'proposal', o.id::int, o.person_id FROM proposals o WHERE o.status IN ('accepted','declined') AND o.answered_at IS NOT NULL
        UNION ALL SELECT o.seen_at, 'opened the proposal: ' || o.title, 'proposal', o.id::int, o.person_id FROM proposals o WHERE o.seen_at IS NOT NULL AND o.status = 'sent'
        UNION ALL SELECT d.answered_at, CASE d.status WHEN 'accepted' THEN 'approved: ' ELSE 'asked for changes in: ' END || d.title, 'project', p.id::int, p.person_id FROM deliverables d JOIN projects p ON p.id = d.project_id WHERE d.status IN ('accepted','changes') AND d.answered_at IS NOT NULL
        UNION ALL SELECT s.done_at, 'finished: ' || s.title, 'project', p.id::int, p.person_id FROM steps s JOIN projects p ON p.id = s.project_id WHERE s.who = 'client' AND s.done_at IS NOT NULL AND NOT EXISTS (SELECT 1 FROM proposals WHERE project_id = p.id AND answered_at = s.done_at)
        -- Alex can note a payment days later. Then only its day is known.
        UNION ALL SELECT CASE WHEN (y.paid_at AT TIME ZONE '${TZ}')::date = y.paid_on THEN y.paid_at ELSE LEAST(now(), (y.paid_on + time '12:00') AT TIME ZONE '${TZ}') END, 'paid: ' || y.label || ', ' || ${SUM}, 'project', p.id::int, p.person_id FROM payments y JOIN projects p ON p.id = y.project_id WHERE y.paid_on IS NOT NULL
        UNION ALL SELECT f.created_at, 'sent a file: ' || f.name, 'project', p.id::int, p.person_id FROM project_files f JOIN projects p ON p.id = f.project_id WHERE f."by" = 'client'
        UNION ALL SELECT d.sent_at, 'sent their answers: ' || d.title, 'project', p.id::int, p.person_id FROM input_docs d JOIN projects p ON p.id = d.project_id WHERE d.status = 'done' AND d.sent_at IS NOT NULL
      ) x JOIN people h ON h.id = x.person_id WHERE x."when" > now() - interval '14 days' AND x."when" <= now() ORDER BY x."when" DESC LIMIT 20`),
    soonDue(dayOf(now)), // The business's own tax and filing dates, from 14 days before (deadlines.ts). Apart from `next`, which is about people.
    careClocks(now), awaySoon(now),
  ]);
  const name = new Map(names.map((p) => [p.id, (p.name || (p.email && nameOf(p.email)[0]) || p.email) as string])), // The name the inbox shows (Add.tsx called): dana.whitfield@… is Dana Whitfield there and here.
    all = things(open, now), per = nextPer(open.filter((m) => m.kind !== 'card'), now), lines = [...per.values(), ...all.filter((t) => t.card)].sort((a, b) => a.rank - b.rank);
  // A client on care was promised an answer within 24 hours (clocks.ts): their line says when it is due, with Alex's days off counted out. One whose time is up has its own place on top.
  const clockOf = (t: Next) => clocks.find((c) => (t.where === 'thread' || t.where === 'request') && c.place === t.where && c.id === t.id), timed = (t: Next): Next => { const c = clockOf(t); return c ? { ...t, by: c.by, ...(c.late ? { late: true } : {}) } : t; };
  // Somebody Alex is about to call has one line, with what they wrote in it.
  return { waiting: all.filter((t) => t.waiting && per.get(t.person_id)!.rank > 0).map((t) => timed({ ...bare(t), what: `${name.get(t.person_id)}: ${t.what}` })), next: lines.map((t) => ({ ...timed(bare(t)), person: name.get(t.person_id) ?? null })), events, counts, news: news.map(({ person, ...n }) => ({ ...n, text: `${name.get(person) ?? 'Somebody'} ${n.text}` })), owed: await owed(), deadlines,
    clocks: clocks.map(({ place, id, name: who, words, note, arrived, by, late, soon }) => ({ where: place, id, person: who, words, note, arrived, by, late, soon })), ...(away ? { away } : {}) };
}
/** ?from= and ?to= are days, both included, or moments. Without them: the last month and the next three. */
function range(url: URL): [string, string] {
  const a = url.searchParams.get('from') ?? '', b = url.searchParams.get('to') ?? '', now = Date.now();
  const from = a ? String(moment(a)) : String(moment(inDays(-31, now)));
  return [from, b ? (isDay(b) ? String(moment(dayOf(Date.parse(`${b}T17:00:00Z`) + DAY))) : String(moment(b))) : String(moment(inDays(92, now)))];
}

/* ---------- Writing ---------- */
/** People's money comes from their projects, once they have one, so the Money page stays right. The monthly part counts from the day a project is live, which is when a care plan starts. */
export async function syncMoney(personId: number) {
  await q(`UPDATE people h SET one_time = s.once, monthly = s.monthly FROM (SELECT count(*) AS n, COALESCE(sum(one_time), 0)::int AS once,
      COALESCE(sum(${MONTHLY()}), 0)::int AS monthly FROM projects WHERE person_id = $1) s WHERE h.id = $1 AND s.n > 0`, [personId]);
}
async function savePerson(id: number, b: Row) {
  const old = await person(id), set = pick(b, { name: maybe(100), phone: maybe(40), company: maybe(120), note: text(4000), one_time: dollars, monthly: dollars, tax_rate: (v) => (v == null ? null : Number(v) === 0 ? 0 : percent(v)), tax_why: text(200), pay_soon: flag, is_test: flag });
  if (set.tax_rate === 0 && !(set.tax_why ?? old.tax_why)) no('Say why they pay no sales tax. You need the reason if the state ever asks.');
  if ('tax_rate' in set && set.tax_rate !== 0) set.tax_why = '';
  for (const k of ['one_time', 'monthly']) if (k in set && old.projects > 0) { if (set[k] !== old[k]) throw new Fail(409, 'This amount comes from the projects now. Change it there.'); delete set[k]; }
  const email = str(b.email, 254).toLowerCase();
  if (!old.email && !email && 'name' in set && !set.name) no('Add a name first.'); // Somebody without an address is only known by it.
  if ('email' in b && (email || old.email)) {
    if (!isEmail(email)) no('That email address could not be read.');
    if (email !== old.email) {
      if (await one(`SELECT 1 FROM people WHERE email = $1`, [email])) throw new Fail(409, `Somebody else already has this address.${old.email && !(await loose(id)) ? '' : ' If they are the same person, choose them under "Do you know them?".'}`);
      // Whoever reads the old mailbox must not stay signed in.
      await q(`DELETE FROM portal_sessions WHERE person_id = $1`, [id]); await forget('gerz-portal', String(id)); await q(`DELETE FROM client_push_devices WHERE person_id = $1`, [id]); // Their notifications stop too (client-push.ts).
      Object.assign(set, { email, mail_bad: null, mail_bad_at: null });
    }
  }
  if ('tax_rate' in set && set.tax_rate !== old.tax_rate) await beforeTax(id);
  await update('people', id, set);
  // Their payments open soon: the switch first, so no new card page can begin, then every page at Stripe that is still open closes. Saying it again closes what a failed try left open.
  if (set.pay_soon === true) {
    if (!old.pay_soon) await q(`UPDATE people SET pay_soon_at = now() WHERE id = $1 AND pay_soon`, [id]); // A new hold begins now; saying it again keeps the day it began (`opened`).
    await beforeSoon(id);
  }
  if (set.email) await renamed(id, old.email, String(set.email));
  // "Client" by mistake, and back again: they never were one, and Money must not count their price.
  const slip = `stage = 'won' AND won_at > now() - interval '1 day' AND NOT EXISTS (SELECT 1 FROM proposals WHERE person_id = people.id AND status = 'accepted') AND NOT EXISTS (SELECT 1 FROM payments y JOIN projects p ON p.id = y.project_id WHERE p.person_id = people.id AND y.paid_on IS NOT NULL)`;
  if (STAGES.includes(b.stage)) await q(`UPDATE people SET stage = $2::text, won_at = CASE WHEN $2::text = 'won' THEN COALESCE(won_at, now()) WHEN ${slip} THEN NULL ELSE won_at END, ended_at = CASE WHEN $2::text = 'won' OR (${slip}) THEN NULL WHEN won_at IS NOT NULL THEN COALESCE(ended_at, now()) END WHERE id = $1`, [id, b.stage]);
  const told = set.pay_soon === false && old.pay_soon ? await opened(id) : {};
  return { ...(await person(id)), ...told };
}
/**
 * Alex opened their payments. The proposal, "What we agreed" and their page all said "I'll write to you when it opens": this is that email, with what is open.
 * One ever: the moment it went out is claimed in the database first, so a second press, a second tab or opening again later sends nothing. If it doesn't go out, the claim is given back.
 * `told`: 'nothing' when nothing of theirs is open (their yes brings the email about paying), 'before' when they had it already,
 * 'unseen' when the hold was Undo or a slip that they never saw (under an hour, their page not opened, and nothing went to them since it began: no proposal sent or answered, no email, no reply): "You can pay now" would tell them about a hold they never knew of.
 * Then nothing of the opening reaches them at all: no email, and pay_opened_at stays as it was, so their phone gets no "You can pay now" (client-push.ts) and their page no "Payment opened here". `emailed`: whether it went out now.
 */
async function opened(id: number): Promise<{ told?: 'nothing' | 'before' | 'unseen'; emailed?: boolean }> {
  // Decided before anything changes. The launch email, the email after their yes and a proposal all say "payments open soon", so any email or reply since the hold began counts as seen (letters_sent, messages).
  const unseen = !!(await one(`SELECT 1 FROM people h WHERE h.id = $1 AND h.pay_open_told_at IS NULL AND h.pay_soon_at > now() - interval '1 hour' AND (h.portal_seen IS NULL OR h.portal_seen < h.pay_soon_at)
    AND NOT EXISTS (SELECT 1 FROM proposals r WHERE r.person_id = h.id AND (r.sent_at >= h.pay_soon_at OR r.answered_at >= h.pay_soon_at))
    AND NOT EXISTS (SELECT 1 FROM letters_sent l WHERE l.person_id = h.id AND l.created_at >= h.pay_soon_at)
    AND NOT EXISTS (SELECT 1 FROM messages m JOIN threads t ON t.id = m.thread_id WHERE t.person_id = h.id AND m.direction = 'out' AND m.created_at >= h.pay_soon_at)`, [id]));
  if (!unseen) await q(`UPDATE people SET pay_opened_at = now() WHERE id = $1 AND NOT pay_soon`, [id]);
  // Nobody is late at once for days they couldn't pay. A due date that fell inside the hold, from the day it began to today in New York, moves later by the hold's length, and at least to a week from today.
  // A date before the hold stays (they were late already), and so does one after today, which Alex gave for after the hold. A second opening finds nothing left inside, so it moves nothing twice.
  // Paid payments stay, and so do months of a card plan (Stripe's own) and a prepaid care payment, whose day follows care's start (careflow.ts).
  // A hold of less than an hour moves nothing: that is Undo, or a slip, and nobody lost a day. A hold from before December 19, 2026 has no day written down: everything since they came in
  // that is due by today counts as inside it, and moves to a week from today, never further, because how long it really ran isn't known (G-101 was held then).
  const held = `(COALESCE(h.pay_soon_at, h.created_at) AT TIME ZONE '${TZ}')::date`, length = `(${TODAY} - COALESCE((h.pay_soon_at AT TIME ZONE '${TZ}')::date, ${TODAY}))`;
  await q(`UPDATE payments y SET due_on = GREATEST(y.due_on + ${length}, ${TODAY} + 7) FROM projects p, people h WHERE p.id = y.project_id AND h.id = p.person_id AND h.id = $1 AND NOT h.pay_soon
    AND (h.pay_soon_at IS NULL OR h.pay_soon_at < now() - interval '1 hour')
    AND y.paid_on IS NULL AND y.open_days IS NULL AND y.due_on BETWEEN ${held} AND ${TODAY} AND y.stripe_invoice IS NULL AND y.stripe_plan IS NULL AND y.care_for IS NULL`, [id]);
  // What got no date while payments were closed gets it today (payments.open_days).
  await q(`UPDATE payments y SET due_on = COALESCE(y.due_on, ${TODAY} + y.open_days), open_days = NULL FROM projects p, people h WHERE p.id = y.project_id AND h.id = p.person_id AND h.id = $1 AND NOT h.pay_soon AND y.open_days IS NOT NULL AND y.paid_on IS NULL`, [id]);
  const open = await q(`SELECT y.label, y.amount, y.tax_cents / 100.0::float8 AS tax, y.tax_rate::float8, y.dual AND NOT y.monthly AS dual, y.due_on::text AS due, y.link::text, p.name AS project, p.id::int AS project_id FROM payments y JOIN projects p ON p.id = y.project_id
    WHERE p.person_id = $1 AND y.paid_on IS NULL AND NOT y.monthly AND y.amount > 0 AND p.phase NOT IN ('paused','ended') ORDER BY y.due_on NULLS LAST, y.label, y.id`, [id]); // Same day: by name, as on their page, so the first half comes before the second.
  if (!open.length) return { told: 'nothing' };
  if (unseen) return { told: 'unseen' };
  const h = await one(`UPDATE people SET pay_open_told_at = now() WHERE id = $1 AND NOT pay_soon AND pay_open_told_at IS NULL RETURNING email, name`, [id]);
  if (!h) return { told: 'before' };
  const back = () => q(`UPDATE people SET pay_open_told_at = NULL WHERE id = $1`, [id]);
  // Whatever fails between the claim and the email gives the claim back, or the promised email could never go out.
  const emailed = await (async () => {
    const w = await ways(), others = waysNamed(w), dated = open.filter((y) => y.due), sum = (y: Row) => whole(y as { amount: number; tax: number });
    const rows = open.map((y) => ({ label: y.label as string, project: y.project as string, amount: sum(y), ...(y.dual ? { card: byCard(y as { amount: number; tax: number; tax_rate: number; dual: boolean }) } : {}), due: y.due as string | null, ...(y.due && y.due <= dayOf() ? { now: true } : {}) }));
    return tellClient(h.email, openedLetter(h.name ?? '', rows, { cards: cards(), others, ways: !!others, several: new Set(open.map((y) => y.project_id)).size > 1, ...(cards() && dated.length === 1 && open.length === 1 ? { pay: dated[0].link } : {}) }));
  })().catch(async (e) => { await back(); throw e; });
  if (!emailed) await back();
  return { emailed };
}
async function newPerson(b: Row) {
  const email = str(b.email, 254).toLowerCase(), name = str(b.name, 100);
  if (!name || !isEmail(email)) no('Add a name and a working email address.');
  const r = await one(`INSERT INTO people AS h (email, name, phone, company, note, by_hand) VALUES ($1,$2,$3,$4,$5,true)
    ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name, phone = COALESCE(EXCLUDED.phone, h.phone), company = COALESCE(EXCLUDED.company, h.company), note = COALESCE(NULLIF(EXCLUDED.note, ''), h.note), by_hand = true WHERE NOT ${SEEN('h')} RETURNING h.id::int`, [email, name, str(b.phone, 40) || null, str(b.company, 120) || null, str(b.note, 4000)]);
  if (!r) throw new Fail(409, 'This address is already in your list.');
  return { id: r.id };
}

/** A care size, or none (src/shared/careplan.ts). */
const careSize: Parse = (v) => (v == null || v === '' ? null : oneOf(...SIZES)(v));
const PROJECT_RULES: Record<string, Parse> = { name: need(120, 'Give the project a name.'), kind: oneOf('website', 'business', 'app', 'other'), phase: oneOf('planning', 'design', 'building', 'review', 'live', 'paused', 'ended'), summary: text(2000), url: web, admin_url: web, preview_url: web, repo: web, start_on: day, due_on: day, live_on: day, one_time: dollars, monthly: dollars, care: flag, private_note: text(8000), care_size: careSize, app_name: (v) => (v == null ? '' : String(v).replace(/\s+/g, ' ').trim().slice(0, 80)) };
async function saveProject(id: number, b: Row) {
  const old = id ? await project(id) : null, set = pick(old ? b : { name: '', ...b }, PROJECT_RULES);
  if (set.phase === 'live' && !set.live_on && !old?.live_on) set.live_on = dayOf();
  if (old && 'monthly' in set && set.monthly !== old.monthly) await beforePrice(id);
  if (old && set.care === true && !old.care) { set.self_at = null; set.line_at = null; } // Alex says so, whatever the client chose before.
  if (old) await update('projects', id, set);
  else {
    const p = await person(idOf(String(b.person_id ?? '')));
    // The first project takes over the amounts noted on the person, so nothing gets lost.
    if (!p.projects) { set.one_time ??= p.one_time; if (!('monthly' in set) && p.monthly) { set.monthly = p.monthly; if (p.stage === 'won') set.care ??= true; } } // Somebody who pays every month already goes on doing so.
    id = await insert('projects', { person_id: p.id, ...set });
  }
  // A later launch day moves the first charge of care agreed with a proposal later at Stripe too (stripe.ts `followLaunch`).
  if (old && 'live_on' in set && set.live_on && set.live_on !== old.live_on) await followLaunch(id).catch((e) => console.error('care trial:', e.message));
  const now = await project(id);
  await syncMoney(now.person_id);
  // Something new can go live on a site that already is; then the form says so with `tell`.
  if (!old || now.phase !== 'live' || (old.phase === 'live' && !('tell' in b))) return now;
  const owed = await launched(id);
  // Care agreed with the proposal: its reminder, if the first charge is a week away already (careflow.ts). After the launch email, which says the day too.
  const reminders = () => careReminders(id).catch((e) => console.error('care reminder:', e.message));
  if (b.tell !== true) { await reminders(); return now; }
  const h = (await personOf(id))!, plan = (await plansOf([id])).get(id), deal = plan?.agreed;
  const care = !deal ? '' : deal.plan === 'none' ? (deal.starts ? `Your first 30 days are included until ${named(deal.starts)}. Then we hand everything over: the code with a short guide, and we remove our access.` : '')
    : deal.starts ? `Care starts on ${named(deal.starts)}, as agreed: ${planPrice(deal.plan, plan!.amount)}${plan!.tax ? ' plus sales tax' : ''}. ${cards() ? `Please add your card on your page before then. Nothing is charged before ${named(deal.starts)}, and you can cancel any time.` : "We'll write to you about how to pay. You can cancel any time on your page."}` : '';
  const emailed = await tellClient(h.email, launchLetter(h.name, { name: now.name, url: now.url }, owed, cards(), now.monthly > 0 && plan?.state === 'offer' && !deal, care));
  await reminders();
  return { ...now, emailed };
}
/** The link to pay without signing in, for an email about money: only when exactly one payment is due or will be, so it can't be the wrong one. */
export async function onlyOpen(id: number): Promise<string | undefined> {
  const open = await q(`SELECT link::text FROM payments WHERE project_id = $1 AND paid_on IS NULL AND due_on IS NOT NULL`, [id]);
  return open.length === 1 ? open[0].link : undefined;
}
/** What going live settles by itself: its step is done and so is Alex's work before it (a note only Alex sees stays open), and what was agreed to be paid at launch gets a date. Gives the payment that is open now. */
async function launched(id: number): Promise<{ label: string; amount: number; card?: number; others?: string; due: string; link?: string; soon?: boolean } | null> {
  const open = await q(`SELECT id, title, who, visible FROM steps WHERE project_id = $1 AND done_at IS NULL ORDER BY sort, id`, [id]), last = open.findLastIndex((s) => s.who === 'me' && LAUNCH.test(s.title));
  for (const s of open.slice(0, last + 1)) if (s.who === 'me' ? s.visible || LAUNCH.test(s.title) : JUDGE.test(s.title)) await q(`UPDATE steps SET done_at = now() WHERE id = $1`, [s.id]);
  // While their payments are closed, what is due a week after launch is due a week after they open instead (`opened`).
  const soon = !!(await one(`SELECT h.pay_soon FROM projects p JOIN people h ON h.id = p.person_id WHERE p.id = $1`, [id]))?.pay_soon;
  const dated = await q(`UPDATE payments SET due_on = CASE WHEN $3 THEN NULL ELSE $2::date END, open_days = CASE WHEN $3 THEN 7 END WHERE project_id = $1 AND paid_on IS NULL AND due_on IS NULL AND open_days IS NULL AND NOT monthly RETURNING label, amount, tax_cents / 100.0::float8 AS tax, tax_rate::float8, dual, due_on::text AS due`, [id, inDays(7), soon]);
  const y = dated[0] ?? await one(`SELECT label, amount, tax_cents / 100.0::float8 AS tax, tax_rate::float8, dual, due_on::text AS due FROM payments WHERE project_id = $1 AND paid_on IS NULL AND NOT monthly ORDER BY due_on DESC, id DESC LIMIT 1`, [id]);
  // Work can start before anything is paid while payments are closed (G-101, December 19, 2026): then the launch email names everything still open, not only the second half.
  const all = soon ? await q(`SELECT amount, tax_cents / 100.0::float8 AS tax, tax_rate::float8, dual FROM payments WHERE project_id = $1 AND paid_on IS NULL AND NOT monthly AND amount > 0`, [id]) : [];
  if (y && all.length > 1) { const sum = (f: (x: Row) => number) => Math.round(all.reduce((n, x) => n + f(x), 0) * 100) / 100, dual = all.some((x) => x.dual); return { label: 'Whole price', amount: sum((x) => whole(x as { amount: number; tax: number })), ...(dual ? { card: sum((x) => byCard(x as { amount: number; tax: number; tax_rate: number; dual: boolean })), others: waysNamed(await ways()) } : {}), due: '', link: await onlyOpen(id), soon }; }
  return y ? { label: y.label, amount: whole(y as { amount: number; tax: number }), ...(y.dual ? { card: byCard(y as { amount: number; tax: number; tax_rate: number; dual: boolean }), others: waysNamed(await ways()) } : {}), due: y.due ? named(y.due) : '', link: await onlyOpen(id), ...(soon ? { soon } : {}) } : null;
}
/**
 * Keeps the plan in step with what is shown, so nobody reads "Planning" beside a finished design. Only forwards, and only where it is plain:
 * the first design shown begins the design, a link shown while building begins their review, and their yes to either finishes its step.
 */
export async function follows(d: Row, what: 'shown' | 'accepted') {
  const p = await project(d.project_id), early = ['planning', 'design'].includes(p.phase), s = await one(`SELECT id, title FROM steps WHERE project_id = $1 AND done_at IS NULL AND who = 'me' ORDER BY sort, id LIMIT 1`, [p.id]);
  if (d.kind === 'guide') return;
  // "The first version of your site" is the design too, when that is the step we are at.
  const design = DESIGN.test(d.title) || (early && d.kind === 'link' && /\bdesign\b/i.test(s?.title ?? ''));
  if (what === 'shown') { const to = p.phase === 'planning' && design ? 'design' : p.phase === 'building' && d.kind === 'link' ? 'review' : ''; if (to) await q(`UPDATE projects SET phase = $2 WHERE id = $1 AND phase = $3`, [p.id, to, p.phase]); return; }
  if (s && !LAUNCH.test(s.title) && (early && design ? /\bdesign\b/i.test(s.title) : ['review', 'live'].includes(p.phase) && /\b(build|try|test)\b/i.test(s.title))) await q(`UPDATE steps SET done_at = now() WHERE id = $1`, [s.id]);
  // Their answer is also their own next step, such as "Say what you would change in the design".
  const own = await one(`SELECT id, title, who FROM steps WHERE project_id = $1 AND done_at IS NULL ORDER BY sort, id LIMIT 1`, [p.id]);
  if (own?.who === 'client' && (early ? design : ['review', 'live'].includes(p.phase)) && JUDGE.test(own.title)) await q(`UPDATE steps SET done_at = now() WHERE id = $1`, [own.id]);
  if (early && design) await q(`UPDATE projects SET phase = 'building' WHERE id = $1 AND phase = $2`, [p.id, p.phase]);
}
/** The day Alex is back, if the calendar says they are away today: an event of whole days, about nobody, that clients may see. */
export async function backOn(): Promise<string | null> {
  const e = await one(`SELECT max(COALESCE(ends_at, starts_at)) AS till FROM events WHERE person_id IS NULL AND project_id IS NULL AND visible AND all_day AND starts_at <= now() AND COALESCE(ends_at, starts_at) > now() - interval '1 day'`);
  return e?.till ? dayOf(+new Date(e.till) + 1.5 * DAY) : null;
}

/** What a service the client pays directly costs, typed in dollars with cents. Stored in cents. */
const cents: Parse = (v) => { const n = Math.round(Number(v ?? 0) * 100); return Number.isFinite(n) && n >= 0 && n <= 100_000_000 ? n : no('An amount has to be a number of dollars, zero or more.'); };
/** Steps, deliverables, payments and events are saved the same way: a list of known fields, each with its own check. */
const done: Parse = (v) => (v === true ? new Date().toISOString() : v === false ? null : moment(v));
const order: Parse = (v) => Math.min(100_000, Math.max(-100_000, Math.round(Number(v) || 0)));
const ITEMS: Record<string, { noun: string; select: string; must: string[]; rules: Record<string, Parse> }> = {
  steps: { noun: 'step', select: `SELECT ${STEP} FROM steps s WHERE s.id = $1`, must: ['title'], rules: { title: need(200, 'Say what has to happen.'), detail: text(4000), who: oneOf('me', 'client'), due_on: day, done_at: done, sort: order, visible: flag } },
  deliverables: { noun: 'deliverable', select: `SELECT ${DELIVERABLE} FROM deliverables d WHERE d.id = $1`, must: ['title'], rules: { title: need(200, 'Give it a title.'), note: text(8000), kind: oneOf('link', 'file', 'guide'), url: web, file_id: (v) => (v == null ? null : idOf(String(v)) || no('That file is gone.')), status: oneOf('draft', 'ready', 'accepted', 'changes') } },
  payments: { noun: 'payment', select: `SELECT ${PAYMENT} FROM payments y WHERE y.id = $1`, must: ['label', 'amount'], rules: { label: need(120, 'Say what the payment is for.'), amount: (v) => dollars(v) || no('Add an amount in dollars.'), due_on: day, paid_on: day, method: maybe(60), monthly: flag, dual: flag } },
  /** The services a client pays directly, for "Your care plan" on their page (src/shared/careplan.ts). Only 'them' so far: what is paid to us comes with Stripe's items (CARE-PLAN.md step 3). */
  plan_items: { noun: 'service', select: `SELECT ${CARE_ITEM} FROM plan_items i WHERE i.id = $1`, must: ['name'], rules: { name: need(80, 'Say what the service is, such as Hosting.'), vendor: text(80), cents, every: oneOf('month', 'year', 'once'), needed: flag, about: flag, note: text(300), sort: order } },
  events: { noun: 'event', select: `SELECT e.id::int, e.person_id::int, e.project_id::int, COALESCE(h.name, h.email) AS person, e.kind, e.title, e.starts_at, e.ends_at, e.all_day, e.link, e.note, e.visible, e.outcome FROM events e LEFT JOIN people h ON h.id = e.person_id WHERE e.id = $1`, must: ['title', 'starts_at'], rules: { title: need(200, 'Give the event a title.'), kind: oneOf('call', 'due', 'launch', 'other'), starts_at: (v) => moment(v) ?? no('Say when it is.'), ends_at: moment, all_day: flag, link: web, note: text(4000), visible: flag, outcome: (v) => (v == null ? null : oneOf('write', 'proposal', 'again', 'no', 'done')(v)) } },
};
/** One of them as its form shows it: a payment's form has a switch for the tax. */
const shown = async (kind: string, id: number): Promise<Row> => { const r = (await one(ITEMS[kind].select, [id])) ?? gone(ITEMS[kind].noun); return kind === 'payments' ? { ...r, taxed: r.tax > 0 } : r; };
async function saveItem(kind: string, id: number, b: Row): Promise<Row> {
  const { noun, select, must, rules } = ITEMS[kind], old = id ? (await one(select, [id])) ?? gone(noun) : null;
  if (kind === 'plan_items' && 'price' in b) { const { price, ...rest } = b; b = { ...rest, cents: price }; } // Dollars on the screen, cents in the table.
  const set: Row = pick(old ? b : { ...Object.fromEntries(must.map((k) => [k, undefined])), ...b }, rules);
  let ready = false;
  if (kind === 'events') {
    if (b.project_id) { const p = await project(idOf(String(b.project_id))); set.project_id = p.id; set.person_id = p.person_id; } // An event about a project always belongs to that project's client.
    else { if ('project_id' in b) set.project_id = null; if ('person_id' in b) { set.person_id = b.person_id == null ? null : (await person(idOf(String(b.person_id)))).id; if (old?.project_id && set.person_id !== old.person_id) set.project_id = null; } }
    const start = set.starts_at ?? old?.starts_at, end = 'ends_at' in set ? set.ends_at : old?.ends_at;
    if (end && +new Date(end) < +new Date(start)) no('The end is before the start.');
    if (set.starts_at && +new Date(set.starts_at) > Date.now() && !('outcome' in set)) set.outcome = null; // Moved to a later day: that call is still to come.
  } else if (!old) set.project_id = (await project(idOf(String(b.project_id ?? '')))).id;
  if (kind === 'plan_items' && !old && !('sort' in set)) set.sort = (await one(`SELECT COALESCE(max(sort), 0) + 1 AS n FROM plan_items WHERE project_id = $1`, [set.project_id]))!.n;
  if (kind === 'steps' && !old && !('sort' in set)) set.sort = (await one(`SELECT COALESCE(max(sort), 0) + 1 AS n FROM steps WHERE project_id = $1`, [set.project_id]))!.n;
  if (kind === 'deliverables') {
    const all = { ...old, ...set }, status = set.status ?? old?.status ?? 'draft';
    if (set.status && set.status !== old?.status && !['draft', 'ready'].includes(set.status)) no('Only the client can accept it or ask for changes.');
    if (set.file_id && !(await one(`SELECT 1 FROM project_files WHERE id = $1 AND project_id = $2`, [set.file_id, all.project_id]))) no('That file is gone.');
    if (set.status === 'ready' && !(await personOf(all.project_id))?.email) no(NO_EMAIL);
    if (status !== 'draft' && (all.kind ?? 'link') === 'link' && !all.url) no('Add the link first.');
    if (status !== 'draft' && all.kind === 'file' && !all.file_id) no('Add the file first.');
    if (status !== 'draft' && all.kind === 'guide' && !all.note) no('Write the instructions first.');
    ready = set.status === 'ready' && old?.status !== 'ready';
    if (ready) { set.answer = null; set.answered_at = null; }
  }
  // Only the amount is typed; the tax follows from it. A payment keeps the rate it was made with, the form sends the one it shows, and a new month of care has what the client chose.
  if (kind === 'payments' && (!old || ['amount', 'monthly', 'taxed'].some((k) => k in b))) {
    const all = { ...old, ...set }, plan = !old && all.monthly ? (await plansOf([all.project_id])).get(all.project_id) : null, taxed = 'taxed' in b ? b.taxed === true : old ? old.tax > 0 : !plan || !!plan.tax;
    if (!old || all.amount !== old.amount || all.monthly !== old.monthly || taxed !== old.tax > 0) Object.assign(set, await paymentTax(all.project_id, all.amount, !!all.monthly, taxed, old?.tax_rate || (taxed && b.tax_rate ? percent(b.tax_rate) : plan?.by?.rate), plan?.by?.hosting));
  }
  // Two prices only for a single payment. A new one has them when the project's proposal had them, unless the form says otherwise.
  if (kind === 'payments') {
    const all = { ...old, ...set };
    if (set.due_on || set.paid_on) set.open_days = null; // A date Alex gives it is the date.
    if (all.monthly) set.dual = false;
    else if (!old && !('dual' in b)) set.dual = !!(await one(`SELECT 1 FROM proposals WHERE (project_id = $1 OR id = (SELECT paid_with FROM projects WHERE id = $1 AND person_id = proposals.person_id)) AND status = 'accepted' AND card_pricing = 'dual' ORDER BY answered_at DESC LIMIT 1`, [all.project_id]));
    if (old && set.dual === old.dual) delete set.dual;
  }
  if (old) await update(kind, id, set); else id = await insert(kind, set);
  const row = (await one(select, [id]))!;
  if (kind === 'payments' && (row.monthly || old?.monthly)) await syncMoney((await personOf(row.project_id))!.id); // A month paid by hand is what makes a plan paid by hand.
  if (!ready) return row;
  const p = await project(row.project_id), h = (await personOf(p.id))!;
  await follows(row, 'shown');
  return { ...row, emailed: await tellClient(h.email, deliverableLetter(h.name, row as any, old?.status === 'changes')) };
}

const PARTS = ['intro', 'needs', 'steps', 'without', 'after'] as const;
const proposal = async (id: number) => (await one(`SELECT ${PROPOSAL} FROM proposals o WHERE o.id = $1`, [id])) ?? gone('proposal');
const lines: Parse = (v) => JSON.stringify((Array.isArray(v) ? v : []).slice(0, 20).map((x) => str(x, 400).replace(/\s+/g, ' ')).filter(Boolean));
/** A part can name the project it belongs to (src/shared/groups.ts). Without a name it is the proposal's own, and the field is left out, so a proposal without groups is stored as before. */
/** A discount is one part with a price below zero (src/shared/discount.ts); in percent, its price is counted here again from the others. Never more than one, and never more than the parts. */
const items: Parse = (v) => {
  const l: { text: string; detail: string; price: number; off?: number; group?: string }[] = withDiscount((Array.isArray(v) ? v : []).slice(0, 40).map((x) => {
    const group = groupName(x?.group), off = x?.off == null ? null : Number.isInteger(x.off) && x.off >= 0 && x.off <= 10_000 ? (x.off as number) : no('A discount in percent goes up to 100%.'), cut = off != null || Number(x?.price) < 0;
    return { text: str(x?.text, 200), detail: str(x?.detail, 1000), price: cut ? 0 - (dollars(Math.abs(Number(x?.price ?? 0))) as number) : (dollars(x?.price) as number), ...(cut ? { off: off ?? 0 } : {}), ...(group ? { group } : {}) };
  }).filter((x) => x.text));
  if (new Set(l.map((x) => (x.group ?? '').toLowerCase())).size > MOST_GROUPS) no(`One proposal makes at most ${MOST_GROUPS} projects.`);
  if (l.filter(isDiscount).length > 1) no('One discount on the whole proposal is enough. Remove the other one.');
  if (l.reduce((t, x) => t + x.price, 0) < 0) no('The discount is larger than the parts. Make it smaller first.');
  return JSON.stringify(l);
};
const PROPOSAL_RULES: Record<string, Parse> = { title: need(160, 'Give the proposal a title.'), intro: text(4000), items, needs: lines, steps: lines, without: lines, after: text(2000), one_time: dollars, monthly: dollars, deposit: dollars, credit_line: flag, line_free: flag, /** Left out, it is one price, as before: only the admin, which shows the card prices, asks for two (src/shared/pay.ts). */ card_pricing: oneOf('single', 'dual'), weeks: (v) => (v == null || v === '' ? null : Math.min(200, Math.max(1, Math.round(Number(v)) || 1))), valid_until: day, care_size: careSize, care_words: text(2000), /** Agreed on the call (src/shared/careflow.ts). The guide price is fixed when it is sent. */ care_plan: oneOf('month', 'year', 'none'), care_why: text(500), /** A promotion on Monthly (src/shared/careflow.ts `isPromo`): only these fields, whole numbers in their ranges, or none. */ care_promo: promoField };
/** A promotion as the editor sends it: an object of exactly the right shape, or nothing. Stored as it is (jsonb). */
function promoField(v: unknown) {
  if (v == null || v === '') return null;
  const o = typeof v === 'string' ? (() => { try { return JSON.parse(v); } catch { return null; } })() : v;
  if (!isPromo(o)) no('A promotion is half price for 1 to 6 months, or 1 to 12 months prepaid for a whole number of dollars.');
  return JSON.stringify(o.kind === 'half' ? { kind: 'half', months: o.months } : { kind: 'prepaid', months: o.months, dollars: o.dollars });
}
/** One after the other, so that two tabs can't both believe they were first. */
export const saveProposal = (id: number, b: Row): Promise<Row> => tx(async () => { if (id && b.was) await q(`SELECT 1 FROM proposals WHERE id = $1 FOR UPDATE`, [id]); return writeProposal(id, b); });
async function writeProposal(id: number, b: Row): Promise<Row> {
  const old = id ? await proposal(id) : null;
  // Sent or answered meanwhile: writing on would take it back without a word.
  if (old && b.was) { if (b.was.status) asShown({ status: b.was.status }, old); keepBoth(b, old); }
  if (old?.status === 'accepted') throw new Fail(409, 'This proposal was accepted, so it can no longer be changed. Write a new one.');
  const set: Row = pick(old ? b : { title: '', ...b }, PROPOSAL_RULES);
  if (set.items && !('one_time' in set)) set.one_time = JSON.parse(set.items).reduce((t: number, x: Row) => t + x.price, 0); // Without a total of its own, the price is the sum of its parts.
  if (!old) set.person_id = (await person(idOf(String(b.person_id ?? '')))).id;
  if ('project_id' in b) {
    const p = b.project_id == null ? null : await project(idOf(String(b.project_id)));
    if (p && p.person_id !== (old?.person_id ?? set.person_id)) no('That project belongs to somebody else.');
    set.project_id = p?.id ?? null;
  }
  const all = { one_time: 0, deposit: 0, ...old, ...set };
  if (all.deposit > all.one_time) no('The deposit is larger than the price.');
  if (set.care_plan === 'none') set.monthly = 0; // No care: nothing a month, whatever the field said.
  if ((set.care_plan ?? old?.care_plan) !== 'month' && (old?.care_promo || set.care_promo)) set.care_promo = null; // A promotion goes only with Monthly: Yearly or No care drop it.
  // A proposal that still has its parts inside `intro` gets its fields as soon as one of them, or the opening, is changed.
  if (PARTS.some((k) => k in set)) {
    const now = { ...(old ?? EMPTY), ...Object.fromEntries(PARTS.filter((k) => k in set).map((k) => [k, k === 'intro' || k === 'after' ? set[k] : JSON.parse(set[k])])) } as Letter, was = old ? letterOf(old as unknown as Letter) : EMPTY, folded = !!old && !old.needs.length && !old.steps.length && !old.without.length && !old.after;
    const l = folded && !('intro' in set) ? { ...was, ...Object.fromEntries(PARTS.filter((k) => k in set).map((k) => [k, now[k]])) } : letterOf(now);
    for (const k of PARTS) set[k] = typeof l[k] === 'string' ? l[k] : JSON.stringify(l[k]);
  }
  if (!old) return proposal(await insert('proposals', set));
  // The client must never accept something other than what they read, so a change takes the proposal back until it is sent again.
  if (Object.keys(set).length) {
    const k = Object.keys(set), r = await one(`UPDATE proposals SET ${k.map((c, i) => `"${c}" = $${i + 2}`).join(', ')}, status = 'draft', tax = NULL, seen_at = NULL, answered_at = NULL WHERE id = $1 AND status <> 'accepted' RETURNING id`, [id, ...Object.values(set)]);
    if (!r) throw new Fail(409, 'This proposal was accepted a moment ago, so it can no longer be changed.');
  } else if (b.status === 'declined') await q(`UPDATE proposals SET status = 'declined', answered_at = now() WHERE id = $1 AND status = 'sent'`, [id]);
  else if (b.status === 'draft') await q(`UPDATE proposals SET status = 'draft', tax = NULL, seen_at = NULL, answered_at = NULL WHERE id = $1 AND status IN ('sent','declined')`, [id]);
  return proposal(id);
}
/** No answer from the email service. The email may still arrive, so what it announces has to stay. */
const silent = (e: unknown) => e instanceof MailFail && e.code === 0;
/** A proposal for something that is live already adds to it, and nothing new has to run. */
const liveOn = async (o: Row) => (o.project_id ? (await one(`SELECT live_on::text FROM projects WHERE id = $1`, [o.project_id]))?.live_on ?? null : null) as string | null;
async function sendProposal(id: number, shown: unknown) {
  const o = await proposal(id), h = await person(o.person_id);
  asShown(shown, o);
  if (o.status === 'accepted') throw new Fail(409, 'This proposal was already accepted.');
  if (o.status === 'sent' && Date.now() - +new Date(o.sent_at) < 60_000) throw new Fail(409, 'You sent this a moment ago.');
  if (await one(`SELECT 1 FROM people WHERE id = $1 AND access_ended_at IS NOT NULL`, [h.id])) throw new Fail(409, 'Their access has ended, so they could not open it. Invite them again first.');
  if (!h.email) no(NO_EMAIL);
  if (!o.items.length) no('Add at least one line that says what the client gets.');
  if (!o.one_time) no('Add a price first.'); // A monthly price alone is nothing to say yes to: care is chosen after launch.
  const priced = o as { items: { price: number }[]; one_time: number }, parts = partsSum(priced); // Never a client reading part prices that don't add up to what they agree to.
  if (partsClash(priced)) no(`The parts add up to $${parts.toLocaleString('en-US')}, but the total says $${Number(o.one_time).toLocaleString('en-US')}. Make them agree, then send it.`);
  if (o.valid_until && o.valid_until < dayOf()) no('The last day to accept is in the past. Choose a new one.');
  // Care as agreed on the call (src/shared/careflow.ts). The editor gives every draft its plan (an older one with care offered is Monthly at that price, one without is No care),
  // and so did the upgrade (care-tables.ts). Without one it is sent as before December 19, 2026: the client chooses after launch.
  const plan = o.care_plan as CarePlan | null, m = careParts(o as any, NO_CREDIT), care = Math.max(0, m.care - m.line), normal = charged(plan) && o.care_size ? chartMonthly(o.care_size, false) : null;
  if (charged(plan) && !(care > 0)) no('Give care its price, or choose No care.');
  if (charged(plan) && needsWhy(normal, care) && !String(o.care_why ?? '').trim()) no(`Care is above the usual $${normal} a month for size ${o.care_size}. Write why, for the client, or use the recommended price.`);
  // A promotion (src/shared/careflow.ts): Monthly only, and prepaid never above its months at the plan's price, which the gerz.dev line is part of.
  const promoWhy = promoWrong(o.care_promo, plan, m.care);
  if (promoWhy) no(`${promoWhy} Change the promotion, or take it out.`);
  if (plan) {
    // An older line under "Not included" about care after the first month says what was agreed now (Alex, December 19).
    const without = fixAfterLine(o.without, plan, m.care);
    await q(`UPDATE proposals SET care_normal = $2, monthly = CASE WHEN care_plan = 'none' THEN 0 ELSE monthly END, without = $3::jsonb WHERE id = $1 AND status <> 'accepted'`, [id, normal, JSON.stringify(without)]);
    Object.assign(o, { care_normal: normal, without, ...(plan === 'none' ? { monthly: 0 } : {}) });
  }
  const tax = offerTax(await taxOn(), h as { tax_rate: number | null }, o as any);
  // Milliseconds only: the client sends this moment back when accepting, as proof of which version they read.
  const sent = await one(`UPDATE proposals SET status = 'sent', tax = $3::jsonb, sent_at = date_trunc('milliseconds', now()), seen_at = NULL, answered_at = NULL WHERE id = $1 AND status <> 'accepted' AND sent_at IS NOT DISTINCT FROM $2::timestamptz RETURNING sent_at`, [id, o.sent_at, tax && JSON.stringify(tax)]);
  if (!sent) throw new Fail(409, 'You sent this a moment ago.');
  let emailed = true;
  try { await sendTo({ ...proposalLetter(h.name ?? '', h.email, { ...o, later: !!runs(o as any, await liveOn(o)) } as any), to: h.email }); }
  catch (e) { if (silent(e)) emailed = false; else { await q(`UPDATE proposals SET status = $2, sent_at = $3, seen_at = $4, answered_at = $5, tax = $7::jsonb WHERE id = $1 AND status = 'sent' AND sent_at = $6::timestamptz`, [id, o.status, o.sent_at, o.seen_at, o.answered_at, sent.sent_at, o.tax && JSON.stringify(o.tax)]); throw e; } }
  // The proposal answers what they wrote before it was begun, opened or not. What came later stays unread.
  await q(`UPDATE threads t SET unread = false WHERE t.person_id = $1 AND t.unread AND t.folder <> 'junk' AND NOT EXISTS (SELECT 1 FROM messages WHERE thread_id = t.id AND direction = 'in' AND created_at >= (SELECT created_at FROM proposals WHERE id = $2))`, [h.id, id]);
  await q(`UPDATE people SET stage = 'quoted' WHERE id = $1 AND stage IN ('new','talking','lost')`, [h.id]);
  if (!h.projects) await q(`UPDATE people SET one_time = $2 WHERE id = $1`, [h.id, o.one_time]);
  return { ...(await proposal(id)), emailed };
}

const request = async (id: number) => (await one(`SELECT ${REQUEST} FROM requests r JOIN projects p ON p.id = r.project_id JOIN people h ON h.id = p.person_id WHERE r.id = $1`, [id])) ?? gone('request');
/**
 * Once a change is published. Tells the client, and only once. With a preview, only the version Alex approved may count as live;
 * without one, it is a change made by hand, and the request says so.
 */
/** 'site', 'app' or 'project' while a project was never live, so a change in it is done but nobody sees it yet. Empty once it is live. */
export const notLive = async (project: number): Promise<string> => { const p = await one(`SELECT kind FROM projects WHERE id = $1 AND phase <> 'live' AND live_on IS NULL`, [project]); return !p ? '' : p.kind === 'app' ? 'app' : p.kind === 'other' ? 'project' : 'site'; };
export async function goLive(id: number): Promise<boolean> {
  const r = await one(`UPDATE requests SET status = 'live', done_at = now(), updated_at = now() WHERE id = $1 AND status <> 'live'
    AND ((commit IS NULL AND preview_url IS NULL) OR (approved_at IS NOT NULL AND approved_commit IS NOT DISTINCT FROM commit)) RETURNING title, project_id, "by", commit IS NULL AND preview_url IS NULL AS hand`, [id]);
  if (!r) { if ((await request(id)).status === 'live') return false; throw new Fail(409, 'Approve the preview first, so nothing else can go out.'); }
  if (r.hand) await insert('request_notes', { request_id: id, who: 'system', text: 'Done by hand, without a preview.', visible: false });
  if (r.by !== 'client') return false;
  const h = (await personOf(Number(r.project_id)))!;
  return tellClient(h.email, liveLetter(h.name, r.title, id, await notLive(Number(r.project_id))));
}
/**
 * A change that came in an email, or on the phone, written down by Alex. It belongs to the client like one from their page (`ask` in portal.ts), so it is judged, shown and answered the same way.
 * Like there, nobody gets an email about it now: the client hears from Alex with the first note, or once it is live.
 */
async function newRequest(b: Row) {
  const p = await project(idOf(String(b.project_id ?? ''))), body = str(b.body, 8001), title = str(b.title, 160).replace(/\s+/g, ' ') || titleOf(body), from = b.message_id == null ? 0 : idOf(String(b.message_id)) || gone('message');
  if (!body) no('Write down what should change.');
  if (body.length > 8000) no('That is too long. Keep only what should change.');
  const { id, again } = await tx(async () => {
    await q(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`portal:${p.person_id}`]); // A double press waits here, and then finds the first one.
    if (from && !(await one(`SELECT m.id FROM messages m JOIN threads t ON t.id = m.thread_id WHERE m.id = $1 AND t.person_id = $2 AND m.direction = 'in' FOR KEY SHARE OF m`, [from, p.person_id]))) gone('message');
    const was = from ? await one(`SELECT id::int, title = $2 AND starts_with(body, $3) AS same FROM requests WHERE message_id = $1`, [from, title, body])
      : await one(`SELECT id::int, true AS same FROM requests WHERE project_id = $1 AND title = $2 AND body = $3 AND message_id IS NULL AND done_at IS NULL AND created_at > now() - interval '10 minutes' LIMIT 1`, [p.id, title, body]);
    if (was && !was.same) throw new Fail(409, 'This message already is a request.');
    if (was) return { id: was.id as number, again: true };
    // The pictures become files of the project, where the client's page finds them by name. Phones call every picture the same.
    const names: string[] = [], taken = new Set((await q(`SELECT name FROM project_files WHERE project_id = $1`, [p.id])).map((f) => f.name));
    for (const f of from && Array.isArray(b.pictures) ? await q(`SELECT id, name FROM attachments WHERE message_id = $1 AND id = ANY($2::bigint[]) AND ${PICTURE} ORDER BY id`, [from, b.pictures.map((x) => idOf(String(x)))]) : []) {
      const plain = f.name.replace(/[\u0000-\u001f\u007f/\\|]/g, '_').trim() || 'picture'; let name = plain;
      for (let n = 2; taken.has(name); n++) name = plain.replace(/(\.\w+)?$/, ` (${n})$1`);
      taken.add(name); names.push(name);
      await q(`INSERT INTO project_files (project_id, name, type, size, "by", data) SELECT $1, $2, type, size, 'client', data FROM attachments WHERE id = $3`, [p.id, name, f.id]);
    }
    return { id: await insert('requests', { project_id: p.id, title, body: withPictures(body, names), by: 'client', message_id: from || null }), again: false };
  });
  if (!again) await later(look(id).then(() => autoStart(id)), 20_000);
  return request(id);
}
async function saveRequest(id: number, b: Row) {
  const old = await request(id), set: Row = pick(b, { title: need(200, 'Give the request a title.'), level: (v) => (v == null ? null : oneOf('simple', 'alex', 'flagged')(v)), status: oneOf(...STATUSES) }), status = set.status;
  if (status === 'live') { const emailed = old.status === 'live' ? null : await goLive(id); delete set.status; await update('requests', id, set); return { ...(await request(id)), ...(emailed === null ? {} : { emailed }) }; }
  if (status) { set.done_at = ['answered', 'declined'].includes(status) ? new Date().toISOString() : null; if (status !== old.status) { set.approved_at = null; set.approved_commit = null; } }
  if (Object.keys(set).length) await update('requests', id, { ...set, updated_at: new Date().toISOString() });
  return request(id);
}
/** Approves one exact version: the one Alex was looking at. A new preview or commit clears the approval again, in the database itself (see schema.ts), whoever saves it. */
async function approve(id: number, b: Row) {
  const seen = str(b.commit, 100), r = await one(`UPDATE requests SET approved_at = now(), approved_commit = commit, updated_at = now() WHERE id = $1 AND status = 'ready' AND approved_at IS NULL AND commit = $2 RETURNING id`, [id, seen]);
  if (!r) {
    const now = await request(id);
    if (now.status !== 'ready' || (!now.commit && !now.preview_url)) throw new Fail(409, 'There is no preview to approve yet.');
    throw new Fail(409, now.commit && now.commit === seen ? 'You already approved this one.' : 'This changed since you looked at it.');
  }
  await insert('request_notes', { request_id: id, who: 'system', text: 'Preview approved. It can be published now.', visible: false });
  return request(id);
}
async function addNote(id: number, b: Row) {
  const r = await request(id), words = str(b.text, 5000), visible = b.visible === true;
  if (!words) no('Write something first.');
  if (visible && !(await personOf(r.project_id))?.email) no(NO_EMAIL);
  const note = await one(`INSERT INTO request_notes (request_id, who, text, visible) VALUES ($1,'me',$2,$3) RETURNING id::int, who, text, visible, created_at`, [id, words, visible]);
  await q(`UPDATE requests SET updated_at = now() WHERE id = $1`, [id]);
  if (!visible) return note;
  const h = (await personOf(r.project_id))!;
  return { ...note, emailed: await tellClient(h.email, noteLetter(h.name, r.title, words, id)) };
}
async function invite(id: number) {
  const h = await person(id), { invited_at: before, access_ended_at: ended } = (await one(`SELECT invited_at, access_ended_at FROM people WHERE id = $1`, [id]))!;
  if (!h.email) no(NO_EMAIL);
  if (before && !ended && Date.now() - +new Date(before) < 60_000) throw new Fail(409, 'You sent this a moment ago.');
  await q(`UPDATE people SET invited_at = now(), access_ended_at = NULL WHERE id = $1`, [id]);
  try { await sendTo({ ...invitation(h.name ?? '', h.email, h.projects > 0), to: h.email }); } catch (e) { if (silent(e)) return { ok: true, emailed: false }; await q(`UPDATE people SET invited_at = $2, access_ended_at = $3 WHERE id = $1`, [id, before, ended]); throw e; }
  return { ok: true, emailed: true };
}
/** Signs a client out everywhere. New codes stop too, until Alex invites them again (MAY in door.ts). */
async function endAccess(id: number) {
  await person(id);
  await q(`UPDATE people SET access_ended_at = now() WHERE id = $1 AND access_ended_at IS NULL`, [id]);
  await q(`DELETE FROM portal_sessions WHERE person_id = $1`, [id]); await forget('gerz-portal', String(id)); await q(`DELETE FROM client_push_devices WHERE person_id = $1`, [id]); // Their notifications stop too (client-push.ts).
  return { ok: true };
}
async function saveFact(id: number, b: Row) {
  const key = str(b.key, 40), value = str(b.value, 1000);
  if (!QUOTE.some((x) => x.key === key)) no('That question is not on the list.');
  await person(id);
  if (value) await q(`INSERT INTO facts (person_id, key, value, "by") VALUES ($1,$2,$3,'me') ON CONFLICT (person_id, key) DO UPDATE SET value = EXCLUDED.value, "by" = 'me', updated_at = now()`, [id, key, value]);
  else await q(`DELETE FROM facts WHERE person_id = $1 AND key = $2`, [id, key]);
  return { facts: await facts(id) };
}

/** Every admin route of the platform. Gives null for anything that isn't one, and app.ts looks further. The owner was checked before. */
export async function platform(req: Request, path: string, url: URL, body: Row): Promise<Response | null> {
  const [a, b, c, more] = path.split('/'), id = idOf(b), post = req.method === 'POST';
  if ((b && !id) || more || !Object.hasOwn(ROUTES, a)) return null;
  const out = await (post ? write(a, id, c, body) : c ? null : read(a, id, url, req));
  return out == null ? null : out instanceof Response ? out : json(out);
}
const ROUTES = { today: 1, people: 1, projects: 1, proposals: 1, requests: 1, events: 1, 'project-files': 1, steps: 1, deliverables: 1, payments: 1, plan_items: 1 };
async function read(a: string, id: number, url: URL, req: Request): Promise<unknown> {
  if (a === 'today' && !id) return today();
  if (a === 'people') {
    if (id) return personPage(id);
    const stage = url.searchParams.get('stage') ?? '', find = str(url.searchParams.get('find'), 100).replace(/[%_\\]/g, '\\$&');
    return { people: await people(`($1 = '' OR h.stage = $1) AND CASE WHEN $2 = '' THEN ${SEEN('h')} ELSE concat_ws(' ', h.name, h.email, h.company, h.phone, array_to_string(h.old_emails, ' ')) ILIKE '%' || $2 || '%' END`, [STAGES.includes(stage) ? stage : '', find]) };
  }
  if (a === 'projects') return id ? projectPage(id) : { projects: await q(`SELECT ${PROJECT}, COALESCE(h.name, h.email) AS person FROM projects p JOIN people h ON h.id = p.person_id ORDER BY (p.phase IN ${ACTIVE}) DESC, (p.phase = 'live') DESC, p.due_on, p.id DESC LIMIT 500`) };
  if (a === 'proposals') return id ? proposal(id) : { proposals: await q(`SELECT ${PROPOSAL} FROM proposals o ORDER BY o.id DESC LIMIT 300`) };
  if (a === 'requests') {
    if (id) return { request: await request(id), notes: await q(`SELECT ${NOTE} FROM request_notes WHERE request_id = $1 ORDER BY id`, [id]) };
    const s = url.searchParams.get('status') ?? '';
    return { requests: await requests(`$1 = '' OR r.status = $1`, [STATUSES.includes(s) ? s : '']) };
  }
  if (a === 'events' && !id) return { events: await calendar(...range(url)) };
  if (a === 'project-files' && id) return projectFile(req, (await one(`SELECT ${WHOLE} FROM project_files f WHERE f.id = $1`, [id])) ?? gone('file'));
  return null;
}
/**
 * Takes a person out for good, with everything that hangs on them: conversations, files, offers, projects, dates, payments, what the assistant knows, and the visit they came with.
 * `sure` is their address, or the name of somebody without one, so a wrong number in a request can't hit somebody else. A running monthly payment has to end first, or their card would go on being charged.
 * The record of an accepted offer stays, because it can't be changed by anybody; it is the proof of what was agreed.
 */
async function removePerson(id: number, b: Row) {
  return tx(async () => {
    const p = (await one(`SELECT id::int, email, name, visit_id FROM people WHERE id = $1 FOR UPDATE`, [id])) ?? gone('person');
    if (str(b.sure, 254).toLowerCase() !== (p.email ?? str(p.name, 254).toLowerCase())) throw new Fail(400, p.email ? 'That is not their address.' : 'That is not their name.');
    if (await one(`SELECT 1 FROM plans s JOIN projects j ON j.id = s.project_id WHERE j.person_id = $1 AND s.status NOT IN ('canceled','incomplete','incomplete_expired')`, [id])) throw new Fail(409, 'Their monthly payment is still running. Stop it first, then delete them.');
    await unname(id);
    await q(`DELETE FROM people WHERE id = $1`, [id]);
    if (p.visit_id && !(await one(`SELECT 1 FROM people WHERE visit_id = $1`, [p.visit_id]))) { await q(`DELETE FROM visit_pages WHERE visit_id = $1`, [p.visit_id]); await q(`DELETE FROM visits WHERE id = $1`, [p.visit_id]); }
    return { ok: true };
  });
}
async function write(a: string, id: number, c: string | undefined, b: Row): Promise<unknown> {
  if (id && !c && b.was && a !== 'proposals') keepBoth(b, a === 'people' ? await person(id) : a === 'projects' ? await project(id) : Object.hasOwn(ITEMS, a) ? await shown(a, id) : {});
  if (a === 'people') {
    if (!id) return newPerson(b);
    if (!c) return savePerson(id, b);
    if (c === 'facts') return saveFact(id, b);
    if (c === 'remove') return removePerson(id, b);
    if (c === 'mail-again') return again(id, b.by_hand === true);
    if (c === 'invite') return invite(id);
    if (c === 'end-access') return endAccess(id);
    if (c === 'merge') return merge(id, b);
    if (c === 'unmerge') return unmerge(id, b);
    if (c === 'apart') return apart(id, b);
    if (c === 'thread' && b.email === true) { if (!(await person(id)).email) no(NO_EMAIL); return (await one(`SELECT id::int FROM threads WHERE person_id = $1 AND folder <> 'junk' AND channel NOT IN ('whatsapp','instagram') ORDER BY last_at DESC LIMIT 1`, [id])) ?? { id: await insert('threads', { person_id: id, subject: 'your project' }) }; }
    if (c === 'thread') { await person(id); return (await one(`SELECT id::int FROM threads WHERE person_id = $1 AND folder <> 'junk' ORDER BY last_at DESC LIMIT 1`, [id])) ?? { id: await insert('threads', { person_id: id, subject: 'your project' }) }; }
    if (['read', 'questions', 'proposal'].includes(c)) await person(id);
    if (c === 'read') { await gather(id, QUOTE.map((x) => x.key)); return { facts: await facts(id) }; }
    if (c === 'questions') return { text: str((await assistant('askMissing', id))?.text, 10_000) };
    if (c === 'proposal') { const d: Row = await assistant('draftProposal', id); return { ...(await saveProposal(0, { ...d, card_pricing: 'dual', valid_until: d.valid_until ?? inDays(21), title: d.title || 'Proposal', project_id: null, person_id: id })), unsure: d.unsure ?? [] }; }
  }
  if (a === 'projects') { if (!c) return saveProject(id, b); if (c === 'files' && id) return saveFile((await project(id)).id, given(b), 'me'); }
  if (a === 'proposals') { if (!c) return saveProposal(id, b); if (c === 'send' && id) return sendProposal(id, b.was); }
  if (a === 'requests' && !id) return newRequest(b);
  if (a === 'requests' && id) { if (!c) return saveRequest(id, b); if (c === 'note') return addNote(id, b); if (c === 'approve') { await publishing(id, b.commit, () => approve(id, b)); return request(id); } }
  if (Object.hasOwn(ITEMS, a)) {
    if (!c) return saveItem(a, id, b);
    if (c === 'remove' && id) {
      const r = (await one(`DELETE FROM ${a} WHERE id = $1 RETURNING *`, [id])) ?? gone(ITEMS[a].noun);
      if (a === 'payments' && r.monthly) await syncMoney((await personOf(Number(r.project_id)))!.id);
      return { ok: true };
    }
  }
  return null;
}
