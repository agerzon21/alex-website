import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { inQuiet, reducedMotion } from './loop';
import { Still, useStill } from './still';

const v = (o: Record<string, string | number>) => o as CSSProperties;
const Icon = ({ children }: { children: ReactNode }) => <svg viewBox="0 0 20 20" aria-hidden>{children}</svg>;
const Check = () => <Icon><path d="m4 10.500 4 4L16 6" /></Icon>;

/**
 * One client, five moments: Maya books, asks, pays, signs, and stands in the list. Everybody here is made up, like the salon (src/examples/salon).
 * `fact` stands at the right of each band, `says` is the moment for people who can't see it.
 * The one inbox and the assistant are in the $1,490 price (Alex, December 18, 2026; RUNS_HAS in src/shared/scope.ts).
 */
const BANDS: { name: string; fact: string; color: string; says: string; moment: ReactNode }[] = [
  { name: 'Bookings', fact: 'Friday, 10:00', color: '#f39c1e', says: 'A booking comes in: Maya, wedding hair, Friday at 10:00. It fills the free hour between Jo and Sam.', moment: <div className="bd-day">
    <p><span>9:00</span><b>Jo</b><span>Cut</span></p>
    <div className="bd-slot"><p className="bd-new"><span>10:00</span><b>Maya</b><span>Wedding hair</span></p></div>
    <p><span>11:30</span><b>Sam</b><span>Color</span></p>
  </div> },
  { name: 'Messages', fact: '3 new', color: '#7fb24a', says: "Messages from the website's form, Instagram and email land together. Maya asks on Instagram: Can my sister come too? The assistant drafts the answer: Of course! The chair next to yours is hers. The owner reads it and presses Send.", moment: <div className="bd-chat">
    <div className="bd-signs">
      <i className="is-form"><Icon><path d="M4 4.500h12v11H4zM4 8h12M6.500 10.700h7M6.500 13.200h3.500" /></Icon></i>
      <i className="is-insta"><Icon><rect x="4" y="4" width="12" height="12" rx="3.600" /><circle cx="10" cy="10" r="2.900" /><path d="M13.400 6.600v.01" /></Icon></i>
      <i className="is-mail"><Icon><path d="M3.500 5.500h13v9.500h-13z" fill="#fff" /><path d="m4 6 6 5 6-5" stroke="#1a56d6" /></Icon></i>
    </div>
    <div><p className="bd-ask"><b>Maya</b>Can my sister come too?</p><p className="bd-answer">Of course! The chair next to yours is hers.<span className="bd-act"><span>Assistant's draft</span><b><i>Send<Icon><path d="M2.500 10 17.500 3l-4.500 14-3.500-5.500zM9.500 11.500 17.500 3" /></Icon></i><i>Sent<Check /></i></b></span></p></div>
  </div> },
  { name: 'Payments', fact: 'Deposit paid', color: '#8f86f7', says: 'Maya pays her deposit by card, right after booking.', moment: <div className="bd-pay">
    <div className="bd-card"><i /><span>•••• 4242</span></div>
    <p><span className="bd-ok"><Check /></span><b>Maya's deposit</b><span>By card, just now</span></p>
  </div> },
  { name: 'Contracts', fact: 'Signed', color: '#2fb3c2', says: 'Maya signs the agreement for her wedding hair on her phone.', moment: <div className="bd-sheet">
    <div><b>Wedding hair</b><i /><i /><i /></div>
    <div className="bd-line"><svg viewBox="0 0 190 70" aria-hidden><path pathLength="1" d="M10 58C15 38 21 18 27 12c4 14 6 28 8 40 8-16 14-30 23-41 1 16 0 32 3 46 M96 38c-10-8-24 0-23 11 1 10 15 8 20-8 1 8 1 16 8 15 6-2 9-10 12-18 0 8 1 17 8 17 7-1 11-9 14-18-5 18-9 33-19 32-9-2 8-17 24-21 10-2 14-8 22-10-11-3-18 6-16 14 2 8 13 5 17-9 1 8 2 14 8 13 5-1 8-5 11-9" /></svg><span>Maya, on her phone</span></div>
  </div> },
  { name: 'Clients', fact: 'All in one list', color: '#b596ff', says: 'In the list of clients it all comes together. Maya: booked, paid and signed.', moment: <ul className="bd-list">
    {[['Maya', 3], ['Lou', 2], ['Sam', 1]].map(([name, n]) => <li key={name}><i>{`${name}`[0]}</i><b>{name}</b>{['Booked', 'Paid', 'Signed'].slice(0, +n).map((x, k) => <span key={x} style={v({ '--i': k })}>{x}</span>)}</li>)}
  </ul> },
];
/** How long a band stays open before the next one, in milliseconds. The first time less: its booking is already there when the page arrives. */
const STAY = 3400, FIRST = 1700, /** Messages: the draft has to be read before it is sent. */ READ = 5200;

/**
 * "Run your business from one place": five bands, one of them always open, so the piece never changes its height.
 * Once enough of it is on the screen it walks through Maya's story one time and then rests on the last band. Whoever touches a band, or moves the mouse over one, takes over for good.
 * The bands lie on top of each other and only slide (bands.css). Without JavaScript and with reduced motion the first one is open and finished.
 */
export default function Bands({ children }: { children?: ReactNode }) {
  const root = useRef<HTMLElement>(null), list = useRef<HTMLOListElement>(null), mouse = useRef<[number, number] | null>(null), dwell = useRef(0);
  const [at, setAt] = useState({ on: 0, turn: 0 }), [story, setStory] = useState(true), [play, setPlay] = useState(false), [seen, setSeen] = useState(false), still = useStill();
  const open = (on: number) => { clearTimeout(dwell.current); setStory(false); setPlay(true); setAt((a) => ({ on, turn: a.turn + 1 })); };

  useEffect(() => {
    let first = true;
    const io = new IntersectionObserver((es) => {
      const e = es[es.length - 1];
      setSeen(e.intersectionRatio > 0.7 || e.intersectionRect.height > innerHeight * 0.6);
      // What somebody sees already doesn't disappear to arrive again. Further down the page the booking waits for them.
      if (first && list.current!.querySelector('.bd-new')!.getBoundingClientRect().bottom > innerHeight) setPlay(true);
      first = false;
    }, { threshold: [0, 0.2, 0.4, 0.5, 0.6, 0.71, 0.9] });
    io.observe(root.current!);
    // With large letters a name and its fact take two lines. Then all bands are that tall.
    const names = [...list.current!.querySelectorAll('button')], ro = new ResizeObserver(() => inQuiet(() => {
      const l = list.current, h = Math.max(...names.map((b) => b.offsetHeight));
      if (!l || !h) return;
      if (names.some((b) => (b.lastElementChild as HTMLElement).offsetTop > b.offsetTop + h / 2)) l.dataset.big = '';
      l.style.setProperty('--h', `${Math.max(...names.map((b) => b.offsetHeight))}px`);
    }));
    names.forEach((b) => ro.observe(b));
    return () => { io.disconnect(); ro.disconnect(); clearTimeout(dwell.current); };
  }, []);
  useEffect(() => {
    if (!story || !seen || still || reducedMotion()) return;
    const t = setTimeout(() => { if (at.on === BANDS.length - 1) return setStory(false); setPlay(true); setAt({ on: at.on + 1, turn: 0 }); }, at.on === 1 ? READ : at.on || play ? STAY : FIRST);
    return () => clearTimeout(t);
  }, [story, seen, still, at, play]);

  /** Only a mouse that really moves opens a band, not one that the page slides under. */
  const over = (i: number) => (e: PointerEvent) => {
    if (e.pointerType === 'touch') return;
    const was = mouse.current; mouse.current = [e.clientX, e.clientY];
    if (!was || (was[0] === e.clientX && was[1] === e.clientY)) return;
    clearTimeout(dwell.current);
    if (i !== at.on) dwell.current = window.setTimeout(() => open(i), 70); else if (story) setStory(false);
  };
  return (
    <section ref={root} className="bands" aria-labelledby="bands-h" data-play={play || undefined} data-wait={(story && !seen) || undefined}>
      <header><h2 id="bands-h">Run your business from one place.</h2>{story && <Still />}<p>Every message lands in one inbox, next to the bookings, and an assistant that learns how you answer drafts the reply.</p><p className="bd-by">{children}</p></header>
      <ol ref={list} onPointerLeave={() => clearTimeout(dwell.current)}>{BANDS.map((b, i) => (
        <li key={b.name} data-on={i === at.on || undefined} style={v({ '--k': i, '--c': b.color })} onPointerMove={over(i)} onClick={() => open(i)}>
          <h3><button type="button" aria-expanded={i === at.on} aria-controls={`band-${i}`}><span>{b.name}</span><em key={i === at.on ? at.turn : -1}>{b.fact}</em></button></h3>
          <div id={`band-${i}`} className="bd-open"><p className="sr">{b.says}</p><div key={i === at.on ? at.turn : -1} aria-hidden>{b.moment}</div></div>
        </li>
      ))}</ol>
    </section>
  );
}
