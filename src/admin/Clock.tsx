import type { AwaySoon, Next, ReplyClock } from '../shared/platform';
import { api } from './api';
import { note, oops, refresh } from './store';
import { between, clock, local, longDay, shortDay, today } from './time';
import { linkTo } from './where';
import './watch.css';

/**
 * The 24-hour clocks of clients on care (server/clocks.ts) on Today. A client whose time is up stands on top in red, above everything else; the others are lines in "Needs you" that say
 * when their answer is due. Writing to them stops a clock; "Answered" does too, for an answer that went another way (a call, a text from the phone), and can be taken back.
 */
const at = (iso: string) => { const l = local(iso), n = between(today(), l.day); return `${n === 0 ? 'today' : n === -1 ? 'yesterday' : n === 1 ? 'tomorrow' : shortDay(l.day)} at ${clock(l.min)}`; };
export const sameClock = (c: ReplyClock, n: Next) => c.where === n.where && c.id === n.id;
export function answered(c: Pick<ReplyClock, 'where' | 'id' | 'person'>) {
  api('admin/clock', { place: c.where, id: c.id }).then(() => {
    refresh();
    note(`${c.person.split(/\s+/)[0]}: answered. The clock stopped`, { undo: () => { api('admin/clock', { place: c.where, id: c.id, undo: true }).then(refresh, oops); } });
  }, oops);
}
/** On top of Today: who waits past 24 hours. */
export function LateClocks({ list }: { list: ReplyClock[] }) {
  const late = list.filter((c) => c.late);
  if (!late.length) return null;
  return <section className="alarm clock24" role="alert" aria-label="Past 24 hours"><header><h2>{late.length === 1 ? `${late[0].person} waits past 24 hours` : `${late.length} clients wait past 24 hours`}</h2></header>
    <ul>{late.map((c) => <li key={`${c.where}${c.id}`}><b>{c.person}</b>{c.words && <p className="words">“{c.words}”</p>}<p>{c.note ? 'A note on a change, ' : c.where === 'request' ? 'A change, ' : ''}{c.note || c.where === 'request' ? 'sent' : 'Sent'} {at(c.arrived)}. The answer was due {at(c.by)}.</p>
      <div className="ck-acts"><a className="go" href={linkTo(c.where, c.id)}>{c.where === 'thread' ? 'Reply' : 'Review'}</a><button type="button" className="txt" onClick={() => answered(c)}>Answered</button></div></li>)}</ul></section>;
}
/** One quiet line while Alex is away or about to be: the clocks stand still on those days. */
export function AwayLine({ away }: { away?: AwaySoon }) {
  if (!away) return null;
  const now = today(), on = away.from <= now, days = away.from === away.to ? longDay(away.from) : `${shortDay(away.from)} to ${shortDay(away.to)}`;
  return <p className="quiet-line">{on ? "You're away." : `You're away ${days}.`} The 24-hour clocks stand still on those days, and clients on care read that you answer on {longDay(away.back)}. <a className="txt" href="#calendar">Calendar</a></p>;
}
