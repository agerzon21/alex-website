import type { CSSProperties } from 'react';
import { FEATURES } from './features';
import type { Project, ProjectId } from './projects';

/** Small line drawings of ours, on a grid of 24, one stroke for all: one for each thing a project does. No brand logos, those belong to "Built with". */
const GLYPHS = {
  door: 'M6 21V4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5V21M3.5 21h17M14.5 12.5v.01',
  spy: 'M2.5 10.5h19M5.5 10.5 7 4.5h10l1.5 6M3.5 16.5a3 3 0 1 0 6 0a3 3 0 1 0-6 0M14.5 16.5a3 3 0 1 0 6 0a3 3 0 1 0-6 0M9.5 16.5h5',
  watch: 'M12 21.5a8 8 0 1 0 0-16a8 8 0 0 0 0 16M12 9.5v4l2.5 1.5M9.5 2.5h5',
  ballot: 'M3.5 13.5h17v7h-17zM7 13.5v-10h10v10M9.5 8.5l2 2 3.5-4',
  pencil: 'M4 20l1.2-4.8L15.5 4.9a2 2 0 0 1 2.8 0l.8.8a2 2 0 0 1 0 2.8L8.8 18.8zM13.5 7l3.5 3.5',
  globe: 'M12 21a9 9 0 1 0 0-18a9 9 0 0 0 0 18M3 12h18M12 3c-3.2 3.5-3.2 14.5 0 18M12 3c3.2 3.5 3.2 14.5 0 18',
  star: 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z',
  words: 'M3 5.5h9M7.5 3.5v2M5 5.5c.5 3.5 3 6 6 7M10 5.5c-.5 3.5-3 6.5-6.5 7.5M12.5 20.5l4-9 4 9M14 17.5h5',
  shield: 'M12 3l7.5 3v5.5c0 4.8-3.2 8.2-7.5 9.5-4.3-1.3-7.5-4.7-7.5-9.5V6zM8.8 12l2.2 2.2 4.2-4.4',
  bag: 'M5 8h14l-1 12.5H6zM9 10.5V7a3 3 0 0 1 6 0v3.5',
  camera: 'M3 8.5a2 2 0 0 1 2-2h2.2L9 4h6l1.8 2.5H19a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM12 16.5a3.5 3.5 0 1 0 0-7a3.5 3.5 0 0 0 0 7',
  image: 'M3.5 5h17v14h-17zM3.5 16l5-5 4 4 2.5-2.5 5.5 5.5M14.5 9.5a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0',
  date: 'M4 6.5h16v14H4zM4 10.5h16M8.5 3.5v5M15.5 3.5v5M8 15h1M11.5 15h1M15 15h1',
  sign: 'M6.5 3h8l4 4v14h-12zM14 3v4.5h4.5M9.5 11.5h5M9.5 17c1-1.6 2-1.6 2.5 0s1.8 1 3-1',
  key: 'M8 16a4 4 0 1 0 0-8a4 4 0 0 0 0 8M12 12h9M18.5 12v3M15.5 12v2',
  heart: 'M12 20.5C6 16.5 3.5 13.5 3.5 9.8A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 8.5 2.2c0 3.7-2.5 6.7-8.5 10.7z',
  inbox: 'M3.5 13.5l2.8-8h11.4l2.8 8v6h-17zM3.5 13.5h5l1.2 2.5h4.6l1.2-2.5h5',
  list: 'M9 6.5h11M9 12h11M9 17.5h11M4 6.5h1M4 12h1M4 17.5h1',
  rings: 'M3.5 15a5 5 0 1 0 10 0a5 5 0 1 0-10 0M10.5 15a5 5 0 1 0 10 0a5 5 0 1 0-10 0M8.5 3.5l2 2.3-2 2.2-2-2.2z',
  bars: 'M4 3.5v17h16.5M8.5 16.5v-4M13 16.5v-8M17.5 16.5v-6',
  tag: 'M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.3 8.3a1.5 1.5 0 0 1 0 2.1l-6.6 6.6a1.5 1.5 0 0 1-2.1 0zM8 8h.01',
  flask: 'M9 3h6M10 3v6.2L4.8 18a2 2 0 0 0 1.7 3h11a2 2 0 0 0 1.7-3L14 9.2V3M7.2 15h9.6',
  gauge: 'M3.5 17.5a8.5 8.5 0 0 1 17 0M12 17.5l4.5-5',
  pin: 'M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11zM12 12.5a2.5 2.5 0 1 0 0-5a2.5 2.5 0 0 0 0 5',
  plus: 'M12 21a9 9 0 1 0 0-18a9 9 0 0 0 0 18M12 8v8M8 12h8',
  trend: 'M3.5 3.5v17h17M7 15l3.5-3.5 3 2 5-6',
  marked: 'M4 6.5h16v14H4zM4 10.5h16M8.5 3.5v5M15.5 3.5v5M9 15.5l2 2 4-4',
  offline: 'M7 18.5h10a3.8 3.8 0 0 0 .7-7.5A6 6 0 0 0 6.2 10 4.3 4.3 0 0 0 7 18.5zM3.5 3.5l17 17',
  report: 'M9 3.5h6v3H9zM9 5H5.5v15.5h13V5H15M8.5 11.5h7M8.5 15.5h5',
  lock: 'M5.5 11h13v9.5h-13zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  coin: 'M12 21a9 9 0 1 0 0-18a9 9 0 0 0 0 18M14.5 9.2c-.4-.9-1.4-1.5-2.5-1.5-1.4 0-2.5.8-2.5 2 0 2.6 5 1.6 5 4.4 0 1.2-1.1 2.1-2.5 2.1-1.2 0-2.2-.6-2.6-1.6M12 6v1.7M12 16.2V18',
  pie: 'M12 3a9 9 0 1 0 9 9h-9zM15 2.8a9 9 0 0 1 6.2 6.2H15z',
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13a6.5 6.5 0 0 0 0 13M15.3 15.3l5.2 5.2',
  back: 'M9 11a3.8 3.8 0 1 0 0-7.6A3.8 3.8 0 0 0 9 11M2.5 20.5a6.5 6.5 0 0 1 13 0M16 11l2 2 4-4',
  chat: 'M4 4.5h16V16H10l-4.5 4V16H4zM8 8.5h8M8 12h5',
  pause: 'M12 21a9 9 0 1 0 0-18a9 9 0 0 0 0 18M10 9v6M14 9v6',
  code: 'M8 7.5 3.5 12 8 16.5M16 7.5l4.5 4.5-4.5 4.5M13.5 4.5l-3 15',
  demo: 'M3 4.5h18v12H3zM8.5 20.5h7M12 16.5v4M10.5 8v5l4-2.5z',
  box: 'M12 2.8l8 4.4v9.6l-8 4.4-8-4.4V7.2zM4.3 7.4 12 11.8l7.7-4.4M12 11.8v9.2',
};
export type Glyph = keyof typeof GLYPHS;

/** A glyph on a chip of its own color `k`. Each project shapes the chip in its own material (site.css, stories.css). */
export const Chip = ({ g, k }: { g: Glyph; k: string }) => <i className="glyph" style={{ '--k': k } as CSSProperties} aria-hidden><svg viewBox="0 0 24 24"><path d={GLYPHS[g]} /></svg></i>;

/** What the smaller projects do, in the order of `made` in projects.ts: [glyph, its color]. */
const MADE: Partial<Record<ProjectId, [Glyph, string][]>> = {
  wellinhaled: [['tag', '#f08a24'], ['flask', '#e2447c'], ['star', '#3f9f4f'], ['gauge', '#1d9a9a'], ['pin', '#4b56d6'], ['words', '#8a4fd6']],
  whathelped: [['plus', '#0a7784'], ['trend', '#2b7fd4'], ['marked', '#e0634f'], ['offline', '#6a5ad6'], ['report', '#d98a12'], ['lock', '#2f9a5c']],
  grumpyshib: [['coin', '#f59f2a'], ['heart', '#ff5c8a'], ['pie', '#7a4fe8']],
  duotrackr: [['search', '#6fce2f'], ['back', '#45b4ff'], ['chat', '#ffb020'], ['pause', '#ff6fae']],
  neptolab: [['code', '#0069b8'], ['demo', '#12a0d4'], ['box', '#4a4fd8']],
};
/** The color a share `a` of the way from white to `k`: a soft ground without color-mix. */
const soft = (k: string, a: number) => '#' + [1, 3, 5].map((i) => Math.round(255 - (255 - parseInt(k.slice(i, i + 2), 16)) * a).toString(16).padStart(2, '0')).join('');

/** The "What it does" tab. The two big projects: one button per part, which the devices beside it show. The others: what they do, each on its own color. */
export default function Does({ project: p, part, held, pick }: { project: Project; part: number; held: boolean; pick: (n: number) => void }) {
  const list = FEATURES[p.id];
  if (list) return <ul className={`feats${held ? ' held' : ''}`}>{list.map((f, i) => <li key={f.name}><button aria-current={i === part ? 'true' : undefined} style={{ '--s': `${f.s ?? 4.8}s`, '--k': f.k } as CSSProperties} onClick={() => pick(i)}><Chip g={f.g} k={f.k} />{f.name}</button></li>)}</ul>;
  return <ul className="does">{p.made!.map((m, i) => { const [g, k] = MADE[p.id]?.[i] ?? ['plus', '#555d6c']; return <li key={m} style={{ '--k': k, '--t': soft(k, .13) } as CSSProperties}><Chip g={g} k={k} /><span>{m}</span></li>; })}</ul>;
}
