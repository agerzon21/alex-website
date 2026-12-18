import { useEffect, useState } from 'react';
import { note, patch, useData } from './store';
import { Block } from './ui';
import { badge, here, HERE_NAME, pushPath, turnOn, type Here, type PushPage } from './push';

/** The shortcut on Today, until notifications are on for this device or Alex says Not now. Every control is on the Notifications page. On an iPhone in Safari, only the one line about the Home Screen. */
const HIDE = 'gerz.push.nudge', hidden = () => { try { return localStorage.getItem(HIDE) === 'off'; } catch { return false; } };
export function NotifyNudge() {
  const p = useData<PushPage>(pushPath()).data, [h, setH] = useState<Here | null>(null), [gone, setGone] = useState(hidden), [busy, setBusy] = useState(false), [fail, setFail] = useState('');
  useEffect(() => { let on = true; if (p) here(p).then((x) => on && setH(x), () => {}); return () => { on = false; }; }, [p]);
  const hide = () => { try { localStorage.setItem(HIDE, 'off'); } catch { /* private mode */ } setGone(true); };
  const on = () => { setBusy(true); setFail(''); turnOn(p!.key).then((r) => { patch((d, path) => (path === pushPath() ? r : d)); note(`Notifications are on for this ${HERE_NAME}`); }, (e) => setFail((e as Error).message)).finally(() => setBusy(false)); };
  if (!p || gone || !h || !['home', 'off', 'old'].includes(h)) return null;
  if (h === 'home') return <p className="quiet-line push-hint">Want notifications on this {HERE_NAME}? Add the admin to your Home Screen first: Share, then Add to Home Screen. <button className="txt" onClick={hide}>Not now</button></p>;
  return <Block title="Notifications" className="push-nudge" act={<button className="txt" onClick={hide}>Not now</button>}>
    <p className="quiet-line">Get a notification on this {HERE_NAME} when somebody writes, pays or needs you.</p>
    {fail && <p className="warn" role="alert">{fail}</p>}
    <div className="push-acts"><button className="go" disabled={busy} onClick={on}>{h === 'old' ? 'Turn on again' : 'Turn on notifications'}</button><a className="btn" href="#notifications">Settings</a></div>
  </Block>;
}

/** On the Assistant page, beside Sign out: where the settings are. */
export function NotifyLink() {
  const p = useData<PushPage>(pushPath()).data, [h, setH] = useState<Here | null>(null);
  useEffect(() => { let on = true; if (p) here(p).then((x) => on && setH(x), () => {}); return () => { on = false; }; }, [p]);
  if (!p) return null;
  return <Block title="Notifications" act={<a className="txt" href="#notifications">Settings</a>}><p className="quiet-line">{h === 'on' ? `On for this ${HERE_NAME}.` : `Off on this ${HERE_NAME}.`} {p.devices.length === 1 ? 'One device gets them.' : p.devices.length ? `${p.devices.length} devices get them.` : 'No device gets them yet.'} <a href="#notifications">What tells you, quiet hours and devices</a></p></Block>;
}

/** The number on the app's icon follows what needs Alex on Today. */
export function Badge({ n }: { n: number }) { useEffect(() => { badge(n); }, [n]); return null; }
