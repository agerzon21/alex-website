import { useEffect, useId, useState } from 'react';
import { Icon, usePortal } from './ui';
import { BLOCKED, canInstall, here, hintFits, hintSeen, hintShown, install, IOS, onOffer, pushPage, turnOff, turnOn, type Here, type PushPage } from './push';

/** Safari's Share button, as it looks. */
const Share = () => <svg className="i share" viewBox="0 0 24 24" aria-hidden><path d="M8.5 9.5H6.5v11h11v-11h-2M12 14V3M8.5 6.5 12 3l3.5 3.5" /></svg>;
const Bell = () => <svg className="i" viewBox="0 0 24 24" aria-hidden><path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15zM10 20.5h4" /></svg>;
const IPHONE = /iPhone|iPod/.test(navigator.userAgent);
/** How to put the portal on an iPhone's Home Screen. */
export const Steps = () => <ol className="addsteps">
  <li>Tap <b>Share</b> <Share /><span className="sr"> (the square with the arrow)</span> {IPHONE ? 'at the bottom of Safari' : 'at the top of Safari'}.</li>
  <li>Choose <b>Add to Home Screen</b>, then <b>Add</b>.</li>
  <li>Open <b>gerz.dev</b> from your Home Screen and sign in once more. Then turn on <b>Get notified</b> under <b>More</b>.</li>
</ol>;

/** Decided once per visit: shown on the first visit where it fits, never on a later one (push.ts hintShown). */
let shows: boolean | null = null;
/**
 * A quiet card on the home page: the portal can live on their Home Screen and tell them when there is news. Once, dismissable, never in the way.
 * On an iPhone it says how (Share, Add to Home Screen); where Chrome offers its own dialog (Android), one button opens it.
 */
export function AppHint() {
  const [, redraw] = useState(0), [how, setHow] = useState(false), [added, setAdded] = useState(false), id = useId();
  useEffect(() => onOffer(() => redraw((n) => n + 1)), []);
  if (shows === null && hintFits()) shows = !hintSeen();
  useEffect(() => { if (shows) hintShown(); });
  if (!shows || (!IOS && !canInstall() && !added)) return null;
  const close = () => { shows = false; redraw((n) => n + 1); };
  return <section className="sheet apphint" aria-labelledby={id}><div className="ah">
    <img src="/apple-touch-icon.png" width="48" height="48" alt="" />
    <h2 id={id}>{added ? 'It is on your Home Screen now.' : 'Add this page to your Home Screen to get updates.'}</h2>
    <div className="more">
      <p>{added ? 'Open gerz.dev from there and sign in once more. Then turn on Get notified under More.' : 'It opens like an app, and we can let you know when there is news.'}</p>
      {!added && (IOS ? (how ? <Steps /> : <button type="button" className="link" onClick={() => setHow(true)} aria-expanded={how}>Show me how</button>)
        : <button type="button" className="calm" onClick={async () => { if (await install().catch(() => false)) setAdded(true); else close(); }}><Icon n="plus" />Add to Home Screen</button>)}
    </div>
    <button type="button" className="ic" onClick={close} aria-label="Close"><Icon n="x" /></button>
  </div>  </section>;
}

/** "Get notified" in their account: notifications on this device, when there is news from us. Nothing shows until the server has its keys, nor for Alex looking from the admin. */
export function Notify() {
  const { say } = usePortal(), [p, setP] = useState<PushPage | null>(null), [h, setH] = useState<Here | null>(null), [busy, setBusy] = useState(false), [err, setErr] = useState(''), id = useId();
  useEffect(() => { let live = true; pushPage().then(async (x) => { const s = x && (await here(x)); if (live) { setP(x); setH(s); } }); return () => { live = false; }; }, []);
  if (!p || !h) return null;
  const on = h === 'on', can = h === 'on' || h === 'off';
  const flip = async () => {
    if (busy || !can) return;
    setBusy(true); setErr('');
    try {
      const next = on ? await turnOff() : await turnOn(p.key); // turnOn asks for permission first, right from the tap.
      setP(next); setH(await here(next)); say(on ? 'Notifications are off on this device.' : 'Notifications are on. We let you know when there is news.');
    } catch (e) { setErr((e as Error).message || "That didn't work. Please try again."); setH(await here(p)); } finally { setBusy(false); }
  };
  const text = h === 'home' ? 'On an iPhone, notifications come to gerz.dev on your Home Screen. Add it there first:'
    : h === 'none' ? "This browser can't show notifications. We still email you about everything."
      : h === 'blocked' ? BLOCKED
        : 'When we write to you, a change is ready, or a payment is due. The details stay in here, not on your lock screen.';
  return <section className="notify" aria-labelledby={id}>
    <div className="rows"><div className="row sw">
      <Bell /><span className="t"><b id={id}>Get notified</b><span>{text}</span></span>
      <button type="button" role="switch" aria-checked={on} aria-labelledby={id} aria-disabled={!can || busy || undefined} className="switch" onClick={flip}><i /></button>
    </div></div>
    {h === 'home' && <div className="sheet notify-how"><Steps /></div>}
    {err && <p className="err" role="alert">{err}</p>}
  </section>;
}
