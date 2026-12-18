import { useState, type FormEvent } from 'react';
import { Browser, Btn, Field, Lnk, PHOTOS, Photo, Said, VERO, cx, money, useTimers } from '../bits';
import './room.css';

export const photos = true;

/** Vero Photography: a made-up couple signs in with a code from their email and sees their own page: the steps, the messages, and at the end their photos. */
const CODE = '482916', EMAIL = 'maya@example.com';
type Key = 'contract' | 'deposit' | 'day' | 'balance' | 'photos';
const PLAN = [['3:00', 'Getting ready at the inn'], ['4:30', 'Ceremony on the beach'], ['5:30', 'Family photos'], ['6:30', 'The two of you at sunset'], ['7:30', 'Dinner and the first dance']];
const GALLERY = [PHOTOS.running, PHOTOS.veil, PHOTOS.lotus, PHOTOS.embrace, PHOTOS.camera, PHOTOS.shadow];
interface Msg { me: boolean; text: string; when: string }
const THREAD: Msg[] = [
  { me: false, text: 'Hi Maya and Jon! Your page is ready. Everything for your day is here.', when: 'Jan 14' },
  { me: true, text: 'Thank you! Could we add the lighthouse for a few photos?', when: 'Jan 15' },
  { me: false, text: 'Yes, I put it in the plan at 6:30.', when: 'Jan 15' },
];

export default function Demo() {
  const [phase, setPhase] = useState<'email' | 'code' | 'in'>('email'), [email, setEmail] = useState(EMAIL), [code, setCode] = useState(''), [wrong, setWrong] = useState(false), [mail, setMail] = useState(false);
  const [done, setDone] = useState<Record<Key, boolean>>({ contract: true, deposit: true, day: false, balance: false, photos: false });
  const [open, setOpen] = useState<Key | null>('day'), [after, setAfter] = useState(false), [hearts, setHearts] = useState<string[]>([]), [paying, setPaying] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>(THREAD), [draft, setDraft] = useState(''), [seen, setSeen] = useState(false), later = useTimers();

  const send = () => { setPhase('code'); later(() => setMail(true), 700); };
  const signIn = () => { if (code === CODE) { setPhase('in'); setWrong(false); } else setWrong(true); };
  const post = (e: FormEvent) => { e.preventDefault(); const t = draft.trim(); if (!t) return; setMsgs((m) => [...m, { me: true, text: t, when: 'Now' }]); setDraft(''); setSeen(false); later(() => setSeen(true), 1600); };
  const pay = () => { setPaying(true); later(() => { setPaying(false); setDone((d) => ({ ...d, balance: true })); setOpen('photos'); }, 900); };
  const ahead = () => { setAfter(true); setDone((d) => ({ ...d, day: true, photos: true })); };
  const count = Object.values(done).filter(Boolean).length;

  const STEPS: [Key, string, string][] = [
    ['contract', 'Contract', 'Signed January 14'],
    ['deposit', 'Deposit', `${money(750)} paid January 14`],
    ['day', 'Your day', done.day ? 'The plan is set' : 'Check the plan'],
    ['balance', 'Balance', done.balance ? `${money(1650)} paid` : `${money(1650)}, due June 1`],
    ['photos', 'Your photos', after ? 'Ready: 6 photos here, the rest in your gallery' : 'About six weeks after the day'],
  ];
  const body = (k: Key) => {
    if (k === 'contract') return <p>Wedding photography agreement, full day, signed by you and Veronika. A copy is in your email.</p>;
    if (k === 'deposit') return <p>Paid by card, Visa ending 4242. Your date, June 12, 2027, is held for you.</p>;
    if (k === 'day') return <>
      <ol className="w-room-plan">{PLAN.map(([t, w]) => <li key={t}><time>{t}</time>{w}</li>)}</ol>
      {done.day ? <Said>Thank you! Veronika sees that the plan is right.</Said> : <div className="w-room-row">
        <Btn onClick={() => setDone((d) => ({ ...d, day: true }))}>Looks right</Btn>
        <Lnk onClick={() => { setDraft('Could we start the family photos at 5:45?'); document.getElementById('w-room-say')?.focus(); }}>Change something</Lnk>
      </div>}
    </>;
    if (k === 'balance') return done.balance ? <Said>{money(1650)} paid today. A receipt is in your email. Everything is paid.</Said> : <>
      <p>The rest of {money(2400)}. You get a reminder a week before it is due.</p>
      <Btn disabled={paying} onClick={pay}>{paying ? 'Paying…' : `Pay the balance, ${money(1650)}`}</Btn>
    </>;
    return after ? <>
      <ul className="w-room-pics">{GALLERY.map((p) => { const on = hearts.includes(p.src); return (
        <li key={p.src}><Photo p={p} sizes="(max-width: 700px) 30vw, 180px" />
          <button type="button" className="w-room-heart" aria-pressed={on} aria-label={`Favorite: ${p.alt}`} onClick={() => setHearts((h) => on ? h.filter((x) => x !== p.src) : [...h, p.src])}>
            <svg viewBox="0 0 24 24" aria-hidden><path d="M12 20.5s-7.5-4.6-7.5-10A4.2 4.2 0 0 1 12 7.6a4.2 4.2 0 0 1 7.5 2.9c0 5.4-7.5 10-7.5 10z" /></svg>
          </button>
        </li>); })}</ul>
      <Said>{hearts.length ? `${hearts.length} favorite${hearts.length > 1 ? 's' : ''}. Veronika sees which ones you love.` : 'Tap a heart to keep your favorites.'}</Said>
    </> : <>
      <p>Your gallery opens here about six weeks after June 12, with every edited photo to download.</p>
      <Btn quiet onClick={ahead}>Skip ahead to July</Btn>
    </>;
  };

  return (
    <div className="w-room">
      <Browser host={VERO.host} path={phase === 'in' ? '/your-page' : '/sign-in'}>
        <div className="w-room-site">
          <header className="w-room-top"><p className="w-room-brand">{VERO.name}</p>{phase === 'in' && <Lnk onClick={() => { setPhase('email'); setCode(''); setMail(false); }}>Sign out</Lnk>}</header>
          {phase !== 'in' ? (
            <div className="w-room-in">
              <h3>Your page</h3>
              <p>Sign in with a code from your email. No password to remember.</p>
              <Field label="Your email" type="email" value={email} set={setEmail} autoComplete="off" />
              {phase === 'email' ? <Btn disabled={!email.includes('@')} onClick={send}>Email me a code</Btn> : <>
                {mail ? <div className="w-room-mail" role="status">
                  <p className="w-room-mail-top"><span>New email</span><span>now</span></p>
                  <p><b>{VERO.name}</b>: your sign-in code is <b className="w-room-code">482 916</b>. It works for 10 minutes.</p>
                  <Btn quiet onClick={() => { setCode(CODE); setWrong(false); }}>Fill in the code</Btn>
                </div> : <Said>Sending the code to {email}…</Said>}
                <Field label="The 6-digit code" value={code} set={(v) => { setCode(v.replace(/\D/g, '').slice(0, 6)); setWrong(false); }} inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="000000" />
                {wrong && <Said>That code doesn't match. Look at the email again.</Said>}
                <Btn disabled={code.length !== 6} onClick={signIn}>Sign in</Btn>
              </>}
            </div>
          ) : (
            <div className="w-room-page">
              <div className="w-room-head"><h3>Maya & Jon</h3><p>Wedding, Saturday, June 12, 2027 · {count} of 5 steps done</p>
                <div className="w-room-bar" aria-hidden><i style={{ width: `${count * 20}%` }} /></div></div>
              <div className="w-room-cols">
                <ol className="w-room-steps">{STEPS.map(([k, t, s]) => (
                  <li key={k} className={cx(done[k] && 'done', open === k && 'open')}>
                    <button type="button" aria-expanded={open === k} aria-controls={`w-room-${k}`} onClick={() => setOpen(open === k ? null : k)}>
                      <i aria-hidden>{done[k] ? '✓' : ''}</i><span><b>{t}</b><small>{s}</small></span><em aria-hidden>{open === k ? '−' : '+'}</em>
                    </button>
                    {open === k && <div className="w-room-body" id={`w-room-${k}`}>{body(k)}</div>}
                  </li>))}
                </ol>
                <section className="w-room-msgs" aria-label="Messages with Veronika">
                  <h4>Messages</h4>
                  <ul className="w-room-thread">{msgs.map((m, i) => <li key={i} className={m.me ? 'me' : ''}><p>{m.text}</p><small>{m.me ? 'You' : 'Veronika'} · {m.when}</small></li>)}</ul>
                  {msgs.length > THREAD.length && <Said>{seen ? 'Seen by Veronika.' : 'Sent. Veronika gets it in her inbox.'}</Said>}
                  <form className="w-room-say" onSubmit={post}>
                    <label className="field"><span>Write to Veronika</span><input id="w-room-say" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Your message" autoComplete="off" /></label>
                    <Btn type="submit" disabled={!draft.trim()}>Send</Btn>
                  </form>
                </section>
              </div>
            </div>
          )}
        </div>
      </Browser>
    </div>
  );
}
