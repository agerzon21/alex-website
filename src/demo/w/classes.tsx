import { useState } from 'react';
import { Btn, Browser, Face, Lnk, Phone, STUDIO, Said, Seg, Toast, Two, cx, money, useTimers } from '../bits';
import './classes.css';

/** Clayhouse, the made-up pottery studio: people take one place in a class, the class closes when it is full, and the owner sees the list grow. */
interface Klass { id: string; name: string; short: string; when: string; price: number; size: number; people: string[]; wait: string[] }
const START: Klass[] = [
  { id: 'wheel', name: 'Wheel basics', short: 'Wheel', when: 'Tue, July 6 · 18:00 to 20:00', price: 65, size: 8, people: ['Ruth K.', 'Omar B.', 'Lia M.', 'Ben T.', 'Ivy C.'], wait: [] },
  { id: 'glaze', name: 'Glazing', short: 'Glazing', when: 'Thu, July 8 · 18:30 to 20:30', price: 45, size: 6, people: ['Noah P.', 'Kim A.', 'Jo D.', 'Pia S.'], wait: [] },
  { id: 'hand', name: 'Hand-building', short: 'Hand-built', when: 'Sat, July 10 · 10:00 to 12:30', price: 55, size: 10, people: ['Ed F.', 'Mara L.', 'Tess V.'], wait: [] },
];
/** Made-up people who take the other places when the class is filled for showing. */
const POOL = ['Ada W.', 'Cleo R.', 'Dev S.', 'Finn O.', 'Gus H.', 'Hana Y.', 'June E.', 'Kai N.', 'Lou G.', 'Max Q.', 'Nell B.', 'Otto J.'];
const POOL_WAIT = ['Rita P.', 'Sol M.', 'Tad C.'];
const ME = 'Sam Ortiz';

export default function Demo() {
  const [cls, setCls] = useState(START), [look, setLook] = useState('wheel'), [side, setSide] = useState<0 | 1>(0), later = useTimers();
  const [filling, setFilling] = useState(''), [ping, setPing] = useState(''), [news, setNews] = useState('');
  const k = (id: string) => cls.find((c) => c.id === id)!;
  const tell = (owner: string, client = '') => { setPing(''); later(() => setPing(owner), 400); setNews(client); };

  const take = (id: string) => {
    const c = k(id);
    setCls((l) => l.map((x) => x.id === id && x.people.length < x.size ? { ...x, people: [...x.people, ME] } : x));
    setLook(id);
    tell(`${ME} took a place in ${c.name}. ${c.size - c.people.length - 1 ? `${c.size - c.people.length - 1} of ${c.size} left.` : 'The class is full now.'}`, `You have a place in ${c.name}. A confirmation is in your email.`);
  };
  const wait = (id: string) => {
    const c = k(id);
    setCls((l) => l.map((x) => x.id === id ? { ...x, wait: [...x.wait, ME] } : x));
    setLook(id);
    tell(`${ME} joined the waiting list for ${c.name}.`, `You're number ${c.wait.length + 1} on the waiting list for ${c.name}. If a place opens, it's yours, and we email you.`);
  };
  const fill = (id: string) => {
    const c = k(id), n = c.size - c.people.length;
    setFilling(id); setLook(id); setNews('');
    for (let i = 0; i < n; i++) later(() => setCls((l) => l.map((x) => x.id === id && x.people.length < x.size ? { ...x, people: [...x.people, POOL[(x.people.length + START.findIndex((y) => y.id === id) * 4) % POOL.length]] } : x)), 280 * (i + 1));
    later(() => { setFilling(''); setPing(`${c.name} is full. The site closed it and shows the waiting list.`); }, 280 * n + 60);
  };
  /** Somebody in the class cancels: the first on the waiting list moves up. */
  const cancel = (id: string) => {
    const c = k(id), gone = c.people.find((p) => p !== ME), up = c.wait[0];
    if (!gone) return;
    setCls((l) => l.map((x) => x.id === id ? { ...x, people: [...x.people.filter((p) => p !== gone), ...(up ? [up] : [])], wait: x.wait.slice(1) } : x));
    setPing(up ? `${gone} cancelled. ${up} moved up from the waiting list and got an email.` : `${gone} cancelled. The place is open on the site again.`);
    if (up === ME) setNews(`A place opened in ${c.name}, and it's yours. A confirmation is in your email.`);
  };

  const o = k(look);
  const client = (
    <Browser host={STUDIO.host} path="/classes">
      <div className="w-classes-site">
        <p className="w-classes-brand">{STUDIO.name}</p>
        <h3>Classes this week</h3>
        <ul className="w-classes-list">
          {cls.map((c) => {
            const left = c.size - c.people.length, full = left <= 0, inIt = c.people.includes(ME), waits = c.wait.includes(ME);
            return (
              <li key={c.id} className={cx('w-classes-c', full && 'full')}>
                <div className="w-classes-top"><h4>{c.name}</h4><span className={cx('w-classes-left', full && 'full')}>{full ? 'Full' : `${left} of ${c.size} left`}</span></div>
                <p className="w-classes-when">{c.when} · {money(c.price)}</p>
                <div className="w-classes-dots" aria-hidden>{Array.from({ length: c.size }, (_, i) => <i key={i} className={cx(i < c.people.length && 'on', c.people[i] === ME && 'me')} />)}</div>
                <div className="w-classes-act">
                  {inIt ? <p className="w-classes-yes">✓ You have a place</p>
                    : waits ? <p className="w-classes-yes">On the waiting list</p>
                    : full ? <Btn quiet onClick={() => wait(c.id)}>Join the waiting list</Btn>
                    : <Btn onClick={() => take(c.id)} disabled={filling === c.id}>Take a place</Btn>}
                  {!full && <Lnk onClick={() => fill(c.id)} disabled={!!filling}>Fill this class</Lnk>}
                </div>
              </li>
            );
          })}
        </ul>
        {news && <Said>{news}</Said>}
        <Btn quiet className="two-only" onClick={() => { setPing(''); setSide(1); }}>See the class list</Btn>
      </div>
    </Browser>
  );
  const owner = (
    <Phone label={`${STUDIO.owner}'s phone`}>
      <div className="w-classes-own">
        {ping && <Toast gone={() => setPing('')}>{ping}</Toast>}
        <p className="w-classes-brand">Your classes</p>
        <Seg label="Class" options={cls.map((c) => [c.id, c.short] as const)} value={look} set={setLook} />
        <div>
          <h3>{o.name}</h3>
          <p className="w-classes-when">{o.when}</p>
        </div>
        <p className="w-classes-count"><b>{o.people.length} of {o.size}</b> places taken{o.people.length >= o.size ? ' · closed' : ''}</p>
        <ol className="w-classes-roster">
          {Array.from({ length: o.size }, (_, i) => {
            const p = o.people[i];
            return <li key={i} className={cx(!p && 'open', p === ME && 'me')}>{p ? <><Face name={p} size={30} /><span>{p}</span>{p === ME && <small>new</small>}</> : <span>Open place</span>}</li>;
          })}
        </ol>
        {o.people.length >= o.size && <>
          <p className="w-classes-sub">Waiting list</p>
          {o.wait.length ? <ol className="w-classes-roster">{o.wait.map((p) => <li key={p} className={cx(p === ME && 'me')}><Face name={p} size={30} /><span>{p}</span></li>)}</ol> : <p className="w-classes-when">Nobody yet.</p>}
          <div className="w-classes-own-act">
            <Lnk onClick={() => cancel(o.id)} disabled={!o.people.some((p) => p !== ME)}>Somebody cancels</Lnk>
            {!o.wait.length && <Lnk onClick={() => { setCls((l) => l.map((x) => x.id === o.id ? { ...x, wait: [...x.wait, POOL_WAIT[x.wait.length % POOL_WAIT.length]] } : x)); }}>Somebody joins the waiting list</Lnk>}
          </div>
        </>}
        <Btn quiet className="two-only" onClick={() => setSide(0)}>See the site</Btn>
      </div>
    </Phone>
  );
  return <div className="w-classes"><Two a={client} b={owner} labels={['People take a place', `${STUDIO.owner} sees the list`]} at={side} set={setSide} /></div>;
}
