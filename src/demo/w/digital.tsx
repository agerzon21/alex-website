import { useState, type ReactNode } from 'react';
import { Btn, Chip, Lnk, Phone, Two, cx, money, useTimers } from '../bits';
import './digital.css';

/** Stride, the made-up running club app: Stride Plus unlocks training plans, paid through Apple or Google, and comes back on another phone. */
const Mark = ({ s = 28 }: { s?: number }) => (
  <svg width={s} height={s} viewBox="0 0 32 32" aria-hidden><rect width="32" height="32" rx="9" fill="#e4572e" /><path d="M8 21l5-8 4 5 6-8" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
const Lock = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>;
const Run = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden><path d="M5 19c5 0 3-7 7-7s2-6 7-6" /><circle cx="5" cy="19" r="2" /><circle cx="19" cy="6" r="2" /></svg>;
type Plan = 'month' | 'year';
const PRICE: Record<Plan, [number, string, string]> = { month: [4.99, 'Monthly', 'per month'], year: [39.99, 'Yearly', 'per year'] };
const LOCKED = [['plans', 'Training plans', 'From a first 5K to a marathon'], ['pace', 'Race pace calculator', 'Your time for any distance']] as const;
type Sheet = null | 'pay' | 'store' | 'wait' | 'done';

export default function Demo() {
  const [bought, setBought] = useState<Plan | null>(null), [side, setSide] = useState<0 | 1>(0);
  return (
    <div className="w-digital">
      <Two labels={['Your phone', 'Your other phone']} at={side} set={setSide}
        a={<Club label="Your phone" mine={bought} buy={setBought} other={() => setSide(1)} />}
        b={<Club label="Your other phone" mine={bought} buy={setBought} second />} />
    </div>
  );
}

function Club({ label, mine, buy, other, second }: { label: string; mine: Plan | null; buy: (p: Plan) => void; other?: () => void; second?: boolean }) {
  const [on, setOn] = useState(false), [sheet, setSheet] = useState<Sheet>(null), [plan, setPlan] = useState<Plan>('year'), [open, setOpen] = useState(false);
  const [restore, setRestore] = useState<'' | 'wait' | 'yes' | 'none'>(''), later = useTimers();
  const tap = () => { if (on) setOpen(true); else setSheet('pay'); };
  const confirm = () => { setSheet('wait'); later(() => setSheet('done'), 1000); later(() => { buy(plan); setOn(true); setSheet(null); setOpen(true); }, 1900); };
  const doRestore = () => { setRestore('wait'); later(() => { if (mine) { setOn(true); setRestore('yes'); } else setRestore('none'); }, 1000); };
  let body: ReactNode;
  if (open) body = <>
    <Lnk onClick={() => setOpen(false)}>‹ Back</Lnk>
    <h3>Training plans</h3>
    <ul className="w-digital-plans">{[['First 5K', '6 weeks, 3 runs a week', 40], ['10K in 8 weeks', 'Started Mar 1', 12], ['Half marathon', '12 weeks, 4 runs a week', 0]].map(([n, d, p]) => (
      <li key={n as string}><b>{n}</b><span className="w-digital-dim">{d}</span><span className="w-digital-bar" role="img" aria-label={`${p}% done`}><i style={{ width: `${p}%` }} /></span></li>
    ))}</ul>
    <p className="w-digital-dim">Race pace for 10 km in 55 min: 5:30 per km.</p>
  </>;
  else body = <>
    <h3>{second ? 'Hello again' : 'Today'}</h3>
    {second && !on ? <p className="w-digital-dim">Same store account, a new phone. Stride Plus isn't here yet.</p> : null}
    <ul className="w-digital-tiles">
      <li><div className="w-digital-tile"><span className="ic"><Run /></span><span><b>Saturday long run</b><small>Sat 7:00 · Riverside loop</small></span></div></li>
      <li><div className="w-digital-tile"><span className="ic"><Run /></span><span><b>Your runs</b><small>3 this week · 23 km</small></span></div></li>
      {LOCKED.map(([k, n, d]) => (
        <li key={k}><button type="button" className={cx('w-digital-tile', !on && 'locked')} onClick={tap} aria-label={on ? n : `${n}, locked. Part of Stride Plus`}>
          <span className="ic">{on ? <Run /> : <Lock />}</span><span><b>{n}</b><small>{on ? 'Open' : `Stride Plus · ${d}`}</small></span><span className="go" aria-hidden>›</span>
        </button></li>
      ))}
    </ul>
    <div className="w-digital-restore">
      {restore === 'yes' && <p className="w-digital-ok" role="status">Restored: Stride Plus, {mine === 'year' ? 'yearly' : 'monthly'}. Everything is open.</p>}
      {restore === 'none' && <p className="w-digital-dim" role="status">Nothing to restore on this store account yet. Unlock it on the first phone.</p>}
      {on && !second ? <><p className="w-digital-ok" role="status">Stride Plus is yours, {mine === 'year' ? 'yearly' : 'monthly'}.</p>{other && <Btn quiet className="two-only" onClick={other}>Go to the other phone</Btn>}</> : null}
      {!on && (second ? <Btn disabled={restore === 'wait'} onClick={doRestore}>{restore === 'wait' ? 'Checking with the store…' : 'Restore purchases'}</Btn> : <Lnk disabled={restore === 'wait'} onClick={doRestore}>{restore === 'wait' ? 'Checking…' : 'Restore purchases'}</Lnk>)}
    </div>
  </>;
  return (
    <Phone label={label}>
      <div className="w-digital-app">
        <div className="w-digital-top"><p className="w-digital-brand"><Mark />Stride</p>{on ? <span className="w-digital-plus">Plus</span> : null}</div>
        {body}
        {sheet && <div className="w-digital-dimmer">
          {sheet === 'pay' ? (
            <div className="w-digital-sheet" role="dialog" aria-label="Stride Plus">
              <h4>Unlock Stride Plus</h4>
              <ul><li>Training plans for 5K to marathon</li><li>The race pace calculator</li><li>Keeps your club's app going</li></ul>
              <div className="w-digital-pick" role="group" aria-label="Plan">{(['month', 'year'] as const).map((k) => (
                <Chip key={k} on={plan === k} onClick={() => setPlan(k)}><span>{PRICE[k][1]}</span><b>{money(PRICE[k][0])}</b><small>{k === 'year' ? 'Save 33%' : PRICE[k][2]}</small></Chip>
              ))}</div>
              <Btn autoFocus onClick={() => setSheet('store')}>Unlock</Btn>
              <p className="w-digital-fine">Paid through Apple or Google with the account on this phone, as the stores require. Cancel any time in your phone's settings.</p>
              <Lnk onClick={() => setSheet(null)}>Not now</Lnk>
            </div>
          ) : (
            <div className="w-digital-store" role="dialog" aria-label="The store">
              <p className="w-digital-sys"><span>The phone's store</span>{sheet === 'store' ? <Lnk onClick={() => setSheet('pay')}>Cancel</Lnk> : null}</p>
              {sheet === 'done' ? <p className="w-digital-done" role="status"><i aria-hidden>✓</i>Done</p> : <>
                <dl><dt>What</dt><dd>Stride Plus, {PRICE[plan][1].toLowerCase()}</dd><dt>Price</dt><dd>{money(PRICE[plan][0])} {PRICE[plan][2]}</dd><dt>Account</dt><dd>sam.okafor@example.com</dd></dl>
                <p className="w-digital-fine">Paid with the card saved in your store account. Renews until you cancel.</p>
                <Btn autoFocus disabled={sheet === 'wait'} onClick={confirm}>{sheet === 'wait' ? 'Paying…' : 'Confirm'}</Btn>
              </>}
            </div>
          )}
        </div>}
      </div>
    </Phone>
  );
}
