import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { ABOUT } from './copy';
import { ICONS, PROJECTS, type ProjectId } from './projects';
import { PHONE, isPhone, reducedMotion, type Pointer } from './loop';
import { SCENES } from './scenes';
import { SCREENS } from './mockups';
import Phone from './Phone';
import { useStopped } from './still';

/** One photo per step: neutral, smiling, laughing. They line up exactly, so the slider blends from one to the next. */
const FACES = ['/worlds/alex.webp', '/worlds/alex-smile.webp', '/worlds/alex-laugh.webp'];
const STEPS = ['Sketch', 'Design', 'The real thing'];
/** Before the next picture in the browser; nothing while the site is built. */
const useFirst = typeof window === 'undefined' ? useEffect : useLayoutEffect;
const within = (v: number) => Math.max(0, Math.min(2, v));

/** Whether this person has slid the phone or tapped a step before. Then the hint doesn't come back. */
const KNOWS = 'gerz.slid';
const knows = () => { try { return localStorage.getItem(KNOWS) === '1'; } catch { return false; } };
const ease = (k: number) => { const c = Math.max(0, Math.min(1, k)); return c * c * (3 - 2 * c); };

/**
 * Who Alex is, and how a project goes from a sketch to the real thing: a number from 0 to 2 that moves the phone's screen and Alex's face together.
 * On a wide screen a slider or the mouse over the phone sets it. On a phone it is all on one screen, and the phone itself is what you slide.
 * The number is painted straight into the styles; React only hears about the step, so a finger never waits for it.
 */
export default function About({ id, setId }: { id: ProjectId; setId: (id: ProjectId) => void }) {
  const [step, setStep] = useState(0), [seen, setSeen] = useState(false), [near, setNear] = useState(false), [there, setThere] = useState(false), [known, setKnown] = useState(true);
  const root = useRef<HTMLElement>(null), face = useRef<HTMLDivElement>(null), ring = useRef<HTMLElement>(null), back = useRef<HTMLDivElement>(null), drag = useRef<HTMLDivElement>(null), phone = useRef<HTMLDivElement>(null), hand = useRef<HTMLElement>(null), range = useRef<HTMLInputElement>(null), box = useRef<HTMLElement>(null);
  const at = useRef(0), raf = useRef(0), played = useRef<ProjectId | null>(null);
  const grip = useRef<{ id: number; x: number; y: number; from: number; v: number; start: number; t: number; began: number; speed: number; width: number; on: boolean } | null>(null);
  const pointer = useRef<Pointer>({ x: 0.5, y: 0.5, on: false });
  const Scene = SCENES[id], stopped = useStopped(seen, id);
  const why = ['We agree on what it does and who it is for. Boxes and arrows, nothing pretty, easy to change.', 'It gets its colors, type and personality. You see it before it is built.', `Working software, tested and launched. This is ${SCREENS[id].what}.`][step];
  // On a phone all three take two lines, so the panel keeps its height.
  const short = ['We agree on what it does. Boxes and arrows, easy to change.', why, `Working software, tested and launched. This is ${PROJECTS.find((p) => p.id === id)!.name}${id === 'whathelped' ? ', with made-up data' : ''}.`][step];

  /** With `glide`, everything moves to its new place by CSS transitions: set once, with nothing that has to keep running. */
  const paint = (to: number, glide = false) => {
    const v = at.current = within(to), set = (el: Element | null, k: string, n: number) => (el as HTMLElement).style.setProperty(k, String(n));
    root.current!.classList.toggle('glide-on', glide);
    // None of these numbers is handed down (@property in site.css), so the drawings inside are left in peace. Each element that uses one gets its own:
    // Safari doesn't notice a change that reaches ::before or ::after with `inherit`.
    phone.current!.querySelectorAll('.wipe').forEach((el, i) => { const k = within(Math.min(1, v - i)); set(el, '--part', k); set(el.firstElementChild, '--part', k); });
    phone.current!.querySelectorAll('.edge').forEach((el, i) => { const k = within(Math.min(1, v - i)); set(el, '--part', k); set(el, '--cut', +(k > 0.01 && k < 0.99)); });
    face.current!.querySelectorAll('img').forEach((img, i) => { if (i) set(img, 'opacity', Math.max(0, Math.min(1, (v - i) * 2.5 + 1.75))); });
    [ring, range, box].forEach((el) => set(el.current, '--v', v / 2));
    // The steps' words too: each takes the color of what lies under it, dark on the white box (site.css). Each gets the number itself, for the same reason.
    box.current!.parentElement!.querySelectorAll('button').forEach((el) => set(el, '--v', v / 2));
    range.current!.value = String(v);
    setStep(Math.min(2, Math.round(v)));
  };
  /** On a phone the whole device gives way a little under the finger. */
  const lean = (px: number) => [phone, face].forEach((el) => el.current!.style.setProperty('--pull', `${px.toFixed(1)}px`));
  const still = () => { cancelAnimationFrame(raf.current); hand.current!.style.opacity = '0'; };
  const take = (to: number, glide = false) => { still(); played.current = id; paint(to, glide); };
  const learn = () => { setKnown(true); try { localStorage.setItem(KNOWS, '1'); } catch { /* storage is off */ } };
  const settle = (to: number) => { take(to, true); lean(0); learn(); };

  useEffect(() => {
    setKnown(knows());
    const watch = (el: Element, set: (on: boolean) => void, share: number) => { const io = new IntersectionObserver((es) => set(es[es.length - 1].intersectionRatio > share), { threshold: [0, share, share + 0.3] }); io.observe(el); return io; };
    const close = new IntersectionObserver((es) => setNear(es[es.length - 1].isIntersecting), { rootMargin: '60px' }); close.observe(back.current!);
    const ios = [watch(back.current!, setSeen, 0.2), watch(drag.current!, setThere, 0.6), close];
    return () => ios.forEach((io) => io.disconnect());
  }, []);
  // Another project brings a new screen, which starts where the last one was.
  useFirst(() => paint(at.current), [id]);
  // Plays from sketch to real when it comes into view or the project changes; touching it takes over. On a phone it plays once per project, when nearly all of it shows.
  // The first time there, a hand shows how it goes instead: it slides the sketch to the design and back, and leaves the rest to the visitor.
  const ready = isPhone() ? there : seen;
  useEffect(() => {
    if (!ready || (isPhone() && played.current === id)) return;
    if (reducedMotion()) { paint(2); return; }
    const start = performance.now(), teach = isPhone() && !knows() && !played.current, [a, b, end] = isPhone() ? [0.5, 1.9, 2.9] : [0.9, 3, 4.4], w = phone.current!.offsetWidth, x = phone.current!.offsetLeft;
    const tick = (now: number) => {
      const t = (now - start) / 1000;
      if (teach) {
        const k = ease((t - 0.7) / 1.1) - ease((t - 2.2) / 1);
        paint(k); lean(5 * k);
        hand.current!.style.opacity = String(Math.min(1, Math.max(0, (t - 0.2) * 4), Math.max(0, (3.5 - t) * 4)));
        hand.current!.style.transform = `translateX(${x + w * (0.2 + 0.5 * k)}px) scale(${1.15 - 0.15 * ease((t - 0.4) / 0.3)})`;
      } else paint(ease((t - a) / (isPhone() ? 1 : 1.3)) + ease((t - b) / (isPhone() ? 1 : 1.3)));
      if (t < (teach ? 3.5 : end)) raf.current = requestAnimationFrame(tick); else played.current = id;
    };
    raf.current = requestAnimationFrame(tick);
    return () => { still(); lean(0); };
  }, [id, ready]);

  const look = (e: PointerEvent) => {
    const r = face.current!.getBoundingClientRect();
    face.current!.style.setProperty('--fx', `${(0.5 - (e.clientX - r.left) / r.width) * 2.2}%`); face.current!.style.setProperty('--fy', `${(0.5 - (e.clientY - r.top) / r.height) * 2.2}%`);
  };
  // A finger moves the steps by how far it goes, not by where it lands. Half the phone's width is the whole way. Up and down stays the page's (touch-action in site.css).
  const down = (e: PointerEvent) => { if (e.pointerType !== 'mouse' && e.isPrimary) grip.current = { id: e.pointerId, x: e.clientX, y: e.clientY, from: e.clientX, v: 0, start: 0, t: e.timeStamp, began: 0, speed: 0, width: Math.max(34, phone.current!.offsetWidth / 4), on: false }; };
  const move = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') { const r = phone.current!.getBoundingClientRect(); take(((e.clientX - r.left) / r.width) * 2.2 - 0.1); learn(); return; }
    const g = grip.current;
    if (!g || g.id !== e.pointerId) return;
    if (!g.on) {
      const dx = Math.abs(e.clientX - g.x), dy = Math.abs(e.clientY - g.y);
      if (Math.max(dx, dy) < 4) return;
      if (dy > dx) { grip.current = null; return; }
      // Caught while it still glides to a step: go on from where it is, not from where it was going.
      const gliding = root.current!.classList.contains('glide-on') ? new DOMMatrix(getComputedStyle(box.current!).transform).m41 / box.current!.offsetWidth : at.current;
      Object.assign(g, { on: true, x: e.clientX, from: e.clientX, t: e.timeStamp, began: e.timeStamp, v: gliding, start: gliding }); take(gliding); learn();
      return;
    }
    const by = (e.clientX - g.x) / g.width, dt = Math.max(1, e.timeStamp - g.t) / 1000;
    g.speed += (by / dt - g.speed) * 0.5; g.x = e.clientX; g.t = e.timeStamp;
    // A little further than the ends, where only the device still gives way.
    g.v = Math.max(-0.5, Math.min(2.5, g.v + by));
    paint(g.v);
    if (!reducedMotion()) lean(4 * Math.tanh((e.clientX - g.from) / 100) + 8 * (g.v - at.current));
  };
  const up = (e: PointerEvent) => {
    const g = grip.current;
    if (!g || g.id !== e.pointerId) return;
    grip.current = null;
    if (!g.on) return;
    const v = at.current, way = Math.sign(e.clientX - g.from), from = g.start;
    // A flick is one step from where it began. A slower slide rests on the nearest step, a little in favor of the way it went.
    if (e.type !== 'pointercancel' && e.timeStamp - g.began < 220 && Math.abs(g.speed) > 2) settle(within(way > 0 ? Math.floor(from + 0.05) + 1 : Math.ceil(from - 0.05) - 1));
    else settle(Math.round(within(v + way * 0.15)));
  };
  return (
    <section id="about" className="about" ref={root} style={{ '--tone': PROJECTS.find((p) => p.id === id)!.color } as CSSProperties}>
      <div className="face" ref={face} onPointerMove={look}>{FACES.map((src, i) => <img key={src} style={{ opacity: i ? 0 : 1 }} src={src} srcSet={`${src.slice(0, -5)}-640.webp 640w, ${src.slice(0, -5)}-1100.webp 1100w, ${src} 1800w`} sizes={`${PHONE.replace(/(.+), (.+)/, '$1 200px, $2 200px')}, (max-width: 1000px) 110vw, max(50vw, 720px)`} alt={i ? '' : 'Alex Gerzon'} loading="lazy" width={1800} height={1839} />)}<i className="ring" ref={ring} /></div>
      <div className="words">
        <h2>{ABOUT}</h2>
        <p>Ten years in software, at companies like SAP and OpticsPlanet, and the projects above. I plan, design and build yours the same way: down to the last pixel, with nobody in between.</p>
        <div className="process">
          <input ref={range} type="range" min={0} max={2} step={0.01} defaultValue={0} onChange={(e) => take(+e.target.value)} aria-label="From sketch to the real thing" aria-valuetext={STEPS[step]} />
          <div className="stops"><i className="box" ref={box} />{STEPS.map((s, i) => <button key={s} className={step === i ? 'now' : ''} onClick={() => (isPhone() ? settle(i) : take(i))}>{s}</button>)}</div>
          <p className={`slide-me${there ? ' on' : ''}${known ? ' gone' : ''}`} aria-hidden><span><svg viewBox="0 0 24 24"><path d="M8 7l-5 5 5 5M16 7l5 5-5 5M3 12h18" /></svg>Slide the phone, or tap a step</span></p>
          <p key={step} className="why"><span className="on-wide">{why}</span><span className="on-phone">{short}</span></p>
        </div>
        <div className="before"><p>Where I've worked</p><ul>{[['sap', 'SAP'], ['optics', 'OpticsPlanet'], ['pvh', 'PVH'], ['rutgers', 'Rutgers University']].map(([f, n]) => <li key={f}><img src={`/images/companies/${f}.webp`} alt={n} title={n} loading="lazy" /></li>)}</ul></div>
      </div>
      <div className="phone-side" onPointerMove={(e) => { const r = back.current!.getBoundingClientRect(); Object.assign(pointer.current, { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, on: true }); }} onPointerLeave={() => { pointer.current.on = false; }}>
        <div className="backdrop" ref={back} aria-hidden><div className={`world${near && !stopped ? '' : ' still'}`} key={id}><Scene pointer={pointer} active={false} open={false} running={seen && !stopped} mini bare /></div></div>
        <div className="drag" ref={drag} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <Phone id={id} box={phone} />
          <i className="hand" ref={hand} aria-hidden><svg viewBox="0 0 24 24"><path d="M8 13.500v-9a1.800 1.800 0 0 1 3.600 0v6a1.700 1.700 0 0 1 3.400.3 1.700 1.700 0 0 1 3.300.6 1.500 1.500 0 0 1 2.700 1.100v3a6.500 6.500 0 0 1-6.500 6.500H13a6 6 0 0 1-4.500-2l-4.200-4.400a1.700 1.700 0 0 1 2.500-2.300z" /></svg></i>
        </div>
        {PROJECTS.length > 1 && <div className="picker" role="group" aria-label="Choose a project"><span className="picker-say" aria-hidden><span className="say-touch">Tap one</span><span className="say-mouse">Click one</span></span>{PROJECTS.map((p) => <button key={p.id} aria-pressed={p.id === id} aria-label={p.name} title={p.name} onClick={() => setId(p.id)}><img src={`/worlds/${ICONS[p.id]}.svg`} alt="" /></button>)}</div>}
      </div>
    </section>
  );
}
