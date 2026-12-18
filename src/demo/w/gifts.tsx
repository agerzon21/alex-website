import { useState } from 'react';
import { Btn, Browser, Chip, Field, Lnk, Phone, STUDIO, Said, Toast, Two, money, useTimers } from '../bits';
import './gifts.css';

/** Clayhouse, the made-up pottery studio: somebody buys a gift card and sends it, and the person who gets it pays with the code. */
const AMOUNTS = [45, 85, 120, 180] as const;
/** What Rosa puts in her basket with the card. */
const CLASS = { name: 'Wheel basics, one evening', price: 68 };
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const part = (n: number) => Array.from({ length: n }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');

export default function Demo() {
  const [amt, setAmt] = useState<number | 'other'>(85), [other, setOther] = useState('65'), [from, setFrom] = useState('Sam'), [to, setTo] = useState('Rosa');
  const [note, setNote] = useState('Happy birthday! An evening on the wheel, on me.'), [card, setCard] = useState<{ code: string; value: number; from: string; to: string; note: string } | null>(null);
  const [side, setSide] = useState<0 | 1>(0), [ping, setPing] = useState(false), [view, setView] = useState<'mail' | 'card' | 'pay'>('mail'), later = useTimers();
  const [typed, setTyped] = useState(''), [used, setUsed] = useState(false), [wrong, setWrong] = useState(false), [paid, setPaid] = useState(false);
  const value = amt === 'other' ? Math.round(Number(other)) : amt, ok = Number.isFinite(value) && value >= 15 && value <= 750 && !!to.trim() && !!from.trim();
  const buy = () => {
    setCard({ code: `CLAY-${part(4)}-${part(2)}`, value, from: from.trim(), to: to.trim(), note: note.trim() });
    setView('mail'); setUsed(false); setTyped(''); setPaid(false); setWrong(false);
    later(() => setPing(true), 700);
  };
  const apply = () => {
    const good = !!card && typed.trim().toUpperCase().replace(/\s+/g, '') === card.code;
    setWrong(!good); setUsed(good);
  };
  const off = card && used ? Math.min(card.value, CLASS.price) : 0, due = CLASS.price - off, rest = card && used ? card.value - off : 0;

  const buyer = (
    <Browser host={STUDIO.host} path="/gift-cards">
      <div className="w-gifts-site">
        <p className="w-gifts-brand">{STUDIO.name}</p>
        <h3>Give an evening with clay</h3>
        <div className="w-gifts-amts" role="group" aria-label="Amount">
          {AMOUNTS.map((a) => <Chip key={a} on={amt === a} onClick={() => setAmt(a)}>{money(a)}</Chip>)}
          <Chip on={amt === 'other'} onClick={() => setAmt('other')}>Other</Chip>
        </div>
        {amt === 'other' && <Field label="Amount in dollars (15 to 750)" value={other} set={setOther} type="number" inputMode="numeric" min={15} max={750} />}
        <div className="w-gifts-two"><Field label="From" value={from} set={setFrom} autoComplete="off" /><Field label="To" value={to} set={setTo} autoComplete="off" /></div>
        <Field label="A note" value={note} set={setNote} area />
        <Btn onClick={buy} disabled={!ok}>{ok ? `Buy the gift card: ${money(value)}` : 'Buy the gift card'}</Btn>
        {card && <Said>Paid {money(card.value)}. The card is on its way to {card.to} by email.</Said>}
        {card && <Btn quiet className="two-only" onClick={() => { setPing(false); setSide(1); setView('card'); }}>See the email {card.to} gets</Btn>}
      </div>
    </Browser>
  );
  const getter = (
    <Phone label={`${to || 'Rosa'}'s phone`}>
      <div className="w-gifts-ph">
        {ping && card && view === 'mail' && <Toast onTap={() => { setPing(false); setView('card'); }} gone={() => setPing(false)}><b>{STUDIO.name}</b><br />{card.from} sent you a gift card</Toast>}
        {view === 'mail' && <>
          <p className="w-gifts-brand">Inbox</p>
          <ul className="w-gifts-inbox">
            {card && <li><button type="button" className="w-gifts-msg new" onClick={() => { setPing(false); setView('card'); }}><b>{STUDIO.name}</b><span>{card.from} sent you a gift card</span></button></li>}
            <li><div className="w-gifts-msg"><b>Library</b><span>Your book is ready to pick up</span></div></li>
            <li><div className="w-gifts-msg"><b>Mom</b><span>Photos from Sunday</span></div></li>
          </ul>
          {!card && <Said>Nothing from {STUDIO.name} yet. Buy the card on the site.</Said>}
        </>}
        {view === 'card' && card && <>
          <Lnk onClick={() => setView('mail')}>‹ Inbox</Lnk>
          <p className="w-gifts-from">From <b>{STUDIO.name}</b>, for {card.to}</p>
          <div className="w-gifts-card">
            <svg className="w-gifts-pot" viewBox="0 0 60 60" aria-hidden><path d="M18 14h24l-3 7c7 4 11 11 11 19 0 9-8 14-20 14S10 49 10 40c0-8 4-15 11-19z" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" /></svg>
            <p className="w-gifts-cbrand">{STUDIO.name} gift card</p>
            <p className="w-gifts-val">{money(card.value)}</p>
            <p className="w-gifts-for">For {card.to}, from {card.from}</p>
            {card.note && <p className="w-gifts-note">“{card.note}”</p>}
            <p className="w-gifts-code"><small>Code</small><span>{card.code}</span></p>
          </div>
          <Btn onClick={() => setView('pay')}>Use the code at checkout</Btn>
        </>}
        {view === 'pay' && card && <>
          <Lnk onClick={() => setView('card')}>‹ The card</Lnk>
          <p className="w-gifts-brand">{STUDIO.name} · Checkout</p>
          <dl className="w-gifts-sum">
            <dt>{CLASS.name}</dt><dd>{money(CLASS.price)}</dd>
            {used && <><dt>Gift card {card.code}</dt><dd>−{money(off)}</dd></>}
            <dt className="tot">To pay</dt><dd className="tot">{money(due)}</dd>
          </dl>
          {!used ? <>
            <Field label="Gift card code" value={typed} set={(v) => { setTyped(v); setWrong(false); }} autoComplete="off" autoCapitalize="characters" spellCheck={false} />
            <div className="w-gifts-row"><Lnk onClick={() => { setTyped(card.code); setWrong(false); }}>Paste the code</Lnk><Btn onClick={apply} disabled={!typed.trim()}>Use the code</Btn></div>
            {wrong && <p className="w-gifts-wrong" role="alert">That code doesn't match a gift card. Check the email.</p>}
          </> : !paid ? <>
            <p className="w-gifts-left" role="status">Left on the card after this: <b>{money(rest)}</b></p>
            <Btn onClick={() => setPaid(true)}>{due > 0 ? `Pay ${money(due)} by card` : 'Book it'}</Btn>
          </> : <div className="w-gifts-done" role="status"><b>Booked.</b> {rest > 0 ? `${money(rest)} stays on the card for next time.` : due > 0 ? `The card covered ${money(off)}, and ${money(due)} went on your card.` : 'The card covered all of it.'}</div>}
        </>}
      </div>
    </Phone>
  );
  return <div className="w-gifts"><Two a={buyer} b={getter} labels={[`${from || 'Sam'} buys a gift card`, `${to || 'Rosa'} gets it`]} at={side} set={setSide} /></div>;
}
