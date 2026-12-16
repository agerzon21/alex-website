import { useState, type FormEvent } from 'react';
import { ago, api } from './api';
import { Known } from './Helper';
import { note, oops, refresh, useData } from './store';
import { shortDay } from './time';
import { Block, Bones, Icon, Loading, Seg, Trouble } from './ui';
import { Everything } from './Watch';

type Any = any;
const SECTION: Record<string, string> = { stage: 'the projects at the top', about: 'your photo and the phone', proof: 'what you can build', pricing: 'the prices', start: 'the idea form', experience: 'your experience', foot: 'the very bottom' };
const RANGE: [number, string][] = [[1, 'Today'], [7, '7 days'], [30, '30 days'], [90, '90 days']];
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '–');
const span = (s: number) => (s < 60 ? `${s} sec` : `${Math.floor(s / 60)} min ${s % 60} sec`);

export function Visitors() {
  const [days, setDays] = useState(7), { data, fail, again } = useData<Any>(`admin/stats?days=${days}`), [kept, setKept] = useState<Any>(null), [tip, setTip] = useState<number | null>(null), [table, setTable] = useState(false);
  if (data && data !== kept) setKept(data); const d = data ?? kept;
  if (!d) return fail ? <Trouble text={fail} again={again} /> : <Loading><header className="head"><h1>Visitors</h1></header><Bones n={1} h={120} /><Bones n={1} h={240} /></Loading>;
  const { now, was, steps, daily } = d, order = ['stage', 'about', 'proof', 'pricing', 'start'], most = Math.max(1, ...daily.map((x: Any) => x.people)), label = RANGE.find(([n]) => n === days)![1].toLowerCase();
  const left = Object.keys(SECTION).map((k) => [k, steps[`left_${k}`]] as [string, number]).sort((a, b) => b[1] - a[1])[0];
  const funnel = [...order.map((k) => [k === 'stage' ? 'Opened the site' : `Saw ${SECTION[k]}`, k === 'stage' ? steps.all : steps[k]] as [string, number]), ['Started typing', now.started], ['Sent their idea', now.leads]] as [string, number][];
  const change = (a: number, b: number) => (!b ? null : a === b ? 'same as before' : `${Math.abs(Math.round(((a - b) / b) * 100))}% ${a > b ? 'more' : 'fewer'} than before`);
  const day = shortDay;
  return (
    <main className="pg" aria-busy={!data}>
      <header className="head"><div><h1>Visitors</h1><p className="lead">{now.visits === 0 ? `Nobody has visited ${days === 1 ? 'today' : `in the last ${label}`} yet.` : <><b>{now.people} {now.people === 1 ? 'person' : 'people'}</b> visited and <b>{now.leads} sent an idea</b>{now.people > 0 && now.leads > 0 ? ` (${pct(now.leads, now.people)})` : ''}. {left[1] > 0 && <>Most who left without writing stopped at <b>{SECTION[left[0]]}</b> ({left[1]} of {now.visits - now.leads}).</>}</>}</p></div>
        <Seg label="Period" value={String(days)} items={RANGE.map(([n, l]) => [String(n), l] as const)} set={(n) => { setTip(null); setDays(Number(n)); }} /></header>
      <dl className="tiles">{([['People', now.people, change(now.people, was.people)], ['Came back', now.came_back, `${pct(now.came_back, now.people)} of people`], ['Sent an idea', now.leads, change(now.leads, was.leads)], ['Typical visit', span(now.seconds), 'half stay longer']] as [string, string | number, string | null][]).map(([k, v, s]) => <div key={k}><dt>{k}</dt><dd>{v}</dd><dd className="sub">{s ?? 'nothing to compare yet'}</dd></div>)}</dl>
      <Block title="Google Ads" className="adsbox">{d.ads.rows.length ? (() => { const s = d.ads.rows.reduce((a: Any, r: Any) => ({ cents: a.cents + r.cents, clicks: a.clicks + r.clicks, ideas: a.ideas + r.ideas }), { cents: 0, clicks: 0, ideas: 0 }), $ = (c: number) => `$${(c / 100).toFixed(c < 1000 ? 2 : 0)}`; return <>
        <p className="adsay">You spent <b>{$(s.cents)}</b>. {s.clicks} people clicked, at {$(s.cents / Math.max(1, s.clicks))} each, and <b>{s.ideas} sent an idea</b>{s.ideas > 0 && <>. That is <b>{$(s.cents / s.ideas)} per idea</b></>}.</p>
        <div className="scroll" tabIndex={0} role="region" aria-label="Campaigns"><table><thead><tr><th>Campaign</th><th>Spent</th><th>Clicks</th><th>Ideas</th><th>Cost of one idea</th></tr></thead><tbody>{d.ads.rows.map((r: Any) => <tr key={r.campaign}><td>{r.campaign}</td><td className="r">{$(r.cents)}</td><td>{r.clicks}</td><td>{r.ideas}</td><td>{r.ideas ? $(r.cents / r.ideas) : 'none yet'}</td></tr>)}</tbody></table></div>
        {d.ads.words.length > 0 && <details><summary>What they typed into Google</summary><ul className="plainlist words">{d.ads.words.map((w: Any) => <li key={w.words}><span>{w.words}</span><b>{w.clicks} {w.clicks === 1 ? 'click' : 'clicks'}, {$(w.cents)}</b></li>)}</ul></details>}</>; })() : <p className="quiet-line">{d.ads.seen ? 'No ads ran in this period.' : 'Your ad numbers appear here once Google Ads is connected: what you spent, who clicked, and what one idea costs you.'}</p>}</Block>
      <div className="two"><Block title="People per day" act={<button className="txt" onClick={() => setTable(!table)}>{table ? 'Show the chart' : 'Show as a table'}</button>}>
        {table ? <table><thead><tr><th>Day</th><th>People</th><th>Ideas</th></tr></thead><tbody>{[...daily].reverse().map((x: Any) => <tr key={x.day}><td>{day(x.day)}</td><td>{x.people}</td><td>{x.leads}</td></tr>)}</tbody></table>
          : <div className="days" onPointerLeave={() => setTip(null)}>{daily.map((x: Any, i: number) => <button key={x.day} className="day" aria-label={`${day(x.day)}: ${x.people} people, ${x.leads} ideas`} onPointerEnter={() => setTip(i)} onFocus={() => setTip(i)} onBlur={() => setTip(null)}><i style={{ height: `${(x.people / most) * 100}%` }} />{tip === i && <span className="tip" style={{ [i > daily.length / 2 ? 'right' : 'left']: 0 }}><b>{x.people} {x.people === 1 ? 'person' : 'people'}</b>{x.leads} {x.leads === 1 ? 'idea' : 'ideas'}<br />{day(x.day)}</span>}</button>)}</div>}
        {!table && <p className="ends"><span>{day(daily[0].day)}</span><span>Most: {most}</span><span>Today so far</span></p>}
      </Block>
      <Block title="How far people get"><ol className="funnel">{funnel.map(([l, n], i) => { const lost = i ? funnel[i - 1][1] - n : 0; return <li key={l}><span>{l}</span><i><b style={{ width: `${steps.all ? (n / steps.all) * 100 : 0}%` }} /></i><em>{n}</em><small>{lost > 0 ? `${lost} stopped before this` : ''}</small></li>; })}</ol></Block></div>
      <Block title="Where they come from">{d.sources.length ? <div className="scroll sources" tabIndex={0} role="region" aria-label="Sources"><table><thead><tr><th>Source</th><th>Campaign</th><th>People</th><th>Came back</th><th>Started typing</th><th>Ideas</th><th>Rate</th></tr></thead><tbody>{d.sources.map((s: Any) => <tr key={s.source + s.campaign}><td>{s.source}{s.ad ? ' (ad)' : ''}</td><td>{s.campaign ?? '–'}</td><td>{s.people}</td><td>{s.came_back}</td><td>{s.started}</td><td>{s.leads}</td><td>{pct(s.leads, s.people)}</td></tr>)}</tbody></table></div> : <p className="quiet-line">This fills in with the first visits. Ads show up with their campaign name.</p>}</Block>
      <div className="two"><Block title="Projects they opened">{d.projects.length ? <ul className="plainlist">{d.projects.map((p: Any) => <li key={p.id}><span>{PRODUCT[p.id] ?? p.id}</span><b>{p.visits}</b></li>)}</ul> : <p className="quiet-line">None yet.</p>}</Block>
        <Block title="Their screens">{d.devices.length ? <ul className="plainlist">{d.devices.map((p: Any) => <li key={p.device}><span>{p.device}</span><b>{pct(p.visits, now.visits)}</b></li>)}</ul> : <p className="quiet-line">None yet.</p>}</Block></div>
    </main>
  );
}

const PRODUCT: Record<string, string> = { spysocial: 'SpySocial', vero: 'Vero Photography', wellinhaled: 'Well Inhaled', whathelped: 'What Helped', grumpyshib: 'GrumpyShib', duotrackr: 'DuoTrackr', neptolab: 'NeptoLab' };

const KIND: Record<string, string> = { fact: 'Facts', rule: 'Rules', style: 'How you write' };
export function Assistant({ signOut }: { signOut: () => void }) {
  const { data: d, fail, again } = useData<Any>('admin/knowledge'), [text, setText] = useState(''), [kind, setKind] = useState('fact');
  if (!d) return fail ? <Trouble text={fail} again={again} /> : <Loading><header className="head"><h1>Assistant</h1></header><Bones n={4} h={64} /></Loading>;
  const set = (i: Any, status: string, said: string) => api(`admin/knowledge/${i.id}`, { status }).then(() => { note(said, i.status === 'active' ? { undo: () => { api(`admin/knowledge/${i.id}`, { status: 'active' }).then(refresh, oops); } } : {}); refresh(); }, oops);
  const add = (e: FormEvent) => { e.preventDefault(); if (text.trim()) api('admin/knowledge', { kind, text }).then(() => { setText(''); note('It knows that now'); refresh(); }, oops); };
  const waiting = d.items.filter((i: Any) => i.status === 'proposed'), s = d.score;
  return (
    <main className="pg">
      <header className="head"><div><h1>Assistant</h1><p className="lead">{s.sent ? <>You sent <b>{s.sent} of its drafts</b>. Lately you kept <b>{Math.round((s.lately ?? 0) * 100)}%</b> of what it wrote{s.sent > 10 ? `, against ${Math.round(s.kept * 100)}% overall` : ''}. Higher means it sounds more like you.</> : 'When you edit a draft and send it, the assistant compares the two and suggests what to remember. It only uses what you said yes to.'}</p></div></header>
      {waiting.length > 0 && <Block title="Should it remember this?" count={waiting.length} className="asking"><ul className="rowlist">{waiting.map((i: Any) => <li key={i.id}><div><span><b>{i.text}</b></span><button className="btn small" onClick={() => set(i, 'off', 'Left out')}>No</button><button className="btn small solid" onClick={() => set(i, 'active', 'It will use that')}>Yes, use it</button></div></li>)}</ul></Block>}
      <Block title="Teach it something"><p className="quiet-line">This counts for everybody: every client's assistant reads it. What belongs to one client is on their own page.</p><form className="teachline" onSubmit={add}><Seg label="Kind" value={kind} items={[['fact', 'A fact'], ['rule', 'A rule'], ['style', 'How I write']]} set={setKind} /><input value={text} onChange={(e) => setText(e.target.value)} placeholder={kind === 'fact' ? 'I answer within one day' : kind === 'rule' ? 'Never promise a date' : 'Short sentences, no exclamation marks'} aria-label="What it should know" /><button className="go" disabled={!text.trim()}>Add</button></form></Block>
      <div className="day3 thirds">{Object.entries(KIND).map(([k, l]) => { const list = d.items.filter((i: Any) => i.kind === k && i.status === 'active'); return <Block key={k} title={l} count={list.length}>{list.length ? <Known items={list.map((i: Any) => ({ id: i.id, text: i.text, small: i.learned ? `Learned ${ago(i.created_at) === 'now' ? 'just now' : ago(i.created_at)}` : undefined }))} save={(id, text) => api(`admin/knowledge/${id}`, { text }).then(() => { note('Corrected'); refresh(); }, oops)} remove={(id) => set(list.find((i: Any) => i.id === id), 'off', 'Removed')} /> : <p className="quiet-line">Nothing yet.</p>}{k === 'fact' && <details><summary>What it already knows from your site ({d.site.length})</summary><ul className="plainlist words">{d.site.map((x: string) => <li key={x}><span>{x}</span></li>)}</ul></details>}</Block>; })}</div>
      <Everything />
      <button className="btn signout" onClick={signOut}><Icon n="exit" s={18} />Sign out on this device</button>
    </main>
  );
}
