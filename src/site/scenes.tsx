import { memo, useEffect, useRef, useState, type CSSProperties, type FC } from 'react';
import Log from './Log';
import Devices from './Devices';
import Tour from './Tour';
import { Capsule, Lineup, useHearts, Vape, Vapes, Wheel } from './heroes';
import type { ProjectId } from './projects';
import { beside, fit2d, inQuiet, isPhone, lerp, panelEdge, PHONE, reducedMotion, sizeOf, useLoop, type SceneProps } from './loop';
import { ADS } from './ads';
import { createSmoke } from './smoke';

const TAU = Math.PI * 2;
const rnd = (i: number) => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

/** A pointer that trails the real one, and wanders near the middle when nobody is there. */
function useTrail(pointer: SceneProps['pointer'], ease = 0.09, wander = 0.07, rest = 0.5) {
  const p = useRef({ x: 0.5, y: 0.5 }), was = useRef(0);
  return (t: number) => {
    // The same speed on every screen, whatever its refresh rate.
    const q = pointer.current!, k = 1 - (1 - ease) ** (Math.min(0.1, t - was.current) * 60); was.current = t;
    p.current.x = lerp(p.current.x, q.on ? q.x : rest + wander * Math.sin(t * 0.7), k);
    p.current.y = lerp(p.current.y, q.on ? q.y : 0.48 + wander * Math.cos(t * 0.9), k);
    return p.current;
  };
}

const FRONTS = ['vineyard', 'spy', 'kangaroo'];
/** The role card alone, for the small worlds in the footer. */
const Card: FC<{ running: boolean }> = ({ running }) => {
  const [turn, setTurn] = useState(1);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setTurn((n) => n + 1), 5200);
    return () => clearInterval(id);
  }, [running]);
  // Odd turns show a front, even turns the back; the front changes while it faces away.
  const front = Math.floor(turn / 2) % FRONTS.length;
  return <div className="spy-card"><span><b className={turn % 2 ? 'up' : ''}><img src="/worlds/card-back.webp" alt="" />{FRONTS.map((f, i) => <img key={f} className={`front${i === front ? ' now' : ''}`} src={`/worlds/card-${f}.webp`} alt="" />)}</b></span></div>;
};
/** Holds the part on show when nobody outside does, as in the window further down the page. */
const useShow = (show: SceneProps['show'], first: number) => {
  const [at, go] = useState(first), [held, hold] = useState(false);
  return show ?? { at, go, held, hold, ask: null };
};
const Spy: FC<SceneProps> = ({ pointer, active, open, running, mini, bare, tour, panel, show }) => {
  const root = useRef<HTMLDivElement>(null), trail = useTrail(pointer, 0.07, 0.12), s = useShow(show, 1), walk = open && tour && !isPhone();
  useLoop((t) => {
    const p = trail(t), el = root.current!.querySelector<HTMLElement>('.devs, .spy-card span');
    if (el) el.style.transform = `rotateX(${(0.5 - p.y) * 6}deg) rotateY(${(p.x - 0.5) * 9}deg)`;
  }, running);
  return (
    <div className="spy" ref={root}>
      <div className="spy-rays" />
      <div className="spy-agents" aria-hidden>
        {['cyan', 'lilac', 'spy', 'lime', 'orange'].map((a) => <img key={a} src={`/worlds/agent-${a}.svg`} alt="" width={512} height={818} />)}
      </div>
      {mini ? !bare && <Card running={running} /> : !walk && <Devices id="spysocial" at={s.at} go={s.go} held={s.held} hold={s.hold} running={running} films={open || (active && !isPhone())} words={!!panel && !isPhone()} />}
      {walk && <Tour id="spysocial" ask={s.ask} onAt={s.go} />}
      <img className="mark spy-mark" src="/worlds/spysocial.svg" alt="SpySocial" />
    </div>
  );
};

/** Photos Veronika approved for this site; `x` is where the subject stands, in percent, so narrow windows frame it. */
const ROLL = [{ n: 4, x: 44 }, { n: 1, x: 36 }, { n: 3, x: 30 }, { n: 2, x: 56 }, { n: 5, x: 46 }];
const Vero: FC<SceneProps> = ({ pointer, open, running, mini, panel, tour, demo, show }) => {
  const s = useShow(show, 0), walk = open && tour && !isPhone(), busy = walk || demo;
  const root = useRef<HTMLDivElement>(null), finder = useRef<HTMLDivElement>(null), sharp = useRef<HTMLDivElement>(null), trail = useTrail(pointer, 0.12, 0.05), box = useRef('');
  const [n, setN] = useState(0), [shot, setShot] = useState(0), [ahead, setAhead] = useState(false);
  // The other photos load once the page has settled and somebody is looking.
  useEffect(() => { if (!running) return; const id = setTimeout(() => setAhead(true), 2600); return () => clearTimeout(id); }, [running]);
  useEffect(() => {
    if (!running || open) return;
    const id = setInterval(() => setN((v) => (v + 1) % ROLL.length), 5200);
    return () => clearInterval(id);
  }, [running, open]);
  useLoop((t) => {
    const p = trail(t), { w: W, h: H } = sizeOf(root.current!), f = sizeOf(finder.current!), fx = p.x * W - f.w / 2, fy = p.y * H - f.h / 2;
    finder.current!.style.transform = `translate3d(${fx}px,${fy}px,0)`;
    // Setting a size makes the browser lay the page out again, so only when it changed.
    if (box.current !== `${W} ${H}`) { box.current = `${W} ${H}`; Object.assign(sharp.current!.style, { width: `${W}px`, height: `${H}px` }); }
    sharp.current!.style.transform = `translate3d(${-fx}px,${-fy}px,0)`;
    // The camera's screen shows what the focus frame sees.
    const view = lcd.current, v = view && sizeOf(view);
    if (v?.w) {
      const z = v.w / f.w, w = Math.min(W, sizeOf(root.current!.parentElement!.parentElement!).w), x = p.x * W - (W - w) / 2, y = p.y * H;
      (view!.firstElementChild as HTMLElement).style.cssText = `width:${w}px;height:${H}px;transform:translate3d(${v.w / 2 - x * z}px,${v.h / 2 - y * z}px,0) scale(${z})`;
    }
  }, running);
  const shoot = () => { setShot((s) => s + 1); setN((v) => (v + 1) % ROLL.length); };
  const lcd = useRef<HTMLDivElement>(null);
  const roll = (cls: string, alt: string) => (
    <div className={`fill ${cls}`}>{ROLL.map((p, i) => (i === n || (ahead && (i === (n + 1) % ROLL.length || i === (n + ROLL.length - 1) % ROLL.length))) && (
      <img key={p.n} className={i === n ? 'now' : ''} style={{ objectPosition: `${p.x}% 45%` }} src={`/worlds/vero-${p.n}-2880.webp`} srcSet={[1000, 1600, 2880].map((w) => `/worlds/vero-${p.n}-${w}.webp ${w}w`).join(', ')} sizes={mini ? '50vw' : '(max-width: 900px) 70vw, 100vw'} alt={i === n ? alt : ''} />
    ))}</div>
  );
  return (
    <div className={`vero${busy ? ' busy' : ''}`} ref={root} onClick={open && !busy ? shoot : undefined}>
      {roll('vero-scene', 'A photo by Vero Photography')}
      <div className="vero-finder" ref={finder} aria-hidden><div className="vero-sharp"><div ref={sharp}>{roll('vero-scene', '')}</div></div><i /><i /><i /><i /><b /></div>
      {shot > 0 && <div key={shot} className="vero-flash" />}
      {!mini && <div className="vero-dim" />}
      <picture>{!mini && <source media={PHONE} srcSet="/worlds/vero-small.svg" />}<img className="mark vero-mark" src={`/worlds/vero${mini ? '-small' : ''}.svg`} alt="Vero Photography" /></picture>
      {demo && <Devices id="vero" at={s.at} go={s.go} held={s.held} hold={s.hold} running={running} films={open || !!panel || !ADS} words={!!panel || !ADS} />}
      {walk && <Tour id="vero" ask={s.ask} onAt={s.go} />}
      {panel && !mini && !busy && <button className="vero-cam" aria-label="Take the next photo" onClick={(e) => { e.stopPropagation(); shoot(); }}><span>Take the next photo</span><div ref={lcd}><div><img src={`/worlds/vero-${ROLL[n].n}-1000.webp`} alt="" style={{ objectPosition: `${ROLL[n].x}% 45%` }} /></div></div><img src="/worlds/camera.webp" alt="" />{shot > 0 && <i key={shot} />}</button>}
    </div>
  );
};

/** One real product from the site, read on December 15, 2026. Stores stay unnamed and the brand's photo stays out. */
const INSIDE = [['Nicotine', 'Not great', '#ff9a5c'], ['Natural and artificial flavors', 'Not named', '#ffd56b'], ['Vegetable glycerin', 'Low', '#b3b0e6'], ['Propylene glycol', 'Low', '#b3b0e6']];
const Inhaled: FC<SceneProps> = ({ pointer, active, open, running, mini, panel }) => {
  const cv = useRef<HTMLCanvasElement>(null), draw = useRef<ReturnType<typeof createSmoke>>(), trail = useTrail(pointer, 0.1, 0.1, panel && !isPhone() ? 0.7 : 0.5), k = useRef(0.4), gone = useRef(0);
  const [cleared, setCleared] = useState(false), make = () => { if (draw.current === undefined && cv.current) draw.current = createSmoke(cv.current); };
  // Made in a quiet moment, not while the page starts.
  useEffect(() => inQuiet(make), []);
  // Full screen, the smoke lifts by itself after a moment, so the facts can be read.
  useEffect(() => { if (!open) return setCleared(false); const t = setTimeout(() => setCleared(true), 1500); return () => clearTimeout(t); }, [open]);
  useLoop((t) => {
    make();
    const p = trail(t), still = reducedMotion();
    k.current = lerp(k.current, pointer.current!.on ? 1 : active && !mini ? 0.9 : 0.25, 0.06);
    gone.current = still && active ? 1 : lerp(gone.current, cleared ? 1 : panel && !mini && !isPhone() ? 0.55 : 0, 0.04);
    draw.current?.(t, p.x, p.y, k.current, gone.current);
  }, running);
  return (
    <div className="inhaled">
      <Vapes />
      {!mini && <div className="sheet" aria-hidden={!active}>
        <div className="sheet-top"><h2>What's really in a vape?</h2><p>Many boxes say "flavors" and stop there. Well Inhaled looks for the rest, and says so when a maker won't tell.</p></div>
        <h3><small>For example</small>TiMi Shisha 150K, Magic Love</h3>
        <section><h4>What's in it</h4><ul>{INSIDE.map(([n, l, c]) => <li key={n} style={{ '--k': c } as CSSProperties}><span>{n}</span><b>{l}</b></li>)}</ul><p>From a partial list on the box. The label is the site's level of concern.</p></section>
        <section className="rated"><h4>How it rates</h4><p className="big"><img src="/worlds/heart.svg" alt="" />8.2</p>{[['Alex', 8.6], ['Vero', 7.9]].map(([n, v]) => <div key={n} className="rate"><span>{n}</span><i><b style={{ width: `${+v * 10}%` }} /></i><em>{v}</em></div>)}<p>Out of 10, by two people who used it.</p></section>
        <section className="costs"><h4>What it really costs</h4><p className="big">$35.99</p><div className="sum"><i style={{ flexGrow: 19.99 }}>$19.99</i><i style={{ flexGrow: 16 }}>$16.00</i></div><p>The price tag, plus shipping and fees. Best total found, December 15, 2026.</p></section>
        <div className="lab"><svg viewBox="0 0 64 80" aria-hidden><path className="glass-in" d="M14 58h36l6 9a6 6 0 0 1-5 9H13a6 6 0 0 1-5-9z" /><path d="M24 5h16M27 5v26L8 66a7 7 0 0 0 6 10h36a7 7 0 0 0 6-10L37 31V5" /><circle cx="27" cy="62" r="3" /><circle cx="37" cy="68" r="2.500" /><circle cx="34" cy="55" r="2" /></svg><p><b>Next: the lab</b>The plan is to have vapes tested, publish what's inside, and make it part of the rating.</p><span>Planned</span></div>
        <p className="warning">Contains nicotine. Nicotine is addictive.</p>
      </div>}
      <canvas ref={cv} className="fill" />
      <Vape />
      <img className="mark inhaled-mark" src="/worlds/wellinhaled.svg" alt="Well Inhaled" />
      {open && <button className="scene-btn" onClick={() => setCleared((c) => !c)}>{cleared ? 'Bring the smoke back' : 'Clear the smoke'}</button>}
    </div>
  );
};

/** The logo's capsule, drawn once at twice its size: the see-through body, and on it the white half and the stripes. Cutting out 22 turned shapes in every frame is too much for a simple phone. */
function capsule(r: number) {
  return [false, true].map((top) => {
    const cv = document.createElement('canvas'), R = r * 2; cv.width = Math.ceil(R * 2) + 4; cv.height = Math.ceil(R * 3.9) + 4;
    const c = cv.getContext('2d')!; c.translate(cv.width / 2, cv.height / 2); c.beginPath(); c.roundRect(-R, -R * 1.95, R * 2, R * 3.9, R); c.clip();
    if (!top) { c.fillStyle = 'rgb(10,119,132)'; c.fillRect(-R, -R * 2, R * 2, R * 4); return cv; }
    c.fillStyle = '#fff'; c.fillRect(-R, -R * 2, R * 2, R * 1.95);
    c.fillStyle = '#9fe0e2'; for (const b of [0.225, 0.875, 1.525]) c.fillRect(-R, R * b, R * 2, R * 0.4);
    return cv;
  });
}
const Helped: FC<SceneProps> = ({ pointer, active, running, mini, panel }) => {
  const cv = useRef<HTMLCanvasElement>(null), trail = useTrail(pointer), caps = useRef(Array.from({ length: 22 }, () => ({ dx: 0, dy: 0, r: 0, art: [] as HTMLCanvasElement[] })));
  useLoop((t) => {
    const { c, w, h } = fit2d(cv.current!), p = trail(t), night = 0.5 - 0.5 * Math.cos(t * 0.3), mx = (d: number, n: number) => Math.round(lerp(d, n, night));
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, `rgb(${mx(60, 5)},${mx(158, 32)},${mx(170, 50)})`); g.addColorStop(1, `rgb(${mx(150, 10)},${mx(214, 88)},${mx(214, 100)})`);
    
    const phone = isPhone(), px = h / sizeOf(cv.current!).h, line = mini ? h * 0.13 : phone ? (panel ? 94 : 46) * px : 38 * px + h * 0.07, tall = mini ? active ? h * 0.13 : 0 : phone ? 48 * px : h * 0.13, wide = phone ? 125 * px : w * 0.24;
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = night > 0.5 ? '#e9f6ff' : '#ffd27a'; c.beginPath(); c.arc(w / 2 + Math.sin(t * 0.3) * w * 0.36, h * (0.3 + 0.08 * Math.cos(t * 0.3)), h * 0.055, 0, TAU); c.fill();
    caps.current.forEach((q, i) => {
      const x = ((rnd(i) + t * 0.006 * (0.5 + rnd(i + 3))) % 1.1 - 0.05) * w, y = h * (0.1 + rnd(i + 40) * 0.84) + Math.sin(t * 0.6 + i) * h * 0.025;
      const ex = x - p.x * w, ey = y - p.y * h, e = Math.hypot(ex, ey) || 1, push = Math.max(0, h * 0.2 - e) * (pointer.current!.on ? 1 : 0);
      q.dx = lerp(q.dx, ex / e * push, 0.12); q.dy = lerp(q.dy, ey / e * push, 0.12);
      // They float around the name, never behind it.
      const nx = (x - w / 2) / wide, keep = Math.abs(nx) < 1 ? tall * Math.sqrt(1 - nx * nx) : 0, off = y - line, clear = Math.abs(off) < keep ? line + (h * (0.1 + rnd(i + 40) * 0.84) < line ? -keep : keep) : y;
      const r = h * (0.018 + rnd(i + 70) * 0.02), a = rnd(i + 9) * TAU + t * 0.15, cos = Math.cos(a) / 2, sin = Math.sin(a) / 2;
      if (q.r !== r) { q.r = r; q.art = capsule(r); }
      c.setTransform(cos, sin, -sin, cos, x + q.dx, clear + q.dy);
      q.art.forEach((v, n) => { c.globalAlpha = n ? 1 : 0.9 - night * 0.2; c.drawImage(v, -v.width / 2, -v.height / 2); });
    });
    c.globalAlpha = 1; c.setTransform(1, 0, 0, 1, 0, 0);
  }, running);
  return (
    <div className="helped"><canvas ref={cv} className="fill" />
      <p className="mark helped-mark"><svg viewBox="0 0 100 100" aria-hidden><rect width="100" height="100" rx="22.5" fill="#0a7784" /><g transform="rotate(40 50 50)"><path d="M30 49V31a20 20 0 0 1 40 0v18Z" fill="#fff" /><g fill="#9fe0e2"><path d="M30 54.500h40V62H30zM30 67.500h40V69l-1 6H31l-1-6zM33.500 80.500h33c-4 5.500-10 8.500-16.500 8.500s-12.500-3-16.500-8.500Z" /></g></g></svg>What Helped</p>
      <Capsule />
      {!mini && <Log active={active} />}
    </div>
  );
};

/** He flies by himself, never past the edges of what you can see or, on a phone, behind the name and the Open button, and chases the pointer when there is one. */
const Grumpy: FC<SceneProps> = ({ pointer, running, panel, open, mini }) => {
  const root = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), dog = useRef<HTMLImageElement>(null);
  const at = useRef({ x: 0, y: 0, vx: 0, tilt: 0, t: 0, size: 0, ready: false }), show = !!panel && !mini, { step, ui } = useHearts(show);
  useLoop((t) => {
    const { c, w, h } = fit2d(cv.current!), k = w / sizeOf(cv.current!).w, W = w / k, H = h / k, d = at.current, dt = Math.min(0.05, Math.max(0.001, t - d.t)); d.t = t;
    const seen = Math.min(W, sizeOf(root.current!.parentElement!.parentElement!).w || W), phone = isPhone(), tight = phone && !show && !mini ? 104 : 0, L = show && !phone ? panelEdge(!!open) : (W - seen) / 2 + tight, R = (W + seen) / 2 - tight; d.size = sizeOf(dog.current!).w;
    const r = d.size / 2, q = pointer.current!, roam = show ? 0.8 : 0.45, top = H * (show && phone ? 0.36 : 0.3), low = H * (show ? phone ? 0.62 : 0.66 : 0.74);
    const fit = (v: number, a: number, b: number) => a > b ? (a + b) / 2 : Math.max(a, Math.min(b, v));
    const gx = q.on ? q.x * W : (L + R) / 2 + Math.sin(t * 0.55) * Math.max(0, (R - L) / 2 - r) * roam, gy = q.on ? q.y * H : (top + low) / 2 + Math.sin(t * 0.83 + 1) * (low - top) / 2 * roam;
    const x = fit(gx, L + r * 1.04, R - r * 1.04), y = fit(gy, r + (mini ? 0 : phone ? (show ? 108 : 64) : 56 + H * 0.07), H - r - (show ? phone ? 132 : 210 : 0)), e = d.ready ? 1 - Math.exp(-dt * (q.on ? 8 : 2.6)) : 1, px = d.x;
    d.x += (x - d.x) * e; d.y += (y - d.y) * e; d.ready = true;
    d.vx += ((d.x - px) / dt - d.vx) * (1 - Math.exp(-dt * 6)); d.tilt = Math.max(-18, Math.min(18, d.vx * 0.035));
    dog.current!.style.transform = `translate3d(${(d.x - r).toFixed(2)}px,${(d.y - r + Math.sin(t * 2) * H * 0.008).toFixed(2)}px,0) rotate(${d.tilt.toFixed(2)}deg)`;
    c.clearRect(0, 0, w, h);
    // Three soft clouds, each one shape so its parts don't show through each other.
    c.fillStyle = 'rgba(255,255,255,.1)';
    for (const [y0, size, pace, from] of [[0.3, 1, 46, 0], [0.64, 0.7, 64, 30], [0.86, 1.2, 54, 18]]) {
      const u = h * 0.6 * size, x0 = ((t + from) % pace) / pace * (w + u * 1.4) - u * 1.2, y1 = h * y0;
      c.beginPath(); c.roundRect(x0, y1, u, u * 0.4, u * 0.2); c.moveTo(x0 + u * 0.62, y1 + u * 0.06); c.arc(x0 + u * 0.39, y1 + u * 0.06, u * 0.23, 0, TAU); c.moveTo(x0 + u * 0.84, y1 + u * 0.1); c.arc(x0 + u * 0.67, y1 + u * 0.1, u * 0.17, 0, TAU); c.fill();
    }
    step(c, k, dt, L, R, H, show ? H - (phone ? 125 : 215) : 0, mini ? 0 : phone ? (show ? 108 : 60) : 66 + H * 0.07, { x: d.x, y: d.y, r: r * 0.95 });
  }, running);
  return (
    <div className="grumpy" ref={root}>
      <canvas ref={cv} className="fill" />
      <img ref={dog} className="grumpy-dog" src="/worlds/shiba.svg" alt="The GrumpyShib mascot, a flying Shiba in a cape" />
      <p className="mark grumpy-mark">GrumpyShib</p>
      {ui}
    </div>
  );
};

const Duo: FC<SceneProps> = ({ pointer, running }) => {
  const cv = useRef<HTMLCanvasElement>(null), eyes = useRef<HTMLDivElement>(null), trail = useTrail(pointer, 0.16, 0.2);
  useLoop((t) => {
    const { c, w, h } = fit2d(cv.current!), p = trail(t), px = p.x * w, py = p.y * h, R = h * 0.34;
    c.fillStyle = '#07090c'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 74; i++) {
      const x = ((rnd(i) + t * 0.004 * (rnd(i + 5) - 0.5)) % 1) * w, y = rnd(i + 200) * h + Math.sin(t * 0.5 + i) * h * 0.015, d = Math.hypot(x - px, y - py), k = Math.max(0, 1 - d / R);
      if (k) { c.strokeStyle = `rgba(112,214,50,${k * 0.8})`; c.lineWidth = 2; c.beginPath(); c.moveTo(px, py); c.lineTo(x, y); c.stroke(); }
      c.fillStyle = k ? '#7fe03a' : i % 3 ? '#26313b' : '#1c5f9c'; c.beginPath(); c.arc(x, y, h * (0.008 + k * 0.012), 0, TAU); c.fill();
    }
    const a = Math.atan2(p.y - 0.46, p.x - 0.5), m = Math.min(1, Math.hypot(p.x - 0.5, p.y - 0.46) * 5);
    eyes.current!.style.setProperty('--ex', `${Math.cos(a) * m * 4.4}%`); eyes.current!.style.setProperty('--ey', `${Math.sin(a) * m * 4.4}%`);
  }, running);
  return (
    <div className="duo"><canvas ref={cv} className="fill" />
      <div className="duo-bird" ref={eyes}><img src="/worlds/duotrackr.svg" alt="DuoTrackr's owl" /><i /><i /></div>
      <p className="mark duo-mark"><b>Duo</b>Trackr</p>
    </div>
  );
};

/** The logo's nested circles at the size of the screen. The smallest one sits exactly under the pointer. */
const Nepto: FC<SceneProps> = ({ pointer, running, panel, open, mini }) => {
  const cv = useRef<HTMLCanvasElement>(null), trail = useTrail(pointer, 0.12, 0.05, panel && !isPhone() ? beside(Math.hypot(innerWidth, innerHeight) * 0.05, open) : 0.5);
  useLoop((t) => {
    const { c, w, h } = fit2d(cv.current!), p = trail(t), N = 13, R = Math.hypot(w, h) * 0.62, r0 = R / N;
    const at = (i: number) => { const k = i / (N - 1); return { x: lerp(w / 2, p.x * w, k), y: lerp(h / 2, p.y * h, k), r: lerp(R, r0, k) * (1 + 0.012 * Math.sin(t * 1.4 - i * 0.6)) }; };
    for (let i = 0; i < N; i++) {
      // Only the ring that shows, not the whole circle under the next ones: several times less to paint.
      const { x, y, r } = at(i), q = at(i + 1), wide = i < N - 1 ? Math.min(r, r - q.r + Math.hypot(q.x - x, q.y - y) + 3) : r;
      const g = c.createLinearGradient(x - r, 0, x + r, 0);
      if (i % 2) { g.addColorStop(0, '#f4f6f8'); g.addColorStop(0.5, '#a9b4c0'); g.addColorStop(1, '#f9fafb'); } else { g.addColorStop(0, '#0b76c6'); g.addColorStop(0.5, '#004f96'); g.addColorStop(1, '#0b76c6'); }
      c.strokeStyle = g; c.lineWidth = wide; c.beginPath(); c.arc(x, y, r - wide / 2, 0, TAU); c.stroke();
    }
  }, running);
  return (
    <div className="nepto"><canvas ref={cv} className="fill" />
      {open && !mini ? <Lineup /> : <Wheel />}
      <p className="mark nepto-mark"><img src="/worlds/neptolab.svg" alt="" />NeptoLab</p>
    </div>
  );
};

export const SCENES: Record<ProjectId, FC<SceneProps>> = {
  spysocial: memo(Spy), vero: memo(Vero), wellinhaled: memo(Inhaled), whathelped: memo(Helped), grumpyshib: memo(Grumpy), duotrackr: memo(Duo), neptolab: memo(Nepto),
};
