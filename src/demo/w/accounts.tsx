import { useState } from 'react';
import { Btn, Face, Field, Lnk, Phone, Said, Toast, Two, useTimers } from '../bits';
import './accounts.css';

/** Stride, the made-up running club app: no password, a code from an email, and an account people delete themselves. */
const Mark = ({ s = 28 }: { s?: number }) => (
  <svg width={s} height={s} viewBox="0 0 32 32" aria-hidden><rect width="32" height="32" rx="9" fill="#e4572e" /><path d="M8 21l5-8 4 5 6-8" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
type Screen = 'start' | 'code' | 'in' | 'sure';
interface Account { email: string; runs: [string, string][] }
const START: Account[] = [
  { email: 'maya.lin@example.com', runs: [['Sat, Feb 27', '10 km'], ['Thu, Feb 25', '6 km']] },
  { email: 'sam.okafor@example.com', runs: [['Sun, Feb 28', '12 km'], ['Thu, Feb 25', '6 km'], ['Tue, Feb 23', '5 km']] },
  { email: 'jon.price@example.com', runs: [['Tue, Feb 23', '5 km']] },
];
const MORE: [string, string][] = [['Fri, Mar 5', '6.4 km'], ['Thu, Mar 4', '7 km'], ['Wed, Mar 3', '4.2 km']];
const TIMES = ['9:41', '9:42', '9:43', '9:44', '9:45', '9:46', '9:47', '9:48', '9:49', '9:50'];

export default function Demo() {
  const [screen, setScreen] = useState<Screen>('start'), [email, setEmail] = useState('sam.okafor@example.com'), [sent, setSent] = useState(''), [typed, setTyped] = useState('');
  const [mail, setMail] = useState(false), [bad, setBad] = useState(false), [note, setNote] = useState(''), [db, setDb] = useState<Account[]>(START), [log, setLog] = useState<string[]>([]);
  const [busy, setBusy] = useState(false), [side, setSide] = useState<0 | 1>(0), later = useTimers();
  const who = email.trim().toLowerCase(), me = db.find((a) => a.email === who), ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(who);
  const say = (s: string) => setLog((l) => [s, ...l].slice(0, 5));
  const send = () => {
    const c = String(Math.floor(100000 + Math.random() * 900000));
    setSent(c); setTyped(''); setBad(false); setNote(''); setMail(false); setScreen('code'); say(`Code sent to ${who}`);
    later(() => setMail(true), 900);
  };
  const signIn = () => {
    if (typed !== sent) { setBad(true); return; }
    setMail(false);
    if (!me) { setDb((d) => [...d, { email: who, runs: [] }]); say(`New account: ${who}`); } else say(`${who} signed in`);
    setScreen('in');
  };
  const save = () => { setDb((d) => d.map((a) => (a.email === who ? { ...a, runs: [MORE[a.runs.length % MORE.length], ...a.runs] } : a))); say(`A run saved for ${who}`); };
  const out = () => { setScreen('start'); setNote('Signed out. Your runs wait here for next time.'); say(`${who} signed out`); };
  const wipe = () => {
    setBusy(true);
    later(() => { const n = me?.runs.length ?? 0; setDb((d) => d.filter((a) => a.email !== who)); say(`${who} and ${n} ${n === 1 ? 'run' : 'runs'} deleted`); setBusy(false); setScreen('start'); setNote('Your account and runs are gone.'); }, 800);
  };
  const boxes = Array.from({ length: 6 }, (_, i) => typed[i] ?? '');

  const phone = (
    <Phone label="Sam's phone">
      {mail && screen === 'code' && <Toast onTap={() => { setTyped(sent); setMail(false); setBad(false); }}><b>Mail · Stride</b><br />Your sign-in code is {sent.slice(0, 3)} {sent.slice(3)}. Tap to fill it in.</Toast>}
      <div className={`w-accounts-app${screen === 'code' ? ' wait' : ''}`}>
        <p className="w-accounts-brand"><Mark />Stride</p>
        {screen === 'start' && <>
          <h3>Sign in</h3>
          <p className="w-accounts-dim">Your runs stay with you on every phone. No password: we email you a code.</p>
          <Field label="Email" type="email" value={email} set={setEmail} autoComplete="off" />
          <Btn disabled={!ok} onClick={send}>Send me a code</Btn>
          {note && <p className="w-accounts-note" role="status">{note}</p>}
          {note && <Btn quiet className="two-only" onClick={() => setSide(1)}>See what the app keeps</Btn>}
        </>}
        {screen === 'code' && <>
          <h3>Check your email</h3>
          <p className="w-accounts-dim">We sent a 6-digit code to {who}. It works for 10 minutes.</p>
          <label className="w-accounts-code"><span>The code from the email</span>
            <span className="w-accounts-boxes" aria-hidden>{boxes.map((d, i) => <i key={i} className={i === Math.min(typed.length, 5) ? 'now' : ''}>{d}</i>)}</span>
            <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={typed} onChange={(e) => { setTyped(e.target.value.replace(/\D/g, '').slice(0, 6)); setBad(false); }} onKeyDown={(e) => { if (e.key === 'Enter' && typed.length === 6) signIn(); }} />
          </label>
          {bad && <p className="w-accounts-bad" role="alert">That code doesn't match. Check the email again.</p>}
          <Btn disabled={typed.length < 6} onClick={signIn}>Sign in</Btn>
          <div className="w-accounts-links"><Lnk onClick={send}>Send a new code</Lnk><Lnk onClick={() => { setScreen('start'); setMail(false); }}>Use another email</Lnk></div>
        </>}
        {screen === 'in' && me && <>
          <div className="w-accounts-me"><Face name={who.startsWith('sam') ? 'Sam Okafor' : who} size={52} /><div><b>{who.startsWith('sam') ? 'Sam Okafor' : 'Welcome!'}</b><span className="w-accounts-dim">{who}</span></div></div>
          <h3>Your saved runs</h3>
          <ul className="w-accounts-runs">{me.runs.length ? me.runs.map(([d, k], i) => <li key={`${d}${i}`}>{d}<span>{k}</span></li>) : <li className="none">Nothing saved yet. A new account starts empty.</li>}</ul>
          <Btn quiet onClick={save}>Save today's run</Btn>
          <Btn quiet className="two-only" onClick={() => setSide(1)}>See what the app keeps</Btn>
          <div className="w-accounts-foot"><Lnk onClick={out}>Sign out</Lnk><Lnk className="w-accounts-del" onClick={() => setScreen('sure')}>Delete the account</Lnk></div>
        </>}
        {screen === 'sure' && <>
          <h3>Delete your account?</h3>
          <p className="w-accounts-warn">This removes {who} and your {me?.runs.length ?? 0} saved runs from Stride for good. It can't be undone.</p>
          <Btn className="w-accounts-red" disabled={busy} onClick={wipe}>{busy ? 'Deleting…' : 'Delete it for good'}</Btn>
          <Btn quiet disabled={busy} onClick={() => setScreen('in')}>Keep my account</Btn>
        </>}
      </div>
    </Phone>
  );
  const keeps = (
    <div className="w-accounts-db">
      <h3>What Stride keeps</h3>
      <p className="w-accounts-dim">Only an email and the runs. No password is stored, because there is none.</p>
      <ul className="w-accounts-table">{db.map((a) => <li key={a.email} className={a.email === who ? 'me' : ''}><b>{a.email}</b><span>{a.runs.length} saved {a.runs.length === 1 ? 'run' : 'runs'}</span></li>)}</ul>
      {log.length ? <ol className="w-accounts-log" aria-label="What just happened">{log.map((l, i) => <li key={`${log.length - i}`}><time>{TIMES[Math.min(log.length - 1 - i, 9)]}</time>{l}</li>)}</ol> : <Said>Sign in on the phone and watch this list.</Said>}
    </div>
  );
  return <div className="w-accounts"><Two a={phone} b={keeps} labels={["Sam's phone", 'What the app keeps']} at={side} set={setSide} /></div>;
}
