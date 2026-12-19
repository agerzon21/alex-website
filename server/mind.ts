import { careOfPack } from '../src/shared/careplan.js';
import * as call from '../src/shared/call.js';
import { kindOf } from '../src/shared/kit.js';
import { QUOTE, type PersonPage } from '../src/shared/platform.js';
import * as scope from '../src/shared/scope.js';
import { EXTRAS, packOf, SCOPE } from '../src/shared/scope.js';
import { agentReady, ask, draft, OUTSIDE, priceFacts, quoted, unmarked, writer } from './agent.js';
import { one, q, type Row } from './db.js';
import { callName, known, named } from './memory.js';
import { personPage } from './platform.js';
import { judge, MOVABLE, moveSpam, sortNew, sorting, UNSORTED } from './sort.js';
import { unbacked } from './promises.js';
import { acks } from './ack.js';
import { Fail, str, tally } from './util.js';

/**
 * Each client's own assistant, and what it knows. Two places that never mix, as in memory.ts:
 * client_memory is this one person's (every query here names them), knowledge is shared by all and gets nothing in without Alex's yes.
 * Everything here only reads, suggests or drafts. Nothing is sent, and no status or amount is set without Alex's press.
 */

/* ---------- B. What the client's assistant knows ---------- */
/** GET people/:id/mind: both bases, as the panel shows them. Alex removes one with status 'off' through the routes that exist (helper/memory, knowledge/:id). */
export async function mind(personId: number) {
  if (!(await one(`SELECT 1 FROM people WHERE id = $1`, [personId]))) throw new Fail(404, 'That person is gone.');
  return {
    client: await q(`SELECT id::int, kind, text, status, source, evidence, created_at FROM client_memory WHERE person_id = $1 AND status <> 'off' ORDER BY (status = 'proposed') DESC, id DESC`, [personId]),
    shared: await q(`SELECT id::int, kind, text, status, learned FROM knowledge WHERE status <> 'off' ORDER BY (status = 'proposed') DESC, kind, id DESC`),
  };
}

const bare = (s: string) => ` ${s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
/** Said to one person, it must not count by itself: a price that isn't on the list, a discount, something free, money back or a promise. Those wait for Alex's yes. */
const touchy = (s: string) => unbacked(s, priceFacts()).length > 0 || /\b(percent|discount|free|refund|money back|promis\w*|guarantee\w*|no (?:extra |additional )?(?:cost|charge|fee)s?|complimentary|waived?|half (?:off|price)|gratis)\b|\$/i.test(s);
/** Says what Alex or the studio agreed to or will do. True only from Alex's own words: from theirs alone, it waits for Alex's yes, whatever the quote says. */
const ours = (s: string) => /\b(alex|agreed?|agreement|deal|includ\w*|offer\w*)\b/i.test(s);
const A_DAY = 120;
/**
 * Right after Alex sends a reply: what the conversation says about this client, for their own assistant. In the background; nobody waits for it.
 * Each fact needs words from the conversation as proof, checked here, and messages that may not be theirs ("not verified") don't count.
 * A fact counts at once, shown with its proof and removable; one about money or promises waits for Alex's yes. What Alex removed never comes back.
 * How Alex writes is learned as before (agent.ts learn), and goes to the shared base only with Alex's yes.
 */
export async function notice(threadId: number): Promise<Row[]> {
  if (!agentReady()) return [];
  const t = await one(`SELECT id::int, person_id::int, channel, folder, learned_to::int FROM threads WHERE id = $1`, [threadId]);
  if (!t || t.folder === 'junk') return [];
  const msgs = (await q(`SELECT id::int, direction, body, warning, headers, from_email, created_at FROM messages WHERE thread_id = $1 AND status <> 'failed' AND NOT headers ? 'robot' AND COALESCE(headers->>'auto', '') <> 'true' ORDER BY created_at DESC, id DESC LIMIT 16`, [threadId])).reverse();
  const newest = Math.max(0, ...msgs.map((m) => m.id));
  if (newest <= t.learned_to) return [];
  // Two sends at once read the same messages once.
  if (!(await one(`UPDATE threads SET learned_to = $2 WHERE id = $1 AND learned_to = $3 RETURNING 1`, [threadId, newest, t.learned_to]))) return [];
  if ((await tally('mind:day', 86_400)) > A_DAY || (await tally(`mind:${t.person_id}`, 3600)) > 12) return [];
  const sure = msgs.filter((m) => !m.warning), mine = await q(`SELECT text FROM client_memory WHERE person_id = $1`, [t.person_id]);
  const out = await ask<{ facts: { kind: string; text: string; quote: string }[] }>('client_facts', `You keep notes for the assistant of one single client of Alex Gerzon, who builds websites and apps. Alex just answered them.
Write down what is worth knowing about this client later, at most four notes, often none.
- About them and their project only: what they want to build, what they like or dislike, dates, amounts and decisions that were agreed, who decides, what they already have (site, address, tools), how they like to be talked to.
- text: one short sentence in English that makes sense on its own. kind: "fact" for something true about them, "style" for how they like to be written to.
- quote: the exact words from one message below that prove it, 3 to 25 words, copied in their language.
- Leave out what is already noted, what only matters today, guesses, and anything about other people. Never note passwords, card or bank details, or health.
${OUTSIDE}`, `# Already noted\n${mine.map((m) => `- ${m.text}`).join('\n') || '- nothing'}\n\n# The conversation, oldest first\n${sure.map((m) => `<message from="${writer(m, 'Alex', 'them', 'them')}">\n${quoted(m.body, 4000)}\n</message>`).join('\n')}`, {
    type: 'object', additionalProperties: false, required: ['facts'], properties: { facts: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['kind', 'text', 'quote'], properties: { kind: { type: 'string', enum: ['fact', 'style'] }, text: { type: 'string' }, quote: { type: 'string' } } } } },
  }, 'low');
  const said = bare(sure.map((m) => m.body).join('\n')), alex = bare(sure.filter((m) => m.direction === 'out').map((m) => m.body).join('\n')), had = new Set(mine.map((m) => bare(m.text))), kept: Row[] = [];
  for (const f of (Array.isArray(out?.facts) ? out.facts : []).slice(0, 4)) {
    const text = unmarked(str(f.text, 200)), proof = bare(str(f.quote, 400));
    if (!text || proof.trim().split(' ').length < 3 || !said.includes(proof) || had.has(bare(text))) continue;
    if ((await named(text)).some((p) => p.id !== t.person_id)) continue; // About somebody else: not theirs to keep.
    had.add(bare(text));
    kept.push((await one(`INSERT INTO client_memory (person_id, kind, text, status, source, evidence) VALUES ($1,$2,$3,$4,'reply',$5) RETURNING id::int, kind, text, status, source, evidence, created_at`, [t.person_id, f.kind === 'style' ? 'style' : 'fact', text, touchy(text) || (ours(text) && !alex.includes(proof)) ? 'proposed' : 'active', str(f.quote, 400)]))!);
  }
  return kept;
}

/* ---------- C. Suggestions instead of bare inputs ---------- */
type Stage = 'new' | 'talking' | 'quoted' | 'won' | 'lost';
type S<T> = { value: T; why: string; from: 'proposal' | 'project' | 'package' | 'conversation' | 'estimate' } | null;
const RANK: Record<Stage, number> = { new: 0, talking: 1, quoted: 2, won: 3, lost: -1 };
const NO = /\b(no thanks?|no thank you|not interested|too (?:much|expensive|high)|can['’]?t afford|found someone|someone else|changed my mind|not (?:right )?now|maybe later|going (?:with|another)|decided (?:not|against))\b|(?<!\p{L})(?:no gracias|muy caro|no me interesa|дорого|не интересно|не надо)(?!\p{L})/iu;
const usd = (n: number) => `$${n.toLocaleString('en-US')}`;
/** The admin shows a reason on one short line. */
const short = (s: string, max = 60) => { const x = s.replace(/\s+/g, ' ').trim(); return x.length > max ? `${x.slice(0, max - 1).replace(/\s+\S*$/, '')}…` : x; };
/** GET people/:id/suggest. By rules, without the model, from what is stored: free and the same every time. Null where nothing is better than what is set. */
export async function suggest(personId: number) {
  const d = (await personPage(personId)) as unknown as PersonPage & Row, p = d.person as Row;
  const sent = d.proposals.filter((o) => o.status !== 'draft'), last = sent[0], accepted = sent.find((o) => o.status === 'accepted');
  const msgs = await q(`SELECT m.direction, m.body, m.created_at FROM messages m JOIN threads t ON t.id = m.thread_id WHERE t.person_id = $1 AND t.folder <> 'junk' AND m.status <> 'failed' AND m.warning IS NULL AND NOT m.headers ? 'robot' AND COALESCE(m.headers->>'auto', '') <> 'true' ORDER BY m.created_at, m.id`, [personId]);
  const firstOut = msgs.findIndex((m) => m.direction === 'out'), theyAnswered = firstOut >= 0 && msgs.slice(firstOut).some((m) => m.direction === 'in');
  const lastIn = [...msgs].reverse().find((m) => m.direction === 'in'), lastOut = [...msgs].reverse().find((m) => m.direction === 'out'), priced = msgs.find((m) => m.direction === 'out' && /\$\s?\d/.test(m.body));
  const called = d.events.some((e) => e.kind === 'call' && +new Date(e.starts_at) < Date.now());
  let stage: S<Stage> = null;
  if (d.projects.length) stage = { value: 'won', why: short(`They have a project: ${d.projects[0].name}`), from: 'project' };
  else if (accepted) stage = { value: 'won', why: short(`They accepted "${accepted.title}"`), from: 'proposal' };
  else if (last?.status === 'declined') stage = { value: 'lost', why: short(`They said no to "${last.title}"`), from: 'proposal' };
  else if (lastIn && NO.test(lastIn.body) && (!lastOut || +new Date(lastIn.created_at) > +new Date(lastOut.created_at))) stage = { value: 'lost', why: `They wrote: "${short(lastIn.body, 45)}"`, from: 'conversation' };
  else if (last?.status === 'sent') stage = { value: 'quoted', why: short(`You sent "${last.title}"`), from: 'proposal' };
  else if (priced) stage = { value: 'quoted', why: 'You named a price in a message.', from: 'conversation' };
  else if (theyAnswered || called) stage = { value: 'talking', why: called ? 'You had a call with them.' : 'They answered you.', from: 'conversation' };
  // Only forward, except for a clear no; a client stays a client.
  if (stage && (stage.value === p.stage || (stage.value === 'lost' ? p.stage === 'won' : RANK[stage.value] < RANK[p.stage as Stage] && p.stage !== 'lost'))) stage = null;

  let one_time: S<number> = null, monthly: S<number> = null;
  if (!d.projects.length) {
    // A quote is never undercut: the newest proposal that wasn't turned down, else the highest amount Alex named in the newest message with one.
    const base = accepted ?? d.proposals.find((o) => o.status !== 'declined'), named = [...msgs].reverse().find((m) => m.direction === 'out' && /\$\s?\d/.test(m.body)), said = named ? Math.max(0, ...[...String(named.body).matchAll(/\$\s?(\d{1,3}(?:,\d{3})+|\d+)(?![\d,]*\s?(?:a|per|\/)\s?(?:month|mo)\b)/gi)].map((x) => Number(x[1].replace(/,/g, '')))) : 0;
    if (base) { one_time = { value: base.one_time, why: short(`From "${base.title}"`), from: 'proposal' }; monthly = { value: base.monthly, why: short(`From "${base.title}"`), from: 'proposal' }; }
    else if (msgs.some((m) => m.direction === 'in')) {
      const kind = kindOf(d), o = call.likely(d, kind);
      if (o.pack) {
        one_time = { value: o.sum, why: short(`"${o.name}" from ${usd(o.price)}${o.paid.length ? `, with ${o.paid.length === 1 ? 'one extra' : `${o.paid.length} extras`}` : ''}`), from: 'package' };
        if (careOfPack(o.pack)) monthly = { value: careOfPack(o.pack), why: 'Care, if they choose it', from: 'package' };
      }
      if (said >= 100 && (!one_time || one_time.value < said)) one_time = { value: said, why: `You named ${usd(said)} in a message`, from: 'conversation' };
      // Nothing lower than what Alex noted already.
      if (one_time && p.one_time > one_time.value) one_time = null;
      if (monthly && p.monthly > monthly.value) monthly = null;
    }
    if (one_time && one_time.value === p.one_time) one_time = null;
    if (monthly && monthly.value === p.monthly) monthly = null;
  }
  return { stage, one_time, monthly };
}

/* ---------- Call prep ---------- */
/** The extra that every call offers. What it costs to run is theirs: a couple of dollars a month, maybe less. */
const SAID: Record<string, string> = { whatsapp: 'WhatsApp', instagram: 'Instagram', site: 'the form', email: 'email', portal: 'the portal' };
const DRAFTS = 'drafts', USAGE = 'A small usage cost of its own: a couple of dollars a month, maybe less.';
/** What has to be known for an estimate, in the order Alex asked for: scope, pages and features, timeline, budget, what they have, who decides. */
const ESTIMATE = ['goal', 'pages', 'booking', 'payments', 'accounts', 'deadline', 'budget', 'now', 'domain', 'tools', 'decides'];
/** GET people/:id/prep: everything for the call sheet, by rules and from what is stored. No model call, so it can be opened before every call. */
export async function prep(personId: number) {
  const d = (await personPage(personId)) as unknown as PersonPage & Row, p = d.person as Row, kind = kindOf(d), o = call.likely(d, kind), is = packOf(o.name);
  const memory = (await known(personId)).filter((m) => m.status === 'active');
  const name = (k: string) => QUOTE.find((x) => x.key === k)?.name ?? k;
  const known_: { label: string; text: string }[] = [
    { label: 'Who', text: [callName(p), p.company, p.email, p.phone].filter(Boolean).join(', ') },
    ...d.threads.length ? [{ label: 'Wrote on', text: [...new Set(d.threads.map((t: Row) => SAID[t.channel] ?? t.channel))].join(', ') }] : [],
    ...d.projects.map((x) => ({ label: 'Project', text: `${x.name}: ${x.phase}${x.summary ? `. ${x.summary}` : ''}` })),
    ...d.proposals.filter((x) => x.status !== 'draft').slice(0, 2).map((x) => ({ label: 'Proposal', text: `"${x.title}", ${usd(x.one_time)}${x.monthly ? ` and ${usd(x.monthly)} a month` : ''}, ${x.status}` })),
    ...d.facts.filter((f) => f.value.trim()).map((f) => ({ label: name(f.key), text: f.value })),
    ...memory.map((m) => ({ label: 'Remembered', text: m.text })),
    ...(p.note ? [{ label: 'Your note', text: p.note }] : []),
  ];
  const open = call.missing(d, kind).map((x) => x.key), missing = ESTIMATE.flatMap((k) => QUOTE.filter((x) => x.key === k && x.for.includes(kind) && !d.facts.some((f) => f.key === k && f.value.trim()) && (open.includes(k) || !call.needed(kind).includes(k))));
  const questions = [...call.toAsk(d, kind).map((x) => x.say), ...missing.map((x) => x.ask)].filter((x, i, l) => l.indexOf(x) === i).slice(0, 6);
  // What to say about the reply assistant is written once in scope.ts (offerSay, AI_COST), where the release has it. An older scope.ts gets the plain words.
  const S = scope as Record<string, unknown>, say = (x: (typeof EXTRAS)[number]) => (typeof S.offerSay === 'function' ? String((S.offerSay as (x: unknown) => string)(x)) : 'Offer it in every call: it drafts their replies, and they send them.');
  const extra = (key: string, why?: string) => { const x = EXTRAS.find((e) => e.key === key); return x && { key: x.key, name: x.name, price: x.price, why: why ?? say(x), usage: key === DRAFTS ? (typeof S.AI_COST === 'string' ? `The AI company charges them ${S.AI_COST}.` : USAGE) : null }; };
  // Never what the package already holds: the release's scope.ts says so with hasIn.
  const has: string[] = is && typeof S.hasIn === 'function' ? (S.hasIn as (p: unknown) => string[])(is) : [];
  const extras = [extra(DRAFTS), ...o.paid.map((x) => extra(x.key, 'They mentioned it.')), ...(is ? SCOPE[is].not.map((k) => extra(k, 'Fits this package, if they want it.')) : [])]
    .filter((x, i, l): x is NonNullable<typeof x> => !!x && !has.includes(x.key) && l.findIndex((y) => y?.key === x.key) === i).slice(0, 5);
  // What to show them on the phone comes from call.ts, where it is written once.
  const showThem = (call as Record<string, unknown>).showThem, show = typeof showThem === 'function' ? ((showThem as (pack: unknown) => string[])(is) ?? []) : [];
  return { package: o.pack ? { name: o.name, from: o.price, sum: o.sum } : null, known: known_.filter((x) => x.text), unknown: missing.map((x) => ({ key: x.key, name: x.name, ask: x.ask })), questions, extras, show };
}

/* ---------- D. A draft for every new message ---------- */
const WAIT = () => Math.max(0, Number(process.env.DRAFT_WAIT_MS ?? 8000)), DRAFTS_A_DAY = () => Number(process.env.DRAFTS_A_DAY ?? 40), PER_TURN = 3, FLOOD = 3;
/**
 * Conversations whose newest message is theirs, from the last two days, with no draft since. Only the inbox: what the spam check put in Junk, newsletters and robots cost nothing.
 * Nor somebody who wrote more than three times in a day without an answer from Alex: a flood is no reason to use up the day's drafts.
 */
const waiting = () => q(`SELECT t.id::int, x.id::int AS last, EXISTS (SELECT 1 FROM people h WHERE h.id = t.person_id AND ${MOVABLE('t', 'h')}) AS movable FROM threads t JOIN LATERAL (SELECT m.id, m.direction, m.created_at FROM messages m WHERE m.thread_id = t.id AND NOT m.headers ? 'robot' AND COALESCE(m.headers->>'auto', '') <> 'true' AND NOT m.headers ? 'bulk' AND m.status <> 'failed' ORDER BY m.created_at DESC, m.id DESC LIMIT 1) x ON true
  WHERE t.folder = 'inbox' AND t.channel IN ('email','site','whatsapp','instagram') AND NOT ($1 AND EXISTS (SELECT 1 FROM people h WHERE h.id = t.person_id AND ${UNSORTED('t', 'h')})) AND x.direction = 'in' AND x.created_at > now() - interval '2 days' AND NOT EXISTS (SELECT 1 FROM drafts d WHERE d.thread_id = t.id AND d.created_at >= x.created_at)
    AND (SELECT count(*) FROM messages m JOIN threads o ON o.id = m.thread_id WHERE o.person_id = t.person_id AND m.direction = 'in' AND m.created_at > now() - interval '1 day'
      AND m.created_at > COALESCE((SELECT max(y.created_at) FROM messages y JOIN threads u ON u.id = y.thread_id WHERE u.person_id = t.person_id AND y.direction = 'out' AND y.status <> 'failed'), 'epoch')) <= ${FLOOD} ORDER BY x.created_at LIMIT 10`, [sorting()]);
/**
 * After a message arrives on any channel: a draft is written in the background, never sent. It waits a few seconds first, so a burst of messages gets one draft.
 * Each new message can bring one draft (the claim), at most three before Alex answers, and DRAFTS_A_DAY in all. As many as fit in ROUND_BUDGET, so it ends within Vercel's minute.
 * A draft that finds obvious spam from somebody new moves it to Unrelated (sort.ts moveSpam). Until that is decided, only the push for a stranger's message that it could move waits (push.ts waits): nothing else.
 */
/** What is left to do: who waits to be sorted, and which conversations wait for a draft. Empty: nothing. */
async function pending(): Promise<string> {
  const sort = sorting() ? await q(`SELECT t.id::int FROM threads t JOIN people h ON h.id = t.person_id WHERE ${UNSORTED('t', 'h')} ORDER BY t.id LIMIT 50`) : [], write = process.env.AUTO_DRAFTS !== 'off' ? await waiting() : [];
  return [...sort.map((x) => `s${x.id}`), ...write.map((x) => `d${x.id}:${x.last}`)].join(' ');
}
/** Rounds of one run at most, and no new round after so long, so the whole of it ends within Vercel's minute. What is left then waits for the next arrival or the hour. */
const ROUNDS = 6, ROUND_BUDGET = () => Number(process.env.DRAFT_BUDGET_MS ?? 30_000);
/** A hold on the pushes for strangers' messages while this instance may still move one to Spam (sort.ts judge). `free` lets them go; it may be called more than once. */
const hold = () => { let free = () => {}; judge(new Promise<void>((ok) => { free = ok; })); return () => free(); };
export function autoDrafts(): Promise<number[]> {
  const free = hold(); // At once, before anything is awaited, so the arrival's push already sees it.
  // Then the short automatic answer to somebody new who wrote first (ack.ts): after the sort and the draft's spam verdict, so what goes to Spam gets none.
  return drafting(free).finally(free).then(async (r) => { await acks().catch((e) => console.error('automatic answers:', e.message)); return r; });
}
async function drafting(first: () => void): Promise<number[]> {
  if (!agentReady()) return [];
  // Messages that arrive within a minute of each other each get sorted and drafted (the rehearsal of December 18, 2026): an arrival that finds a run going leaves its message to it,
  // and the run looks once more after it lets go, so nothing arrives in the gap between its last look and its end. It goes on only while what is left changes, so what can't be done (the day's drafts used up) ends it.
  const out: number[] = [], from = Date.now();
  let before = '';
  for (let round = 0; round < ROUNDS && Date.now() - from < ROUND_BUDGET(); round++) {
    // A later round may meet a stranger who arrived meanwhile and left their message to this run: their push waits for this round as it would have for their own.
    const free = round ? hold() : first;
    try {
      const now = await pending();
      if (!now || now === before) break;
      const r = await once(now.split(' ').some((x) => x.startsWith('s')), from + ROUND_BUDGET(), round === 0, free);
      if (r === null) break; // Another run has it, and it looks again when it ends.
      out.push(...r); before = now;
    } finally { free(); }
  }
  return out;
}
/** One round: first the assistant says whether somebody new belongs in the inbox at all (sort.ts), because nothing in Unrelated gets a draft; then the drafts. Null: another run is going. */
async function once(sort: boolean, until: number, first: boolean, free: () => void): Promise<number[] | null> {
  // One run at a time: a flood of arrivals keeps one function busy, not a hundred.
  if ((await tally('drafts:run', 60)) > 1) return null;
  try { const from = Date.now(); if (sort) await sortNew(); return process.env.AUTO_DRAFTS === 'off' || Date.now() - from > 20_000 ? [] : await sweep(until, first, free); } finally { await q(`DELETE FROM throttle WHERE key = 'drafts:run'`); } // A slow sort leaves the draft to the next round, within Vercel's minute.
}
/** Drafts for what waits, one after the other, and no new one after `until`. The first round always drafts one, as a run did before rounds; a later one only starts a draft in time, so the run ends within Vercel's minute. */
async function sweep(until: number, first: boolean, free: () => void): Promise<number[]> {
  await new Promise((ok) => setTimeout(ok, WAIT()));
  const out: number[] = [], list = await waiting();
  for (const [i, w] of list.entries()) {
    if (!list.slice(i).some((x) => x.movable)) free(); // Only people Alex knows are left: nothing to hold a push for.
    if ((out.length || !first) && Date.now() > until) break; // The next run or arrival takes the rest.
    // The day's cap before a message is claimed: one that waited for it gets its turn later.
    if ((await one(`SELECT count(*)::int AS n FROM drafts WHERE (used->>'auto')::boolean AND created_at > now() - interval '1 day'`))!.n >= DRAFTS_A_DAY()) break;
    if ((await tally(`draft:${w.id}:${w.last}`, 7 * 86_400)) > 1) continue; // Somebody else has it.
    if ((await one(`SELECT count(*)::int AS n FROM drafts d WHERE d.thread_id = $1 AND (d.used->>'auto')::boolean AND d.created_at > COALESCE((SELECT max(created_at) FROM messages WHERE thread_id = $1 AND direction = 'out'), 'epoch')`, [w.id]))!.n >= PER_TURN) continue;
    const d = await draft(w.id, '', undefined, false, true);
    // The same answer said whether it is obvious spam: no second question to the model. Unsure stays in the inbox.
    if (w.movable && d?.used?.spam === true) await moveSpam(w.id, w.last).catch((e) => console.error('spam move:', e.message));
    out.push(w.id);
  }
  return out;
}
