import { useState, type FormEvent, type ReactNode } from 'react';
import { usd } from './advice';
import { api } from './api';
import { monthName, shortDay } from './time';
import { note, oops, refresh, useData } from './store';
import { Block, Bones, Field, Icon, Select, Seg, Switch } from './ui';
import './adbudget.css';

/** server/adbudget.ts */
interface Plan { id: number; net: string; campaign: string; daily: number; starts: string | null; ends: string | null; state: State; sure: boolean; note: string; planned: number; spent: number; left: number }
interface Offer { id: number; net: string; name: string; spend: number; spend_from: string | null; spend_by: string | null; credit: number; arrived: string | null; expires: string | null; lasts: number | null; sure: boolean; note: string;
  progress: number; reached: boolean; daysLeft: number; need: number; planDaily: number; pace: number | null; byPlan: number; status: 'in' | 'earned' | 'planned' | 'short' | 'lost'; counted: boolean; arrives: string | null; ends: string | null; used: number; left: number; planUse: number; total: number; pay: number }
interface Data { today: string; nets: { net: string; name: string }[]; plans: Plan[]; other: { net: string; cents: number }[]; offers: Offer[]; warnings: { tone: 'bad' | 'look'; net: string; text: string }[];
  ideas: { net: string; name: string; cost: number; ideas: number; per: number | null; after: number | null; credit: number }[]; sum: { from: string | null; to: string | null; planned: number; credits: number; real: number; spent: number; months: { month: string; cents: number }[] } }
type State = 'on' | 'wait' | 'hold' | 'later';
const PATH = 'admin/adbudget';
const STATES: [State, string][] = [['on', 'Running'], ['wait', 'Waiting'], ['hold', 'On hold'], ['later', 'Later']];
const TAG: Record<State, string> = { on: '', wait: 'Waiting', hold: 'On hold', later: 'Later' };
const STATUS: Record<Offer['status'], string> = { in: 'In the account', earned: 'Earned, not in the account yet', planned: 'The plan gets it', short: 'The plan falls short', lost: 'Missed' };
const dollars = (c: number) => (c ? String(c / 100) : '');

/**
 * The ad budget on Costs (Alex, December 18, 2026, #193): what is planned for ads, what it spent, and the free credits beside it, so it is plain that the money comes back.
 * Everything here is Alex's own plan: changing it changes no ad account.
 */
export default function AdBudget() {
  const { data: d } = useData<Data>(PATH, 300_000), [open, setOpen] = useState('');
  if (!d) return <Block title="Ad budget" id="adbudget"><Bones n={4} h={48} /></Block>;
  const s = d.sum, name = (net: string) => d.nets.find((n) => n.net === net)?.name ?? net, nets = d.nets.filter((n) => d.plans.some((p) => p.net === n.net) || d.other.some((o) => o.net === n.net));
  return <Block title="Ad budget" id="adbudget" className="ab">
    {s.from && s.to ? <p className="ab-sum">Planned {shortDay(s.from)} to {shortDay(s.to)}: <b>{usd(s.planned)}</b>. Free credits: <b>{usd(s.credits)}</b>. Your real cost: <b>{usd(s.real)}</b>.</p>
      : <p className="ab-sum">Nothing is planned. Free credits: <b>{usd(s.credits)}</b>.</p>}
    <p className="ab-sub">{s.months.length > 0 && <>{s.months.map((m, i) => <span key={m.month}>{i ? ' · ' : ''}{monthName(`${m.month}-01`).split(' ')[0]} {usd(m.cents)}</span>)}. </>}Spent so far {usd(s.spent)}.{s.credits > 0 && ' The real cost counts each credit as spent on more ads, so plan its days too.'}</p>
    {d.warnings.length > 0 && <ul className="ab-warn">{d.warnings.map((w) => <li key={w.text} className={w.tone}><Icon n="alert" s={18} /><span>{w.text}</span></li>)}</ul>}

    <h3 className="ab-h">Plans</h3>
    {nets.map((n) => { const l = d.plans.filter((p) => p.net === n.net), o = d.other.find((x) => x.net === n.net), sum = (k: 'planned' | 'spent') => l.reduce((a, p) => a + p[k], 0) + (k === 'spent' ? o?.cents ?? 0 : 0);
      return <section key={n.net} className="ab-net" aria-label={n.name}><h4>{n.name}<small>{usd(sum('planned'))} planned, {usd(sum('spent'))} spent</small></h4>
        <ul className="ab-list">{l.map((p) => <li key={p.id}><PlanLine p={p} open={open === `p${p.id}`} set={(v) => setOpen(v ? `p${p.id}` : '')} nets={d.nets} /></li>)}
          {o && <li><div className="ab-line"><span className="ab-name"><b>Other campaigns</b><small>Spent in no plan here, or outside a plan's days</small></span><Nums l={[['Planned', '–'], ['Spent', usd(o.cents)], ['Left', '–']]} /></div></li>}</ul></section>; })}
    {open === 'p' ? <PlanForm nets={d.nets} done={() => setOpen('')} /> : <button type="button" className="btn small ab-add" onClick={() => setOpen('p')}><Icon n="plus" s={17} />Add a campaign</button>}

    <h3 className="ab-h">Free credits</h3>
    {d.offers.length ? <ul className="ab-offers">{d.offers.map((o) => <li key={o.id}>{open === `o${o.id}` ? <OfferForm o={o} nets={d.nets} done={() => setOpen('')} /> : <OfferCard o={o} name={name(o.net)} edit={() => setOpen(`o${o.id}`)} />}</li>)}</ul>
      : <p className="quiet-line">No free credit written down. Add one when a network offers it.</p>}
    {open === 'o' ? <OfferForm nets={d.nets} done={() => setOpen('')} /> : <button type="button" className="btn small ab-add" onClick={() => setOpen('o')}><Icon n="plus" s={17} />Add an offer</button>}

    {d.ideas.length > 0 && <><h3 className="ab-h">Cost per idea</h3>
      <ul className="ab-list ab-ideas">{d.ideas.map((x) => <li key={x.net}><div className="ab-line"><span className="ab-name"><b>{x.name}</b><small>{x.ideas === 1 ? '1 idea' : `${x.ideas.toLocaleString('en-US')} ideas`} since the start, by the last ad clicked; robots and Google's checks left out</small></span>
        <Nums l={[['Spent', usd(x.cost)], ['Per idea', x.per != null ? usd(x.per) : x.cost ? 'no idea yet' : '–'], ['After credits', x.after != null ? usd(x.after) : !x.credit ? 'no credit' : x.cost ? 'no idea yet' : '–']]} /></div></li>)}</ul>
      <p className="soft ab-foot">After credits: what an idea costs once the network's credit is counted in, the way the real cost above counts it.</p></>}
    <p className="soft ab-foot">This is your plan only: changing it here changes nothing in Google Ads, Microsoft Advertising or anywhere else. Spending comes from Google's and Microsoft's scripts and the weeks you write down on Where clients come from.</p>
  </Block>;
}

const Nums = ({ l }: { l: [string, ReactNode][] }) => <dl className="ab-nums">{l.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;

function PlanLine({ p, open, set, nets }: { p: Plan; open: boolean; set: (v: boolean) => void; nets: Data['nets'] }) {
  const days = p.starts && p.ends ? `${shortDay(p.starts)} to ${shortDay(p.ends)}` : 'No days yet', on = p.state === 'on';
  return <>
    <div className={`ab-line${on ? '' : ' off'}`}><span className="ab-name"><b>{p.campaign}</b><small>{usd(p.daily)} a day, {days}{p.note ? `. ${p.note}` : ''}</small>
      {(!on || !p.sure) && <span className="ab-tags">{!on && <i className="ab-tag">{TAG[p.state]}</i>}{!p.sure && <i className="ab-tag sure">To confirm</i>}</span>}</span>
      <Nums l={[['Planned', on ? usd(p.planned) : '$0'], ['Spent', usd(p.spent)], ['Left', on ? (p.left < 0 ? <span className="ab-over">{usd(-p.left)} over</span> : usd(p.left)) : '–']]} />
      <button type="button" className="txt ab-edit" aria-expanded={open} aria-label={`Change ${p.campaign}`} onClick={() => set(!open)}>{open ? 'Close' : 'Change'}</button></div>
    {open && <PlanForm p={p} nets={nets} done={() => set(false)} />}
  </>;
}

async function send(body: object, said: string, done: () => void, busy: (v: boolean) => void) {
  busy(true); try { await api(PATH, body); note(said); refresh(); done(); } catch (e) { oops(e); } busy(false);
}
const Text = ({ label, name, value, wide, ...o }: { label: string; name: string; value?: string | number | null; wide?: boolean; type?: string; inputMode?: 'decimal' | 'numeric'; placeholder?: string; required?: boolean }) =>
  <label className={`f${wide ? ' wide' : ''}`}><span>{label}</span><input name={name} defaultValue={value ?? ''} {...o} /></label>;
const Money = ({ label, name, value, required }: { label: string; name: string; value?: number; required?: boolean }) =>
  <label className="f"><span>{label}</span><span className="dollars"><i aria-hidden>$</i><input name={name} inputMode="decimal" placeholder="0" defaultValue={value ? dollars(value) : ''} required={required} /></span></label>;
/** The network, as the admin's own picker; it goes along in the form as a hidden field. */
function Net({ value, nets }: { value?: string; nets: Data['nets'] }) {
  const [v, set] = useState(value ?? 'Google');
  return <Field label="Network" group><Select label="Network" value={v} items={nets.map((n) => ({ v: n.net, label: n.name }))} set={set} /><input type="hidden" name="net" value={v} /></Field>;
}
/** Taking something out asks once more, in place. */
function Drop({ text, busy, go }: { text: string; busy: boolean; go: () => void }) {
  const [sure, setSure] = useState(false);
  return sure ? <span className="ab-sure"><button type="button" className="btn small bad" disabled={busy} onClick={go}>Yes, {text.toLowerCase()}</button><button type="button" className="txt" onClick={() => setSure(false)}>No</button></span>
    : <button type="button" className="txt bad ab-drop" onClick={() => setSure(true)}>{text}</button>;
}

function PlanForm({ p, nets, done }: { p?: Plan; nets: Data['nets']; done: () => void }) {
  const [state, setState] = useState<State>(p?.state ?? 'on'), [sure, setSure] = useState(p?.sure ?? true), [busy, setBusy] = useState(false);
  const save = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.currentTarget));
    send({ plan: { id: p?.id, ...f, state, sure } }, `${String(f.campaign)} is saved in the plan`, done, setBusy); };
  const drop = () => p && send({ plan: { id: p.id, remove: true } }, `${p.campaign} is out of the plan. The ad account didn't change`, done, setBusy);
  return <form className="ab-form" onSubmit={save} aria-label={p ? `Change ${p.campaign}` : 'Add a campaign'}>
    <div className="ab-fields"><Net value={p?.net} nets={nets} /><Text label="Campaign" name="campaign" value={p?.campaign} required placeholder="Booking-sites" /><Money label="A day" name="daily" value={p?.daily} required />
      <Text label="First day" name="starts" type="date" value={p?.starts} required={state === 'on'} /><Text label="Last day" name="ends" type="date" value={p?.ends} required={state === 'on'} />
      <Text label="Note" name="note" value={p?.note} wide placeholder="Anything to remember" /></div>
    <div className="ab-row"><Seg label="State" value={state} items={STATES} set={setState} className="ab-state" /><Switch on={!sure} set={(v) => setSure(!v)}>To confirm</Switch></div>
    <p className="soft ab-hint">{state === 'on' ? 'Counts toward the plan.' : 'Shown, but plans $0 until it runs.'} Only your plan changes, not the ad account.</p>
    <div className="ab-go"><button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button><button type="button" className="txt" onClick={done}>Cancel</button>{p && <Drop text="Take it out" busy={busy} go={drop} />}</div>
  </form>;
}

function OfferCard({ o, name, edit }: { o: Offer; name: string; edit: () => void }) {
  const by = o.spend_by ? shortDay(o.spend_by) : 'no last day', part = o.spend ? Math.min(100, (o.progress / o.spend) * 100) : 100;
  return <div className={`ab-offer ${o.status}`}>
    <div className="ab-top"><h4>{name}: {usd(o.credit)} credit{o.name && <small>{o.name}</small>}</h4><span className="ab-tags"><i className={`ab-tag st ${o.status}`}>{STATUS[o.status]}</i>{!o.sure && <i className="ab-tag sure">Terms to confirm</i>}</span></div>
    <p className="ab-cond">{o.spend ? <>Spend {usd(o.spend)}{o.spend_from ? ` from ${shortDay(o.spend_from)}` : ''} by {by}.</> : 'No spending needed.'}</p>
    {o.spend > 0 && <><i className="ab-bar" role="img" aria-label={`${usd(o.progress)} of ${usd(o.spend)} spent`}><u style={{ width: `${part}%` }} /></i>
      <p className="ab-prog"><b>{usd(o.progress)}</b> of {usd(o.spend)} spent{o.reached ? ', done' : o.daysLeft ? `; needs ${usd(o.need)} a day for ${o.daysLeft === 1 ? 'today' : `${o.daysLeft} days`}, the plan gives ${usd(o.planDaily)}${o.pace != null ? `, lately ${usd(o.pace)}` : ''}` : ''}.</p></>}
    <Nums l={[['Credit used', usd(o.used)], ['Left', usd(o.left)], ['Arrives', o.arrived ? shortDay(o.arrived) : o.arrives ? `about ${shortDay(o.arrives)}` : '–'], ['Ends', o.ends ? (o.expires ? shortDay(o.ends) : `about ${shortDay(o.ends)}`) : 'not known']]} />
    <p className="ab-pay">What you really pay on {name}: {usd(o.total)} planned{o.counted ? ` − ${usd(o.credit)} credit = ` : ', no credit counted: '}<b>{usd(o.pay)}</b>.</p>
    {o.note && <p className="soft ab-note">{o.note}</p>}
    <button type="button" className="txt" onClick={edit}>Change the offer</button>
  </div>;
}

function OfferForm({ o, nets, done }: { o?: Offer; nets: Data['nets']; done: () => void }) {
  const [sure, setSure] = useState(o?.sure ?? true), [busy, setBusy] = useState(false);
  const save = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.currentTarget)); send({ offer: { id: o?.id, ...f, sure } }, 'The offer is saved', done, setBusy); };
  const drop = () => o && send({ offer: { id: o.id, remove: true } }, 'The offer is taken away. The ad account didn\'t change', done, setBusy);
  return <form className="ab-form" onSubmit={save} aria-label={o ? 'Change the offer' : 'Add an offer'}>
    <div className="ab-fields"><Net value={o?.net} nets={nets} /><Text label="Name" name="name" value={o?.name} placeholder="Sign-up offer" /><Money label="Spend" name="spend" value={o?.spend} /><Money label="Credit" name="credit" value={o?.credit} required />
      <Text label="Spend from" name="spend_from" type="date" value={o?.spend_from} /><Text label="Spend by" name="spend_by" type="date" value={o?.spend_by} />
      <Text label="It arrived" name="arrived" type="date" value={o?.arrived} /><Text label="It ends" name="expires" type="date" value={o?.expires} /><Text label="Or lasts, in days" name="lasts" inputMode="numeric" value={o?.lasts} placeholder="60" />
      <Text label="Note" name="note" value={o?.note} wide placeholder="Its terms" /></div>
    <div className="ab-row"><Switch on={!sure} set={(v) => setSure(!v)}>Terms to confirm</Switch></div>
    <p className="soft ab-hint">"It arrived": the day the credit shows in the account. It pays for ads only from then on. Leave the end empty if it lasts a number of days from then.</p>
    <div className="ab-go"><button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button><button type="button" className="txt" onClick={done}>Cancel</button>{o && <Drop text="Take it away" busy={busy} go={drop} />}</div>
  </form>;
}
