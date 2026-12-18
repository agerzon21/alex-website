import { useState } from 'react';
import { Browser, SALON, Seg, cx } from '../bits';
import './visits.css';

/** Curlew, the made-up salon: a simple page of visits, where they came from and what people did. Fixed made-up numbers. */
type Span = 'week' | 'month';
interface Data { title: string; bars: [string, string, number][]; before: number; from: [string, number][]; did: [string, number, string][] }
const DATA: Record<Span, Data> = {
  week: {
    title: 'Feb 22 to 28, 2027', before: 499,
    bars: [['Mon', 'Monday, Feb 22', 64], ['Tue', 'Tuesday, Feb 23', 58], ['Wed', 'Wednesday, Feb 24', 71], ['Thu', 'Thursday, Feb 25', 69], ['Fri', 'Friday, Feb 26', 92], ['Sat', 'Saturday, Feb 27', 118], ['Sun', 'Sunday, Feb 28', 87]],
    from: [['Google', 236], ['Instagram', 168], ['Direct', 97], ["Friends' links", 58]],
    did: [['Looked at prices', 214, 'Opened the price list'], ['Booked', 41, 'Booked a time online'], ['Called', 12, 'Tapped the phone number']],
  },
  month: {
    title: 'February 2027', before: 1760,
    bars: [['Feb 1–7', 'Feb 1 to 7', 412], ['Feb 8–14', 'Feb 8 to 14', 486], ['Feb 15–21', 'Feb 15 to 21', 448], ['Feb 22–28', 'Feb 22 to 28', 559]],
    from: [['Google', 802], ['Instagram', 571], ['Direct', 337], ["Friends' links", 195]],
    did: [['Looked at prices', 702, 'Opened the price list'], ['Booked', 139, 'Booked a time online'], ['Called', 46, 'Tapped the phone number']],
  },
};
const n = (x: number) => x.toLocaleString('en-US');

export default function Demo() {
  const [span, setSpan] = useState<Span>('week'), [at, setAt] = useState<number | null>(null);
  const d = DATA[span], total = d.bars.reduce((a, b) => a + b[2], 0), top = Math.max(...d.bars.map((b) => b[2])), up = Math.round(((total - d.before) / d.before) * 100);
  const nice = Math.ceil(top / 50) * 50, pick = at === null ? null : d.bars[at];
  const go = (s: Span) => { setSpan(s); setAt(null); };

  return (
    <div className="w-visits">
      <Browser host={SALON.host} path="/admin/visits">
        <div className="w-visits-app">
          <div className="w-visits-top">
            <div><p className="w-visits-brand">{SALON.name} · Visits</p><h3>{d.title}</h3></div>
            <Seg label="Time" options={[['week', 'Week'], ['month', 'Month']] as const} value={span} set={go} />
          </div>
          <div className="w-visits-sum">
            <p><b>{n(total)}</b> visits</p>
            <p className="w-visits-up"><span aria-hidden>▲</span> {up}% more than the {span === 'week' ? 'week' : 'month'} before</p>
          </div>

          <section className="w-visits-chart" aria-label={`Visits by ${span === 'week' ? 'day' : 'week'}`}>
            <p className="w-visits-read" aria-live="polite">{pick ? <><b>{pick[1]}</b>: {n(pick[2])} visits</> : `Point at a bar, or tab to it, to see its number. Busiest: ${d.bars.find((b) => b[2] === top)![1]}.`}</p>
            <div className="w-visits-plot" onMouseLeave={() => setAt(null)}>
              <span className="w-visits-grid" aria-hidden><i data-v={n(nice)} /><i data-v={n(nice / 2)} /><i data-v="0" /></span>
              {d.bars.map(([s, long, v], i) => (
                <button key={span + s} type="button" className={cx('w-visits-bar', at === i && 'on')} aria-label={`${long}: ${n(v)} visits`} aria-pressed={at === i}
                  onMouseEnter={() => setAt(i)} onFocus={() => setAt(i)} onClick={() => setAt(i)}>
                  <span className="w-visits-col"><i style={{ height: `${(v / nice) * 100}%` }}><em aria-hidden>{n(v)}</em></i></span>
                  <small aria-hidden>{s}</small>
                </button>
              ))}
            </div>
          </section>

          <div className="w-visits-two">
            <section aria-labelledby="w-visits-from">
              <h4 id="w-visits-from">Where people came from</h4>
              <ul className="w-visits-from">{d.from.map(([k, v]) => (
                <li key={k}><span className="w-visits-name">{k}</span><span className="w-visits-num">{n(v)} <small>{Math.round((v / total) * 100)}%</small></span>
                  <span className="w-visits-track" aria-hidden><i style={{ width: `${(v / d.from[0][1]) * 100}%` }} /></span></li>
              ))}</ul>
            </section>
            <section aria-labelledby="w-visits-did">
              <h4 id="w-visits-did">What they did</h4>
              <ul className="w-visits-did">{d.did.map(([k, v, what]) => (
                <li key={k}><b>{n(v)}</b><span><span className="w-visits-name">{k}</span><small>{what}: {Math.round((v / total) * 100)}% of visits</small></span></li>
              ))}</ul>
            </section>
          </div>
        </div>
      </Browser>
    </div>
  );
}
