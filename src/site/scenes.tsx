import { memo, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type FC } from 'react';
import Log from './Log';
import Devices from './Devices';
import { FEATURES } from './features';
import Tour from './Tour';
import { Capsule, Lineup, useHearts, Vape, Vapes, Wheel } from './heroes';
import type { ProjectId } from './projects';
import { beside, fit2d, gutter, inQuiet, isPhone, lerp, panelEdge, PHONE, reducedMotion, sizeOf, useLoop, type SceneProps } from './loop';
import { ADS } from './ads';
import { createSmoke } from './smoke';

const TAU = Math.PI * 2;
/** The first two logos are on a phone's first screen, so they don't wait behind the pictures. */
const soon = (mini?: boolean) => mini || ADS ? {} : { fetchPriority: 'high' as const };
const rnd = (i: number) => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

/** A pointer that trails the real one, and wanders near the middle when nobody is there. */
function useTrail(pointer: SceneProps['pointer'], ease = 0.09, wander = 0.07, rest = 0.5) {
  const p = useRef({ x: 0.5, y: 0.5 }), was = useRef(0);
  return (t: number) => {
    // The same speed on every screen, whatever its refresh rate.
    const q = pointer.current!, k = 1 - (1 - ease) ** (Math.min(0.1, t - was.current) * 60); was.current = t;
    p.current.x = lerp(p.current.x, q.on ? q.x : (q.mid ? q.mid[0] : rest) * (1 + wander / rest * Math.sin(t * 0.7)), k);
    p.current.y = lerp(p.current.y, q.on ? q.y : (q.mid?.[1] ?? 0.48) * (1 + wander / 0.48 * Math.cos(t * 0.9)), k);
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
  return <div className="spy-card"><span><b className={turn % 2 ? 'up' : ''}><img src="/worlds/card-back-400.webp" alt="" />{FRONTS.map((f, i) => <img key={f} className={`front${i === front ? ' now' : ''}`} src={`/worlds/card-${f}-400.webp`} alt="" />)}</b></span></div>;
};
/** Holds the part on show when nobody outside does, as in the window further down the page. */
const useShow = (show: SceneProps['show'], first: number) => {
  const [at, go] = useState(first), [held, hold] = useState(false);
  return show ?? { at, go, held, hold, ask: null };
};
/** True while "What it does" stands over a smaller world (Parts), so the world steps back behind it (.busy in stories.css). */
const busy = (id: ProjectId, { open, tour, demo, mini }: SceneProps) => !mini && !!FEATURES[id] && (!!demo || (open && !!tour && !isPhone()));
/** "What it does" of a smaller project, as Vero's: its devices beside the details, and in full screen on a computer the tour. On a phone the tour is in the details. */
const Parts: FC<SceneProps & { id: ProjectId }> = ({ id, show, open, tour, demo, mini, running, panel }) => {
  const s = useShow(show, 0);
  if (mini || !FEATURES[id]) return null;
  if (open && tour && !isPhone()) return <Tour id={id} ask={s.ask} onAt={s.go} />;
  return demo ? <Devices id={id} at={s.at} go={s.go} held={s.held} hold={s.hold} running={running} films={open || !!panel} words={!!panel} /> : null;
};
/** The rays behind an opened project on a phone, as high as the screen. They are part of the background, which costs nothing. A copy that turns covers them once the phone has shown that it has time for it, and goes for good when it turns out that it hasn't. */
let spare = true;
const Rays: FC = () => {
  const cv = useRef<HTMLCanvasElement>(null), [turn, setTurn] = useState(false);
  useEffect(() => {
    if (!spare || reducedMotion()) return;
    let raf = 0, from = 0, n = 0, on = false;
    const look = (t: number) => {
      raf = requestAnimationFrame(look);
      if (!from) { from = t; n = 0; return; }
      n++;
      if (t - from < 800) return;
      const gap = (t - from) / n; from = 0;
      if (!on && gap < 17) setTurn(on = true);
      else if (on && gap > 18.5) { spare = false; setTurn(false); cancelAnimationFrame(raf); }
    };
    const id = setTimeout(() => { raf = requestAnimationFrame(look); }, 1200);
    return () => { clearTimeout(id); cancelAnimationFrame(raf); };
  }, []);
  // Drawn before it shows: the still rays go at that same moment.
  useLayoutEffect(() => {
    if (!turn) return;
    const c = cv.current!.getContext('2d')!, R = cv.current!.width / 2;
    for (let i = 0; i < 40; i++) { c.fillStyle = i % 2 ? '#2b4c82' : '#3a64a6'; c.beginPath(); c.moveTo(R, R); c.arc(R, R, R, (i - 10) * TAU / 40, (i - 9) * TAU / 40 + (i < 39 ? 0.002 : 0)); c.fill(); }
  }, [turn]);
  return <div className="spy-sky">{turn && <canvas ref={cv} className="spy-rays" width={2048} height={2048} />}</div>;
};
const Spy: FC<SceneProps> = ({ pointer, active, open, running, mini, bare, tour, panel, show }) => {
  const root = useRef<HTMLDivElement>(null), trail = useTrail(pointer, 0.07, 0.12), s = useShow(show, 1), walk = open && tour && !isPhone();
  useLoop((t) => {
    const p = trail(t), el = root.current!.querySelector<HTMLElement>('.devs, .spy-card span');
    if (el) el.style.transform = `rotateX(${(0.5 - p.y) * 6}deg) rotateY(${(p.x - 0.5) * 9}deg)`;
  }, running);
  return (
    <div className="spy" ref={root}>
      {open && isPhone() ? <Rays /> : <div className="spy-rays" />}
      <div className="spy-agents" aria-hidden>
        {['cyan', 'lilac', 'spy', 'lime', 'orange'].map((a) => <img key={a} src={`/worlds/agent-${a}.svg`} alt="" width={512} height={818} />)}
      </div>
      {mini ? !bare && <Card running={running} /> : !walk && <Devices id="spysocial" at={s.at} go={s.go} held={s.held} hold={s.hold} running={running} films={open || (active && !isPhone())} words={!!panel && !isPhone()} />}
      {walk && <Tour id="spysocial" ask={s.ask} onAt={s.go} />}
      <img {...soon(mini)} className="mark spy-mark" src="/worlds/spysocial.svg" alt="SpySocial" />
    </div>
  );
};

/** Photos Veronika approved for this site; `x` is where the subject stands, in percent, so narrow windows frame it. */
const ROLL = [{ n: 4, x: 44 }, { n: 1, x: 36 }, { n: 3, x: 30 }, { n: 2, x: 56 }, { n: 5, x: 46 }];
const Vero: FC<SceneProps> = ({ pointer, open, running, mini, panel, tour, demo, show }) => {
  const s = useShow(show, 0), walk = open && tour && !isPhone(), busy = walk || demo;
  const root = useRef<HTMLDivElement>(null), finder = useRef<HTMLDivElement>(null), sharp = useRef<HTMLDivElement>(null), trail = useTrail(pointer, 0.12, 0.05), box = useRef(''), logo = useRef<HTMLImageElement>(null), edge = useRef([0, 0]);
  const [n, setN] = useState(0), [shot, setShot] = useState(0), [ahead, setAhead] = useState(false);
  // The other photos load once the page has settled and somebody is looking.
  useEffect(() => { if (!running) return; const id = setTimeout(() => setAhead(true), 2600); return () => clearTimeout(id); }, [running]);
  useEffect(() => {
    if (!running || open) return;
    const id = setInterval(() => setN((v) => (v + 1) % ROLL.length), 5200);
    return () => clearInterval(id);
  }, [running, open]);
  useLoop((t) => {
    const p = trail(t), { w: W, h: H } = sizeOf(root.current!), f = sizeOf(finder.current!), q = pointer.current!, within = (v: number, size: number, most: number) => Math.max(0, Math.min(Math.max(0, most - size), v));
    // Setting a size makes the browser lay the page out again, so only when it changed.
    if (box.current !== `${W} ${H}`) { box.current = `${W} ${H}`; Object.assign(sharp.current!.style, { width: `${W}px`, height: `${H}px` }); edge.current = [logo.current!.offsetTop, (mini && root.current!.closest('.strip')?.querySelector<HTMLElement>('.name')?.offsetTop) || H]; }
    // On a phone there is little room: the frame stays below the logo, and in the footer above the name.
    // Opened, it never leaves the photo, which on a phone ends where the card with the text begins.
    const end = q.card && q.card[0] < W / 2 ? Math.min(H, q.card[1] + (q.scroll ?? 0)) : H, fx = open ? within(p.x * W - f.w / 2, f.w, W) : p.x * W - f.w / 2;
    const least = mini ? 0 : edge.current[0] + sizeOf(logo.current!).h + 6, most = edge.current[1] - f.h, free = p.y * H - f.h / 2, fy = open ? within(free, f.h, end) : isPhone() && most > least ? Math.max(least, Math.min(most, free)) : free;
    finder.current!.style.transform = `translate3d(${fx}px,${fy}px,0)`;
    sharp.current!.style.transform = `translate3d(${-fx}px,${-fy}px,0)`;
    // The camera's screen shows what the focus frame sees, and never anything beyond the photo.
    const view = lcd.current, v = view && sizeOf(view);
    if (v?.w) {
      const z = v.w / f.w, w = Math.min(W, sizeOf(root.current!.parentElement!.parentElement!).w), vw = v.w / z, vh = v.h / z, x = within(fx + f.w / 2 - (W - w) / 2 - vw / 2, vw, w), y = within(fy + f.h / 2 - vh / 2, vh, H);
      (view!.firstElementChild as HTMLElement).style.cssText = `width:${w}px;height:${H}px;transform:translate3d(${-x * z}px,${-y * z}px,0) scale(${z})`;
    }
  }, running);
  const shoot = () => { setShot((s) => s + 1); setN((v) => (v + 1) % ROLL.length); };
  const lcd = useRef<HTMLDivElement>(null);
  /** The photo on show, and soon the ones before and after it. */
  const near = (i: number) => i === n || (ahead && (i === (n + 1) % ROLL.length || i === (n + ROLL.length - 1) % ROLL.length));
  const roll = (cls: string, alt: string) => (
    <div className={`fill ${cls}`}>{ROLL.map((p, i) => near(i) && (
      <img key={p.n} className={i === n ? 'now' : ''} style={{ objectPosition: `${p.x}% 45%` }} src={`/worlds/vero-${p.n}-2880.webp`} srcSet={[1000, 1600, 2880].map((w) => `/worlds/vero-${p.n}-${w}.webp ${w}w`).join(', ')} sizes={mini ? '50vw' : '(max-width: 900px) 70vw, 100vw'} alt={i === n ? alt : ''} />
    ))}</div>
  );
  return (
    <div className={`vero${busy ? ' busy' : ''}`} ref={root} onClick={open && !busy ? shoot : undefined}>
      {open && isPhone() && <div className="vero-soft" aria-hidden>{ROLL.map((p, i) => near(i) && <img key={p.n} className={i === n ? 'now' : ''} src={`/worlds/vero-${p.n}-blur.webp`} style={{ objectPosition: `${p.x}% 45%` }} alt="" />)}</div>}
      {roll('vero-scene', 'A photo by Vero Photography')}
      <div className="vero-finder" ref={finder} aria-hidden><div className="vero-sharp"><div ref={sharp}>{roll('vero-scene', '')}</div></div><i /><i /><i /><i /><b /></div>
      {shot > 0 && <div key={shot} className="vero-flash" />}
      {!mini && <div className="vero-dim" />}
      <picture>{!mini && <source media={PHONE} srcSet="/worlds/vero-small.svg" />}<img {...soon(mini)} ref={logo} className="mark vero-mark" src={`/worlds/vero${mini ? '-small' : ''}.svg`} alt="Vero Photography" /></picture>
      {demo && <Devices id="vero" at={s.at} go={s.go} held={s.held} hold={s.hold} running={running} films={open || !!panel || !ADS} words={!!panel || !ADS} />}
      {walk && <Tour id="vero" ask={s.ask} onAt={s.go} />}
      {panel && !mini && !busy && <button className="vero-cam" aria-label="Take the next photo" onClick={(e) => { e.stopPropagation(); shoot(); }}><span>Take the next photo</span><div ref={lcd}><div><img src={`/worlds/vero-${ROLL[n].n}-1000.webp`} alt="" style={{ objectPosition: `${ROLL[n].x}% 45%` }} /></div></div><img src="/worlds/camera.webp" alt="" />{shot > 0 && <i key={shot} />}</button>}
    </div>
  );
};

/** One real product from the site, read on December 15, 2026. Stores stay unnamed and the brand's photo stays out. */
const INSIDE = [['Nicotine', 'Not great', '#ff9a5c'], ['Natural and artificial flavors', 'Not named', '#ffd56b'], ['Vegetable glycerin', 'Low', '#b3b0e6'], ['Propylene glycol', 'Low', '#b3b0e6']];
const Inhaled: FC<SceneProps> = (props) => {
  const { pointer, active, open, running, mini, panel } = props;
  const cv = useRef<HTMLCanvasElement>(null), draw = useRef<ReturnType<typeof createSmoke>>(), trail = useTrail(pointer, 0.1, 0.1, panel && !isPhone() ? 0.7 : 0.5), k = useRef(0.4), gone = useRef(0), hand = useRef({ x: 0.5, y: 0.3, k: 0, x2: 0.5, y2: 0.3, k2: 0, t: 0, scroll: 0, there: false });
  const [cleared, setCleared] = useState(false), make = () => { if (draw.current === undefined && cv.current) draw.current = createSmoke(cv.current); };
  // Made in a quiet moment, not while the page starts.
  useEffect(() => inQuiet(make), []);
  // Full screen on a computer, the smoke lifts by itself after a moment, so the facts can be read. On a phone it stays behind them, in shadow, until somebody clears it.
  useEffect(() => { hand.current.there = false; if (!open) return setCleared(false); const t = setTimeout(() => { if (isPhone()) hand.current.there = true; else setCleared(true); }, 1500); return () => clearTimeout(t); }, [open]);
  useLoop((t) => {
    make();
    const p = trail(t), still = reducedMotion();
    if (open && isPhone()) {
      // The smoke fills the screen, darker behind the logo and the facts. A finger opens a round hole in it, which follows the finger and closes softly behind it.
      const q = pointer.current!, a = hand.current, dt = Math.min(0.1, t - a.t), ease = (v: number) => still ? 1 : 1 - (1 - v) ** (dt * 60), sheet = cv.current!.parentElement!.querySelector<HTMLElement>('.sheet')!, box = sizeOf(sheet), H = sizeOf(cv.current!).h, y = q.scroll ?? 0;
      a.t = t;
      if (q.on) { const n = a.k < 0.04 ? 1 : ease(0.22); a.x = lerp(a.x, q.x, n); a.y = lerp(a.y, q.y, n); if (a.k2 < 0.04) { a.x2 = a.x; a.y2 = a.y; } }
      a.k = lerp(a.k, q.on ? 1 : 0, ease(q.on ? 0.12 : 0.035)); a.x2 = lerp(a.x2, a.x, ease(0.045)); a.y2 = lerp(a.y2, a.y, ease(0.045)); a.k2 = lerp(a.k2, a.k, ease(0.05));
      gone.current = lerp(gone.current, cleared ? 0.9 : 0, ease(0.04));
      const top = sheet.offsetTop - y;
      // What the card covers isn't drawn, unless the card is still arriving or the page is moving.
      draw.current?.(t, a.x, a.y, a.k, gone.current, { unit: sizeOf(cv.current!.parentElement!).h, x2: a.x2, y2: a.y2, k2: a.k2 * 0.8, clear: [sheet.offsetLeft, H - top - box.h, sheet.offsetLeft + box.w, H + y], card: a.there && a.scroll === q.card?.[1] ? q.card : undefined });
      a.scroll = q.card?.[1] ?? 0;
      return;
    }
    k.current = lerp(k.current, pointer.current!.on ? 1 : active && !mini ? 0.9 : 0.25, 0.06);
    gone.current = still && active ? 1 : lerp(gone.current, cleared ? 1 : panel && !mini && !isPhone() ? 0.55 : 0, 0.04);
    draw.current?.(t, p.x, p.y, k.current, gone.current);
  }, running);
  return (
    <div className={`inhaled${busy('wellinhaled', props) ? ' busy' : ''}`}>
      <Vapes />
      {/* Part of the picture, not of this page: its titles are no headings, or search engines read them as what gerz.dev is about. */}
      {!mini && <div className="sheet" aria-hidden={!active}>
        <div className="sheet-top"><div className="h2">What's really in a vape?</div><p>Many boxes say "flavors" and stop there. Well Inhaled looks for the rest, and says so when a maker won't tell.</p></div>
        <div className="h3"><small>For example</small>TiMi Shisha 150K, Magic Love</div>
        <section><div className="h4">What's in it</div><ul>{INSIDE.map(([n, l, c]) => <li key={n} style={{ '--k': c } as CSSProperties}><span>{n}</span><b>{l}</b></li>)}</ul><p>From a partial list on the box. The label is the site's level of concern.</p></section>
        <section className="rated"><div className="h4">How it rates</div><p className="big"><img src="/worlds/heart.svg" alt="" />8.2</p>{[['Alex', 8.6], ['Vero', 7.9]].map(([n, v]) => <div key={n} className="rate"><span>{n}</span><i><b style={{ width: `${+v * 10}%` }} /></i><em>{v}</em></div>)}<p>Out of 10, by two people who used it.</p></section>
        <section className="costs"><div className="h4">What it really costs</div><p className="big">$35.99</p><div className="sum"><i style={{ flexGrow: 19.99 }}>$19.99</i><i style={{ flexGrow: 16 }}>$16.00</i></div><p>The price tag, plus shipping and fees. Best total found, December 15, 2026.</p></section>
        <div className="lab"><svg viewBox="0 0 64 80" aria-hidden><path className="glass-in" d="M14 58h36l6 9a6 6 0 0 1-5 9H13a6 6 0 0 1-5-9z" /><path d="M24 5h16M27 5v26L8 66a7 7 0 0 0 6 10h36a7 7 0 0 0 6-10L37 31V5" /><circle cx="27" cy="62" r="3" /><circle cx="37" cy="68" r="2.500" /><circle cx="34" cy="55" r="2" /></svg><p><b>Next: the lab</b>The plan is to have vapes tested, publish what's inside, and make it part of the rating.</p><span>Planned</span></div>
        <p className="warning">Contains nicotine. Nicotine is addictive.</p>
      </div>}
      <canvas ref={cv} className="fill sky" />
      <Vape />
      <img className="mark inhaled-mark" src="/worlds/wellinhaled.svg" alt="Well Inhaled" />
      {open && <button className="scene-btn" onClick={() => setCleared((c) => !c)}>{cleared ? 'Bring the smoke back' : 'Clear the smoke'}</button>}
      <Parts id="wellinhaled" {...props} />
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
const Helped: FC<SceneProps> = (props) => {
  const { pointer, active, running, mini, panel } = props;
  const cv = useRef<HTMLCanvasElement>(null), trail = useTrail(pointer), caps = useRef<{ dx: number; dy: number; r: number; art: HTMLCanvasElement[] }[]>([]);
  useLoop((t) => {
    const { c, w, h, m, u } = fit2d(cv.current!), p = trail(t), night = 0.5 - 0.5 * Math.cos(t * 0.3), mx = (d: number, n: number) => Math.round(lerp(d, n, night));
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, `rgb(${mx(60, 5)},${mx(158, 32)},${mx(170, 50)})`); g.addColorStop(1, `rgb(${mx(150, 10)},${mx(214, 88)},${mx(214, 100)})`);
    const phone = isPhone(), px = h / sizeOf(cv.current!).h, line = mini ? h * 0.13 : phone ? ((panel ? 36 : 46) - (pointer.current!.scroll ?? 0)) * px : 38 * px + h * 0.07, tall = mini ? active ? h * 0.13 : 0 : phone ? 48 * px : h * 0.13, wide = phone ? 125 * px : w * 0.24;
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = night > 0.5 ? '#e9f6ff' : '#ffd27a'; c.beginPath(); c.arc(m / 2 + Math.sin(t * 0.3) * m * 0.36, u * (0.3 + 0.08 * Math.cos(t * 0.3)), u * 0.055, 0, TAU); c.fill();
    const many = Math.round(22 * Math.min(2, w * h / (m * u)));
    while (caps.current.length < many) caps.current.push({ dx: 0, dy: 0, r: 0, art: [] });
    caps.current.length = many;
    caps.current.forEach((q, i) => {
      const x = ((rnd(i) + t * 0.006 * (0.5 + rnd(i + 3))) % 1.1 - 0.05) * w, y = h * (0.1 + rnd(i + 40) * 0.84) + Math.sin(t * 0.6 + i) * u * 0.025;
      const ex = x - p.x * w, ey = y - p.y * h, e = Math.hypot(ex, ey) || 1, push = Math.max(0, u * 0.2 - e) * (pointer.current!.on ? 1 : 0);
      q.dx = lerp(q.dx, ex / e * push, 0.12); q.dy = lerp(q.dy, ey / e * push, 0.12);
      // They float around the name, never behind it.
      const nx = (x - m / 2) / wide, keep = Math.abs(nx) < 1 ? tall * Math.sqrt(1 - nx * nx) : 0, off = y - line, clear = Math.abs(off) < keep ? line + (h * (0.1 + rnd(i + 40) * 0.84) < line ? -keep : keep) : y;
      const r = u * (0.018 + rnd(i + 70) * 0.02), a = rnd(i + 9) * TAU + t * 0.15, cos = Math.cos(a) / 2, sin = Math.sin(a) / 2;
      if (q.r !== r) { q.r = r; q.art = capsule(r); }
      c.setTransform(cos, sin, -sin, cos, x + q.dx, clear + q.dy);
      q.art.forEach((v, n) => { c.globalAlpha = n ? 1 : 0.9 - night * 0.2; c.drawImage(v, -v.width / 2, -v.height / 2); });
    });
    c.globalAlpha = 1; c.setTransform(1, 0, 0, 1, 0, 0);
  }, running);
  return (
    <div className={`helped${busy('whathelped', props) ? ' busy' : ''}`}><canvas ref={cv} className="fill sky" />
      <p className="mark helped-mark"><svg viewBox="0 0 100 100" aria-hidden><rect width="100" height="100" rx="22.5" fill="#0a7784" /><g transform="rotate(40 50 50)"><path d="M30 49V31a20 20 0 0 1 40 0v18Z" fill="#fff" /><g fill="#9fe0e2"><path d="M30 54.500h40V62H30zM30 67.500h40V69l-1 6H31l-1-6zM33.500 80.500h33c-4 5.500-10 8.500-16.500 8.500s-12.500-3-16.500-8.500Z" /></g></g></svg>What Helped</p>
      <Capsule />
      {!mini && <Log active={active} />}
      <Parts id="whathelped" {...props} />
    </div>
  );
};

/** He flies by himself, never past the edges of what you can see or, on a phone, behind the name and the Open button, and chases the pointer when there is one. On a computer he also flies above the open details, around their corner and never over the name. */
const Grumpy: FC<SceneProps> = (props) => {
  const { pointer, running, panel, open, mini } = props;
  const root = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), dog = useRef<HTMLImageElement>(null), name = useRef<HTMLParagraphElement>(null);
  const at = useRef({ x: 0, y: 0, vx: 0, tilt: 0, t: 0, size: 0, ready: false }), show = !!panel && !mini, { step, ui } = useHearts(show);
  useLoop((t) => {
    const { c, w, h, m, u, full: tall } = fit2d(cv.current!), k = w / sizeOf(cv.current!).w, W = w / k, H = u / k, far = h / k, y0 = pointer.current!.scroll ?? 0, d = at.current, dt = Math.min(0.05, Math.max(0.001, t - d.t)); d.t = t;
    const seen = Math.min(W, sizeOf(root.current!.parentElement!.parentElement!).w || W), phone = isPhone(), tight = phone && !show && !mini ? 104 : 0, L = show && !phone ? panelEdge(!!open) : (W - seen) / 2 + tight, R = tall ? m / k : (W + seen) / 2 - tight; d.size = sizeOf(dog.current!).w;
    // Once the page has scrolled on a phone, he waits at the bottom of the screen, half behind the card.
    const r = d.size / 2, q = pointer.current!, roam = show ? 0.8 : 0.45, top = H * (show && phone ? 0.36 : 0.3), low = H * (show ? phone ? 0.62 : 0.66 : 0.74);
    const fit = (v: number, a: number, b: number) => a > b ? (a + b) / 2 : Math.max(a, Math.min(b, v));
    const gx = q.on ? q.x * W : (L + R) / 2 + Math.sin(t * 0.55) * Math.max(0, (R - L) / 2 - r) * roam, low2 = tall && y0 > H * 0.2, gy = q.on ? q.y * far : low2 ? far : (top + low) / 2 + Math.sin(t * 0.83 + 1) * (low - top) / 2 * roam;
    const under = r + (mini ? 0 : phone ? (sizeOf(name.current!).h ? 64 : 4) : 56 + H * 0.07), foot = low2 ? far - r * 0.75 : tall && q.on ? far - r : H - r - (show ? phone ? 132 : 210 : 0), e = d.ready && !reducedMotion() ? 1 - Math.exp(-dt * (q.on ? 8 : 2.6)) : 1, px = d.x;
    let x = fit(gx, L + r * 1.04, R - r * 1.04), y = fit(gy, under, foot), by = (x: number, y: number) => [x, y];
    const card = show && !phone && root.current!.closest('.strip')?.querySelector<HTMLElement>('.details');
    if (card) {
      // `body` is what you see of him, without the picture's empty rim. Beside the details he stays right of `side`; above them he stays over `sill`, and left of the name he may fly up to `roof`.
      const body = r * 0.85, top = H - gutter() - sizeOf(card).h, side = L - 24 + body, high = body + H * 0.04, clear = W / 2 - sizeOf(name.current!).w / 2 - body, room = top - body > high - body * 0.65;
      const roof = (x: number) => { const n = Math.max(0, Math.min(1, (clear - x) / r)); return lerp(under, high, n * n * (3 - 2 * n)); }, sill = (x: number) => Math.max(top - body, roof(x));
      // Out of the corner that the details fill: up or to the right, whichever is nearer.
      const out = (x: number, y: number) => x >= side || y <= sill(x) ? [x, Math.max(y, roof(x))] : y - sill(x) < side - x ? [x, sill(x)] : [side, y];
      if (q.on) { [x, y] = room ? out(fit(gx, (W - seen) / 2 + body, R - r * 1.04), gy) : [fit(gx, side, R - r * 1.04), y]; y = Math.min(y, foot); }
      // On his way he goes around them too, unless they have just opened over him.
      if (room && (d.x > side - 1 || d.y < sill(d.x) + 1)) by = out;
    }
    [d.x, d.y] = by(d.x + (x - d.x) * e, d.y + (y - d.y) * e); d.ready = true;
    d.vx += ((d.x - px) / dt - d.vx) * (1 - Math.exp(-dt * 6)); d.tilt = Math.max(-18, Math.min(18, d.vx * 0.035));
    dog.current!.style.transform = `translate3d(${(d.x - r).toFixed(2)}px,${(d.y - r + Math.sin(t * 2) * H * 0.008).toFixed(2)}px,0) rotate(${d.tilt.toFixed(2)}deg)`;
    c.clearRect(0, 0, w, h);
    // Three soft clouds, each one shape so its parts don't show through each other.
    c.fillStyle = 'rgba(255,255,255,.1)';
    for (const [at, size, pace, from] of [[0.3, 1, 46, 0], [0.64, 0.7, 64, 30], [0.86, 1.2, 54, 18], ...(tall ? [[1.2, 0.8, 58, 41], [1.48, 1.1, 50, 22]] : [])]) {
      const s = u * 0.6 * size, x0 = ((t + from) % pace) / pace * (w + s * 1.4) - s * 1.2, y1 = u * at;
      c.beginPath(); c.roundRect(x0, y1, s, s * 0.4, s * 0.2); c.moveTo(x0 + s * 0.62, y1 + s * 0.06); c.arc(x0 + s * 0.39, y1 + s * 0.06, s * 0.23, 0, TAU); c.moveTo(x0 + s * 0.84, y1 + s * 0.1); c.arc(x0 + s * 0.67, y1 + s * 0.1, s * 0.17, 0, TAU); c.fill();
    }
    // On a phone the hearts rise from the bottom of the screen and pass behind the causes.
    step(c, k, dt, L, tall ? W : R, far, show && !tall ? H - (phone ? 125 : 215) : 0, mini ? 0 : phone ? (show ? Math.max(0, 64 - y0) : 60) : 66 + H * 0.07, { x: d.x, y: d.y, r: r * 0.95 }, H, tall ? H - 80 - y0 : undefined);
  }, running);
  return (
    <div className={`grumpy${busy('grumpyshib', props) ? ' busy' : ''}`} ref={root}>
      <canvas ref={cv} className="fill sky" />
      <img ref={dog} className="grumpy-dog" src="/worlds/shiba.svg" alt="The GrumpyShib mascot, a flying Shiba in a cape" />
      <p ref={name} className="mark grumpy-mark">GrumpyShib</p>
      {ui}
      <Parts id="grumpyshib" {...props} />
    </div>
  );
};

const FACES = ['#f29d1f', '#1c86e0', '#e8518d', '#57b82b', '#7c5cf0', '#17a497'];
const Duo: FC<SceneProps> = (props) => {
  const { pointer, running } = props;
  const cv = useRef<HTMLCanvasElement>(null), eyes = useRef<HTMLDivElement>(null), trail = useTrail(pointer, 0.16, 0.2);
  useLoop((t) => {
    const { c, w, h, m, u, full: tall } = fit2d(cv.current!), p = trail(t), px = p.x * w, py = p.y * h, R = u * 0.34, bx = m / 2 / w, by = tall ? (0.62 * u - (pointer.current!.scroll ?? 0) * h / sizeOf(cv.current!).h) / h : 0.46;
    c.fillStyle = '#07090c';
    // Behind an opened project on a phone the night glows in the colors of the owl.
    if (tall) { const g = c.createLinearGradient(0, 0, w * 0.5, h); g.addColorStop(0, '#07090c'); g.addColorStop(0.45, '#0a1c26'); g.addColorStop(0.75, '#0d3a4e'); g.addColorStop(1, '#1d6a35'); c.fillStyle = g; }
    c.fillRect(0, 0, w, h);
    // The people from its page: gray until the pointer comes near, then they get a color, a smile and a ring.
    // One in each square of a grid, a little off its middle, so nobody stands on somebody else.
    const cell = Math.sqrt(m * u) * 0.165, cols = Math.ceil(w / cell), rows = Math.ceil(h / cell), far0 = cell * 0.125;
    const at = (i: number) => { const x = (i % cols + 0.5 + (rnd(i) - 0.5) * 0.6) * cell + Math.cos(t * 0.31 + i * 2.1) * cell * 0.06, y = (Math.floor(i / cols) + 0.5 + (rnd(i + 200) - 0.5) * 0.6) * cell + Math.sin(t * 0.5 + i) * cell * 0.08; return { x, y, k: Math.max(0, 1 - Math.hypot(x - px, y - py) / R) }; };
    const all = Array.from({ length: cols * rows }, (_, i) => at(i)); c.lineCap = 'round';
    for (const { x, y, k } of all) if (k) { c.strokeStyle = `rgba(112,216,55,${Math.min(1, k * 1.6)})`; c.lineWidth = Math.max(1.5, u * 0.004); c.beginPath(); c.moveTo(px, py); c.lineTo(x, y); c.stroke(); }
    all.forEach(({ x, y, k }, i) => {
      const r = far0 * (0.72 + rnd(i + 40) * 0.4 + k * 0.5), dot = (dx: number, dy: number, s: number) => { c.beginPath(); c.arc(x + dx * r, y + dy * r, s * r, 0, TAU); c.fill(); };
      if (k) { c.fillStyle = '#07090c'; dot(0, 0, 1.3); c.strokeStyle = '#70d837'; c.lineWidth = r * 0.12; c.beginPath(); c.arc(x, y, r * 1.22, 0, TAU); c.stroke(); }
      c.fillStyle = k ? FACES[i % FACES.length] : tall ? '#2b3d49' : '#222c36'; dot(0, 0, 1);
      c.fillStyle = k ? '#fff' : tall ? '#a9b9c4' : '#8b98a4'; dot(-0.32, -0.12, 0.13); dot(0.32, -0.12, 0.13);
      if (k) { c.strokeStyle = '#fff'; c.lineWidth = r * 0.13; c.beginPath(); c.arc(x, y + r * 0.08, r * 0.42, 0.35, Math.PI - 0.35); c.stroke(); }
    });
    const a = Math.atan2(p.y - by, p.x - bx), far = Math.min(1, Math.hypot(p.x - bx, p.y - by) * 5);
    eyes.current!.style.setProperty('--ex', `${Math.cos(a) * far * 4.4}%`); eyes.current!.style.setProperty('--ey', `${Math.sin(a) * far * 4.4}%`);
  }, running);
  return (
    <div className={`duo${busy('duotrackr', props) ? ' busy' : ''}`}><canvas ref={cv} className="fill sky" />
      <div className="duo-bird" ref={eyes}><img src="/worlds/duotrackr.svg" alt="DuoTrackr's owl" /><i /><i /></div>
      <p className="mark duo-mark"><b>Duo</b>Trackr</p>
      <Parts id="duotrackr" {...props} />
    </div>
  );
};

/** The logo's nested circles at the size of the screen. The smallest one sits exactly under the pointer. */
const Nepto: FC<SceneProps> = (props) => {
  const { pointer, running, panel, open, mini } = props;
  const cv = useRef<HTMLCanvasElement>(null), trail = useTrail(pointer, 0.12, 0.05, panel && !isPhone() ? beside(Math.hypot(innerWidth, innerHeight) * 0.05, open) : 0.5);
  useLoop((t) => {
    const { c, w, h, m, u, full: tall } = fit2d(cv.current!), p = trail(t), r0 = Math.hypot(m, u) * 0.62 / 13, N = tall ? Math.min(40, Math.ceil(Math.hypot(Math.max(m / 2, w - m / 2), h - u / 2) * 1.03 / r0)) : 13, R = r0 * N, cx = tall ? m / 2 : w / 2, cy = tall ? u / 2 : h / 2;
    const at = (i: number) => { const k = i / (N - 1); return { x: lerp(cx, p.x * w, k), y: lerp(cy, p.y * h, k), r: lerp(R, r0, k) * (1 + 0.012 * Math.sin(t * 1.4 - i * 0.6)) }; };
    for (let i = 0; i < N; i++) {
      // Only the ring that shows, not the whole circle under the next ones: several times less to paint.
      const { x, y, r } = at(i), q = at(i + 1), wide = i < N - 1 ? Math.min(r, r - q.r + Math.hypot(q.x - x, q.y - y) + 3) : r;
      const g = c.createLinearGradient(x - r, 0, x + r, 0);
      if ((N - 1 - i) % 2) { g.addColorStop(0, '#f4f6f8'); g.addColorStop(0.5, '#a9b4c0'); g.addColorStop(1, '#f9fafb'); } else { g.addColorStop(0, '#0b76c6'); g.addColorStop(0.5, '#004f96'); g.addColorStop(1, '#0b76c6'); }
      c.strokeStyle = g; c.lineWidth = wide; c.beginPath(); c.arc(x, y, r - wide / 2, 0, TAU); c.stroke();
    }
  }, running);
  return (
    <div className={`nepto${busy('neptolab', props) ? ' busy' : ''}`}><canvas ref={cv} className="fill sky" />
      {open && !mini ? <Lineup /> : <Wheel />}
      <p className="mark nepto-mark"><img src="/worlds/neptolab.svg" alt="" />NeptoLab</p>
      <Parts id="neptolab" {...props} />
    </div>
  );
};

export const SCENES: Record<ProjectId, FC<SceneProps>> = {
  spysocial: memo(Spy), vero: memo(Vero), wellinhaled: memo(Inhaled), whathelped: memo(Helped), grumpyshib: memo(Grumpy), duotrackr: memo(Duo), neptolab: memo(Nepto),
};
