import { useCallback, useState } from 'react';
import { Btn, Field, Phone, Said, Toast, Two, VERO, money, useTimers } from '../bits';
import './pay.css';

/** Vero Photography: a made-up couple pays the deposit that holds the date, then the balance, and Veronika sees the money come in. */
const TOTAL = 2400, DEPOSIT = 750, BALANCE = TOTAL - DEPOSIT;
interface In { who: string; what: string; amount: number; when: string; fresh?: boolean }
const EARLIER: In[] = [{ who: 'Sofia Reyes', what: 'Portraits, deposit', amount: 120, when: 'Jan 9' }, { who: 'Priya & Sam', what: 'Wedding, deposit', amount: 750, when: 'Jan 6' }];
const OPEN_OTHERS = [['Sofia Reyes', 'Balance, due May 1', 360], ['Priya & Sam', 'Balance, due Aug 10', 1650]] as const;
type Stage = 'card' | 'deposit' | 'paid';

export default function Demo() {
  const [stage, setStage] = useState<Stage>('card'), [busy, setBusy] = useState(false), [card, setCard] = useState('4242 4242 4242 4242'), [exp, setExp] = useState('12 / 29'), [cvc, setCvc] = useState('123');
  const [arrived, setArrived] = useState<In[]>([]), [ping, setPing] = useState<In | null>(null), [side, setSide] = useState<0 | 1>(0), later = useTimers(), hide = useCallback(() => setPing(null), []);
  const pay = (what: 'deposit' | 'balance') => {
    setBusy(true);
    later(() => {
      const x: In = { who: 'Maya & Jon', what: what === 'deposit' ? 'Wedding, deposit' : 'Wedding, balance', amount: what === 'deposit' ? DEPOSIT : BALANCE, when: 'Today', fresh: true };
      setBusy(false); setStage(what === 'deposit' ? 'deposit' : 'paid');
      setArrived((a) => [x, ...a.map((y) => ({ ...y, fresh: false }))]);
      later(() => setPing(x), 500);
    }, 900);
  };
  const filled = card.replace(/\D/g, '').length >= 15 && exp.trim().length >= 4 && cvc.trim().length >= 3;
  const all = [...arrived, ...EARLIER], month = all.reduce((s, x) => s + x.amount, 0);
  const mine = stage === 'card' ? { what: `Full day. No deposit yet, so the date is not held.`, amount: TOTAL } : stage === 'deposit' ? { what: 'Balance, due June 1', amount: BALANCE } : null;
  const open = OPEN_OTHERS.reduce((s, [, , a]) => s + a, 0) + (stage === 'card' ? TOTAL : stage === 'deposit' ? BALANCE : 0);

  const client = (
    <Phone label="The client's phone">
      <div className="w-pay-app">
        <p className="w-pay-brand">{VERO.name}</p>
        {stage === 'card' ? <>
          <h3>Hold your date</h3>
          <dl className="w-pay-sum">
            <div><dt>Full day, June 12, 2027</dt><dd>{money(TOTAL)}</dd></div>
            <div className="now"><dt>Deposit today</dt><dd>{money(DEPOSIT)}</dd></div>
            <div><dt>Balance, due June 1</dt><dd>{money(BALANCE)}</dd></div>
          </dl>
          <div className="w-pay-card">
            <Field label="Card number" value={card} set={setCard} inputMode="numeric" autoComplete="off" />
            <div className="w-pay-two"><Field label="Expires" value={exp} set={setExp} autoComplete="off" /><Field label="CVC" value={cvc} set={setCvc} inputMode="numeric" autoComplete="off" /></div>
            <p className="w-pay-fake">A made-up test card. Nothing is charged in this demo.</p>
          </div>
          <Btn disabled={!filled || busy} onClick={() => pay('deposit')}>{busy ? 'Paying…' : `Pay deposit ${money(DEPOSIT)}`}</Btn>
        </> : <>
          <div className="w-pay-ok" aria-hidden>✓</div>
          <h3>{stage === 'paid' ? 'All paid. See you June 12!' : 'Your date is held'}</h3>
          <ol className="w-pay-line">
            <li className="done"><span><b>Deposit paid</b>Today, Visa ending 4242</span><em>{money(DEPOSIT)}</em></li>
            <li className={stage === 'paid' ? 'done' : 'next'}>
              <span><b>{stage === 'paid' ? 'Balance paid' : 'Balance due June 1'}</b>{stage === 'paid' ? 'Today, Visa ending 4242' : 'We send a reminder a week before.'}</span><em>{money(BALANCE)}</em>
              {stage === 'deposit' && <Btn disabled={busy} onClick={() => pay('balance')}>{busy ? 'Paying…' : 'Pay the balance'}</Btn>}
            </li>
            <li><span><b>Your wedding</b>Saturday, June 12, 2027</span></li>
          </ol>
          <Said>{stage === 'paid' ? 'A receipt for each payment is in your email.' : 'A receipt is in your email.'}</Said>
          <Btn quiet className="two-only" onClick={() => { setPing(null); setSide(1); }}>See Veronika's side</Btn>
        </>}
      </div>
    </Phone>
  );

  const owner = (
    <Phone label="Veronika's phone" dark>
      <div className="w-pay-own">
        {ping && <Toast key={ping.what} gone={hide} onTap={() => { setPing(null); setSide(1); }}><b>Payment received: {money(ping.amount)}</b><br />{ping.who}, {ping.what.toLowerCase()}</Toast>}
        <p className="w-pay-brand">Payments</p>
        <h3>To your Stripe account</h3>
        <p className="w-pay-big"><b>{money(month)}</b> received in January</p>
        <Said>{stage === 'card' ? 'Paid by card, straight to your own Stripe account.' : stage === 'deposit' ? 'The date is now held for Maya & Jon.' : 'Maya & Jon paid everything. Nobody had to ask.'}</Said>
        <ul className="w-pay-list" aria-label="Payments received">{all.map((x) => <li key={x.who + x.what} className={x.fresh ? 'new' : ''}><span><b>{x.who}</b>{x.what} · {x.when}</span><em>+{money(x.amount)}</em></li>)}</ul>
        <h4>Still open <small>{money(open)}</small></h4>
        <ul className="w-pay-list open" aria-label="Still open">
          {mine && <li><span><b>Maya & Jon</b>{mine.what}</span><em>{money(mine.amount)}</em></li>}
          {OPEN_OTHERS.map(([w, t, a]) => <li key={w}><span><b>{w}</b>{t}</span><em>{money(a)}</em></li>)}
        </ul>
      </div>
    </Phone>
  );
  return <div className="w-pay"><Two a={client} b={owner} labels={['The client pays', 'Veronika sees the money']} at={side} set={setSide} /></div>;
}
