import { useState } from 'react';
import { Btn, Browser, Chip, Field, Lnk, SALON, Said, Seg, cx, money } from '../bits';
import './website-plus.css';

/** Curlew, the made-up salon, twice: a website with a contact form, and the same site where people book a time and pay a deposit. No price of ours stands here. */
const SERVICES = [['cut', 'Haircut', 45], ['color', 'Color', 120], ['blow', 'Blow-dry', 38]] as const;
const DAYS = ['Wed 9', 'Thu 10', 'Fri 11', 'Sat 12'], TIMES = ['9:00', '10:30', '12:00', '14:00', '15:30', '17:00'];
const TAKEN: Record<string, string[]> = { 'Wed 9': ['9:00', '14:00'], 'Thu 10': ['10:30', '17:00'], 'Fri 11': ['9:00', '12:00', '15:30'], 'Sat 12': ['10:30', '12:00', '14:00'] };
const DEPOSIT = 15;
type Kind = 'site' | 'book';

export default function Demo() {
  const [kind, setKind] = useState<Kind>('site');
  const [name, setName] = useState('Alex Rivera'), [contact, setContact] = useState('alex@example.com'), [msg, setMsg] = useState('Hi! Do you have time for a haircut on Thursday afternoon?'), [sent, setSent] = useState(false);
  const [svc, setSvc] = useState('cut'), [day, setDay] = useState('Thu 10'), [at, setAt] = useState(''), [step, setStep] = useState<'pick' | 'pay' | 'done'>('pick');
  const s = SERVICES.find(([k]) => k === svc)!;

  const head = (
    <header className="w-website-plus-head">
      <p className="w-website-plus-brand">{SALON.name}</p>
      <h3>Haircuts and color in a small, bright salon</h3>
      <ul className="w-website-plus-menu">{SERVICES.map(([k, n, p]) => <li key={k}><span>{n}</span><b>{money(p)}</b></li>)}</ul>
    </header>
  );
  return (
    <div className="w-website-plus">
      <Seg label="Which site" className="w-website-plus-seg" options={[['site', 'A website'], ['book', 'With booking']] as const} value={kind} set={setKind} />
      <Browser host={SALON.host} path={kind === 'site' ? '/contact' : '/book'}>
        <div className="w-website-plus-site">
          {head}
          {kind === 'site' ? (
            <section className="w-website-plus-box" aria-label="Contact">
              <h4>Write to {SALON.owner}</h4>
              {sent ? (
                <div className="w-website-plus-done" role="status">
                  <div className="w-website-plus-ok" aria-hidden>✓</div>
                  <p><b>Thanks, {name.trim().split(' ')[0] || 'there'}!</b> {SALON.owner} will get back to you.</p>
                  <p className="w-website-plus-soft">Then you write back and forth until you find a time.</p>
                  <Lnk onClick={() => setSent(false)}>Write another message</Lnk>
                </div>
              ) : <>
                <div className="w-website-plus-two"><Field label="Your name" value={name} set={setName} autoComplete="off" /><Field label="Email or phone" value={contact} set={setContact} autoComplete="off" /></div>
                <Field label="Message" value={msg} set={setMsg} area />
                <Btn onClick={() => setSent(true)} disabled={!name.trim() || !contact.trim() || !msg.trim()}>Send</Btn>
              </>}
            </section>
          ) : (
            <section className="w-website-plus-box" aria-label="Book">
              {step === 'pick' && <>
                <h4>Book a time</h4>
                <div className="w-website-plus-chips" role="group" aria-label="Service">{SERVICES.map(([k, n]) => <Chip key={k} on={svc === k} onClick={() => setSvc(k)}>{n}</Chip>)}</div>
                <div className="w-website-plus-days" role="group" aria-label="Day">{DAYS.map((d) => <Chip key={d} on={d === day} onClick={() => { setDay(d); setAt(''); }}>{d}</Chip>)}</div>
                <div className="w-website-plus-times" role="group" aria-label="Time">{TIMES.map((t) => { const off = TAKEN[day].includes(t); return <Chip key={t} on={t === at} disabled={off} onClick={() => setAt(t)} aria-label={off ? `${t}, taken` : t}>{off ? <s>{t}</s> : t}</Chip>; })}</div>
                <Btn onClick={() => setStep('pay')} disabled={!at}>{at ? `Next: ${day} at ${at}` : 'Pick a free time'}</Btn>
              </>}
              {step === 'pay' && <>
                <h4>{s[1]}, {day} at {at}</h4>
                <dl className="w-website-plus-sum"><dt>{s[1]}</dt><dd>{money(s[2])}</dd><dt>Deposit now</dt><dd>{money(DEPOSIT)}</dd><dt>At the salon</dt><dd>{money(s[2] - DEPOSIT)}</dd></dl>
                <Field label="Card (made up)" value="4242 4242 4242 4242" set={() => {}} readOnly />
                <div className="w-website-plus-row"><Lnk onClick={() => setStep('pick')}>Back</Lnk><Btn onClick={() => setStep('done')}>Pay {money(DEPOSIT)} and book</Btn></div>
              </>}
              {step === 'done' && (
                <div className="w-website-plus-done" role="status">
                  <div className="w-website-plus-ok" aria-hidden>✓</div>
                  <p><b>Booked: {s[1]}, {day} at {at}.</b></p>
                  <p className="w-website-plus-soft">{money(DEPOSIT)} deposit paid, {money(s[2] - DEPOSIT)} at the salon. The confirmation and a reminder come by email.</p>
                  <Lnk onClick={() => { setStep('pick'); setAt(''); }}>Book another time</Lnk>
                </div>
              )}
            </section>
          )}
        </div>
      </Browser>
      <p className={cx('w-website-plus-note', kind)}>{kind === 'site'
        ? <><b>A website:</b> people read, then write. {SALON.owner} answers each message and finds a time with them.</>
        : <><b>With booking:</b> people pick a free time and pay a deposit right away. {SALON.owner} only sees it in her day.</>}</p>
      {kind === 'site' && sent && <Said>Next, switch to “With booking” to see the same visit end in a booking.</Said>}
    </div>
  );
}
