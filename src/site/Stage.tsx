import { Arrow } from './Arrow';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent, type TouchEvent } from 'react';
import { PROJECTS, type ProjectId } from './projects';
import { inQuiet, isPhone, PHONE, sizeOf, strips, whileScrolling, type Pointer, type Show } from './loop';
import { FEATURES } from './features';
import { SCENES } from './scenes';
import Panel from './Panel';
import { AD, ADS, FIRST_PART, OPENING } from './ads';
import Book from './Book';
import { WHATSAPP } from '../shared/contact';
import { Ways } from './Ways';
import Quick from './Quick';
import { Fan, Tiles } from './Film';
import { SLIDES } from './Slides';
import { HEADLINE } from './copy';
import { useStopped } from './still';

const Booked = SLIDES.pay;
/** To the made-up salon with its working booking. The campaign goes along in the address. */
const Try = () => { const [q, setQ] = useState(''); useEffect(() => setQ(location.search), []); return <a className="try" href={`/examples/salon${q}`}>Try a booking site<svg viewBox="0 0 24 24" aria-hidden><path d="M4 12h15M13 6l6 6-6 6" /></svg></a>; };
/** One sentence on each line. iPhones before iOS 16.4 can't look back in a pattern, (?<=...), and stop the whole script over it. */
const lines = (OPENING?.line ?? HEADLINE).match(/\S.*?([.?!](?= |$)|$)/g)!;

/** On a phone a finger holds something in these worlds: the frame on Vero's photo, the hole in the smoke. It moves only that, and the page stays where it is until the finger is lifted. */
const HOLDS: ProjectId[] = ['vero', 'wellinhaled'];

interface Props { open: ProjectId | null; setOpen: (id: ProjectId | null) => void; from?: ProjectId; onLook: (id: ProjectId) => void; /** Closes the project and goes to the form. */ onStart: () => void }

export default function Stage({ open, setOpen, from, onLook, onStart }: Props) {
  const stage = useRef<HTMLElement>(null), close = useRef<HTMLButtonElement>(null), dwell = useRef(0);
  const intent = useRef({ id: null as ProjectId | null, timer: 0 }), still = useRef<{ x: number; y: number } | null>(null), mouse = useRef({ x: 0, y: 0, cx: 0, cy: 0 }), since = useRef(0), touch = useRef<{ x: number; y: number } | null>(null);
  const pointers = useRef(PROJECTS.map(() => ({ current: { x: 0.5, y: 0.5, on: false } as Pointer })));
  const [active, setActive] = useState<ProjectId | null>(null), [deep, setDeep] = useState(false), [seen, setSeen] = useState<Set<string>>(() => new Set()), [looked, setLooked] = useState(false), [mid, setMid] = useState<ProjectId | null>(null), [tab, setTab] = useState(0), [keyed, setKeyed] = useState(false);
  /** The part of a big project on show, shared by its devices, the list in the details and the tour. Both begin with their best moment. */
  const [parts, setParts] = useState<Partial<Record<ProjectId, number>>>({ spysocial: 1, vero: FIRST_PART }), [held, hold] = useState(false), [ask, setAsk] = useState<{ n: number } | null>(null);
  const stopped = useStopped(seen.size > 0, `${[...seen]} ${active} ${mid} ${parts[active ?? mid ?? 'vero']}`) && !open;
  const gos = useRef(Object.fromEntries(PROJECTS.map((p) => [p.id, (n: number) => setParts((was) => was[p.id] === n ? was : { ...was, [p.id]: n })])) as Record<ProjectId, (n: number) => void>);

  const forget = () => { clearTimeout(intent.current.timer); intent.current.id = null; };
  const focus = useCallback((id: ProjectId | null, wait = 900) => {
    clearTimeout(dwell.current); forget();
    since.current = performance.now();
    setActive(id);
    // Resting on a project for a moment clears the dividers and the headline.
    if (wait) setDeep(false);
    if (id) dwell.current = window.setTimeout(() => setDeep(true), wait);
  }, []);
  /** The mouse is over a strip. Once a project is in focus, the next one waits for a short rest, so a fast move doesn't skip past it. */
  const hover = (id: ProjectId, e: PointerEvent) => {
    // On the page for ads a form stands above the strips. It must never slide away under somebody's hands, so there only a click opens a project.
    // On a phone's layout the headline stands above the strips too: a mouse there (a narrow window, Chrome's phone view) must not fade it away.
    if (e.pointerType === 'touch' || open || ADS || isPhone()) return;
    mouse.current = { x: e.screenX, y: e.screenY, cx: e.clientX, cy: e.clientY };
    if (id === active) { still.current = null; return forget(); }
    // An arrow key moves the strips under a resting mouse. Until the mouse clearly moves, it isn't pointing at another one.
    if (still.current) { if (Math.hypot(e.screenX - still.current.x, e.screenY - still.current.y) < 70) return; still.current = null; }
    if (!active) return focus(id);
    if (intent.current.id === id) return;
    forget();
    intent.current = { id, timer: window.setTimeout(() => focus(id), 260) };
  };
  /** One project to the left or right, around the ends. */
  const step = useCallback((by: number) => {
    const at = PROJECTS.findIndex((p) => p.id === (open ?? active)), to = PROJECTS[at < 0 ? (by > 0 ? 0 : PROJECTS.length - 1) : (at + by + PROJECTS.length) % PROJECTS.length].id;
    if (open) return setOpen(to);
    still.current = { ...mouse.current };
    focus(to, active ? 0 : 900);
    if (document.activeElement?.matches('.stage .hit')) document.getElementById(`open-${to}`)?.focus({ preventScroll: true });
  }, [open, active, setOpen, focus]);
  useEffect(() => { if (open ?? (deep && active)) onLook((open ?? active)!); }, [open, deep, active, onLook]);
  useEffect(() => () => { clearTimeout(dwell.current); forget(); }, []);
  useEffect(() => {
    // A window that becomes as narrow as a phone lets go of the project the mouse rested on, so the headline comes back.
    const phone = matchMedia(PHONE), narrow = () => { if (phone.matches) { still.current = null; focus(null); } };
    phone.addEventListener('change', narrow);
    return () => phone.removeEventListener('change', narrow);
  }, [focus]);
  useEffect(() => {
    // Phones skip the worlds that are off the screen (site.css). Laying each one out once in a quiet moment keeps the first scroll smooth.
    stage.current!.querySelectorAll<HTMLElement>('.world > div').forEach((w) => inQuiet(() => sizeOf(w)));
    // Only the worlds on screen run.
    const io = new IntersectionObserver((es) => { setLooked(true); setSeen((was) => { const now = new Set(was); es.forEach((e) => { const id = (e.target as HTMLElement).dataset.id!; if (e.isIntersecting) now.add(id); else now.delete(id); }); return now; }); }, { rootMargin: '40px' });
    stage.current!.querySelectorAll('.strip').forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    // Without a mouse, scrolling moves each world, and the one in the middle of the screen wakes up.
    const phone = matchMedia(`${PHONE}, (hover: none)`);
    if (open) return;
    let at: { top: number; height: number }[] = [];
    // Measured when the stage changes its size, not while scrolling: that would make the browser lay out the page in every frame.
    const measure = () => { at = [...stage.current!.querySelectorAll('.strip')].map((s) => { const r = s.getBoundingClientRect(); return { top: r.top + scrollY, height: r.height }; }); look(); };
    const look = () => {
      if (!phone.matches) return setMid(null);
      let best: ProjectId | null = null, gap = innerHeight * 0.36;
      at.forEach(({ top: from, height }, i) => {
        const top = from - scrollY, t = (innerHeight - top) / (innerHeight + height), d = Math.abs(top + height / 2 - innerHeight * 0.48);
        Object.assign(pointers.current[i].current, { x: 0.5 + 0.3 * Math.sin(t * 7 + i * 1.3), y: 0.3 + 0.42 * Math.max(0, Math.min(1, t)), on: top + height > 0 && top < innerHeight });
        if (d < gap) { gap = d; best = PROJECTS[i].id; }
      });
      setMid(isPhone() ? best : null);
    };
    const ro = new ResizeObserver(measure);
    ro.observe(stage.current!);
    const stop = whileScrolling(look); // The worlds follow softly (useTrail), so ten times a second looks the same.
    addEventListener('resize', measure);
    return () => { ro.disconnect(); stop(); removeEventListener('resize', measure); pointers.current.forEach((p) => { p.current.on = false; }); };
  }, [open]);
  useEffect(() => {
    // The details opened under a resting mouse: let the scene go back to its place beside them.
    if (!deep || !active) return;
    const t = setTimeout(() => { if (document.elementFromPoint(mouse.current.cx, mouse.current.cy)?.closest('.details')) pointers.current.forEach((p) => { p.current.on = false; }); }, 450);
    return () => clearTimeout(t);
  }, [deep, active]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || (!(open && e.key === 'Escape') && (e.target as Element).closest?.('input,textarea')) || (e.key !== 'Escape' && (e.target as Element).closest?.('[role=tab],.tour-row'))) return;
      if (!open && stage.current!.getBoundingClientRect().bottom < innerHeight * 0.4) return;
      if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && (open || !ADS)) { e.preventDefault(); setKeyed(true); step(e.key === 'ArrowRight' ? 1 : -1); }
      if (e.key === 'Escape') { if (open) setOpen(null); else if (active) { still.current = { ...mouse.current }; focus(null); } }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [open, active, setOpen, focus, step]);
  useEffect(() => {
    if (!open) return;
    close.current?.focus({ preventScroll: true });
    // The button that opened it comes back with the closing, so it is looked up afterwards.
    // Back to where they were, unless the focus has gone to the form by then: taking it from there would close an iPhone's keyboard again.
    return () => { focus(null); requestAnimationFrame(() => requestAnimationFrame(() => { if (!document.activeElement?.matches('input:not([type=range]), textarea')) document.getElementById(`open-${open}`)?.focus({ preventScroll: true }); })); };
  }, [open, focus]);
  useLayoutEffect(() => {
    if (!open) return;
    // The page behind an open project is out of reach, for the Tab key too.
    const rest = document.querySelectorAll<HTMLElement>('.nav, .intro, main > :not(.stage), .foot');
    // Out of sight as well, or the browser goes on painting what moves down there.
    const shut = () => { stage.current!.dataset.rest = ''; rest.forEach((e) => { e.inert = true; if (!e.matches('.nav, .intro')) e.style.visibility = 'hidden'; }); };
    // On a phone once the card has arrived: the browser goes through the whole page for this, which a slow one would feel in the movement.
    const late = isPhone() ? window.setTimeout(shut, 900) : shut();
    return () => { clearTimeout(late || undefined); delete stage.current?.dataset.rest; rest.forEach((e) => { e.inert = false; e.style.visibility = ''; }); };
  }, [open]);
  // Closing returns the visitor to the spot on the page they opened it from.
  const opened = !!open, back = useRef(0), tall = useRef(0);
  useEffect(() => {
    if (opened) return;
    const ro = new ResizeObserver(() => { tall.current = stage.current?.offsetHeight ?? 0; });
    ro.observe(stage.current!);
    return () => ro.disconnect();
  }, [opened]);
  useLayoutEffect(() => {
    if (!opened) return;
    const page = stage.current!.parentElement!;
    back.current = scrollY;
    // Fixed over the page, it leaves its room behind, so nothing below moves up and starts to load.
    page.style.paddingTop = `${tall.current}px`;
    // Zoomed in with two fingers, Safari can't move a locked page. So that one stays free, and the view goes to the corner with the X.
    const zoomed = (window.visualViewport?.scale ?? 1) > 1.01;
    if (!zoomed) document.documentElement.style.overflow = 'hidden';
    scrollTo({ top: zoomed ? 0 : back.current, left: zoomed ? innerWidth : 0, behavior: 'instant' as ScrollBehavior });
    return () => { document.documentElement.style.overflow = page.style.paddingTop = ''; scrollTo({ top: back.current, behavior: 'instant' as ScrollBehavior }); };
  }, [opened]);
  /** A click on a project that has only just come into focus was meant for the arrow, not for full screen. */
  const click = (id: ProjectId) => {
    if (!ADS && matchMedia('(hover: hover)').matches && !isPhone()) {
      if (id !== active) return focus(id, active ? 1 : 900);
      if (performance.now() - since.current < 600) return;
    }
    setOpen(id);
  };

  const move = (i: number) => (e: PointerEvent<HTMLElement>) => {
    hover(PROJECTS[i].id, e);
    if (e.pointerType === 'touch' && (!open || isPhone())) return; // Phones: finger() below.
    // Over the details the scene goes back to its resting place, so nothing hides behind them.
    if ((e.target as Element).closest('.details')) { pointers.current[i].current.on = false; return; }
    const r = e.currentTarget.querySelector('.world')!.getBoundingClientRect();
    Object.assign(pointers.current[i].current, { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, on: true });
  };
  /** On a phone the world fills the screen behind an opened project, and follows the finger, in most of them also while that same finger scrolls the page (not in HOLDS). Pointer events would stop there; touch events go on. */
  const finger = (i: number, e: TouchEvent<HTMLElement>) => {
    if (!open || !isPhone()) return;
    const q = pointers.current[i].current, t = e.touches[0];
    if (!t || (e.target as Element).closest('.details,.log-chart')) { q.on = false; return; }
    const world = e.currentTarget.querySelector<HTMLElement>('.world')!, r = (world.querySelector('.sky') ?? world).getBoundingClientRect();
    Object.assign(q, { x: (t.clientX - r.left) / r.width, y: (t.clientY - r.top) / r.height, on: true });
  };
  /** Tells the world how far the page has scrolled and what the card covers, so it can keep clear of its own name and skip what nobody sees. */
  const under = useCallback((strip: HTMLElement) => {
    const i = PROJECTS.findIndex((p) => p.id === strip.dataset.id), card = strip.querySelector<HTMLElement>('.details');
    if (!card || !isPhone()) return;
    // The room that a longer tab left behind goes as soon as nobody is looking at it.
    const keep = parseFloat(strip.style.getPropertyValue('--keep')) || 0, need = Math.max(0, strip.scrollTop + strip.clientHeight - strip.scrollHeight + keep);
    if (need < keep) strip.style.setProperty('--keep', `${need}px`);
    const top = card.offsetTop - strip.scrollTop, world = strip.querySelector<HTMLElement>('.world')!, sky = world.querySelector('.sky');
    Object.assign(pointers.current[i].current, { scroll: -world.getBoundingClientRect().top, card: [card.offsetLeft, top, card.offsetLeft + card.offsetWidth, top + card.offsetHeight], mid: sky ? [0.5 * world.offsetWidth / sky.clientWidth, 0.48 * world.offsetHeight / sky.clientHeight] : undefined });
    // Only while the card can be reached to scroll with, and not zoomed in, where one finger moves the view.
    world.toggleAttribute('data-held', HOLDS.includes(strip.dataset.id as ProjectId) && top < strip.clientHeight - 48 && (window.visualViewport?.scale ?? 1) < 1.01);
    stage.current!.toggleAttribute('data-under', top < (innerWidth > innerHeight ? 0 : 74) && strip.scrollTop > 4);
  }, []);
  useEffect(() => {
    const strip = open && stage.current!.querySelector<HTMLElement>('.strip.on');
    if (!strip) return;
    strip.scrollTop = 0; strip.style.removeProperty('--keep');
    // The bars of the browser and the space around the page take the world's color too.
    const root = document.documentElement, bar = document.querySelector('meta[name=theme-color]'), was = bar?.getAttribute('content') ?? '', sky = getComputedStyle(strip).getPropertyValue('--sky');
    if (isPhone() && sky) { root.style.background = sky; bar?.setAttribute('content', sky); }
    const ro = new ResizeObserver(() => under(strip)), q = pointers.current[PROJECTS.findIndex((p) => p.id === open)].current;
    ro.observe(strip); ro.observe(strip.querySelector('.details')!);
    return () => { root.style.background = ''; bar?.setAttribute('content', was); ro.disconnect(); q.scroll = 0; q.card = q.mid = undefined; q.on = false; };
  }, [open, under]);
  useEffect(() => {
    const strip = open && HOLDS.includes(open) && stage.current!.querySelector<HTMLElement>('.strip.on'), world = strip && strip.querySelector<HTMLElement>('.world');
    if (!world) return;
    // Decided when the finger comes down. React listens passively and can't stop the scrolling, and touch-action alone isn't enough on every iPhone.
    let at: { x: number; y: number; t: number; far: boolean; held: boolean } | null = null;
    const start = (e: globalThis.TouchEvent) => { const t = e.touches[0]; at = e.touches.length === 1 && world.hasAttribute('data-held') ? { x: t.clientX, y: t.clientY, t: e.timeStamp, far: false, held: false } : null; };
    const drag = (e: globalThis.TouchEvent) => {
      if (!at || e.touches.length > 1) return;
      at.far ||= Math.hypot(e.touches[0].clientX - at.x, e.touches[0].clientY - at.y) > 10;
      if (e.cancelable) { e.preventDefault(); at.held = true; }
    };
    // A tap that trembles a little would be lost with the scrolling, so it is passed on.
    const end = (e: globalThis.TouchEvent) => { const a = at; at = null; if (a?.held && !a.far && e.timeStamp - a.t < 600 && e.cancelable) { e.preventDefault(); e.target!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); } };
    // Android answers a long press on a photo with a menu, which would end the dragging.
    const menu = (e: Event) => { if (at) e.preventDefault(); }, cancel = () => { at = null; }, zoom = () => under(strip), view = window.visualViewport;
    world.addEventListener('touchstart', start, { passive: true }); world.addEventListener('touchmove', drag, { passive: false }); world.addEventListener('touchend', end); world.addEventListener('touchcancel', cancel); world.addEventListener('contextmenu', menu); view?.addEventListener('resize', zoom);
    return () => { world.removeEventListener('touchstart', start); world.removeEventListener('touchmove', drag); world.removeEventListener('touchend', end); world.removeEventListener('touchcancel', cancel); world.removeEventListener('contextmenu', menu); view?.removeEventListener('resize', zoom); world.removeAttribute('data-held'); };
  }, [open, under]);
  useEffect(() => { setTab(0); hold(false); setAsk(null); }, [open, active]);
  // On a phone the card is as tall as its open tab. After a longer one the page keeps its length for a while, so the tabs stay under the finger.
  const stay = useRef<number | null>(null);
  useLayoutEffect(() => {
    const strip = stage.current!.querySelector<HTMLElement>('.strip.on'), y = stay.current; stay.current = null;
    if (!strip || y === null) return;
    strip.style.setProperty('--keep', '0px');
    strip.style.setProperty('--keep', `${Math.max(0, y + strip.clientHeight - strip.scrollHeight)}px`); strip.scrollTop = y;
  }, [tab]);
  // The same object until something in it changes, so scrolling from one world to the next only draws those two again.
  const shows = useMemo(() => Object.fromEntries(PROJECTS.filter((p) => FEATURES[p.id]).map((p) => [p.id, { at: parts[p.id] ?? 0, go: gos.current[p.id], held, hold, ask }])) as Partial<Record<ProjectId, Show>>, [parts, held, ask]);
  const turn = (i: number) => { const s = open && isPhone() ? stage.current!.querySelector<HTMLElement>('.strip.on') : null; stay.current = s && s.scrollTop; setTab(i); if (i === 1 && shown && FEATURES[shown]) { setAsk(null); hold(false); if (open) gos.current[shown](0); } };
  /** The big projects first lead on to all their parts. */
  const more = !!open && !!FEATURES[open] && tab !== 1;
  const shown = open ?? active, at = PROJECTS.findIndex((p) => p.id === shown), next = open && PROJECTS.length > 1 && PROJECTS[(PROJECTS.findIndex((p) => p.id === open) + 1) % PROJECTS.length];

  const place = strips(PROJECTS.map((p) => shown ? (p.id === shown ? 1 : 0) : p.weight), !!shown && !open);
  // What has scrolled under the Close button on a phone belongs to the project before.
  useEffect(() => { stage.current!.removeAttribute('data-under'); }, [open]);

  return (
    <section ref={stage} id="work" data-ad={AD ?? undefined} className={`stage${ADS ? ' for-ads' : ''}${shown ? ' has-active' : ''}${deep || open ? ' is-deep' : ''}${open ? ' is-open' : ''}`} {...(open && { role: 'dialog', 'aria-modal': true, 'aria-label': PROJECTS[at].name })}>
      <header className="intro">
        <h1 className={lines.length === 2 ? 'two-lines' : ''}>{lines.map((l) => <span key={l}>{l} </span>)}</h1>
        {OPENING ? <div className="offer"><p>{OPENING.offer}</p>{OPENING.small && <small>{OPENING.small}</small>}</div> : from && <p>{`You came from ${PROJECTS.find((p) => p.id === from)!.name}. I made it, and these too.`}</p>}
        {OPENING && <div className="quick">{AD === 'film' && <Fan />}<div className={AD === 'film' ? 'blank' : undefined}><noscript><p className="no-js">The form needs JavaScript. {AD === 'film' ? 'Write to us instead, we' : 'Write to me instead, I'} answer within 24 hours: <a href="mailto:alex@gerz.dev">alex@gerz.dev</a></p></noscript><Quick example={OPENING.example} small={OPENING.after ?? 'I answer within 24 hours.'} />{WHATSAPP && <div className="direct" role="group" aria-label="Or WhatsApp or call"><Ways only={['whatsapp', 'call']} /></div>}{AD === 'Booking-sites' && <Try />}</div></div>}
      </header>
      {/* Before the strips, so the Tab key goes from Close on into the project. */}
      {open && <button className="cta see-all" onClick={() => more ? turn(1) : onStart()}>{more ? 'Everything it does' : ADS ? <Book /> : 'Tell me your idea'}<Arrow /></button>}
      {open && <button ref={close} className="close" onClick={() => setOpen(null)} aria-label="Close"><span>Close</span><svg viewBox="0 0 24 24" aria-hidden><path d="m6 6 12 12M18 6 6 18" /></svg></button>}
      {open && <i className="veil" aria-hidden />}
      {open && <p className="sr" role="status">{PROJECTS[at].name}</p>}
      <div id="pieces" className="strips" style={place.row} onPointerLeave={(e) => { if (e.pointerType !== 'touch' && !open) { still.current = null; focus(null); } }}>
        {AD === 'Booking-sites' && <a className="booked" href="#pricing" aria-label="A calendar, a card, and a finished booking: Friday at 11, booked and paid. See the prices"><Booked /></a>}
        {PROJECTS.map((p, i) => {
          const Scene = SCENES[p.id], on = shown === p.id, panel = on && (deep || !!open);
          return (
            <article key={p.id} data-id={p.id} className={`strip${on ? ' on' : at >= 0 && Math.abs(i - at) === 1 ? ' near' : ''}`} style={{ '--w': p.weight, '--c': p.color, ...place.one(i) } as React.CSSProperties}
              onScroll={(e) => { if (open && e.target === e.currentTarget) under(e.currentTarget); }}
              onPointerEnter={(e) => hover(p.id, e)}
              onBlur={(e) => { if (!open && e.relatedTarget && !stage.current!.contains(e.relatedTarget)) focus(null); }}
              onPointerMove={move(i)} onPointerLeave={() => { pointers.current[i].current.on = false; }}
              onTouchMove={(e) => finger(i, e)} onTouchCancel={(e) => finger(i, e)}
              onTouchStart={(e) => { finger(i, e); const t = e.target as Element; touch.current = open && t.closest('.details') && !t.closest('.tour') ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; }}
              onTouchEnd={(e) => { finger(i, e); const a = touch.current, b = e.changedTouches[0]; touch.current = null; if (a && Math.abs(b.clientX - a.x) > 60 && Math.abs(b.clientY - a.y) < 50) step(b.clientX < a.x ? 1 : -1); }}>
              <div className={`world${on ? ' aside' : mid === p.id && !open ? '' : ' calm'}${panel ? ' panel-on' : ''}${stopped || (looked && !seen.has(p.id)) ? ' still' : ''}`} onClick={(e) => { if (!open && !(e.target as Element).closest('.log,.words-on button')) click(p.id); }}><Scene pointer={pointers.current[i]} active={on || (mid === p.id && !open)} panel={on} open={open === p.id} running={seen.has(p.id) && (!shown || on) && !stopped} tour={open === p.id && tab === 1} demo={(panel && !open && tab === 1) || (ADS && !open)} show={shows[p.id]} /></div>
              <span className="name" aria-hidden><b>{p.name}</b></span>
              <span className="side" aria-hidden>{p.name}</span>
              <svg className="arrow" viewBox="0 0 48 48" aria-hidden><path d={i < at ? 'M28 13 17 24l11 11' : 'm20 13 11 11-11 11'} /></svg>
              {!open && <button data-deep={panel} id={`open-${p.id}`} className="hit" aria-label={ADS ? `See what it does: ${p.name}` : `Open ${p.name}`} onFocus={(e) => { if (!ADS && !isPhone() && e.currentTarget.matches(':focus-visible')) focus(p.id); }} onClick={() => click(p.id)}><span className="wide">{ADS ? 'See what it does' : 'Full screen'}<Arrow /></span><span className="tap">Open<Arrow /></span></button>}
              {panel && <Panel project={p} tab={tab} setTab={turn} part={parts[p.id] ?? 0} held={held} pick={(n) => { gos.current[p.id](n); hold(true); setAsk({ n }); }} next={next || null} full={!!open} onClose={() => setOpen(null)} onNext={() => next && setOpen(next.id)} onFull={() => setOpen(p.id)} onStart={onStart} />}
            </article>
          );
        })}
        {AD === 'film' && <Tiles />}
      </div>
      {deep && !open && !keyed && <p className="keys" aria-hidden><kbd>←</kbd><kbd>→</kbd><span> switch projects</span></p>}
    </section>
  );
}
