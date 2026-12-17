import type { Kind, Shade, Style } from './hair';

/** Curlew doesn't exist. Everybody and everything in this file is made up for the example. */
export interface Service { id: Exclude<Style, 'long' | 'tied'>; name: string; line: string; /** "I'd like ..." */ want: string; minutes: number; price: number; deposit: number }
export const SERVICES: Service[] = [
  { id: 'cut', name: 'Cut', line: 'Wash, cut, and an honest mirror', want: 'a cut', minutes: 60, price: 68, deposit: 20 },
  { id: 'fringe', name: 'Bangs', line: 'In and out, no regrets', want: 'bangs', minutes: 30, price: 24, deposit: 10 },
  { id: 'color', name: 'Color', line: 'You pick where we end up', want: 'new color', minutes: 120, price: 145, deposit: 40 },
  { id: 'curls', name: 'Curl cut', line: 'Cut dry, one curl at a time', want: 'a curl cut', minutes: 90, price: 96, deposit: 20 },
  { id: 'blow', name: 'Blow-dry', line: 'Big, bouncy, gone by Sunday', want: 'a blow-dry', minutes: 30, price: 45, deposit: 10 },
  { id: 'braids', name: 'Braids', line: 'Two or ten, with or without a bow', want: 'braids', minutes: 90, price: 80, deposit: 20 },
];
export const SHADE_NAMES: [Shade, string, string][] = [['ginger', 'Ginger', 'ginger hair'], ['ink', 'Ink', 'ink-blue hair'], ['candy', 'Candy', 'candy-pink hair'], ['straw', 'Straw', 'straw-blond hair']];
const winding = (n: number, at: (t: number) => [number, number]) => `M${Array.from({ length: n + 1 }, (_, i) => at(i / n).map((v) => v.toFixed(1)).join(' ')).join('L')}`;
/** Hair types, each with the line it is drawn with. */
export const KIND_NAMES: [Kind, string, string][] = [['straight', 'Straight', 'M8 4v24M16 4v24M24 4v24'], ['wavy', 'Wavy', 'M9 4c-7 6 5 8 0 13s2 7-1 11M17 4c-7 6 5 8 0 13s2 7-1 11M25 4c-7 6 5 8 0 13s2 7-1 11'], ['curly', 'Curly', winding(48, (t) => [16 + 7.5 * Math.sin(t * 19), 3.5 + t * 22 + 2.2 * (1 - Math.cos(t * 19))])], ['coily', 'Coily', [[10, 9, 0], [22.5, 13.5, 2], [11, 23, 4]].map(([x, y, a]) => winding(22, (t) => [x + (0.6 + t * 5.6) * Math.cos(a + t * 8.6), y + (0.6 + t * 5.6) * Math.sin(a + t * 8.6)])).join('')]];

export type Who = 'ines' | 'theo' | 'bernadette';
export interface Person { id: Who; name: string; line: string; does: Service['id'][]; /** Days of the week they work, Sunday is 0. */ days: number[]; hue: string }
export const PEOPLE: Person[] = [
  { id: 'ines', name: 'Ines', line: 'Curls, color and loud music', does: ['cut', 'fringe', 'color', 'curls'], days: [2, 3, 5, 6], hue: '#2f55b8' },
  { id: 'theo', name: 'Theo', line: 'Short cuts, few words', does: ['cut', 'fringe', 'blow'], days: [2, 3, 4, 5, 6], hue: '#d93a1e' },
  { id: 'bernadette', name: 'Bernadette-Josephine', line: 'Braids, color and long stories', does: ['cut', 'color', 'blow', 'braids'], days: [3, 4, 5, 6], hue: '#a96d18' },
];
export const CHAIRS = [['chatty', 'Chatty'], ['quiet', 'Quiet'], ['either', 'Either']] as const;
export type Chair = (typeof CHAIRS)[number][0];
export const OPEN = 9 * 60, CLOSE = 18 * 60, HALF = 30;

/* ---------- Days and times ---------- */
export const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const day = (k: string) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
export const plus = (k: string, n: number) => { const d = day(k); d.setDate(d.getDate() + n); return key(d); };
const say = (o: Intl.DateTimeFormatOptions) => { const f = new Intl.DateTimeFormat('en-US', o); return (k: string) => f.format(day(k)); };
export const short = say({ weekday: 'short', month: 'short', day: 'numeric' }), long = say({ weekday: 'long', month: 'long', day: 'numeric' }), weekday = say({ weekday: 'long' });
export const clock = (m: number) => `${((Math.floor(m / 60) + 11) % 12) + 1}:${String(m % 60).padStart(2, '0')}\u00a0${m < 720 ? 'am' : 'pm'}`;
export const lasts = (m: number) => [m >= 60 && `${Math.floor(m / 60)} ${m < 120 ? 'hour' : 'hours'}`, m % 60 && `${m % 60} min`].filter(Boolean).join(' ');
export const service = (id: Service['id']) => SERVICES.find((s) => s.id === id)!;
export const person = (id: Who) => PEOPLE.find((p) => p.id === id)!;

/* ---------- The book ---------- */
export interface Visit { who: Who; date: string; at: number; what: Service['id']; name: string; shade?: Shade; kind?: Kind; chair?: Chair; mine?: boolean }
/** What this browser adds to the made-up book: the visitor's booking, and half hours the owner closed ("ines 2026-01-31 600"). */
export interface Book { today: string; minute: number; mine: Visit | null; shut: string[] }
export const shutKey = (who: Who, date: string, at: number) => `${who} ${date} ${at}`;

const CLIENTS = ['Priya', 'Sam', 'Annalise', 'Joon', 'Maximiliana', 'Deb', 'Oskar', 'Tamsin', 'Lou', 'Fatima', 'Christopher', 'Wren', 'Ngozi', 'Bea', 'Hal', 'Mei-Ling', 'Rosalind', 'Ivo'];
/** The same day always gives the same made-up bookings. The coming Saturday is full, so a full day can be seen too. */
export function filled(who: Who, date: string, today: string): Visit[] {
  const p = person(who), d = day(date).getDay();
  if (!p.days.includes(d)) return [];
  let n = [...`${who}${date}`].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
  const next = () => { n = Math.imul(n ^ (n >>> 15), 2246822507) >>> 0; n = Math.imul(n ^ (n >>> 13), 3266489909) >>> 0; n = (n ^ (n >>> 16)) >>> 0; return n / 4294967296; };
  const packed = d === 6 && date < plus(today, 7), out: Visit[] = [];
  for (let at = OPEN; at < CLOSE;) {
    if (!packed && next() < 0.7) { at += HALF; continue; }
    const fit = p.does.map(service).filter((s) => at + s.minutes <= CLOSE), s = fit[Math.floor(next() * fit.length)];
    if (!s) { at += HALF; continue; }
    out.push({ who, date, at, what: s.id, name: CLIENTS[Math.floor(next() * CLIENTS.length)] });
    at += s.minutes;
  }
  return out;
}
export const visits = (who: Who, date: string, b: Book) => [...filled(who, date, b.today), ...(b.mine?.who === who && b.mine.date === date ? [b.mine] : [])].sort((x, y) => x.at - y.at);
export const works = (who: Who, date: string) => person(who).days.includes(day(date).getDay());
/** Every time at which this person could start something this long. */
export function starts(who: Who, date: string, minutes: number, b: Book): number[] {
  if (!works(who, date) || date < b.today) return [];
  const taken = visits(who, date, b).map((v) => [v.at, v.at + service(v.what).minutes]).concat(b.shut.filter((k) => k.startsWith(`${who} ${date} `)).map((k) => { const at = Number(k.split(' ')[2]); return [at, at + HALF]; }));
  const out = [];
  for (let at = OPEN; at + minutes <= CLOSE; at += HALF) if ((date > b.today || at > b.minute + 30) && !taken.some(([a, z]) => at < z && at + minutes > a)) out.push(at);
  return out;
}
export const able = (what: Service['id'] | null) => PEOPLE.filter((p) => !what || p.does.includes(what));
/** Free times on a day, each with the person who has it. */
export function free(who: Who | 'any', what: Service['id'], date: string, b: Book) {
  const out = new Map<number, Who>();
  for (const p of able(what)) if (who === 'any' || who === p.id) for (const at of starts(p.id, date, service(what).minutes, b)) if (!out.has(at)) out.set(at, p.id);
  return [...out].sort((x, y) => x[0] - y[0]).map(([at, who]) => ({ at, who }));
}
export function soonest(who: Who | 'any', what: Service['id'], b: Book, from = b.today) {
  for (let i = 0; i < 40; i++) { const date = plus(from, i), [t] = free(who, what, date, b); if (t) return { date, ...t }; }
  return null;
}
