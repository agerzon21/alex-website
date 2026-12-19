import type { Payment, Project, Proposal } from './platform.js';

/** The written parts of a proposal. The server, the admin and the client's page all read them through `letterOf`. */
export type Letter = Pick<Proposal, 'intro' | 'needs' | 'steps' | 'without' | 'after'>;
export const EMPTY: Letter = { intro: '', needs: [], steps: [], without: [], after: '' };
/** One point per line, without the dash or number somebody may have typed in front. */
export const points = (s: string) => s.split('\n').map((x) => x.replace(/^\s*([-•]|\d+[.)])\s+/, '').trim()).filter(Boolean);

/** For a short time on December 16, 2026, these parts stood inside `intro`, under headings. Such proposals are still shown, and accepted, as if they had fields. */
const HEADS: Record<string, keyof Omit<Letter, 'intro'>> = { 'Not included:': 'without', 'What I need from you:': 'needs', 'What we need from you:': 'needs', 'How it goes:': 'steps', 'After launch:': 'after' };
export function letterOf(p: Partial<Letter>): Letter {
  const own = { ...EMPTY, ...Object.fromEntries(Object.entries(p).filter(([k, v]) => k in EMPTY && v != null)) } as Letter;
  if (own.needs.length || own.steps.length || own.without.length || own.after.trim()) return own;
  const out: Letter = { ...EMPTY }, rest: string[] = [], blocks = own.intro.split(/\n{2,}/);
  for (let i = 0; i < blocks.length; i++) {
    const k = HEADS[blocks[i].trim()], next = blocks[i + 1];
    if (!k || out[k].length || !next) { rest.push(blocks[i]); continue; }
    const l = points(next); i++;
    if (k === 'after') out.after = l.join('\n'); else out[k] = l;
  }
  return { ...out, intro: rest.join('\n\n') };
}

/**
 * The parts' own prices against the total (the rehearsal of December 18, 2026: "A website $490" and "QiQ Social published $560" above a total of $2,050).
 * `partsSum`: what the parts add up to. `priceClash`: that sum when it isn't the total although two or more parts have an amount (a discount's is negative), else 0; sending is refused then (platform.ts, `partsClash`).
 *   A single priced part is never shown beside the total, so it can't disagree with it.
 * `showPartPrices`: a part's price is shown only when at least two have one and together they are the total. One part with the whole price and the others "included" shows only the total.
 */
type Priced = { items: { price: number }[]; one_time: number };
export const partsSum = (o: Priced) => o.items.reduce((t, x) => t + (Number(x.price) || 0), 0);
/** Parts with an amount of their own. A discount is a part with a negative one, so a package and its discount add up to the total and both show (the call sheet, December 18, 2026). */
const priced = (o: Priced) => o.items.filter((x) => (Number(x.price) || 0) !== 0).length;
/** Whether they disagree. Not `priceClash`, whose 0 can't tell "no clash" from parts that add up to $0 above a total, as a package and a discount of the same amount do. */
export const partsClash = (o: Priced) => priced(o) > 1 && partsSum(o) !== o.one_time;
export const priceClash = (o: Priced) => (partsClash(o) ? partsSum(o) : 0);
export const showPartPrices = (o: Priced) => priced(o) > 1 && partsSum(o) === o.one_time;

/**
 * What a proposal says about the time after launch. Accepting never includes any of it.
 * `care`: the monthly price if Alex looks after it, 0 when there is none. `line`: what leaving out the gerz.dev line adds to care, only for clients who asked for that; the care price includes it.
 * The line costs something only while Alex looks after the site (Alex, December 18, 2026). Without care the site is theirs, line and all, and nothing is charged for it, so a proposal that
 * leaves the line out with no more than that in `monthly` (the old rule) has no care and costs nothing a month. With `line_free` Alex lets them leave it out at no charge: all of `monthly` is care.
 */
export function monthly(p: Pick<Proposal, 'monthly' | 'credit_line' | 'line_free'>, noCredit: number): { care: number; line: number } {
  if (p.credit_line || p.line_free) return { care: p.monthly, line: 0 }; // `line_free`: Alex waived it, so the whole amount is care.
  return p.monthly > noCredit ? { care: p.monthly, line: noCredit } : { care: 0, line: 0 };
}

/** What the two payments are called wherever they show: in the proposal, on the client's page, in emails and on the receipt. The second one gets its date at launch. */
export const halves = (o: Pick<Proposal, 'one_time' | 'deposit'>): { first: string; second: string } => (!o.deposit || o.deposit >= o.one_time ? { first: 'The whole price', second: 'The whole price' } : Math.abs(o.one_time - 2 * o.deposit) <= 1 ? { first: 'First half', second: 'Second half' } : { first: 'First part', second: 'The rest' });
/** The step that putting a project live completes. */
export const LAUNCH = /\b(go|goes|put it) live\b/i;

/**
 * Something the client does by looking at what they were shown: their answer to it finishes the step. "Say what you would change", "Try everything", "Approve the design".
 * "Tell me your opening hours" or "Choose a domain name" is none of it: an answer to a design doesn't answer that, so it has to stay open.
 */
export const JUDGE = /^(?!.*\b(send|share|upload)\b).*\b((say|tell|choose|pick)\b.*\b(chang\w*|different|think|looks?|designs?)|(try|test|check|approve|look at)\s+(it|everything|(the|your|this)\s+(\w+\s+){0,2}(designs?|version|preview|draft|site|website|app|pages?)(?!\s+(address|name))))\b/i;
/** Something that shows how it will look, not yet the thing itself. */
export const DESIGN = /\b(design|look|screens?|sketch|draft)\b/i;
/** "You send me photos" is a fine sentence in a proposal. Above a button it says what to do: "Send me photos". */
const bid = (s: string) => { const t = s.replace(/^you(?:'ll)?\s+(?:(?:will|can|then|also|must|should|need to|have to)\s+)*(?!(?:are|were|and|or|both)\b)(?=\w)/i, ''); return t[0].toUpperCase() + t.slice(1); };

/** The steps of a new project, as they were agreed under "How it goes". The yes has just been said, so that one is done. What Alex needs from them comes right after it, or belongs to the step in which they send something, so nobody is asked twice. */
export interface FirstStep { who: 'me' | 'client'; title: string; detail: string; done: boolean; sort: number }
export function firstSteps(l: Letter, usual: [FirstStep['who'], string, string][]): FirstStep[] {
  const cut = (s: string, max: number) => [...s].slice(0, max).join('');
  const list: Omit<FirstStep, 'sort'>[] = l.steps.map((s, i) => {
    const m = s.match(/^(.*?[.!?])\s+(\S.*)$/), yes = /^you (say yes|accept|agree)\b/i.test(s);
    const who = /^(you(?!('ll| will| can| then| also)* (get|receive|see|hear|have(?! to))\b)|please|send (me|us))\b/i.test(s) ? 'client' : 'me', title = (m?.[1] ?? s).replace(/([^.])\.$/, '$1');
    return { who, title: cut(who === 'client' && !yes ? bid(title) : yes ? title.replace(/\s+(by typing your (full )?name )?(below|here)$/i, '') : title, 200), detail: cut(m?.[2] ?? '', 2000), done: yes && !i };
  });
  const needs = l.needs.map((x) => (l.needs.length > 1 ? `- ${x}` : x)).join('\n');
  if (!list.length) for (const [i, [who, title, detail]] of usual.entries()) list.push({ who, title, detail: !i && needs ? cut(needs, 2000) : detail, done: false });
  else if (needs) {
    const at = list[0].done ? 1 : 0, next = list[at];
    if (next?.who === 'client' && /\b(send|share|give|upload)\b/i.test(next.title)) next.detail = cut([next.detail, needs].filter(Boolean).join('\n\n'), 2000);
    else list.splice(at, 0, { who: 'client', title: 'Send us what we need to start', detail: cut(needs, 2000), done: false });
  }
  return list.map((s, i) => ({ ...s, sort: i + 1 }));
}

const plus = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
/**
 * Accepting promises a date: so many weeks from that day. When the first half came later, this is the date that keeps the promise, for Alex to choose.
 * Null when nothing is later, or when the date isn't the one from the proposal, because then somebody chose it.
 */
export function readyBy(p: Pick<Project, 'phase' | 'due_on'>, offers: Proposal[], payments: Payment[]): string | null {
  if (!p.due_on || !['planning', 'design', 'building', 'review'].includes(p.phase)) return null;
  const o = offers.find((x) => x.status === 'accepted' && x.weeks && x.answered_at && plus(new Date(x.answered_at).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }), x.weeks * 7) === p.due_on);
  const paid = o ? payments.filter((x) => x.paid_on && !x.monthly && x.amount === o.deposit).map((x) => x.paid_on!).sort()[0] : undefined, to = paid && plus(paid, o!.weeks! * 7);
  return to && to > p.due_on ? to : null;
}
