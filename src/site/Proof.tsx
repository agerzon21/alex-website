import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Arrow } from './Arrow';
import { ICONS, PROJECTS, type ProjectId } from './projects';
import { inQuiet, isPhone, type Pointer } from './loop';
import { SCENES } from './scenes';
import { useStopped } from './still';

const ROWS: { what: string; text: string; ids: ProjectId[] }[] = [
  { what: 'Websites that run a business', text: 'The page clients see, and the contracts, galleries and admin tools behind it.', ids: ['vero', 'neptolab'] },
  { what: 'Apps people carry', text: 'For iPhone, Android and the browser, with accounts, live updates and offline use.', ids: ['spysocial', 'whathelped'] },
  { what: 'Data made clear', text: 'Lots of small facts, collected with care and shown so anyone can compare them.', ids: ['wellinhaled', 'duotrackr'] },
  { what: 'Things with a personality', text: 'Characters, motion and small details that make people come back and tell a friend.', ids: ['grumpyshib', 'spysocial'] },
];
/** Only projects this page shows. */
const PROOF = ROWS.map((r) => ({ ...r, ids: r.ids.filter((id) => PROJECTS.some((p) => p.id === id)) })).filter((r) => r.ids.length);
const byId = (id: ProjectId) => PROJECTS.find((p) => p.id === id)!;

/** One big window onto the live worlds; the list chooses which one you look through. */
export default function Proof({ open }: { open: (id: ProjectId) => void }) {
  const [row, setRow] = useState(0), [id, setId] = useState<ProjectId>(PROOF[0].ids[0]), [seen, setSeen] = useState(false), [made, setMade] = useState(false);
  const root = useRef<HTMLElement>(null), pointer = useRef<Pointer>({ x: 0.5, y: 0.5, on: false });
  useEffect(() => { const io = new IntersectionObserver((es) => setSeen(es[es.length - 1].isIntersecting), { rootMargin: '120px' }); io.observe(root.current!); return () => io.disconnect(); }, []);
  // On a phone the window is further down than the screen is high, so its world can be put together ahead of time, in a quiet moment.
  useEffect(() => { if (!isPhone()) return; const io = new IntersectionObserver((es) => { if (es[es.length - 1].isIntersecting) { io.disconnect(); inQuiet(() => setMade(true)); } }, { rootMargin: '1000px' }); io.observe(root.current!); return () => io.disconnect(); }, []);
  const choose = (i: number) => { if (i !== row) { setRow(i); setId(PROOF[i].ids[0]); } };
  const Scene = SCENES[id], stopped = useStopped(seen, id);
  return (
    <section ref={root} className="proof" aria-labelledby="proof-h">
      <div className="list">
        <h2 id="proof-h">What can I build for you?</h2>
        {PROOF.map((p, i) => (
          <div key={p.what} className={`row${i === row ? ' now' : ''}`} style={{ '--c': byId(p.ids[0]).color } as CSSProperties} onPointerEnter={(e) => { if (e.pointerType !== 'touch') choose(i); }}>
            <h3><button aria-expanded={i === row} onClick={() => choose(i)}>{p.what}</button></h3>
            <div className="more"><div><p>{p.text}</p><p className="see">{p.ids.map((x) => <button key={x} tabIndex={i === row ? 0 : -1} className={x === id ? 'now' : ''} onPointerEnter={() => setId(x)} onFocus={() => setId(x)} onClick={() => open(x)} style={{ '--c': byId(x).color } as CSSProperties}><img src={`/worlds/${ICONS[x]}.svg`} alt="" loading="lazy" decoding="async" />{byId(x).name}<Arrow /></button>)}</p></div></div>
          </div>
        ))}
      </div>
      <div className="window" onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); Object.assign(pointer.current, { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, on: true }); }} onPointerLeave={() => { pointer.current.on = false; }}>
        {(seen || made) && <div className={`world${seen && !stopped ? '' : ' still'}`} key={id} onClick={(e) => { if (!(e.target as Element).closest('.log')) open(id); }}><Scene pointer={pointer} active open={false} running={seen && !stopped} /></div>}
      </div>
    </section>
  );
}
