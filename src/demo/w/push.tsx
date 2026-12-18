import { useState } from 'react';
import { Btn, Face, Lnk, Phone, Seg, Toast, Two, useTimers } from '../bits';
import './push.css';

/** Stride, the made-up running club app: the owner sends, Sam's lock screen shows it, and Sam picks which kinds may come. */
const Mark = ({ s = 28 }: { s?: number }) => (
  <svg width={s} height={s} viewBox="0 0 32 32" aria-hidden><rect width="32" height="32" rx="9" fill="#e4572e" /><path d="M8 21l5-8 4 5 6-8" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
type Kind = 'run' | 'member' | 'week';
const KINDS: Record<Kind, { name: string; title: string; text: string; about: string }> = {
  run: { name: 'Group run tomorrow', title: 'Group run tomorrow', text: 'Saturday long run, 7:00 at the boathouse. 12 are going.', about: 'The evening before a group run' },
  member: { name: 'New member', title: 'New in the club', text: 'Kit Rowe just joined. Say hi!', about: 'When somebody joins' },
  week: { name: 'Weekly summary', title: 'Your week', text: '3 runs and 23 km. Your best week since January.', about: 'Sunday evening' },
};
const ORDER: Kind[] = ['run', 'member', 'week'];
type Screen = 'home' | 'set' | Kind;
interface Sent { k: number; kind: Kind; ok: boolean }

export default function Demo() {
  const [kind, setKind] = useState<Kind>('run'), [allow, setAllow] = useState<Record<Kind, boolean>>({ run: true, member: true, week: true });
  const [notes, setNotes] = useState<Sent[]>([]), [log, setLog] = useState<Sent[]>([]), [locked, setLocked] = useState(true), [screen, setScreen] = useState<Screen>('home');
  const [banner, setBanner] = useState<Sent | null>(null), [going, setGoing] = useState(false), [hi, setHi] = useState(false), [side, setSide] = useState<0 | 1>(0), later = useTimers();
  const last = log[0];
  const send = () => {
    const s: Sent = { k: log.length + 1, kind, ok: allow[kind] };
    setLog((l) => [s, ...l]);
    if (!s.ok) return;
    later(() => { setNotes((n) => [s, ...n]); if (!locked) setBanner(s); }, 400);
    later(() => setSide(1), 900);
  };
  const open = (s: Sent) => { setLocked(false); setScreen(s.kind); setBanner(null); setNotes((n) => n.filter((x) => x.k !== s.k)); };

  const owner = (
    <div className="w-push-own">
      <h3>Send a notification</h3>
      <Seg label="Kind" options={ORDER.map((k) => [k, KINDS[k].name] as const)} value={kind} set={setKind} />
      <div className="w-push-prev"><b>{KINDS[kind].title}</b><span>{KINDS[kind].text}</span></div>
      <Btn onClick={send}>Send to Sam</Btn>
      {last && <p className={`w-push-res ${last.ok ? 'ok' : 'no'}`} role="status">{last.ok ? `Sent to Sam's phone: ${KINDS[last.kind].name}.` : `Not sent: Sam turned this kind off.`}</p>}
      {last?.ok && <Btn quiet className="two-only" onClick={() => setSide(1)}>See Sam's phone</Btn>}
      {log.length > 1 && <ul className="w-push-log" aria-label="Sent before">{log.slice(1, 5).map((s) => <li key={s.k}><span>{KINDS[s.kind].name}</span><span className={s.ok ? '' : 'no'}>{s.ok ? 'Sent' : 'Not sent, turned off'}</span></li>)}</ul>}
    </div>
  );

  const app = screen === 'set' ? <>
    <h3>Notifications</h3>
    <p className="w-push-dim">Pick what Stride may send you. You can change it any time.</p>
    <div className="w-push-sets">{ORDER.map((k) => (
      <button key={k} type="button" role="switch" aria-checked={allow[k]} className="w-push-sw" onClick={() => setAllow((a) => ({ ...a, [k]: !a[k] }))}>
        <span><b>{KINDS[k].name}</b><small>{allow[k] ? KINDS[k].about : 'Off. Stride won\'t send these.'}</small></span><i aria-hidden />
      </button>
    ))}</div>
    <Btn quiet className="two-only" onClick={() => setSide(0)}>Send one as the owner</Btn>
  </> : screen === 'run' ? <>
    <p className="w-push-dim">Opened from the notification</p>
    <h3>Saturday long run</h3>
    <div className="w-push-card"><b>Sat, Mar 6 at 7:00</b><span>The boathouse, 10 km along the river</span><span className="w-push-dim">{12 + (going ? 1 : 0)} going</span>
      <Btn quiet={going} onClick={() => setGoing(!going)}>{going ? 'You\'re in. Undo' : 'I\'m in'}</Btn></div>
  </> : screen === 'member' ? <>
    <p className="w-push-dim">Opened from the notification</p>
    <div className="w-push-top" style={{ justifyContent: 'flex-start' }}><Face name="Kit Rowe" size={56} /><div><h3>Kit Rowe</h3><p className="w-push-dim">Joined today · Riverside</p></div></div>
    <p>Training for a first 10K. Usually runs in the morning.</p>
    <Btn disabled={hi} onClick={() => setHi(true)}>{hi ? 'Said hi ✓' : 'Say hi'}</Btn>
  </> : screen === 'week' ? <>
    <p className="w-push-dim">Opened from the notification</p>
    <h3>Your week</h3>
    <div className="w-push-bars" role="img" aria-label="Kilometers per day: three runs this week">{[0, 5, 0, 6, 0, 0, 12].map((v, i) => <i key={i} className={v ? 'on' : ''} style={{ height: `${Math.max(6, v * 7)}px` }} />)}</div>
    <p><b>3 runs, 23 km.</b> Your best week since January.</p>
  </> : <>
    <h3>Hi, Sam</h3>
    <p className="w-push-dim">Next group run: Saturday at 7:00.</p>
    <Btn quiet onClick={() => setScreen('set')}>Notification settings</Btn>
  </>;

  const phone = (
    <Phone label="Sam's phone">
      {!locked && banner && <Toast key={banner.k} onTap={() => open(banner)}><b>Stride · {KINDS[banner.kind].title}</b><br />{KINDS[banner.kind].text}</Toast>}
      {locked ? (
        <div className="w-push-lock">
          <p className="w-push-date">Friday, March 5</p>
          <p className="w-push-time">9:41</p>
          {notes.length ? <ul className="w-push-stack" aria-label="Notifications">{notes.map((s) => (
            <li key={s.k}><button type="button" className="w-push-note" onClick={() => open(s)}><Mark s={34} /><span><small><span>Stride</span><span>now</span></small><b>{KINDS[s.kind].title}</b>{KINDS[s.kind].text}</span></button></li>
          ))}</ul> : <p className="w-push-empty">No notifications</p>}
          <Lnk className="w-push-open" onClick={() => { setLocked(false); setScreen('home'); }}>Open Stride</Lnk>
        </div>
      ) : (
        <div className="w-push-app">
          <div className="w-push-top"><p className="w-push-brand"><Mark />Stride</p>{screen !== 'home' && <Lnk onClick={() => setScreen('home')}>Home</Lnk>}</div>
          {app}
          <div className="w-push-foot">{screen !== 'set' && screen !== 'home' && <Lnk onClick={() => setScreen('set')}>Notification settings</Lnk>}<Lnk onClick={() => { setLocked(true); setBanner(null); }}>Lock the phone</Lnk></div>
        </div>
      )}
    </Phone>
  );
  return <div className="w-push"><Two a={owner} b={phone} labels={['Dana, the owner, sends', "Sam's phone"]} at={side} set={setSide} /></div>;
}
