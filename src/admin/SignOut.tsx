import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon, Menu, Sheet } from './ui';
import { lost, unsent } from './wipe';

/**
 * Signing out, in three places: the Assistant page (both ways, one under the other), the account row at the bottom of the rail on a computer, and More on a phone.
 * Here signs out this browser. Everywhere ends every session: every phone, laptop and Home Screen app, this one too. For a lost phone or a laptop that was shared.
 * One question before everywhere, the same in each place, because coming back needs a code from the mailbox. It says so when a reply or a change that only this device has would go (wipe.ts).
 * Signing out here asks only then (LeaveHere).
 */
type Out = { here: () => void; everywhere: () => Promise<unknown> };
const ASK = 'Sign out on every device?', WHAT = 'Your phone, your laptops and the app on your Home Screen, this one too. To come back in, you get a code by email. Notifications stop too, until you turn them on again.';

/** The two answers. While the sign-out is on its way, neither can be pressed again and the question stays. */
function Answers({ go, cancel, busy, setBusy, label = 'Sign out everywhere' }: { go: () => Promise<unknown>; cancel: () => void; busy: boolean; setBusy: (b: boolean) => void; label?: string }) {
  return <div className="actions"><button className="go" disabled={busy} onClick={() => { setBusy(true); go().finally(() => setBusy(false)); }}>{busy ? 'Signing out…' : label}</button><button className="btn" disabled={busy} onClick={cancel}>Not now</button></div>;
}
/** What would go with this device's sign-in, read when the question opens. */
const Lost = ({ className }: { className?: string }) => { const [l] = useState(() => lost(unsent())); return l ? <p className={className}><b>{l}</b></p> : null; };

/** Signing out here, when a reply or a change that only this device has would go: one question first. */
export function LeaveHere({ words, go, close }: { words: string; go: () => Promise<unknown>; close: () => void }) {
  const [busy, setBusy] = useState(false), back = useRef(document.activeElement as HTMLElement | null);
  const shut = () => { if (busy) return; close(); requestAnimationFrame(() => back.current?.focus()); };
  return createPortal(<Sheet title="Sign out on this device?" close={shut}><p className="sheetwords"><b>{words}</b> Signed out, this browser keeps nothing about your clients.</p><Answers go={go} cancel={shut} busy={busy} setBusy={setBusy} label="Sign out" /></Sheet>, document.body);
}

/** On the Assistant page: two buttons, and the question in their place. */
export function SignOut({ here, everywhere }: Out) {
  const [sure, setSure] = useState(false), [busy, setBusy] = useState(false), back = useRef<HTMLButtonElement>(null), ask = useRef<HTMLDivElement>(null);
  const cancel = () => { setSure(false); requestAnimationFrame(() => back.current?.focus()); };
  // The whole question in the middle of the screen, where the tab bar of a phone covers none of it.
  useLayoutEffect(() => { if (!sure) return; ask.current?.scrollIntoView({ block: 'center' }); ask.current?.querySelector<HTMLButtonElement>('.go')?.focus({ preventScroll: true }); }, [sure]);
  if (sure) return (
    <div ref={ask} className="second signall" role="group" aria-labelledby="signall" onKeyDown={(e) => { if (e.key === 'Escape' && !busy) cancel(); }}>
      <div><h2 id="signall">{ASK}</h2><p>{WHAT}</p><Lost /></div>
      <Answers go={everywhere} cancel={cancel} busy={busy} setBusy={setBusy} />
    </div>
  );
  return <div className="signouts"><button className="btn" onClick={here}><Icon n="exit" s={18} />Sign out on this device</button><button ref={back} className="btn" onClick={() => setSure(true)}>Sign out everywhere</button></div>;
}

/**
 * The account row at the bottom of the rail: who is signed in, and a small menu with both ways out. A narrow rail shows only the door, with the address in its name and tooltip; the menu shows it whole.
 * Everywhere asks the same question in a window, which gives the focus back to this row when it closes. The window lies outside the dark rail, so it takes none of its colors.
 */
export function Account({ email, here, everywhere }: Out & { email: string }) {
  const [sure, setSure] = useState(false), [busy, setBusy] = useState(false), row = useRef<HTMLDivElement>(null);
  const close = () => { if (busy) return; setSure(false); requestAnimationFrame(() => row.current?.querySelector('button')?.focus()); };
  const items = [{ v: 'here', label: 'Sign out on this device' }, { v: 'all', label: 'Sign out everywhere', hint: 'Every phone, laptop and app' }];
  return <div className="railme" ref={row}>
    <Menu items={items} choose={(v) => (v === 'all' ? setSure(true) : here())} label={email ? `Signed in as ${email}. Sign out` : 'Sign out'} head={email ? <p className="pophead">Signed in as<b>{email}</b></p> : undefined} className="railout" right={false}>{email && <span>{email}</span>}<Icon n="exit" s={20} /></Menu>
    {sure && createPortal(<Sheet title={ASK} close={close}><p className="sheetwords">{WHAT}</p><Lost className="sheetwords" /><Answers go={everywhere} cancel={close} busy={busy} setBusy={setBusy} /></Sheet>, document.body)}
  </div>;
}
