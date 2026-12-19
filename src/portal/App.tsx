import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { PortalHome } from '../shared/platform';
import Logo from '../site/Logo';
import { READ_ONLY } from '../shared/platform';
import { ApiError, AS, call, forget, onSignedOut, recall, remember, typed } from './api';
import { newMessages, newNotes, thing, turns } from './logic';
import { compare, pickUp, unsent } from './outbox';
import { Ctx, Go, Icon, uploading, type IconName, type Portal } from './ui';
import Access from './Access';
import SendLogin from './SendLogin';
import Agreement from './Agreement';
import CareTermsPage from './CareTerms';
import CheckIn from './CheckIn';
import Change from './Change';
import Changes from './Changes';
import Help from './Help';
import Home from './Home';
import Messages from './Messages';
import More from './More';
import Offer from './Offer';
import { Paid, PlanStarted } from './Pay';
import Payments from './Payments';
import SignIn from './SignIn';
import Yours from './Yours';
import { deviceId, pushPage, quiet, stayOn, STANDALONE } from './push';

const SignedHere = lazy(() => import('./Signed'));

/** '#changes/12' is the page 'changes' with 12. '#changes/12/change' opens it with "I'd like a change" written out. */
/** '#checkin/12/go': straight to its first question, from "Next" after another check-in's Send. */
/** A project with something open for them: a payment, or a step that is theirs. With nothing chosen yet, the portal opens on the first such project, not on the newest. */
const waits = (x: PortalHome['projects'][number]) => x.payments.some((y) => !y.paid_on && !y.confirming && !!y.due_on) || (x.phase !== 'paused' && x.phase !== 'ended' && x.steps.some((s) => s.who === 'client' && !s.done_at));
const where = () => { const [page, id, more] = location.hash.slice(1).split('/'); return { page: page || 'home', id: Number(id) || 0, ask: more === 'change', go: more === 'go' }; };
/** How long Undo stays. With a finger, the mouse or the focus on it, it stays longer, but not forever: somebody may have walked away from the screen. */
const WAIT = 20_000, HELD = 120_000;

export default function App() {
  const [home, setHome] = useState<PortalHome | null>(null), [err, setErr] = useState(''), [out, setOut] = useState<'' | 'new' | 'expired'>('');
  const [chosen, setChosen] = useState(Number(recall('project')) || 0), [at, setAt] = useState(where);
  const [toast, setToast] = useState<Told | null>(null);
  const homeRef = useRef(home); homeRef.current = home;
  // Changes that can still be taken back. They are laid over whatever the server says until they are saved: when their Undo goes, for whatever reason.
  const waiting = useRef<{ key: number; path: string; body: unknown; show: (h: PortalHome) => PortalHome; saving?: Promise<void>; last?: boolean }[]>([]), [, redraw] = useState(0);

  const reload = useCallback(async () => {
    try { const h = await call<PortalHome>('home'), last = recall('known'); if (/@/.test(last) && last !== h.me.email) forget(); /* Somebody else signed in on this device. */ setHome(h); compare(h); setErr(''); setOut(''); remember('known', h.me.email); } catch (e) { if ((e as ApiError).status !== 401 || AS) setErr((e as ApiError).message); }
  }, []);
  useEffect(() => {
    onSignedOut(() => { setErr(''); setOut(homeRef.current || recall('known') ? 'expired' : 'new'); }); reload();
    // Safari forgets within a week that somebody was here, but not that they are signed in. So the sign-in page waits a moment for the answer.
    const t = setTimeout(() => { if (!AS && !homeRef.current && !recall('known')) setOut('new'); }, 1500); return () => clearTimeout(t);
  }, [reload]);
  useEffect(() => {
    // Going back, with the browser's button or ours, leads to the place they left. A page opened anew starts at its top.
    const spots: Record<string, number> = {}; let here = location.hash, back = false;
    const mark = () => { if (location.hash === here) spots[here] = scrollY; }, click = (e: Event) => { back = !!(e.target as Element).closest?.('a.back'); };
    const go = () => {
      const old = back || !!history.state?.seen, to = old ? spots[location.hash] ?? 0 : 0; here = location.hash; back = false; history.replaceState({ seen: true }, '');
      document.documentElement.dataset.moved = '1'; scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior }); flushSync(() => setAt(where())); if (to) scrollTo({ top: to, behavior: 'instant' as ScrollBehavior });
    };
    history.scrollRestoration = 'manual'; history.replaceState({ seen: true }, '');
    addEventListener('hashchange', go); addEventListener('scroll', mark, { passive: true }); addEventListener('click', click, true);
    return () => { removeEventListener('hashchange', go); removeEventListener('scroll', mark); removeEventListener('click', click, true); };
  }, []);
  const say = useCallback((text: string, bad?: boolean) => setToast({ key: Date.now() + Math.random(), text, bad }), []);
  const signedIn = !!home && !out;
  useEffect(() => {
    if (!signedIn) return;
    if (!AS && location.pathname !== '/portal') history.replaceState({ seen: true }, '', `/portal${location.hash}`);
    pickUp(homeRef.current!, { reload, say });
    pushPage().then(stayOn).catch(() => {}); // A browser that changed its push address tells the server, without asking anything.
    // Back from Stripe's page: what was done there arrives a moment later.
    const left = Number(recall('left')), soon = Date.now() - left < 36e5 ? [1500, 5000, 12_000].map((ms) => setTimeout(reload, ms)) : []; remember('left', '');
    // News shows up by itself: when somebody comes back to the page, and every minute while they look at it.
    const look = () => { if (!document.hidden) reload(); }, t = setInterval(look, 60_000);
    document.addEventListener('visibilitychange', look);
    return () => { clearInterval(t); soon.forEach(clearTimeout); document.removeEventListener('visibilitychange', look); };
  }, [signedIn, reload, say]);

  const save = useCallback((key: number, last = false): Promise<void> => {
    const w = waiting.current.find((x) => x.key === key); if (!w) return Promise.resolve();
    if (w.saving && (w.last || !last)) return w.saving; // Once is enough, unless the page closes over it.
    w.last = last;
    return (w.saving = (async () => { try { await call(w.path, w.body, last); await reload(); } catch (e) { if ((e as ApiError).status !== 401) say(`That wasn't saved. ${(e as ApiError).message}`, true); } finally { waiting.current = waiting.current.filter((x) => x.key !== key); redraw((n) => n + 1); } })());
  }, [reload, say]);
  const later = useCallback<Portal['later']>((o) => {
    if (AS) { setToast({ key: Date.now() + Math.random(), text: READ_ONLY, bad: true }); return; } // Alex looking from the admin: nothing is saved, so nothing shows as done.
    const key = Date.now() + Math.random();
    waiting.current.push({ key, path: o.path, body: o.body, show: o.show });
    setToast({ key, text: o.text, undo: () => { waiting.current = waiting.current.filter((x) => x.key !== key); setToast(null); } });
  }, []);
  // The next thing they do, or the end of its time, takes the old Undo away.
  useEffect(() => { if (toast?.undo) return () => void save(toast.key); }, [toast, save]);
  const settle = useCallback(async () => { setToast((t) => (t?.undo ? null : t)); await Promise.all(waiting.current.map((w) => save(w.key))); }, [save]);
  // Leaving the page, also for another app: a phone may never come back to it.
  useEffect(() => {
    const flush = () => { waiting.current.forEach((w) => save(w.key, true)); setToast((t) => (t?.undo ? null : t)); }, hide = () => { if (document.hidden) flush(); };
    addEventListener('pagehide', flush); document.addEventListener('visibilitychange', hide); return () => { removeEventListener('pagehide', flush); document.removeEventListener('visibilitychange', hide); };
  }, [save]);

  const seen = home && waiting.current.reduce((h, w) => w.show(h), home), project = seen?.projects.find((p) => p.id === chosen) ?? seen?.projects.find(waits) ?? seen?.projects[0] ?? null;
  const pick = useCallback((id: number) => { setChosen(id); remember('project', String(id)); }, []);
  const sure = useRef(0);
  const signOut = useCallback(async () => {
    // Nothing of theirs stays on the device afterwards, so whatever isn't out yet would be gone. They hear it once.
    if (AS) return say(READ_ONLY, true);
    const open = uploading() ? 'Your files are still on their way.' : unsent() ? "A message of yours isn't sent yet." : typed() ? "Something you typed isn't sent yet." : '';
    if (open && Date.now() - sure.current > 60_000) { sure.current = Date.now(); return say(`${open} Press Sign out again if you don't need it.`, true); }
    await settle();
    // Notifications stop on this device too, as the device may be shared: here, and on the server as the session ends (client-push.ts).
    try { await call('sign-out', { device: deviceId() }); } catch (e) { if ((e as ApiError).status !== 401) return say((e as ApiError).message, true); }
    await quiet();
    // The app on the Home Screen stays at its own address, so it never leaves its frame.
    forget(); setHome(null); setOut('new'); setToast(null); history.replaceState(null, '', STANDALONE ? '/portal' : '/login'); setAt(where()); scrollTo(0, 0);
  }, [settle, say]);
  const portal = useMemo<Portal | null>(() => seen && { home: seen, project, pick, reload, later, settle, say, signOut }, [seen, project, pick, reload, later, settle, say, signOut]);

  const tabs = useMemo<{ page: string; name: string; icon: IconName; n: number; wide?: boolean }[]>(() => {
    if (!portal) return [];
    const p = portal.project, has = !!p;
    return [
      { page: 'home', name: 'Home', icon: 'home', n: 0 },
      ...(has ? [{ page: 'yours', name: p.kind === 'app' ? 'App' : p.kind === 'other' ? 'Project' : 'Website', icon: (p.kind === 'app' ? 'phone' : 'window') as IconName, n: p.deliverables.filter((d) => d.status === 'ready').length }, { page: 'changes', name: 'Changes', icon: 'pen' as IconName, n: p.requests.filter((r) => newNotes(r) && !(at.page === 'changes' && at.id === r.id)).length }] : []),
      { page: 'messages', name: 'Messages', icon: 'chat', n: at.page === 'messages' ? 0 : newMessages(portal.home) },
      ...(has ? [{ page: 'payments', name: 'Payments', icon: 'card' as IconName, n: 0, wide: true }] : []),
      { page: 'help', name: 'Help', icon: 'help', n: 0, wide: true },
    ];
    // Reading something changes what counts as new, so the page is part of the sum.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [portal, at]);

  const { page, id } = at, p = portal?.project ?? null;
  const request = portal?.home.projects.flatMap((x) => x.requests.map((r) => ({ r, x }))).find((x) => x.r.id === id), offer = portal?.home.proposals.find((x) => x.id === id) ?? (page === 'proposal' && !id ? portal?.home.proposals[0] : undefined);
  const paying = portal?.home.projects.flatMap((x) => x.payments.map((y) => ({ x, y }))).find((z) => z.y.id === id), planned = portal?.home.projects.find((x) => x.id === id);
  const view = !portal ? null
    : page === 'paid' && paying ? <Paid key={id} x={paying.y} p={paying.x} /> : page === 'plan' && planned ? <PlanStarted key={id} p={planned} /> : ['paid', 'plan'].includes(page) && p ? <Payments /> : page === 'agreement' && id ? <Agreement key={id} id={id} /> : page === 'care-terms' && id ? <CareTermsPage key={id} id={id} /> : page === 'signed' && id ? <Suspense fallback={null}><SignedHere key={id} id={id} /></Suspense>
    : (page === 'yours' || page === 'files') && p ? <Yours key={p.id} at={id} files={page === 'files'} /> : page === 'changes' && request ? <Change key={`${id}${at.ask}`} r={request.r} p={request.x} ask={at.ask} /> : page === 'changes' && p ? <Changes key={p.id} />
    : page === 'checkin' && id ? <CheckIn key={id} id={id} go={at.go} /> : page === 'access' ? <Access /> : page === 'send-login' ? <SendLogin key={id} line={id} /> : page === 'messages' ? <Messages /> : page === 'payments' && p ? <Payments /> : page === 'help' ? <Help /> : page === 'more' ? <More /> : page === 'proposal' && offer ? <Offer key={offer.id} o={offer} /> : <Home key={p?.id ?? 0} />;
  const title = page === 'yours' || page === 'files' ? `Your ${thing(p)}` : page === 'proposal' ? 'Your proposal' : ({ paid: 'Payments', plan: 'Payments', agreement: 'Our agreement', signed: 'Your signed copy', 'care-terms': 'Care terms', checkin: 'Check-in', access: 'Access', 'send-login': 'Send us a login', changes: 'Changes', messages: 'Messages', payments: 'Payments', help: 'Help', more: 'More' } as Record<string, string>)[page];
  const mine = portal ? turns(portal.home, p).length : 0;
  useEffect(() => { document.title = !signedIn ? 'Sign in · gerz.dev' : `${title ?? (mine ? `(${mine}) Your project` : 'Your project')} · gerz.dev`; }, [signedIn, title, mine]);

  if (out) return <SignIn key={out} expired={out === 'expired'} email={home?.me.email ?? ''} done={reload} />;
  const here = page === 'files' && p ? 'yours' : page === 'paid' || page === 'plan' || page === 'care-terms' ? 'payments' : page === 'agreement' || page === 'signed' || page === 'access' || page === 'send-login' || page === 'proposal' && !tabs.some((t) => t.page === page) ? 'more' : page === 'home' || tabs.some((t) => t.page === page) || page === 'more' ? page : 'home';
  const link = (t: (typeof tabs)[number], bar: boolean) => <a key={t.page} href={`#${t.page === 'home' ? '' : t.page}`} aria-current={(bar && t.page === 'more' ? ['more', 'payments', 'help'].includes(here) : here === t.page) ? 'page' : undefined}>{bar && <Icon n={t.icon} />}<span>{t.name}</span>{t.n > 0 && <i className="n">{t.n > 9 ? '9+' : t.n}<span className="sr"> new</span></i>}</a>;
  return (
    <div className="portal">
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.querySelector<HTMLElement>('main h1')?.focus(); }}>Skip to the page</a>
      <header className="head"><div className="wide">
        <a className="logo" href="#" aria-label="gerz.dev, home"><Logo /></a>
        {portal && <><nav aria-label="Main" className="links">{tabs.map((t) => link(t, false))}</nav>
          <a className="who" href="#more" aria-current={here === 'more' ? 'page' : undefined} aria-label="You and your account"><span aria-hidden>{(portal.home.me.name ?? portal.home.me.email).trim().charAt(0).toUpperCase()}</span></a></>}
      </div></header>
      <main id="main">{portal ? <Ctx.Provider value={portal}>{err && <p className="off" role="status">{err}</p>}<div className="page" key={`${page}${id}${p?.id}`}>{view}</div></Ctx.Provider>
        : err ? <div className="page"><div className="top"><div className="wide"><h1>We can't reach your project.</h1><p className="sub">{err}</p></div></div><div className="wide body"><p><Go onClick={() => { setErr(''); reload(); }}>Try again</Go></p><p className="fine">If it stays like this, write to <a href="mailto:alex@gerz.dev">alex@gerz.dev</a>.</p></div></div>
        : <Bones />}</main>
      {portal && <nav aria-label="Main" className="tabs">{[...tabs.filter((t) => !t.wide), { page: 'more', name: 'More', icon: 'more' as IconName, n: 0 }].map((t) => link(t, true))}</nav>}
      <div className="toasts" role="status" aria-live="polite">{toast && <Toast key={toast.key} t={toast} close={() => setToast(null)} />}</div>
    </div>
  );
}
interface Told { key: number; text: string; bad?: boolean; undo?: () => void }
function Toast({ t, close }: { t: Told; close: () => void }) {
  const [held, setHeld] = useState(0), hold = (n: number) => () => setHeld((h) => h + n), end = useRef(close); end.current = close;
  useEffect(() => { const w = setTimeout(() => end.current(), held > 0 ? HELD : t.undo ? WAIT : t.bad ? 8000 : 4000); return () => clearTimeout(w); }, [held, t]);
  return <div className={`toast${t.bad ? ' bad' : ''}`} onPointerEnter={hold(1)} onPointerLeave={hold(-1)} onFocus={hold(1)} onBlur={hold(-1)}><span>{t.text}</span>{t.undo ? <button onClick={t.undo}>Undo</button> : <button className="ic" onClick={close} aria-label="Close"><Icon n="x" /></button>}</div>;
}
/** The shape of the home page while it is on its way. */
const Bones = () => <div className="bones" role="status"><span className="sr">One moment, your project is loading.</span><div className="top"><div className="wide"><i style={{ width: '38%' }} /><i className="big" style={{ width: '72%' }} /><i className="thin" /><i style={{ width: '55%' }} /></div></div><div className="wide body"><div className="sheet"><i style={{ width: '24%' }} /><i className="big" style={{ width: '64%' }} /><i /><i style={{ width: '80%' }} /><i className="btn" /></div><div className="sheet"><i style={{ width: '40%' }} /><i /><i style={{ width: '70%' }} /></div></div></div>;
