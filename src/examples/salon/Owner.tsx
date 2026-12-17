import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { dollars } from '../../site/pricing';
import { CLOSE, clock, day, HALF, KIND_NAMES, lasts, long, OPEN, PEOPLE, person, plus, service, shutKey, soonest, visits, weekday, works, type Book, type Visit } from './data';
import { Head } from './Heads';
import { Arrow, type View } from './App';

const open = (k: string) => ![0, 1].includes(day(k).getDay()), step = (k: string, n: 1 | -1) => { do k = plus(k, n); while (!open(k)); return k; };
const ROWS = (CLOSE - OPEN) / HALF, row = (at: number) => (at - OPEN) / HALF + 2;

/** The same book from the other side: one day, the new booking, and what happens by itself. */
export default function Owner({ book, setMine, setShut, go }: { book: Book; setMine: (v: Visit | null) => void; setShut: (f: (s: string[]) => string[]) => void; go: (v: View) => void }) {
  const v = book.mine, [date, setDate] = useState(() => v?.date ?? (open(book.today) ? book.today : step(book.today, 1))), [eve, setEve] = useState(false), [said, setSaid] = useState(''), timer = useRef(0);
  const [landed, setLanded] = useState(false);
  // The booking arrives a moment after the owner has seen the day.
  useEffect(() => { setLanded(false); setEve(false); if (!v) return; setDate(v.date); timer.current = window.setTimeout(() => setLanded(true), 900); return () => clearTimeout(timer.current); }, [v]);
  const all = useMemo(() => PEOPLE.map((p) => visits(p.id, date, book).filter((x) => !x.mine || landed)), [date, book, landed]), flat = all.flat(), shut = (who: Visit['who'], at: number) => book.shut.includes(shutKey(who, date, at));
  const toggle = (who: Visit['who'], at: number) => { const k = shutKey(who, date, at), was = book.shut.includes(k); setShut((s) => was ? s.filter((x) => x !== k) : [...s, k]); setSaid(`${person(who).name}, ${clock(at)}: ${was ? 'open again' : 'closed'}. The booking page already knows.`); };
  const pretend = () => { const t = soonest('any', 'cut', book, date); if (t) setMine({ who: t.who, date: t.date, at: t.at, what: 'cut', name: 'Robin', chair: 'quiet', mine: true }); };
  const s = v && service(v.what);
  return (
    <section className="owner">
      <header>
        <button className="txt back" onClick={() => go('home')}><Arrow />Back to the salon</button>
        <h1 tabIndex={-1}>What the owner sees</h1>
      </header>
      <div className="desk">
        <div className="news">
          {v && s ? <>
            <div className={`new${landed ? ' in' : ''}`} role="status">{landed && <>
              <p className="tag">{eve ? 'The evening before' : 'New booking, just now'}</p>
              <h2>{v.name}</h2>
              <p>{v.shade ? `${s.name}, ${v.shade}` : s.name} with {person(v.who).name}<br />{long(v.date)}, {clock(v.at)}</p>
              <ul><li>{dollars(s.deposit)} deposit paid</li><li>{dollars(s.price - s.deposit)} left to pay</li>{v.kind && <li>{KIND_NAMES.find(([k]) => k === v.kind)![1]} hair</li>}{v.chair && v.chair !== 'either' && <li>{v.chair === 'quiet' ? 'Quiet chair, please' : 'Likes to chat'}</li>}{eve && <li className="yes">Confirmed</li>}</ul>
            </>}</div>
            {landed && (eve ? <div className="texts"><div className="mail"><p>Curlew to {v.name}</p><h3>Tomorrow at {clock(v.at)}</h3><p>Your {s.name.toLowerCase()} with {person(v.who).name}. Still good?</p><p className="picks" aria-hidden><b>I'll be there</b><span>Pick another time</span></p></div><p className="back-in">{v.name} tapped "I'll be there".</p><p className="note">The email went out at 6:00 pm, by itself.</p><button className="txt" onClick={() => setEve(false)}>Back to now</button></div>
              : <button className="go" onClick={() => setEve(true)}>Jump to the evening before<Arrow /></button>)}
          </> : <div className="new in empty"><h2>Quiet so far</h2><p>Book something as a client, and it lands here. Or let a made-up client do it.</p><p className="two"><button className="go" onClick={pretend}>Let one come in<Arrow /></button><button className="txt" onClick={() => go('what')}>Book it myself</button></p></div>}
        </div>
        <div className="board">
          <div className="when"><button aria-label="The day before" disabled={step(date, -1) < book.today} onClick={() => setDate(step(date, -1))}><Arrow /></button><h2>{long(date)}</h2><button aria-label="The next day" onClick={() => setDate(step(date, 1))}><Arrow /></button></div>
          <p className="sum"><b>{flat.length}</b> bookings, <b>{dollars(flat.reduce((n, x) => n + service(x.what).price, 0))}</b> for the day</p>
          <div className="grid" style={{ '--rows': ROWS } as CSSProperties}>
            {PEOPLE.map((p, c) => <h3 key={p.id} style={{ gridColumn: c + 2, gridRow: 1 }}><Head who={p.id} /><span>{p.name}</span></h3>)}
            {Array.from({ length: ROWS / 2 }, (_, i) => <time key={i} style={{ gridRow: `${i * 2 + 2} / span 2` }}>{clock(OPEN + i * 60).replace(':00', '')}</time>)}
            {PEOPLE.map((p, c) => works(p.id, date) ? Array.from({ length: ROWS }, (_, i) => OPEN + i * HALF).filter((at) => !all[c].some((x) => at >= x.at && at < x.at + service(x.what).minutes)).map((at) => <button key={`${p.id}${at}`} className="slot" style={{ gridColumn: c + 2, gridRow: row(at) }} aria-pressed={shut(p.id, at)} aria-label={`${p.name}, ${clock(at)}, ${shut(p.id, at) ? 'closed' : 'free'}`} onClick={() => toggle(p.id, at)}><span>{shut(p.id, at) ? 'Closed' : 'Close'}</span></button>)
              : <p key={p.id} className="away" style={{ gridColumn: c + 2, gridRow: `2 / span ${ROWS}` }}>Not in on {weekday(date)}s</p>)}
            {all.map((l, c) => l.map((x) => { const k = service(x.what); return <article key={`${x.who}${x.at}${x.mine ?? ''}`} className={`${k.minutes < 60 ? 'tiny' : ''}${x.mine ? ' mine' : ''}`} style={{ gridColumn: c + 2, gridRow: `${row(x.at)} / span ${k.minutes / HALF}`, '--p': PEOPLE[c].hue } as CSSProperties}><b>{x.name}</b><span>{k.name}</span>{k.minutes > 60 && <small>{lasts(k.minutes)}</small>}</article>; }))}
          </div>
          <p className="hint" role="status">{said || 'Tap a free half hour to close it. The booking page follows at once.'}</p>
          <p className="hint">Everybody on this page is made up{v?.name && v.name !== 'Robin' ? ', except you' : ''}.</p>
        </div>
      </div>
    </section>
  );
}
