import { useState, type ReactNode } from 'react';
import { Btn, Phone, Toast, Two, cx } from '../bits';
import './rewards.css';

/** Stride, the made-up running club app: every check-in adds points, levels and badges follow, and a level brings a free coffee at a partner café. */
const Mark = ({ s = 28 }: { s?: number }) => (
  <svg width={s} height={s} viewBox="0 0 32 32" aria-hidden><rect width="32" height="32" rx="9" fill="#e4572e" /><path d="M8 21l5-8 4 5 6-8" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
const CAFE = 'Ninebark Café';
const PER = 45;
const LEVELS = [[1, 'Rookie', 0], [2, 'Regular', 100], [3, 'Pacer', 250], [4, 'Racer', 450]] as const;
const RUNS = [['mon', 'Mon, Mar 1', 'Easy 5 km'], ['tue', 'Tue, Mar 2', 'Park intervals'], ['wed', 'Wed, Mar 3', 'Two bridges'], ['thu', 'Thu, Mar 4', 'Cedar Street hills'], ['fri', 'Fri, Mar 5', 'Recovery jog'], ['sat', 'Sat, Mar 6', 'Saturday long run']] as const;
const Medal = ({ n, on }: { n: number; on: boolean }) => (
  <svg viewBox="0 0 40 40" aria-hidden><path d="M13 2h6l-3 12h-6zM21 2h6l3 12h-6z" fill={on ? '#e4572e' : '#cdd2db'} /><circle cx="20" cy="25" r="12" fill={on ? '#ffb938' : '#dfe2e8'} stroke={on ? '#c98500' : '#c5cad3'} strokeWidth="2" /><text x="20" y="30" textAnchor="middle" fontSize="13" fontWeight="800" fill={on ? '#5c3a00' : '#9aa0ab'}>{n}</text></svg>
);
const BADGES = [[1, 'First check-in'], [3, 'Three runs'], [6, 'Every day']] as const;
const levelOf = (p: number) => [...LEVELS].reverse().find(([, , min]) => p >= min)!;

export default function Demo() {
  const [done, setDone] = useState<string[]>([]), [code, setCode] = useState(''), [news, setNews] = useState<{ k: number; text: ReactNode } | null>(null), [side, setSide] = useState<0 | 1>(0);
  const pts = done.length * PER, lv = levelOf(pts), next = LEVELS.find(([n]) => n === lv[0] + 1), canUse = lv[0] >= 2;
  const share = next ? ((pts - lv[2]) / (next[2] - lv[2])) * 100 : 100;
  const check = (id: string) => {
    const was = levelOf(pts), now = levelOf(pts + PER), c = done.length + 1, badge = BADGES.find(([n]) => n === c);
    setDone((d) => [...d, id]);
    if (now[0] > was[0]) setNews({ k: c, text: <><b>Level {now[0]}: {now[1]}!</b>{badge ? ` And a badge: ${badge[1]}.` : ''}<br />{now[0] === 2 ? `A free coffee at ${CAFE} is yours.` : 'Keep it going.'}</> });
    else if (badge) setNews({ k: c, text: <><b>New badge: {badge[1]}</b><br />{c} check-ins so far.</> });
  };
  const use = () => {
    const abc = 'ACDEFGHJKMNPQRTVWXY', pick = () => abc[Math.floor(Math.random() * abc.length)];
    setCode(`NB-${pick()}${Math.floor(2 + Math.random() * 8)}${pick()}${pick()}`);
  };

  const phone = (
    <Phone label="Sam's phone">
      {news && <Toast key={news.k} gone={() => setNews((x) => (x?.k === news.k ? null : x))}>{news.text}</Toast>}
      <div className="w-rewards-app">
        <div className="w-rewards-top"><p className="w-rewards-brand"><Mark />Stride</p><span className="w-rewards-lvl">Level {lv[0]} · {lv[1]}</span></div>
        <div className="w-rewards-pts">
          <p className="w-rewards-big"><b aria-live="polite">{pts}</b>points</p>
          <div className="w-rewards-bar" role="progressbar" aria-label={next ? `Points toward level ${next[0]}` : 'Top level'} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share)}><i style={{ width: `${share}%` }} /></div>
          <p className="w-rewards-dim">{next ? `${next[2] - pts} more to Level ${next[0]}, ${next[1]}` : 'The top level. Well run!'}</p>
        </div>
        <section aria-label="This week's runs" className="w-rewards-sec">
          <h4>Check in after a run</h4>
          <ul className="w-rewards-grid">{RUNS.map(([id, day, name]) => { const on = done.includes(id); return (
            <li key={id}><button type="button" className="w-rewards-tile" disabled={on} onClick={() => check(id)} aria-label={on ? `${name}, ${day}: checked in` : `Check in: ${name}, ${day}`}>
              <b>{name}</b><small>{day}</small><span className="w-rewards-act">{on ? <>✓ Checked in <em className="w-rewards-plus">+{PER}</em></> : 'Check in'}</span>
            </button></li>
          ); })}</ul>
        </section>
        <section aria-label="Badges" className="w-rewards-sec">
          <h4>Badges</h4>
          <ul className="w-rewards-badges">{BADGES.map(([n, name]) => { const got = done.length >= n; return (
            <li key={n} className={cx('w-rewards-badge', got && 'got', got && done.length === n && 'pop')}><Medal n={n} on={got} />{name}<span className="w-rewards-dim">{got ? 'Earned' : `${n} check-ins`}</span></li>
          ); })}</ul>
        </section>
        <section aria-label="Your reward" className={cx('w-rewards-gift', code && 'used')}>
          <h4>Your reward</h4>
          <b>A free coffee at {CAFE}</b>
          {code ? <>
            <p className="w-rewards-code">{code}</p>
            <p className="w-rewards-stamp" role="status">Used · Fri, Mar 5, 9:44</p>
            <p className="w-rewards-dim">Show this at the counter. It works once.</p>
            <Btn quiet className="two-only" onClick={() => setSide(1)}>See the café's side</Btn>
          </> : <>
            <p className="w-rewards-dim">{canUse ? 'Yours since you reached Regular.' : 'Reach Level 2, Regular, to get it.'}</p>
            <Btn disabled={!canUse} onClick={use}>Use the reward</Btn>
          </>}
        </section>
      </div>
    </Phone>
  );
  const side2 = (
    <div className="w-rewards-side">
      <div className="w-rewards-card">
        <h3>The rules you set</h3>
        <p className="w-rewards-dim">Each check-in gives {PER} points. Reaching Regular brings a free coffee at {CAFE}.</p>
        <ul className="w-rewards-levels">{LEVELS.map(([n, name, min]) => <li key={n} className={lv[0] === n ? 'now' : ''}><b>{n}. {name}</b><span>{min} points</span></li>)}</ul>
      </div>
      <div className="w-rewards-card">
        <h3>At {CAFE}</h3>
        <ul className="w-rewards-till">
          {code ? <li className="new"><b>{code}</b><span>Sam O. · free coffee · used</span></li> : null}
          <li><b>NB-K4TR</b><span>Maya L. · free coffee · used</span></li>
        </ul>
        <p className="w-rewards-dim">Each code works once, so a screenshot can't be used twice.</p>
        <Btn quiet className="two-only" onClick={() => setSide(0)}>Back to Sam's phone</Btn>
      </div>
    </div>
  );
  return <div className="w-rewards"><Two a={phone} b={side2} labels={["Sam's phone", 'The rules and the café']} at={side} set={setSide} /></div>;
}
