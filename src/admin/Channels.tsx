import { Fragment, useState, type CSSProperties, type ReactNode } from 'react';
import { usd } from './advice';
import { api } from './api';
import { go } from './where';
import { refresh, useData } from './store';
import { addDays, shortDay } from './time';
import { Block, Bones, Icon, Loading, Seg, Trouble } from './ui';
import { and, most, type Data, type Sum } from './sources';
import GoogleAds from './Ads';
import './channels.css';

const RANGE: [string, string][] = [['7', '7 days'], ['30', '30 days'], ['90', '90 days'], ['0', 'All']];
const num = (n: number) => n.toLocaleString('en-US'), many = (n: number, one: string, more = `${one}s`) => `${num(n)} ${n === 1 ? one : more}`;
const each = (cost: number | null, n: number) => (cost == null ? '–' : n ? usd(Math.round(cost / n)) : 'none yet');
const when = (days: number) => (days ? `in the last ${days} days` : 'so far');

function Say({ d }: { d: Data }) {
  const t = d.total, i = most(d.rows, 'ideas'), w = most(d.rows, 'won');
  if (!t.ideas && !t.visitors) return <>Nobody came {when(d.days)} yet.</>;
  return <><b>{many(t.ideas, 'person', 'people')}</b> sent an idea {when(d.days)}, <b>{num(t.calls)}</b> booked a call and <b>{many(t.won, 'became a client', 'became clients')}</b>.
    {i && <> Most ideas came from <b>{and(i.names)}</b>{w && <>, most clients from <b>{and(w.names)}</b></>}.</>}</>;
}

/** A bar of one hue for the ideas, so the biggest channel shows at a glance. The number beside it is the value. */
const Bar = ({ n, top }: { n: number; top: number }) => <i className="ch-bar" aria-hidden><u style={{ '--w': `${top ? (n / top) * 100 : 0}%` } as CSSProperties} /></i>;
const COLS: [keyof Sum | 'idea' | 'call' | 'client', string][] = [['visitors', 'Visitors'], ['ideas', 'Ideas'], ['calls', 'Calls'], ['proposals', 'Proposals'], ['won', 'Clients'], ['cents', 'Received'], ['cost', 'Ad cost'], ['idea', 'Per idea'], ['call', 'Per call'], ['client', 'Per client']];
/** `top` 0 is the sum of all rows, which gets no bar. */
function cells(s: Sum, top: number) {
  const v: Record<string, string> = { visitors: num(s.visitors), ideas: num(s.ideas), calls: num(s.calls), proposals: num(s.proposals), won: num(s.won), cents: s.cents ? usd(s.cents) : '–', cost: s.cost == null ? '–' : usd(s.cost), idea: each(s.cost, s.ideas), call: each(s.cost, s.calls), client: each(s.cost, s.won) };
  return COLS.map(([k, l]) => <td key={k} data-l={l} className={k === 'ideas' ? 'ch-ideas' : ['cost', 'idea', 'call', 'client'].includes(k) ? 'ch-c' : undefined}>{k === 'ideas' ? <><span>{v[k]}</span>{top > 0 && <Bar n={s.ideas} top={top} />}</> : v[k]}</td>);
}

interface Week { week: string; current: boolean; places: { channel: string; name: string; cents: number }[] }
/** What a week of ads outside Google cost, written down by Alex for each place (server/spend.ts). Saved when a field is left. */
function Spend() {
  const [week, setWeek] = useState(''), { data } = useData<Week>(`admin/spend?week=${week}`), [fail, setFail] = useState(''), [saved, setSaved] = useState('');
  const save = async (channel: string, v: string, was: number) => {
    const amount = v.replace(/[$,\s]/g, ''); if ((amount === '' ? 0 : Math.round(Number(amount) * 100)) === was) return;
    setFail(''); setSaved(''); try { await api('admin/spend', { channel, week: data!.week, amount }); setSaved(channel); refresh(); } catch (e) { setFail((e as Error).message); }
  };
  return <Block title="What ads elsewhere cost" act={data && <div className="ch-week" role="group" aria-label="Week"><button type="button" className="ico" aria-label="Week before" onClick={() => setWeek(addDays(data.week, -7))}><Icon n="left" s={20} /></button><span>{data.current ? 'This week' : `Week of ${shortDay(data.week)}`}</span><button type="button" className="ico" aria-label="Week after" disabled={data.current} onClick={() => setWeek(addDays(data.week, 7))}><Icon n="right" s={20} /></button></div>}>
    <p className="ch-say">Google sends its own costs. For the others, write down once a week what the week cost, from their billing page. It counts toward cost per idea, per call and per client.</p>
    {data ? <ul className="ch-spend">{data.places.map((p) => <li key={p.channel}><label htmlFor={`spend-${p.channel}`}>{p.name}</label><span className="dollars"><i aria-hidden>$</i>
      <input data-saves="" id={`spend-${p.channel}`} key={`${data.week}${p.channel}`} defaultValue={p.cents ? String(p.cents / 100) : ''} inputMode="decimal" placeholder="0" aria-describedby={saved === p.channel ? 'spend-saved' : undefined} onBlur={(e) => save(p.channel, e.target.value, p.cents)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} /></span>{saved === p.channel && <small id="spend-saved" role="status">Saved</small>}</li>)}</ul> : <Bones n={3} h={46} />}
    {fail && <p className="warn" role="alert">{fail}</p>}
  </Block>;
}

function Table({ d }: { d: Data }) {
  const [open, setOpen] = useState<string[]>([]), top = Math.max(1, ...d.rows.map((r) => r.ideas)), flip = (k: string) => setOpen((o) => (o.includes(k) ? o.filter((x) => x !== k) : [...o, k]));
  return <table className="ch-table">
    <thead><tr><th scope="col">Channel</th>{COLS.map(([k, l]) => <th key={k} scope="col">{l}</th>)}</tr></thead>
    <tbody>{d.rows.map((r) => { const on = open.includes(r.key), parts = r.parts.length > 0; return <Fragment key={r.key}>
      <tr className={`ch-row${on ? ' on' : ''}${r.cost == null ? ' free' : ''}`}><th scope="row">{parts ? <button type="button" aria-expanded={on} onClick={() => flip(r.key)}><span>{r.name}</span><small>{many(r.count ?? r.parts.length, r.paid ? 'campaign' : 'source')}</small><Icon n="down" s={18} /></button> : <span className="ch-name">{r.name}</span>}</th>{cells(r, top)}</tr>
      {on && r.parts.map((p) => <tr key={p.name} className={`ch-part${p.cost == null ? ' free' : ''}`}><th scope="row"><span>{p.name || (r.paid ? 'Without a campaign name' : 'Not named')}</span></th>{cells(p, top)}</tr>)}
    </Fragment>; })}</tbody>
    <tfoot><tr><th scope="row">All together</th>{cells(d.total, 0)}</tr></tfoot>
  </table>;
}

const Switch = ({ on }: { on: 'visitors' | 'channels' }) => <Seg className="cs-switch" label="Show" value={on} items={[['visitors', 'Visitors'], ['channels', 'Where clients come from']] as const} set={(v) => go(v)} />;
export default function Channels() {
  const [days, setDays] = useState('30'), [touch, setTouch] = useState<'first' | 'last'>('first'), { data, fail, again } = useData<Data>(`admin/channels?days=${days}&touch=${touch}`, 60_000), [kept, setKept] = useState<Data | null>(null);
  if (data && data !== kept) setKept(data); const d = data ?? kept;
  const head = (say: ReactNode) => <header className="head"><div><h1>Where clients come from</h1><p className="lead">{say}</p></div><div className="ch-pick"><Switch on="channels" /><Seg label="Period" value={days} items={RANGE} set={setDays} /><Seg label="Which visit counts" value={touch} items={[['first', 'First visit'], ['last', 'Last visit']] as const} set={setTouch} /></div></header>;
  if (!d) return fail ? <Trouble text={fail} again={again} /> : <Loading>{head('')}<Bones n={1} h={420} /></Loading>;
  const w = d.wrote;
  return (
    <main className="pg ch" aria-busy={!data}>
      {head(<Say d={d} />)}
      <p className="ch-touch">{touch === 'first' ? <><b>First visit:</b> each person counts for what brought them the very first time.</> : <><b>Last visit:</b> each person counts for the last way they came in before they wrote. Coming back by typing the address doesn't take that from an ad or a link.</>}</p>
      <Block title="By channel" act={<span className="soft ch-hint">Tap a channel for its campaigns</span>}>
        {d.rows.length ? <Table d={d} /> : <p className="quiet-line">Once people visit or write, each channel shows up here with what it brought.</p>}
      </Block>
      <GoogleAds days={days} touch={touch} />
      <div className="two ch-notes">
        <Spend />
        <div className="ch-col"><Block title="Messages without the form">{w.all ? <>
          <p><b>{many(w.all, 'person', 'people')}</b> first wrote by email, WhatsApp or Instagram {when(d.days)}.</p>
          <ul className="ch-link"><li><b>{num(w.code + w.form)}</b><span>linked to the visit they came from{w.code ? `, ${num(w.code)} by the code in the link they tapped on the site` : ''}{w.form ? `, ${num(w.form)} because they sent the form too` : ''}.</span></li>
            <li><b>{num(w.none)}</b><span>couldn't be linked, so they count under the way they wrote. They didn't tap a link on the site, or they deleted its code. Nothing is guessed.</span></li></ul></> : <p className="quiet-line">Nobody wrote by email, WhatsApp or Instagram first {when(d.days)}. When they do, a code in the site's links ties the message to the visit it came from.</p>}
        </Block>
        <Block title="How it counts"><ul className="ch-how">
          <li>People count in the period in which they first wrote. Calls, proposals, clients and money are everything that came of them since.</li>
          <li><b>Calls:</b> a call with them in your calendar. <b>Clients:</b> people you moved to Client. <b>Received:</b> what they paid, without sales tax and refunds.</li>
          <li><b>Ad cost:</b> Google sends its own; the others are the weeks you write down here, spread evenly over their days. A dash means no cost is known.</li>
        </ul></Block></div>
      </div>
    </main>
  );
}
