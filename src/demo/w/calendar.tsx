import { useState } from 'react';
import { Btn, Browser, Chip, Field, Lnk, SALON, Said, Toast, Two, cx, money, useTimers } from '../bits';
import './calendar.css';

/** Curlew, the made-up salon: a booking on the site lands in the owner's Google Calendar, and a time blocked there closes on the site at once. The calendar is a plain look-alike. */
const DAYS = ['Mon 7', 'Tue 8', 'Wed 9', 'Thu 10', 'Fri 11'], HOURS = [9, 10, 11, 12, 13, 14, 15, 16];
const SERVICES = [['cut', 'Haircut', 45], ['blow', 'Blow-dry', 35]] as const;
interface Ev { id: number; day: number; from: number; to: number; title: string; kind: 'book' | 'own'; fresh?: boolean }
const START: Ev[] = [
  { id: 1, day: 0, from: 9, to: 10, title: 'Haircut · Leo M.', kind: 'book' }, { id: 2, day: 0, from: 13, to: 14, title: 'Gym', kind: 'own' },
  { id: 3, day: 1, from: 11, to: 13, title: 'Color · Priya S.', kind: 'book' }, { id: 4, day: 2, from: 12, to: 13, title: 'Lunch with Ida', kind: 'own' },
  { id: 5, day: 3, from: 15, to: 16, title: 'Haircut · Tom B.', kind: 'book' }, { id: 6, day: 4, from: 9, to: 11, title: 'Color · Mia T.', kind: 'book' },
  { id: 7, day: 4, from: 14, to: 15, title: 'Blow-dry · Eli W.', kind: 'book' },
];
const h = (n: number) => `${n}:00`;

export default function Demo() {
  const [evs, setEvs] = useState(START), [svc, setSvc] = useState('cut'), [day, setDay] = useState(3), [at, setAt] = useState(0), [name, setName] = useState('Alex Rivera');
  const [done, setDone] = useState(''), [side, setSide] = useState<0 | 1>(0), [pingCal, setPingCal] = useState(''), [pingSite, setPingSite] = useState(''), later = useTimers();
  const [blocking, setBlocking] = useState(false), [bWhat, setBWhat] = useState('Dentist'), [bDay, setBDay] = useState(3), [bFrom, setBFrom] = useState(10), [bTo, setBTo] = useState(12);
  const busy = (d: number, hr: number) => evs.some((e) => e.day === d && e.from <= hr && hr < e.to);
  const s = SERVICES.find(([k]) => k === svc)!;

  const book = () => {
    const who = name.trim() || 'A new client';
    setEvs((l) => [...l.map((e) => ({ ...e, fresh: false })), { id: l.length + 1, day, from: at, to: at + 1, title: `${s[1]} · ${who}`, kind: 'book', fresh: true }]);
    setDone(`${s[1]}, ${DAYS[day].split(' ')[0]} June ${DAYS[day].split(' ')[1]} at ${h(at)}`); setAt(0);
    later(() => setPingCal(`New booking: ${s[1]}, ${who}, ${DAYS[day]} at ${h(at)}`), 600);
  };
  const block = () => {
    const closed = HOURS.filter((x) => x >= bFrom && x < bTo && !busy(bDay, x));
    setEvs((l) => [...l.map((e) => ({ ...e, fresh: false })), { id: l.length + 1, day: bDay, from: bFrom, to: bTo, title: bWhat.trim() || 'Busy', kind: 'own', fresh: true }]);
    setBlocking(false); setDay(bDay); setAt(0); setDone('');
    later(() => setPingSite(closed.length ? `${DAYS[bDay]}: ${closed.map(h).join(' and ')} just closed on the site.` : `${DAYS[bDay]}: those times were taken already.`), 300);
  };

  const site = (
    <Browser host={SALON.host} path="/book">
      <div className="w-calendar-site">
        {pingSite && <Toast gone={() => setPingSite('')}>{pingSite}</Toast>}
        <p className="w-calendar-brand">{SALON.name}</p>
        {done ? <>
          <div className="w-calendar-ok" aria-hidden>✓</div>
          <h3>You're booked</h3>
          <p className="w-calendar-soft">{done}. A confirmation is in your email.</p>
          <div className="w-calendar-row"><Lnk onClick={() => setDone('')}>Book another time</Lnk><Btn quiet className="two-only" onClick={() => { setPingCal(''); setSide(1); }}>See the calendar</Btn></div>
        </> : <>
          <h3>Book a time</h3>
          <div className="w-calendar-chips" role="group" aria-label="Service">{SERVICES.map(([k, n, p]) => <Chip key={k} on={svc === k} onClick={() => setSvc(k)}>{n} · {money(p)}</Chip>)}</div>
          <div className="w-calendar-days" role="group" aria-label="Day">{DAYS.map((d, i) => <Chip key={d} on={day === i} onClick={() => { setDay(i); setAt(0); }}>{d}</Chip>)}</div>
          <div className="w-calendar-times" role="group" aria-label="Time">{HOURS.map((x) => { const off = busy(day, x); return <Chip key={x} on={at === x} disabled={off} onClick={() => setAt(x)} aria-label={off ? `${h(x)}, closed` : h(x)}>{off ? <s>{h(x)}</s> : h(x)}</Chip>; })}</div>
          <Field label="Your name" value={name} set={setName} autoComplete="off" />
          <Btn onClick={book} disabled={!at}>{at ? `Book it: ${DAYS[day]} at ${h(at)}` : 'Pick a free time'}</Btn>
          <Said>Crossed-out times are busy in {SALON.owner}'s calendar. The site sees only that, not what.</Said>
        </>}
      </div>
    </Browser>
  );
  const cal = (
    <div className="w-calendar-g">
      {pingCal && <Toast gone={() => setPingCal('')}>{pingCal}</Toast>}
      <div className="w-calendar-gtop"><p><b>Your Google Calendar</b><span>June 2027</span></p><span className="w-calendar-pill">Week</span></div>
      <div className="w-calendar-grid" role="table" aria-label="Your Google Calendar, the week of June 7">
        <div role="row" className="w-calendar-hrow">
          <span role="columnheader" />
          {DAYS.map((d, i) => <span role="columnheader" key={d} className={cx(i === bDay && blocking && 'pick')}><small>{d.split(' ')[0]}</small><b>{d.split(' ')[1]}</b></span>)}
        </div>
        <div className="w-calendar-body">
          {HOURS.map((x, r) => <span key={x} className="w-calendar-hr" style={{ gridRow: r + 1 }}>{h(x)}</span>)}
          {HOURS.map((x, r) => DAYS.map((d, c) => <span key={`${x}${d}`} className="w-calendar-cell" style={{ gridRow: r + 1, gridColumn: c + 2 }} />))}
          {evs.map((e) => {
            /* Events at the same time stand side by side, as in a real calendar. */
            const with_ = evs.filter((x) => x.day === e.day && x.from < e.to && e.from < x.to), n = with_.length, i = with_.indexOf(e);
            return <div role="cell" key={e.id} className={cx('w-calendar-ev', e.kind, e.fresh && 'fresh')} style={{ gridRow: `${e.from - 8} / ${e.to - 8}`, gridColumn: e.day + 2, ...(n > 1 ? { width: `calc(${100 / n}% - 3px)`, marginLeft: `calc(${(100 * i) / n}% + 1px)` } : {}) }}><b>{e.title}</b><small>{h(e.from)}–{h(e.to)}</small></div>;
          })}
        </div>
      </div>
      {blocking ? (
        <div className="w-calendar-block">
                    <div className="w-calendar-chips" role="group" aria-label="Day to block">{DAYS.map((d, i) => <Chip key={d} on={bDay === i} onClick={() => setBDay(i)}>{d.split(' ')[0]}</Chip>)}</div>
          <div className="w-calendar-three">
            <Field label="What" value={bWhat} set={setBWhat} autoComplete="off" />
            <label className="field"><span>From</span><select value={bFrom} onChange={(e) => { const v = +e.target.value; setBFrom(v); if (bTo <= v) setBTo(v + 1); }}>{HOURS.map((x) => <option key={x} value={x}>{h(x)}</option>)}</select></label>
            <label className="field"><span>To</span><select value={bTo} onChange={(e) => setBTo(+e.target.value)}>{[...HOURS.slice(1), 17].filter((x) => x > bFrom).map((x) => <option key={x} value={x}>{h(x)}</option>)}</select></label>
          </div>
          <div className="w-calendar-row"><Btn onClick={block}>Block {DAYS[bDay].split(' ')[0]} {bFrom}–{bTo}</Btn><Lnk onClick={() => setBlocking(false)}>Not now</Lnk></div>
        </div>
      ) : (
        <div className="w-calendar-row"><Btn onClick={() => setBlocking(true)}>Block a time</Btn><Btn quiet className="two-only" onClick={() => { setPingSite(''); setSide(0); }}>See the site</Btn></div>
      )}
    </div>
  );
  return <div className="w-calendar"><Two a={site} b={cal} labels={['The booking site', 'Your Google Calendar']} at={side} set={setSide} /></div>;
}
