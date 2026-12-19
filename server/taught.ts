import { CHANGES, type Taught } from '../src/shared/taught.js';
import { one, q, type Row } from './db.js';
import { anon, honest } from './samples.js';
import { mask } from './scrub.js';
import { Fail, str } from './util.js';

/**
 * What Alex teaches the assistant by changing its drafts (Alex, December 19, 2026): "The best opportunities are revisions."
 * Nothing is asked. Three kinds of signal are kept by themselves, by fixed rules and without the model:
 * - 'change': Alex asked for a change, with a quick button (Shorter, Warmer, ...) or in their own words. The best signal.
 * - 'edit': what Alex changed in the draft before sending it, as the sentences that went and those that came instead.
 * - 'alone': a reply Alex wrote without a draft. It may have been pasted from somewhere else, so it counts less.
 * Privacy: only sentences with the details taken out are kept (samples.ts anon, scrub.ts), at most a few short ones, never a whole conversation.
 * In another client's draft only what says something about the manner goes in, and only in words that say nothing about anybody (manner): the quick buttons, short typed wishes,
 * sentences Alex took out, short ones Alex wrote instead, and how a reply written alone begins. Everything else only helps with the same person. In the prompt every amount and day is masked once more.
 * Alex sees the list on the Assistant page and can remove any of it.
 */
export const MOST_TAUGHT = 80;
const ITEMS = 4, LONG = 220;
const count = (s: string) => (s.trim().match(/\S+/g) ?? []).length;
const sentences = (s: string) => s.replace(/\r/g, '').split(/\n+|(?<=[.!?…])\s+(?=\S)/).map((x) => x.replace(/^[-*•]\s+|^\d+\.\s+/, '').trim()).filter((x) => /\p{L}/u.test(x));
const flat = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** Ends at a word. */
const cut = (s: string, max = LONG) => (s.length <= max ? s : `${s.slice(0, max).replace(/\s+\S*$/, '')}…`);

/** The sentences of `a` that are missing in `b`, and those of `b` that are new, in order: the longest common run of sentences stays out. */
export function differ(a: string, b: string): { gone: string[]; came: string[] } {
  const x = sentences(a).slice(0, 150), y = sentences(b).slice(0, 150), fx = x.map(flat), fy = y.map(flat);
  const L = Array.from({ length: x.length + 1 }, () => new Array<number>(y.length + 1).fill(0));
  for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) L[i][j] = fx[i] === fy[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const gone: string[] = [], came: string[] = []; let i = 0, j = 0;
  while (i < x.length && j < y.length) { if (fx[i] === fy[j]) { i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) gone.push(x[i++]); else came.push(y[j++]); }
  gone.push(...x.slice(i)); came.push(...y.slice(j));
  return { gone, came };
}

const presetOf = (how: string) => CHANGES.find(([, h]) => h === how.trim());
/** Words that say how to write, not what to say. */
const STYLE = /\b(?:short|shorter|long|longer|brief|warm|warmer|friendly|friendlier|formal|casual|simple|simpler|plain|tone|polite|direct|greet\w*|hello|hi|dear|thanks?|sign\w*|sentences?|paragraphs?|words?|exclamation|emoji\w*|jargon|bullet\w*|list|questions?|start|begin|open\w*|end|close|closing|order|first|lead|less|fewer|more|don'?t|never|always|avoid|without|no)\b/i;
/**
 * Words that say nothing about anybody (review of December 19, 2026). What goes into a draft for another client is made only of these: no name, business, place, link, number,
 * illness, family matter or order such as "mention", "tell", "include", "link" or "price". Everything else, and every sentence in another language, only helps with the same person.
 */
const MANNER = new Set(`a an the and or but so if then than that this these those it its it's i i'm i've i'll i'd me my we we're we'll we've our us you you're you'll you've you'd your yours
 they they're them their there there's here here's what what's which who when where why how all any some each every both one just only also too very really quite still already again now soon later
 be is are was were been being am do does did done doing have has had having can could will would should may might must not no yes don't doesn't didn't can't won't isn't aren't wasn't haven't let's that's
 of to in on at by for with from about as into over up out off back after before through instead rather like
 hope hoping finds find well doing great good nice glad happy pleased love lovely excited sure absolutely course certainly definitely perfect awesome wonderful amazing fantastic
 please let know feel reach reaching touch hear hearing forward look looking talk chat call quick quickly follow following check checking want wanted need think thought help helps helping
 ask asking answer answers reply replies write writing wrote email emails message messages note idea ideas project site website page pages step steps next best regards cheers warmly sincerely kind kindly
 thanks thank take care time day week weekend morning afternoon evening sorry apologies delay make makes made sense get got see seen going go come right away anything else something everything nothing
 most much many little bit lot lots way sound sounds work works okay ok thing things honestly simply basically actually truly hey hello hi dear greeting greetings greet sign signs signed signoff
 short shorter shortest long longer brief briefly warm warmer friendly friendlier formal casual simple simpler plain tone polite direct sentence sentences paragraph paragraphs word words
 exclamation mark marks emoji emojis jargon bullet bullets list question questions start starts begin begins open opens opening end ends close closing order first lead less fewer more never always avoid avoids without
 alex opens uses use keeps keep prefers writes cuts cut drops leaves leave puts put asks answers gets point line lines name instead`.split(/\s+/));
/** Only such words, and no digit, link or address: a sentence that may stand in a draft for somebody else. A gap in square brackets says nothing either. */
export const manner = (s: string) => !/[\d$€£%@]|https?:|www\./i.test(s) && (s.replace(/\[[a-z ]+\]/g, ' ').toLowerCase().replace(/[’‘]/g, "'").match(/\p{L}+(?:'\p{L}+)?/gu) ?? []).every((w) => MANNER.has(w));
/** A wish that says how to write, not what: short, about the manner, and nothing in it had to be taken out. Such a one may help with other people too. "Never mention their GitHub access" may not. */
const general = (ask: string) => !ask.includes('[') && count(ask) <= 20 && STYLE.test(ask) && manner(ask);
async function room() { await q(`DELETE FROM taught WHERE id NOT IN (SELECT id FROM taught ORDER BY created_at DESC, id DESC LIMIT ${MOST_TAUGHT})`); }
async function keep(threadId: number, row: { kind: Taught['kind']; ask?: string; preset?: boolean; gone?: string[]; came?: string[]; before: string; after: string; weight: number }) {
  const t = await one(`SELECT person_id::int AS person, channel FROM threads WHERE id = $1`, [threadId]); if (!t) return;
  const chat = ['whatsapp', 'instagram'].includes(t.channel), gone = (row.gone ?? []).slice(0, ITEMS), came = (row.came ?? []).slice(0, ITEMS), ask = row.preset ? row.ask ?? '' : str(row.ask, 400);
  // The details out, and from what the model wrote also anything that talks to software. What Alex typed is Alex's, so "never promise a date" stays.
  const clean = await anon([ask, ...gone, ...came], t.person), a = row.preset ? ask : cut(clean[0], 300), g = clean.slice(1, 1 + gone.length).map((x) => cut(honest(x))).filter(Boolean), c = clean.slice(1 + gone.length).map((x) => cut(row.kind === 'edit' ? x : honest(x))).filter(Boolean);
  if (row.kind !== 'change' && !g.length && !c.length) return;
  await q(`INSERT INTO taught (kind, person_id, thread_id, chat, ask, preset, gone, came, words_before, words_after, weight) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [row.kind, t.person, threadId, chat, a, !!row.preset, JSON.stringify(g), JSON.stringify(c), count(row.before), count(row.after), row.weight]);
  await room();
}

/** Alex asked for a change of the text in the box, and the assistant made it. A change of language or of spelling only says nothing about how Alex writes. */
export async function noteChange(threadId: number, how: string, before: string, after: string, typed: boolean) {
  const p = presetOf(how);
  if (p ? p[0] === 'Fix my writing' : !typed) return;
  if (/^(?:Keep everything it says\. )?Write it in [^.]+, the language they wrote in\.$/.test(how.trim())) return;
  await keep(threadId, { kind: 'change', ask: p ? p[0] : how, preset: !!p, before, after, weight: p ? 1 : 1.3 });
}

/**
 * Alex sent `final`. `draft` is the version of the assistant's it came from, if any, and `kept` how much of that stayed (agent.ts kept).
 * Little changed: what was changed is the lesson. Almost nothing left: Alex wrote it alone after all.
 */
export async function noteSent(threadId: number, final: string, draft: string | null, kept: number) {
  const t = await one(`SELECT channel FROM threads WHERE id = $1`, [threadId]), chat = ['whatsapp', 'instagram'].includes(t?.channel);
  if (draft && kept >= 0.3) {
    if (kept >= 0.995) return;
    const d = differ(draft, final), gone = d.gone.filter((x) => !d.came.some((y) => flat(y) === flat(x))), came = d.came.filter((x) => !d.gone.some((y) => flat(y) === flat(x)));
    if (!gone.length && !came.length) return;
    return keep(threadId, { kind: 'edit', gone, came, before: draft, after: final, weight: kept < 0.85 ? 1.2 : 1 });
  }
  // A chat written alone is a line or two, and says little.
  if (chat || count(final) < 25) return;
  const all = sentences(final), came = all.length <= 5 ? all : [...all.slice(0, 3), ...all.slice(-2)];
  return keep(threadId, { kind: 'alone', came, before: draft ?? '', after: final, weight: draft ? 0.5 : 0.4 });
}

const quote = (s: string) => `"${mask(s).replace(/\s+/g, ' ').replace(/"/g, '”')}"`;
/** One line for the prompt, or none when nothing in it may help with this person. */
function line(r: Row, mine: boolean): string | null {
  const gone: string[] = r.gone ?? [], came: string[] = r.came ?? [];
  if (r.kind === 'change') {
    if (!r.preset && !mine && !general(r.ask)) return null;
    return `Asked for a change: ${quote(r.ask)}${r.words_before && r.words_after ? ` (${r.words_before} words became ${r.words_after})` : ''}.`;
  }
  if (r.kind === 'edit') {
    // For somebody else only what is about the manner, in words that say nothing about anybody (manner): "I hope this email finds you well" taken out, a greeting or a goodbye.
    // A sentence the assistant wrote about this client ("since the surgery went well") or one Alex added ("I've added your husband as an admin") stays with this client.
    if (gone.length === 1 && came.length === 1 && gone[0].length <= 200 && came[0].length <= 200 && (mine || (manner(gone[0]) && manner(came[0])))) return `Changed ${quote(gone[0])} to ${quote(came[0])}.`;
    const g = gone.filter((x) => x.length <= 200 && (mine || manner(x))).slice(0, 2), c = came.filter((x) => mine || (x.length <= 60 && manner(x))).slice(0, mine ? 3 : 2);
    const parts = [g.length && `took out ${g.map(quote).join(' and ')}`, c.length && `wrote ${c.map(quote).join(' and ')}`].filter(Boolean);
    return parts.length ? `In a draft, ${parts.join(', and ')}.` : null;
  }
  // How it begins, only when that says nothing about them: "Hi [name], so sorry to hear about your chemo" stays with them.
  const opening = came[0] && came[0].length <= 90 && manner(came[0]) ? came[0] : '';
  if (mine) return `Wrote one alone, ${r.words_after} words (it may have been pasted, so it counts less): ${came.map(quote).join(' … ')}`;
  return opening ? `Wrote one alone, ${r.words_after} words, opening with ${quote(opening)} (it may have been pasted, so it counts less).` : null;
}

/** For the draft of a reply to `person`: the most telling recent signals, at most eight lines and 1,800 letters. Empty while there are none. */
export async function taughtFor(person: number, chat: boolean): Promise<string> {
  const rows = await q(`SELECT * FROM taught WHERE chat = $1 ORDER BY created_at DESC, id DESC LIMIT ${MOST_TAUGHT}`, [chat]), now = Date.now();
  const scored = rows.map((r) => ({ r, mine: Number(r.person_id) === person, s: Number(r.weight) * 0.5 ** ((now - +new Date(r.created_at)) / (45 * 864e5)) * (Number(r.person_id) === person ? 1.15 : 1) })).sort((a, b) => b.s - a.s);
  const out: string[] = []; let size = 0;
  for (const { r, mine } of scored) { const l = line(r, mine); if (!l || out.includes(`- ${l}`)) continue; if (size + l.length > 1800) continue; out.push(`- ${l}`); size += l.length; if (out.length >= 8) break; }
  return out.length ? `# How Alex changed drafts lately\nWhat Alex changed in earlier drafts, also in ${chat ? 'chats' : 'emails'} to other people. Write that way from the start.\n${out.join('\n')}\n\n` : '';
}

export const allTaught = async () => (await q(`SELECT id::int, kind, ask, preset, gone, came, words_before, words_after, chat, created_at FROM taught ORDER BY created_at DESC, id DESC LIMIT ${MOST_TAUGHT}`)) as Taught[];
/** POST admin/taught/:id/remove takes one out for good. */
export async function taught(id: number, then: string | undefined) {
  if (then !== 'remove' || !id) throw new Fail(404, 'Not found.');
  await q(`DELETE FROM taught WHERE id = $1`, [id]); return { ok: true };
}
