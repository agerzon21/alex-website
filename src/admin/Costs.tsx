import { useState, type CSSProperties, type FormEvent } from 'react';
import './costs.css';
import AdBudget from './AdBudget';
import { api } from './api';
import { note, oops, refresh, useData } from './store';
import { monthName, shortDay, today } from './time';
import { go } from './where';
import { Block, Bones, DateField, Field, Loading, Seg, Select, Switch as Toggle, Trouble } from './ui';
import { CATS, catName, catOf, PARTNER } from '../shared/costcats';

type Cell = { key: string; name: string; cents: number; about: boolean; basis: string };
type Month = { month: string; rows: Cell[]; cents: number; about: boolean };
type Price = { id: number; cents: number; repeats: 'month' | 'year' | 'once'; from: string; until: string | null };
/** A cost no service owns (server/costs.ts saveOther): Fax.Plus until the EIN arrives. `ends`: its last day; `ended`: that day has passed, so it counts no more. Older servers send none. */
/** `cents`: the full amount; `share_percent`: gerz.dev's part (100: not shared); `first`: the first month's (or year's) price when it differs. Older servers send none of these. */
/** `history`: "$22 until Nov 2026, $33 from Dec 2026" once its price or part changed (server/costs.ts money_prices); `cents` and `share_percent` are this month's. */
export type Other = { id: number; label: string; cents: number; repeats: 'month' | 'year'; from: string; ends: string | null; ended: boolean; mine: boolean; share_percent: number; shared_with?: string | null; category?: string | null; first?: number | null; note?: string | null; history?: string | null };
type Data = { month: string; months: Month[]; next: Month; missing: { key: string; name: string; per: 'month' | 'year' }[]; mail: { month: number; plan: number | null }; services: { key: string; name: string; cost: string; per: 'month' | 'year'; prices: Price[] }[]; others?: Other[] };

const usd = (c: number) => (c / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 });
/** "about" goes in front of every number the site worked out by itself. */
const sum = (c: number, about: boolean) => `${about ? 'about ' : ''}${usd(c)}`;
const name = (m: string) => monthName(`${m}-01`), short = (m: string) => name(m).split(' ')[0].slice(0, 3);
const shift = (m: string, n: number) => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5)) - 1 + n, 1)).toISOString().slice(0, 7);

export default function Costs() {
  const { data: d, fail, again } = useData<Data>('admin/costs'), [pick, setPick] = useState(''), [edit, setEdit] = useState('');
  const head = (say: React.ReactNode) => <header className="head"><div><h1>Costs</h1><p className="lead">{say}</p></div><Switch on="costs" /></header>;
  if (!d) return fail ? <Trouble text={fail} again={again} /> : <Loading>{head('')}<Bones n={1} h={220} /><Bones n={5} h={56} /></Loading>;
  const now = d.months.at(-1)!, m = d.months.find((x) => x.month === pick) ?? now, plans = d.services.filter((s) => s.cost === 'plan');
  return (
    <main className="pg costs">
      {head(<>This month so far: <b>{sum(now.cents, now.about)}</b>. Next month likely <b>{sum(d.next.cents, d.next.about)}</b>. You pay all of it directly; no care plan is in between.{d.missing.length > 0 && <> Not counted yet, because no price is entered: {d.missing.map((x) => x.name).join(', ')}.</>}</>)}
      {/* Ads are by far the largest cost, and their free credits decide what they really cost, so their plan comes first (Alex, #193). */}
      <AdBudget />
      <Chart months={d.months} pick={m.month} set={setPick} />
      <div className="two">
        <Block title={m.month === now.month ? `${name(m.month)}, so far` : name(m.month)} act={<em className="sum">{sum(m.cents, m.about)}</em>}>
          <Rows rows={m.rows} none="Nothing was paid this month." />
          {m.month === now.month && d.mail.month > 0 && <p className="soft cs-foot">{d.mail.month.toLocaleString('en-US')} emails to people this month{d.mail.plan ? `, of ${d.mail.plan.toLocaleString('en-US')} on Resend's free plan` : ''}. Sign-in codes and notes to you come on top.</p>}
        </Block>
        <Block title={`${name(d.next.month)}, likely`} act={<em className="sum">{sum(d.next.cents, d.next.about)}</em>}>
          <Rows rows={d.next.rows} none="Nothing is expected yet." />
          <p className="soft cs-foot">Prices that run then, plus what is used, as an average of the last months. A guess, not a bill.</p>
        </Block>
      </div>
      <Block title="Prices" className="cs-prices">
        <p className="soft">Each plan's price, entered once. When a price changes, enter the new one with the month it starts; the months before keep the old one.</p>
        <ul className="rowlist">{plans.map((s) => { const p = s.prices.filter((x) => x.repeats !== 'once' && x.from <= d.month && (!x.until || x.until >= d.month)).at(-1) ?? s.prices.filter((x) => x.repeats !== 'once' && x.from > d.month)[0], open = edit === s.key;
          return <li key={s.key}><div><span><b>{s.name}</b><small>{p ? `${usd(p.cents)} ${p.repeats === 'year' ? 'a year' : p.repeats === 'once' ? 'once' : 'a month'}${p.cents === 0 ? ', free plan' : ''}, since ${name(p.from)}` : 'No price entered, so it is not counted'}</small></span><button className="btn small" aria-expanded={open} onClick={() => setEdit(open ? '' : s.key)}>{open ? 'Close' : p ? 'New price' : 'Enter its price'}</button></div>
            {open && <PriceForm s={s} now={d.month} done={() => setEdit('')} />}</li>; })}</ul>
        <p className="soft cs-foot">Google Ads comes from its own report, and card fees from Stripe where it said them. The assistant, and card fees Stripe didn't say, are worked out by the site, so they say "about". Anything else is below, or on the <a href="#money">Money</a> page.</p>
      </Block>
      {d.others && <Others list={d.others} />}
    </main>
  );
}

function Rows({ rows, none }: { rows: Cell[]; none: string }) {
  return rows.length ? <ul className="rowlist">{rows.map((r) => <li key={r.key}><div><span><b>{r.name}</b><small>{r.basis}</small></span><em>{sum(r.cents, r.about)}</em></div></li>)}</ul> : <p className="quiet-line">{none}</p>;
}

/** One hue for one measure: what was paid in a month. Every bar says its month and sum when pointed at, and a table says the same. */
function Chart({ months, pick, set }: { months: Month[]; pick: string; set: (m: string) => void }) {
  const [tip, setTip] = useState<number | null>(null), [table, setTable] = useState(false), most = Math.max(1, ...months.map((x) => x.cents)), last = months.length - 1;
  return <Block title="Month by month" act={<button className="txt" onClick={() => setTable(!table)}>{table ? 'Show the chart' : 'Show as a table'}</button>}>
    {table ? <div className="scroll"><table><thead><tr><th>Month</th><th className="r">Paid</th><th>What</th></tr></thead><tbody>{[...months].reverse().map((x) => <tr key={x.month}><td>{name(x.month)}{x.month === months[last].month ? ', so far' : ''}</td><td className="r">{sum(x.cents, x.about)}</td><td className="cs-what">{x.rows.map((r) => r.name).join(', ') || 'Nothing'}</td></tr>)}</tbody></table></div>
      : <><div className="days cs-days" onPointerLeave={() => setTip(null)}>{months.map((x, i) => <button type="button" key={x.month} className="day" aria-pressed={x.month === pick} aria-label={`${name(x.month)}${i === last ? ', so far' : ''}: ${sum(x.cents, x.about)}. Show it below`} onClick={() => set(x.month)} onPointerEnter={() => setTip(i)} onFocus={() => setTip(i)} onBlur={() => setTip(null)}>
          <i style={{ height: x.cents ? `max(3px, ${(x.cents / most) * 86}%)` : 0 } as CSSProperties} />{tip === i && <span className="tip" style={{ [i > months.length / 2 ? 'right' : 'left']: 0 }}><b>{sum(x.cents, x.about)}</b>{name(x.month)}{i === last ? ', so far' : ''}</span>}</button>)}</div>
        <p className="ends cs-ends">{months.map((x, i) => <span key={x.month} aria-hidden className={x.month === pick ? 'on' : ''}>{i === last ? 'Now' : short(x.month)}</span>)}</p></>}
  </Block>;
}

function PriceForm({ s, now, done }: { s: Data['services'][number]; now: string; done: () => void }) {
  const [f, setF] = useState({ amount: '', repeats: s.per as 'month' | 'year', from: now }), [busy, setBusy] = useState(false);
  const months = Array.from({ length: 31 }, (_, i) => shift(now, 6 - i)).map((v) => ({ v, label: name(v) }));
  const save = async (e: FormEvent) => { e.preventDefault(); setBusy(true); try { await api('admin/costs', { service: s.key, ...f }); note(`${s.name}: ${usd(Math.round(Number(f.amount.replace(/[$,\s]/g, '')) * 100))} from ${name(f.from)}`); refresh(); done(); } catch (x) { oops(x); } setBusy(false); };
  return <form className="form line cs-form" onSubmit={save}>
    <Field label="Price"><span className="dollars"><i aria-hidden>$</i><input value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} inputMode="decimal" placeholder="0" required autoFocus /></span></Field>
    <Field label="How often?" group><Seg className="full" label="How often?" value={f.repeats} items={[['month', 'Monthly'], ['year', 'Yearly']]} set={(repeats) => setF({ ...f, repeats })} /></Field>
    <Field label="From"><Select label="From" value={f.from} items={months} set={(from) => setF({ ...f, from })} /></Field>
    <button className="go" disabled={busy}>Save</button>
  </form>;
}

/**
 * Other and temporary costs: a name, a price, how often, the day it starts and the day it ends if that is known (Fax.Plus until the EIN arrives), a different first price, a note,
 * its group and whether it is shared with Vero Photography. After its last day it counts no more. Lines from the Money page that belong to no service are here too, so nothing is counted out of sight.
 */
function Others({ list }: { list: Other[] }) {
  const [open, setOpen] = useState<number | 'new' | null>(null), on = list.filter((l) => !l.ended), ended = list.filter((l) => l.ended);
  const row = (l: Other) => <li key={l.id} className={l.ended ? 'cs-ended' : ''}><div><span><b>{l.label}</b><small>{costLine(l)}</small>{l.history && <small className="cs-hist">{l.history}</small>}{l.note && <small className="cs-note">{l.note}</small>}</span>
    <button className="btn small" aria-expanded={open === l.id} aria-label={`${open === l.id ? 'Close' : 'Change'}: ${l.label}`} onClick={() => setOpen(open === l.id ? null : l.id)}>{open === l.id ? 'Close' : 'Change'}</button></div>
    {open === l.id && <CostForm l={l} done={() => setOpen(null)} />}</li>;
  return <Block title="Other and temporary" className="cs-prices cs-others" act={<button className="txt" aria-expanded={open === 'new'} onClick={() => setOpen(open === 'new' ? null : 'new')}>{open === 'new' ? 'Close' : 'Add one'}</button>}>
    <p className="soft">What else you pay for, also for a while only. Give it the day it ends, and after that day it counts no more.</p>
    {open === 'new' && <CostForm done={() => setOpen(null)} />}
    {on.length > 0 && <ul className="rowlist">{on.map(row)}</ul>}
    {!list.length && open !== 'new' && <p className="quiet-line">Nothing yet.</p>}
    {ended.length > 0 && <><h3 className="cs-sub">Ended</h3><ul className="rowlist">{ended.map(row)}</ul></>}
  </Block>;
}

/** "$22 a month, $11 the first month, from Dec 19, no end set. Half shared with Vero Photography" */
function costLine(l: Other) {
  const per = l.repeats === 'year' ? 'a year' : 'a month', p = l.share_percent ?? 100;
  return [`${usd(l.cents)} ${per}${l.first != null ? `, ${usd(l.first)} the first ${l.repeats === 'year' ? 'year' : 'month'}` : ''}, ${l.ended ? `ended ${shortDay(l.ends!)}` : `${l.from > today() ? 'from' : 'since'} ${shortDay(l.from)}, ${l.ends ? `until ${shortDay(l.ends)}` : 'no end set'}`}`,
    p < 100 ? `${p === 50 ? 'Half' : `${p}%`} shared with ${l.shared_with ?? PARTNER}: ${usd(Math.round((l.cents * p) / 100))} counts` : ''].filter(Boolean).join('. ');
}

const cents = (v: string) => Math.round(Number(v.replace(/[$,\s]/g, '')) * 100), dollars = (c: number | null | undefined) => (c == null ? '' : String(c / 100));
const OFTEN = [['month', 'Monthly'], ['year', 'Yearly'], ['once', 'Once']] as const;

/**
 * Add a cost, or change one (`l`): also from "+ Add a cost" on Money (SpendMake.tsx). The same fields as Vero Photography's admin: a start, a first price when it differs,
 * a note, the group, and gerz.dev's part of a cost shared with Vero Photography (50% unless changed). Only one that is added can be paid once.
 */
export function CostForm({ l, done }: { l?: Other; done: () => void }) {
  const [f, setF] = useState({ label: l?.label ?? '', amount: dollars(l?.cents), first: dollars(l?.first), repeats: (l?.repeats ?? 'month') as 'month' | 'year' | 'once', starts: l?.from ?? today(), ends: l?.ends ?? null as string | null,
    note: l?.note ?? '', category: l?.category ?? '', shared: (l?.share_percent ?? 100) < 100, share: String(l && l.share_percent < 100 ? l.share_percent : 50) });
  const [busy, setBusy] = useState(false), [sure, setSure] = useState(false), set = (o: Partial<typeof f>) => setF({ ...f, ...o }), once = f.repeats === 'once';
  // A new price or part counts from a month (this one unless chosen); the months before keep theirs. Asked only when one of them changes.
  const [since, setSince] = useState(today().slice(0, 7)), repriced = !!l && (cents(f.amount) !== l.cents || (f.shared ? Number(f.share) : 100) !== (l.share_percent ?? 100));
  const first0 = (l?.from ?? today()).slice(0, 7), sinceList = Array.from({ length: 49 }, (_, i) => shift(today().slice(0, 7), 12 - i)).filter((m) => m >= first0).map((v) => ({ v, label: name(v) }));
  const guess = catName(catOf(f.label)), cats = [{ v: '', label: f.label.trim() ? `From the name: ${guess}` : 'From the name' }, ...CATS.map(([v, label]) => ({ v, label }))];
  const post = async (body: object, said: string) => { setBusy(true); try { await api(`admin/costs/other${l ? `/${l.id}` : ''}`, body); note(said); refresh(); done(); } catch (x) { oops(x); } setBusy(false); };
  const save = (e: FormEvent) => {
    e.preventDefault(); const name = f.label.trim(), c = cents(f.amount), p = f.shared ? Number(f.share) : 100;
    post({ label: f.label, amount: f.amount, first: once ? '' : f.first, starts: f.starts, ends: once ? null : f.ends, note: f.note, category: f.category, shared: f.shared, share: f.shared ? f.share : '', ...(l ? (repriced ? { from: since } : {}) : { repeats: f.repeats }) },
      `${name} is ${l ? 'saved' : 'added'}${repriced ? `, the new price from ${monthName(`${since}-01`)}` : ''}${f.shared && c > 0 ? `: ${usd(Math.round((c * p) / 100))} of ${usd(c)} counts for gerz.dev` : ''}`);
  };
  return <form className="cf" onSubmit={save} aria-label={l ? `Change ${l.label}` : 'Add a cost'}>
    <div className="cf-fields">
      <Field label="Name" wide><input value={f.label} onChange={(e) => set({ label: e.target.value })} maxLength={120} placeholder="ElevenLabs Creator" autoComplete="off" required autoFocus={!l} /></Field>
      {!l && <Field label="How often?" group wide><Seg className="full" label="How often?" value={f.repeats} items={OFTEN} set={(repeats) => set({ repeats })} /></Field>}
      <Field label={once ? 'Amount' : f.repeats === 'year' ? 'A year' : 'A month'}><span className="dollars"><i aria-hidden>$</i><input value={f.amount} onChange={(e) => set({ amount: e.target.value })} inputMode="decimal" placeholder="0" required /></span></Field>
      {!once && <Field label={`First ${f.repeats === 'year' ? 'year' : 'month'}`} hint="if different"><span className="dollars"><i aria-hidden>$</i><input value={f.first} onChange={(e) => set({ first: e.target.value })} inputMode="decimal" placeholder="Same" aria-label={`First ${f.repeats === 'year' ? 'year' : 'month'}, if different`} /></span></Field>}
      <Field label={once ? 'Paid on' : 'Starts'} group><DateField label={once ? 'Paid on' : 'Starts'} value={f.starts} clear={false} set={(starts) => starts && set({ starts, ends: f.ends && f.ends < starts ? starts : f.ends })} short /></Field>
      {!once && <Field label="Ends" group><DateField label="Ends" none="No end" value={f.ends} set={(ends) => set({ ends: ends && ends < f.starts ? f.starts : ends })} short /></Field>}
      <Field label="Group" group wide><Select label="Group" value={f.category} items={cats} set={(category) => set({ category })} /></Field>
      <Field label="Note" wide><input value={f.note} onChange={(e) => set({ note: e.target.value })} maxLength={300} placeholder="Anything to remember" autoComplete="off" /></Field>
    </div>
    <div className="cf-row"><Toggle on={f.shared} set={(shared) => set({ shared })}>Shared with {PARTNER}</Toggle>
      {f.shared && <label className="cf-share"><span>gerz.dev pays</span><span className="pct"><input value={f.share} onChange={(e) => set({ share: e.target.value.replace(/\D/g, '').slice(0, 2) })} inputMode="numeric" aria-label="gerz.dev pays, in percent" required /><i aria-hidden>%</i></span></label>}</div>
    {repriced && <div className="cf-row cf-since"><Field label="New price from" group><Select label="New price from" value={since} items={sinceList} set={setSince} /></Field><p className="soft cf-hint">{l.history ? `Now: ${l.history}. ` : ''}The months before {monthName(`${since}-01`)} keep what they cost.</p></div>}
    {f.shared && <p className="soft cf-hint">Only gerz.dev's part counts in your sums{cents(f.amount) > 0 && Number(f.share) > 0 ? `: ${usd(Math.round((cents(f.amount) * Number(f.share)) / 100))} of ${usd(cents(f.amount))}` : ''}. The full amount shows beside it.</p>}
    <div className="cf-go"><button className="btn" disabled={busy}>{busy ? 'Saving…' : l ? 'Save' : 'Add'}</button><button type="button" className="txt" onClick={done}>Cancel</button>
      {l?.mine && (sure ? <span className="cf-sure"><button type="button" className="btn small bad" disabled={busy} onClick={() => post({ remove: true }, `${l.label} is removed, from past months too`)}>Yes, remove it</button><button type="button" className="txt" onClick={() => setSure(false)}>No</button></span>
        : <button type="button" className="txt bad cf-drop" onClick={() => setSure(true)}>Remove</button>)}</div>
  </form>;
}

/** Both pages are one place in the rail, so each has the way to the other at its top. */
const Switch = ({ on }: { on: 'costs' | 'integrations' }) => <Seg className="cs-switch" label="Show" value={on} items={[['costs', 'Costs'], ['integrations', 'Integrations']]} set={(v) => go(v)} />;

