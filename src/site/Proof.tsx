import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Arrow } from './Arrow';
import Book from './Book';
import { ICONS, PROJECTS, type ProjectId } from './projects';
import { inQuiet, isPhone, type Pointer } from './loop';
import { SCENES } from './scenes';
import { useStopped } from './still';

/** What a project is, what we built in it, and what that means for a visitor, in the words of the row it stands in. Facts only from the briefs (docs/redesign/briefs) and what the site already says. */
type Brief = { is: string; built: string[]; you: string; note?: string };
const ROWS: { what: string; text: string; ids: ProjectId[]; briefs: Partial<Record<ProjectId, Brief>> }[] = [
  { what: 'Websites that run a business', text: 'The page clients see, and the contracts, galleries and admin tools behind it.', ids: ['vero', 'neptolab'], briefs: {
    vero: { is: 'A wedding photographer\'s portfolio that also does her paperwork.', built: ['Five galleries that open fast on a phone', 'Contracts that fill themselves in and are signed online', 'A private page for each couple, from first payment to final photos', 'Email, Instagram and the site\'s form in one inbox'], you: 'A site that shows your work, then handles bookings, contracts and payments.' },
    neptolab: { is: 'Our sister company for bigger builds, with a whole team of engineers.', built: ['A light, quick site that reads well on any screen', 'An offer of a free working demo, up front', 'A showcase of client work and its own products', 'A page for companies that need engineers on their team'], you: 'A company site that explains what you do and makes the next step easy.' },
  } },
  { what: 'Apps people carry', text: 'For iPhone, Android and the browser, with accounts, live updates and offline use.', ids: ['spysocial', 'whathelped'], briefs: {
    spysocial: { is: 'A game for a group of friends, each on their own phone, with one spy among them.', built: ['Rooms friends join with a short code or a QR code', 'Turns, clocks and votes in step on every phone', 'A way back in for anyone whose phone drops out', 'The game in each player\'s own language'], you: 'An app that many people use together, at the same moment.' },
    whathelped: { is: 'A private log for anyone starting, changing or stopping a medication or supplement.', built: ['A dose and a feeling saved in a few taps', 'Old notes read in, with unclear lines flagged', 'Full use without a signal or a sign-up', 'A one-page summary to bring to an appointment'], you: 'An app for phones and the browser that keeps working offline.' },
  } },
  { what: 'Data made clear', text: 'Lots of small facts, collected with care and shown so anyone can compare them.', ids: ['wellinhaled', 'duotrackr'], briefs: {
    wellinhaled: { is: 'A public catalog of what is in low- and no-nicotine vapes, and what they cost.', built: ['One page per product, with every source named', 'An ingredient score that shows each point taken off', 'Store prices, each with the date it was checked', 'Any products side by side'], you: 'A site built on your own data, easy to search and kept current.', note: 'For adults 21 and over.' },
    duotrackr: { is: 'A helper for Duolingo learners that follows, cheers and keeps count for them.', built: ['A picture of who followed back, week by week', 'Rules you set for who is worth following', 'Jobs that run by themselves, and wait when asked to slow down', 'A report in Discord after every round'], you: 'A dashboard for your own numbers that keeps itself up to date.' },
  } },
  { what: 'Things with a personality', text: 'Characters, motion and small details that make people come back and tell a friend.', ids: ['grumpyshib', 'spysocial'], briefs: {
    grumpyshib: { is: 'A 2021 crypto token for giving to good causes, with a grumpy Shiba as its face.', built: ['A website that explains the token in plain words', 'A page on the three ways to give', 'A clear chart of how the supply is split', 'Development we co-led, on a cloud we ran'], you: 'A site where your mascot or brand has a voice of its own.' },
    spysocial: { is: 'A spy game with a film-noir look, from the first card to the last vote.', built: ['A role reveal with a swinging lamp and a heartbeat', 'Art made for the game, for every place on the cards', 'An agent to dress, with hats, glasses and outfits', 'Sealed files, earned by playing, that burn open'], you: 'An app with a look and feel that people talk about.' },
  } },
];
/** Only projects this page shows. */
const PROOF = ROWS.map((r) => ({ ...r, ids: r.ids.filter((id) => PROJECTS.some((p) => p.id === id)) })).filter((r) => r.ids.length);
const byId = (id: ProjectId) => PROJECTS.find((p) => p.id === id)!;

/** One big window onto the live worlds; the list chooses which one you look through. */
export default function Proof({ open }: { open: (id: ProjectId) => void }) {
  const [row, setRow] = useState(0), [id, setId] = useState<ProjectId>(PROOF[0].ids[0]), [seen, setSeen] = useState(false), [made, setMade] = useState(false);
  const root = useRef<HTMLElement>(null), tap = useRef(false), pointer = useRef<Pointer>({ x: 0.5, y: 0.5, on: false });
  useEffect(() => { const io = new IntersectionObserver((es) => setSeen(es[es.length - 1].isIntersecting), { rootMargin: '120px' }); io.observe(root.current!); return () => io.disconnect(); }, []);
  // On a phone the window is further down than the screen is high, so its world can be put together ahead of time, in a quiet moment.
  useEffect(() => { if (!isPhone()) return; const io = new IntersectionObserver((es) => { if (es[es.length - 1].isIntersecting) { io.disconnect(); inQuiet(() => setMade(true)); } }, { rootMargin: '1000px' }); io.observe(root.current!); return () => io.disconnect(); }, []);
  // What Helped's log in the window on a phone: when very large text leaves its chart no room, the chart goes alone (site.css).
  useEffect(() => {
    const log = root.current!.querySelector<HTMLElement>('.window .helped .log'), chart = log?.querySelector<HTMLElement>('.log-chart');
    if (!log || !chart) return;
    const ro = new ResizeObserver(() => { log.classList.remove('tight'); log.classList.toggle('tight', !!chart.offsetWidth && chart.clientHeight < 64); });
    ro.observe(log);
    return () => ro.disconnect();
  }, [id, seen, made]);
  const choose = (i: number) => { if (i !== row) { setRow(i); setId(PROOF[i].ids[0]); } };
  const Scene = SCENES[id], stopped = useStopped(seen, id);
  return (
    <section ref={root} className="proof" aria-labelledby="proof-h">
      <div className="list">
        <h2 id="proof-h">What can we build?</h2>
        {PROOF.map((p, i) => (
          <div key={p.what} className={`row${i === row ? ' now' : ''}`} style={{ '--c': byId(p.ids[0]).color } as CSSProperties} onPointerEnter={(e) => { if (e.pointerType !== 'touch') choose(i); }}>
            <h3><button aria-expanded={i === row} onClick={() => choose(i)}>{p.what}</button></h3>
            <div className="more"><div {...(i !== row && { inert: '' })}>
              <p>{p.text}</p>
              <p className="see">{p.ids.map((x) => <button key={x} className={x === id ? 'now' : ''} aria-describedby={`is-${i}-${x}`} onPointerEnter={(e) => { if (e.pointerType === 'mouse') setId(x); }} onPointerDown={(e) => { tap.current = e.pointerType !== 'mouse' && x !== id; }} onFocus={() => setId(x)} onClick={(e) => { if (tap.current && e.detail) { tap.current = false; return setId(x); } open(x); }} style={{ '--c': byId(x).color } as CSSProperties}><img src={`/worlds/${ICONS[x]}.svg`} alt="" loading="lazy" decoding="async" />{byId(x).name}<Arrow /></button>)}</p>
              {/* All of a row's briefs take the same room, so choosing the other project moves nothing below. */}
              <div className="briefs">{p.ids.map((x) => { const b = p.briefs[x]!; return (
                <div key={x} className={`brief${x === id ? ' now' : ''}`} style={{ '--c': byId(x).color } as CSSProperties} {...(x !== id && { inert: '' })}>
                  <p className="brief-is" id={`is-${i}-${x}`}>{b.is}</p>
                  <h4>What we built</h4>
                  <ul>{b.built.map((t) => <li key={t}>{t}</li>)}</ul>
                  <h4>What we can build for you</h4>
                  <p className="brief-you">{b.you}</p>
                  {b.note && <p className="brief-note">{b.note}</p>}
                </div>
              ); })}</div>
              <a className="cta" href="#start"><Book /><Arrow /></a>
            </div></div>
          </div>
        ))}
      </div>
      <div className="window" onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); Object.assign(pointer.current, { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, on: true }); }} onPointerLeave={() => { pointer.current.on = false; }}>
        {(seen || made) && <div className={`world${seen && !stopped ? '' : ' still'}`} key={id} onClick={(e) => { if (!(e.target as Element).closest('.log')) open(id); }}><Scene pointer={pointer} active open={false} running={seen && !stopped} /></div>}
      </div>
    </section>
  );
}
