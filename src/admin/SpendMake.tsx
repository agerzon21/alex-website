import { Fragment, useState } from 'react';
import { api } from './api';
import { CostForm } from './Costs';
import { note, oops, refresh, useData } from './store';
import { Block, Bones, Icon, Seg } from './ui';
import type { Flag } from '../shared/costcats';
import './spendmake.css';

/** server/ledger.ts */
interface Cost { key: string; name: string; cat: string; flag: Flag; cents: number; full: number; shared: string | null; when: string; sync: string | null; note: string | null; history?: string | null }
interface In { key: string; name: string; cents: number; card: boolean; flag: Flag; when: string; note: string | null }
export interface Period { id: string; title: string; made: number; spent: number; net: number; card: number; income: In[]; groups: { cat: string; name: string; cents: number; lines: Cost[] }[]; estimated: number; shared: { full: number; part: number }; agreed: number; tax: number }
interface Source { key: string; name: string; cat: string; flag: Flag | null; state: 'on' | 'missing' | 'off'; say: string }
/** Each provider's sync (server/providers.ts): the name of its variable in Vercel, whether it is set, its last try. Never a key. Older servers send none. */
interface Sync { key: string; name: string; env: string; on: boolean; ok: boolean | null; at: string | null; note: string | null }
export interface Data { today: string; periods: Period[]; sources: Source[]; sync?: Sync[];
  expected: { end: string; made: { received: number; due: { name: string; cents: number; day: string }[]; agreed: number; total: number }; spent: { actual: number; rest: { name: string; cents: number; basis: string }[]; total: number } } }
export const PATH = 'admin/money/overview';

/** Cents always, so the lines add up to the sums to the cent. `whole`: dollars only, where the place is narrow; the exact sum is in its title. */
export const usd = (c: number, whole = false) => (c < 0 ? '−' : '') + (Math.abs(c) / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: whole || c % 100 === 0 ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 });
const FLAG: Record<Flag, string> = { auto: 'Automatic', typed: 'Typed in', estimated: 'Estimated', synced: 'Synced' };
const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

/**
 * Spend vs make, on top of Money (Alex, December 19, 2026): what came in and what went out for this month, last month and the year so far, then every line on one tap,
 * every cost source with its gaps, and "+ Add a cost". Looks like the same block in Vero Photography's admin.
 */
export default function SpendMake() {
  const { data: d } = useData<Data>(PATH, 300_000), [open, setOpen] = useState(false), [pick, setPick] = useState('month'), [add, setAdd] = useState(false), [all, setAll] = useState(false);
  if (!d) return <Block title="Spend vs make" className="sm"><Bones n={3} h={40} /></Block>;
  const p = d.periods.find((x) => x.id === pick) ?? d.periods[0], e = d.expected, gaps = d.sources.filter((s) => s.state === 'missing');
  return <Block title="Spend vs make" id="spendmake" className="sm" act={<button type="button" className="btn small" aria-expanded={add} onClick={() => setAdd(!add)}><Icon n={add ? 'x' : 'plus'} s={17} />{add ? 'Close' : 'Add a cost'}</button>}>
    {add && <CostForm done={() => setAdd(false)} />}
    <Totals periods={d.periods} />
    <Coming e={e} today={d.today} />
    <button type="button" className="sm-more" aria-expanded={open} onClick={() => setOpen(!open)}><Icon n={open ? 'up' : 'down'} s={18} />{open ? 'Hide the lines' : 'Every line, by group'}</button>
    {open && <div className="sm-lines">
      <Seg className="sm-pick" label="Which time" value={p.id} items={d.periods.map((x) => [x.id, x.title] as const)} set={setPick} />
      <Lines p={p} />
    </div>}
    <section className="sm-src" aria-label="Every cost source">
      <button type="button" className="sm-more" aria-expanded={all} onClick={() => setAll(!all)}><Icon n={all ? 'up' : 'down'} s={18} />Every cost source: {d.sources.length}{gaps.length > 0 && <>, <b className="sm-gap">{gaps.length} not in yet</b></>}</button>
      {!all && gaps.length > 0 && <p className="sm-gaps">Not counted: {gaps.map((s) => s.name).join(', ')}.</p>}
      {all && <ul className="sm-list">{d.sources.map((s) => <li key={s.key}><span className="sm-name"><b>{s.name}</b><small>{s.say}</small></span><i className={`sm-tag ${s.state === 'on' ? s.flag : s.state}`}>{s.state === 'missing' ? 'Not in yet' : s.state === 'off' ? 'Not used' : FLAG[s.flag!]}</i></li>)}</ul>}
      {all && d.sync?.some((x) => x.on) && <SyncNow />}
    </section>
  </Block>;
}

/** The three times side by side: made, spent and what is left. Every number lines up on the right. */
function Totals({ periods }: { periods: Period[] }) {
  const cell = (c: number, net = false, about = false) => <td className={net ? (c < 0 ? 'sm-neg' : 'sm-pos') : ''} title={usd(c)}><span className="sm-full">{about ? '~' : ''}{usd(c)}</span><span className="sm-whole">{about ? '~' : ''}{usd(c, true)}</span></td>;
  return <table className="sm-sums">
    <thead><tr><td /><th scope="col">{periods[0].title}<small>so far</small></th>{periods.slice(1).map((p) => <th key={p.id} scope="col">{p.title.replace(' so far', '')}<small>{p.id === 'year' ? 'so far' : 'whole month'}</small></th>)}</tr></thead>
    <tbody>
      <tr><th scope="row">Made</th>{periods.map((p) => <Fragment key={p.id}>{cell(p.made)}</Fragment>)}</tr>
      <tr><th scope="row">Spent</th>{periods.map((p) => <Fragment key={p.id}>{cell(p.spent, false, p.estimated > 0)}</Fragment>)}</tr>
      <tr className="sm-net"><th scope="row">Net</th>{periods.map((p) => <Fragment key={p.id}>{cell(p.net, true)}</Fragment>)}</tr>
    </tbody>
  </table>;
}

/** This month to its last day: what is still due from clients, and what ads and the assistant will likely spend. */
function Coming({ e, today }: { e: Data['expected']; today: string }) {
  const more = e.made.total - e.made.received, rest = e.spent.total - e.spent.actual;
  if (!more && !rest) return null;
  return <div className="sm-coming">
    <p><b>By {day(e.end)}, likely:</b> made <b>{usd(e.made.total)}</b>, spent about <b>{usd(e.spent.total)}</b>, net <b className={e.made.total - e.spent.total < 0 ? 'sm-neg' : ''}>{usd(e.made.total - e.spent.total)}</b>.</p>
    <p className="soft">{more > 0 && <>Still to come in: {[...e.made.due.map((x) => `${x.name} ${usd(x.cents)} (${x.day < today ? `late since ${day(x.day)}` : day(x.day)})`), ...(e.made.agreed ? [`${usd(e.made.agreed)} agreed, not paid yet`] : [])].join('; ')}. </>}
      {rest > 0 && <>Still to go out: {e.spent.rest.map((x) => `${x.name} about ${usd(x.cents)}`).join(', ')}.</>}</p>
  </div>;
}

/** Asks every provider whose key is set, now instead of at the daily check. Says what each answered, never a key. */
function SyncNow() {
  const [busy, setBusy] = useState(false);
  const go = async () => { setBusy(true); try { const r = await api<{ providers: { name: string; ok: boolean; note: string }[] }>('admin/money/sync', {}); const bad = r.providers.filter((x) => !x.ok); note(bad.length ? `${bad.map((x) => x.name).join(', ')}: ${bad[0].note}` : `Synced: ${r.providers.map((x) => x.name).join(', ')}`); refresh(); } catch (x) { oops(x); } setBusy(false); };
  return <p className="sm-syncnow"><button type="button" className="txt" disabled={busy} onClick={go}>{busy ? 'Asking the providers…' : 'Sync now'}</button><span className="soft">The daily check does it by itself.</span></p>;
}

/** Every line of one time: what came in, by card and other ways, then every cost in its group, with where its number comes from and when. */
function Lines({ p }: { p: Period }) {
  const amount = (c: Cost) => <em title={c.shared ? `${usd(c.full)} in all; gerz.dev's part ${usd(c.cents)}` : undefined}>{usd(c.cents)}{c.shared && <small>of {usd(c.full)}</small>}</em>;
  return <>
    <section className="sm-group" aria-label="Made">
      <h3><span>Made</span><em>{usd(p.made)}</em></h3>
      {p.income.length ? <>
        <p className="sm-sub">By card through Stripe {usd(p.card)} · Marked paid by you {usd(p.made - p.card)}</p>
        <ul className="sm-list">{p.income.map((r) => <li key={r.key}><span className="sm-name"><b>{r.name}</b><small>{r.card ? 'Card, from Stripe' : r.flag === 'typed' && r.note ? r.note : 'Typed in'} · {r.when}</small></span><em>{usd(r.cents)}</em></li>)}</ul>
      </> : <p className="quiet-line">Nothing received{p.id === 'month' ? ' yet this month' : ''}.</p>}
      {p.agreed > 0 && <p className="sm-sub">Agreed with clients, not paid yet: {usd(p.agreed)}, in no sum here.</p>}
      {p.tax > 0 && <p className="sm-sub">Sales tax collected for the state: {usd(p.tax)}, in no sum here.</p>}
    </section>
    {p.groups.map((g) => <section key={g.cat} className="sm-group" aria-label={g.name}>
      <h3><span>{g.name}</span><em>{usd(g.cents)}</em></h3>
      <ul className="sm-list">{g.lines.map((c) => <li key={c.key}><span className="sm-name"><b>{c.name}</b>
        <small><i className={`sm-tag ${c.flag}`}>{FLAG[c.flag]}</i>{(c.flag === 'typed' || c.flag === 'synced') && c.sync ? <span className="sm-sync">{c.sync}</span> : null}{c.when}{c.shared ? `. ${c.shared}` : ''}</small>{c.history && <small className="sm-hist">{c.history}</small>}{c.note && <small className="sm-note">{c.note}</small>}</span>{amount(c)}</li>)}</ul>
    </section>)}
    {!p.groups.length && <p className="quiet-line">Nothing went out{p.id === 'month' ? ' yet this month' : ''}.</p>}
    <p className="sm-total"><span>Spent</span><em>{usd(p.spent)}</em></p>
    {p.shared.full > p.shared.part && <p className="sm-sub">Shared with Vero Photography: {usd(p.shared.full)} in all, of which gerz.dev's part, {usd(p.shared.part)}, is counted.</p>}
    {p.estimated > 0 && <p className="sm-sub">{usd(p.estimated)} of it is estimated by the site (~), the rest is reported or typed in.</p>}
  </>;
}
