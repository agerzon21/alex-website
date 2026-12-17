import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { inQuiet, isPhone, reducedMotion } from './loop';
import { ADS, CAMPAIGN, PACKS } from './ads';
import { ADDRESS, APPLE, dollars, GOOGLE, HOSTING, NO_CREDIT, type Package } from './pricing';
import { PROJECTS, type ProjectId } from './projects';
import { ROUND, SLIDES } from './Slides';
import './slides.css';

/** How long a scene stays up. A round at the table needs longer. */
const stay = (slide: string) => slide === 'table' ? ROUND * 100 : 4600;
/** The scene for the feature in focus. A new one opens like an iris over the one before it. */
function Frame({ p, now, live }: { p: Package; now: number; live: boolean }) {
  const [pair, setPair] = useState({ now, before: -1, turn: 0 });
  if (pair.now !== now) setPair({ now, before: pair.now, turn: pair.turn + 1 });
  const Now = SLIDES[p.features[pair.now].slide], Before = pair.before >= 0 ? SLIDES[p.features[pair.before].slide] : null;
  return <div className={`frame${live ? '' : ' paused'}`} aria-hidden>{live && Before && <div className="under" key={`u${pair.turn}`}><Before /></div>}{live && <div className="over" key={pair.turn}><Now /></div>}</div>;
}
function Pack({ p, live, choose, open }: { p: Package; live: boolean; choose: () => void; open: () => void }) {
  const [now, setNow] = useState(0), [held, setHeld] = useState(false), [near, setNear] = useState(false), [ready, setReady] = useState(false), root = useRef<HTMLElement>(null);
  // On a phone the packages stand below each other, so two of the three are out of sight. Those hold still and go on where they were.
  useEffect(() => { const io = new IntersectionObserver((es) => setNear(es[es.length - 1].isIntersecting), { rootMargin: '120px' }); io.observe(root.current!); return () => io.disconnect(); }, []);
  // Their first scenes are put together one by one in quiet moments, not all three while somebody scrolls in.
  useEffect(() => { if (!live) return setReady(false); let on = true; inQuiet(() => { if (on) setReady(true); }); return () => { on = false; }; }, [live]);
  useEffect(() => {
    if (!live || !near || held || reducedMotion()) return;
    const t = setInterval(() => setNow((n) => (n + 1) % p.features.length), stay(p.features[now].slide));
    return () => clearInterval(t);
  }, [live, near, held, p, now]);
  return (
    <article ref={root} data-p={p.example} className={near ? undefined : 'rest'} onClick={choose}
      onFocus={(e) => { if (e.target.matches(':focus-visible')) setHeld(true); }} onBlur={() => setHeld(false)}
      onPointerMove={(e) => { if (e.pointerType === 'touch') return; const r = root.current!.getBoundingClientRect(), s = root.current!.style; s.setProperty('--mx', `${((e.clientX - r.left) / r.width - 0.5) * 2}`); s.setProperty('--my', `${((e.clientY - r.top) / r.height - 0.5) * 2}`); }}
      onPointerLeave={() => { if (!root.current) return; setHeld(false); root.current.style.setProperty('--mx', '0'); root.current.style.setProperty('--my', '0'); }}>
      <Frame p={p} now={now} live={live && (near || ready)} />
      <div className="pack">
        <h3>{p.name}</h3>
        <p className="cost"><small>from</small>{dollars(p.from)}</p>
        <p className="line">{p.line}</p>
        <ul>{p.features.map((x, i) => <li key={x.slide} className={`${i === now ? 'now' : ''}${held ? ' held' : ''}`} style={{ '--i': i, '--stay': `${stay(x.slide)}ms` } as CSSProperties} onPointerEnter={(e) => { if (e.pointerType !== 'touch') { setHeld(true); setNow(i); } }} onPointerLeave={() => setHeld(false)} onClick={(e) => { if (isPhone()) { e.stopPropagation(); setNow(i); } }}>{x.text}</li>)}</ul>
        <button className="pick" aria-label={`Start with this: ${p.name}`} onClick={(e) => { e.stopPropagation(); choose(); }}><span>Start with this</span><svg viewBox="0 0 32 32" aria-hidden><path d="M6 16h19M17 8l8 8-8 8" /></svg></button>
        <p className="seen">{PROJECTS.some((x) => x.id === p.example) ? <button onClick={(e) => { e.stopPropagation(); open(); }}>Pictured: <u>{p.seen}</u></button> : `Pictured: ${p.seen}`}{p.note && `. ${p.note}`}</p>
      </div>
    </article>
  );
}
/** The small print names what care costs for the package a campaign is about, and "from" where no package comes first. */
export default function Prices({ choose, open }: { choose: (name: string) => void; open: (id: ProjectId) => void }) {
  const root = useRef<HTMLElement>(null), [live, setLive] = useState(false);
  useEffect(() => { const io = new IntersectionObserver((es) => setLive(es[es.length - 1].isIntersecting)); io.observe(root.current!); return () => io.disconnect(); }, []);
  return (
    <section id="pricing" className="pricing" ref={root}>
      <header><h2>What it costs</h2><p>The first call is free. You get one fixed price before I start, and it doesn't change unless you change the plan.</p></header>
      <div className="packs">{PACKS.map((p) => <Pack key={p.name} p={p} live={live} choose={() => choose(p.name)} open={() => open(p.example as ProjectId)} />)}</div>
      <div className="after"><h3>Then it's yours.</h3><p>You pay once: half to start, half when it goes live. You get everything, the site, the code and the accounts, and you can run it without me. Then you only pay the companies it runs on, such as about {dollars(ADDRESS)} a year for your web address and, as a guide, {dollars(HOSTING)} a month for hosting.{CAMPAIGN === 'App-ideas' && ` The stores charge too: Apple ${dollars(APPLE)} a year, Google ${dollars(GOOGLE)} once.`}{!ADS && <> <a href="/prices">What you get, and what it costs each year</a>. Curious how booking feels? <a href="/examples/salon">Try it at a made-up salon</a>.</>}</p><p className="fine">Would you rather not look after it? I can do that, {CAMPAIGN ? 'for' : 'from'} {dollars(PACKS[0].care)} a month. It's optional, and you can stop any month. Every price includes a small gerz.dev line at the bottom of your site; leaving it out is {dollars(NO_CREDIT)} a month.</p></div>
    </section>
  );
}
