import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type PointerEvent } from 'react';
import { EMAIL } from './projects';
import { lerp, reducedMotion, useLoop } from './loop';
import { createFlow } from './flow';
import { PACKS } from './ads';
import { dollars } from './pricing';
import Sent from './Sent';
import { typing, visitId } from './track';

type Kind = 'game' | 'shop' | 'booking' | 'tracker' | 'community';
const KINDS: { key: Kind; label: string; hint: string; test: RegExp; color: string; idea: string }[] = [
  { key: 'game', label: 'Games', hint: 'Quizzes, puzzles, party nights', test: /game|play|puzzle|quiz|card|party|trivia/i, color: '#f08a12', idea: 'A quiz game for family dinners' },
  { key: 'shop', label: 'Online stores', hint: 'Sell what you make', test: /shop|store|sell|buy|order|product|market|bakery/i, color: '#d7263d', idea: 'A shop for my homemade cookies' },
  { key: 'booking', label: 'Appointments', hint: 'Let clients pick a time', test: /book|appoint|salon|restaurant|photo|clean|rent|schedule|class|barber/i, color: '#6a8f3c', idea: 'Online booking for my salon' },
  { key: 'tracker', label: 'Trackers', hint: 'Habits, health, money', test: /track|habit|log|health|fitness|workout|budget|money|diet|sleep|spend|water/i, color: '#0b8c9a', idea: 'Track how much water I drink' },
  { key: 'community', label: 'Communities', hint: 'Bring people together', test: /friend|meet|dating|community|social|chat|club|dog|cat|pet|neighbor/i, color: '#7a4fe0', idea: 'An app that finds my dog a friend' },
];
const ANY = { key: 'any' as const, label: '', color: '#2b4fd8' };

function Game() {
  const [pick, setPick] = useState(-1), Q = ['Mercury', 'Venus', 'Mars', 'Neptune'];
  return <><p className="ask">Which planet is the hottest?</p>{Q.map((q, i) => <button key={q} className={`opt${pick >= 0 && i === 1 ? ' yes' : pick === i ? ' no' : ''}`} onClick={() => setPick(i)}>{q}</button>)}<p className="foot-note">{pick < 0 ? 'Question 1 of 10' : pick === 1 ? 'Right! Plus 100 points.' : 'So close. It is Venus.'}</p></>;
}
function Shop() {
  const [n, setN] = useState(0), items = [['Chocolate chip', 4], ['Oat and honey', 4], ['Lemon sugar', 5]] as const, [sum, setSum] = useState(0);
  return <>{items.map(([t, c], i) => <div className="item" key={t}><svg viewBox="0 0 44 44" aria-hidden><circle cx="22" cy="22" r="19" fill={['#c98a4b', '#d9b06a', '#f0d774'][i]} />{[[14, 15], [27, 12], [31, 25], [19, 29], [22, 20]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="2.600" fill={['#4d2a14', '#8a5a22', '#fff'][i]} />)}</svg><span>{t}<b>${c}</b></span><button onClick={() => { setN(n + 1); setSum(sum + c); }} aria-label={`Add ${t}`}>Add</button></div>)}<button className="cta" onClick={() => { setN(0); setSum(0); }}>{n ? `Order ${n} for $${sum}` : 'Your box is empty'}</button></>;
}
function Booking() {
  const [d, setD] = useState(2), [h, setH] = useState(-1), days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], times = ['9:00', '10:30', '1:00', '2:30', '4:00', '5:30'];
  return <><p className="ask">Pick a time</p><div className="days">{days.map((x, i) => <button key={x} aria-pressed={d === i} onClick={() => { setD(i); setH(-1); }}>{x}<b>{12 + i}</b></button>)}</div><div className="times">{times.map((x, i) => <button key={x} disabled={(i + d) % 4 === 1} aria-pressed={h === i} onClick={() => setH(i)}>{x}</button>)}</div><p className="cta">{h < 0 ? 'Choose a time above' : `Booked: ${days[d]} at ${times[h]}`}</p></>;
}
function Tracker() {
  const [n, setN] = useState(3), week = [5, 7, 4, 8, 6, 7];
  return <><p className="huge">{n}<span> of 8 glasses today</span></p><div className="bars">{[...week, n].map((v, i) => <i key={i} style={{ height: `${Math.min(8, v) * 12.5}%` }} className={i === 6 ? 'now' : ''} />)}</div><button className="cta" onClick={() => setN(n >= 8 ? 0 : n + 1)}>{n >= 8 ? 'Done! Start again' : 'Add a glass'}</button></>;
}
function Community() {
  const [i, setI] = useState(0), [hi, setHi] = useState(false), dogs = [['Biscuit', 'Loves tennis balls', '#d99a4e', '#8a5426'], ['Olive', 'Scared of pigeons', '#4b4f5c', '#24262e'], ['Waffles', 'Will steal your sandwich', '#f1e3cc', '#b98a56']], [n, t, a, b] = dogs[i % 3];
  return <><div className="pal" key={i}><svg viewBox="0 0 120 100" aria-hidden><path d="M26 22q-18 4-16 34 2 16 14 12l8-26zM94 22q18 4 16 34-2 16-14 12l-8-26z" fill={b} /><path d="M60 12c24 0 36 16 36 40S80 94 60 94 24 76 24 52s12-40 36-40Z" fill={a} /><ellipse cx="60" cy="70" rx="18" ry="15" fill="#fff" opacity=".85" /><ellipse cx="60" cy="62" rx="8" ry="6" fill="#1b1c22" /><circle cx="44" cy="46" r="5" fill="#1b1c22" /><circle cx="76" cy="46" r="5" fill="#1b1c22" /><path d="M50 74q10 9 20 0" stroke="#1b1c22" strokeWidth="3" fill="none" strokeLinecap="round" />{hi && <path d="M54 77h12v8a6 6 0 0 1-12 0z" fill="#f2738c" />}</svg></div><p className="ask">{n}</p><p className="foot-note">{hi ? `${n} says hi back!` : t}</p><div className="two"><button onClick={() => { setI(i + 1); setHi(false); }}>Next dog</button><button className="cta" onClick={() => setHi(true)}>Say hi</button></div></>;
}
function Any({ idea, launch }: { idea: string; launch: () => void }) {
  const [on, setOn] = useState([true, false, false]), L = ['Sketch the first screen', 'Build the part that matters', 'Show it to ten people'];
  return <><p className="ask">{idea.trim() ? 'First three steps' : 'Start typing, and I start building'}</p>{L.map((l, i) => <button key={l} className="todo" role="checkbox" aria-checked={on[i]} onClick={() => setOn(on.map((v, k) => (k === i ? !v : v)))}><i />{l}</button>)}<button className="cta" onClick={() => { if (on.every(Boolean)) launch(); else { const next = on.indexOf(false); setOn(on.map((v, k) => v || k === next)); } }}>{on.every(Boolean) ? "Let's launch" : `${on.filter(Boolean).length} of 3 done`}</button></>;
}

const GLYPH: Record<Kind, JSX.Element> = {
  game: <><rect x="3" y="9" width="26" height="15" rx="7.500" /><path d="M10 13v7M6.500 16.500h7" /><circle cx="20" cy="18.500" r="1.200" /><circle cx="24" cy="14.500" r="1.200" /></>,
  shop: <><path d="M5 13v14h22V13M3 13l3-8h20l3 8a4.300 4.300 0 0 1-8.700 0 4.300 4.300 0 0 1-8.600 0A4.300 4.300 0 0 1 3 13Z" /><path d="M13 27v-7h6v7" /></>,
  booking: <><rect x="4" y="6" width="24" height="22" rx="4" /><path d="M4 13h24M11 3v6M21 3v6M11.500 20.500l3.200 3 5.800-6" /></>,
  tracker: <path d="M4 28h24M7 23v-6M13.500 23V12M20 23v-8M26.500 23V5" />,
  community: <><circle cx="11" cy="11" r="5" /><path d="M2 27c0-6 4-9 9-9s9 3 9 9M21 6.500a5 5 0 0 1 0 9.500M24 19c4 1 6 4 6 8" /></>,
};
const PLATE: Record<string, string> = { vero: '/packs/v0.webp', wellinhaled: '/worlds/i-wellinhaled.svg', spysocial: '/packs/p1.webp' };
const OPENING = /^I'm interested in "[^"]*"\.\s*/;
const START = "I'd like to build something that ";
const SOON = ['As soon as possible', 'In a month or two', 'Just looking'];
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

export default function Idea({ pack, clearPack }: { pack: string | null; clearPack: () => void }) {
  const [idea, setIdea] = useState(''), [name, setName] = useState(''), [email, setEmail] = useState(''), [tel, setTel] = useState(''), [soon, setSoon] = useState(''), [trap, setTrap] = useState(''), [state, setState] = useState<'' | 'busy' | 'done'>(''), [fail, setFail] = useState(''), [mail, setMail] = useState<string | null>(null), [refused, setRefused] = useState(false), [seen, setSeen] = useState(false);
  const opened = useRef(Date.now()), chosen = PACKS.find((p) => p.name === pack);
  // Choosing a package writes the first line, so nobody starts from an empty box.
  useEffect(() => { setIdea((was) => { const own = was.replace(OPENING, '').trimStart(); return pack ? `I'm interested in "${pack}".\n\n${own}` : own; }); }, [pack]);
  const kind = useMemo(() => (idea.replace(OPENING, '').trim() ? KINDS.find((k) => k.test.test(idea.replace(OPENING, ''))) : undefined) ?? ANY, [idea]);
  const root = useRef<HTMLElement>(null), cv = useRef<HTMLCanvasElement>(null), phone = useRef<HTMLDivElement>(null);
  const draw = useRef<ReturnType<typeof createFlow>>(null), s = useRef({ x: 0.7, y: 0.4, tx: 0.7, ty: 0.4, c: rgb(ANY.color), beat: 0 });
  useEffect(() => { draw.current = createFlow(cv.current!); const io = new IntersectionObserver((es) => setSeen(es[es.length - 1].isIntersecting)); io.observe(root.current!); return () => io.disconnect(); }, []);
  useEffect(() => { if (idea) s.current.beat = 1; }, [idea]);
  useLoop((t) => {
    const q = s.current, goal = rgb(kind.color);
    q.x = lerp(q.x, q.tx, 0.05); q.y = lerp(q.y, q.ty, 0.05); q.c = q.c.map((v, i) => lerp(v, goal[i], reducedMotion() ? 1 : 0.05)); q.beat *= 0.95;
    draw.current?.(t, q.x, q.y, q.c, q.beat);
    if (!reducedMotion()) phone.current!.style.transform = `perspective(1300px) rotateY(${(q.x - 0.72) * 22}deg) rotateX(${(0.5 - q.y) * 12}deg)`;
  }, seen);
  const [played, setPlayed] = useState(false), [hint, setHint] = useState(''), typer = useRef(0);
  useEffect(() => () => clearInterval(typer.current), []);
  /** From playing with the phone to the form: writes the first words if the box is empty, otherwise goes to the next empty field. */
  const launch = () => {
    const form = root.current!.querySelector('form'); if (!form) return;
    s.current.beat = 1;
    const own = idea.replace(OPENING, '').trim(), box = form.querySelector<HTMLTextAreaElement>('#idea')!;
    const next = own ? [...form.querySelectorAll<HTMLInputElement>('.send input[required]')].find((i) => !i.value) ?? form.querySelector<HTMLButtonElement>('.send button')! : box;
    // Focus comes first, while this is still a tap, or iPhones won't open the keyboard.
    next.focus({ preventScroll: true });
    next.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'instant' as ScrollBehavior : 'smooth' });
    setHint(own ? 'Love it. Where can I reach you?' : 'Finish this sentence, and I\'ll take it from there.');
    if (own) return;
    clearInterval(typer.current);
    if (reducedMotion()) return setIdea((was) => was.trimEnd() ? `${was.trimEnd()}\n\n${START}` : START);
    let n = 0;
    typer.current = window.setInterval(() => { n++; setIdea((was) => was + START[n - 1]); if (n >= START.length) clearInterval(typer.current); }, 34);
  };
  const move = (e: PointerEvent) => { const r = root.current!.getBoundingClientRect(); s.current.tx = (e.clientX - r.left) / r.width; s.current.ty = (e.clientY - r.top) / r.height; };
  const message = () => `${idea.trim()}${pack ? `\n\nPackage: ${pack}` : ''}${soon ? `\nWhen: ${soon}` : ''}`;
  const letter = `mailto:${EMAIL}?subject=${encodeURIComponent('I have an idea')}&body=${encodeURIComponent(`Hi Alex,\n\n${message()}\n\n${name.trim()}`)}`;
  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (state === 'busy') return;
    setState('busy'); setFail('');
    try {
      const r = await fetch('/api/lead', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, email, phone: tel, idea: message(), website: trap, took: Date.now() - opened.current, visit: visitId() }) });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(r.status < 500 && body.error ? body.error : 'That didn\'t go through.');
      setMail(body.mail ?? null); setRefused(!!body.refused); setState('done'); s.current.beat = 1;
    } catch (x) { setState(''); setFail(x instanceof TypeError ? "You seem to be offline." : (x as Error).message); }
  };
  const title = idea.replace(OPENING, '').trim().split('\n')[0].replace(/^(an?|the|my)\s+/i, '');
  return (
    <section id="start" className="idea" ref={root} onPointerMove={move} style={{ '--c': kind.color } as CSSProperties}>
      <canvas ref={cv} className="fill" aria-hidden />
      {state === 'done' ? <div className="thanks"><Sent name={name} email={email} mail={mail} refused={refused} again={() => { setState(''); setMail(null); requestAnimationFrame(() => { const i = root.current?.querySelector<HTMLInputElement>('.send input[type=email]'); i?.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior }); i?.focus({ preventScroll: true }); i?.select(); }); }} /><button className="more-ideas" onClick={() => { setState(''); setMail(null); setIdea(''); }}>Send another idea</button></div> : <form onSubmit={send} onFocus={typing}>
        <h2>What do you want to build?</h2>
        {chosen && <div className="plate"><img src={PLATE[chosen.example]} alt="" /><p><b>{chosen.name}</b>from {dollars(chosen.from)}</p><a href="#pricing">Change</a><button type="button" onClick={clearPack}>Remove</button></div>}
        {hint && <p className="hint" role="status" key={hint}>{hint}</p>}
        <textarea id="idea" aria-label="Your idea, in a sentence" value={idea} onChange={(e) => { clearInterval(typer.current); setIdea(e.target.value); }} rows={chosen ? 5 : 2} maxLength={3000} required placeholder="Who is it for, and what should it do?" />
        <div className="kinds" role="group" aria-label="Or start from one of these">{KINDS.map((k) => <button type="button" key={k.key} aria-pressed={k.key === kind.key} onClick={() => setIdea((was) => `${was.match(OPENING)?.[0] ?? ''}${k.idea}`)} style={{ '--k': k.color } as CSSProperties}><svg viewBox="0 0 32 32" aria-hidden>{GLYPH[k.key]}</svg><b>{k.label}</b><span>{k.hint}</span></button>)}</div>
        
        <div className="soon" role="group" aria-label="When do you need it? Optional"><span>When do you need it?</span>{SOON.map((x) => <button type="button" key={x} aria-pressed={soon === x} onClick={() => setSoon(soon === x ? '' : x)}>{x}</button>)}</div>
        <input className="trap" tabIndex={-1} autoComplete="off" aria-hidden value={trap} onChange={(e) => setTrap(e.target.value)} name="website" />
        <div className="send"><input aria-label="Your name" placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required /><input type="email" aria-label="Your email" placeholder="Your email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required /><input type="tel" aria-label="Phone, optional" placeholder="Phone (optional)" value={tel} onChange={(e) => setTel(e.target.value)} autoComplete="tel" /><button type="submit" disabled={state === 'busy'}>{state === 'busy' ? <>Sending<i className="dots" aria-hidden><b /><b /><b /></i></> : 'Send it to me'}</button></div>
        {fail ? <p className="small fail" role="alert">{fail} <a href={letter}>Send it as an email instead</a>.</p> : <p className="small">The first call is free. Or write to <a href={`mailto:${EMAIL}`}>{EMAIL}</a>. <a href="/privacy">Privacy</a></p>}
      </form>}
      <div className="mock-wrap"><div className="mock" ref={phone} onClick={() => setPlayed(true)}>
        <div className="mock-top"><strong>{title ? title[0].toUpperCase() + title.slice(1, 48) : 'Your idea'}</strong></div>
        <div key={kind.key} className="mock-body">{kind.key === 'game' ? <Game /> : kind.key === 'shop' ? <Shop /> : kind.key === 'booking' ? <Booking /> : kind.key === 'tracker' ? <Tracker /> : kind.key === 'community' ? <Community /> : <Any idea={idea} launch={launch} />}</div>
      </div>{played ? <button type="button" className="cta real" onClick={launch}>Now build mine<svg viewBox="0 0 24 24" aria-hidden><path d="M4 12h15M13 6l6 6-6 6" /></svg></button> : <p>Go on, tap it.</p>}</div>
    </section>
  );
}
