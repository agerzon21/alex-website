/** Every date and time in the admin is Alex's: New York, wherever the computer is. Days are 'YYYY-MM-DD', times are minutes since midnight. */
export const TZ = 'America/New_York';
const wall = new Intl.DateTimeFormat('en-US', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export function local(moment: string | number | Date): { day: string; min: number } {
  const p: Record<string, string> = {};
  for (const x of wall.formatToParts(new Date(moment))) p[x.type] = x.value;
  return { day: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute) };
}
/** Plain dates stay as they are; moments become the day they fall on in New York. */
export const dayOf = (v: string) => (v.length === 10 ? v : local(v).day);
export const today = () => local(Date.now()).day;

const noon = (day: string) => { const [y, m, d] = day.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d, 12)); };
const back = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (day: string, n: number) => { const d = noon(day); d.setUTCDate(d.getUTCDate() + n); return back(d); };
export const addMonths = (day: string, n: number) => { const d = noon(`${day.slice(0, 7)}-01`); d.setUTCMonth(d.getUTCMonth() + n); return back(d); };
export const weekday = (day: string) => noon(day).getUTCDay();
export const between = (from: string, to: string) => Math.round((+noon(to) - +noon(from)) / 864e5);
/** The moment a New York wall clock shows this day and time, also across the changes to and from summer time. */
export function moment(day: string, min: number) {
  const [y, m, d] = day.split('-').map(Number), want = Date.UTC(y, m - 1, d, 0, min);
  const off = (t: number) => { const l = local(t), [a, b, c] = l.day.split('-').map(Number); return Date.UTC(a, b - 1, c, 0, l.min) - t; };
  let t = want - off(want); t = want - off(t);
  return new Date(t).toISOString();
}

const say = (day: string, o: Intl.DateTimeFormatOptions) => noon(day).toLocaleDateString('en-US', { timeZone: 'UTC', ...o });
export const monthName = (day: string, short = false) => say(day, { month: short ? 'short' : 'long', year: 'numeric' });
export const longDay = (day: string) => say(day, { weekday: 'long', month: 'long', day: 'numeric' });
/** "Dec 18", with the year only when it is another one. */
export const shortDay = (day: string) => say(day, { month: 'short', day: 'numeric', ...(day.slice(0, 4) === today().slice(0, 4) ? {} : { year: 'numeric' }) });
export const nameDay = (day: string) => { const n = between(today(), day); return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n === -1 ? 'Yesterday' : `${say(day, { weekday: 'short' })}, ${shortDay(day)}`; };
export const clock = (min: number) => { const h = Math.floor(min / 60) % 24, m = min % 60; return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'am' : 'pm'}`; };
/** "2 days late", "today", "in 5 days". */
export function due(day: string): { text: string; late: boolean; soon: boolean } {
  const n = between(today(), day);
  return { late: n < 0, soon: n >= 0 && n < 3, text: n === 0 ? 'today' : n === 1 ? 'tomorrow' : n === -1 ? '1 day late' : n < 0 ? `${-n} days late` : n < 14 ? `in ${n} days` : shortDay(day) };
}
/** The end of the promised 24 hours: "by 7:35 pm today", "3 h late". */
export function until(iso: string): { text: string; late: boolean; soon: boolean } {
  const h = (+new Date(iso) - Date.now()) / 36e5, l = local(iso), n = between(today(), l.day);
  return { late: h < 0, soon: h >= 0 && h < 4, text: h >= 0 ? `by ${clock(l.min)} ${n === 0 ? 'today' : n === 1 ? 'tomorrow' : `on ${shortDay(l.day)}`}` : h > -1 ? 'late' : h > -48 ? `${Math.floor(-h)} h late` : `${Math.floor(-h / 24)} days late` };
}
/** How long ago, in words that fit after a name. */
export function since(iso: string) {
  const s = (Date.now() - +new Date(iso)) / 1000;
  if (s < 90) return 'just now'; if (s < 3600) return `${Math.round(s / 60)} min ago`; if (s < 86400 && dayOf(iso) === today()) return `${Math.round(s / 3600)} h ago`;
  const n = between(dayOf(iso), today()); return n <= 1 ? 'yesterday' : n < 14 ? `${n} days ago` : shortDay(dayOf(iso));
}
/** Reads what people type: "3", "3pm", "15:30", "3:15 pm". Without am or pm, 1 to 6 means the afternoon. */
export function readClock(text: string): number | null {
  const m = text.trim().toLowerCase().match(/^(\d{1,2})(?::?([0-5]\d))?\s*(a|p)?\.?m?\.?$/); if (!m) return null;
  let h = Number(m[1]); const min = Number(m[2] ?? 0); if (h > 23 || (m[3] && (h > 12 || h === 0))) return null;
  if (m[3] === 'p' && h < 12) h += 12; else if (m[3] === 'a' && h === 12) h = 0; else if (!m[3] && h >= 1 && h <= 6) h += 12;
  return h * 60 + min;
}
