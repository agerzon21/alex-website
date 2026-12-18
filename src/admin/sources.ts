/** The numbers of the page "Where clients come from" (Channels.tsx), and the line about them on Today. Kept apart, so Today doesn't load that page. */
/** server/channels.ts */
export interface Sum { visitors: number; started?: number; ideas: number; calls: number; proposals: number; won: number; cents: number; cost: number | null }
/** Where a paid place stands against its plan (src/shared/channels.ts, TESTS and verdict), since it began. */
export interface Test { key: string; name: string; plan: { from: string; to: string; daily: number; most: number; half?: number; campaign?: number; note?: string }; tone: 'wait' | 'run' | 'good' | 'stop' | 'end'; say: string; spent: number; ideas: number; won: number; /** Instagram ads: new DMs without a code during its test (server/channels.ts). An older server sends none. */ dms?: number }
/** count: all its campaigns or sites; past 30, `parts` ends with one line for the rest. */
export interface Row extends Sum { key: string; name: string; paid: boolean; count?: number; parts: (Sum & { name: string })[] }
export interface Data { days: number; month?: boolean; today?: string; tests?: Test[]; touch: 'first' | 'last'; rows: Row[]; total: Sum; wrote: { all: number; code: number; form: number; none: number }; google?: { id: number; name: string; at: string; campaign: string; call: boolean; won: boolean }[] }

const num = (n: number) => n.toLocaleString('en-US');
/** The channels with the most of something: one, or all that tie. None while nobody has any. */
export function most(rows: Row[], k: 'ideas' | 'calls' | 'won') {
  const top = Math.max(0, ...rows.map((r) => r[k])), all = rows.filter((r) => r[k] === top);
  return top ? { names: all.map((r) => r.name), n: top } : null;
}
export const and = (l: string[]) => (l.length < 3 ? l.join(' and ') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
/** For Today: "Last 7 days: most ideas from …, most calls from …". */
export function brief(d: Data) {
  const i = most(d.rows, 'ideas'), c = most(d.rows, 'calls');
  // A line on Today names two at most.
  const few = (l: string[]) => (l.length > 2 ? `${l[0]}, ${l[1]} and ${l.length - 2} more` : and(l));
  if (!i) return 'Last 7 days: no ideas yet.';
  return `Last 7 days: most ideas from ${few(i.names)} (${num(i.n)})${c ? `, most calls from ${few(c.names)} (${num(c.n)})` : ', no calls booked yet'}.`;
}


/** server/adsreport.ts, for the line on Today. */
export interface Yesterday { seen: boolean; /** Campaigns are on, but Google showed none of them for a day (server/adsreport.ts). Older servers send nothing. */ dark?: { camps: { name: string; state: string | null; reasons: string[] }[] } | null; cents: number; clicks: number; ideas: number; best: { name: string; cents: number; clicks: number; ideas: number } | null }
const usd = (c: number) => (c / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: c % 100 && c < 10_000 ? 2 : 0, maximumFractionDigits: c < 10_000 ? 2 : 0 });
const many = (n: number, one: string) => `${num(n)} ${n === 1 ? one : `${one}s`}`;
/** "Yesterday on Google Ads: $12 spent, 30 clicks, 2 ideas; best: Booking-sites (2 ideas, $6 each)." */
export function yesterdayLine(y: Yesterday) {
  const b = y.best, best = !b ? '' : `; best: ${b.name || 'an ad without its name'} (${b.ideas ? `${many(b.ideas, 'idea')}${b.cents ? `, ${usd(Math.round(b.cents / b.ideas))} each` : ''}` : many(b.clicks, 'click')})`;
  return `Yesterday on Google Ads: ${usd(y.cents)} spent, ${many(y.clicks, 'click')}, ${many(y.ideas, 'idea')}${best}.`;
}
