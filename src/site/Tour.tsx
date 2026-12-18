import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Still } from './Devices';
import { Chip } from './Does';
import { FEATURES, WARN } from './features';
import { isPhone } from './loop';
import type { ProjectId } from './projects';

/** Every part of a big project in one long row. `ask` is a part somebody chose in the list beside it. */
export default function Tour({ id, ask, onAt }: { id: ProjectId; ask?: { n: number } | null; onAt?: (n: number) => void }) {
  const stops = FEATURES[id]!, row = useRef<HTMLDivElement>(null), [at, setAt] = useState(0), tell = useRef(onAt);
  tell.current = onAt;
  const go = (i: number, behavior: ScrollBehavior = 'smooth') => { const el = row.current!, to = el.children[Math.max(0, Math.min(stops.length - 1, i))] as HTMLElement; el.scrollTo({ left: to.offsetLeft - (el.children[0] as HTMLElement).offsetLeft, behavior }); };
  useEffect(() => { if (ask) go(ask.n); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [ask]);
  useEffect(() => { tell.current?.(at); }, [at]);
  useEffect(() => {
    const el = row.current!;
    // A normal mouse wheel moves the row sideways. Trackpads already can.
    const wheel = (e: WheelEvent) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && !matchMedia('(pointer: coarse)').matches) { e.preventDefault(); el.scrollLeft += e.deltaY; } };
    const look = () => { const first = (el.children[0] as HTMLElement).offsetLeft, end = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4, off = (i: number) => Math.abs((el.children[i] as HTMLElement).offsetLeft - first - el.scrollLeft); setAt(end ? el.children.length - 1 : [...el.children].reduce((best, _, i) => off(i) < off(best) ? i : best, 0)); };
    el.addEventListener('wheel', wheel, { passive: false }); el.addEventListener('scroll', look, { passive: true });
    return () => { el.removeEventListener('wheel', wheel); el.removeEventListener('scroll', look); };
  }, []);
  return (
    <div className="tour" data-t={id}>
      <div className="tour-row" ref={row} tabIndex={0} role="group" aria-label="Everything it does">
        {stops.map((s, i) => (
          <article key={s.name} className={`${s.dark ? 'dark' : ''}${s.web ? ' wide' : ''}${s.web && !s.ios ? ' solo' : ''}`} style={{ '--k': s.c } as CSSProperties}>
            <div className="tour-shots" aria-hidden>{Math.abs(i - at) < 4 && <Still id={id} f={s} now={i === at} />}</div>
            <div className="tour-text"><Chip g={s.g} k={s.k} /><h3 aria-level={isPhone() ? 3 : 2}>{s.title}</h3><p>{s.text}</p><ul>{s.facts.map((f) => <li key={f}>{f}</li>)}</ul>{WARN[id] && <p className="warn">{WARN[id]}</p>}</div>
          </article>
        ))}
      </div>
      <div className="tour-nav"><button onClick={() => go(at - 1)} aria-disabled={at === 0} aria-label="Back"><svg viewBox="0 0 24 24"><path d="m15 5-7 7 7 7" /></svg></button><span role="status">{at + 1} of {stops.length}</span><button onClick={() => go(at + 1)} aria-disabled={at === stops.length - 1} aria-label="Next"><svg viewBox="0 0 24 24"><path d="m9 5 7 7-7 7" /></svg></button></div>
    </div>
  );
}
