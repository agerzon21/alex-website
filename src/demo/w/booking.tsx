import { useState } from 'react';
import { Btn, Chip, Field, Lnk, Phone, SALON, Said, Toast, Two, money, useTimers } from '../bits';
import './booking.css';

/** Curlew, the made-up salon: a client books on their phone, and the owner's day fills up. */
const SERVICES = [['cut', 'Haircut', 45, 45], ['color', 'Color', 120, 90], ['blow', 'Blow-dry', 35, 30]] as const;
const DAYS = ['Tue 8', 'Wed 9', 'Thu 10', 'Fri 11', 'Sat 12'], TIMES = ['9:00', '10:30', '12:00', '14:00', '15:30', '17:00'];
/** What is taken already, by day. */
const TAKEN: Record<string, { at: string; who: string; what: string }[]> = {
  'Tue 8': [{ at: '10:30', who: 'Priya S.', what: 'Color' }, { at: '15:30', who: 'Tom B.', what: 'Haircut' }],
  'Wed 9': [{ at: '9:00', who: 'Ana R.', what: 'Blow-dry' }, { at: '12:00', who: 'Leo M.', what: 'Haircut' }, { at: '14:00', who: 'June K.', what: 'Color' }],
  'Thu 10': [{ at: '17:00', who: 'Sam O.', what: 'Haircut' }],
  'Fri 11': [{ at: '9:00', who: 'Mia T.', what: 'Color' }, { at: '10:30', who: 'Eli W.', what: 'Blow-dry' }],
  'Sat 12': [{ at: '12:00', who: 'Rosa D.', what: 'Haircut' }, { at: '14:00', who: 'Kai L.', what: 'Haircut' }, { at: '15:30', who: 'Noor F.', what: 'Color' }],
};
type Step = 'what' | 'when' | 'you' | 'done';
interface Booked { what: string; day: string; at: string; name: string }

export default function Demo() {
  const [step, setStep] = useState<Step>('what'), [what, setWhat] = useState(''), [day, setDay] = useState('Thu 10'), [at, setAt] = useState(''), [name, setName] = useState('Alex Rivera');
  const [mine, setMine] = useState<Booked | null>(null), [side, setSide] = useState<0 | 1>(0), [ping, setPing] = useState(false), [mail, setMail] = useState(false), later = useTimers();
  const s = SERVICES.find(([k]) => k === what), taken = (d: string) => (TAKEN[d] ?? []).map((x) => x.at);
  const book = () => { setMine({ what: s![1], day, at, name: name.trim() || 'A new client' }); setStep('done'); later(() => setPing(true), 700); };
  const cancel = () => { setMine(null); setMail(false); setPing(false); setStep('what'); setWhat(''); setAt(''); };
  const owner = mine ? [...(TAKEN[mine.day] ?? []), { at: mine.at, who: mine.name, what: mine.what, mine: true }].sort((a, b) => TIMES.indexOf(a.at) - TIMES.indexOf(b.at)) : TAKEN[day] ?? [];

  const client = (
    <Phone label="The client's phone">
      <div className="w-booking-app">
        <p className="w-booking-brand">{SALON.name}</p>
        {step === 'what' && <>
          <h3>What would you like?</h3>
          <ul className="w-booking-list">{SERVICES.map(([k, n, p, m]) => <li key={k}><Chip on={what === k} onClick={() => setWhat(k)}><span>{n}</span><small>{m} min · {money(p)}</small></Chip></li>)}</ul>
          <Btn disabled={!what} onClick={() => setStep('when')}>Pick a time</Btn>
        </>}
        {step === 'when' && <>
          <h3>{s?.[1]}: when?</h3>
          <div className="w-booking-days" role="group" aria-label="Day">{DAYS.map((d) => <Chip key={d} on={d === day} onClick={() => { setDay(d); setAt(''); }}>{d}</Chip>)}</div>
          <div className="w-booking-times" role="group" aria-label="Time">{TIMES.map((t) => { const off = taken(day).includes(t); return <Chip key={t} on={t === at} disabled={off} onClick={() => setAt(t)} aria-label={off ? `${t}, taken` : t}>{off ? <s>{t}</s> : t}</Chip>; })}</div>
          <div className="w-booking-row"><Lnk onClick={() => setStep('what')}>Back</Lnk><Btn disabled={!at} onClick={() => setStep('you')}>Next</Btn></div>
        </>}
        {step === 'you' && <>
          <h3>Almost done</h3>
          <p className="w-booking-sum">{s?.[1]}, June {day.split(' ')[1]} at {at}</p>
          <Field label="Your name" value={name} set={setName} autoComplete="off" />
          <Field label="Your email" value="alex@example.com" set={() => {}} readOnly />
          <div className="w-booking-row"><Lnk onClick={() => setStep('when')}>Back</Lnk><Btn onClick={book}>Book it</Btn></div>
        </>}
        {step === 'done' && mine && <>
          <div className="w-booking-ok" aria-hidden>✓</div>
          <h3>See you {mine.day.split(' ')[0] === 'Sat' ? 'on Saturday' : `on ${mine.day}`}!</h3>
          <p className="w-booking-sum">{mine.what}, June {mine.day.split(' ')[1]} at {mine.at}. A confirmation is in your email, with a calendar entry.</p>
          <div className="w-booking-col">
            <Btn quiet onClick={() => setMail(true)}>Show the reminder email</Btn>
            <Btn quiet className="two-only" onClick={() => { setPing(false); setSide(1); }}>See the owner's day</Btn>
            {mail && <div className="w-booking-mail"><p><b>Tomorrow at {mine.at}</b>: your {mine.what.toLowerCase()} at {SALON.name}.</p><p>Need another time? <Lnk onClick={cancel}>Cancel or move it</Lnk></p></div>}
          </div>
        </>}
      </div>
    </Phone>
  );
  const you = (
    <Phone label="The owner's phone" dark>
      <div className="w-booking-own">
        {ping && mine && <Toast onTap={() => { setPing(false); setSide(1); }}><b>New booking</b><br />{mine.name}, {mine.what}, {mine.day} at {mine.at}</Toast>}
        <p className="w-booking-brand">Your day</p>
        <h3>{mine ? mine.day : day}, June</h3>
        <ol className="w-booking-cal">{TIMES.map((t) => { const b = owner.find((x) => x.at === t); return <li key={t} className={b && 'mine' in b ? 'new' : b ? 'busy' : ''}><time>{t}</time>{b ? <span><b>{b.who}</b> {b.what}</span> : <span className="w-booking-free">Free</span>}</li>; })}</ol>
        <Said>{mine ? `${mine.name} booked online. The reminder goes out the day before by itself.` : 'Bookings appear here the moment they are made.'}</Said>
      </div>
    </Phone>
  );
  return <div className="w-booking"><Two a={client} b={you} labels={['The client books', 'You see your day']} at={side} set={setSide} /></div>;
}
