import { useState, type FormEvent } from 'react';
import Papers from './Agreement';
import { api } from './api';
import { later, note, oops, refresh, useData } from './store';
import { addMonths, monthName } from './time';
import { Block, Bones, Field, Icon, Loading, Seg, Trouble } from './ui';

type Any = any;
const usd = (c: number) => (c / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 });
const OFTEN: Record<string, string> = { month: 'Every month', year: 'Every year' };

export default function Money() {
  const [m, setM] = useState(''), { data: d, fail, again } = useData<Any>(`admin/money${m ? `?month=${m}` : ''}`), [kept, setKept] = useState<Any>(null), [gone, setGone] = useState<number[]>([]);
  const [f, setF] = useState({ kind: 'out', label: '', amount: '', repeats: 'month' });
  const v = d ?? kept; if (d && d !== kept) setKept(d);
  if (!v) return fail ? <Trouble text={fail} again={again} /> : <Loading><header className="head"><h1>Money</h1></header><div className="two"><Bones n={4} h={56} /><Bones n={4} h={56} /></div></Loading>;
  const add = async (e: FormEvent) => { e.preventDefault(); try { await api('admin/money', { ...f, amount: f.amount.replace(/[$,\s]/g, '') }); note(`${f.label} is added`); setF({ ...f, label: '', amount: '' }); refresh(); } catch (x) { oops(x); } };
  const end = (r: Any) => { const once = r.repeats === 'once'; setGone((g) => [...g, r.id]); later(once ? `${r.label} is removed` : `${r.label} stops. Past months stay as they were.`, () => { api(`admin/money/${r.id}`, once ? { remove: true } : { stop: true }).then(() => { refresh(); }, oops).finally(() => setGone((g) => (once ? g : g.filter((x) => x !== r.id)))); }, () => setGone((g) => g.filter((x) => x !== r.id))); };
  const sum = (l: Any[]) => l.reduce((t, r) => t + Number(r.cents), 0), income = v.income.filter((r: Any) => !gone.includes(r.id)), costs = v.costs.filter((r: Any) => !gone.includes(r.id)), made = sum(income), spent = sum(costs), left = made - spent;
  const list = (rows: Any[], none: string) => rows.length ? <ul className="rowlist">{rows.map((r, i) => <li key={r.id ?? `a${i}`}><div><span><b>{r.label}</b>{(r.note || OFTEN[r.repeats] || r.auto) && <small>{r.note ?? (r.auto ? 'Counted automatically' : OFTEN[r.repeats])}</small>}</span><em>{usd(r.cents)}</em>{r.id ? <button className="btn small" onClick={() => end(r)}>{r.repeats === 'once' ? 'Remove' : 'Stop'}</button> : <i className="gap" />}</div></li>)}</ul> : <p className="quiet-line">{none}</p>;
  return (
    <main className="pg">
      <header className="head"><div><h1>Money</h1><p className="lead">{made || spent ? <>You made <b>{usd(made)}</b> and spent <b>{usd(spent)}</b>. {left >= 0 ? <>That leaves <b>{usd(left)}</b>.</> : <>You are <b className="late">{usd(-left)} short</b> so far.</>}{v.every > 0 && <> {usd(v.every)} comes in every month by itself.</>}</> : 'Nothing written down for this month yet. Clients, Google Ads and the assistant count themselves. Add your tools once, below.'}</p></div>
        <div className="stepper"><button className="ico" onClick={() => setM(addMonths(`${v.month}-01`, -1).slice(0, 7))} aria-label="Month before"><Icon n="left" /></button><b aria-live="polite">{monthName(`${v.month}-01`)}</b><button className="ico" onClick={() => setM(addMonths(`${v.month}-01`, 1).slice(0, 7))} aria-label="Month after"><Icon n="right" /></button></div></header>
      <div className="two"><Block title="In" act={<em className="sum">{usd(made)}</em>}>{list(income, 'Move somebody to Client, with a price, and it shows up here.')}</Block><Block title="Out" act={<em className="sum">{usd(spent)}</em>}>{list(costs, 'No costs yet.')}</Block></div>
      <Block title="Add something"><form className="form line" onSubmit={add}>
        <Field label="Which way?" group><Seg className="full" label="Which way?" value={f.kind} items={[['out', 'I paid'], ['in', 'I received']]} set={(kind) => setF({ ...f, kind })} /></Field>
        <Field label="Amount"><span className="dollars"><i aria-hidden>$</i><input value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} inputMode="decimal" placeholder="0" required /></span></Field>
        <Field label="For what?"><input value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} required autoComplete="off" /></Field>
        <Field label="How often?" group><Seg className="full" label="How often?" value={f.repeats} items={[['month', 'Monthly'], ['year', 'Yearly'], ['once', 'Once']]} set={(repeats) => setF({ ...f, repeats })} /></Field>
        <button className="go">Add</button></form></Block>
      <Papers />
    </main>
  );
}
