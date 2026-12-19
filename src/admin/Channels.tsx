import { Fragment, useState, type CSSProperties, type ReactNode } from 'react';
import { usd } from './advice';
import { api } from './api';
import { go } from './where';
import { refresh, useData } from './store';
import { addDays, shortDay } from './time';
import { Block, Bones, Icon, Loading, Seg, Trouble } from './ui';
import { and, most, type Data, type Row, type Sum } from './sources';
import { planLine } from '../shared/channels';
import GoogleAds, { type Report } from './Ads';
import MicrosoftAds from './Bing';
import { differ } from './adwords';
import './channels.css';

/** Four, so they fit a phone of 320. Ads began on December 17, 2026: since the start is the longest view there is. */
const RANGE: [string, string][] = [['month', 'This month'], ['7', '7 days'], ['30', '30 days'], ['0', 'Since start']];
const num = (n: number) => n.toLocaleString('en-US'), many = (n: number, one: string, more = `${one}s`) => `${num(n)} ${n === 1 ? one : more}`;
const each = (cost: number | null, n: number) => (cost == null ? '–' : n ? usd(Math.round(cost / n)) : 'none yet');
const when = (days: number, month?: boolean) => (month ? 'this month' : days ? `in the last ${days} days` : 'so far');

function Say({ d }: { d: Data }) {
  const t = d.total, i = most(d.rows, 'ideas'), w = most(d.rows, 'won');
  if (!t.ideas && !t.visitors) return <>Nobody came {when(d.days, d.month)} yet.</>;
  return <><b>{many(t.ideas, 'person', 'people')}</b> sent an idea {when(d.days, d.month)}, <b>{num(t.calls)}</b> booked a call and <b>{many(t.won, 'became a client', 'became clients')}</b>.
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

/** The paid places in the order of the plans: the ones with a plan always, the others once they have something. */
const ADS = ['google-ads', 'youtube-ads', 'instagram-ads', 'microsoft-ads', 'reddit-ads', 'facebook-ads', 'other-ads'];
/** Name, and the shorter one a phone shows above the number. */
const CMP: [string, string, string?][] = [['cost', 'Spent'], ['visitors', 'Visitors'], ['ideas', 'Ideas'], ['calls', 'Booked calls', 'Calls'], ['won', 'Clients'], ['cents', 'Received'], ['idea', 'Per idea'], ['call', 'Per call'], ['client', 'Per client']];
const none = (key: string, name: string): Row => ({ key, name, paid: true, visitors: 0, ideas: 0, calls: 0, proposals: 0, won: 0, cents: 0, cost: null, parts: [] });

/** One line on which ad pays off best in the period: the most money back after its cost, or else the cheapest idea. Never a winner from nothing. */
function Best({ rows, d }: { rows: Row[]; d: Data }) {
  const w = when(d.days, d.month), paid = rows.filter((r) => r.cost), won = rows.filter((r) => r.won).sort((a, b) => b.cents - (b.cost ?? 0) - (a.cents - (a.cost ?? 0)));
  if (won.length) { const b = won[0]; return <>Most lucrative {w}: <b>{b.name}</b>, {usd(b.cents)} received from {many(b.won, 'client')} for {usd(b.cost ?? 0)} of ads.</>; }
  const ideas = paid.filter((r) => r.ideas).sort((a, b) => (a.cost ?? 0) / a.ideas - (b.cost ?? 0) / b.ideas);
  if (ideas.length) return <>No ad brought a client {w} yet. The cheapest ideas came from <b>{ideas[0].name}</b>, {usd(Math.round((ideas[0].cost ?? 0) / ideas[0].ideas))} each.</>;
  if (paid.length) return <>No ad brought an idea {w} yet, for {usd(paid.reduce((n, r) => n + (r.cost ?? 0), 0))} spent.</>;
  return <>No ad cost anything {w} yet.</>;
}
/** Google's count beside ours, campaign by campaign (server/adsreport.ts): how often Google showed it, the clicks and the cost, and the people this site saw. Says why they differ. */
function Beside({ days, touch }: { days: string; touch: string }) {
  const { data } = useData<Report>(`admin/adsreport?days=${days}&touch=${touch}`, 300_000), l = (data?.campaigns ?? []).filter((c) => c.visitors != null && c.views + c.clicks + c.cents + (c.visitors ?? 0) + (c.checks ?? 0) > 0);
  if (!data?.seen || !l.length) return null;
  return <div className="ch-beside"><h3>Google’s count beside ours</h3><ul>{l.map((c) => { const why = differ({ clicks: c.clicks, visitors: c.visitors ?? 0, checks: c.checks ?? 0 });
    return <li key={c.name}><b>{c.name || 'Without a campaign name'}</b><span>Google: shown {many(c.views, 'time')}, {many(c.clicks, 'click')}, {usd(c.cents)}</span><span>Here: {many(c.visitors ?? 0, 'person', 'people')}</span>{why && <small>{why}</small>}</li>; })}</ul></div>;
}
/**
 * Which ads pay off: every paid place on its own line, side by side with what came without ads, and where each stands against its plan.
 * The plan's check is counted since the place began, whatever the period above (server/channels.ts).
 */
function Compare({ d, days, touch }: { d: Data; days: string; touch: string }) {
  const tests = new Map((d.tests ?? []).map((t) => [t.key, t]));
  const rows = ADS.map((k) => d.rows.find((r) => r.key === k) ?? (tests.has(k) ? none(k, tests.get(k)!.name) : null)).filter((r): r is Row => !!r);
  const free = d.rows.filter((r) => !r.paid), sum = (l: Row[], name: string): Row => ({ ...none('', name), paid: false, ...Object.fromEntries((['visitors', 'ideas', 'calls', 'proposals', 'won', 'cents'] as const).map((k) => [k, l.reduce((n, r) => n + r[k], 0)])), cost: l.some((r) => r.cost != null) ? l.reduce((n, r) => n + (r.cost ?? 0), 0) : null });
  const line = (r: Row, foot = false) => {
    const t = tests.get(r.key), v: Record<string, string> = { cost: r.cost == null ? '–' : usd(r.cost), visitors: num(r.visitors), ideas: num(r.ideas), calls: num(r.calls), won: num(r.won), cents: r.cents ? usd(r.cents) : '–', idea: each(r.cost, r.ideas), call: each(r.cost, r.calls), client: each(r.cost, r.won) };
    return <tr key={r.key || r.name} className={`ch-row${r.cost == null ? ' free' : ''}`}>
      <th scope="row"><span className="ch-name">{r.name}</span>{t && <><small className="ch-plan">{planLine(t.plan)}{t.plan.note ? `. ${t.plan.note}` : ''}</small><span className={`ch-tone ${t.tone}`}>{t.say}</span>{(t.dms ?? 0) > 0 && <small className="ch-plan ch-dms">{t.dms} new Instagram {t.dms === 1 ? 'DM' : 'DMs'} during the campaign, without a code: some may be from the ad</small>}</>}
        {!t && r.paid && !foot && <small className="ch-plan">No plan of its own</small>}{!r.paid && !foot && <small className="ch-plan">Search, links, messages and typing the address</small>}</th>
      {CMP.map(([k, l, short]) => <td key={k} data-l={short ?? l} className={['cost', 'idea', 'call', 'client'].includes(k) ? 'ch-c' : undefined}>{v[k]}</td>)}
    </tr>;
  };
  return <Block title="Which ads pay off" className="ch-cmp">
    <p className="ch-say"><Best rows={rows} d={d} /></p>
    <table className="ch-table">
      <thead><tr><th scope="col">Place</th>{CMP.map(([k, l]) => <th key={k} scope="col">{l}</th>)}</tr></thead>
      <tbody>{rows.map((r) => line(r))}{line(sum(free, 'Without ads'))}</tbody>
      <tfoot>{line(sum(rows, 'All ads together'), true)}</tfoot>
    </table>
    <Beside days={days} touch={touch} />
    <p className="soft ch-rule">Each test stops at half its money if no idea came and fewer than 1 in 100 visitors started the form. At its end it stays only with 2 ideas at $150 or less each, or a paying client. Google: a campaign stops at $400 without an idea. These checks count since each place began, by the last ad clicked. What each campaign is planned to cost, and the free credits beside it: <a href="#costs">Costs, Ad budget</a>.</p>
  </Block>;
}

interface Week { week: string; current: boolean; places: { channel: string; name: string; cents: number; /** Sent by a script (Microsoft's, server/bing.ts), not written down. */ auto?: boolean }[] }
/** What a week of ads outside Google cost, written down by Alex for each place (server/spend.ts). Saved when a field is left. */
function Spend() {
  const [week, setWeek] = useState(''), { data } = useData<Week>(`admin/spend?week=${week}`), [fail, setFail] = useState(''), [saved, setSaved] = useState('');
  const save = async (channel: string, v: string, was: number) => {
    const amount = v.replace(/[$,\s]/g, ''); if ((amount === '' ? 0 : Math.round(Number(amount) * 100)) === was) return;
    setFail(''); setSaved(''); try { await api('admin/spend', { channel, week: data!.week, amount }); setSaved(channel); refresh(); } catch (e) { setFail((e as Error).message); }
  };
  return <Block title="What ads elsewhere cost" act={data && <div className="ch-week" role="group" aria-label="Week"><button type="button" className="ico" aria-label="Week before" onClick={() => setWeek(addDays(data.week, -7))}><Icon n="left" s={20} /></button><span>{data.current ? 'This week' : `Week of ${shortDay(data.week)}`}</span><button type="button" className="ico" aria-label="Week after" disabled={data.current} onClick={() => setWeek(addDays(data.week, 7))}><Icon n="right" s={20} /></button></div>}>
    <p className="ch-say">Google sends its own costs, YouTube’s too: they run in Google Ads. For the others, write down once a week what the week cost, from their billing page. It counts toward cost per idea, per call and per client.</p>
    {data ? <ul className="ch-spend">{data.places.map((p) => <li key={p.channel}><label htmlFor={`spend-${p.channel}`}>{p.name}</label><span className="dollars"><i aria-hidden>$</i>
      <input data-saves="" id={`spend-${p.channel}`} key={`${data.week}${p.channel}${p.auto ? 'a' : ''}`} disabled={p.auto} title={p.auto ? 'Sent by Microsoft\'s script' : undefined} defaultValue={p.auto ? '' : p.cents ? String(p.cents / 100) : ''} inputMode="decimal" placeholder="0" aria-describedby={saved === p.channel ? 'spend-saved' : undefined} onBlur={(e) => save(p.channel, e.target.value, p.cents)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} /></span>{saved === p.channel && <small id="spend-saved" role="status">Saved</small>}{p.auto && <small>Sent by its script</small>}</li>)}</ul> : <Bones n={3} h={46} />}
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
  const [days, setDays] = useState('30'), [touch, setTouch] = useState<'first' | 'last'>('first'), { data, fail, again } = useData<Data>(`admin/channels?days=${days}&touch=${touch}&tests`, 60_000), [kept, setKept] = useState<Data | null>(null);
  if (data && data !== kept) setKept(data); const d = data ?? kept;
  const head = (say: ReactNode) => <header className="head"><div><h1>Where clients come from</h1><p className="lead">{say}</p></div><div className="ch-pick"><Switch on="channels" /><Seg label="Period" value={days} items={RANGE} set={setDays} /><Seg label="Which visit counts" value={touch} items={[['first', 'First visit'], ['last', 'Last visit']] as const} set={setTouch} /></div></header>;
  if (!d) return fail ? <Trouble text={fail} again={again} /> : <Loading>{head('')}<Bones n={1} h={420} /></Loading>;
  const w = d.wrote;
  return (
    <main className="pg ch" aria-busy={!data}>
      {head(<Say d={d} />)}
      <p className="ch-touch">{touch === 'first' ? <><b>First visit:</b> each person counts for what brought them the very first time.</> : <><b>Last visit:</b> each person counts for the last way they came in before they wrote. Coming back by typing the address doesn't take that from an ad or a link.</>}</p>
      <Compare d={d} days={days} touch={touch} />
      <Block title="By channel" act={<span className="soft ch-hint">Tap a channel for its campaigns</span>}>
        {d.rows.length ? <Table d={d} /> : <p className="quiet-line">Once people visit or write, each channel shows up here with what it brought.</p>}
      </Block>
      <GoogleAds days={days} touch={touch} />
      <div className="two ch-notes">
        <div className="ch-col"><Spend /><MicrosoftAds /></div>
        <div className="ch-col"><Block title="Messages without the form">{w.all ? <>
          <p><b>{many(w.all, 'person', 'people')}</b> first wrote by email, WhatsApp or Instagram {when(d.days, d.month)}.</p>
          <ul className="ch-link"><li><b>{num(w.code + w.form)}</b><span>linked to the visit they came from{w.code ? `, ${num(w.code)} by the code in the link they tapped on the site` : ''}{w.form ? `, ${num(w.form)} because they sent the form too` : ''}.</span></li>
            <li><b>{num(w.none)}</b><span>couldn't be linked, so they count under the way they wrote. They didn't tap a link on the site, or they deleted its code. Nothing is guessed.</span></li></ul></> : <p className="quiet-line">Nobody wrote by email, WhatsApp or Instagram first {when(d.days, d.month)}. When they do, a code in the site's links ties the message to the visit it came from.</p>}
        </Block>
        <Block title="How it counts"><ul className="ch-how">
          <li>People count in the period in which they first wrote. Calls, proposals, clients and money are everything that came of them since.</li>
          <li><b>Calls:</b> a call with them in your calendar. <b>Clients:</b> people you moved to Client. <b>Received:</b> what they paid, without sales tax and refunds.</li>
          <li><b>Ad cost:</b> Google sends its own, and YouTube’s campaigns in Google Ads count as YouTube ads. The others are the weeks you write down here, spread evenly over their days. A dash means no cost is known.</li>
          <li><b>Each place apart:</b> Microsoft’s click number (msclkid) is Microsoft Ads, Reddit’s (rdt_cid) Reddit ads, and utm_source=youtube YouTube ads, even with Google’s click number.</li>
        </ul></Block></div>
      </div>
    </main>
  );
}
