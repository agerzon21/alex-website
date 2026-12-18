import type { CalEvent } from '../shared/platform';
import { openAdd } from './Add';
import { openBusy } from './Busy';
import { addDays, clock, dayOf, local, nameDay, shortDay } from './time';
import { Icon } from './ui';
import { eventHome, go } from './where';

export const tone = (e: CalEvent) => (e.from === 'payment' ? 'pay' : e.from === 'busy' ? 'busy' : e.from ? `from ${e.kind}` : e.kind);
export const key = (e: CalEvent) => `${e.from ?? ''}${e.id}`;
/** An event is opened to change it; a date that belongs to a project leads there. */
export const openEvent = (e: CalEvent) => (e.from === 'busy' ? openBusy({ event: e }) : e.from ? go(eventHome(e).slice(1)) : openAdd({ what: 'event', event: e }));
export const hours = (e: CalEvent) => {
  if (e.all_day) return 'All day'; const a = clock(local(e.starts_at).min); if (!e.ends_at) return a; const b = clock(local(e.ends_at).min);
  return `${a.slice(-2) === b.slice(-2) ? a.slice(0, -3) : a}–${b}`.replace(/ /g, '\u00a0'); // Where it is narrow, it breaks after the dash.
};
export const lastDay = (e: CalEvent) => (e.all_day && e.ends_at ? dayOf(e.ends_at) : dayOf(e.starts_at));
export const startMin = (e: CalEvent) => (e.all_day ? -1 : local(e.starts_at).min);
export const inOrder = (a: CalEvent, b: CalEvent) => dayOf(a.starts_at).localeCompare(dayOf(b.starts_at)) || startMin(a) - startMin(b) || a.title.localeCompare(b.title);
/** Events by day, in order. Longer ones count on each of their days. */
export function byDay(events: CalEvent[], from = '', to = '9') {
  const days = new Map<string, CalEvent[]>();
  for (const e of [...events].sort(inOrder)) { const end = lastDay(e); for (let d = dayOf(e.starts_at), n = 0; d <= end && n < 60; d = addDays(d, 1), n++) if (d >= from && d <= to) days.set(d, [...(days.get(d) ?? []), e]); }
  return [...days].sort(([a], [b]) => a.localeCompare(b));
}
/** A list by day. Something that takes several days shows once, with its last day. */
export function Agenda({ events, from, to, who = true }: { events: CalEvent[]; from?: string; to?: string; who?: boolean }) {
  return <ol className="agenda">{byDay(events, from, to).map(([d, l]) => [d, l.filter((e) => dayOf(e.starts_at) === d || d === from)] as const).filter(([, l]) => l.length).map(([d, list]) => <li key={d} id={`day-${d}`}><h3>{nameDay(d)}</h3><ul>{list.map((e) => (
    <li key={key(e)} className={`ev ${tone(e)}`}><button onClick={() => openEvent(e)}><i aria-hidden />{!e.all_day && <span className="evtime">{hours(e)}</span>}<span className="evwhat"><b>{e.title}</b>{lastDay(e) > d && <small>Until {shortDay(lastDay(e))}</small>}{who && e.person && !e.title.includes(e.person.split(' ')[0]) && <small>{e.person}</small>}</span></button>{e.link && <a href={e.link} target="_blank" rel="noreferrer" className="btn small"><Icon n="video" s={17} />Join</a>}</li>
  ))}</ul></li>)}</ol>;
}
