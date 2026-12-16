import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { ABOUT } from './copy';
import { PROJECTS, type ProjectId } from './projects';
import { reducedMotion, type Pointer } from './loop';
import { SCENES } from './scenes';
import { SCREENS } from './mockups';
import Phone from './Phone';

/** One photo per step: neutral, smiling, laughing. They line up exactly, so the slider blends from one to the next. */
const FACES = ['/worlds/alex.webp', '/worlds/alex-smile.webp', '/worlds/alex-laugh.webp'];
const STEPS = ['Sketch', 'Design', 'The real thing'];
const ICONS: Record<ProjectId, string> = { spysocial: 'i-spysocial', vero: 'i-vero', wellinhaled: 'i-wellinhaled', whathelped: 'i-whathelped', grumpyshib: 'shiba', duotrackr: 'duotrackr', neptolab: 'neptolab' };

export default function About({ id, setId }: { id: ProjectId; setId: (id: ProjectId) => void }) {
  const [v, setV] = useState(0), [seen, setSeen] = useState(false), face = useRef<HTMLDivElement>(null), side = useRef<HTMLDivElement>(null), raf = useRef(0);
  const pointer = useRef<Pointer>({ x: 0.5, y: 0.5, on: false });
  const step = Math.min(2, Math.round(v)), Scene = SCENES[id];
  const why = ['We agree on what it does and who it is for. Boxes and arrows, nothing pretty, easy to change.', 'It gets its colors, type and personality. You see it before I build it.', `Working software, tested and launched. This is ${SCREENS[id].what}.`][step];
  useEffect(() => { const io = new IntersectionObserver((es) => setSeen(es[es.length - 1].intersectionRatio > 0.2), { threshold: [0, 0.2, 0.5] }); io.observe(side.current!); return () => io.disconnect(); }, []);
  // Plays once from sketch to real when it comes into view or the project changes; touching it takes over.
  useEffect(() => {
    if (!seen) return;
    if (reducedMotion()) { setV(2); return; }
    const start = performance.now(), ease = (k: number) => { const c = Math.max(0, Math.min(1, k)); return c * c * (3 - 2 * c); };
    const tick = (now: number) => { const t = (now - start) / 1000; setV(ease((t - 0.9) / 1.3) + ease((t - 3) / 1.3)); if (t < 4.4) raf.current = requestAnimationFrame(tick); };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [id, seen]);
  const take = (to: number) => { cancelAnimationFrame(raf.current); setV(Math.max(0, Math.min(2, to))); };
  const look = (e: PointerEvent) => {
    const r = face.current!.getBoundingClientRect();
    face.current!.style.setProperty('--fx', `${(0.5 - (e.clientX - r.left) / r.width) * 2.2}%`); face.current!.style.setProperty('--fy', `${(0.5 - (e.clientY - r.top) / r.height) * 2.2}%`);
  };
  return (
    <section id="about" className="about">
      <div className="face" ref={face} onPointerMove={look}>{FACES.map((src, i) => <img key={src} style={{ opacity: i ? Math.max(0, Math.min(1, (v - i) * 2.5 + 1.75)) : 1 }} src={src} srcSet={`${src.slice(0, -5)}-1100.webp 1100w, ${src} 1800w`} sizes="(max-width: 1000px) 110vw, 50vw" alt={i ? '' : 'Alex Gerzon'} loading="lazy" width={1800} height={1839} />)}</div>
      <div className="words">
        <h2>{ABOUT}</h2>
        <p>Ten years in software, at companies like SAP and OpticsPlanet, and the projects above. I plan, design and build yours the same way: down to the last pixel, with nobody in between.</p>
        <div className="process">
          <input type="range" min={0} max={2} step={0.01} value={v} onChange={(e) => take(+e.target.value)} aria-label="From sketch to the real thing" aria-valuetext={STEPS[step]} style={{ '--v': v / 2 } as React.CSSProperties} />
          <div className="stops">{STEPS.map((s, i) => <button key={s} className={step === i ? 'now' : ''} onClick={() => take(i)}>{s}</button>)}</div>
          <p key={step} className="why">{why}</p>
        </div>
        <div className="before"><p>Where I've worked</p><ul>{[['sap', 'SAP'], ['optics', 'OpticsPlanet'], ['pvh', 'PVH'], ['rutgers', 'Rutgers University']].map(([f, n]) => <li key={f}><img src={`/images/companies/${f}.webp`} alt={n} title={n} loading="lazy" /></li>)}</ul></div>
      </div>
      <div className="phone-side" ref={side} onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); Object.assign(pointer.current, { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, on: true }); }} onPointerLeave={() => { pointer.current.on = false; }}>
        <div className="backdrop" aria-hidden><div className="world" key={id}><Scene pointer={pointer} active={false} open={false} running={seen} mini bare /></div></div>
        <div className="drag" onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); take(((e.clientX - r.left) / r.width) * 2.2 - 0.1); }}><Phone id={id} v={v} /></div>
        {PROJECTS.length > 1 && <div className="picker" role="group" aria-label="Choose a project">{PROJECTS.map((p) => <button key={p.id} aria-pressed={p.id === id} aria-label={p.name} title={p.name} onClick={() => setId(p.id)}><img src={`/worlds/${ICONS[p.id]}.svg`} alt="" /></button>)}</div>}
      </div>
    </section>
  );
}
