import { memo, type RefObject } from 'react';
import type { ProjectId } from './projects';
import { SCREENS, type Item, type Screen } from './mockups';

const rnd = (i: number) => { const s = Math.sin(i * 91.7 + 4.1) * 43758.5453; return s - Math.floor(s) - 0.5; };
const n = (v: number) => v.toFixed(1);

/** A line the way a hand draws it: a slight bow, and ends that overshoot. */
const stroke = (x1: number, y1: number, x2: number, y2: number, s: number) => {
  const bow = Math.min(5, Math.hypot(x2 - x1, y2 - y1) * 0.018);
  return `M${n(x1 + rnd(s) * 3)} ${n(y1 + rnd(s + 1) * 3)}Q${n((x1 + x2) / 2 + rnd(s + 2) * bow * 2)} ${n((y1 + y2) / 2 + rnd(s + 3) * bow * 2)} ${n(x2 + rnd(s + 4) * 3)} ${n(y2 + rnd(s + 5) * 3)}`;
};
const frame = (x: number, y: number, w: number, h: number, s: number) => stroke(x, y, x + w, y, s) + stroke(x + w, y, x + w, y + h, s + 7) + stroke(x + w, y + h, x, y + h, s + 14) + stroke(x, y + h, x, y, s + 21);
const scribble = (x: number, y: number, w: number, s: number) => { let d = `M${n(x)} ${n(y)}`; for (let i = 1; i * 9 <= w; i++) d += `q4.500 ${n((i % 2 ? -5 : 5) + rnd(s + i) * 3)} 9 ${n(rnd(s + i + 40))}`; return d; };

function Pencil({ it, i }: { it: Item; i: number }) {
  const s = i * 31;
  if (it[0] === 't') return <text x={it[1]} y={it[2]} fontSize={it[3] * 0.86} fontFamily="Playpen,cursive" fill="#2c3340" stroke="none">{it[4 + 1] as string}</text>;
  if (it[0] === 'l') return <path d={Array.from({ length: it[4] }, (_, k) => scribble(it[1], it[2] + 5 + k * it[5], it[3] * (k && k === it[4] - 1 ? 0.6 : 1), s + k)).join('')} strokeWidth={1.4} opacity={0.65} />;
  if (it[0] === 'o') { const [, x, y, r] = it; return <path d={`M${n(x - r)} ${n(y + rnd(s) * 3)}C${n(x - r)} ${n(y - r * 1.36)} ${n(x + r)} ${n(y - r * 1.3)} ${n(x + r)} ${n(y)}S${n(x - r * 1.02)} ${n(y + r * 1.36)} ${n(x - r)} ${n(y - 2)}`} />; }
  if (it[0] === 's') return <path d={stroke(it[1], it[2], it[3], it[4], s)} />;
  const [k, x, y, w, h] = it;
  if (h <= 3 || w <= 3) return <path d={stroke(x, y, w > h ? x + w : x, w > h ? y : y + h, s)} />;
  if (h < 11) return <path d={frame(x, y, w, h, s)} strokeWidth={1.3} />;
  return <path d={frame(x, y, w, h, s) + (k === 'i' ? stroke(x, y, x + w, y + h, s + 50) + stroke(x + w, y, x, y + h, s + 60) : '')} />;
}
function Flat({ it, font }: { it: Item; font: string }) {
  if (it[0] === 't') return <text x={it[1]} y={it[2]} fontSize={it[3]} fontFamily={font} fontWeight={it[6] ?? 700} fill={it[4]}>{it[5]}</text>;
  if (it[0] === 'l') return <>{Array.from({ length: it[4] }, (_, k) => <rect key={k} x={it[1]} y={it[2] + k * it[5]} width={it[3] * (k && k === it[4] - 1 ? 0.6 : 1)} height={8} rx={4} fill={it[6]} opacity={0.5} />)}</>;
  if (it[0] === 'o') return <circle cx={it[1]} cy={it[2]} r={it[3]} fill={it[4]} />;
  if (it[0] === 's') return <path d={`M${it[1]} ${it[2]}L${it[3]} ${it[4]}`} stroke={it[5]} strokeWidth={2.5} />;
  const [k, x, y, w, h, fill, r] = it;
  return <><rect x={x} y={y} width={w} height={h} rx={r ?? 0} fill={fill} stroke={k === 'b' ? (it[7] as string | undefined) : undefined} strokeWidth={2} />{k === 'i' && <g fill="#fff" opacity={0.55}><circle cx={x + w * 0.68} cy={y + h * 0.36} r={w * 0.07} /><path d={`M${x + w * 0.1} ${y + h * 0.66}l${w * 0.26}-${h * 0.2} ${w * 0.18} ${h * 0.12} ${w * 0.14}-${h * 0.08} ${w * 0.22} ${h * 0.16}z`} /></g>}</>;
}
export const Status = ({ c }: { c: string }) => <g fill={c} stroke="none"><text x={52} y={35} fontSize={17} fontWeight={650} fontFamily="system-ui,sans-serif" textAnchor="middle">9:41</text><path d="M313 35v-5h3.500v5zM318.500 35v-7.500h3.500V35zM324 35V25h3.500v10zM329.500 35V22.500h3.500V35z" /><rect x={342} y={23.5} width={24} height={12} rx={3.800} fill="none" stroke={c} strokeWidth={1.2} opacity={0.6} /><rect x={344} y={25.5} width={20} height={8} rx={2.200} /><path d="M367.500 27.500v4c1.600-.6 1.600-3.400 0-4z" opacity={0.6} /></g>;

const Drawn = memo(({ s, kind }: { s: Screen; kind: 'sketch' | 'design' }) => (
  <svg viewBox="0 0 402 874" preserveAspectRatio="none" className="fill" aria-hidden>
    <rect width={402} height={874} fill={kind === 'sketch' ? '#f8f6ef' : s.bg} />
    {kind === 'design' && <rect width={402} height={55} fill={s.top} />}
    <Status c={kind === 'sketch' ? '#2c3340' : s.light ? '#fff' : '#111'} />
    <g transform="translate(0 54)" {...(kind === 'sketch' ? { fill: 'none', stroke: '#2c3340', strokeWidth: 1.9, strokeLinecap: 'round' as const } : {})}>
      {s.items.map((it, i) => (kind === 'sketch' ? <Pencil key={i} it={it} i={i} /> : <Flat key={i} it={it} font={s.font} />))}
    </g>
  </svg>
));

/** An iPhone showing one project's screen as a sketch, a design and the real thing. About.tsx says how far the design and the real thing have come in, each with a line at its border: --part, from 0 to 1. */
export default memo(function Phone({ id, box }: { id: ProjectId; box: RefObject<HTMLDivElement> }) {
  const s = SCREENS[id];
  return (
    <div className="iphone" ref={box}>
      <i className="key k1" /><i className="key k2" /><i className="key k3" /><i className="key k4" />
      <div className="glass"><div className="screen" key={id}>
        <Drawn s={s} kind="sketch" />
        <div className="fill wipe a"><Drawn s={s} kind="design" /></div>
        <div className="fill wipe b"><div className="fill" style={{ background: s.top }}>
          <svg viewBox="0 0 402 874" preserveAspectRatio="none" className="fill" aria-hidden><Status c={s.light ? '#fff' : '#111'} /></svg>
          <img src={`/worlds/${s.shot ?? `s-${id}`}.webp`} alt={`The real thing: ${s.what}`} loading="lazy" draggable={false} />
        </div></div>
        <b className="edge" /><b className="edge" />
      </div><i className="island" /></div>
    </div>
  );
});
