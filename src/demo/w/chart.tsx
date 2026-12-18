import { useId, useState } from 'react';
import { Browser, NURSERY, Seg, cx } from '../bits';
import './chart.css';

/** Fernway's "How much water?" chart: pick what you plant, move the slider to your garden's size, point at a month. */
type K = 'perennial' | 'shrub' | 'fern' | 'grass';
const MONTHS = ['April', 'May', 'June', 'July', 'August', 'September', 'October'];
/** Inches of water a week, by month, and square feet for one plant. Made up, but about right. */
const KIND: Record<K, { name: string; few: string; inches: number[]; space: number }> = {
  perennial: { name: 'Perennials', few: 'perennials', inches: [0.5, 0.8, 1.0, 1.3, 1.2, 0.9, 0.5], space: 2 },
  shrub: { name: 'Shrubs', few: 'shrubs', inches: [0.4, 0.6, 0.9, 1.1, 1.0, 0.7, 0.4], space: 9 },
  fern: { name: 'Ferns', few: 'ferns', inches: [0.6, 0.9, 1.2, 1.5, 1.4, 1.0, 0.6], space: 3 },
  grass: { name: 'Grasses', few: 'grasses', inches: [0.2, 0.4, 0.6, 0.8, 0.7, 0.4, 0.2], space: 4 },
};
/** One inch of water on one square foot is about 0.62 gallons. */
const GAL = 0.62, TOP = 750, TICKS = [0, 250, 500, 750];

export default function Demo() {
  const [k, setK] = useState<K>('perennial'), [size, setSize] = useState(300), [at, setAt] = useState(-1), id = useId();
  const d = KIND[k], gal = d.inches.map((i) => Math.round(i * GAL * size)), plants = Math.ceil(size / d.space);
  const hi = gal.indexOf(Math.max(...gal)), lo = gal.indexOf(Math.min(...gal)), season = gal.reduce((a, b) => a + b, 0) * 4;

  return (
    <div className="w-chart">
      <Browser host={NURSERY.host} path="/water">
        <div className="w-chart-in">
          <h3>How much water will your garden need?</h3>
          <div className="w-chart-controls">
            <Seg label="What you plant" options={(Object.keys(KIND) as K[]).map((x) => [x, KIND[x].name] as const)} value={k} set={setK} />
            <label className="w-chart-range">
              <span>Garden size: <b>{size} sq ft</b></span>
              <input type="range" min={100} max={800} step={50} value={size} onChange={(e) => setSize(Number(e.target.value))} aria-valuetext={`${size} square feet`} />
            </label>
          </div>
          <div className="w-chart-stats">
            <p><b>{plants}</b><span>{d.few} to fill it</span></p>
            <p><b>{gal[hi]}</b><span>gallons a week in {MONTHS[hi]}</span></p>
          </div>
          <figure className="w-chart-fig" aria-describedby={`${id}-sum`}>
            <figcaption className="w-chart-cap">Gallons of water a week, April to October</figcaption>
            <div className="w-chart-plot">
              <div className="w-chart-grid" aria-hidden>{TICKS.map((t) => <span key={t} style={{ bottom: `${(t / TOP) * 100}%` }}><i>{t}</i></span>)}</div>
              <div className="w-chart-bars">{gal.map((g, i) => (
                <button key={MONTHS[i]} type="button" className={cx('w-chart-bar', at === i && 'on')} aria-label={`${MONTHS[i]}: ${g} gallons a week`}
                  onMouseEnter={() => setAt(i)} onMouseLeave={() => setAt(-1)} onFocus={() => setAt(i)} onBlur={() => setAt(-1)} onClick={() => setAt(i)}>
                  <span className="w-chart-col" style={{ height: `${Math.max(1, (g / TOP) * 100)}%` }}>{at === i && <span className="w-chart-tip" aria-hidden><b>{g}</b> gal</span>}</span>
                  <span className="w-chart-m" aria-hidden>{MONTHS[i].slice(0, 3)}</span>
                </button>
              ))}</div>
            </div>
          </figure>
          <p className="w-chart-sum" id={`${id}-sum`}>
            {d.name} in {size} square feet: about {plants} plants. They need the most water in {MONTHS[hi]}, about {gal[hi]} gallons a week, and the least in {MONTHS[lo]}, about {gal[lo]}. Some {(Math.round(season / 50) * 50).toLocaleString('en-US')} gallons from April to October, less when it rains.
          </p>
        </div>
      </Browser>
    </div>
  );
}
