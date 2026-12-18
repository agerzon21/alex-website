import { useState } from 'react';
import { Btn, Face, Lnk, Phone, Seg } from '../bits';
import './ipad.css';

/** Stride, the made-up running club app: the club's routes as a list and details on the phone, side by side on the iPad. */
const Mark = ({ s = 28 }: { s?: number }) => (
  <svg width={s} height={s} viewBox="0 0 32 32" aria-hidden><rect width="32" height="32" rx="9" fill="#e4572e" /><path d="M8 21l5-8 4 5 6-8" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
const ROUTES = [
  { id: 'river', name: 'Riverside loop', km: 10, climb: 40, ground: 'Path', meet: 'The boathouse', day: 'Sat 7:00', note: 'Flat and green along the water. Our Saturday classic.', who: ['Dana Whit', 'Maya Lin', 'Jon Price'], d: 'M20 90c40-10 40-60 90-62s60 48 110 40 50-48 60-50' },
  { id: 'hills', name: 'Cedar Street hills', km: 6, climb: 180, ground: 'Road', meet: 'Cedar and 5th', day: 'Thu 18:30', note: 'Six times up the hill, walk back down. Hard, short, worth it.', who: ['Kit Rowe', 'Sam Okafor'], d: 'M30 95l40-60 30 50 40-60 30 50 40-60 40 40' },
  { id: 'rail', name: 'Old rail trail', km: 16, climb: 60, ground: 'Gravel', meet: 'Mill Road parking', day: 'Sun 8:00', note: 'Long and straight on soft gravel. Slow pace, coffee after.', who: ['Dana Whit', 'Jon Price', 'Ana Ruiz', 'Lee Park'], d: 'M15 100C80 95 120 70 160 60s110-30 140-40' },
  { id: 'park', name: 'Park intervals', km: 5, climb: 15, ground: 'Track', meet: 'North gate', day: 'Tue 18:00', note: 'Eight fast laps with easy laps between. Good for speed.', who: ['Maya Lin'], d: 'M70 60a80 40 0 1 0 160 0a80 40 0 1 0-160 0' },
  { id: 'bridge', name: 'Two bridges', km: 8, climb: 70, ground: 'Path', meet: 'Market square', day: 'Wed 7:00', note: 'Over one bridge and back over the other. Pretty at sunrise.', who: ['Sam Okafor', 'Ana Ruiz'], d: 'M30 60c30-40 70-40 100 0s70 40 100 0 50-30 50-30M30 60c30 30 60 30 80 0' },
  { id: 'forest', name: 'Forest trail', km: 12, climb: 220, ground: 'Trail', meet: 'Pine Hill lot', day: 'Sat 9:00', note: 'Roots, mud and views. Shoes with grip, please.', who: ['Kit Rowe', 'Lee Park', 'Dana Whit'], d: 'M20 80c20-50 50 10 70-30s40 40 60 0 30-40 60 0 40 20 70-20' },
];
type R = (typeof ROUTES)[number];

export default function Demo() {
  const [size, setSize] = useState<'phone' | 'ipad'>('phone'), [land, setLand] = useState(false), [sel, setSel] = useState('river'), [open, setOpen] = useState(false), [mine, setMine] = useState<string[]>([]);
  const r = ROUTES.find((x) => x.id === sel)!;
  const list = (cur: boolean) => (
    <ul className="w-ipad-list">{ROUTES.map((x) => (
      <li key={x.id}><button type="button" className="w-ipad-row" aria-current={cur && x.id === sel ? true : undefined} onClick={() => { setSel(x.id); setOpen(true); }}><b>{x.name}</b><span>{x.km} km · {x.day}</span></button></li>
    ))}</ul>
  );
  const det = (x: R) => {
    const going = mine.includes(x.id), who = going ? [...x.who, 'Sam Okafor'].filter((v, i, a) => a.indexOf(v) === i) : x.who;
    return (
      <div className="w-ipad-det" key={x.id}>
        <div className="w-ipad-wide"><h3>{x.name}</h3><p className="w-ipad-dim">{x.day} · from {x.meet}</p></div>
        <div className="w-ipad-map" role="img" aria-label={`A map of the ${x.name} route`}><svg viewBox="0 0 320 130" aria-hidden><path d="M0 100h320M80 0v130M220 0v130M0 35h320" stroke="#e7e3dc" strokeWidth="10" /><path d={x.d} fill="none" stroke="#e4572e" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" /></svg></div>
        <div className="w-ipad-stats"><p><b>{x.km} km</b>distance</p><p><b>{x.climb} m</b>climb</p><p><b>{x.ground}</b>ground</p></div>
        <p>{x.note}</p>
        <div className="w-ipad-faces" aria-label={`${who.length} going`}>{who.map((w) => <Face key={w} name={w} size={30} />)}<span className="w-ipad-dim">&nbsp;{who.length} going</span></div>
        <Btn quiet={going} onClick={() => setMine((m) => (going ? m.filter((v) => v !== x.id) : [...m, x.id]))}>{going ? "You're in. Undo" : "I'm in"}</Btn>
      </div>
    );
  };
  return (
    <div className="w-ipad">
      <div className="w-ipad-tools">
        <Seg label="Device" options={[['phone', 'Phone'], ['ipad', 'iPad']] as const} value={size} set={setSize} />
        {size === 'ipad' && <Btn className={land ? 'land' : ''} onClick={() => setLand(!land)}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><rect x="6" y="3" width="12" height="18" rx="2.5" /></svg>Turn the iPad
        </Btn>}
      </div>
      {size === 'phone' ? (
        <Phone label="The phone">
          <div className="w-ipad-app">
            <p className="w-ipad-brand"><Mark />Stride</p>
            {open ? <><Lnk className="w-ipad-back" onClick={() => setOpen(false)}>‹ Routes</Lnk>{det(r)}</> : <><h3>Routes</h3>{list(false)}<p className="w-ipad-dim">Tap a route for its details.</p></>}
          </div>
        </Phone>
      ) : (
        <div className="w-ipad-stage">
          <div className={`w-ipad-tab${land ? ' land' : ''}`} role="group" aria-label={`The iPad, ${land ? 'landscape' : 'portrait'}`}>
            <div className="w-ipad-screen">
              <div className="w-ipad-sbar" aria-hidden><span>9:41 Fri Mar 5</span><span>100%</span></div>
              <div className="w-ipad-split">
                <nav className="w-ipad-side" aria-label="Routes"><p className="w-ipad-brand"><Mark s={24} />Routes</p>{list(true)}</nav>
                <div className="w-ipad-main">{det(r)}</div>
              </div>
            </div>
          </div>
          <p className="w-ipad-note">{land ? 'Landscape: the map and the facts sit side by side.' : 'Portrait: the list stays on the left, the details on the right.'}</p>
        </div>
      )}
    </div>
  );
}
