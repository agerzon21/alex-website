import { useEffect, useState } from 'react';
import type { AccessLine, ClientAccess } from '../shared/access';
import { byLogin } from '../shared/secretbox';
import { ApiError, call, near } from './api';
import { Go, Icon, Row, Top, usePortal } from './ui';
import './access.css';

/** What we ask for, read once per page. The list is small and changes only when somebody does something. */
function useAccess() {
  const [d, setD] = useState<ClientAccess | null>(null), { say } = usePortal();
  useEffect(() => { let on = true; call<ClientAccess>('access').then((x) => on && setD(x), (e) => on && (e as ApiError).status !== 401 && say((e as ApiError).message, true)); return () => { on = false; }; }, [say]);
  return [d, setD] as const;
}
/** "today", "yesterday" or "on Dec 19". */
const on = (s: string) => { const t = near(s); return /^(today|yesterday|tomorrow)$/.test(t) ? t : `on ${t}`; };
const toDo = (d: ClientAccess | null, id?: number) => d?.projects.filter((p) => id === undefined || p.id === id).flatMap((p) => (p.handoff ? [] : p.lines)) ?? [];

/** The invites of the chosen project: to send, and sent but not confirmed yet. Null while it loads. */
export function useAccessToDo() {
  const { project } = usePortal(), [d] = useAccess(), mine = toDo(d, project?.id);
  return d && { ask: mine.filter((l) => l.state === 'asked').length, wait: mine.filter((l) => l.state === 'sent').length, any: d.projects.length > 0 };
}
type ToDo = ReturnType<typeof useAccessToDo>;
/** On Home and under More: a row to the list, while there is something on it. */
export function AccessRow({ n, always = false, wrap = false }: { n: ToDo; always?: boolean; /** In a list of its own. */ wrap?: boolean }) {
  if (!n || (!n.ask && !n.wait && !(always && n.any))) return null;
  const row = <Row href="#access" icon="door" title={n.ask ? 'Give access' : 'Access'} text={n.ask ? (n.ask === 1 ? 'One invite to send' : `${n.ask} invites to send`) : n.wait ? 'Sent. Waiting for us to confirm' : 'What we have access to'} dot={n.ask > 0} />;
  return wrap ? <div className="rows acc-row">{row}</div> : row;
}
/** On Home, when nothing else waits for them: the invites are their turn. */
export const AccessTurn = ({ ask }: { ask: number }) => <section className="sheet turn" aria-labelledby="turn"><p className="tag" id="turn"><b>Your turn</b></p><div className="try"><h2>{ask === 1 ? 'One invite to send' : `${ask} invites to send`}</h2><p>About a minute each.</p><div className="acts"><Go href="#access">Give access</Go></div></div></section>;
/** Under More, with its own reading. */
export const AccessMore = () => <AccessRow n={useAccessToDo()} always />;

/** The page: each invite we ask for, with steps for that service. They say when it is sent; Alex confirms when it arrives. */
export default function Access() {
  const [d, setD] = useAccess(), { say } = usePortal(), [busy, setBusy] = useState(0);
  const tick = async (l: AccessLine, sent: boolean) => {
    setBusy(l.id);
    try { setD(await call<ClientAccess>(`access/${l.id}/sent`, { sent })); say(sent ? "Thank you. We'll confirm when it arrives." : 'Marked as not sent yet.'); } catch (e) { if ((e as ApiError).status !== 401) say((e as ApiError).message, true); } finally { setBusy(0); }
  };
  const many = (d?.projects.length ?? 0) > 1;
  return <>
    <Top title="Access" sub="Invite us into your own accounts. You can remove us any time." back={['#', 'Home']} />
    <div className="wide body acc">
      <p className="acc-never"><Icon n="check" /><span>No passwords or keys in messages. An invite is best.</span></p>
      {!d ? <p className="soft" role="status">One moment.</p> : !d.projects.length ? <section className="sheet"><h2>Nothing to do here.</h2><p>When we need access to an account, it shows up here.</p></section>
        : d.projects.map((p) => <section className="group" key={p.id}>
          {many && <h2>{p.name}</h2>}
          {p.handoff && <div className="sheet acc-done"><h3>Handed back {on(p.handoff.done_on)}.</h3><ul>{p.lines.map((l) => <li key={l.id} className={l.removed_on ? 'gone' : 'stays'}><Icon n={l.removed_on ? 'check' : 'more'} /><span><b>{l.name}</b>{l.removed_on ? `Removed ${on(l.removed_on)}` : `Stays: ${l.why}`}</span></li>)}</ul></div>}
          {!p.handoff && p.lines.map((l) => <Line key={l.id} l={l} busy={busy === l.id} tick={tick} />)}
        </section>)}
      {d && <p className="acc-foot"><Icon n="lock" /><span>An account that can't invite us, like a test login for the app stores? <a className="link" href="#send-login">Send us a login</a></span></p>}
    </div>
  </>;
}

function Line({ l, busy, tick }: { l: AccessLine; busy: boolean; tick: (l: AccessLine, sent: boolean) => void }) {
  const link = l.service === 'login', state = l.state === 'asked' ? 'To do' : l.state === 'sent' ? 'Sent' : l.state === 'got' ? 'Done' : 'Given back';
  return <article className={`sheet acc-line acc-${l.state}`} aria-labelledby={`acc${l.id}`}>
    <p className="tag"><b id={`acc${l.id}`}>{l.name}</b><span className={`acc-badge ${l.state}`}>{state}</span></p>
    {l.role && <p className="acc-role">We get: {l.role}</p>}
    {l.state === 'asked' && l.how.length > 0 && <details className="acc-how"><summary><span>How?</span><Icon n="down" /></summary><ol className="acc-steps">{l.how.map((s, i) => <li key={i}>{s}</li>)}</ol></details>}
    {(l.state === 'asked' || l.state === 'sent') && byLogin(l.service) && <p className="acc-login"><Icon n="lock" /><a className="link" href={`#send-login/${l.id}`}>{(l.service as string) === 'login' ? 'Send the test login here, locked' : "Can't invite us? Send us a login"}</a></p>}
    {l.state === 'asked' && <div className="acts"><Go icon="check" busy={busy} onClick={() => tick(l, true)}>{link ? 'I sent the link' : 'I sent the invite'}</Go></div>}
    {l.state === 'sent' && <><p className="acc-said">Sent {on(l.sent_on!)}. We'll confirm when it arrives.</p><button className="link" disabled={busy} onClick={() => tick(l, false)}>I haven't sent it yet</button></>}
    {l.state === 'got' && <p className="acc-said">We have it since {near(l.got_on!)}. {l.why ? `It stays after the project: ${l.why}` : 'You remove us at the end.'}</p>}
    {l.state === 'removed' && <p className="acc-said">Given back {on(l.removed_on!)}.</p>}
  </article>;
}
