import { useRef, useState, type FormEvent } from 'react';
import Papers from './Agreement';
import Deadlines from './Deadlines';
import { api } from './api';
import { later, note, oops, refresh, useData } from './store';
import { OwedBlock } from './Owed';
import SpendMake from './SpendMake';
import { addMonths, monthName, shortDay, today } from './time';
import { Block, Bones, Field, Icon, Loading, Seg, Trouble } from './ui';

type Any = any;
const usd = (c: number) => (c / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 });
const OFTEN: Record<string, string> = { month: 'Every month', year: 'Every year' }, CARD_FEES = 'Card fees (Stripe)';
/** What a studio like this one usually pays for. Only names: the amounts are Alex's. */
const USUAL: [string, 'month' | 'year'][] = [['Vercel hosting', 'month'], ['Neon database', 'month'], ['Resend emails', 'month'], ['gerz.dev address', 'year'], ['Claude', 'month'], ['Apple developer account', 'year']];

export default function Money() {
  const [m, setM] = useState(''), { data: d, fail, again } = useData<Any>(`admin/money${m ? `?month=${m}` : ''}`), [kept, setKept] = useState<Any>(null), [gone, setGone] = useState<number[]>([]), [ended, setEnded] = useState<number[]>([]);
  const [f, setF] = useState({ kind: 'out', label: '', amount: '', repeats: 'month' }), amount = useRef<HTMLInputElement>(null);
  const v = d ?? kept; if (d && d !== kept) setKept(d);
  if (!v) return fail ? <Trouble text={fail} again={again} /> : <Loading><header className="head"><h1>Money</h1></header><div className="two"><Bones n={4} h={56} /><Bones n={4} h={56} /></div></Loading>;
  const add = async (e: FormEvent) => { e.preventDefault(); try { await api('admin/money', { ...f, amount: f.amount.replace(/[$,\s]/g, '') }); note(`${f.label} is added`); setF({ ...f, label: '', amount: '' }); refresh(); } catch (x) { oops(x); } };
  // A stopped line still counts in the month it was paid for. Then it can be removed, for example after a typing mistake.
  const end = (r: Any) => { const stop = r.repeats !== 'once' && !over(r), set = stop ? setEnded : setGone, back = () => set((g) => g.filter((x) => x !== r.id)); set((g) => [...g, r.id]); later(stop ? `${r.label} stops. What you paid stays written down.` : `${r.label} is removed${r.repeats === 'once' ? '' : ', from past months too'}`, () => api(`admin/money/${r.id}`, stop ? { stop: true } : { remove: true }).then(refresh, (x) => { back(); oops(x); }), back); };
  // In counts what was paid, as Spend vs make does. A price agreed with a client and not marked paid stands apart under it, in no sum (server/money.ts).
  const sum = (l: Any[]) => l.reduce((t, r) => t + Number(r.cents), 0), income = v.income.filter((r: Any) => !gone.includes(r.id) && !r.agreed), agreed = v.income.filter((r: Any) => r.agreed), costs = v.costs.filter((r: Any) => !gone.includes(r.id)), over = (r: Any) => (r.ends && !(r.until > today())) || ended.includes(r.id), came = sum(income), spent = sum(costs), made = came - spent, fees = costs.find((r: Any) => r.auto && r.label === CARD_FEES);
  // They count themselves. Shown without any cost too, so it is clear that nothing is forgotten. Card fees only once cards are set up. Google Ads says "Not connected yet" until its script sent something, as under Every cost source.
  const counted = ['Google Ads', ...(v.cards ? [CARD_FEES] : []), 'The assistant'].filter((l) => !costs.some((r: Any) => r.auto && r.label === l)).map((label) => ({ label, cents: 0, note: label === 'Google Ads' && v.google === false ? "Not connected yet: its script hasn't sent anything" : 'Nothing yet, counted automatically' })), usual = USUAL.filter(([l]) => !v.tools.includes(l));
  const list = (rows: Any[], none: string) => rows.length ? <ul className="rowlist">{rows.map((r, i) => <li key={r.id ?? `a${i}`}><div><span><b>{r.label}</b>{(r.note || OFTEN[r.repeats] || r.auto) && <small>{r.note ?? (r.auto ? 'Counted automatically' : over(r) ? 'Stopped' : r.ends ? `${OFTEN[r.repeats]}, until ${shortDay(r.until)}` : OFTEN[r.repeats])}</small>}{r.shared && <small title={`${usd(r.full)} in all`}>{r.shared}</small>}</span>{r.id && <button className="btn small" onClick={() => end(r)}>{r.repeats === 'once' || over(r) ? 'Remove' : 'Stop'}</button>}<em>{usd(r.cents)}</em></div></li>)}</ul> : <p className="quiet-line">{none}</p>;
  return (
    <main className="pg">
      <header className="head"><div><h1>Money</h1><p className="lead">{came || spent ? <><b>{usd(came)}</b> came in and <b>{usd(spent)}</b> went out{fees ? ', card fees included' : ''}. {made >= 0 ? <>You made <b>{usd(made)}</b>.</> : <>You are <b className="late">{usd(-made)} short</b> so far.</>}{(v.every > 0 || v.fixed > 0) && <> Every month {v.every > 0 && <><b>{usd(v.every)}</b> comes in</>}{v.every > 0 && v.fixed > 0 && ', and '}{v.fixed > 0 && <><b>{usd(v.fixed)}</b> goes out for your tools</>}.</>}{v.tax > 0 && <> On top, you collected <b>{usd(v.tax)}</b> sales tax, which goes to the state.</>}</> : v.tools.length ? 'Nothing for this month.' : `Nothing written down for this month yet. Clients, Google Ads${v.cards ? ', card fees' : ''} and the assistant count themselves. Add your tools once, below.`}</p></div>
        <div className="stepper"><button className="ico" onClick={() => setM(addMonths(`${v.month}-01`, -1).slice(0, 7))} aria-label="Month before"><Icon n="left" /></button><b aria-live="polite">{monthName(`${v.month}-01`)}</b><button className="ico" onClick={() => setM(addMonths(`${v.month}-01`, 1).slice(0, 7))} aria-label="Month after"><Icon n="right" /></button></div></header>
      {/* What we spend against what we make, always first (Alex, December 19, 2026). */}
      <SpendMake />
      <OwedBlock o={v.owed} />
      <div className="two"><Block title="In" act={<em className="sum">{usd(came)}</em>}>{list(income, agreed.length ? 'Nothing paid yet this month.' : 'Move somebody to Client, with a price, and it shows up here.')}{agreed.length > 0 && <p className="soft" style={{ marginTop: 10 }}>Agreed, not paid yet, in no sum here: {agreed.map((r: Any) => `${r.label} ${usd(r.cents)} (${r.repeats === 'month' ? 'not charged yet' : 'not marked paid'})`).join('; ')}.</p>}{v.left_out?.cents > 0 && <p className="soft" style={{ marginTop: 10 }}>Not counted: {usd(v.left_out.cents)} paid by {v.left_out.who.join(', ')}, a test client. If that is a real client, turn off “Test client” on their page.</p>}</Block><Block title="Out" act={<em className="sum">{usd(spent)}</em>}>{list([...costs, ...counted], '')}</Block></div>
      <Block title="Add something"><form className="form line" onSubmit={add}>
        <Field label="Which way?" group><Seg className="full" label="Which way?" value={f.kind} items={[['out', 'I paid'], ['in', 'I received']]} set={(kind) => setF({ ...f, kind })} /></Field>
        <Field label="Amount"><span className="dollars"><i aria-hidden>$</i><input ref={amount} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} inputMode="decimal" placeholder="0" required /></span></Field>
        <Field label="For what?"><input value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} required autoComplete="off" /></Field>
        <Field label="How often?" group><Seg className="full" label="How often?" value={f.repeats} items={[['month', 'Monthly'], ['year', 'Yearly'], ['once', 'Once']]} set={(repeats) => setF({ ...f, repeats })} /></Field>
        <button className="go">Add</button></form>
        {usual.length > 0 && f.kind === 'out' && <div className="usual" role="group" aria-label="Often paid for"><span>Often:</span>{usual.map(([label, repeats]) => <button key={label} type="button" onClick={() => { setF({ ...f, label, repeats }); amount.current?.focus(); }}>{label}</button>)}</div>}</Block>
      <Deadlines />
      <Year now={v.month} open={setM} />
      <Papers />
    </main>
  );
}

/** Month by month, for one calendar year, as the tax return wants it. */
function Year({ now, open }: { now: string; open: (m: string) => void }) {
  const [y, setY] = useState(''), { data } = useData<{ year: string; months: { month: string; in: number; agreed?: number; out: number }[]; in: number; agreed?: number; out: number; tax: number; fees?: number }>(`admin/money/year${y ? `?year=${y}` : ''}`), [kept, setKept] = useState(data), d = data ?? kept;
  if (data && data !== kept) setKept(data);
  if (!d || (!y && !d.months.length)) return null;
  const left = (a: number, b: number) => <td className={`r${a < b ? ' late' : ''}`}>{a < b ? '-' : ''}{usd(Math.abs(a - b))}</td>;
  return <Block title={`${d.year}, month by month`} act={<div className="stepper"><button className="ico" aria-label="Year before" onClick={() => setY(String(Number(d.year) - 1))}><Icon n="left" s={18} /></button><button className="ico" aria-label="Year after" disabled={d.year >= today().slice(0, 4)} onClick={() => setY(String(Number(d.year) + 1))}><Icon n="right" s={18} /></button></div>}>
    {d.months.length ? <table className="year"><thead><tr><th>Month</th><th className="r">Paid in</th><th className="r">Out</th><th className="r">Left</th></tr></thead>
      <tbody>{[...d.months].reverse().map((m) => <tr key={m.month} aria-current={m.month === now || undefined}><td><button className="txt" onClick={() => { open(m.month); scrollTo({ top: 0, behavior: 'smooth' }); }}>{monthName(`${m.month}-01`).split(' ')[0]}</button></td><td className="r">{usd(m.in)}</td><td className="r">{usd(m.out)}</td>{left(m.in, m.out)}</tr>)}</tbody>
      <tfoot><tr><td>Together</td><td className="r">{usd(d.in)}</td><td className="r">{usd(d.out)}</td>{left(d.in, d.out)}</tr></tfoot></table> : <p className="quiet-line">Nothing was written down for {d.year}.</p>}
    {!!d.fees && <p className="soft" style={{ marginTop: 12 }}>Out includes {usd(d.fees)} in card fees (Stripe), a business cost you can deduct.</p>}
    {!!d.agreed && <p className="soft" style={{ marginTop: d.fees ? 4 : 12 }}>Not in these sums: {usd(d.agreed)} agreed with clients, not paid yet ({d.months.filter((m) => m.agreed).map((m) => `${monthName(`${m.month}-01`).split(' ')[0]} ${usd(m.agreed!)}`).join(', ')}).</p>}
    {d.tax > 0 && <p className="soft" style={{ marginTop: d.fees || d.agreed ? 4 : 12 }}>Not in these sums: {usd(d.tax)} sales tax, collected for the state.</p>}
  </Block>;
}
