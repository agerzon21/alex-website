/**
 * What Gerz.dev LLC files or pays, and by when: one line of the table per deadline, and a yearly rule that works out the next date.
 * Why each one applies, and its sources, are in docs/redesign/DEADLINES.md (notes kept out of the repo). The ones that don't apply
 * (1099-NEC, 1099-K, PA estimated tax, Local Services Tax, a business privilege tax, the FinCEN BOI report) are not in the table.
 * Days are 'YYYY-MM-DD' in New York. Nothing here reads the clock: `today` is always given, so the server, the admin and the tests count alike.
 */

/**
 * How a due date that is not a working day moves.
 * federal: to the next day that is no Saturday, Sunday or legal holiday in DC, Emancipation Day included (26 U.S.C. § 7503, IRS Pub 509).
 * pa: to the next business day, with the federal holidays (PA Revenue, REV-717; the local earned income tax law, 53 P.S. § 6924.502(c)(4), says the same).
 * earlier: no rule says it moves, so a weekend date is shown on the Friday before (the PA annual report).
 */
export type Shift = 'federal' | 'pa' | 'earlier';
/** One period of a rule. `ends`: the last day of the period, in its own year. `due`: the day it is due. `next`: due in the year after. */
export interface Part { p: string; ends: string; due: string; next?: true }
export interface Rule {
  key: string; title: string; /** What to file or pay. */ what: string; /** The official site, and what to call it. */ where: string; url: string; shift: Shift;
  /** The first period that counts is the one that ends on or after this day. */ from: string; parts: Part[];
  /** Said only with the first period: what is special about it. */ first?: string;
}
const QUARTERS = (due: [string, string, string, string]): Part[] => [{ p: 'Q1', ends: '03-31', due: due[0] }, { p: 'Q2', ends: '06-30', due: due[1] }, { p: 'Q3', ends: '09-30', due: due[2] }, { p: 'Q4', ends: '12-31', due: due[3], next: true }];
const YEARLY = (due: string, next = true): Part[] => [{ p: '', ends: '12-31', due, ...(next ? { next: true as const } : {}) }];
/** The day the LLC was approved. */
export const FORMED = '2026-12-18';
/** The local earned income tax: the state's lookup of the rate and the collector by address. The repository is public, so no place, collector or local site is named here. */
const LOCAL = 'https://apps.dced.pa.gov/Munstats-Public/FindLocalTax.aspx';

export const DEADLINES: Rule[] = [
  { key: 'pa-annual-report', title: 'PA annual report', what: "File the LLC's annual report with the Department of State. $7, open from January 1.", where: 'file.dos.pa.gov', url: 'https://file.dos.pa.gov/', shift: 'earlier', from: '2027-01-01', parts: YEARLY('09-30', false) },
  { key: 'pa-sales-tax', title: 'PA sales and use tax return', what: "File the quarter's return in myPATH, also when nothing was sold. Use tax on untaxed business purchases goes on it too.", where: 'myPATH', url: 'https://mypath.pa.gov/_/', shift: 'pa', from: '2027-01-01', parts: QUARTERS(['04-20', '07-20', '10-20', '01-20']),
    first: 'The first return, once the licence is active. If myPATH dates the licence in 2026, file October to December 2026 by January 20 as well.' },
  { key: 'federal-estimate', title: 'Federal estimated tax', what: "Pay 1040-ES on the LLC's profit, unless your withholding from wages already covers it. Raising your W-4 instead also works.", where: 'IRS Direct Pay', url: 'https://www.irs.gov/payments/direct-pay-with-bank-account', shift: 'federal', from: FORMED,
    parts: [{ p: 'Q1', ends: '03-31', due: '04-15' }, { p: 'Q2', ends: '05-31', due: '06-15' }, { p: 'Q3', ends: '08-31', due: '09-15' }, { p: 'Q4', ends: '12-31', due: '01-15', next: true }] },
  { key: 'local-estimate', title: 'Local earned income tax, quarterly', what: "Pay the local earned income tax on the quarter's LLC profit to your local collector.", where: 'Your local collector', url: LOCAL, shift: 'pa', from: FORMED, parts: QUARTERS(['04-15', '07-15', '10-15', '01-15']) },
  { key: 'federal-return', title: 'Federal income tax return', what: "Form 1040 with Schedule C for the LLC's profit and Schedule SE for self-employment tax.", where: 'IRS', url: 'https://www.irs.gov/filing', shift: 'federal', from: FORMED, parts: YEARLY('04-15') },
  { key: 'pa-return', title: 'PA income tax return', what: "PA-40 with PA Schedule C for the LLC's profit.", where: 'myPATH', url: 'https://mypath.pa.gov/_/', shift: 'pa', from: FORMED, parts: YEARLY('04-15') },
  { key: 'local-return', title: 'Local earned income tax return', what: "The yearly final return for the local earned income tax, with the LLC's profit on it.", where: 'Your local collector', url: LOCAL, shift: 'pa', from: FORMED, parts: YEARLY('04-15') },
];

/* ---------- Days ---------- */
const noon = (d: string) => new Date(`${d}T12:00:00Z`);
const iso = (t: Date) => t.toISOString().slice(0, 10);
export const plus = (d: string, n: number) => { const t = noon(d); t.setUTCDate(t.getUTCDate() + n); return iso(t); };
export const daysBetween = (from: string, to: string) => Math.round((+noon(to) - +noon(from)) / 864e5);
const weekdayOf = (d: string) => noon(d).getUTCDay();
const pad = (n: number) => String(n).padStart(2, '0');
/** The `n`th weekday `wd` (0 Sunday) of a month; n = -1 is the last. */
function nth(y: number, m: number, wd: number, n: number) {
  if (n < 0) { const last = new Date(Date.UTC(y, m, 0, 12)); last.setUTCDate(last.getUTCDate() - ((last.getUTCDay() - wd + 7) % 7)); return iso(last); }
  const first = new Date(Date.UTC(y, m - 1, 1, 12)); first.setUTCDate(1 + ((wd - first.getUTCDay() + 7) % 7) + (n - 1) * 7); return iso(first);
}
/** A holiday on a Saturday is kept on the Friday before, one on a Sunday on the Monday after (5 U.S.C. § 6103(b)). */
const kept = (d: string) => (weekdayOf(d) === 6 ? plus(d, -1) : weekdayOf(d) === 0 ? plus(d, 1) : d);
/** The legal holidays of one year: the federal ones (5 U.S.C. § 6103), and with `dc` those of the District of Columbia that matter here: Emancipation Day and Inauguration Day. */
export function holidays(y: number, dc: boolean): Set<string> {
  const fixed = [[1, 1], [6, 19], [7, 4], [11, 11], [12, 25], ...(dc ? [[4, 16]] : [])].map(([m, d]) => `${y}-${pad(m)}-${pad(d)}`);
  const out = new Set<string>([...fixed, ...fixed.map(kept), nth(y, 1, 1, 3), nth(y, 2, 1, 3), nth(y, 5, 1, -1), nth(y, 9, 1, 1), nth(y, 10, 1, 2), nth(y, 11, 4, 4)]);
  if (dc && y % 4 === 1) { const i = `${y}-01-20`; out.add(weekdayOf(i) === 0 ? `${y}-01-21` : i); }
  // New Year's Day on a Saturday is kept on December 31 of the year before.
  if (weekdayOf(`${y + 1}-01-01`) === 6) out.add(`${y}-12-31`);
  return out;
}
const weekend = (d: string) => weekdayOf(d) === 0 || weekdayOf(d) === 6;
export const workday = (d: string, how: Shift) => !weekend(d) && (how === 'earlier' || !holidays(Number(d.slice(0, 4)), how === 'federal').has(d));
/** The day a date really falls due, by its rule. */
export function shifted(d: string, how: Shift) {
  let x = d; for (let i = 0; i < 10 && !workday(x, how); i++) x = plus(x, how === 'earlier' ? -1 : 1);
  return x;
}

/* ---------- Periods ---------- */
export interface Due {
  key: string; title: string; what: string; where: string; url: string;
  /** Which period: '2027' or 'Q1 2027'. The button says "Done for" it. */ period: string;
  /** The date the rule names, and the day it really falls due. */ named: string; due: string;
  /** Days from today; below zero it is late. */ days: number;
  /** Shown from 14 days before, and it needs Alex from 3 days before. */ soon: boolean; urgent: boolean;
}
export const SOON = 14, URGENT = 3, REMIND = [14, 3] as const;
export const periodOf = (p: Part, y: number) => (p.p ? `${p.p} ${y}` : String(y));
/** Every period of a rule whose year is between `a` and `b`, in the order they fall due. */
export function periods(r: Rule, a: number, b: number) {
  const out: { period: string; named: string; due: string; ends: string }[] = [];
  for (let y = a; y <= b; y++) for (const p of r.parts) {
    const ends = `${y}-${p.ends}`, named = `${y + (p.next ? 1 : 0)}-${p.due}`;
    if (ends >= r.from) out.push({ period: periodOf(p, y), named, due: shifted(named, r.shift), ends });
  }
  return out.sort((x, y) => x.due.localeCompare(y.due));
}
const keyOf = (key: string, period: string) => `${key}|${period}`;
/** The first period of a rule that is not done yet. A late one stays until it is done; then the next shows. */
export function nextOf(r: Rule, today: string, done: Set<string>): Due | null {
  const y = Number(today.slice(0, 4)), start = Number(r.from.slice(0, 4)), list = periods(r, start, Math.max(start, y) + 2), p = list.find((x) => !done.has(keyOf(r.key, x.period)));
  return p ? dueOf(r, p, today, p.period === list[0].period) : null;
}
function dueOf(r: Rule, p: { period: string; named: string; due: string }, today: string, isFirst: boolean): Due {
  const days = daysBetween(today, p.due), first = isFirst && r.first;
  return { key: r.key, title: r.title, what: first ? `${r.what} ${r.first}` : r.what, where: r.where, url: r.url, period: p.period, named: p.named, due: p.due, days, soon: days <= SOON, urgent: days <= URGENT };
}
/** All deadlines, the next one of each, soonest first. `done` holds "key|period". */
export const upcoming = (today: string, done: Set<string>) => DEADLINES.map((r) => nextOf(r, today, done)).filter((d): d is Due => !!d).sort((a, b) => a.due.localeCompare(b.due) || a.title.localeCompare(b.title));
/** A period that can be marked done: one of the rule's, from its first, and none more than a year ahead. */
export function known(key: string, period: string, today: string) {
  const r = DEADLINES.find((x) => x.key === key); if (!r) return false;
  const y = Number(today.slice(0, 4)), start = Number(r.from.slice(0, 4));
  return periods(r, start, Math.max(start, y) + 1).some((p) => p.period === period);
}
/**
 * The reminders that are due today: 14 and 3 days before each due date, for every period that isn't done. Each one counts for its day and the next,
 * so a day without a look at the site doesn't lose it; `told` (push_sent) keeps it from coming twice. Every period, not only the next of each:
 * an earlier one left late and not marked done must not silence the reminders of the one after it.
 */
export function reminders(today: string, done: Set<string>) {
  const y = Number(today.slice(0, 4));
  return DEADLINES.flatMap((r) => periods(r, y - 1, y + 1).filter((p) => !done.has(keyOf(r.key, p.period))).map((p) => dueOf(r, p, today, false)))
    .flatMap((d) => REMIND.filter((n) => { const on = plus(d.due, -n); return today >= on && today <= plus(on, 1) && d.days >= 0; }).map((n) => ({ ...d, before: n, id: `dl:${d.key}:${d.period}:${n}` })))
    .sort((a, b) => a.due.localeCompare(b.due) || a.title.localeCompare(b.title));
}
/** 'Tuesday, April 20' or, in another year, 'Tuesday, April 20, 2027'. */
export const sayDay = (d: string, today = '') => noon(d).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC', ...(d.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }) });
