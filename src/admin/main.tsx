import React, { Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import ReactDOM from 'react-dom/client';
import { flushSync } from 'react-dom';
import '../site/archivo.css';
import './admin.css';
import '../forced.css';
import { keepFocus } from '../shared/focus';
import type { Request } from '../shared/platform';
import Logo from '../site/Logo';
import { pull } from '../site/pull';
import { api, ApiError } from './api';
import { Adding, openAdd } from './Add';
import { Account, LeaveHere } from './SignOut';
import { dropJots, sendJots } from './jot';
import { ended, lost, reopen, signedIn, unsent, wipe } from './wipe';
import { useDesk, useMode } from './desk';
import Helper, { HelperButton, MateButton, MateFab } from './Helper';
import Palette from './Palette';
import { split } from './split';
import { forget, note, oops, patch, settled, undoLast, useData } from './store';
import { unsaved, uploads } from './unsaved';
import Today from './Today';
import { More } from './More';
import { Bones, Icon, Loading, Menu, Notes } from './ui';
import { go, read, useWhere, waits, type Page, type Where } from './where';
import { listen, pushPath, quiet, stayOn, type PushPage } from './push';

const Inbox = split(() => import('./Inbox').then((m) => m.default)), Clients = split(() => import('./Clients').then((m) => m.default)), Client = split(() => import('./Client').then((m) => m.default)), ProposalHome = split(() => import('./Client').then((m) => m.ProposalHome)), WriteHome = split(() => import('./Client').then((m) => m.WriteHome));
const ProjectView = split(() => import('./Project').then((m) => m.default)), Calendar = split(() => import('./Calendar').then((m) => m.default)), Requests = split(() => import('./Requests').then((m) => m.default));
const Money = split(() => import('./Money').then((m) => m.default)), Costs = split(() => import('./Costs').then((m) => m.default)), Integrations = split(() => import('./Integrations').then((m) => m.default)), Visitors = split(() => import('./Visitors').then((m) => m.default)), Channels = split(() => import('./Channels').then((m) => m.default)), Assistant = split(() => import('./Rest').then((m) => m.Assistant)), Prices = split(() => import('./Prices').then((m) => m.default));
const Notifications = split(() => import('./Notify').then((m) => m.default));
const Reviews = split(() => import('./Reviews').then((m) => m.default));
const Names = split(() => import('./Access').then((m) => m.NamesPage));
const PAGES: Partial<Record<Page, { load: () => Promise<unknown> }>> = { notifications: Notifications, inbox: Inbox, clients: Clients, client: Client, project: ProjectView, proposal: ProposalHome, calendar: Calendar, requests: Requests, money: Money, costs: Costs, integrations: Integrations, visitors: Visitors, channels: Channels, assistant: Assistant, prices: Prices, reviews: Reviews, names: Names };
// The page in the address starts loading at once, the others as soon as it is quiet.
PAGES[read().page]?.load().catch(() => {});

/** Integrations and Channels have no place of their own in the rail: they sit behind Costs and Visitors, with a switch on both pages, so the rail fits a laptop. On a phone Integrations has its own row in More. */
const TABS: [Page, string, string][] = [['today', 'Today', 'today'], ['inbox', 'Inbox', 'inbox'], ['clients', 'Clients', 'clients'], ['calendar', 'Calendar', 'calendar'], ['requests', 'Requests', 'requests'], ['prices', 'Price list', 'prices'], ['money', 'Money', 'money'], ['costs', 'Costs', 'costs'], ['visitors', 'Visitors', 'visitors'], ['assistant', 'Assistant', 'guide']];
const REVIEWS: [Page, string, string] = ['reviews', 'Reviews', 'chat'];
/** Our names for clients' invites (Access.tsx): a row in More's Settings, a link on the Assistant page, and in the search. */
const NAMES: [Page, string, string] = ['names', 'Our names', 'mail'];
const MAIN = 4, THREADS = 'admin/threads?folder=inbox&find=';
/** Opened from the Home Screen, like an app (admin.webmanifest). There the site opens in Safari or Chrome, so the admin stays where it was. */
const APP = matchMedia('(display-mode: standalone)').matches || !!(navigator as { standalone?: boolean }).standalone, out = APP ? { target: '_blank', rel: 'noreferrer' } : {};
const Ribbon = () => <div className="ribbon" aria-hidden />;

/** Going to the mail app for the code and coming back must not start over: for as long as a code works, this page knows where it was. */
const ASKED = 'gerz.asked', waitsFor = () => { try { const [to, at, long] = (localStorage.getItem(ASKED) ?? '').split('|'); return Date.now() - Number(at) < 600_000 ? { to, long: !!long } : null; } catch { return null; } };
/** The address this browser signed in with, for the account row. The server says which addresses may sign in (admin/me), so a stale one never shows. */
const WHO = 'gerz.who', signedAs = (to?: string) => { try { if (to === undefined) return localStorage.getItem(WHO) ?? ''; if (to) localStorage.setItem(WHO, to.toLowerCase()); else localStorage.removeItem(WHO); } catch { /* private mode */ } return ''; };
const askedFor = (to: string, long = false) => { try { if (to) localStorage.setItem(ASKED, `${to}|${Date.now()}${long ? '|long' : ''}`); else localStorage.removeItem(ASKED); } catch { /* private mode */ } };
function SignIn({ done }: { done: () => void }) {
  const [was] = useState(waitsFor), [email, setEmail] = useState(was?.to ?? ''), [code, setCode] = useState(''), [asked, setAsked] = useState(!!was), [long, setLong] = useState(!!was?.long), [fail, setFail] = useState(''), [busy, setBusy] = useState(false);
  // Signed out by itself before: the same address gets its unsent words back (wipe.ts), and what waited to be saved goes now. Not after 7 days, or when Sign out everywhere was pressed since they were kept.
  const [gone] = useState(() => (ended() ? (unsent().drafts || unsent().changes ? 'You were signed out; your text is kept.' : 'You were signed out. Sign in again to go on.') : ''));
  const enter = async (c: string) => { setBusy(true); setFail(''); try { const r = await api('sign-in', { code: c }); askedFor(''); if (signedIn(email, r)) dropJots(); signedAs(email.trim()); done(); sendJots(); } catch (x) { setFail((x as Error).message); setCode(''); } setBusy(false); };
  const send = async (e: FormEvent) => { e.preventDefault(); if (asked) return enter(code); setBusy(true); setFail(''); try { const r = await api('sign-in/code', { email }); if (r.code) setCode(r.code); setLong(!!r.long); setAsked(true); askedFor(email, !!r.long); } catch (x) { setFail((x as Error).message); } setBusy(false); };
  const swap = (on: boolean) => { setLong(on); setCode(''); setFail(''); };
  return (
    <main className="signin"><Ribbon /><form onSubmit={send}><h1><Logo /></h1>
      {gone && <p className="ended" role="status">{gone}</p>}
      {asked && long ? <><label htmlFor="code">If {email} may sign in here, its last email from gerz.dev has a longer code, with letters. It works once, for two hours.</label><input id="code" key="long" className="long" autoFocus autoComplete="one-time-code" autoCapitalize="characters" autoCorrect="off" spellCheck={false} maxLength={20} aria-invalid={!!fail} aria-describedby="fail" value={code} onChange={(e) => { const c = e.target.value.toUpperCase(); setCode(c); if (c.replace(/[^A-Z0-9]/g, '').length === 12 && !busy) enter(c); }} required /></>
        : asked ? <><label htmlFor="code">If {email} may sign in here, six digits are on their way.</label><input id="code" key="code" autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={7} aria-invalid={!!fail} aria-describedby="fail" value={code} onChange={(e) => { const c = e.target.value.replace(/\D/g, '').slice(0, 6); setCode(c); if (c.length === 6 && !busy) enter(c); }} required /></>
        : <><label htmlFor="email">Your email</label><input id="email" type="email" autoComplete="email" autoFocus aria-invalid={!!fail} aria-describedby="fail" value={email} onChange={(e) => setEmail(e.target.value)} required /></>}
      {fail && <p className="warn" id="fail" role="alert">{fail}</p>}
      <button className="go" disabled={busy}>{asked ? 'Sign in' : 'Send me a code'}</button>
      {asked && <p className="after">{long ? 'You got six digits instead?' : 'Nothing after a minute? Look in spam.'} <button type="button" onClick={() => swap(!long)}>{long ? 'Type those' : 'I have a longer code'}</button> or <button type="button" onClick={() => { askedFor(''); setAsked(false); swap(false); }}>use another email</button>.</p>}
    </form></main>
  );
}

function Desk({ me, signOut, signOutAll }: { me: any; signOut: () => void; signOutAll: () => Promise<unknown> }) {
  const owners: string[] = Array.isArray(me.emails) ? me.emails : [], email = owners.includes(signedAs()) ? signedAs() : owners[0] ?? '';
  // The price list lies over the page somebody comes from, which stays as it is: a call sheet keeps its place and its words.
  const at = useWhere(), under = useRef<Where | null>(null), priced = at.page === 'prices', home = !!under.current; const same = (a: Where, b: Where | null) => a.page === b?.page && a.id === b.id && a.rest.join() === b.rest.join(); if (!priced && !same(at, under.current)) under.current = at;
  const [start] = useState<Where>({ page: 'today', id: null, rest: [] }), w = under.current ?? start, shut = useCallback(() => (home ? history.back() : go('today')), [home]);
  const [find, setFind] = useState(false), helper = useDesk().open, mode = useMode();
  const inbox = useData<{ unread: number }>(THREADS, 60_000).data, requests = useData<{ requests: Request[] }>('admin/requests', 60_000).data?.requests ?? [];
  // Integrations sit behind Costs in the rail: a red number there when a connection needs Alex (More.tsx asks the same, on a phone).
  const needs = useData<{ needs: number }>('admin/connections', 300_000).data?.needs ?? 0;
  // Reviews sit behind Clients, like Integrations behind Costs: in More and the search, and a link on the Clients page. New ones are counted there.
  const reviews = useData<{ reviews: { status: string }[] }>('admin/reviews').data?.reviews.filter((r) => r.status === 'pending').length ?? 0;
  const unread = inbox?.unread ?? 0, count: Partial<Record<Page, number>> = { inbox: unread, requests: requests.filter(waits).length, reviews };
  const tab: Page = w.page === 'client' || w.page === 'project' || w.page === 'proposal' || w.page === 'reviews' ? 'clients' : w.page === 'integrations' ? 'costs' : w.page === 'channels' ? 'visitors' : w.page === 'notifications' || w.page === 'names' ? 'assistant' : w.page, title = !priced && w.page === 'notifications' ? 'Notifications' : !priced && w.page === 'integrations' ? 'Integrations' : !priced && w.page === 'channels' ? 'Where clients come from' : !priced && w.page === 'reviews' ? 'Reviews' : !priced && w.page === 'names' ? 'Our names' : TABS.find(([k]) => k === (priced ? 'prices' : tab))![1];
  // Notifications (push.ts): their page is in More (More.tsx) and in the search, once the server has keys for them. A device that is on keeps the server up to date.
  const push = useData<PushPage>(pushPath()).data, bell: [Page, string, string][] = push ? [['notifications', 'Notifications', 'bell']] : [];
  useEffect(() => { if (push) stayOn(push).catch(() => {}); }, [push]);
  const heard = useCallback((n: number) => patch((d, p) => (p === THREADS && d.unread !== n ? { ...d, unread: n } : d)), []);
  useEffect(() => { document.title = `${unread ? `(${unread}) ` : ''}${title} · gerz.dev`; }, [unread, title]);
  useEffect(() => { scrollTo(0, 0); }, [w]);
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return; const typing = (e.target as HTMLElement).closest?.('input,textarea,[contenteditable]');
      if (e.key.toLowerCase() === 'k') { e.preventDefault(); if (!document.querySelector('dialog[open]:not(.palette)')) setFind((f) => !f); } else if (e.key === 'z' && !e.shiftKey && !typing && undoLast()) e.preventDefault();
    };
    addEventListener('keydown', keys); return () => removeEventListener('keydown', keys);
  }, []);
  useEffect(() => { const t = setTimeout(() => Object.values(PAGES).forEach((p) => p.load().catch(() => {})), 1200); return () => clearTimeout(t); }, []);
  const adds = [{ v: 'client', label: 'Client', icon: 'clients' }, { v: 'event', label: 'Event', icon: 'calendar' }, { v: 'project', label: 'Project', icon: 'guide' }], add = (v: string) => openAdd({ what: v as 'client' });
  const badge = (k: Page) => (count[k] ? <b className="n" aria-label={k === 'inbox' ? `${count[k]} unread` : `${count[k]} waiting for you`}>{count[k]}</b> : null);
  const mac = /Mac|iPhone|iPad/.test(navigator.platform);
  return (
    // The client's assistant (Helper.tsx): from 1600 pixels a third column, or its strip when folded; below that over the right of the page, which keeps clear of a conversation.
    <div className={`desk${mode === 'column' ? ' helped' : ''}${mode === 'over' && helper ? ' mate-on' : ''}${w.page === 'inbox' ? ' at-inbox' : ''}`}>
      <a className="skip" href="#content" onClick={(e) => { e.preventDefault(); const m = document.querySelector<HTMLElement>('.view h1, .view h2'); if (m) { m.tabIndex = -1; m.focus(); } }}>Skip to the page</a>
      <aside className="rail">
        <a href="/" className="home" aria-label="gerz.dev, the site" {...out}><Logo still /></a>
        <button className="railfind" onClick={() => setFind(true)} title="Search"><Icon n="search" s={22} /><span>Search</span><kbd>{mac ? '⌘' : 'Ctrl '}K</kbd></button>
        <nav aria-label="Admin">{TABS.map(([k, l, i]) => <a key={k} href={`#${k}`} aria-current={tab === k ? 'page' : undefined}><Icon n={i} s={22} /><span>{l}</span>{badge(k)}{k === 'costs' && needs > 0 && <b className="n bad" title="Integrations" aria-label={`Integrations: ${needs} ${needs === 1 ? 'needs' : 'need'} you`}>{needs}</b>}</a>)}</nav>
        <div className="railadd"><HelperButton className="railbtn" /><Menu items={adds} choose={add} label="Add" className="railbtn" right={false}><Icon n="plus" s={22} /><span>Add</span></Menu></div>
        <Account email={email} here={signOut} everywhere={signOutAll} />
        <Ribbon />
      </aside>
      <header className="phonetop"><a href="/" className="home" aria-label="gerz.dev, the site" {...out}><Logo still /></a><button className="ico" aria-label="Search" onClick={() => setFind(true)}><Icon n="search" s={22} /></button><Menu items={adds} choose={add} label="Add"><Icon n="plus" s={24} /></Menu></header>
      <div className="view" id="content"><MateButton where={w} /><Suspense fallback={<Loading><Bones n={4} h={110} /></Loading>}>
        {w.page === 'today' && <Today ready={me} />}{w.page === 'inbox' && <main><h1 className="hush">Inbox</h1><Inbox ready={me} unread={heard} /></main>}{w.page === 'clients' && <Clients owes={w.rest[0] === 'owes'} />}
        {w.page === 'client' && w.id && w.rest[1] === 'write' && <WriteHome id={w.id} what={w.rest[2]} />}{w.page === 'client' && w.id && w.rest[1] !== 'write' && <Client key={w.id} id={w.id} proposal={w.rest[1] === 'proposal' ? Number(w.rest[2]) : null} call={w.rest.slice(1)} agent={!!me.agent} />}{w.page === 'proposal' && w.id && <ProposalHome id={w.id} />}
        {w.page === 'project' && w.id && <ProjectView key={w.id} id={w.id} agent={!!me.agent} />}{w.page === 'calendar' && <Calendar open={w.rest[0] === 'event' ? Number(w.rest[1]) : null} week={w.rest[0] === 'week'} />}{w.page === 'requests' && <Requests open={w.id} />}
        {w.page === 'money' && <Money />}{w.page === 'costs' && <Costs />}{w.page === 'integrations' && <Integrations />}{w.page === 'visitors' && <Visitors />}{w.page === 'channels' && <Channels />}{w.page === 'assistant' && <Assistant signOut={signOut} signOutAll={signOutAll} ready={me} />}{w.page === 'notifications' && <Notifications />}{w.page === 'reviews' && <Reviews />}{w.page === 'names' && <Names />}
      </Suspense></div>
      {priced && <Suspense fallback={null}><Prices rest={at.rest} person={w.page === 'client' && /^(call|after)$/.test(w.rest[1]) ? w.id : null} close={shut} /></Suspense>}
      <Helper where={w} ready={me} /><MateFab where={w} />
      <nav className="tabs" aria-label="Admin"><Ribbon />{TABS.slice(0, MAIN).map(([k, l, i]) => <a key={k} href={`#${k}`} aria-current={tab === k ? 'page' : undefined}><span className="tabicon"><Icon n={i} s={23} />{badge(k)}</span>{l}</a>)}
        <More pages={[...TABS.slice(MAIN), REVIEWS, ...bell, ['integrations', 'Integrations'], NAMES].map(([k, l]) => [k, l] as [Page, string])} page={w.page} on={TABS.slice(MAIN).some(([k]) => k === tab)} waiting={count.requests ?? 0} fresh={reviews} email={email} signOut={signOut} /></nav>
      {find && <Palette close={() => setFind(false)} pages={[...TABS, ['integrations', 'Integrations', 'plug'], ['channels', 'Where clients come from', 'channels'], REVIEWS, ...bell, NAMES]} signOut={signOut} />}
      <Adding /><Notes />
    </div>
  );
}

/** On a device that was signed in, the admin opens at once, while the server checks whether it still is. Nothing private is kept here. */
const READY = 'gerz.ready', remembered = () => { try { return JSON.parse(localStorage.getItem(READY) ?? 'null') ?? undefined; } catch { return undefined; } };
function App() {
  const [me, setMe] = useState<any>(remembered), [fail, setFail] = useState('');
  // Signed out, here, in another tab or everywhere: nothing about clients stays in this browser, in its storage (wipe.ts) or in memory.
  // Unless the sign-in ended by itself (a 401, or another tab heard of one): then Alex's unsent replies and words stay on this device until the next sign-in (wipe.ts), and the sign-in screen says so.
  const gone = useCallback((ended = true) => { forget(); wipe(ended); if (!unsent().changes) dropJots(); setMe(null); }, []);
  // Signed out on purpose: the page loads again from nothing, in place of this one, so nothing it held is left in memory, and Back finds no admin behind it.
  const out = useCallback(() => { gone(false); location.replace(location.pathname); }, [gone]);
  // First everything that can still reach the server: Undo notes, notes from a call. Then this device stops getting notifications.
  const leave = useCallback((all: boolean) => settled().then(() => sendJots()).then(quiet).then(() => api(all ? 'admin/sign-out-everywhere' : 'admin/sign-out', {})).then(out, oops), [out]);
  const [asking, setAsking] = useState(''), signOut = useCallback(() => { settled().then(() => sendJots()).then(() => { const l = lost(unsent()); if (l) setAsking(l); else leave(false); }, oops); }, [leave]);
  const check = useCallback(() => api('admin/me').then((m) => { reopen(); setMe((o: any) => (o?.agent === m.agent && o?.sending === m.sending && o?.whatsapp === m.whatsapp && o?.instagram === m.instagram && String(o?.emails) === String(m.emails) ? o : m)); setFail(''); try { localStorage.setItem('gerz.me', '1'); localStorage.setItem(READY, JSON.stringify(m)); const v = localStorage.getItem('gerz.v'); if (v && localStorage.getItem('gerz.mine') !== v) api('admin/mine', { visitor: v }).then(() => localStorage.setItem('gerz.mine', v), () => {}); } catch { /* private mode */ } }, (e) => { if (e instanceof ApiError && e.status === 401) gone(); else setFail(e.message); }), [gone]);
  useEffect(() => { const hear = () => gone(); check(); addEventListener('signed-out', hear); return () => removeEventListener('signed-out', hear); }, [check, gone]);
  // Signed out in another tab, or this page comes back from the browser's memory (Back, Forward) after a sign-out somewhere: the admin goes at once, before the server is asked, and before the page is painted again.
  useEffect(() => {
    const away = () => { try { if (localStorage.getItem(READY) === null) flushSync(gone); } catch { /* private mode: the server decides */ } };
    const back = (e: PageTransitionEvent) => { if (e.persisted) { away(); check(); } }, other = (e: StorageEvent) => { if (e.key === READY || e.key === null) away(); };
    addEventListener('pageshow', back); addEventListener('storage', other); return () => { removeEventListener('pageshow', back); removeEventListener('storage', other); };
  }, [check, gone]);
  if (me === undefined) return <main className="signin"><Ribbon />{fail && <form onSubmit={(e) => { e.preventDefault(); check(); }}><h1><Logo /></h1><p>{fail}</p><button className="go">Try again</button></form>}</main>;
  if (me === null) return <SignIn done={check} />;
  return <><Desk me={me} signOut={signOut} signOutAll={() => leave(true)} />{asking && <LeaveHere words={asking} go={() => leave(false)} close={() => setAsking('')} />}</>;
}
// Safari on a phone only shows a pressed button when somebody listens for touches.
// The app from the Home Screen has no reload button: pulled down at the top, the whole page comes down a little, like Mail, and past the point it loads again (src/site/pull.ts).
// The header and the page move; the tab bar, the notes and anything open stay. A thread open in the Inbox covers the page like a sheet, so there is no pull. Never over words that aren't saved (a note says so), and never in the middle of an upload: it waits for that (unsaved.ts).
if (APP) pull({ unsaved, uploads, say: (text) => { note(text); }, page: () => (document.querySelector('.ib-reading') ? [] : [...document.querySelectorAll<HTMLElement>('.desk>.rail,.desk>.phonetop,.desk>.view,#root>.signin')]) });
listen(); // A tap on a notification while the admin is open goes to what it is about.
addEventListener('touchstart', () => {}, { passive: true });
const root = document.getElementById('root')!;
keepFocus(root);
ReactDOM.createRoot(root).render(<React.StrictMode><App /></React.StrictMode>);
