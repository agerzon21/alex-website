import { useCallback, useEffect, useState } from 'react';
import { isPhone } from './site/loop';
import { PROJECTS, type ProjectId } from './site/projects';
import Stage from './site/Stage';
import About from './site/About';
import Proof from './site/Proof';
import Idea from './site/Idea';
import Prices from './site/Prices';
import { saw, startTracking } from './site/track';
import Foot from './site/Foot';
import Nudge from './site/Nudge';
import Logo from './site/Logo';

const asProject = (s: string | null | undefined) => PROJECTS.find((p) => p.id === s)?.id;
const fromHash = () => asProject(location.hash.slice(1)) ?? null;
const LINKS = [['about', 'About'], ['pricing', 'Prices'], ['start', 'Tell me your idea']] as const;

/** Stays on top of the page. Its bottom edge is the stage in miniature: one color per project, sized by priority. */
function Header() {
  const [past, setPast] = useState(false), [here, setHere] = useState('');
  useEffect(() => {
    const look = () => {
      setPast(scrollY > (isPhone() ? 8 : innerHeight * 0.6));
      setHere(LINKS.map(([id]) => id).filter((id) => { const r = document.getElementById(id)?.getBoundingClientRect(); return r && r.top < innerHeight * 0.45 && r.bottom > innerHeight * 0.45; })[0] ?? '');
    };
    look();
    addEventListener('scroll', look, { passive: true });
    return () => removeEventListener('scroll', look);
  }, []);
  return (
    <header className={`nav${past ? ' past' : ''}`}>
      <a href="#work" className="me" aria-label="gerz.dev, to the top"><Logo /></a>
      <nav aria-label="Main">{LINKS.map(([id, label]) => <a key={id} href={`#${id}`} className={id === 'start' ? 'cta' : ''} aria-current={here === id ? 'true' : undefined}>{label}{id === 'start' && <svg viewBox="0 0 24 24" aria-hidden><path d="M4 12h15M13 6l6 6-6 6" /></svg>}</a>)}</nav>
      <div className="ribbon" aria-hidden>{PROJECTS.map((p) => <i key={p.id} style={{ flexGrow: p.weight, background: p.color }} />)}</div>
    </header>
  );
}

export default function App() {
  const [open, setOpenState] = useState<ProjectId | null>(fromHash);
  // Each project's footer links here with ?from=<project>, so the visitor can be greeted.
  const [from] = useState(() => asProject(new URLSearchParams(location.search).get('from')));
  // The project looked at last is the one the phone in About shows.
  const [pack, setPack] = useState<string | null>(null);
  const look = useCallback((id: ProjectId) => { setLast(id); saw(id); }, []);
  useEffect(startTracking, []);
  const [last, setLast] = useState<ProjectId>(from ?? 'spysocial');
  // Opening a project adds one step to the history, so the Back button closes it instead of leaving the site.
  const setOpen = useCallback((id: ProjectId | null) => {
    const ours = history.state?.project === true, bare = location.pathname + location.search;
    if (id) history[ours || fromHash() ? 'replaceState' : 'pushState']({ project: ours || !fromHash() }, '', `#${id}`);
    else if (ours) return history.back();
    else history.replaceState(null, '', bare);
    setOpenState(id);
  }, []);
  useEffect(() => {
    const sync = () => setOpenState(fromHash());
    addEventListener('popstate', sync);
    return () => removeEventListener('popstate', sync);
  }, []);
  useEffect(() => {
    // A link straight to a section arrives before the section exists, so the browser can't scroll to it.
    const id = location.hash.slice(1);
    if (id && !fromHash()) document.getElementById(id)?.scrollIntoView({ behavior: 'instant' as ScrollBehavior });
    // Focus moved by the page itself only shows its ring to people using a keyboard.
    const root = document.documentElement, key = () => { root.dataset.keys = ''; }, touch = () => { delete root.dataset.keys; };
    addEventListener('keydown', key); addEventListener('pointerdown', touch);
    return () => { removeEventListener('keydown', key); removeEventListener('pointerdown', touch); };
  }, []);
  return (
    <>
      <Header />
      <main>
        <Stage open={open} setOpen={setOpen} from={from} onLook={look} />
        <About id={last} setId={setLast} />
        <Proof open={setOpen} />
        <Prices open={setOpen} choose={(name) => { setPack(name); document.getElementById('start')?.scrollIntoView(); document.getElementById('idea')?.focus({ preventScroll: true }); }} />
        <Idea pack={pack} clearPack={() => setPack(null)} />
      </main>
      <Foot open={setOpen} />
      <Nudge busy={!!open} />
    </>
  );
}
