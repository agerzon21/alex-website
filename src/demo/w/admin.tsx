import { useState } from 'react';
import { Browser, Btn, CLUB, Face, Field, Lnk, Phone, Seg, Toast, Two, useTimers } from '../bits';
import './admin.css';

/** Stride, the made-up running club app: Dana's own admin page. Today's numbers, the texts of the app, and who needs an answer. */
const Mark = ({ s = 28 }: { s?: number }) => (
  <svg width={s} height={s} viewBox="0 0 32 32" aria-hidden><rect width="32" height="32" rx="9" fill="#e4572e" /><path d="M8 21l5-8 4 5 6-8" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
const TIMES = [['6:30', '6:30'], ['7:00', '7:00'], ['7:30', '7:30']] as const;
type Time = (typeof TIMES)[number][0];
const QUESTION = "Hi! Is Saturday's run still on if it rains?";

export default function Demo() {
  const [hello, setHello] = useState('Morning, runners! Saturday we go long, so eat a good breakfast.'), [time, setTime] = useState<Time>('7:00');
  const [answer, setAnswer] = useState(''), [sent, setSent] = useState(''), [ping, setPing] = useState(false), [chat, setChat] = useState(false);
  const [flash, setFlash] = useState(0), [side, setSide] = useState<0 | 1>(0), [going, setGoing] = useState(false), later = useTimers();
  const show = () => { setChat(false); setFlash((f) => f + 1); setSide(1); };
  const reply = () => { const t = answer.trim(); if (!t) return; setSent(t); setAnswer(''); later(() => setPing(true), 600); later(() => setSide(1), 1100); };

  const page = (
    <Browser host={CLUB.host} path="/admin" className="w-admin-win">
      <div className="w-admin-page">
        <div><h3>Good morning, {CLUB.owner}</h3><p className="w-admin-dim">Today, Friday, March 5</p></div>
        <div className="w-admin-tiles">
          <p><b>3</b>new members</p><p><b>27</b>runs logged</p><p><b>{12 + (going ? 1 : 0)}</b>going Saturday</p><p className={sent ? '' : 'hot'}><b>{sent ? 0 : 1}</b>waiting for you</p>
        </div>
        <section className="w-admin-sec" aria-label="Change a text">
          <h4>Change a text</h4>
          <Field area label="Welcome text on the Today screen" value={hello} set={setHello} />
          <div className="w-admin-row" role="group" aria-label="Next group run"><span className="w-admin-dim">Saturday's run starts at</span><Seg label="Start time" options={TIMES} value={time} set={setTime} /></div>
          <div className="w-admin-row"><Btn quiet onClick={show}>See it in the app</Btn><span className="w-admin-dim">Changes show in the app at once.</span></div>
        </section>
        <section className="w-admin-sec" aria-label="Answer somebody">
          <h4>Answer somebody</h4>
          <div className="w-admin-msg"><Face name="Kit Rowe" /><div><b>Kit Rowe</b><span>{QUESTION}</span></div></div>
          {sent ? <p className="w-admin-ok" role="status">Answered: “{sent}” Kit sees it in the app.</p> : <>
            <Field label="Your answer" value={answer} set={setAnswer} placeholder="Write to Kit" autoComplete="off" onKeyDown={(e) => { if (e.key === 'Enter') reply(); }} />
            <div className="w-admin-row"><Btn disabled={!answer.trim()} onClick={reply}>Send the answer</Btn><Lnk onClick={() => setAnswer('Yes, rain or shine! We only stop for lightning.')}>Use the suggestion</Lnk></div>
          </>}
        </section>
      </div>
    </Browser>
  );
  const phone = (
    <Phone label="Kit's phone">
      {ping && <Toast onTap={() => { setPing(false); setChat(true); }} gone={() => setPing(false)}><b>Stride · {CLUB.owner} answered</b><br />{sent}</Toast>}
      <div className="w-admin-app">
        <p className="w-admin-brand"><Mark />Stride</p>
        {chat ? <>
          <Lnk onClick={() => setChat(false)}>‹ Today</Lnk>
          <h3>Messages</h3>
          <div className="w-admin-chat">
            <p className="w-admin-b me">{QUESTION}</p>
            {sent ? <p className="w-admin-b them"><small>{CLUB.owner}, Stride</small>{sent}</p> : <p className="w-admin-dim">{CLUB.owner} usually answers within a few hours.</p>}
          </div>
        </> : <>
          <h3>Today</h3>
          <p key={`h${flash}`} className={`w-admin-hello${flash ? ' w-admin-flash' : ''}`}>{hello.trim() || ' '}</p>
          <div key={`c${flash}`} className={`w-admin-card${flash ? ' w-admin-flash' : ''}`}>
            <p className="w-admin-kick">Next group run</p>
            <h4>Saturday long run</h4>
            <p>Sat, Mar 6 · {time} · Riverside loop</p>
            <Btn quiet={going} onClick={() => setGoing(!going)}>{going ? "You're in. Undo" : "I'm in"}</Btn>
          </div>
          <Lnk onClick={() => { setChat(true); setPing(false); }}>Messages{sent ? ' (1 new)' : ''}</Lnk>
        </>}
        <Btn quiet className="two-only" onClick={() => setSide(0)}>Back to the admin page</Btn>
      </div>
    </Phone>
  );
  return <div className="w-admin"><Two a={page} b={phone} labels={['Your admin page', "Kit's phone"]} at={side} set={setSide} /></div>;
}
