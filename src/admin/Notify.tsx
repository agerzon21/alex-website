import { useEffect, useState, type ReactNode } from 'react';
import './notify.css';
import { api } from './api';
import { note, oops, patch, useData } from './store';
import { since } from './time';
import { Block, Bones, Loading, Nothing, Seg, Select, Switch, Trouble } from './ui';
import { BLOCKED, deviceId, here, HERE_NAME, pushPath, turnOff, turnOn, type Here, type Kind, type PushPage, type PushSettings } from './push';

/** Every control for notifications lives here: this device, what tells Alex, the lock screen, quiet hours, and all devices. More on a phone, the search, the Assistant page and Today lead here. */
const KINDS: [Kind, string, string][] = [
  ['messages', 'New messages', 'Email, the form on the site, WhatsApp, Instagram, Google lead forms and the client portal.'],
  ['leads', 'New leads', 'Somebody writes for the first time.'],
  ['requests', 'Requests that need you', 'A client asks for a change, or a change waits for your OK.'],
  ['deals', 'Proposals and signatures', 'A proposal accepted and signed or turned down, a design approved.'],
  ['money', 'Payments', 'Paid by card, or a card that was declined. Also your tax and filing dates, 14 and 3 days before.'],
  ['alarm', 'Site alarm', "Something on the site, or on a client's site, stopped working."],
  ['calls', 'Calls and your week', 'Somebody books, moves or cancels a call at gerz.dev/call. On Sunday evening: fill in next week.'],
];
const HOURS = Array.from({ length: 24 }, (_, h) => ({ v: String(h), label: h === 0 ? 'Midnight' : h === 12 ? 'Noon' : `${h % 12} ${h < 12 ? 'am' : 'pm'}` }));
const Two = ({ b, small }: { b: string; small?: ReactNode }) => <span className="two-line"><b>{b}</b>{small && <small>{small}</small>}</span>;

/** How this device stands, and the buttons for it. Asking for permission happens only from the tap on Turn on. */
export function ThisDevice({ p, set }: { p: PushPage; set: (p: PushPage) => void }) {
  const [h, setH] = useState<Here | null>(null), [busy, setBusy] = useState(false), [fail, setFail] = useState('');
  useEffect(() => { let on = true; here(p).then((x) => on && setH(x), () => on && setH('none')); return () => { on = false; }; }, [p]);
  const act = (work: () => Promise<PushPage | void>, said: string) => { setBusy(true); setFail(''); work().then((r) => { if (r) set(r); if (said) note(said); }, (e) => setFail((e as Error).message)).finally(() => setBusy(false)); };
  const on = () => act(() => turnOn(p.key), `Notifications are on for this ${HERE_NAME}`);
  const test = () => act(() => api<PushPage>('admin/push/test', { device: deviceId() }), 'Sent. It shows in a few seconds.');
  if (!h) return <p className="quiet-line" role="status">Looking…</p>;
  const line = { home: `To get notifications on this ${HERE_NAME}, add the admin to your Home Screen first: tap Share, then Add to Home Screen, and open it from there.`, none: "This browser can't show notifications. Use Safari, Chrome, Edge or Firefox, or the admin from your iPhone's Home Screen.", blocked: BLOCKED, off: `Off on this ${HERE_NAME}.`, old: `The keys for notifications changed, so this ${HERE_NAME} needs to be turned on once more.`, on: `On for this ${HERE_NAME}.` }[h];
  return <>
    <p className="push-state" role="status">{h === 'on' ? <b>{line}</b> : line}</p>
    {fail && <p className="warn" role="alert">{fail}</p>}
    <div className="push-acts">
      {(h === 'off' || h === 'old') && <button className="go" disabled={busy} onClick={on}>{h === 'old' ? 'Turn on again' : 'Turn on notifications'}</button>}
      {h === 'on' && <><button className="btn" disabled={busy} onClick={test}>Send a test</button><button className="btn" disabled={busy} onClick={() => act(turnOff, `Notifications are off for this ${HERE_NAME}`)}>Turn off on this {HERE_NAME}</button></>}
    </div>
  </>;
}

export default function Notifications() {
  const { data: p, fail, again } = useData<PushPage>(pushPath()), [s, setS] = useState<PushSettings | null>(null);
  useEffect(() => { if (p) setS(p.settings); }, [p]);
  if (!p || !s) return fail ? (/not found/i.test(fail) ? <main className="pg"><header className="head"><h1>Notifications</h1></header><Nothing title="Notifications aren't set up yet">They need their keys in Vercel first.</Nothing></main> : <Trouble text={fail} again={again} />) : <Loading><header className="head"><h1>Notifications</h1></header><Bones n={4} h={64} /></Loading>;
  const put = (page: PushPage) => patch((d, path) => (path === pushPath() ? page : d));
  const save = (next: PushSettings, change: Partial<PushSettings>) => { const was = s; setS(next); api<PushPage>('admin/push/settings', { device: deviceId(), settings: change }).then(put, (e) => { setS(was); oops(e); }); };
  const kind = (k: Kind, on: boolean) => save({ ...s, kinds: { ...s.kinds, [k]: on } }, { kinds: { ...s.kinds, [k]: on } });
  const quiet = (o: Partial<PushSettings['quiet']>) => save({ ...s, quiet: { ...s.quiet, ...o } }, { quiet: { ...s.quiet, ...o } });
  const remove = (id: number, name: string) => api<PushPage>('admin/push/remove', { id, device: deviceId() }).then((r) => { put(r); note(`${name} gets no more notifications`); }, oops);
  const others = p.devices.filter((d) => !d.this);
  return (
    <main className="pg notify">
      <header className="head"><div><h1>Notifications</h1><p className="lead">A notification on your phone or computer when somebody writes, pays or needs you.</p></div></header>
      <div className="notify-grid">
        <Block title={`This ${HERE_NAME}`} className="n-dev"><ThisDevice p={p} set={put} /></Block>
        <Block title="What tells you" className="n-kinds"><ul className="push-list">{KINDS.map(([k, b, small]) => <li key={k}><Switch on={s.kinds[k]} set={(v) => kind(k, v)}><Two b={b} small={small} /></Switch></li>)}</ul></Block>
        <Block title="On the lock screen" className="n-lock"><ul className="push-list">
          <li><Switch on={s.text} set={(text) => save({ ...s, text }, { text })}><Two b="Show message text on the lock screen" small={s.text ? 'Like "Rosa Delgado · WhatsApp: Yes! After 2 works for me".' : 'Only "New message from Rosa".'} /></Switch></li>
          <li><Switch on={s.amounts} set={(amounts) => save({ ...s, amounts }, { amounts })}><Two b="Show prices and amounts" small={s.amounts ? 'Payments say how much.' : 'Payments and messages never show an amount.'} /></Switch></li>
        </ul></Block>
        <Block title="Quiet hours" className="n-quiet"><ul className="push-list">
          <li><Switch on={s.quiet.on} set={(on) => quiet({ on })}><Two b="Quiet hours" small={s.quiet.on ? 'What comes meanwhile waits. Afterwards one notification says what came.' : 'Off. Notifications come at any hour.'} /></Switch></li>
          {s.quiet.on && <li className="push-hours"><label><span>From</span><Select label="Quiet from" value={String(s.quiet.from)} items={HOURS} set={(v) => quiet({ from: Number(v) })} /></label><label><span>Until</span><Select label="Quiet until" value={String(s.quiet.to)} items={HOURS} set={(v) => quiet({ to: Number(v) })} /></label></li>}
          {s.quiet.on && <li className="push-alarm"><span>The site alarm</span><Seg label="The site alarm during quiet hours" className="full" value={s.quiet.alarm ? 'comes' : 'waits'} items={[['comes', 'Comes anyway'], ['waits', 'Waits too']] as const} set={(v) => quiet({ alarm: v === 'comes' })} /></li>}
        </ul></Block>
        <Block title="Devices" count={p.devices.length} className="n-devs">{p.devices.length ? <ul className="rowlist">{p.devices.map((d) => <li key={d.id}><div><span><b>{d.name}{d.this ? ' (this one)' : ''}</b><small>{[d.old ? 'Needs Turn on again' : d.failed >= 3 ? `The last ${d.failed} didn't arrive` : d.used_at ? `Last notification ${since(d.used_at)}` : 'Nothing sent yet', `added ${since(d.created_at)}`].join(', ')}</small></span>{!d.this && <button className="btn small" onClick={() => remove(d.id, d.name)}>Remove</button>}</div></li>)}</ul> : <p className="quiet-line">No device gets notifications yet.</p>}
          {others.length > 0 && <p className="quiet-line">Lost a phone? Remove it here.</p>}
          <p className="quiet-line">Up to {p.most} devices. Each one turns on by itself, from its own Notifications page.</p></Block>
      </div>
    </main>
  );
}
