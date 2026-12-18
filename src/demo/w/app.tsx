import { useState, type ReactNode } from 'react';
import { Browser, Btn, CLUB, Face, Lnk, Phone, Seg, cx, useTimers } from '../bits';
import './app.css';

/** Stride, the made-up running club app: four screens, a store listing and its own small website. */
type Look = 'ios' | 'android';
type Tab = 'today' | 'runs' | 'club' | 'you';
type Panel = null | 'store' | 'web';
type Page = 'what' | 'help' | 'privacy';

const RUNS = [
  { id: 'tue', day: 'Tue, Mar 2', name: 'Easy 5 km', note: 'Along the river at a chatty pace. Meet at the boathouse.', km: 5, min: 32 },
  { id: 'thu', day: 'Thu, Mar 4', name: 'Hill repeats', note: 'Six times up Cedar Street, walk back down. Bring water.', km: 6, min: 41 },
  { id: 'sun', day: 'Sun, Mar 7', name: 'Long run', note: 'Slow and steady along the old rail trail. Coffee after.', km: 12, min: 78 },
] as const;
const MEMBERS = [['Dana Whit', 'Runs the club', 82], ['Maya Lin', '', 64], ['Sam Okafor', 'You', 46], ['Jon Price', '', 38], ['Kit Rowe', 'New this week', 9]] as const;
const TABS: readonly (readonly [Tab, string])[] = [['today', 'Today'], ['runs', 'Runs'], ['club', 'Club'], ['you', 'You']];

/** The app's icon: a path going up, on the club's orange. */
const Mark = ({ s = 28 }: { s?: number }) => (
  <svg width={s} height={s} viewBox="0 0 32 32" aria-hidden><rect width="32" height="32" rx="9" fill="#e4572e" /><path d="M8 21l5-8 4 5 6-8" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
const ICONS: Record<Tab, ReactNode> = {
  today: <><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" /></>,
  runs: <><path d="M5 19c5 0 3-7 7-7s2-6 7-6" /><circle cx="5" cy="19" r="2" /><circle cx="19" cy="6" r="2" /></>,
  club: <><circle cx="9" cy="8" r="3" /><circle cx="17" cy="9" r="2.5" /><path d="M3 19c0-3 3-5 6-5s6 2 6 5M16 14c3 0 5 1.5 5 4.5" /></>,
  you: <><circle cx="12" cy="8" r="4" /><path d="M4 20c0-4 4-6 8-6s8 2 8 6" /></>,
};
const Icon = ({ t }: { t: Tab }) => <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{ICONS[t]}</svg>;

export default function Demo() {
  const [look, setLook] = useState<Look>('ios'), [tab, setTab] = useState<Tab>('today'), [open, setOpen] = useState<string | null>(null);
  const [going, setGoing] = useState(false), [done, setDone] = useState<string[]>([]), [panel, setPanel] = useState<Panel>(null), [page, setPage] = useState<Page>('what');
  const [got, setGot] = useState<'no' | 'wait' | 'yes'>('no'), later = useTimers();
  const run = RUNS.find((r) => r.id === open), ios = look === 'ios';
  const mark = (id: string) => setDone((d) => (d.includes(id) ? d.filter((x) => x !== id) : [...d, id]));
  const go = (t: Tab) => { setTab(t); setOpen(null); };
  const km = RUNS.filter((r) => done.includes(r.id)).reduce((a, r) => a + r.km, 0);
  const title = run ? run.name : TABS.find(([k]) => k === tab)![1];

  const screen = run ? (
    <div className="w-app-body">
      <div className="w-app-map" role="img" aria-label={`A map of the ${run.name.toLowerCase()} route`}>
        <svg viewBox="0 0 280 120" aria-hidden><path d="M0 90h280M60 0v120M190 0v120M0 30h280" stroke="#e7e3dc" strokeWidth="10" /><path d="M30 96c40-8 30-58 80-60s50 50 100 40 40-50 50-56" fill="none" stroke="#e4572e" strokeWidth="5" strokeLinecap="round" /><circle cx="30" cy="96" r="7" fill="#191c24" /><circle cx="260" cy="20" r="7" fill="#fff" stroke="#191c24" strokeWidth="4" /></svg>
      </div>
      <p className="w-app-dim">{run.day} · {run.km} km · about {run.min} min</p>
      <p>{run.note}</p>
      <MarkBtn on={done.includes(run.id)} flip={() => mark(run.id)} />
    </div>
  ) : tab === 'today' ? (
    <div className="w-app-body">
      <p className="w-app-dim">Good morning, Sam</p>
      <div className="w-app-card w-app-next">
        <p className="w-app-kicker">Next group run</p>
        <h4>Saturday long run</h4>
        <p>Sat, Mar 6 · 7:00 · Riverside loop, 10 km</p>
        <p className="w-app-going" aria-live="polite"><b>{12 + (going ? 1 : 0)}</b> going{going ? ', you too' : ''}</p>
        {going ? <Btn quiet onClick={() => setGoing(false)}>You're in. Can't make it?</Btn> : <Btn onClick={() => setGoing(true)}>I'm in</Btn>}
      </div>
      <div className="w-app-stats"><p><b>{km}</b> km this week</p><p><b>{done.length}</b> of 3 runs done</p></div>
    </div>
  ) : tab === 'runs' ? (
    <div className="w-app-body">
      <ul className="w-app-list">{RUNS.map((r) => (
        <li key={r.id} className={cx(done.includes(r.id) && 'done')}>
          <button type="button" className="w-app-row" onClick={() => setOpen(r.id)}><b>{r.name}</b><span>{r.day} · {r.km} km</span></button>
          <MarkBtn small on={done.includes(r.id)} flip={() => mark(r.id)} />
        </li>
      ))}</ul>
      <p className="w-app-dim">Tap a run to see the route.</p>
    </div>
  ) : tab === 'club' ? (
    <div className="w-app-body">
      <p className="w-app-dim">{CLUB.name} Riverside · 5 members</p>
      <ul className="w-app-members">{MEMBERS.map(([n, note, k]) => (
        <li key={n}><Face name={n} size={40} /><span><b>{n}</b>{note ? <small>{note}</small> : null}</span><span className="w-app-km">{n.startsWith('Sam') ? 46 + km : k} km</span></li>
      ))}</ul>
    </div>
  ) : (
    <div className="w-app-body">
      <div className="w-app-me"><Face name="Sam Okafor" size={64} /><div><h4>Sam Okafor</h4><p className="w-app-dim">Member since Jan 2027</p></div></div>
      <div className="w-app-stats"><p><b>{46 + km}</b> km this month</p><p><b>{done.length + 9}</b> runs</p></div>
      <ul className="w-app-set"><li>Notifications<span>On</span></li><li>Units<span>km</span></li><li>Delete my account<span aria-hidden>›</span></li></ul>
    </div>
  );

  const app = (
    <Phone label="The member's phone" className="w-app-phone">
      <div className={cx('w-app-app', look)}>
        <div className="w-app-status" aria-hidden><span>9:41</span><svg width="44" height="12" viewBox="0 0 44 12"><rect x="0" y="7" width="3" height="5" rx="1" /><rect x="5" y="5" width="3" height="7" rx="1" /><rect x="10" y="2" width="3" height="10" rx="1" /><rect x="20" y="1" width="20" height="10" rx="3" fill="none" stroke="currentColor" /><rect x="22" y="3" width="14" height="6" rx="1.5" /><rect x="41" y="4" width="2" height="4" rx="1" /></svg></div>
        <header className="w-app-head">
          {run ? (
            <button type="button" className="w-app-back" onClick={() => setOpen(null)} aria-label="Back to runs">
              {ios ? <><span aria-hidden>‹</span> Runs</> : <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5M11 6l-6 6 6 6" /></svg>}
            </button>
          ) : null}
          <h3>{title}</h3>
        </header>
        <div className="w-app-main">{screen}</div>
        <nav className="w-app-tabs" aria-label="Screens">
          {TABS.map(([k, l]) => <button key={k} type="button" aria-current={tab === k ? 'page' : undefined} onClick={() => go(k)}><i><Icon t={k} /></i><span>{l}</span></button>)}
        </nav>
      </div>
    </Phone>
  );

  const get = () => { if (got === 'yes') { setPanel(null); go('today'); return; } setGot('wait'); later(() => setGot('yes'), 1100); };
  const store = (
    <div className="w-app-sheet w-app-store">
      <div className="w-app-store-top">
        <Mark s={76} />
        <div><h3>Stride</h3><p className="w-app-dim">Run together with your club</p>
          <Btn className="w-app-get" disabled={got === 'wait'} onClick={get}>{got === 'wait' ? 'Getting it…' : got === 'yes' ? 'Open' : ios ? 'Get' : 'Install'}</Btn>
        </div>
      </div>
      <ul className="w-app-facts"><li><b>Free</b>Price</li><li><b>4+</b>{ios ? 'Age' : 'Rated for'}</li><li><b>Health</b>Category</li></ul>
      <div className="w-app-shots" role="img" aria-label="Three screenshots of the app">
        {['Your next group run', 'Every run in one list', 'See who is coming'].map((t, i) => (
          <div key={t} className="w-app-shot"><p>{t}</p><div className="w-app-mini"><i /><i className={`s${i}`} /><i /><i /></div></div>
        ))}
      </div>
      <p>The app of your running club. See the next group run, say you're coming, and keep track of what you ran.</p>
      <p className="w-app-dim"><b>What's new in 1.4:</b> mark a run as done right from the list.</p>
      <p className="w-app-dim">{ios ? 'The same app is on Google Play.' : 'The same app is on the App Store.'} Switch the look above to see the other.</p>
    </div>
  );
  const PAGES: readonly (readonly [Page, string])[] = [['what', 'What it does'], ['help', 'Help'], ['privacy', 'Privacy']];
  const web = (
    <Browser host={CLUB.host} path={page === 'what' ? '' : `/${page}`} className="w-app-web">
      <div className="w-app-site">
        <nav className="w-app-sitenav" aria-label="The app's website"><span className="w-app-logo"><Mark s={24} />Stride</span>
          <span>{PAGES.map(([k, l]) => <button key={k} type="button" aria-current={page === k ? 'page' : undefined} onClick={() => setPage(k)}>{l}</button>)}</span>
        </nav>
        {page === 'what' && <>
          <h3>Your running club, in your pocket</h3>
          <ul className="w-app-dots"><li>See the next group run and say you're in.</li><li>Keep every run you did in one list.</li><li>Know who else is coming.</li></ul>
          <div className="w-app-row2"><Btn quiet onClick={() => { setLook('ios'); setPanel('store'); }}>App Store</Btn><Btn quiet onClick={() => { setLook('android'); setPanel('store'); }}>Google Play</Btn></div>
        </>}
        {page === 'help' && <>
          <h3>Help</h3>
          <dl className="w-app-qa">
            <dt>How do I join a club?</dt><dd>Open the link your club sent you, or search for it under Club.</dd>
            <dt>How do I say I'm coming?</dt><dd>Tap "I'm in" on Today. You can change your mind any time.</dd>
            <dt>Still stuck?</dt><dd>Write to help@{CLUB.host}. We answer within a day.</dd>
          </dl>
        </>}
        {page === 'privacy' && <>
          <h3>Privacy</h3>
          <p>We keep your name, your email and the runs you log. Nothing else.</p>
          <p>We don't sell it and show no ads. Delete your account under You, and all of it is gone at once.</p>
          <p className="w-app-dim">Last changed March 1, 2027</p>
        </>}
      </div>
    </Browser>
  );

  return (
    <div className="w-app">
      <div className="w-app-tools">
        <Seg label="Look" options={[['ios', 'iPhone'], ['android', 'Android']] as const} value={look} set={(v) => { setLook(v); if (got === 'yes') setGot('no'); }} />
      </div>
      <div className={cx('w-app-grid', panel && 'open')}>
        {app}
        <div className="w-app-side">
          <div className="w-app-tools">
            {panel ? <Lnk className="w-app-close" onClick={() => setPanel(null)}>Back to the app</Lnk> : null}
            <Btn quiet={panel !== 'store'} onClick={() => setPanel('store')}>See the store listing</Btn>
            <Btn quiet={panel !== 'web'} onClick={() => setPanel('web')}>See the website</Btn>
          </div>
          {panel === 'store' ? store : panel === 'web' ? web : <p className="w-app-hint">One app for iPhone and Android, with its listing in both stores and a small website for help and privacy.</p>}
        </div>
      </div>
    </div>
  );
}

function MarkBtn({ on, flip, small }: { on: boolean; flip: () => void; small?: boolean }) {
  return <button type="button" className={cx('w-app-mark', small && 'small')} aria-pressed={on} onClick={flip}><span aria-hidden>{on ? '✓' : ''}</span>{on ? 'Done' : 'Mark as done'}</button>;
}
