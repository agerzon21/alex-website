import type { ReactNode } from 'react';
import { SHADES } from './hair';
import type { Who } from './data';

/* Everybody at Curlew is drawn by their hair alone. */
const line = (d: string, w: number, c: string, k: string | number) => <path key={k} d={d} stroke={c} strokeWidth={w} fill="none" strokeLinecap="round" strokeLinejoin="round" />;
const Face = () => <path d="M66 92c0-30 14-44 34-44s34 14 34 44c0 30-14 52-34 52S66 122 66 92Z" fill="#fbe9ea" />;
const Curl = ({ x, y, r, c, t }: { x: number; y: number; r: number; c: string[]; t: number }) => <g>{[1, 0.72, 0.46, 0.2].map((k, i) => <circle key={k} cx={x} cy={y} r={r * k} fill={c[[0, 2, 1, 3, 5][(i + t) % 5]]} />)}</g>;

function Ines() {
  const c = SHADES.ink, ring = (n: number, R: number, r: number, from: number, to: number, o: number) => Array.from({ length: n }, (_, i) => { const a = from + ((to - from) * i) / (n - 1); return <Curl key={`${R}${i}`} x={100 + Math.cos(a) * R} y={84 + Math.sin(a) * R * 0.96} r={r + (i % 3)} c={c} t={i + o} />; });
  return <>{ring(15, 66, 20, -3.95, 0.81, 0)}<Face />{ring(11, 43, 15, -3.5, 0.36, 2)}<circle cx="64" cy="126" r="6" fill="none" stroke="#f9a03f" strokeWidth="4" /><circle cx="136" cy="126" r="6" fill="none" stroke="#f9a03f" strokeWidth="4" /></>;
}
function Theo() {
  const c = SHADES.ginger, o = [0, 2, 3, 1, 5, 2, 4];
  return <><Face />{[0, 1, 2, 3].map((i) => line(`M${62 + i * 5} ${92 - i * 4}v-16`, 6, c[o[i]], `l${i}`))}{[0, 1, 2, 3].map((i) => line(`M${138 - i * 5} ${92 - i * 4}v-16`, 6, c[o[i + 2]], `r${i}`))}
    {[...o].reverse().map((k, n) => { const i = 6 - n; return line(`M${64 - i * 2.2} ${80 - i * 2}C${56 - i * 4} ${48 - i * 6} ${98 + i * 2} ${42 - i * 6.6} ${128 + i * 3} ${56 - i * 6}c${8 + i} 5 ${20 + i * 1.5} 2 ${21 + i * 1.6} ${-11 - i * 0.6}`, 7.4, c[k], i); })}
    <g fill="none" stroke="#4a0f2c" strokeWidth="4"><circle cx="85" cy="92" r="11" /><circle cx="115" cy="92" r="11" /><path d="M96 91q4-3 8 0" /></g>
    {[0, 1, 2].map((i) => line(`M100 ${114 + i * 4}c-8 -4 -16 ${2 + i} -22 ${-3 + i}M100 ${114 + i * 4}c8 -4 16 ${2 + i} 22 ${-3 + i}`, 4.4, c[[1, 3, 0][i]], `m${i}`))}</>;
}
function Bernadette() {
  const c = SHADES.straw, o = [0, 2, 3, 1, 5, 2, 4];
  return <><Face />{[-1, 1].map((m) => o.map((k, i) => { const x = 100 + m * (37 + i * 6); return line(`M100 ${44 - i * 5}C${100 + m * (20 + i * 4)} ${42 - i * 5} ${x} ${56 - i * 3} ${x} 96V${152 - i * 3}c0 ${14 - i} ${m * (9 + (6 - i) * 1.5)} ${16 - i} ${m * (14 + (6 - i) * 1.4)} ${6 - i * 0.6}`, 6.6, c[k], `${m}${i}`); }))}
    {Array.from({ length: 9 }, (_, i) => line(`M${70 + i * 7.5} ${56 - 8 * Math.sin((i / 8) * Math.PI)}V${78 + Math.abs(i - 4) * 1.2}`, 7.8, c[o[(i * 3) % 7]], `b${i}`))}
    <g fill="#d62f7f"><path d="M100 30c-8-14-24-12-22 0s14 10 22 0c8-14 24-12 22 0s-14 10-22 0Z" /><circle cx="100" cy="30" r="5" fill="#7a1450" /></g></>;
}
/** Nobody in particular: one roll of hair. */
function Any() {
  const c = [...SHADES.ginger.slice(1, 4), SHADES.candy[1], SHADES.ink[2], SHADES.straw[2]];
  return <>{c.map((k, i) => { const r = 52 - i * 8; return line(`M${36 + i * 8} 40V100a${r + 12} ${r + 12} 0 0 0 ${2 * r + 24 - i * 0} 0a${r} ${r} 0 0 0 ${-2 * r + 8} 0`, 8.4, k, i); })}</>;
}
const ALL: Record<Who | 'any', () => ReactNode> = { ines: Ines, theo: Theo, bernadette: Bernadette, any: Any };
export function Head({ who }: { who: Who | 'any' }) { const H = ALL[who]; return <svg className="head" viewBox="0 0 200 176" aria-hidden>{H()}</svg>; }
