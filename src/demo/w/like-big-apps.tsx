import { useEffect, useRef, useState } from 'react';
import { Blank, Btn, Face, Field, Lnk, Phone, Said, Seg, cx, money, useTimers } from '../bits';
import './like-big-apps.css';

/** A big app has a long list. One thing from it, done well, is what a small business needs first. */
type App = 'ig' | 'uber' | 'airbnb';
const APPS: Record<App, { name: string; keep: string; list: string[] }> = {
  ig: { name: 'Instagram', keep: 'Posts to a feed, and likes', list: ['Posts to a feed, and likes', 'Stories', 'Reels', 'Direct messages', 'Ads', 'Shopping', 'Live video', 'Filters and effects', 'Explore page', 'Close friends', 'Highlights'] },
  uber: { name: 'Uber', keep: 'Request a delivery and see its status', list: ['Request a delivery and see its status', 'Live map of the driver', 'Drivers sign up in their own app', 'Prices that change with demand', 'Ratings both ways', 'Tips', 'Scheduled rides', 'Split the fare', 'Chat with the driver', 'Promo codes', 'Payouts to drivers'] },
  airbnb: { name: 'Airbnb', keep: 'Book a place for some nights', list: ['Book a place for some nights', 'Search on a map', 'Reviews', 'Messages with hosts', 'Experiences', 'Wish lists', 'Payouts to hosts', 'ID checks', 'Cancellation rules', 'Co-hosts', 'Translation'] },
};

export default function Demo() {
  const [app, setApp] = useState<App>('ig'), [off, setOff] = useState<string[]>([]), [struck, setStruck] = useState(false), [tried, setTried] = useState(false);
  const a = APPS[app], phone = useRef<HTMLDivElement>(null);
  useEffect(() => { if (tried) phone.current?.scrollIntoView({ block: 'nearest' }); }, [tried]);
  const pick = (x: App) => { setApp(x); setOff([]); setStruck(false); setTried(false); };
  const toggle = (f: string) => setOff((o) => (o.includes(f) ? o.filter((x) => x !== f) : [...o, f]));
  const strike = () => { setOff(a.list.filter((f) => f !== a.keep)); setStruck(true); };

  return (
    <div className="w-like-big-apps">
      <div className={cx('w-like-big-apps-in', tried && 'tried')}>
        <div className="w-like-big-apps-card">
          <Seg label="Pick a big app" options={(Object.keys(APPS) as App[]).map((k) => [k, APPS[k].name] as const)} value={app} set={pick} />
          <p className="w-like-big-apps-lead">What {a.name} has. <span>{a.list.length - off.length} of {a.list.length} kept</span></p>
          <ul className="w-like-big-apps-list">{a.list.map((f) => { const on = !off.includes(f); return (
            <li key={f}><button type="button" role="checkbox" aria-checked={on} onClick={() => toggle(f)} className={cx(!on && 'off', f === a.keep && struck && 'keep')}>
              <i aria-hidden>{on ? '✓' : ''}</i><span>{f}</span>{!on && <small>Later</small>}
            </button></li>
          ); })}</ul>
          <div className="w-like-big-apps-acts">
            <Btn quiet disabled={struck && off.length === a.list.length - 1 && !off.includes(a.keep)} onClick={strike}>Strike what can wait</Btn>
            <Btn disabled={!struck} onClick={() => setTried(true)}>Try the one thing</Btn>
          </div>
          <Said>{!struck ? `Years of work by many people. Your people need one of these first.` : tried ? `One thing, done well. It can launch in weeks, and the rest can come later.` : `Left: "${a.keep}". That is the one thing to build.`}</Said>
        </div>
        {tried ? <div className="w-like-big-apps-try" ref={phone}>
          <Phone label={`The one thing, like ${a.name}`}>{app === 'ig' ? <Feed /> : app === 'uber' ? <Delivery /> : <Cabin />}</Phone>
        </div> : <div className="w-like-big-apps-wait" aria-hidden><p>The one thing shows up here.</p></div>}
      </div>
    </div>
  );
}

/** A café posts today's special to its own feed, and neighbors like it. */
function Feed() {
  const [posts, setPosts] = useState([{ id: 0, text: 'Pumpkin bread is back. Warm until 11.', likes: 14, mine: false, day: 'Yesterday' }]), [text, setText] = useState('Today: lentil soup and rye, until we run out.'), later = useTimers();
  const post = () => {
    const id = posts.length; setPosts((p) => [{ id, text: text.trim(), likes: 0, mine: false, day: 'Just now' }, ...p]); setText('');
    [700, 1500, 2300, 3200].forEach((ms) => later(() => setPosts((p) => p.map((x) => (x.id === id ? { ...x, likes: x.likes + 1 } : x))), ms));
  };
  const like = (id: number) => setPosts((p) => p.map((x) => (x.id === id ? { ...x, mine: !x.mine, likes: x.likes + (x.mine ? -1 : 1) } : x)));
  return (
    <div className="w-like-big-apps-app">
      <p className="w-like-big-apps-brand">Juniper Café</p>
      <Field label="Today's special" value={text} set={setText} autoComplete="off" />
      <Btn disabled={!text.trim()} onClick={post}>Post it</Btn>
      <ul className="w-like-big-apps-feed">{posts.map((p) => (
        <li key={p.id}>
          <p className="w-like-big-apps-by"><Face name="Juniper Cafe" size={30} /><b>Juniper Café</b><small>{p.day}</small></p>
          <Blank label="Today" hue={30} ratio="16 / 9" />
          <p>{p.text}</p>
          <Lnk onClick={() => like(p.id)} aria-pressed={p.mine} className={cx('w-like-big-apps-like', p.mine && 'on')}>{p.mine ? '♥' : '♡'} {p.likes} {p.likes === 1 ? 'like' : 'likes'}</Lnk>
        </li>
      ))}</ul>
    </div>
  );
}

/** A bakery's "request a delivery": the status moves by itself. */
const STEPS = ['Requested', 'On the way', 'Delivered'];
function Delivery() {
  const [at, setAt] = useState(-1), [where, setWhere] = useState('22 Elm Street'), later = useTimers();
  const go = () => { setAt(0); later(() => setAt(1), 1800); later(() => setAt(2), 4200); };
  return (
    <div className="w-like-big-apps-app">
      <p className="w-like-big-apps-brand">Rye & Crumb Bakery</p>
      <h3>Two sourdough loaves, {money(16)}</h3>
      {at < 0 ? <>
        <Field label="Deliver to" value={where} set={setWhere} autoComplete="off" />
        <Btn disabled={!where.trim()} onClick={go}>Request a delivery</Btn>
      </> : <>
        <ol className="w-like-big-apps-steps">{STEPS.map((s, i) => <li key={s} className={cx(i <= at && 'done', i === at && 'now')}><i aria-hidden>{i < at || at === 2 ? '✓' : i + 1}</i>{s}</li>)}</ol>
        <Said>{at === 0 ? `Requested. The bakery has it.` : at === 1 ? `Mo is on the way to ${where.trim()}.` : `Delivered to ${where.trim()}. Enjoy!`}</Said>
        {at === 2 && <Btn quiet onClick={() => setAt(-1)}>Order again</Btn>}
      </>}
    </div>
  );
}

/** Book one cabin: pick nights, see the dates and the total. */
const NIGHT = 145, CLEAN = 45, END_DAY = ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
function Cabin() {
  const [n, setN] = useState(2), [booked, setBooked] = useState(false);
  const dates = `Friday, May 14 to ${END_DAY[n - 1]}, May ${14 + n}, 2027`;
  const total = n * NIGHT + CLEAN;
  return (
    <div className="w-like-big-apps-app">
      <p className="w-like-big-apps-brand">Pine Hollow Cabin</p>
      <Blank label="The cabin" hue={140} ratio="16 / 9" />
      {!booked ? <>
        <div className="w-like-big-apps-nights" role="group" aria-label="Nights">
          <Btn quiet disabled={n <= 1} onClick={() => setN(n - 1)} aria-label="One night less">−</Btn>
          <p aria-live="polite"><b>{n}</b> {n === 1 ? 'night' : 'nights'}</p>
          <Btn quiet disabled={n >= 7} onClick={() => setN(n + 1)} aria-label="One night more">+</Btn>
        </div>
        <p className="w-like-big-apps-dates">{dates}</p>
        <dl className="w-like-big-apps-bill">
          <div><dt>{n} × {money(NIGHT)}</dt><dd>{money(n * NIGHT)}</dd></div>
          <div><dt>Cleaning</dt><dd>{money(CLEAN)}</dd></div>
          <div className="sum"><dt>Total</dt><dd>{money(total)}</dd></div>
        </dl>
        <Btn onClick={() => setBooked(true)}>Book {n} {n === 1 ? 'night' : 'nights'}</Btn>
      </> : <>
        <div className="w-like-big-apps-ok" aria-hidden>✓</div>
        <Said>Booked: {n} {n === 1 ? 'night' : 'nights'}, {dates}. Total {money(total)}.</Said>
        <Lnk onClick={() => setBooked(false)}>Change the nights</Lnk>
      </>}
    </div>
  );
}
