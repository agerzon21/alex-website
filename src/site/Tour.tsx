import { useEffect, useRef, useState, type CSSProperties } from 'react';

/** Everything in SpySocial, one stop at a time. Facts and screens come from the project's brief; names in the pictures are made up. */
const STOPS: { title: string; text: string; facts: string[]; shots: string[]; c: string; dark?: boolean }[] = [
  { title: 'A room in seconds', text: 'One friend opens a room. The others join with a QR code, a link or five letters.', facts: ['3 to 21 players', 'No account needed to join'], shots: ['lobby'], c: '#fefaea' },
  { title: 'Everyone gets a card', text: 'Most people see the secret place. One person only learns that they are the spy. The server decides what each phone may know.', facts: ['251 places', 'A phone never gets a secret it shouldn\'t show'], shots: ['local', 'spy'], c: '#ffcf5a' },
  { title: 'Ask, answer, bluff', text: 'Turns, clock and chat are the same on every phone, on fast and slow connections. Lose the signal, and you come back to the same game.', facts: ['Live on every phone', 'Drop out and rejoin'], shots: ['turn'], c: '#2b1a10', dark: true },
  { title: 'Vote and find out', text: 'Anyone can call a vote. Everybody picks at the same time, then the case is closed.', facts: ['Everyone votes at once', 'A reveal for every ending'], shots: ['vote', 'reveal'], c: '#d7263d', dark: true },
  { title: 'The second game: Spy Sketch', text: 'A secret word instead of a place. Everyone adds to one shared drawing while the spy fakes along.', facts: ['One board, live', 'Pens, shapes and undo'], shots: ['draw', 'guess'], c: '#fefaea' },
  { title: 'Reasons to come back', text: 'Playing earns sealed files. Each one opens to an outfit, a border or a winning move for your agent.', facts: ['Odds shown before you open', 'Never sold for money'], shots: ['open', 'vault'], c: '#8c1550', dark: true },
  { title: 'A website and a shop', text: 'News, guides and an archive of the rarest items. Shirts and hoodies for the ones who got caught.', facts: ['Ten languages', 'App Store, Google Play and the web'], shots: ['site'], c: '#f39a1d' },
  { title: 'The part nobody sees', text: 'Filters, reports, separate tables for teens and adults, and a person who checks shared packs. Being safe takes work, so I built that too.', facts: ['Chat filters and reports', 'One codebase for every screen'], shots: ['talk'], c: '#3768d4', dark: true },
];
const src = (s: string) => s === 'site' ? '/worlds/s-spysocial.webp' : `/worlds/spy-${s}.webp`;

export default function Tour() {
  const row = useRef<HTMLDivElement>(null), [at, setAt] = useState(0);
  const go = (i: number) => { const el = row.current!, to = el.children[Math.max(0, Math.min(STOPS.length - 1, i))] as HTMLElement; el.scrollTo({ left: to.offsetLeft - (el.children[0] as HTMLElement).offsetLeft, behavior: 'smooth' }); };
  useEffect(() => {
    const el = row.current!;
    // A normal mouse wheel moves the row sideways. Trackpads already can.
    const wheel = (e: WheelEvent) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && !matchMedia('(pointer: coarse)').matches) { e.preventDefault(); el.scrollLeft += e.deltaY; } };
    const look = () => { const first = (el.children[0] as HTMLElement).offsetLeft, end = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4; setAt(end ? STOPS.length - 1 : [...el.children].reduce((best, c, i) => Math.abs((c as HTMLElement).offsetLeft - first - el.scrollLeft) < Math.abs((el.children[best] as HTMLElement).offsetLeft - first - el.scrollLeft) ? i : best, 0)); };
    el.addEventListener('wheel', wheel, { passive: false }); el.addEventListener('scroll', look, { passive: true });
    return () => { el.removeEventListener('wheel', wheel); el.removeEventListener('scroll', look); };
  }, []);
  return (
    <div className="tour">
      <div className="tour-row" ref={row} tabIndex={0} role="group" aria-label="Everything in SpySocial">
        {STOPS.map((s, i) => (
          <article key={s.title} className={s.dark ? 'dark' : ''} style={{ '--k': s.c, '--i': i } as CSSProperties}>
            <div className="tour-shots">{s.shots.map((x) => <img key={x} src={src(x)} alt="" loading="lazy" width={420} height={913} />)}</div>
            <div className="tour-text"><h3>{s.title}</h3><p>{s.text}</p><ul>{s.facts.map((f) => <li key={f}>{f}</li>)}</ul></div>
          </article>
        ))}
      </div>
      <div className="tour-nav"><button onClick={() => go(at - 1)} disabled={at === 0} aria-label="Back"><svg viewBox="0 0 24 24"><path d="m15 5-7 7 7 7" /></svg></button><span>{at + 1} of {STOPS.length}</span><button onClick={() => go(at + 1)} disabled={at === STOPS.length - 1} aria-label="Next"><svg viewBox="0 0 24 24"><path d="m9 5 7 7-7 7" /></svg></button></div>
    </div>
  );
}
