import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { ABOUT } from './copy';
import { PROJECTS, type ProjectId } from './projects';
import { PHONE, isPhone, reducedMotion, type Pointer } from './loop';
import { SCENES } from './scenes';
import { SCREENS } from './mockups';
import Phone from './Phone';

/** One photo per step: neutral, smiling, laughing. They line up exactly, so the slider blends from one to the next. */
const FACES = ['/worlds/alex.webp', '/worlds/alex-smile.webp', '/worlds/alex-laugh.webp'];
const STEPS = ['Sketch', 'Design', 'The real thing'];
const ICONS: Record<ProjectId, string> = { spysocial: 'i-spysocial', vero: 'i-vero', wellinhaled: 'i-wellinhaled', whathelped: 'i-whathelped', grumpyshib: 'shiba', duotrackr: 'duotrackr', neptolab: 'neptolab' };
/** Before the next picture in the browser; nothing while the site is built. */
const useFirst = typeof window === 'undefined' ? useEffect : useLayoutEffect;
const within = (v: number) => Math.max(0, Math.min(2, v));

/**
 * Who Alex is, and how a project goes from a sketch to the real thing: a number from 0 to 2 that moves the phone's screen and Alex's face together.
 * On a wide screen a slider or the mouse over the phone sets it. On a phone it is all on one screen, and the phone itself is what you slide.
 * The number is painted straight into the styles; React only hears about the step, so a finger never waits for it.
 */
export default function About({ id, setId }: { id: ProjectId; setId: (id: ProjectId) => void }) {
  const [step, setStep] = useState(0), [seen, setSeen] = useState(false), [there, setThere] = useState(false), [slid, setSlid] = useState(false);
  const face = useRef<HTMLDivElement>(null), back = useRef<HTMLDivElement>(null), drag = useRef<HTMLDivElement>(null), phone = useRef<HTMLDivElement>(null), range = useRef<HTMLInputElement>(null), stops = useRef<HTMLDivElement>(null);
  const at = useRef(0), pull = useRef(0), raf = useRef(0), played = useRef<ProjectId | null>(null);
  const grip = useRef<{ id: number; x: number; y: number; from: number; t: number; speed: number; width: number; on: boolean } | null>(null);
  const pointer = useRef<Pointer>({ x: 0.5, y: 0.5, on: false });
  const Scene = SCENES[id];
  const why = ['We agree on what it does and who it is for. Boxes and arrows, nothing pretty, easy to change.', 'It gets its colors, type and personality. You see it before I build it.', `Working software, tested and launched. This is ${SCREENS[id].what}.`][step];

  const paint = (to: number) => {
    const v = at.current = within(to), set = (el: Element | null, k: string, n: number) => (el as HTMLElement).style.setProperty(k, String(n));
    // None of these numbers is handed down (@property in site.css), so each element that uses one gets its own and the drawings inside are left in peace.
    phone.current!.querySelectorAll('.wipe').forEach((el, i) => { const k = within(Math.min(1, v - i)); set(el, '--part', k); set(el.firstElementChild, '--part', k); });
    const edge = phone.current!.querySelector('.edge'); set(edge, '--part', v % 1); set(edge, 'opacity', +(v > 0.01 && v < 1.99 && Math.abs(v - 1) > 0.01));
    face.current!.querySelectorAll('img').forEach((img, i) => { if (i) set(img, 'opacity', Math.max(0, Math.min(1, (v - i) * 2.5 + 1.75))); });
    set(range.current, '--v', v / 2);
    // The ring and the white box are ::after and ::before. Safari leaves those standing when a number that isn't handed down changes, so theirs is an ordinary one.
    [face, stops].forEach((el) => set(el.current, '--at', v / 2));
    range.current!.value = String(v);
    setStep(Math.min(2, Math.round(v)));
  };
  /** On a phone the whole device gives way a little under the finger. */
  const lean = (px: number) => { pull.current = px; [phone, face].forEach((el) => el.current!.style.setProperty('--pull', `${px.toFixed(2)}px`)); };
  const take = (to: number) => { cancelAnimationFrame(raf.current); played.current = id; paint(to); };
  /** Comes to rest on a step like a spring, going on at the speed the finger had. */
  const settle = (to: number, speed = 0) => {
    take(at.current);
    if (reducedMotion()) { lean(0); paint(to); return; }
    const start = performance.now(), w = 13, a = at.current - to, b = speed + w * a, p = pull.current;
    const tick = (now: number) => { const t = Math.max(0, now - start) / 1000, e = Math.exp(-w * t), end = t > 0.7; paint(end ? to : to + (a + b * t) * e); lean(end ? 0 : p * (1 + w * t) * e); if (!end) raf.current = requestAnimationFrame(tick); };
    raf.current = requestAnimationFrame(tick);
  };

  useEffect(() => {
    const watch = (el: Element, set: (on: boolean) => void, share: number) => { const io = new IntersectionObserver((es) => set(es[es.length - 1].intersectionRatio > share), { threshold: [0, share, share + 0.3] }); io.observe(el); return io; };
    const ios = [watch(back.current!, setSeen, 0.2), watch(drag.current!, setThere, 0.6)];
    return () => ios.forEach((io) => io.disconnect());
  }, []);
  // Another project brings a new screen, which starts where the last one was.
  useFirst(() => paint(at.current), [id]);
  // Plays from sketch to real when it comes into view or the project changes; touching it takes over. On a phone it plays once per project, when nearly all of it shows.
  const ready = isPhone() ? there : seen;
  useEffect(() => {
    if (!ready || (isPhone() && played.current === id)) return;
    if (reducedMotion()) { paint(2); return; }
    const start = performance.now(), ease = (k: number) => { const c = Math.max(0, Math.min(1, k)); return c * c * (3 - 2 * c); };
    const tick = (now: number) => { const t = (now - start) / 1000; paint(ease((t - 0.9) / 1.3) + ease((t - 3) / 1.3)); if (t < 4.4) raf.current = requestAnimationFrame(tick); else played.current = id; };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [id, ready]);

  const look = (e: PointerEvent) => {
    const r = face.current!.getBoundingClientRect();
    face.current!.style.setProperty('--fx', `${(0.5 - (e.clientX - r.left) / r.width) * 2.2}%`); face.current!.style.setProperty('--fy', `${(0.5 - (e.clientY - r.top) / r.height) * 2.2}%`);
  };
  // A finger moves the steps by how far it goes, not by where it lands. Up and down stays the page's (touch-action in site.css).
  const down = (e: PointerEvent) => { if (e.pointerType !== 'mouse' && e.isPrimary) grip.current = { id: e.pointerId, x: e.clientX, y: e.clientY, from: e.clientX, t: e.timeStamp, speed: 0, width: Math.max(110, phone.current!.offsetWidth * 0.6), on: false }; };
  const move = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') { const r = phone.current!.getBoundingClientRect(); take(((e.clientX - r.left) / r.width) * 2.2 - 0.1); setSlid(true); return; }
    const g = grip.current;
    if (!g || g.id !== e.pointerId) return;
    if (!g.on) {
      const dx = Math.abs(e.clientX - g.x), dy = Math.abs(e.clientY - g.y);
      if (Math.max(dx, dy) < 4) return;
      if (dy > dx) { grip.current = null; return; }
      Object.assign(g, { on: true, x: e.clientX, from: e.clientX, t: e.timeStamp }); take(at.current); setSlid(true);
      return;
    }
    const by = (e.clientX - g.x) / g.width, dt = Math.max(1, e.timeStamp - g.t) / 1000;
    g.speed += (by / dt - g.speed) * 0.5; g.x = e.clientX; g.t = e.timeStamp;
    paint(at.current + by);
    if (!reducedMotion()) lean(16 * Math.tanh((e.clientX - g.from) / 120));
  };
  const up = (e: PointerEvent) => {
    const g = grip.current;
    if (!g || g.id !== e.pointerId) return;
    grip.current = null;
    if (!g.on) return;
    const speed = e.type === 'pointercancel' || e.timeStamp - g.t > 90 ? 0 : g.speed;
    settle(Math.round(within(at.current + speed * 0.16)), speed);
  };
  return (
    <section id="about" className="about" style={{ '--tone': PROJECTS.find((p) => p.id === id)!.color } as CSSProperties}>
      <div className="face" ref={face} onPointerMove={look}>{FACES.map((src, i) => <img key={src} style={{ opacity: i ? 0 : 1 }} src={src} srcSet={`${src.slice(0, -5)}-640.webp 640w, ${src.slice(0, -5)}-1100.webp 1100w, ${src} 1800w`} sizes={`${PHONE.replace(/(.+), (.+)/, '$1 200px, $2 200px')}, (max-width: 1000px) 110vw, max(50vw, 720px)`} alt={i ? '' : 'Alex Gerzon'} loading="lazy" width={1800} height={1839} />)}</div>
      <div className="words">
        <h2>{ABOUT}</h2>
        <p>Ten years in software, at companies like SAP and OpticsPlanet, and the projects above. I plan, design and build yours the same way: down to the last pixel, with nobody in between.</p>
        <div className="process">
          <input ref={range} type="range" min={0} max={2} step={0.01} defaultValue={0} onChange={(e) => take(+e.target.value)} aria-label="From sketch to the real thing" aria-valuetext={STEPS[step]} />
          <div className="stops" ref={stops}>{STEPS.map((s, i) => <button key={s} className={step === i ? 'now' : ''} onClick={() => (isPhone() ? settle(i) : take(i))}>{s}</button>)}</div>
          <p key={step} className="why">{why}</p>
        </div>
        <div className="before"><p>Where I've worked</p><ul>{[['sap', 'SAP'], ['optics', 'OpticsPlanet'], ['pvh', 'PVH'], ['rutgers', 'Rutgers University']].map(([f, n]) => <li key={f}><img src={`/images/companies/${f}.webp`} alt={n} title={n} loading="lazy" /></li>)}</ul></div>
      </div>
      <div className="phone-side" onPointerMove={(e) => { const r = back.current!.getBoundingClientRect(); Object.assign(pointer.current, { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, on: true }); }} onPointerLeave={() => { pointer.current.on = false; }}>
        <div className="backdrop" ref={back} aria-hidden><div className="world" key={id}><Scene pointer={pointer} active={false} open={false} running={seen} mini bare /></div></div>
        <div className="drag" ref={drag} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <Phone id={id} box={phone} />
          <p className={`slide-me${there ? ' on' : ''}${slid ? ' gone' : ''}`} aria-hidden><svg viewBox="0 0 24 24"><path d="M8 13.500v-9a1.800 1.800 0 0 1 3.600 0v6a1.700 1.700 0 0 1 3.400.3 1.700 1.700 0 0 1 3.300.6 1.500 1.500 0 0 1 2.700 1.100v3a6.500 6.500 0 0 1-6.500 6.500H13a6 6 0 0 1-4.500-2l-4.200-4.400a1.700 1.700 0 0 1 2.500-2.300z" /></svg>Slide the phone</p>
        </div>
        {PROJECTS.length > 1 && <div className="picker" role="group" aria-label="Choose a project">{PROJECTS.map((p) => <button key={p.id} aria-pressed={p.id === id} aria-label={p.name} title={p.name} onClick={() => setId(p.id)}><img src={`/worlds/${ICONS[p.id]}.svg`} alt="" /></button>)}</div>}
      </div>
    </section>
  );
}
