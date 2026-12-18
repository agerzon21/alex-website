import { useState } from 'react';
import { Btn, Face, Phone, Said, Seg, Two, cx, useTimers } from '../bits';
import './offline.css';

/** Stride, the made-up running club app: Sam logs runs with no signal, and the club sees them once the phone is online again. */
const Mark = ({ s = 28 }: { s?: number }) => (
  <svg width={s} height={s} viewBox="0 0 32 32" aria-hidden><rect width="32" height="32" rx="9" fill="#e4572e" /><path d="M8 21l5-8 4 5 6-8" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
type Net = 'on' | 'off';
type State = 'wait' | 'sync' | 'done';
type What = { kind: 'run'; km: number } | { kind: 'going'; on: boolean } | { kind: 'goal'; km: number };
interface Change { k: number; what: What; state: State }
const RUNS = [5.2, 3.8, 7.1, 4.5];
const GOALS = ['15', '30', '40'] as const;
const words = (w: What) => (w.kind === 'run' ? `Logged a run, ${w.km} km` : w.kind === 'going' ? (w.on ? "I'm in for Saturday" : "Can't make Saturday") : `Weekly goal: ${w.km} km`);
const BADGE: Record<State, string> = { wait: 'Waiting to sync', sync: 'Syncing…', done: 'Synced' };

export default function Demo() {
  const [net, setNet] = useState<Net>('on'), [changes, setChanges] = useState<Change[]>([]), [n, setN] = useState(0);
  const [going, setGoing] = useState(false), [goal, setGoal] = useState<(typeof GOALS)[number]>('30');
  const [club, setClub] = useState({ runs: [] as number[], going: false, goal: 30, news: [] as { k: number; text: string }[] }), [side, setSide] = useState<0 | 1>(0), later = useTimers();
  const apply = (c: Change) => setClub((s) => {
    const w = c.what, text = w.kind === 'run' ? `Sam logged ${w.km} km` : w.kind === 'going' ? (w.on ? 'Sam is in for Saturday' : 'Sam can\'t make Saturday') : `Sam set a goal of ${w.km} km a week`;
    return { runs: w.kind === 'run' ? [...s.runs, w.km] : s.runs, going: w.kind === 'going' ? w.on : s.going, goal: w.kind === 'goal' ? w.km : s.goal, news: [{ k: c.k, text }, ...s.news].slice(0, 5) };
  });
  const setState = (k: number, state: State) => setChanges((cs) => cs.map((c) => (c.k === k ? { ...c, state } : c)));
  /** Sends the waiting changes one after the other, as a phone does when it finds a connection. */
  const flush = (list: Change[]) => list.forEach((c, i) => {
    later(() => setState(c.k, 'sync'), i * 900 + 200);
    later(() => { setState(c.k, 'done'); apply(c); }, i * 900 + 750);
  });
  const change = (what: What) => {
    const c: Change = { k: n + 1, what, state: 'wait' };
    setN(n + 1); setChanges((cs) => [c, ...cs]);
    if (net === 'on') flush([c]);
  };
  const switchNet = (v: Net) => { setNet(v); if (v === 'on') flush(changes.filter((c) => c.state === 'wait').reverse()); };
  const waiting = changes.filter((c) => c.state !== 'done').length, mine = changes.filter((c) => c.what.kind === 'run').length;

  const phone = (
    <Phone label="Sam's phone">
      <div className={cx('w-offline-app', net === 'off' && 'off')}>
        <div className="w-offline-bar"><span>9:41</span><span className="w-offline-net" role="status"><i aria-hidden />{net === 'on' ? 'Online' : 'No connection'}</span></div>
        {net === 'off' && <p className="w-offline-band">Offline. Your changes wait on this phone.</p>}
        <div className="w-offline-in">
          <p className="w-offline-brand"><Mark />Stride</p>
          <section className="w-offline-sec" aria-label="Change things">
            <div className="w-offline-line"><span><b>Your runs</b><small>{Math.round(changes.reduce((a, c) => a + (c.what.kind === 'run' ? c.what.km : 0), 18) * 10) / 10} km this week</small></span><Btn onClick={() => change({ kind: 'run', km: RUNS[mine % RUNS.length] })}>Log a run</Btn></div>
            <div className="w-offline-line"><span><b>Saturday long run</b><small>{going ? "You're in" : '7:00, the boathouse'}</small></span><Btn quiet={going} onClick={() => { setGoing(!going); change({ kind: 'going', on: !going }); }}>{going ? 'Undo' : "I'm in"}</Btn></div>
            <div className="w-offline-goal"><b>Weekly goal</b><Seg label="Weekly goal in km" options={GOALS.map((g) => [g, `${g} km`] as const)} value={goal} set={(g) => { if (g === goal) return; setGoal(g); change({ kind: 'goal', km: Number(g) }); }} /></div>
          </section>
          {changes.length ? <section aria-label="Changes on this phone" className="w-offline-sec">
            <h4>{waiting ? `Changes, ${waiting} not synced` : 'Changes, all synced'}</h4>
            <ul className="w-offline-list">{changes.slice(0, 4).map((c) => <li key={c.k}><span>{words(c.what)}</span><span className={`w-offline-badge ${c.state}`}>{c.state === 'done' ? '✓ ' : ''}{BADGE[c.state]}</span></li>)}</ul>
          </section> : <p className="w-offline-dim">Go offline above, then change a few things.</p>}
          <Btn quiet className="two-only" onClick={() => setSide(1)}>See what the club sees</Btn>
        </div>
      </div>
    </Phone>
  );
  const view = (
    <div className="w-offline-club">
      <h3>What the club sees</h3>
      <div className="w-offline-stats">
        <p><b>{12 + (club.going ? 1 : 0)}</b>going Saturday</p>
        <p><b>{Math.round(club.runs.reduce((a, b) => a + b, 18) * 10) / 10}</b>km by Sam this week</p>
        <p><b>{club.goal}</b>km, Sam's goal</p>
      </div>
      {club.news.length ? <ul className="w-offline-feed" aria-label="Club news">{club.news.map((x, i) => <li key={x.k} className={i === 0 ? 'new' : ''}><Face name="Sam Okafor" size={30} />{x.text}</li>)}</ul> : null}
      <Said>{net === 'off' && waiting ? `Sam has ${waiting} ${waiting === 1 ? 'change' : 'changes'} on the phone. The club sees them once Sam is online.` : waiting ? 'Syncing now, one by one.' : club.news.length ? 'Up to date with Sam\'s phone.' : 'Nothing new from Sam yet.'}</Said>
      {net === 'off' && waiting ? <Btn quiet className="two-only" onClick={() => setSide(0)}>Back to Sam's phone</Btn> : null}
    </div>
  );
  return (
    <div className="w-offline">
      <div className="w-offline-tools"><Seg label="Connection" options={[['on', 'Online'], ['off', 'Offline']] as const} value={net} set={switchNet} /><p>{net === 'on' ? 'Turn the connection off, as in a basement.' : 'Now change a few things, then go online.'}</p></div>
      <Two a={phone} b={view} labels={["Sam's phone", 'What the club sees']} at={side} set={setSide} />
    </div>
  );
}
