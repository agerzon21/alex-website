import { Arrow } from './Arrow';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { inQuiet, isPhone, reducedMotion } from './loop';
import { ADS, PACKS } from './ads';
import { Free } from './Free';
import Line from './Line';
import { dollars, type Package } from './pricing';
import { PROJECTS, type ProjectId } from './projects';
import { ROUND, SLIDES } from './Slides';
import { Still, useStill, useStopped } from './still';
import './slides.css';

/** How long a scene stays up. A round at the table needs longer. */
const stay = (slide: string) => slide === 'table' ? ROUND * 100 : 4600;
/** The scene for the feature in focus. A new one opens like an iris over the one before it. */
function Frame({ p, now, live }: { p: Package; now: number; live: boolean }) {
  const [pair, setPair] = useState({ now, before: -1, turn: 0 });
  if (pair.now !== now) setPair({ now, before: pair.now, turn: pair.turn + 1 });
  const Now = SLIDES[p.features[pair.now].slide], Before = pair.before >= 0 ? SLIDES[p.features[pair.before].slide] : null;
  return <div className={`frame${live ? '' : ' paused'}`}>{live && Before && <div className="under" key={`u${pair.turn}`} aria-hidden><Before /></div>}{live && <div className="over" key={pair.turn} aria-hidden><Now /></div>}<Still /></div>;
}
function Pack({ p, live, choose, open }: { p: Package; live: boolean; choose: () => void; open: () => void }) {
  const [now, setNow] = useState(0), [held, setHeld] = useState(false), [near, setNear] = useState(false), [ready, setReady] = useState(false), root = useRef<HTMLElement>(null);
  /** After a tap on a line its scene still plays, and then holds still as well. */
  const still = useStill(), stopped = useStopped(live && near, now, 4600);
  useEffect(() => { root.current!.querySelectorAll('video').forEach((v) => { if (stopped) v.pause(); else if (!v.ended) v.play().catch(() => {}); }); }, [stopped]);
  // On a phone the packages stand below each other, so two of the three are out of sight. Those hold still and go on where they were.
  useEffect(() => { const io = new IntersectionObserver((es) => setNear(es[es.length - 1].isIntersecting), { rootMargin: '120px' }); io.observe(root.current!); return () => io.disconnect(); }, []);
  // Their first scenes are put together one by one in quiet moments, not all three while somebody scrolls in.
  useEffect(() => { if (!live) return setReady(false); let on = true; inQuiet(() => { if (on) setReady(true); }); return () => { on = false; }; }, [live]);
  useEffect(() => {
    if (!live || !near || held || still || reducedMotion()) return;
    const t = setInterval(() => setNow((n) => (n + 1) % p.features.length), stay(p.features[now].slide));
    return () => clearInterval(t);
  }, [live, near, held, still, p, now]);
  return (
    <article ref={root} data-p={p.example} className={near && !stopped ? undefined : 'rest'} onClick={choose}
      onFocus={(e) => { if (e.target.matches(':focus-visible')) setHeld(true); }} onBlur={() => setHeld(false)}
      onPointerMove={(e) => { if (e.pointerType === 'touch') return; const r = root.current!.getBoundingClientRect(), s = root.current!.style; s.setProperty('--mx', `${((e.clientX - r.left) / r.width - 0.5) * 2}`); s.setProperty('--my', `${((e.clientY - r.top) / r.height - 0.5) * 2}`); }}
      onPointerLeave={() => { if (!root.current) return; setHeld(false); root.current.style.setProperty('--mx', '0'); root.current.style.setProperty('--my', '0'); }}>
      <Frame p={p} now={now} live={live && (near || ready)} />
      <div className="pack">
        <h3>{p.name}</h3>
        <p className="cost"><small>from</small>{dollars(p.from)}</p>
        <p className="line">{p.line}</p>
        <ul>{p.features.map((x, i) => <li key={x.slide} className={`${i === now ? 'now' : ''}${held || still ? ' held' : ''}`} style={{ '--i': i, '--stay': `${stay(x.slide)}ms` } as CSSProperties} onPointerEnter={(e) => { if (e.pointerType !== 'touch') { setHeld(true); setNow(i); } }} onPointerLeave={() => setHeld(false)} onClick={(e) => { if (isPhone()) { e.stopPropagation(); setNow(i); } }}><Line x={x} /></li>)}</ul>
        <button className="pick" aria-label={`Start with this: ${p.name}`} onClick={(e) => { e.stopPropagation(); choose(); }}><span>Start with this</span><Arrow /></button>
        <p className="seen">{PROJECTS.some((x) => x.id === p.example) ? <button onClick={(e) => { e.stopPropagation(); open(); }}>Pictured: <u>{p.seen}</u></button> : `Pictured: ${p.seen}`}{p.note && `. ${p.note}`}</p>
      </div>
    </article>
  );
}
/** Where bigger projects go (Alex, December 17, 2026). */
const BIG = PROJECTS.find((x) => x.id === 'neptolab')?.url;
/** Only what a project costs. Alex explains care, hosting and the rest on the call, and the proposal has the amounts before anybody pays (Alex, December 17, 2026). */
export default function Prices({ choose, open }: { choose: (name: string) => void; open: (id: ProjectId) => void }) {
  const root = useRef<HTMLElement>(null), [live, setLive] = useState(false);
  useEffect(() => { const io = new IntersectionObserver((es) => setLive(es[es.length - 1].isIntersecting)); io.observe(root.current!); return () => io.disconnect(); }, []);
  return (
    <section id="pricing" className="pricing" ref={root}>
      <header><h2>What it costs</h2><p>The consultation and the estimate are <Free />. You get one fixed price before we start, and it doesn't change unless you change the plan.</p></header>
      <div className="packs">{PACKS.map((p) => <Pack key={p.name} p={p} live={live} choose={() => choose(p.name)} open={() => open(p.example as ProjectId)} />)}</div>
      <div className="after"><h3>Then it's yours.</h3><p>Half to start, half when it goes live. The site, the code and the accounts belong to you.{!ADS && <> <a href="/prices">See what you get</a>, or <a href="/examples/salon">try a made-up salon</a>.</>}</p><div className="fine"><p>What it needs after launch, such as hosting, we go through in the free consultation.</p>{!ADS && BIG && <p>Something bigger, for a company? That's <a href={BIG} target="_blank" rel="noopener">NeptoLab</a>, our team for larger projects.</p>}</div></div>
    </section>
  );
}
