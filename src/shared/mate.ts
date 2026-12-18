/**
 * The client's assistant in the column on the right of every admin page (Alex, December 18, 2026, #185; docs/redesign/CLIENT-ASSISTANT.md).
 * Shared by server/mate.ts and src/admin/Mate.tsx: which proposal fields it may change, how a change reads as "before → after",
 * and the answer that Claude in VS Code sends back for a hand-off. Pure functions, no imports from the server or the browser.
 */

/** The fields of a draft proposal the assistant may suggest a change to. Nothing about sending, accepting, paying or the card prices. */
export const EDITABLE = ['title', 'intro', 'items', 'needs', 'steps', 'without', 'after', 'one_time', 'monthly', 'deposit', 'credit_line', 'weeks', 'valid_until'] as const;
export type Editable = (typeof EDITABLE)[number];
export interface Part { text: string; detail: string; price: number; off?: number; group?: string }
/** A change to a proposal: the new values, and the values the assistant saw (`was`), which the save path compares with what is there now. */
export type ProposalFields = Partial<{ title: string; intro: string; items: Part[]; needs: string[]; steps: string[]; without: string[]; after: string; one_time: number; monthly: number; deposit: number; credit_line: boolean; weeks: number | null; valid_until: string | null }>;

const LABEL: Record<Editable, string> = { title: 'Title', intro: 'Opening', items: 'Parts', needs: 'What we need from them', steps: 'How it goes', without: 'Not included', after: 'After launch', one_time: 'Total, once', monthly: 'A month, if they choose care', deposit: 'To start', credit_line: 'gerz.dev line in their footer', weeks: 'Weeks', valid_until: 'Valid until' };
const usd = (n: number) => `${n < 0 ? '-' : ''}$${Math.abs(n).toLocaleString('en-US')}`;
const key = (s: string) => s.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();

export type Change =
  | { field: Editable; label: string; kind: 'value'; before: string; after: string }
  | { field: Editable; label: string; kind: 'lines'; added: string[]; removed: string[] }
  | { field: 'items'; label: string; kind: 'parts'; parts: PartChange[] };
export type PartChange = { op: 'add'; name: string; price: number } | { op: 'remove'; name: string; price: number } | { op: 'change'; name: string; before: string; after: string };

const shown = (f: Editable, v: unknown): string => {
  if (v == null || v === '') return f === 'weeks' ? 'not set' : f === 'valid_until' ? 'no date' : '(empty)';
  if (f === 'credit_line') return v ? 'stays' : 'left out';
  if (f === 'one_time' || f === 'monthly' || f === 'deposit') return usd(Number(v));
  if (f === 'weeks') return `${v} ${Number(v) === 1 ? 'week' : 'weeks'}`;
  return String(v);
};
/** What changes, field by field, for the card. Parts are matched by their name; a renamed part reads as one out and one in. */
export function changesOf(was: ProposalFields, set: ProposalFields): Change[] {
  const out: Change[] = [];
  for (const f of EDITABLE) {
    if (!(f in set)) continue;
    const a = (was as Record<string, unknown>)[f], b = (set as Record<string, unknown>)[f];
    if (JSON.stringify(a ?? null) === JSON.stringify(b ?? null)) continue;
    if (f === 'items') {
      const before = (a as Part[] | undefined) ?? [], after = (b as Part[]) ?? [], parts: PartChange[] = [], left = [...before];
      for (const x of after) {
        const i = left.findIndex((y) => key(y.text) === key(x.text));
        if (i < 0) { parts.push({ op: 'add', name: x.text, price: x.price }); continue; }
        const y = left.splice(i, 1)[0];
        if (y.price !== x.price) parts.push({ op: 'change', name: x.text, before: usd(y.price), after: usd(x.price) });
        if (y.detail.trim() !== x.detail.trim()) parts.push({ op: 'change', name: `${x.text}, what it means for them`, before: y.detail || '(empty)', after: x.detail || '(empty)' });
        if ((y.group ?? '') !== (x.group ?? '')) parts.push({ op: 'change', name: `${x.text}, project`, before: y.group || 'the proposal’s own', after: x.group || 'the proposal’s own' });
      }
      for (const y of left) parts.push({ op: 'remove', name: y.text, price: y.price });
      // The same parts in another order.
      if (!parts.length) parts.push({ op: 'change', name: 'Order of the parts', before: before.map((x) => x.text).join(', '), after: after.map((x) => x.text).join(', ') });
      out.push({ field: 'items', label: LABEL.items, kind: 'parts', parts });
    } else if (f === 'needs' || f === 'steps' || f === 'without') {
      const x = (a as string[] | undefined) ?? [], y = (b as string[]) ?? [], ks = new Set(x.map(key)), ky = new Set(y.map(key));
      const added = y.filter((l) => !ks.has(key(l))), removed = x.filter((l) => !ky.has(key(l)));
      out.push(added.length || removed.length ? { field: f, label: LABEL[f], kind: 'lines', added, removed } : { field: f, label: `${LABEL[f]}, the order`, kind: 'value', before: x.join(' / '), after: y.join(' / ') });
    } else out.push({ field: f, label: LABEL[f], kind: 'value', before: shown(f, a), after: shown(f, b) });
  }
  return out;
}

/* ---------- The hand-off to Claude in VS Code: the answer that comes back ---------- */
/** "H-" and 100 more than its row, like the E- of estimates. */
export const handoffNumber = (id: number) => `H-${id + 100}`;
export const handoffId = (number: string) => { const m = /^H-(\d+)$/i.exec(number.trim()); return m ? Number(m[1]) - 100 : 0; };

/** The form the prompt asks for. The admin reads it word for word, without a model. */
export const answerForm = (number: string, proposal: string | null) => [
  `ANSWER FOR ${number}`,
  'Answer: two or three plain sentences for Alex',
  'Changes:',
  ...(proposal ? [
    `- part | name of a part of ${proposal} | its price in whole dollars | one sentence for the client`,
    `- price | name of a part that is in ${proposal} | its new price in whole dollars`,
    `- remove | name of a part that is in ${proposal}`,
    '- weeks | a whole number',
    '- not included | one line',
  ] : []),
  '- remember | one sentence about the client or the project, worth keeping',
  '- request | a short title | what should be done, in one or two sentences',
  '- or "- none"',
  'Questions for the client:',
  '- one line each, or "- none"',
  'Notes for Alex:',
  '- one line each, or "- none"',
  'END',
].join('\n');

export interface Answer {
  answer: string;
  parts: { name: string; price: number; detail: string }[];
  prices: { name: string; price: number }[];
  remove: string[];
  weeks: number | null;
  without: string[];
  remember: string[];
  requests: { title: string; body: string }[];
  questions: string[];
  notes: string[];
}
export class AnswerError extends Error {}
const none = (s: string) => /^(none|nothing|n\/a|-|no changes?)\.?$/i.test(s.trim());
const dollarsIn = (s: string, where: string) => {
  const t = s.replace(/[$,\s]/g, '').replace(/^\((.*)\)$/, '-$1').replace(/^(-?\d+(?:\.\d+)?)k$/i, (_, n) => String(Number(n) * 1000));
  const n = Number(t);
  if (!/\d/.test(t) || !Number.isFinite(n)) throw new AnswerError(`This line has no price in whole dollars: "${where.slice(0, 120)}".`);
  if (!Number.isInteger(n)) throw new AnswerError(`Prices are in whole dollars: "${where.slice(0, 120)}".`);
  if (n < 0 || n > 10_000_000) throw new AnswerError(`A price is between $0 and $10,000,000: "${where.slice(0, 120)}".`);
  return n;
};
const HEADS: Record<string, 'changes' | 'questions' | 'notes'> = { changes: 'changes', 'questions for the client': 'questions', 'notes for alex': 'notes' };
/** Claude's answer, in the form above. What stands before "ANSWER FOR" is Claude's talk and is skipped; so is everything after END. */
export function parseAnswer(raw: string, number: string): Answer {
  const t = raw.replace(/\r\n?/g, '\n').replace(/\*\*/g, '').replace(/`/g, ''), at = t.search(new RegExp(`ANSWER FOR\\s+${number}\\b`, 'i'));
  if (at < 0) {
    const other = /ANSWER FOR\s+(H-\d+)/i.exec(t)?.[1];
    throw new AnswerError(other ? `That answer is for ${other.toUpperCase()}, not for ${number}. Paste it under ${other.toUpperCase()}.` : `Paste the answer that starts with "ANSWER FOR ${number}".`);
  }
  const out: Answer = { answer: '', parts: [], prices: [], remove: [], weeks: null, without: [], remember: [], requests: [], questions: [], notes: [] };
  let into: 'answer' | 'changes' | 'questions' | 'notes' | null = null, ended = false;
  for (const row of t.slice(at).split('\n').slice(1)) {
    const l = row.trim();
    if (/^END\b/i.test(l)) { ended = true; break; }
    if (!l) continue;
    const head = /^([A-Za-z ]+):\s*(.*)$/.exec(l), k = head?.[1].trim().toLowerCase();
    if (head && k === 'answer') { out.answer = head[2].trim(); into = 'answer'; continue; }
    if (head && k && HEADS[k] && !/^[-•*]/.test(l)) { into = HEADS[k]; continue; }
    if (into === 'answer') { out.answer = `${out.answer} ${l}`.trim(); continue; }
    const point = l.replace(/^\s*(?:[-•*]|\d+[.)])\s*/, '').trim();
    if (!into || !point || none(point)) continue;
    if (into === 'questions' || into === 'notes') { out[into].push(point.slice(0, 500)); continue; }
    const [what, ...rest] = point.split('|').map((x) => x.trim()), w = what.toLowerCase();
    if (w === 'part') { const [name = '', price = '', ...d] = rest; if (!name) throw new AnswerError(`A part needs a name: "${point.slice(0, 120)}".`); out.parts.push({ name: name.slice(0, 200), price: dollarsIn(price, point), detail: d.join(' | ').slice(0, 1000) }); }
    else if (w === 'price') { const [name = '', price = ''] = rest; if (!name) throw new AnswerError(`Which part? "${point.slice(0, 120)}".`); out.prices.push({ name: name.slice(0, 200), price: dollarsIn(price, point) }); }
    else if (w === 'remove') { if (rest[0]) out.remove.push(rest[0].slice(0, 200)); }
    else if (w === 'weeks') { const n = Number(rest[0]?.match(/\d+/)?.[0]); if (!(Number.isInteger(n) && n > 0 && n <= 200)) throw new AnswerError(`Weeks are a whole number: "${point.slice(0, 120)}".`); out.weeks = n; }
    else if (w === 'not included') { if (rest[0]) out.without.push(rest.join(' | ').slice(0, 400)); }
    else if (w === 'remember') { if (rest[0]) out.remember.push(rest.join(' | ').slice(0, 300)); }
    else if (w === 'request') { const [title = '', ...b] = rest; if (title) out.requests.push({ title: title.slice(0, 160), body: (b.join(' | ') || title).slice(0, 4000) }); }
    else throw new AnswerError(`Each change starts with part, price, remove, weeks, not included, remember or request: "${point.slice(0, 120)}".`);
  }
  if (!ended) throw new AnswerError('The answer has no END. Paste all of it, from "ANSWER FOR" to "END".');
  if (!out.answer && !out.parts.length && !out.prices.length && !out.remove.length && out.weeks == null && !out.without.length && !out.remember.length && !out.requests.length && !out.questions.length && !out.notes.length) throw new AnswerError('The answer is empty.');
  out.answer = out.answer.slice(0, 3000);
  return out;
}
