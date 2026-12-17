import { useEffect, useRef, useState, type CSSProperties, type FC } from 'react';

/* The one big object each world shows before anyone touches it. */

/** A disposable vape, drawn for this page: no brand, no vapor. A scanner slides over it and shows what's inside, as far as anyone knows. */
const Shell = ({ id }: { id: string }) => <>
  <defs><linearGradient id={id} x1="0" x2="1"><stop offset="0" stopColor="#a5a1de" /><stop offset=".45" stopColor="#6a63c6" /><stop offset="1" stopColor="#3f398f" /></linearGradient></defs>
  <path d="M64 84V48c0-19 12-34 30-34h12c18 0 30 15 30 34v36z" fill="#d9d7f7" /><path d="M112 14c14 3 24 17 24 34v36h-16V48c0-14-2-26-8-34z" fill="#b3b0e6" />
  <rect x="22" y="76" width="156" height="330" rx="36" fill={`url(#${id})`} /><rect x="34" y="96" width="12" height="262" rx="6" fill="#fff" opacity=".3" />
  <path d="M22 196c26-22 52 18 78 0s52-22 78 0v34c-26-22-52 18-78 0s-52-22-78 0z" fill="#fff" opacity=".16" />
  <rect x="62" y="268" width="76" height="96" rx="18" fill="#17143f" /><path d="M100 284c10 13 15 20 15 28a15 15 0 0 1-30 0c0-8 5-15 15-28z" fill="#b3b0e6" /><path d="M78 346h44" stroke="#4b45a0" strokeWidth="7" strokeLinecap="round" /><path d="M78 346h28" stroke="#b3b0e6" strokeWidth="7" strokeLinecap="round" />
</>;
export const Vape: FC = () => (
  <div className="vape" aria-hidden>
    <svg className="vape-in" viewBox="0 0 200 420">
      <path d="M64 84V48c0-19 12-34 30-34h12c18 0 30 15 30 34v36z" fill="#17143f" stroke="#c9c7f2" strokeWidth="5" /><rect x="22" y="76" width="156" height="330" rx="36" fill="#17143f" stroke="#c9c7f2" strokeWidth="5" />
      <path d="M100 18v84" stroke="#c9c7f2" strokeWidth="14" opacity=".35" />
      <clipPath id="tank"><rect x="44" y="102" width="112" height="132" rx="18" /></clipPath><g clipPath="url(#tank)"><path d="M-80 132q18-12 36 0t36 0 36 0 36 0 36 0 36 0 36 0 36 0v120H-80z" fill="#7f79d6" /></g>
      <rect x="44" y="102" width="112" height="132" rx="18" fill="none" stroke="#c9c7f2" strokeWidth="4" /><text x="100" y="206" textAnchor="middle" fontSize="92" fontWeight="750" fill="#fff">?</text>
      <path d="M62 252l10-8 10 16 10-16 10 16 10-16 10 16 10-16 6 8" fill="none" stroke="#ffb02e" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="58" y="284" width="84" height="98" rx="12" fill="none" stroke="#c9c7f2" strokeWidth="4" /><path d="M84 284v-7h32v7" fill="none" stroke="#c9c7f2" strokeWidth="4" /><path d="M106 300l-22 34h15l-6 30 24-37h-16z" fill="#ffb02e" />
    </svg>
    <div className="vape-out"><svg viewBox="0 0 200 420"><Shell id="sh0" /></svg></div><i className="vape-scan" />
  </div>
);
/** Smaller ones, drifting behind the smoke. */
export const Vapes: FC = () => <div className="vapes" aria-hidden>{Array.from({ length: 7 }, (_, i) => <i key={i} style={{ '--i': i } as CSSProperties}><svg viewBox="0 0 200 420"><Shell id={`sh${i + 1}`} /></svg></i>)}</div>;

/** The logo's capsule opens into a day of the log, then closes again. */
export const Capsule: FC = () => (
  <div className="cap" aria-hidden>
    <div className="cap-card"><p><i style={{ background: '#0a7784' }} />Medication A<b>20 mg</b></p><p><i style={{ background: '#d05a1e' }} />Headache<b>3</b></p><p><i style={{ background: '#1f6fd0' }} />Sleep<b>7</b></p>
      <svg viewBox="0 0 200 64" preserveAspectRatio="none"><path pathLength={1} stroke="#d05a1e" d="M2 20C20 14 30 8 46 16s22 26 44 26 22-14 40-10 34 22 68 20" /><path pathLength={1} stroke="#1f6fd0" d="M2 48c24 4 36 6 54-2s30-2 48-8 30-20 48-18 26-8 46-12" /></svg></div>
    <svg className="cap-top" viewBox="0 0 100 98"><path d="M0 98V50a50 50 0 0 1 100 0v48z" fill="#fff" /><path d="M14 84V50a36 36 0 0 1 14-28" fill="none" stroke="#cfe6e8" strokeWidth="7" strokeLinecap="round" /></svg>
    <svg className="cap-bot" viewBox="0 0 100 98"><path d="M0 0h100v48a50 50 0 0 1-100 0z" fill="#0a7784" /><g fill="#9fe0e2"><path d="M0 12h100v19H0zM0 43h100v5l-2 14H2L0 48zM9 74h82c-9 14-24 24-41 24S18 88 9 74z" /></g></svg>
  </div>
);

/** Everything on neptolab.com, in its order of mention there. Two of them have no public address. */
export const NEPTO: { name: string; what: string; img: string; url?: string }[] = [
  { name: 'SpySocial', what: 'Party game', img: 'spysocial', url: 'https://www.spysocial.app' },
  { name: 'Criya AI', what: 'Marketing with AI', img: 'criya', url: 'https://www.criya.co' },
  { name: 'Vero Photography', what: 'Photographer', img: 'vero', url: 'https://vero.photography' },
  { name: 'QiQ Social', what: 'Posts everywhere at once', img: 'qiq', url: 'https://qiq.social' },
  { name: 'DuoTrackr', what: 'Duolingo community', img: 'duotrackr-2', url: 'https://duotrackr.com' },
  { name: 'WCO Market', what: 'Car parts store', img: 'wco', url: 'https://www.wcomarket.com' },
  { name: 'GrumpyShib', what: 'Token for charity', img: 'grumpyshib', url: 'https://grumpyshib.com' },
  { name: 'OKSY-G', what: 'Goat milk kefir store', img: 'oksy' },
  { name: 'Straza', what: 'Card game', img: 'straza' },
];
const shot = (n: string) => `/worlds/n-${n}.webp`;
/** The projects on a slowly turning wheel. Upright in a tall strip, sideways in a flat one. */
export const Wheel: FC = () => <div className="wheel" aria-hidden><div>{NEPTO.map((p, i) => <figure key={p.name} style={{ '--i': i } as CSSProperties}><img src={shot(p.img)} alt="" loading="lazy" width={480} height={300} /><figcaption>{p.name}</figcaption></figure>)}</div></div>;
/** Full screen: all of them in rows, each a link to its site. */
export const Lineup: FC = () => <ul className="lineup">{NEPTO.map((p, i) => { const inner = <><img src={shot(p.img)} alt="" width={480} height={300} /><b>{p.name}{p.url && <svg viewBox="0 0 20 20" aria-hidden><path d="M6 14 14 6M7 6h7v7" /></svg>}</b><span>{p.what}</span></>; return <li key={p.name} style={{ '--i': i } as CSSProperties}>{p.url ? <a href={p.url} target="_blank" rel="noopener">{inner}</a> : <div>{inner}</div>}</li>; })}</ul>;

const CAUSES = ['Charities', 'People', 'Big projects'], GOAL = 8;
const HEART = 'M0 9C-7 3.500-10 0-10-4a5 5 0 0 1 10-1.600A5 5 0 0 1 10-4c0 4-3 7.500-10 13Z';
const GIVE = [
  <><circle cx="24" cy="17" r="11" /><path d="M13.500 17h21M24 6c-7 7-7 15 0 22M24 6c7 7 7 15 0 22M6 26v9l8 8h5M42 26v9l-8 8h-5" /></>,
  <><circle cx="24" cy="14" r="8" /><path d="M9 42c0-10 6-16 15-16s15 6 15 16" /></>,
  <><circle cx="24" cy="24" r="7" /><circle cx="9" cy="11" r="4" /><circle cx="39" cy="11" r="4" /><circle cx="9" cy="38" r="4" /><circle cx="39" cy="38" r="4" /><path d="m12 14 7 5M36 14l-7 5M12 35l7-6M36 35l-7-6" /></>,
];
interface Heart { x: number; y: number; v: number; s: number; a: number; fly: number; fx: number; fy: number; to: number }
/** The hearts GrumpyShib chases. `step` moves and draws them and returns nothing; caught ones fly to a cause when the causes show. */
export function useHearts(show: boolean) {
  const [given, setGiven] = useState([0, 0, 0]), box = useRef<HTMLDivElement>(null), hearts = useRef<Heart[]>([]), sent = useRef(0), path = useRef<Path2D>(), bits = useRef<{ x: number; y: number; vx: number; vy: number; t: number }[]>([]);
  const all = given.every((g) => g >= GOAL);
  useEffect(() => { if (!show) { setGiven([0, 0, 0]); sent.current = 0; } }, [show]);
  useEffect(() => { if (!all) return; const t = setTimeout(() => { setGiven([0, 0, 0]); sent.current = 0; }, 5200); return () => clearTimeout(t); }, [all]);
  const step = (c: CanvasRenderingContext2D, k: number, dt: number, L: number, R: number, H: number, floor: number, ceiling: number, dog: { x: number; y: number; r: number }, unit = H, /** The middle of the causes. The hearts are gone while they pass behind them. */ causes?: number) => {
    path.current ??= new Path2D(HEART);
    const want = Math.round(Math.max(5, Math.min(causes === undefined ? 20 : 12, (R - L) * H / 42000))), list = hearts.current;
    while (list.length < want) list.push({ x: Math.random(), y: Math.random() * 1.1, v: 0.05 + Math.random() * 0.05, s: 0.7 + Math.random() * 0.9, a: Math.random() * 7, fly: 0, fx: 0, fy: 0, to: 0 });
    list.length = Math.min(list.length, want);
    // Hearts start at the bottom edge, or just above the causes when those show.
    const start = floor ? floor / H : 1.1;
    const size = Math.max(0.8, Math.min(1.7, unit / 480));
    for (const q of list) {
      let x = L + q.x * (R - L), y = q.y * H, s = q.s * size;
      if (q.fly) {
        q.fly += dt / 0.75;
        const e = box.current?.children[q.to]?.getBoundingClientRect(), cv = c.canvas.getBoundingClientRect(), k2 = Math.min(1, q.fly - 1), g = k2 * k2 * (3 - 2 * k2);
        if (e) { const tx = e.left - cv.left + e.width / 2, ty = e.top - cv.top + e.width / 2; x = q.fx + (tx - q.fx) * g; y = q.fy + (ty - q.fy) * g - Math.sin(g * Math.PI) * 60; s *= 1.3 - g * 0.6; }
        if (k2 >= 1) { if (e) { const to = q.to; setGiven((v) => v.map((n, i) => i === to ? Math.min(GOAL, n + 1) : n)); } Object.assign(q, { fly: 0, y: start, x: Math.random() }); continue; }
      } else {
        if (q.y > start) q.y = Math.random() * start;
        q.y -= q.v * dt; q.a += dt; x += Math.sin(q.a) * 12;
        if (q.y < -0.08) Object.assign(q, { y: start, x: Math.random() });
        if (Math.hypot(x - dog.x, y - dog.y) < dog.r) {
          if (box.current?.offsetWidth && sent.current < GOAL * 3) { Object.assign(q, { fly: 1, fx: x, fy: y, to: sent.current % 3 }); sent.current++; }
          else { for (let i = 0; i < 6; i++) bits.current.push({ x, y, vx: Math.cos(i * 1.05) * 90, vy: Math.sin(i * 1.05) * 90 - 30, t: 0 }); Object.assign(q, { y: start, x: Math.random() }); continue; }
        }
        // They shrink away before they reach the name.
        if (ceiling) { const room = Math.min(1, (y - ceiling) / 50); if (room <= 0) { Object.assign(q, { y: start, x: Math.random() }); continue; } s *= room; }
        if (causes !== undefined) s *= Math.max(0, Math.min(1, (Math.abs(y - causes) - 58) / 40));
        s *= floor ? Math.min(1, (start - q.y) * 14) : 1;
      }
      c.setTransform(s * k, 0, 0, s * k, x * k, y * k); c.rotate(Math.sin(q.a * 0.8) * 0.3); c.fillStyle = '#ffa564'; c.fill(path.current);
    }
    bits.current = bits.current.filter((b) => (b.t += dt) < 0.6);
    for (const b of bits.current) { b.x += b.vx * dt; b.y += b.vy * dt; const s = 0.6 * (1 - b.t / 0.6); c.setTransform(s * k, 0, 0, s * k, b.x * k, b.y * k); c.fillStyle = '#ffd9bd'; c.fill(path.current); }
    c.setTransform(1, 0, 0, 1, 0, 0);
  };
  const ui = show && <div className="give"><p>{all ? "Everyone got help. He's still grumpy." : 'Help him catch the hearts.'}</p><div ref={box}>{CAUSES.map((n, i) => <div key={n} className={given[i] >= GOAL ? 'full' : ''} style={{ '--n': given[i] / GOAL } as CSSProperties}><i><svg viewBox="0 0 48 48" aria-hidden>{GIVE[i]}</svg></i><span>{n}</span></div>)}</div></div>;
  return { step, ui };
}
