import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { Btn, Field, Lnk, Phone, Said, Toast, Two, VERO, money } from '../bits';
import './contracts.css';

/** Vero Photography: a made-up couple reads the contract on a phone and signs it with a finger, and Veronika sees it signed. */
const WHO = 'Maya Brooks and Jon Reyes', SIGNER = 'Maya Brooks', DAY = 'Saturday, June 12, 2027', TODAY = 'January 14, 2027';
const TERMS: [string, string][] = [
  ['The day', `${DAY}, at the beach in Cape May, NJ. Full day: up to 8 hours of photography, from getting ready to the first dance.`],
  ['The price', `${money(2400)} in all. A deposit of ${money(750)} holds the date. The balance of ${money(1650)} is due by June 1, 2027.`],
  ['Moving the date', 'If you move your wedding, the deposit moves with you once, to a free date within a year.'],
  ['Cancelling', 'If you cancel, the deposit stays with Vero Photography, because the date was kept for you. Anything paid beyond it comes back to you.'],
  ['Your photos', 'About 400 edited photos in a private online gallery, within six weeks after the wedding.'],
  ['Showing photos', 'Veronika may show a few photos on her website and Instagram. Tell her if you would rather she did not.'],
  ['If Veronika cannot come', 'She finds a photographer she trusts, or pays back everything you paid.'],
];
const OTHERS = [['Sofia Reyes', 'Portraits, May 8'], ['Priya & Sam', 'Wedding, Aug 21']];
type Step = 'read' | 'sign' | 'done';

export default function Demo() {
  const [step, setStep] = useState<Step>('read'), [read, setRead] = useState(false), [mode, setMode] = useState<'draw' | 'type'>('draw'), [inked, setInked] = useState(false), [typed, setTyped] = useState('');
  const [sig, setSig] = useState<{ img?: string; name?: string } | null>(null), [side, setSide] = useState<0 | 1>(0), [ping, setPing] = useState(false);
  const box = useRef<HTMLDivElement>(null), pad = useRef<HTMLCanvasElement>(null), drawing = useRef(false), hide = useCallback(() => setPing(false), []);

  /* A contract short enough to fit counts as read. */
  useEffect(() => { const b = box.current; if (step === 'read' && b && b.scrollHeight - b.clientHeight < 8) setRead(true); }, [step]);
  /* The pad gets as many pixels as the screen has, once it is there. */
  useEffect(() => {
    const c = pad.current; if (step !== 'sign' || mode !== 'draw' || !c) return;
    const r = c.getBoundingClientRect(), d = window.devicePixelRatio || 1, g = c.getContext('2d');
    c.width = Math.round(r.width * d); c.height = Math.round(r.height * d);
    if (g) { g.scale(d, d); g.lineWidth = 2.6; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = '#1f1a17'; }
    setInked(false);
  }, [step, mode]);

  const onScroll = () => { const b = box.current; if (b && b.scrollTop + b.clientHeight >= b.scrollHeight - 12) setRead(true); };
  const at = (e: PointerEvent<HTMLCanvasElement>) => { const r = e.currentTarget.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] as const; };
  const down = (e: PointerEvent<HTMLCanvasElement>) => {
    const g = e.currentTarget.getContext('2d'); if (!g) return;
    e.currentTarget.setPointerCapture(e.pointerId); drawing.current = true;
    const [x, y] = at(e); g.beginPath(); g.moveTo(x, y); g.lineTo(x + 0.1, y + 0.1); g.stroke();
  };
  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return; const g = e.currentTarget.getContext('2d'); if (!g) return;
    const [x, y] = at(e); g.lineTo(x, y); g.stroke(); setInked(true);
  };
  const up = () => { drawing.current = false; };
  const clear = () => { const c = pad.current, g = c?.getContext('2d'); if (c && g) { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.restore(); } setInked(false); };
  const ready = mode === 'draw' ? inked : typed.trim().length > 1;
  const sign = () => {
    setSig(mode === 'draw' ? { img: pad.current?.toDataURL('image/png') } : { name: typed.trim() });
    setStep('done'); setPing(true);
  };

  const client = (
    <Phone label="The client's phone">
      <div className="w-contracts-app">
        <p className="w-contracts-brand">{VERO.name}</p>
        {step === 'read' && <>
          <h3>Your contract</h3>
          <p className="w-contracts-for">Wedding photography agreement for <b>{WHO}</b>. Full day, {DAY}.</p>
          <div className="w-contracts-doc" ref={box} onScroll={onScroll} tabIndex={0} role="region" aria-label="The contract, scroll to read">
            <p className="w-contracts-sample">Sample text</p>
            <h4>Wedding photography agreement</h4>
            <p>Between {VERO.name} (Veronika) and {WHO}.</p>
            <ol>{TERMS.map(([h, t]) => <li key={h}><b>{h}.</b> {t}</li>)}</ol>
            <p>Signed on the screen by both of you. Each of you gets a copy by email.</p>
          </div>
          <Said>{read ? 'You have read it to the end.' : 'Scroll to the end to sign.'}</Said>
          <Btn disabled={!read} onClick={() => setStep('sign')}>Go to signing</Btn>
        </>}
        {step === 'sign' && <>
          <h3>Sign here</h3>
          <p className="w-contracts-for">Signing as {SIGNER}, for both of you. Full day, {money(2400)}.</p>
          {mode === 'draw' ? <>
            <canvas ref={pad} className="w-contracts-pad" aria-label="Signature pad: draw your signature with a finger or the mouse" role="img"
              onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
            <div className="w-contracts-row"><Lnk onClick={clear} disabled={!inked}>Clear</Lnk><Lnk onClick={() => setMode('type')}>Type your name instead</Lnk></div>
          </> : <>
            <Field label="Type your full name" value={typed} set={setTyped} placeholder={SIGNER} autoComplete="off" />
            <p className="w-contracts-script w-contracts-pad" aria-hidden>{typed.trim() || ' '}</p>
            <div className="w-contracts-row"><span /><Lnk onClick={() => { setMode('draw'); setTyped(''); }}>Draw instead</Lnk></div>
          </>}
          <p className="w-contracts-small">By signing you agree to the contract above. Your signature, the date and this contract are kept together.</p>
          <div className="w-contracts-row"><Lnk onClick={() => setStep('read')}>Back to the contract</Lnk><Btn disabled={!ready} onClick={sign}>Sign</Btn></div>
        </>}
        {step === 'done' && sig && <>
          <div className="w-contracts-ok" aria-hidden>✓</div>
          <h3>Signed. Thank you!</h3>
          <div className="w-contracts-copy" role="group" aria-label="The signed copy">
            <p className="w-contracts-sample">Signed copy</p>
            <h4>Wedding photography agreement</h4>
            <p>{WHO}. Full day, {DAY}. {money(2400)}, deposit {money(750)}.</p>
            <div className="w-contracts-sigs">
              <div>{sig.img ? <img src={sig.img} alt={`${SIGNER}'s signature`} /> : <p className="w-contracts-script">{sig.name}</p>}<p><b>{SIGNER}</b><br />Client, {TODAY}</p></div>
              <div><p className="w-contracts-script">Veronika</p><p><b>Veronika</b><br />{VERO.name}, {TODAY}</p></div>
            </div>
          </div>
          <Said>A copy is in your email, and Veronika has hers.</Said>
          <Btn quiet className="two-only" onClick={() => { setPing(false); setSide(1); }}>See Veronika's side</Btn>
        </>}
      </div>
    </Phone>
  );

  const done = step === 'done';
  const owner = (
    <Phone label="Veronika's phone" dark>
      <div className="w-contracts-own">
        {ping && <Toast gone={hide} onTap={() => { setPing(false); setSide(1); }}><b>Contract signed</b><br />{SIGNER} signed the wedding agreement for June 12</Toast>}
        <p className="w-contracts-brand">Contracts</p>
        <h3>Your contracts</h3>
        <ul className="w-contracts-list">
          <li className={done ? 'new' : ''}>
            <span><b>Maya & Jon</b>Wedding, June 12</span>
            <span className={done ? 'w-contracts-state on' : 'w-contracts-state'}>{done ? 'Signed' : 'Waiting'}</span>
            <small>{done ? `Signed today. Both of you got a copy.` : 'Sent January 12. Not signed yet.'}</small>
          </li>
          {OTHERS.map(([n, w]) => <li key={n}><span><b>{n}</b>{w}</span><span className="w-contracts-state on">Signed</span></li>)}
        </ul>
        <Said>{done ? 'Signed on the phone in a minute. No printing, no scanning.' : 'When Maya signs, it shows here at once.'}</Said>
      </div>
    </Phone>
  );
  return <div className="w-contracts"><Two a={client} b={owner} labels={['The client reads and signs', 'Veronika sees it signed']} at={side} set={setSide} /></div>;
}
