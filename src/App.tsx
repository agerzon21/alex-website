import { Fragment, memo, startTransition, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, type ComponentType, type FC } from 'react';
import { isPhone, whileScrolling } from './site/loop';
import { PROJECTS, type ProjectId } from './site/projects';
import Stage from './site/Stage';
import AboutPart from './site/About';
import ProofPart from './site/Proof';
import IdeaPart from './site/Idea';
import PricesPart from './site/Prices';
import { did, saw, startTracking } from './site/track';
import FootPart from './site/Foot';
import Nudge from './site/Nudge';
import Logo from './site/Logo';
import How from './site/How';
import { AD, ADS, NEARBY, OPENING } from './site/ads';
import Book from './site/Book';
import { Arrow } from './site/Arrow';
import { Card, Quickly } from './site/Ways';
import { Still } from './site/still';
import { where } from './site/where';

/** Opening a project draws only the project again, not the whole page behind it. */
const part = <P extends object>(C: FC<P>) => memo(C) as unknown as FC<P>, About = part(AboutPart), Proof = part(ProofPart), Idea = part(IdeaPart), Prices = part(PricesPart), Foot = part(FootPart);
/** Waits for its script as it was drawn. It has to be a part of its own: if the page drew it again before the script is there, React would take it away until then. */
const Later = memo(({ C }: { C: ComponentType }) => <Suspense><C /></Suspense>);

/** Before the first paint in the browser; nothing while the site is built. */
const useFirst = typeof window === 'undefined' ? useEffect : useLayoutEffect;
const asProject = (s: string | null | undefined) => PROJECTS.find((p) => p.id === s)?.id;
const fromHash = () => asProject(location.hash.slice(1)) ?? null;
const LINKS = OPENING ? [['pricing', 'Prices'], ['how', 'How it works'], ['start', '']] : [['about', 'About'], ['pricing', 'Prices'], ['start', '']];

/** Stays on top of the page. Its bottom edge is the stage in miniature: one color per project, sized by priority. */
function Header() {
  const [past, setPast] = useState(false), [here, setHere] = useState('');
  useEffect(() => {
    const look = () => setPast(scrollY > (isPhone() ? 8 : innerHeight * 0.6));
    look();
    const stop = whileScrolling(look);
    // The section on a line a little above the middle of the screen. Watched, not measured, so scrolling stays cheap.
    const on = new Set<string>(), io = new IntersectionObserver((es) => { es.forEach((e) => on[e.isIntersecting ? 'add' : 'delete'](e.target.id)); setHere(LINKS.find(([id]) => on.has(id))?.[0] ?? ''); }, { rootMargin: '-45% 0px -55% 0px' });
    LINKS.forEach(([id]) => { const part = document.getElementById(id); if (part) io.observe(part); });
    return () => { stop(); io.disconnect(); };
  }, []);
  // What a phone shows around the page (the strip with the clock, and above the top when it is pulled) goes along with the paper there; everywhere else it is dark.
  useEffect(() => {
    if (AD !== 'film') return;
    document.documentElement.classList.toggle('on-paper-top', !past);
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', past ? '#0b0e17' : '#f8f7f2');
  }, [past]);
  return (
    <header className={`nav${past ? ' past' : ''}${AD === 'film' ? ' on-paper' : ''}`}>
      <a href="#work" className="me" aria-label="gerz.dev, to the top"><Logo /></a>
      <Still words />
      <nav aria-label="Main">{LINKS.map(([id, label]) => <Fragment key={id}>{id === 'start' && <Quickly />}<a href={`#${id}`} className={id === 'start' ? `cta${ADS ? ' rests' : ''}` : ''} aria-current={here === id ? 'true' : undefined}>{label || <Book />}{id === 'start' && <Arrow />}</a></Fragment>)}</nav>
      <Card we={AD === 'film'} start="#start" />
      <div className="ribbon" aria-hidden>{PROJECTS.map((p) => <i key={p.id} style={{ flexGrow: p.weight, background: p.color }} />)}</div>
    </header>
  );
}

/** `Inbox` is OneInbox.tsx. Its script comes separately (main.tsx). */
export default function App({ Inbox }: { Inbox: ComponentType }) {
  // The page arrives already drawn with everything closed, so a link to a project opens it right after.
  const [open, setOpenState] = useState<ProjectId | null>(null);
  // From here on the forms send by themselves.
  useFirst(() => window.early?.stop(), []);
  useFirst(() => { const id = fromHash(); if (id) setOpenState(id); if (from) setLast(from); }, []);
  // Each project's footer links here with ?from=<project>, so the visitor can be greeted.
  // The greeting is also in prerender.ts: the page is drawn before this runs.
  const [from] = useState(() => typeof location === 'undefined' ? undefined : asProject(new URLSearchParams(location.search).get('from')));
  // The project looked at last is the one the phone in About shows.
  const [pack, setPack] = useState<string | null>(null);
  const look = useCallback((id: ProjectId) => { startTransition(() => setLast(id)); saw(id); }, []);
  useEffect(startTracking, []);
  // A line or two name the visitor's state, once the page is up (site/where.ts). Only the pages for ads have one.
  // A Local-visits page already says "We're nearby" (Quick.tsx); a state's name beside it could read as meetings anywhere in that state.
  useEffect(() => { if (OPENING && !NEARBY) where(); }, []);
  const [last, setLast] = useState<ProjectId>(PROJECTS[0].id);
  // Opening a project adds one step to the history, so the Back button closes it instead of leaving the site.
  // The browser takes a moment to go back; a second tap on Close in that moment would leave the site.
  const leaving = useRef(0);
  const setOpen = useCallback((id: ProjectId | null) => {
    if (performance.now() - leaving.current < 1000 && leaving.current) return;
    const ours = history.state?.project === true, bare = location.pathname + location.search;
    if (id) history[ours || fromHash() ? 'replaceState' : 'pushState']({ project: ours || !fromHash() }, '', `#${id}`);
    else if (ours) { leaving.current = performance.now(); return history.back(); }
    else history.replaceState(null, '', bare);
    setOpenState(id);
  }, []);
  // From an open project to the form: close it, then go there. Closing puts the page back where it was, so the way to the form starts after that.
  const toForm = useRef(false);
  const start = useCallback(() => { toForm.current = true; setOpen(null); }, [setOpen]);
  useEffect(() => {
    if (open || !toForm.current) return;
    toForm.current = false;
    const t = setTimeout(() => { document.getElementById('start')?.scrollIntoView(); document.getElementById('idea')?.focus({ preventScroll: true }); }, 60);
    return () => clearTimeout(t);
  }, [open]);
  useEffect(() => {
    const sync = () => { leaving.current = 0; setOpenState(fromHash()); };
    addEventListener('popstate', sync);
    return () => removeEventListener('popstate', sync);
  }, []);
  useEffect(() => {
    // A link straight to a section: the browser goes there by itself when the page arrives drawn, and can't when it arrives empty.
    const id = location.hash.slice(1);
    if (id && !fromHash() && scrollY < 10) document.getElementById(id)?.scrollIntoView({ behavior: 'instant' as ScrollBehavior });
    // Focus moved by the page itself only shows its ring to people using a keyboard.
    const root = document.documentElement, key = () => { root.dataset.keys = ''; }, touch = () => { delete root.dataset.keys; };
    addEventListener('keydown', key); addEventListener('pointerdown', touch);
    return () => { removeEventListener('keydown', key); removeEventListener('pointerdown', touch); };
  }, []);
  const choose = useCallback((name: string) => { setPack(name); did(`pack:${name.toLowerCase().replace(/ /g, '-')}`); document.getElementById('start')?.scrollIntoView(); document.getElementById('idea')?.focus({ preventScroll: true }); }, []);
  const about = <About id={last} setId={setLast} />, prices = <Prices open={setOpen} choose={choose} />;
  return (
    <>
      <Header />
      <main>
        <Stage open={open} setOpen={setOpen} from={from} onLook={look} onStart={start} />
        {/* Ads lead to people who want an offer: prices and how it works come first there. */}
        {OPENING ? <>{prices}<How />{about}</> : <><Later C={Inbox} />{about}<Proof open={setOpen} />{prices}</>}
        <Idea pack={pack} setPack={setPack} />
      </main>
      <Foot open={setOpen} />
      <Nudge busy={!!open} />
    </>
  );
}
