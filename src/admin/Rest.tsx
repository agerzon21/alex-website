import { useEffect, useState, type FormEvent } from 'react';
import { ago, api, money, STAGES } from './api';

type Any = any;
const useLoad = (path: string) => { const [d, setD] = useState<Any>(null), [fail, setFail] = useState(''), load = () => api(path).then((x) => { setD(x); setFail(''); }, (e) => setFail(e.message)); useEffect(() => { load(); }, [path]); return { d, fail, load }; }; // eslint-disable-line

export function Clients() {
  const { d, fail, load } = useLoad('admin/people');
  if (!d) return <main className="page"><p className={fail ? 'warn' : 'soft'}>{fail || 'Loading…'}</p></main>;
  const won = d.people.filter((p: Any) => p.stage === 'won'), sum = (l: Any[], k: string) => l.reduce((a, p) => a + p[k], 0);
  return (
    <main className="page">
      <h1>Clients</h1>
      <p className="say">{won.length ? <>You earn <b>{money(sum(won, 'monthly'))} every month</b> from {won.length} {won.length === 1 ? 'client' : 'clients'}, plus {money(sum(won, 'one_time'))} in projects so far.</> : 'No clients yet. When someone says yes, set them to "Client" and add what they pay. Your monthly income adds up here.'}</p>
      {STAGES.map(([k, l]) => { const list = d.people.filter((p: Any) => p.stage === k); return list.length > 0 && (
        <section key={k} className="group"><h2>{l} <span>{list.length}</span></h2><ul className="rows">{list.map((p: Any) => (
          <li key={p.id}><a href={p.thread ? `/admin#${p.thread}` : undefined}><b>{p.name || p.email}</b><span>{p.name ? p.email : ''}</span></a><span className="soft">{p.source ? `From ${p.source}` : ''}</span><span className="sum">{p.one_time > 0 && money(p.one_time)}{p.one_time > 0 && p.monthly > 0 && ' + '}{p.monthly > 0 && `${money(p.monthly)} a month`}</span>
            <select value={p.stage} aria-label={`Stage for ${p.name || p.email}`} onChange={(e) => api(`admin/people/${p.id}`, { stage: e.target.value }).then(load)}>{STAGES.map(([s, t]) => <option key={s} value={s}>{t}</option>)}</select></li>
        ))}</ul></section>); })}
    </main>
  );
}

const SECTION: Record<string, string> = { stage: 'the projects at the top', about: 'your photo and the phone', proof: 'what you can build', pricing: 'the prices', start: 'the idea form', experience: 'your experience', foot: 'the very bottom' };
const RANGE: [number, string][] = [[1, 'Today'], [7, '7 days'], [30, '30 days'], [90, '90 days']];
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '–');
const span = (s: number) => (s < 60 ? `${s} sec` : `${Math.floor(s / 60)} min ${s % 60} sec`);

export function Visitors() {
  const [days, setDays] = useState(7), { d, fail } = useLoad(`admin/stats?days=${days}`), [tip, setTip] = useState<number | null>(null), [table, setTable] = useState(false);
  if (!d) return <main className="page"><p className={fail ? 'warn' : 'soft'}>{fail || 'Loading…'}</p></main>;
  const { now, was, steps, daily } = d, order = ['stage', 'about', 'proof', 'pricing', 'start'], most = Math.max(1, ...daily.map((x: Any) => x.people)), label = RANGE.find(([n]) => n === days)![1].toLowerCase();
  const left = Object.keys(SECTION).map((k) => [k, steps[`left_${k}`]] as [string, number]).sort((a, b) => b[1] - a[1])[0];
  const funnel = [...order.map((k) => [k === 'stage' ? 'Opened the site' : `Saw ${SECTION[k]}`, k === 'stage' ? steps.all : steps[k]] as [string, number]), ['Started typing', now.started], ['Sent their idea', now.leads]] as [string, number][];
  const change = (a: number, b: number) => (!b ? null : a === b ? 'same as before' : `${Math.abs(Math.round(((a - b) / b) * 100))}% ${a > b ? 'more' : 'fewer'} than before`);
  const day = (s: string) => new Date(`${s}T12:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return (
    <main className="page">
      <div className="head"><h1>Visitors</h1><div className="range" role="group" aria-label="Period">{RANGE.map(([n, l]) => <button key={n} aria-pressed={n === days} onClick={() => setDays(n)}>{l}</button>)}</div></div>
      <p className="say">{now.visits === 0 ? `Nobody has visited ${days === 1 ? 'today' : `in the last ${label}`} yet.` : <><b>{now.people} {now.people === 1 ? 'person' : 'people'}</b> visited and <b>{now.leads} sent an idea</b>{now.people > 0 && now.leads > 0 ? ` (${pct(now.leads, now.people)})` : ''}. {left[1] > 0 && <>Most who left without writing stopped at <b>{SECTION[left[0]]}</b> ({left[1]} of {now.visits - now.leads}).</>}</>}</p>
      <dl className="tiles">{([['People', now.people, change(now.people, was.people)], ['Came back', now.came_back, `${pct(now.came_back, now.people)} of people`], ['Sent an idea', now.leads, change(now.leads, was.leads)], ['Typical visit', span(now.seconds), 'half stay longer']] as [string, string | number, string | null][]).map(([k, v, s]) => <div key={k}><dt>{k}</dt><dd>{v}</dd><span>{s ?? 'nothing to compare yet'}</span></div>)}</dl>
      <section className="adsbox"><h2>Google Ads</h2>{d.ads.rows.length ? (() => { const s = d.ads.rows.reduce((a: Any, r: Any) => ({ cents: a.cents + r.cents, clicks: a.clicks + r.clicks, ideas: a.ideas + r.ideas }), { cents: 0, clicks: 0, ideas: 0 }), $ = (c: number) => `$${(c / 100).toFixed(c < 1000 ? 2 : 0)}`; return <>
        <p className="adsay">You spent <b>{$(s.cents)}</b>. {s.clicks} people clicked, at {$(s.cents / Math.max(1, s.clicks))} each, and <b>{s.ideas} sent an idea</b>{s.ideas > 0 && <>. That is <b>{$(s.cents / s.ideas)} per idea</b></>}.</p>
        <div className="scroll"><table><thead><tr><th>Campaign</th><th>Spent</th><th>Clicks</th><th>Ideas</th><th>Cost of one idea</th></tr></thead><tbody>{d.ads.rows.map((r: Any) => <tr key={r.campaign}><td>{r.campaign}</td><td className="r">{$(r.cents)}</td><td>{r.clicks}</td><td>{r.ideas}</td><td>{r.ideas ? $(r.cents / r.ideas) : 'none yet'}</td></tr>)}</tbody></table></div>
        {d.ads.words.length > 0 && <details><summary>What they typed into Google</summary><ul className="plainlist words">{d.ads.words.map((w: Any) => <li key={w.words}><span>{w.words}</span><b>{w.clicks} {w.clicks === 1 ? 'click' : 'clicks'}, {$(w.cents)}</b></li>)}</ul></details>}</>; })() : <p className="soft">{d.ads.seen ? 'No ads ran in this period.' : 'Your ad numbers appear here once Google Ads is connected: what you spent, who clicked, and what one idea costs you.'}</p>}</section>
      <section><div className="head"><h2>People per day</h2><button className="link" onClick={() => setTable(!table)}>{table ? 'Show the chart' : 'Show as a table'}</button></div>
        {table ? <table><thead><tr><th>Day</th><th>People</th><th>Ideas</th></tr></thead><tbody>{[...daily].reverse().map((x: Any) => <tr key={x.day}><td>{day(x.day)}</td><td>{x.people}</td><td>{x.leads}</td></tr>)}</tbody></table>
          : <div className="days" onPointerLeave={() => setTip(null)}>{daily.map((x: Any, i: number) => <button key={x.day} className="day" aria-label={`${day(x.day)}: ${x.people} people, ${x.leads} ideas`} onPointerEnter={() => setTip(i)} onFocus={() => setTip(i)} onBlur={() => setTip(null)}><i style={{ height: `${(x.people / most) * 100}%` }} />{tip === i && <span className="tip" style={{ [i > daily.length / 2 ? 'right' : 'left']: 0 }}><b>{x.people} {x.people === 1 ? 'person' : 'people'}</b>{x.leads} {x.leads === 1 ? 'idea' : 'ideas'}<br />{day(x.day)}</span>}</button>)}</div>}
        {!table && <p className="ends"><span>{day(daily[0].day)}</span><span>Most: {most}</span><span>Today so far</span></p>}
      </section>
      <section><h2>How far people get</h2><ol className="funnel">{funnel.map(([l, n], i) => { const lost = i ? funnel[i - 1][1] - n : 0; return <li key={l}><span>{l}</span><i><b style={{ width: `${steps.all ? (n / steps.all) * 100 : 0}%` }} /></i><em>{n}</em><small>{lost > 0 ? `${lost} stopped before this` : ''}</small></li>; })}</ol></section>
      <section><h2>Where they come from</h2>{d.sources.length ? <div className="scroll"><table><thead><tr><th>Source</th><th>Campaign</th><th>People</th><th>Came back</th><th>Started typing</th><th>Ideas</th><th>Rate</th></tr></thead><tbody>{d.sources.map((s: Any) => <tr key={s.source + s.campaign}><td>{s.source}{s.ad ? ' (ad)' : ''}</td><td>{s.campaign ?? '–'}</td><td>{s.people}</td><td>{s.came_back}</td><td>{s.started}</td><td>{s.leads}</td><td>{pct(s.leads, s.people)}</td></tr>)}</tbody></table></div> : <p className="soft">This fills in with the first visits. Ads show up with their campaign name.</p>}</section>
      <div className="two"><section><h2>Projects they opened</h2>{d.projects.length ? <ul className="plainlist">{d.projects.map((p: Any) => <li key={p.id}><span>{p.id}</span><b>{p.visits}</b></li>)}</ul> : <p className="soft">None yet.</p>}</section>
        <section><h2>Their screens</h2>{d.devices.length ? <ul className="plainlist">{d.devices.map((p: Any) => <li key={p.device}><span>{p.device}</span><b>{pct(p.visits, now.visits)}</b></li>)}</ul> : <p className="soft">None yet.</p>}</section></div>
    </main>
  );
}

const KIND: Record<string, string> = { fact: 'Facts', rule: 'Rules', style: 'How you write' };
export function Assistant({ signOut }: { signOut: () => void }) {
  const { d, fail, load } = useLoad('admin/knowledge'), [text, setText] = useState(''), [kind, setKind] = useState('fact');
  if (!d) return <main className="page"><p className={fail ? 'warn' : 'soft'}>{fail || 'Loading…'}</p></main>;
  const set = (id: number, b: Any) => api(`admin/knowledge/${id}`, b).then(load), add = (e: FormEvent) => { e.preventDefault(); if (text.trim()) api('admin/knowledge', { kind, text }).then(() => { setText(''); load(); }); };
  const waiting = d.items.filter((i: Any) => i.status === 'proposed'), s = d.score;
  return (
    <main className="page">
      <h1>Assistant</h1>
      <p className="say">{s.sent ? <>You sent <b>{s.sent} of its drafts</b>. Lately you kept <b>{Math.round((s.lately ?? 0) * 100)}%</b> of what it wrote{s.sent > 10 ? `, against ${Math.round(s.kept * 100)}% overall` : ''}. Higher means it sounds more like you.</> : 'Every time you edit a draft and send it, the assistant compares the two and keeps what it learned here. You can remove anything.'}</p>
      {waiting.length > 0 && <section className="waiting"><h2>Is this true?</h2><ul className="lessons">{waiting.map((i: Any) => <li key={i.id}><span>{i.text}</span><button onClick={() => set(i.id, { status: 'active' })}>Yes, use it</button><button onClick={() => set(i.id, { status: 'off' })}>No</button></li>)}</ul></section>}
      <form className="teach" onSubmit={add}><label htmlFor="teach">Teach it something</label><div><select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Kind"><option value="fact">A fact</option><option value="rule">A rule</option><option value="style">How I write</option></select><input id="teach" value={text} onChange={(e) => setText(e.target.value)} placeholder="I answer within one day" /><button disabled={!text.trim()}>Add</button></div></form>
      {Object.entries(KIND).map(([k, l]) => { const list = d.items.filter((i: Any) => i.kind === k && i.status === 'active'); return <section key={k}><h2>{l}</h2><ul className="lessons">{list.map((i: Any) => <li key={i.id}><span>{i.text}{i.learned && <small>Learned {ago(i.created_at)} ago</small>}</span><button onClick={() => set(i.id, { status: 'off' })}>Remove</button></li>)}{list.length === 0 && <li className="soft">Nothing yet.</li>}</ul>{k === 'fact' && <details><summary>What it already knows from your site ({d.site.length})</summary><ul className="lessons">{d.site.map((x: string) => <li key={x}><span>{x}</span></li>)}</ul></details>}</section>; })}
      <button className="link" onClick={signOut}>Sign out on this device</button>
    </main>
  );
}
