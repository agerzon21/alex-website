import { useEffect, useState, type FormEvent } from 'react';
import { api } from './api';

type Any = any;
const usd = (c: number) => (c / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 });
const shift = (m: string, by: number) => { const [y, n] = m.split('-').map(Number), d = new Date(y, n - 1 + by, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const name = (m: string) => new Date(`${m}-15T12:00`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
const OFTEN: Record<string, string> = { month: 'every month', year: 'every year' };

export default function Money() {
  const [m, setM] = useState(''), [d, setD] = useState<Any>(null), [fail, setFail] = useState(''), [f, setF] = useState({ kind: 'out', label: '', amount: '', repeats: 'month' });
  const load = () => api(`admin/money${m ? `?month=${m}` : ''}`).then((x) => { setD(x); setFail(''); }, (e) => setFail(e.message));
  useEffect(() => { load(); }, [m]); // eslint-disable-line
  const add = async (e: FormEvent) => { e.preventDefault(); try { await api('admin/money', f); setF({ ...f, label: '', amount: '' }); load(); } catch (x) { setFail((x as Error).message); } };
  if (!d) return <main className="page"><p className={fail ? 'warn' : 'soft'}>{fail || 'Loading…'}</p></main>;
  const left = d.in - d.out, list = (rows: Any[], none: string) => rows.length ? <ul className="lines">{rows.map((r, i) => <li key={r.id ?? `a${i}`}><span>{r.label}{(OFTEN[r.repeats] || r.auto) && <small>{r.auto ? 'counted automatically' : OFTEN[r.repeats]}</small>}</span><b>{usd(r.cents)}</b>{r.id ? <button className="link" onClick={() => { if (r.repeats === 'once' || confirm(`Stop "${r.label}" from now on? Past months stay as they were.`)) api(`admin/money/${r.id}`, r.repeats === 'once' ? { remove: true } : { stop: true }).then(load); }}>{r.repeats === 'once' ? 'Remove' : 'Stop'}</button> : <i />}</li>)}</ul> : <p className="soft">{none}</p>;
  return (
    <main className="page">
      <div className="head"><h1>Money</h1><div className="range"><button onClick={() => setM(shift(d.month, -1))} aria-label="Month before">‹</button><span>{name(d.month)}</span><button onClick={() => setM(shift(d.month, 1))} aria-label="Month after">›</button></div></div>
      <p className="say">{d.in || d.out ? <>You made <b>{usd(d.in)}</b> and spent <b>{usd(d.out)}</b>. {left >= 0 ? <>That leaves <b>{usd(left)}</b>.</> : <>You are <b className="minus">{usd(-left)} short</b> so far.</>}{d.every > 0 && <> {usd(d.every)} of it comes in every month by itself.</>}</> : 'Nothing written down for this month yet. Clients you mark as "Client", Google Ads and the assistant count themselves. Add your tools once, below.'}</p>
      {fail && <p className="warn">{fail}</p>}
      <div className="two"><section><h2>In <em>{usd(d.in)}</em></h2>{list(d.income, 'Set someone to "Client" in the inbox, with a price, and it shows up here.')}</section><section><h2>Out <em>{usd(d.out)}</em></h2>{list(d.costs, 'No costs yet.')}</section></div>
      <form className="addline" onSubmit={add}><h2>Add something</h2><div>
        <select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })} aria-label="In or out"><option value="out">I paid</option><option value="in">I received</option></select>
        <input value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} inputMode="decimal" placeholder="$" aria-label="Amount in dollars" required /><input value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} placeholder="For what?" aria-label="For what" required />
        <select value={f.repeats} onChange={(e) => setF({ ...f, repeats: e.target.value })} aria-label="How often"><option value="month">Every month</option><option value="once">Once</option><option value="year">Every year</option></select><button>Add</button></div></form>
    </main>
  );
}
