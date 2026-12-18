import { useState } from 'react';
import { Btn, Browser, Field, Lnk, Said, Seg } from '../bits';
import './strict-sites.css';

/** Linden Physio, a made-up physiotherapy practice: the site shows what it offers and helps people reach it, and keeps health details out. */
const PHYSIO = { name: 'Linden Physio', host: 'lindenphysio.com', phone: '(555) 014-2290', tel: '+15550142290' };
const SERVICES = ['Back and neck', 'Sports injuries', 'After an operation', 'Pelvic health'];
const TIMES = [['morning', 'Morning'], ['midday', 'Midday'], ['afternoon', 'Afternoon']] as const;
type Time = (typeof TIMES)[number][0];
const EXAMPLE = 'Hi, my knee still hurts since my operation in March. Can someone call me about a first visit?';
/** Words that usually mean a health detail. Only a gentle check: whatever it finds stays out of what is sent. */
const HEALTH = /\b(pain\w*|hurts?|hurting|ache\w*|sore|injur\w*|surgery|operation|operated|diagnos\w*|sprain\w*|fractur\w*|broken|torn|tear|knee|neck|shoulder|hip|ankle|wrist|spine|disc|arthritis|sciatica|medication\w*|medicine|pills?|ibuprofen|mri|x-?ray|scan|pregnan\w*|my back|symptom\w*|condition)\b/i;
const KEPT = ['Your name', 'Your phone number', 'A good time to call', 'A short message without health details'];
const OUT = ['Medical records and reports', 'Insurance numbers', 'Diagnoses and symptoms', 'Medications', 'Dates of birth', 'Photos or scans'];

export default function Demo() {
  const [name, setName] = useState('Jamie Cole'), [phone, setPhone] = useState('(555) 013-4471'), [time, setTime] = useState<Time>('morning');
  const [writing, setWriting] = useState(false), [msg, setMsg] = useState(''), [sent, setSent] = useState<null | { name: string; time: string; kept: boolean }>(null), [panel, setPanel] = useState<'' | 'out' | 'call'>('');
  const health = writing && HEALTH.test(msg), ok = !!name.trim() && phone.replace(/\D/g, '').length >= 7;
  const send = () => setSent({ name: name.trim().split(' ')[0], time: TIMES.find(([k]) => k === time)![1].toLowerCase(), kept: writing && !!msg.trim() && !health });

  return (
    <div className="w-strict-sites">
      <Browser host={PHYSIO.host} path="/contact">
        <div className="w-strict-sites-site">
          <header className="w-strict-sites-head">
            <p className="w-strict-sites-brand"><svg viewBox="0 0 24 24" aria-hidden><path d="M12 3c4 3 6 6 6 9a6 6 0 0 1-12 0c0-3 2-6 6-9Zm0 4v14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>{PHYSIO.name}</p>
            <h3>Physiotherapy in a quiet practice, close to the park</h3>
            <ul className="w-strict-sites-svc">{SERVICES.map((s) => <li key={s}>{s}</li>)}</ul>
            <p className="w-strict-sites-hours"><b>Open</b> Mon to Fri, 8:00 to 18:00 · Sat, 9:00 to 13:00</p>
          </header>

          <section className="w-strict-sites-box" aria-label="Ask for a call">
            {panel === 'out' ? <>
              <h4>What it keeps out</h4>
              <div className="w-strict-sites-keeps">
                <div><h5>This site keeps</h5><ul>{KEPT.map((k) => <li key={k} className="in">{k}</li>)}</ul></div>
                <div><h5>It keeps out</h5><ul>{OUT.map((k) => <li key={k} className="out">{k}</li>)}</ul></div>
                <p className="w-strict-sites-soft">Health questions are for the phone and the practice. The site only helps people reach you.</p>
              </div>
              <Lnk onClick={() => setPanel('')}>Back to the form</Lnk>
            </> : panel === 'call' ? <>
              <h4>Call instead</h4>
              <div className="w-strict-sites-call">
                <span className="w-strict-sites-ph" aria-hidden><svg viewBox="0 0 24 24"><path d="M6.6 10.8a15 15 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z" fill="currentColor" /></svg></span>
                <div><p><b>{PHYSIO.name}</b></p><p className="w-strict-sites-num">{PHYSIO.phone}</p><p className="w-strict-sites-soft">Mon to Fri, 8:00 to 18:00</p></div>
                <a className="btn" href={`tel:${PHYSIO.tel}`}>Call</a>
              </div>
              <Lnk onClick={() => setPanel('')}>Back to the form</Lnk>
            </> : <>
              <h4>Ask us to call you</h4>
            {sent ? (
              <div className="w-strict-sites-done" role="status">
                <div className="w-strict-sites-ok" aria-hidden>✓</div>
                <p><b>Thanks, {sent.name || 'there'}.</b> We'll call you in the {sent.time}.</p>
                <p className="w-strict-sites-soft">{sent.kept ? 'We got your name, phone, a good time and your short message.' : 'We got your name, phone and a good time. Nothing else was kept.'}</p>
                <Lnk onClick={() => { setSent(null); setMsg(''); setWriting(false); }}>Start again</Lnk>
              </div>
            ) : <>
              <div className="w-strict-sites-two"><Field label="Name" value={name} set={setName} autoComplete="off" /><Field label="Phone" value={phone} set={setPhone} type="tel" autoComplete="off" /></div>
              <div className="w-strict-sites-time"><p aria-hidden>Best time to call</p><Seg label="Best time to call" options={TIMES} value={time} set={setTime} /></div>
              {writing ? <>
                <Field label="A short message (optional)" value={msg} set={setMsg} area placeholder="Please don't write health details here" />
                <p className="w-strict-sites-hint">Please don't write health details here. <Lnk onClick={() => setMsg(EXAMPLE)}>Try an example</Lnk></p>
                {health && <div className="w-strict-sites-notice" role="status"><p><b>We'll talk about this on the phone.</b> This form doesn't keep health details.</p><Lnk onClick={() => setMsg('')}>Take the message out</Lnk></div>}
              </> : <Btn quiet onClick={() => setWriting(true)}>Write a message</Btn>}
              <Btn onClick={send} disabled={!ok}>{health ? 'Send without the message' : 'Ask for a call'}</Btn>
            </>}
            </>}
          </section>

          <div className="w-strict-sites-row">
            <Btn quiet onClick={() => setPanel(panel === 'out' ? '' : 'out')} aria-expanded={panel === 'out'}>See what it keeps out</Btn>
            <Btn quiet onClick={() => setPanel(panel === 'call' ? '' : 'call')} aria-expanded={panel === 'call'}>Call instead</Btn>
          </div>
        </div>
      </Browser>
      <Said>{health ? 'The site saw a health detail and keeps it out. People are asked kindly, never scolded.' : 'Made up: the practice, the number and the person writing.'}</Said>
    </div>
  );
}
