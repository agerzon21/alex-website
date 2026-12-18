import { useState } from 'react';
import { Browser, Lnk, NURSERY, Seg, cx } from '../bits';
import './map.css';

/** Fernway's garden partners on a made-up town map. Pins and the list point at each other. */
type Cat = 'nursery' | 'garden' | 'market' | 'workshop';
const CATS: Record<Cat, { one: string; many: string; color: string }> = {
  nursery: { one: 'Nursery', many: 'Nurseries', color: '#2f6b2a' },
  garden: { one: 'Community garden', many: 'Gardens', color: '#1f6fa8' },
  market: { one: 'Market', many: 'Markets', color: '#b4532a' },
  workshop: { one: 'Workshop', many: 'Workshops', color: '#7a4b9a' },
};
interface Place { id: string; name: string; cat: Cat; x: number; y: number; where: string; hours: string; has: string }
/** x and y in percent of the map. */
const PLACES: Place[] = [
  { id: 'fernway', name: 'Fernway', cat: 'nursery', x: 22, y: 30, where: '14 Mill Street', hours: 'Daily 8 to 6', has: 'Native plants, ferns and trees. Our home.' },
  { id: 'greenhouse', name: 'Hillcrest Greenhouse', cat: 'nursery', x: 78, y: 18, where: '3 Ridge Road', hours: 'Tue to Sun 9 to 5', has: 'Seedlings and herbs in spring.' },
  { id: 'rootstock', name: 'Rootstock Trees', cat: 'nursery', x: 86, y: 72, where: '210 Orchard Lane', hours: 'Fri to Sun 9 to 4', has: 'Fruit trees, delivered by truck.' },
  { id: 'elm', name: 'Elm Street Garden', cat: 'garden', x: 42, y: 20, where: 'Elm Street and 2nd', hours: 'Sunrise to sunset', has: 'Forty beds, a waiting list in spring.' },
  { id: 'riverside', name: 'Riverside Plots', cat: 'garden', x: 58, y: 64, where: 'River Walk', hours: 'Sunrise to sunset', has: 'Plots by the water, free compost.' },
  { id: 'school', name: 'Oak School Garden', cat: 'garden', x: 14, y: 78, where: '9 Oak Avenue', hours: 'Saturdays 9 to 12', has: 'Kids and neighbors grow together.' },
  { id: 'square', name: 'Square Market', cat: 'market', x: 50, y: 38, where: 'Town Square', hours: 'Saturdays 7 to 1', has: 'Our stand is at the fountain.' },
  { id: 'depot', name: 'Depot Night Market', cat: 'market', x: 70, y: 46, where: 'Old Depot', hours: 'Thursdays 5 to 9', has: 'Food, crafts and cut flowers.' },
  { id: 'tools', name: 'Tool Library', cat: 'workshop', x: 34, y: 56, where: '41 Mill Street', hours: 'Wed and Sat 10 to 4', has: 'Borrow a tiller, return it Monday.' },
];

export default function Demo() {
  const [cat, setCat] = useState<'all' | Cat>('all'), [sel, setSel] = useState('');
  const shown = PLACES.filter((p) => cat === 'all' || p.cat === cat), place = shown.find((p) => p.id === sel);
  const pick = (id: string) => setSel(sel === id ? '' : id);
  const filter = (c: 'all' | Cat) => { setCat(c); if (c !== 'all' && PLACES.find((p) => p.id === sel)?.cat !== c) setSel(''); };

  return (
    <div className="w-map">
      <Browser host={NURSERY.host} path="/partners">
        <div className="w-map-in">
          <div className="w-map-head">
            <h3>Where to find us and our friends</h3>
            <Seg label="Show on the map" options={[['all', 'All'], ...(Object.keys(CATS) as Cat[]).map((k) => [k, CATS[k].many] as const)] as const} value={cat} set={filter} />
          </div>
          <div className="w-map-body">
            <div className="w-map-wrap">
              <div className="w-map-map">
                <svg viewBox="0 0 400 300" aria-hidden preserveAspectRatio="none">
                  <rect width="400" height="300" fill="#f3f1ea" />
                  <rect x="150" y="70" width="90" height="62" rx="10" fill="#d9e9cf" />
                  <rect x="30" y="200" width="70" height="60" rx="10" fill="#d9e9cf" />
                  <path d="M-10 250 C 80 230, 140 170, 220 190 S 330 250, 410 210 L 410 236 C 330 274, 280 214, 220 214 S 90 256, -10 276 Z" fill="#cfe1ef" />
                  <g stroke="#fff" strokeLinecap="round" fill="none">
                    <path d="M0 60 L400 50" strokeWidth="12" /><path d="M0 150 L400 140" strokeWidth="14" />
                    <path d="M130 0 L120 300" strokeWidth="12" /><path d="M270 0 L290 300" strokeWidth="12" />
                    <path d="M60 0 L70 150" strokeWidth="7" /><path d="M200 150 L210 300" strokeWidth="7" /><path d="M340 0 L330 140" strokeWidth="7" />
                  </g>
                  <rect x="186" y="96" width="18" height="18" rx="9" fill="#bcd7f0" />
                  <g fill="#8a8f99" fontSize="9" fontFamily="system-ui,sans-serif" fontWeight="600">
                    <text x="10" y="46">Mill Street</text><text x="300" y="134">Main Street</text><text x="162" y="86">Town Square</text><text x="42" y="254">Oak Park</text><text x="318" y="238" fill="#5e86a8">Fern River</text>
                  </g>
                </svg>
                {shown.map((p) => (
                  <button key={p.id} type="button" className={cx('w-map-pin', sel === p.id && 'on')} style={{ left: `${p.x}%`, top: `${p.y}%`, ['--c' as string]: CATS[p.cat].color }} aria-pressed={sel === p.id} aria-label={`${p.name}, ${CATS[p.cat].one}`} onClick={() => pick(p.id)}>
                    <i aria-hidden />
                  </button>
                ))}
              </div>
              {place && <div className="w-map-card" role="status">
                <p className="w-map-cat" style={{ color: CATS[place.cat].color }}>{CATS[place.cat].one}</p>
                <h4>{place.name}</h4>
                <p>{place.where} · {place.hours}</p>
                <p className="w-map-has">{place.has}</p>
                <Lnk onClick={() => setSel('')}>Close</Lnk>
              </div>}
              {!place && <p className="w-map-hint">Tap a pin or a name to see the place.</p>}
            </div>
            <div className="w-map-side">
              <p className="w-map-count">{shown.length} {shown.length === 1 ? 'place' : 'places'}</p>
              <ul className="w-map-list">{shown.map((p) => (
                <li key={p.id}><button type="button" className={cx(sel === p.id && 'on')} aria-pressed={sel === p.id} onClick={() => pick(p.id)}>
                  <i aria-hidden style={{ background: CATS[p.cat].color }} /><span><b>{p.name}</b><small>{CATS[p.cat].one} · {p.where}</small></span>
                </button></li>
              ))}</ul>
            </div>
          </div>
        </div>
      </Browser>
    </div>
  );
}
