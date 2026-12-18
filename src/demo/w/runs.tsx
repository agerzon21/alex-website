import { useCallback, useState } from 'react';
import { Btn, Chip, Field, Lnk, Phone, Said, Toast, Two, VERO, cx, money, useTimers } from '../bits';
import './runs.css';

/** Vero Photography: a couple asks for a date, signs and pays the deposit on her site, and Veronika sees the booking move along on her phone. */
const PACKS = [['full', 'Full day', 2400], ['half', 'Half day', 1800]] as const;
const DATES = [['jun12', 'Sat, June 12'], ['jun19', 'Sat, June 19'], ['jul3', 'Sat, July 3']] as const;
const DEPOSIT = 750;
type Step = 'ask' | 'sign' | 'pay' | 'done';
interface Row { id: string; who: string; what: string; when: string; signed: boolean; paid: boolean; cash?: boolean; fresh?: boolean }
const START: Row[] = [
  { id: 'lena', who: 'Lena Park', what: 'Portraits', when: 'May 8', signed: true, paid: false },
  { id: 'priya', who: 'Priya & Sam', what: 'Wedding, full day', when: 'Aug 21', signed: true, paid: true },
  { id: 'sofia', who: 'Sofia Reyes', what: 'Portraits', when: 'Sep 4', signed: false, paid: false },
];

export default function Demo() {
  const [step, setStep] = useState<Step>('ask'), [pack, setPack] = useState(''), [date, setDate] = useState(''), [name, setName] = useState('Maya & Jon');
  const [sig, setSig] = useState('Maya Brooks'), [rows, setRows] = useState<Row[]>(START), [pick, setPick] = useState('lena');
  const [side, setSide] = useState<0 | 1>(0), [ping, setPing] = useState<string | null>(null), later = useTimers(), hide = useCallback(() => setPing(null), []);
  const p = PACKS.find(([k]) => k === pack), d = DATES.find(([k]) => k === date), mine = rows.find((r) => r.id === 'new'), sel = rows.find((r) => r.id === pick) ?? rows[0];
  const tell = (t: string) => later(() => setPing(t), 500);
  const set = (id: string, ch: Partial<Row>) => setRows((l) => l.map((r) => (r.id === id ? { ...r, ...ch } : r)));

  const ask = () => {
    const who = name.trim() || 'A new couple';
    setRows((l) => [{ id: 'new', who, what: `Wedding, ${p![1].toLowerCase()}`, when: d![1].replace('Sat, ', ''), signed: false, paid: false, fresh: true }, ...l]);
    setPick('new'); setStep('sign'); tell(`New request: ${who}, ${d![1]}`);
  };
  const sign = () => { set('new', { signed: true }); setStep('pay'); tell(`${name.trim() || 'The couple'} signed the contract`); };
  const pay = () => { set('new', { paid: true }); setStep('done'); tell(`Deposit paid: ${money(DEPOSIT)} to your Stripe account`); };
  const cash = () => { setStep('done'); tell(`${name.trim() || 'The couple'} will pay the deposit in cash`); };
  const markPaid = () => { set(sel.id, { paid: true, cash: true }); };

  const client = (
    <Phone label="The client's phone">
      <div className="w-runs-app">
        <p className="w-runs-brand">{VERO.name}</p>
        {step === 'ask' && <>
          <h3>Book your date</h3>
          <div className="w-runs-group" role="group" aria-label="Package">{PACKS.map(([k, l, n]) => <Chip key={k} on={pack === k} onClick={() => setPack(k)}><span>{l}</span><small>{money(n)}</small></Chip>)}</div>
          <div className="w-runs-group" role="group" aria-label="Date">{DATES.map(([k, l]) => <Chip key={k} on={date === k} onClick={() => setDate(k)}>{l}</Chip>)}</div>
          <Field label="Your names" value={name} set={setName} autoComplete="off" />
          <Btn disabled={!pack || !date} onClick={ask}>Book this date</Btn>
        </>}
        {step === 'sign' && p && d && <>
          <h3>Sign the contract</h3>
          <div className="w-runs-doc"><p className="w-runs-sample">Sample text</p><p><b>{name}</b> book Vero Photography for a {p[1].toLowerCase()} on {d[1]}, 2027, for {money(p[2])}. A deposit of {money(DEPOSIT)} holds the date. The balance is due June 1.</p></div>
          <Field label="Type your full name to sign" value={sig} set={setSig} autoComplete="off" />
          <p className="w-runs-script" aria-hidden>{sig}</p>
          <Btn disabled={!sig.trim()} onClick={sign}>Sign</Btn>
        </>}
        {step === 'pay' && p && <>
          <h3>Pay the deposit</h3>
          <dl className="w-runs-sum"><div><dt>Total</dt><dd>{money(p[2])}</dd></div><div><dt>Deposit now</dt><dd><b>{money(DEPOSIT)}</b></dd></div><div><dt>Balance by June 1</dt><dd>{money(p[2] - DEPOSIT)}</dd></div></dl>
          <p className="w-runs-card"><span>Test card</span> 4242 4242 4242 4242 · 12/29</p>
          <Btn onClick={pay}>Pay {money(DEPOSIT)}</Btn>
          <Lnk onClick={cash}>We'll pay the deposit in cash</Lnk>
        </>}
        {step === 'done' && mine && d && <>
          <div className="w-runs-ok" aria-hidden>✓</div>
          <h3>{mine.paid ? 'Your date is booked' : 'Almost there'}</h3>
          <p className="w-runs-note">{!mine.paid ? `Veronika holds ${d[1]} for you until the cash deposit is in.` : mine.cash ? `${d[1]} is yours. Veronika marked your cash deposit as paid.` : `${d[1]} is yours. The signed contract and the receipt are in your email.`}</p>
          {p && <dl className="w-runs-sum"><div><dt>Contract</dt><dd>Signed</dd></div><div><dt>Deposit</dt><dd>{mine.paid ? `${money(DEPOSIT)} paid` : `${money(DEPOSIT)} open`}</dd></div><div><dt>Balance by June 1</dt><dd>{money(p[2] - DEPOSIT)}</dd></div></dl>}
        </>}
        {step !== 'ask' && <Btn quiet className="two-only" onClick={() => { setPing(null); setSide(1); }}>Switch to the owner</Btn>}
      </div>
    </Phone>
  );

  const owner = (
    <Phone label="The owner's phone" dark>
      <div className="w-runs-own">
        {ping && <Toast key={ping} gone={hide} onTap={() => { setPing(null); setSide(1); }}>{ping}</Toast>}
        <p className="w-runs-brand">Bookings</p>
        <ul className="w-runs-list">{rows.map((r) => (
          <li key={r.id}><button type="button" aria-pressed={r.id === sel.id} className={cx(r.fresh && 'new')} onClick={() => setPick(r.id)}>
            <span><b>{r.who}</b> {r.what}, {r.when}</span>
            <span className="w-runs-tags"><i className={cx(r.signed && 'on')}>{r.signed ? 'Contract signed' : 'Not signed yet'}</i><i className={cx(r.paid && 'on')}>{r.paid ? 'Deposit paid' : 'Deposit open'}</i></span>
          </button></li>
        ))}</ul>
        <div className="w-runs-detail">
          <p><b>{sel.who}</b>, {sel.when}</p>
          {sel.paid ? <Said>{sel.cash ? `Deposit of ${money(DEPOSIT)} paid in cash, marked by you.` : `Deposit of ${money(DEPOSIT)} paid by card, to your Stripe account.`}</Said>
            : sel.signed ? <><Said>Signed. The deposit is still open.</Said><Btn onClick={markPaid}>Mark the deposit paid</Btn></>
              : <Said>{sel.id === 'new' ? 'Asked for the date. The contract is waiting for their signature.' : 'The contract is waiting for a signature.'}</Said>}
        </div>
      </div>
    </Phone>
  );

  return <div className="w-runs"><Two a={client} b={owner} labels={['The client books, signs and pays', 'Veronika sees every booking']} at={side} set={setSide} /></div>;
}
