import { useState } from 'react';
import { Btn, Lnk, Phone, Toast, Two, cx, useTimers } from '../bits';
import './live.css';

/** Stride, the made-up running club app: Dana and Sam on their own phones, and each sees what the other does at once. */
const Mark = ({ s = 28 }: { s?: number }) => (
  <svg width={s} height={s} viewBox="0 0 32 32" aria-hidden><rect width="32" height="32" rx="9" fill="#e4572e" /><path d="M8 21l5-8 4 5 6-8" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
type Who = 'Dana' | 'Sam';
const ITEMS = ['Water for the table', 'The club flag', 'Orange slices'];
const LEGS = 4;
interface Ping { text: string; k: number; item?: string; cheer?: boolean }

export default function Demo() {
  const [got, setGot] = useState<Record<string, Who | null>>({ 'The club flag': 'Dana' }), [cheers, setCheers] = useState<Record<Who, number>>({ Dana: 0, Sam: 0 });
  const [baton, setBaton] = useState<Who>('Dana'), [leg, setLeg] = useState(1), [done, setDone] = useState(false);
  const [ping, setPing] = useState<Record<Who, Ping | null>>({ Dana: null, Sam: null }), [side, setSide] = useState<0 | 1>(0), [n, setN] = useState(0), later = useTimers();
  const other = (w: Who): Who => (w === 'Dana' ? 'Sam' : 'Dana');
  /** The other phone hears about it a moment later, as over the network. */
  const tell = (to: Who, p: Omit<Ping, 'k'>) => { const k = n + 1; setN(k); later(() => setPing((x) => ({ ...x, [to]: { ...p, k } })), 250); };
  const tick = (me: Who, item: string) => {
    const now = got[item] ? null : me;
    setGot((g) => ({ ...g, [item]: now }));
    tell(other(me), { text: now ? `${me} brings ${item.toLowerCase()}` : `${me} took back ${item.toLowerCase()}`, item });
  };
  const cheer = (me: Who) => { later(() => setCheers((c) => ({ ...c, [other(me)]: c[other(me)] + 1 })), 250); tell(other(me), { text: `${me} cheers you on!`, cheer: true }); };
  const pass = (me: Who) => {
    if (leg >= LEGS) { setDone(true); tell(other(me), { text: `${me} finished the last leg. The relay is done!` }); return; }
    later(() => { setBaton(other(me)); setLeg((l) => l + 1); }, 250);
    tell(other(me), { text: `${me} passed you the baton. Your leg!` });
  };
  const again = () => { setBaton('Dana'); setLeg(1); setDone(false); };

  const screen = (me: Who) => {
    const p = ping[me], mine = baton === me, them = other(me);
    return (
      <Phone label={`${me}'s phone`}>
        {p && <Toast key={p.k} gone={() => setPing((x) => (x[me]?.k === p.k ? { ...x, [me]: null } : x))}>{p.text}</Toast>}
        <div className="w-live-app">
          <div className="w-live-top"><p className="w-live-brand"><Mark />Stride</p><span className="w-live-dot"><i aria-hidden />Live</span></div>
          <div><h3>Saturday relay</h3><p className="w-live-dim">You, {them} and the club, live.</p></div>
          <Btn quiet className="two-only" onClick={() => setSide(me === 'Dana' ? 1 : 0)}>Watch {them}'s phone</Btn>
          <section className="w-live-sec" aria-label="Cheer">
            <h4>Cheer</h4>
            <div className="w-live-cheer">
              <Btn onClick={() => cheer(me)}>Cheer {them} on</Btn>
              <span key={cheers[me]} className={cx('w-live-count', cheers[me] > 0 && 'w-live-pop')} aria-live="polite" aria-label={`${cheers[me]} cheers for you`}>{cheers[me]} {cheers[me] === 1 ? 'cheer' : 'cheers'}</span>
            </div>
          </section>
          <section className="w-live-sec" aria-label="Who brings what">
            <h4>Who brings what</h4>
            <ul className="w-live-list">{ITEMS.map((it) => {
              const w = got[it];
              return <li key={it}><button type="button" key={p?.item === it ? p.k : 0} className={cx('w-live-item', p?.item === it && 'w-live-flash')} aria-pressed={!!w} onClick={() => tick(me, it)}>
                <span className="box" aria-hidden>{w ? '✓' : ''}</span><span>{it}</span>{w ? <small>{w === me ? 'You' : w}</small> : null}
              </button></li>;
            })}</ul>
          </section>
          <section className="w-live-sec" aria-label="Relay">
            <h4>Take turns</h4>
            <div className="w-live-relay">
              <div className="w-live-track" aria-hidden><span className={cx(baton === 'Dana' && !done && 'has')}>Dana</span><span className={cx(baton === 'Sam' && !done && 'has')}>Sam</span>{!done && <i className="w-live-baton" style={{ ['--x' as string]: baton === 'Dana' ? 0 : 1 }} />}</div>
              <div className="w-live-legs" role="img" aria-label={`Leg ${Math.min(leg, LEGS)} of ${LEGS}`}>{Array.from({ length: LEGS }, (_, i) => <i key={i} className={i < leg || done ? 'on' : ''} />)}</div>
              <p className="w-live-dim" aria-live="polite">{done ? 'The relay is done. Four legs, two runners.' : mine ? `Leg ${leg} of ${LEGS}: you have the baton.` : `Leg ${leg} of ${LEGS}: ${them} has the baton.`}</p>
              {done ? <Lnk onClick={again}>Run it again</Lnk> : <Btn disabled={!mine} onClick={() => pass(me)}>{!mine ? `Waiting for ${them}` : leg >= LEGS ? 'Finish the last leg' : `Pass the baton to ${them}`}</Btn>}
            </div>
          </section>
        </div>
      </Phone>
    );
  };
  return <div className="w-live"><Two a={screen('Dana')} b={screen('Sam')} labels={["Dana's phone", "Sam's phone"]} at={side} set={setSide} /></div>;
}
