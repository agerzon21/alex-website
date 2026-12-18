import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { dollars, RUNS } from '../../site/pricing';
import Logo from '../../site/Logo';
import { hair, type Frame, type Hair, type Kind, type Style } from './hair';
import { CLOSE, clock, key, KIND_NAMES, lasts, long, OPEN, PEOPLE, person, plus, service, SERVICES, short, soonest, weekday, type Book, type Service, type Visit } from './data';
import { Head } from './Heads';
import Booking, { blank, Kinds, STEPS, type Draft, type Step } from './Booking';
import Owner from './Owner';

export type View = 'home' | Step | 'done' | 'owner';
const VIEWS: string[] = [...STEPS, 'done', 'owner'], useFirst = typeof window === 'undefined' ? useEffect : useLayoutEffect;
/** Everything stays in this tab of this browser. Nothing is ever sent. */
const KEEP = 'curlew', load = (): { draft: Draft; kind?: Kind | null; mine: Visit | null; shut: string[] } | null => { try { return JSON.parse(sessionStorage.getItem(KEEP) ?? 'null'); } catch { return null; } };
/** The way to the real form. Somebody who came through an ad goes back to the page for ads, with the campaign in the address; the visit is kept by the browser tab. */
const form = () => { const q = location.search, ad = /[?&](utm_|gclid|gbraid|wbraid)/.test(q) || document.referrer.startsWith(`${location.origin}/build`); return `${ad ? '/build' : '/'}${q}#start`; };
export const Arrow = () => <svg className="arrow" viewBox="0 0 24 24" aria-hidden><path d="M3 12h17M13 5l7 7-7 7" /></svg>;

/** Where the hair leaves room for the page. `h` is the height of the canvas: unlike the window's, it stays the same while a phone hides its address bar. */
function place(view: View, h: number): [Frame, Frame?] {
  const w = innerWidth, phone = w < 700, home = view === 'home';
  if (view === 'owner') return [{ half: w / 2 + 120, top: -420, arch: 300, end: h * 0.5 }];
  if (phone) { const lock = Math.min(46, w * 0.112); return home ? [{ half: w / 2 - lock, top: Math.min(104, h * (h < 620 ? 0.112 : 0.13)), arch: Math.min(290, h * 0.34), end: h - 60 }] : [{ half: w / 2 - lock, top: 56, arch: 110, end: Math.min(258, 172 + w * 0.22) }, { half: w / 2 - 12, top: 34, arch: 46, end: 70 }]; }
  const half = Math.min(w / 2 - 78, Math.max(w * 0.285, 310), 660);
  return [home ? { half, top: h * 0.17 - 12, arch: h * 0.42, end: h } : { half: Math.min(half, 470), top: 64, arch: h * 0.36, end: h }];
}

export default function App() {
  const [view, setView] = useState<View>('home'), [draft, setDraft] = useState<Draft>(blank), [mine, setMine] = useState<Visit | null>(null), [shut, setShut] = useState<string[]>([]), [kind, setKind] = useState<Kind | null>(null);
  // The clock only runs in the browser: the page arrives drawn without it.
  const [now, setNow] = useState<{ today: string; minute: number } | null>(null), [peek, setPeek] = useState<Style | null>(null), [to, setTo] = useState('/#start');
  const canvas = useRef<HTMLCanvasElement>(null), head = useRef<Hair | null>(null), main = useRef<HTMLElement>(null), moved = useRef(false), seen = useRef<View>('home');
  const book: Book | null = useMemo(() => now && { ...now, mine, shut }, [now, mine, shut]);

  useFirst(() => {
    const d = new Date(), today = key(d), kept = load();
    setNow({ today, minute: d.getHours() * 60 + d.getMinutes() }); setTo(form());
    const mine = kept?.mine && kept.mine.date >= today ? kept.mine : null, draft = kept && (!kept.draft.date || kept.draft.date >= today) ? kept.draft : blank;
    if (kept) { setDraft(draft); setMine(mine); setShut(kept.shut); setKind(kept.kind ?? null); }
    const sync = () => setView(allowed(location.hash.slice(1), load()?.draft ?? blank, load()?.mine ?? null));
    const first = allowed(location.hash.slice(1), draft, mine);
    setView(first);
    addEventListener('popstate', sync);
    return () => removeEventListener('popstate', sync);
  }, []);
  useEffect(() => { if (now) try { sessionStorage.setItem(KEEP, JSON.stringify({ draft, kind, mine, shut })); } catch { /* storage is off */ } }, [now, draft, kind, mine, shut]);

  const go = useCallback((v: View, swap = false) => {
    history[swap ? 'replaceState' : 'pushState'](null, '', `${location.pathname}${location.search}${v === 'home' ? '' : `#${v}`}`);
    setView(v); moved.current = true;
  }, []);
  /** Starts a booking with what was tapped, at the first thing that is still open. */
  const start = (d: Partial<Draft> = {}) => { const next = { ...blank, ...d }; setDraft(next); setPeek(null); go(!next.what ? 'what' : !next.who ? 'who' : !next.date ? 'when' : 'you'); };

  // The hair follows along.
  useEffect(() => { if (!canvas.current) return; const h = hair(canvas.current, matchMedia('(prefers-reduced-motion: reduce)').matches); head.current = h; return () => { h.stop(); head.current = null; }; }, []);
  const doing = view === 'home' ? null : mine && (view === 'done' || view === 'owner') ? { what: mine.what, shade: mine.shade ?? null, kind: mine.kind ?? null } : { ...draft, kind }, own = doing ? doing.kind : kind, style: Style = peek ?? (view === 'owner' ? 'tied' : doing?.what ?? 'long');
  useEffect(() => { const set = () => head.current?.face(...place(view, canvas.current?.clientHeight || innerHeight)); set(); addEventListener('resize', set); return () => removeEventListener('resize', set); }, [view]);
  useEffect(() => { head.current?.style(style, own); }, [style, own]);
  useEffect(() => { head.current?.shade((doing?.what === 'color' && doing.shade) || 'ginger'); }, [doing?.what, doing?.shade]);

  // A new screen starts at its top, and a screen reader hears its heading.
  useEffect(() => {
    document.title = view === 'owner' ? 'Curlew, what the owner sees. An example by gerz.dev' : 'Curlew, a hair salon. An example by gerz.dev';
    if (seen.current === view) return;
    seen.current = view; scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior }); main.current?.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
    if (view === 'done') head.current?.toss();
  }, [view]);

  const made = (v: Visit) => { setMine(v); setDraft(blank); go('done', true); };
  return (
    <>
      <aside className="slim" aria-label="About this example"><p><b>An example by gerz.dev.</b> This salon doesn't exist.</p><a href={to}>Start your own</a></aside>
      <div className={`world at-${view === 'home' || view === 'owner' ? view : 'book'}`}>
        <div className="hair" aria-hidden><canvas ref={canvas} /></div>
        <main ref={main}>
          {view === 'home' ? <Home book={book} start={start} peek={setPeek} kind={kind} setKind={setKind} />
            : !book ? null
            : view === 'owner' ? <Owner book={book} setMine={setMine} setShut={setShut} go={go} />
            : view === 'done' && mine ? <Done v={mine} go={go} cancel={() => { setMine(null); go('home'); }} />
            : <Booking key="booking" step={view as Step} draft={draft} set={(d) => setDraft((o) => ({ ...o, ...d }))} kind={kind} setKind={setKind} book={book} go={go} made={made} />}
        </main>
      </div>
      {view === 'home' ? <Foot to={to} go={go} /> : (view === 'done' || view === 'owner') && <footer className="ours small"><div><Mark /><p>This salon is an example. <a href={to}>Start your own</a></p></div></footer>}
    </>
  );
}
/** Which screen an address may show: nobody can jump ahead of what they have chosen. */
function allowed(h: string, d: Draft, mine: Visit | null): View {
  if (!VIEWS.includes(h)) return 'home';
  if (h === 'owner') return 'owner';
  if (h === 'done') return mine ? 'done' : 'home';
  const open: readonly Step[] = !d.what ? ['what'] : !d.who ? ['what', 'who'] : !d.date ? ['what', 'who', 'when'] : !d.name.trim() ? ['what', 'who', 'when', 'you'] : STEPS;
  return open.includes(h as Step) ? h as Step : open[open.length - 1];
}

const when = (b: Book, date: string) => date === b.today ? 'today' : date === plus(b.today, 1) ? 'tomorrow' : date < plus(b.today, 7) ? weekday(date) : short(date);
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
function Home({ book, start, peek, kind, setKind }: { book: Book | null; start: (d?: Partial<Draft>) => void; peek: (s: Style | null) => void; kind: Kind | null; setKind: (k: Kind | null) => void }) {
  const next = useMemo(() => book && soonest('any', 'cut', book), [book]);
  const show = (s: Service) => ({ onPointerEnter: (e: React.PointerEvent) => { if (e.pointerType === 'mouse') peek(s.id); }, onPointerLeave: () => peek(null), onFocus: (e: React.FocusEvent) => { if (e.currentTarget.matches(':focus-visible')) peek(s.id); }, onBlur: () => peek(null) });
  return (
    <>
      <section className="hero">
        <p className="mark">curlew</p>
        <h1 tabIndex={-1}>Big hair. <span>Small talk optional.</span></h1>
        <p className="lead">Cuts, color and curls. Pick a quiet chair, or tell us everything.</p>
        <Kinds kind={kind} set={setKind} />
        <button className="go" onClick={() => start()}>Book a chair<Arrow /></button>
        <p className="soon">{book && next && <button onClick={() => start({ what: 'cut', who: next.who, date: next.date, at: next.at })}>Next free cut: <b>{when(book, next.date)}, {clock(next.at)}</b></button>}</p>
      </section>
      <section aria-labelledby="menu">
        <h2 id="menu">What'll it be?</h2>
        <ul className="menu">{SERVICES.map((s) => <li key={s.id}><button onClick={() => start({ what: s.id })} {...show(s)}><b>{s.name}</b><em>{dollars(s.price)}</em><span>{s.line}</span><small>{lasts(s.minutes)}</small></button></li>)}</ul>
      </section>
      <section aria-labelledby="who">
        <h2 id="who">Whose hands?</h2>
        <ul className="team">{PEOPLE.map((p) => <li key={p.id}><button onClick={() => start({ who: p.id })}><Head who={p.id} /><b>{p.name}</b><span>{p.line}</span></button></li>)}</ul>
      </section>
      <section className="know" aria-labelledby="know">
        <h2 id="know">Good to know</h2>
        <dl>
          <div><dt>The quiet chair</dt><dd>Say so when you book. We hand you a magazine and mean it.</dd></div>
          <div><dt>The deposit</dt><dd>It holds your chair and comes off the bill. Cancel a day ahead and you get it back.</dd></div>
          <div><dt>Running late</dt><dd>Ten minutes is hair. Twenty is somebody else's turn.</dd></div>
          <div><dt>Open</dt><dd>Tuesday to Saturday, {clock(OPEN)} to {clock(CLOSE)}. Somewhere between the bakery and the bike shop.</dd></div>
        </dl>
        <button className="go" onClick={() => start()}>Book a chair<Arrow /></button>
      </section>
    </>
  );
}

function Done({ v, go, cancel }: { v: Visit; go: (v: View) => void; cancel: () => void }) {
  const s = service(v.what);
  return (
    <section className="done">
      <h1 tabIndex={-1}>See you {DAYS[new Date(`${v.date}T12:00`).getDay()]}, <span>{v.name}.</span></h1>
      <div className="card">
        <p className="mark">curlew</p>
        <dl>
          <div><dt>What</dt><dd>{v.shade ? `${s.name}, ${v.shade}` : s.name}</dd></div>
          <div><dt>With</dt><dd>{person(v.who).name}</dd></div>
          {v.kind && <div className="wide"><dt>Your hair</dt><dd>{KIND_NAMES.find(([k]) => k === v.kind)![1]}, and {person(v.who).name} knows</dd></div>}
          <div className="wide"><dt>When</dt><dd>{long(v.date)}<br />{clock(v.at)} to {clock(v.at + s.minutes)}</dd></div>
          <div><dt>Deposit</dt><dd>{dollars(s.deposit)} paid</dd></div>
          <div><dt>At the salon</dt><dd>{dollars(s.price - s.deposit)}</dd></div>
        </dl>
      </div>
      <p>{v.chair === 'quiet' ? 'Quiet chair, noted. ' : v.chair === 'chatty' ? 'Come with stories. ' : ''}We'll email you a reminder the evening before.</p>
      <button className="go" onClick={() => go('owner')}>See what the owner sees<Arrow /></button>
      <p className="two"><button className="txt" onClick={() => go('home')}>Back to the salon</button><button className="txt" onClick={cancel}>Cancel this booking</button></p>
    </section>
  );
}

/** The real name, with its cursor. It leads to the home page, or for somebody from an ad back to the page for ads. */
const Mark = () => { const [to, setTo] = useState('/'); useEffect(() => setTo(form().replace('#start', '')), []); return <a className="gerz" href={to} aria-label="gerz.dev, the maker of this example"><Logo /></a>; };
/** Here the example steps aside, and gerz.dev speaks. */
const Foot = ({ to, go }: { to: string; go: (v: View) => void }) => (
  <footer className="ours">
    <div>
      <h2>Do you run a salon?</h2>
      <p>Curlew is made up, but the booking works. Pick a time, then look at the same day from behind the counter.</p>
      <p>This is the {dollars(RUNS.from)} kind of website: it takes bookings and payments, and emails the reminders. You get one fixed price before we start.</p>
      <p className="two"><a className="go" href={to}>Start your own<Arrow /></a><button className="go line" onClick={() => go('owner')}>See what the owner sees</button></p>
      <Mark />
      <small>Drawn and built by gerz.dev as an example. No real salon, people, bookings or payments. What you type stays in this browser tab.</small>
    </div>
  </footer>
);
