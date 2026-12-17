import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type PointerEvent } from 'react';
import { EMAIL } from './projects';
import { inQuiet, isPhone, lerp, reducedMotion, useLoop } from './loop';
import { createFlow } from './flow';
import { CAMPAIGN, PACKS } from './ads';
import { dollars } from './pricing';
import Sent from './Sent';
import { fields, onward, useDraft, useSend } from './send';
import { typing } from './track';

type Kind = 'site' | 'shop' | 'booking' | 'game' | 'tracker' | 'community';
/** In the order people see. `test` looks at the beginnings of words, so "carpet" has nothing to do with pets. The first one that fits wins, a plain website last. */
const KINDS: { key: Kind; label: string; hint: string; test: RegExp; color: string; idea: string }[] = [
  { key: 'site', label: 'Websites', hint: 'Get found, get calls', test: /\b(web|site|homepage|landing|portfolio|business|compan|contractor|roof|plumb|paint|electric|repair|remodel|landscap|lawn|lawyer|dentist|carpet|restaurant|bakery|caf|account|bookkeep)/i, color: '#b9460f', idea: 'A website for my roofing company' },
  { key: 'booking', label: 'Appointments', hint: 'Let clients pick a time', test: /\b(book(?!s|keep)|appoint|salon|nail|spa\b|photograph|clean|rental|schedul|class|barber|yoga|massage)/i, color: '#5c7d35', idea: 'Online booking for my salon' },
  { key: 'shop', label: 'Online stores', hint: 'Sell what you make', test: /\b(shop|store|sell|buy|order(?! to)|product|market(?!ing))/i, color: '#d7263d', idea: 'A shop for my homemade cookies' },
  { key: 'community', label: 'Communities', hint: 'Bring people together', test: /\b(friend|meet|dating|communit|social|chat|clubs?\b|dogs?\b|cats?\b|pets?\b|neighbor)/i, color: '#7a4fe0', idea: 'An app that finds my dog a friend' },
  { key: 'tracker', label: 'Trackers', hint: 'Habits, health, money', test: /\b(track|habit|logs?\b|health|fitness|workout|budget|money|diet|sleep|spend|water\b)/i, color: '#0b7f8c', idea: 'An app that tracks how much water I drink' },
  { key: 'game', label: 'Games', hint: 'Quizzes, party nights', test: /\b(game|play|puzzle|quiz|card|party|trivia)/i, color: '#f08a12', idea: 'A quiz game for family dinners' },
];
const guess = (text: string) => text ? [...KINDS.slice(1), KINDS[0]].find((k) => k.test.test(text)) : undefined;
const ANY = { key: 'any' as const, label: '', color: '#2b4fd8' };

function Site() {
  const [asked, setAsked] = useState(false);
  return <><svg className="yard" viewBox="0 0 300 130" aria-hidden><rect width="300" height="130" rx="12" fill="#cfe3f2" /><circle cx="246" cy="34" r="15" fill="#ffd27a" /><path d="M0 130v-24q80-22 160-6t140-8v38z" fill="#8fae6b" /><path d="M88 66h104v48H88z" fill="#fff" /><path d="m74 70 66-44 66 44z" fill="#b9460f" /><path d="M130 84h22v30h-22z" fill="#5a2a12" /><path d="M100 80h18v16h-18zM164 80h18v16h-18z" fill="#9cc3dd" /></svg><p className="ask">Your business, online</p><ul className="lines">{['What you do', 'Where you work', 'How to reach you'].map((x) => <li key={x}>{x}</li>)}</ul><button className="cta" onClick={() => setAsked(!asked)}>{asked ? 'Sent. It is in your inbox.' : 'Ask for a quote'}</button></>;
}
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

const Body = ({ kind, idea, launch }: { kind: Kind | 'any'; idea: string; launch: () => void }) => <div key={kind} className="mock-body">{kind === 'site' ? <Site /> : kind === 'game' ? <Game /> : kind === 'shop' ? <Shop /> : kind === 'booking' ? <Booking /> : kind === 'tracker' ? <Tracker /> : kind === 'community' ? <Community /> : <Any idea={idea} launch={launch} />}</div>;

const GLYPH: Record<Kind, JSX.Element> = {
  site: <><rect x="3" y="6" width="26" height="20" rx="4" /><path d="M3 12h26M7 9h.1M11 9h.1M8 17h8M8 21h5M21 17h3v4h-3z" /></>,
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
interface Draft { idea: string; name: string; email: string; tel: string; soon: string; pack: string | null }
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

export default function Idea({ pack, setPack }: { pack: string | null; setPack: (name: string | null) => void }) {
  const [idea, setIdea] = useState(''), [name, setName] = useState(''), [email, setEmail] = useState(''), [tel, setTel] = useState(''), [soon, setSoon] = useState(''), [picked, setPicked] = useState<Kind | null>(null), [trap, setTrap] = useState(''), [seen, setSeen] = useState(false);
  const form = useRef<HTMLFormElement>(null), sent = useRef(false), { state, waiting, fail, mail, refused, send, again } = useSend('gerz.draft', () => { sent.current = true; s.current.beat = 1; });
  const chosen = PACKS.find((p) => p.name === pack);
  // Choosing a package writes the first line, so nobody starts from an empty box.
  useEffect(() => { setIdea((was) => { const own = was.replace(OPENING, '').trimStart(); return pack ? `I'm interested in "${pack}".\n\n${own}` : own; }); }, [pack]);
  // Once an idea is sent, the name and address alone are not worth keeping.
  const own = idea.replace(OPENING, '').trimStart();
  const took = useDraft<Draft>('gerz.draft', own.trim() || (!sent.current && (name || email || tel || soon || pack)) ? { idea: own, name, email, tel, soon, pack } : null, (d) => { setIdea(d.idea ?? ''); setName(d.name ?? ''); setEmail(d.email ?? ''); setTel(d.tel ?? ''); setSoon(d.soon ?? ''); if (PACKS.some((p) => p.name === d.pack)) setPack(d.pack); }, state === 'done', form);
  const kind = useMemo(() => KINDS.find((k) => k.key === picked) ?? guess(idea.replace(OPENING, '').trim()) ?? ANY, [idea, picked]);
  /** One of the six: writes a first sentence. What somebody has written themselves stays, and it only says what kind of thing that is. */
  const choose = (k: (typeof KINDS)[number]) => {
    const theirs = !START.startsWith(own.trim()) && !KINDS.some((x) => x.idea === own.trim());
    setPicked(theirs && picked !== k.key ? k.key : null);
    if (!theirs) setIdea((was) => `${was.match(OPENING)?.[0] ?? ''}${k.idea}`);
  };
  const root = useRef<HTMLElement>(null), cv = useRef<HTMLCanvasElement>(null), phone = useRef<HTMLDivElement>(null);
  const draw = useRef<ReturnType<typeof createFlow>>(), s = useRef({ x: 0.7, y: 0.4, tx: 0.7, ty: 0.4, c: rgb(ANY.color), beat: 0 });
  const make = () => { if (draw.current === undefined && cv.current) draw.current = createFlow(cv.current); };
  useEffect(() => { inQuiet(make); const io = new IntersectionObserver((es) => setSeen(es[es.length - 1].isIntersecting)); io.observe(root.current!); return () => io.disconnect(); }, []);
  useEffect(() => { if (idea) s.current.beat = 1; }, [idea]);
  useLoop((t) => {
    make();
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
  // "Start with this" and "Now build mine" bring the form up while the keyboard is still on its way. It covers the lower half of a phone, so once it is there
  // and the page has come to rest, the field they write in moves up to where it can be seen.
  useEffect(() => {
    const v = window.visualViewport; if (!v) return;
    const zoom = v.scale; // Safari's "bigger text" counts as zoom too.
    let open = false, at = -1, t = 0;
    const rest = () => {
      if (Math.abs(scrollY - at) > 1) { at = scrollY; t = window.setTimeout(rest, 120); return; }
      const f = document.activeElement; if (!f?.matches('input, textarea') || !form.current?.contains(f)) return;
      const hidden = f.getBoundingClientRect().bottom + scrollY + 24 - v.pageTop - v.height;
      if (hidden > 0) scrollBy({ top: hidden, behavior: 'instant' as ScrollBehavior });
    };
    const sized = () => { const was = open; open = innerHeight - v.height * v.scale / zoom > 120; if (open && !was) { clearTimeout(t); at = -1; rest(); } };
    v.addEventListener('resize', sized);
    return () => { clearTimeout(t); v.removeEventListener('resize', sized); };
  }, []);
  // The package stands below, so their own words come first: Alex reads them in the subject and on a lock screen.
  const message = (words = idea) => `${words.replace(OPENING, '').trim() || words.trim()}${picked ? `\n\nKind: ${kind.label}` : ''}${pack ? `\n\nPackage: ${pack}` : ''}${soon ? `\nWhen: ${soon}` : ''}`;
  const letter = `mailto:${EMAIL}?subject=${encodeURIComponent('I have an idea')}&body=${encodeURIComponent(`Hi Alex,\n\n${message()}\n\n${name.trim()}`)}`;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const now = fields(form.current);
    setIdea(now.idea); setName(now.name); setEmail(now.email); setTel(now.tel);
    send({ name: now.name, email: now.email, phone: now.tel, idea: message(now.idea), campaign: CAMPAIGN }, { website: now.website, took: took() });
  };
  // On a phone the one to play with is below the form. A small copy looks over the box, so what you write or pick shows right there.
  const [small, setSmall] = useState(false);
  useEffect(() => setSmall(isPhone()), []);
  const title = idea.replace(OPENING, '').trim().split('\n')[0].replace(/^(an?|the|my)\s+/i, '');
  const heading = title ? title[0].toUpperCase() + title.slice(1, 48) : 'Your idea';
  return (
    <section id="start" className="idea" ref={root} onPointerMove={move} style={{ '--c': kind.color } as CSSProperties}>
      <canvas ref={cv} className="fill" aria-hidden />
      <noscript><div className="no-js"><h2>What do you want to build?</h2><p>The form needs JavaScript. Write to me instead, I answer within 24 hours: <a href={`mailto:${EMAIL}`}>{EMAIL}</a></p></div></noscript>
      {state === 'done' ? <div className="thanks"><Sent name={name} email={email} mail={mail} refused={refused} again={() => { again(); requestAnimationFrame(() => { const i = root.current?.querySelector<HTMLInputElement>('.send input[type=email]'); i?.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior }); i?.focus({ preventScroll: true }); i?.select(); }); }} /><button className="more-ideas" onClick={() => { again(); setIdea(''); setPicked(null); }}>Send another idea</button></div> : <form ref={form} data-slot="gerz.draft" onSubmit={submit} onFocus={typing}>
        <div className="asking"><h2>What do you want to build?</h2>{small && <div className="peek" aria-hidden {...{ inert: '' }}><div className="mock" key={kind.key}><div className="mock-top"><strong>{heading}</strong></div><Body kind={kind.key} idea={idea} launch={launch} /></div></div>}</div>
        {chosen && <div className="plate"><img src={PLATE[chosen.example]} alt="" /><p><b>{chosen.name}</b>from {dollars(chosen.from)}</p><a href="#pricing">Change</a><button type="button" onClick={() => setPack(null)} disabled={waiting}>Remove</button></div>}
        {hint && <p className="hint" role="status" key={hint}>{hint}</p>}
        <textarea id="idea" data-field="idea" aria-label="Your idea, in a sentence" value={idea} onChange={(e) => { clearInterval(typer.current); setIdea(e.target.value); }} rows={chosen || (small && idea.length > 44) ? 5 : 2} maxLength={3000} readOnly={waiting} required placeholder="Who is it for, and what should it do?" />
        <div className="kinds" role="group" aria-label="Or start from one of these">{KINDS.map((k) => <button type="button" key={k.key} aria-pressed={k.key === kind.key} disabled={waiting} onClick={() => choose(k)} style={{ '--k': k.color } as CSSProperties}><svg viewBox="0 0 32 32" aria-hidden>{GLYPH[k.key]}</svg><b>{k.label}</b><span>{k.hint}</span></button>)}</div>
        <div className="soon" role="group" aria-label="When do you need it? Optional"><span>When do you need it?</span>{SOON.map((x) => <button type="button" key={x} aria-pressed={soon === x} disabled={waiting} onClick={() => setSoon(soon === x ? '' : x)}>{x}</button>)}</div>
        <input data-field="website" className="trap" tabIndex={-1} autoComplete="off" aria-hidden value={trap} onChange={(e) => setTrap(e.target.value)} name="website" />
        <div className="send"><input data-field="name" aria-label="Your name" placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" enterKeyHint="next" onKeyDown={onward} readOnly={waiting} required /><input data-field="email" type="email" aria-label="Your email" placeholder="Your email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" enterKeyHint="send" readOnly={waiting} required /><input data-field="tel" type="tel" aria-label="Phone, optional" placeholder="Phone (optional)" value={tel} onChange={(e) => setTel(e.target.value)} autoComplete="tel" enterKeyHint="send" readOnly={waiting} />{/* Not `disabled` while sending: that would throw the keyboard's focus away. */}<button type="submit" aria-disabled={state === 'busy'}>{state === 'busy' ? <>Sending<i className="dots" aria-hidden><b /><b /><b /></i></> : state === 'slow' ? 'Try again' : 'Send it to me'}</button></div>
        {state === 'slow' ? <p className="small fail" role="alert">This is taking longer than usual. Try again, or <a href={letter}>send it as an email instead</a>.</p> : fail ? <p className="small fail" role="alert">{fail} <a href={letter}>Send it as an email instead</a>.</p> : <p className="small">I answer within 24 hours, and the first call is free. Or write to <a href={`mailto:${EMAIL}`}>{EMAIL}</a>. <a href="/privacy">Privacy</a></p>}
      </form>}
      <div className="mock-wrap" role="group" aria-label="A small example to play with"><div className="mock" ref={phone} onClick={() => setPlayed(true)}>
        <div className="mock-top"><strong>{heading}</strong></div>
        <Body kind={kind.key} idea={idea} launch={launch} />
      </div>{played ? <button type="button" className="cta real" onClick={launch}>Now build mine<svg viewBox="0 0 24 24" aria-hidden><path d="M4 12h15M13 6l6 6-6 6" /></svg></button> : <p>Go on, tap it.</p>}</div>
    </section>
  );
}
