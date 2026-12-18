import { useEffect, useState } from 'react';
import './deadlines.css';
import type { Due } from '../shared/deadlines';
import { api } from './api';
import { later, oops, refresh, useData } from './store';
import { between, due, nameDay, shortDay, today } from './time';
import { Block, Bones, Icon } from './ui';

/** "Due in 3 days", "Due today", "2 days late". */
export const whenDue = (d: Pick<Due, 'due'>) => { const t = due(d.due); return { ...t, text: t.late ? t.text : `Due ${t.text}` }; };
const tone = (d: Pick<Due, 'due'>) => { const t = whenDue(d); return t.late ? 'late' : t.soon ? 'soon' : ''; };
/** Always in days, beside the date. */
const inDays = (day: string) => { const n = between(today(), day); return n < -1 ? `${-n} days late` : n === -1 ? '1 day late' : n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `In ${n} days`; };

/**
 * The business's own tax and filing dates, on the Money page (#money/deadlines): the next one of each, what to file or pay, and where.
 * "Done for" a period hides it until the next one. Today shows each from 14 days before, and the phone is told 14 and 3 days before (server/deadlines.ts).
 */
export default function Deadlines() {
  const { data } = useData<{ today: string; list: Due[] }>('admin/deadlines'), [hid, setHid] = useState<string[]>([]);
  useEffect(() => { if (!data || location.hash !== '#money/deadlines') return; const t = setTimeout(() => document.getElementById('deadlines')?.scrollIntoView({ block: 'start' }), 150); return () => clearTimeout(t); }, [!data]);
  const done = (d: Due) => {
    const id = `${d.key}|${d.period}`, back = () => setHid((h) => h.filter((x) => x !== id));
    setHid((h) => [...h, id]);
    later(`${d.title}: done for ${d.period}`, () => api('admin/deadlines', { key: d.key, period: d.period }).then(() => { refresh(); back(); }, (x) => { back(); oops(x); }), back);
  };
  const list = data?.list.filter((d) => !hid.includes(`${d.key}|${d.period}`));
  return <Block title="Deadlines" id="deadlines" className="dl">
    <p className="soft dl-lead">Taxes and filings of Gerz.dev LLC, the next date of each. Today shows each one 14 days before, and your phone is told 14 and 3 days before.</p>
    {!list ? <Bones n={4} h={72} /> : list.length ? <ul className="rowlist dl-list">{list.map((d) => <li key={d.key}><div>
      <span><b>{d.title}</b><small>{d.what}</small><a className="txt dl-where" href={d.url} target="_blank" rel="noreferrer">{d.where}<Icon n="out" s={15} /></a></span>
      <em className={`dl-when ${tone(d)}`}><time dateTime={d.due}>{/^(Today|Tomorrow|Yesterday)$/.test(nameDay(d.due)) ? shortDay(d.due) : nameDay(d.due)}</time><small>{inDays(d.due)}</small></em>
      <button className="btn small" onClick={() => done(d)}>Done for {d.period}</button>
    </div></li>)}</ul> : <p className="quiet-line">Nothing is due.</p>}
  </Block>;
}

/** One deadline on Today, like the other things to do there. */
export function DueTodo({ d, main = false }: { d: Due; main?: boolean }) {
  const w = whenDue(d);
  return <li className={`todo${main ? ' first' : ''}`}><div><b>{d.title}</b><p><span className={tone(d)}>{w.text}</span><span>{d.where}, for {d.period}</span></p></div><a className={main ? 'go' : 'btn'} href="#money/deadlines" aria-label={`Open: ${d.title}`}>Open</a></li>;
}
