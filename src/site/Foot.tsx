import { Arrow } from './Arrow';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { EMAIL, TEL, TEL_SHOWN, WAY } from '../shared/contact';
import { PROJECTS, type ProjectId } from './projects';
import { inQuiet, strips, type Pointer } from './loop';
import { AD, ADS } from './ads';
import Book from './Book';
import Links from './Links';
import Logo from './Logo';
import Reviews from './Reviews';
import { SCENES } from './scenes';
import { useStopped } from './still';

/** The top of the page again, small: the same live worlds, then the same bar as the header. */
export default function Foot({ open }: { open: (id: ProjectId) => void }) {
  const root = useRef<HTMLElement>(null), pointers = useRef(PROJECTS.map(() => ({ current: { x: 0.5, y: 0.5, on: false } as Pointer })));
  const [seen, setSeen] = useState(false), [made, setMade] = useState(0), [on, setOn] = useState<ProjectId | null>(null);
  // The small worlds are put together while somebody still reads what is above, one after the other in quiet moments. All at once they would hold up the scrolling.
  useEffect(() => { const io = new IntersectionObserver((es) => { if (es[es.length - 1].isIntersecting) { io.disconnect(); PROJECTS.forEach((_, i) => inQuiet(() => setMade(i + 1))); } }, { rootMargin: '1500px' }); io.observe(root.current!); return () => io.disconnect(); }, []);
  useEffect(() => { const io = new IntersectionObserver((es) => setSeen(es[es.length - 1].isIntersecting), { rootMargin: '100px' }); io.observe(root.current!); return () => io.disconnect(); }, []);
  const stopped = useStopped(seen, on);
  const place = strips(PROJECTS.map((p) => on === p.id ? 15 : p.weight), false);
  return (
    <footer className="foot" ref={root}>
      {/* The page for the ads about bookings has one project, and has shown it three times by then. */}
      {AD !== 'Booking-sites' && <div className="strips mini" style={place.row} onPointerLeave={() => setOn(null)}>{PROJECTS.map((p, i) => {
        const Scene = SCENES[p.id];
        return (
          <div key={p.id} className={`strip${on === p.id ? ' on' : ''}`} style={{ '--w': p.weight, '--c': p.color, ...place.one(i) } as CSSProperties} onPointerEnter={(e) => { if (e.pointerType !== 'touch') setOn(p.id); }}
            onPointerMove={(e) => { const r = e.currentTarget.querySelector('.world')!.getBoundingClientRect(); Object.assign(pointers.current[i].current, { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, on: true }); }} onPointerLeave={() => { pointers.current[i].current.on = false; }}>
            <div className={`world${seen && !stopped ? '' : ' still'}`}>{(seen || i < made) && <Scene pointer={pointers.current[i]} active={on === p.id} open={false} running={seen && !stopped} mini />}</div>
            <span className="name" aria-hidden><b>{p.name}</b></span>
            <button className="hit" aria-label={`Open ${p.name}`} onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) setOn(p.id); }} onClick={() => open(p.id)} />
          </div>
        );
      })}</div>}
      {!ADS && <Links contact={false} />}
      <div className="foot-row"><a href="#work" className={`big-name${seen ? '' : ' still'}`} aria-label="gerz.dev, to the top"><Logo /></a><nav aria-label="Contact">{TEL && <a href={`tel:${TEL}`} className="tel">{TEL_SHOWN}</a>}<a href={`mailto:${EMAIL}`}>Email</a>{WAY.linkedin.href && <a href={WAY.linkedin.href} target="_blank" rel="noopener">LinkedIn</a>}<a href="https://github.com/agerzon21" target="_blank" rel="noopener">GitHub</a><a href="/login">Client login</a><a href="#start" className="cta"><Book /><Arrow /></a></nav><Reviews /><small>© <span suppressHydrationWarning>{new Date().getFullYear()}</span> Gerz.dev LLC, Pennsylvania, USA. <span style={{ whiteSpace: 'nowrap' }}><a href="/support">Support</a> · <a href="/terms">Terms</a> · <a href="/privacy">Privacy</a></span></small></div>
    </footer>
  );
}
