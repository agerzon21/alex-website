import { useState } from 'react';
import { ago, api } from './api';
import './agents.css';
import { later, note, oops, patch, useData } from './store';
import { Block } from './ui';

/**
 * Agent access, on the Assistant page beside Sign out: read-only keys for an agent of Alex's, such as the Claude session that coordinates the work (server/agentkeys.ts).
 * A new key shows once, here, and only in this component: it never goes into the store, so leaving the page or pressing Done forgets it. The server keeps only its hash.
 * Each key says when it was last used, and Switch off ends it for good, after a few seconds with Undo on the note (QA sweep 2). Up to three are on at once.
 */
interface Key { id: number; label: string; created_at: string; last_used_at: string | null; revoked_at: string | null; today: number }
interface Keys { keys: Key[]; most: number; key?: string }
const PATH = 'admin/agent-keys';
const day = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' });
const at = (iso: string) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' });
/** Every key is made with the same label, so its number tells them apart. */
const name = (k: Key) => `${k.label}, key ${k.id}`;
/** ago() says 'now', '5 min', '3 h', a weekday or a date. */
const since = (iso: string) => { const a = ago(iso); return a === 'now' ? 'just now' : / (min|h)$/.test(a) ? `${a} ago` : `on ${a}`; };

export function AgentAccess() {
  const { data } = useData<Keys>(PATH), [shown, setShown] = useState(''), [busy, setBusy] = useState(false), [going, setGoing] = useState<number[]>([]);
  if (!data) return null;
  const on = data.keys.filter((k) => !k.revoked_at), full = on.length >= data.most;
  // What comes back goes into the store without the key.
  const put = ({ key, ...rest }: Keys) => { patch((d, path) => (path === PATH ? rest : d)); return key ?? ''; };
  const make = () => { setBusy(true); api<Keys>(PATH, { label: 'Claude' }).then((r) => setShown(put(r)), oops).finally(() => setBusy(false)); };
  // A key switched off is gone for good, so it goes only once the note with Undo has passed. Until then it stands as "Switching off".
  const back = (k: Key) => setGoing((g) => g.filter((x) => x !== k.id));
  const off = (k: Key) => { setGoing((g) => [...g, k.id]); later(`${name(k)} is switched off. It can't read anything any more.`, () => api<Keys>(`${PATH}/${k.id}/off`, {}).then((r) => { put(r); back(k); }, (e) => { back(k); oops(e); }), () => back(k)); };
  const copy = () => navigator.clipboard.writeText(shown).then(() => note('Copied. Paste it into scripts/agent-key.sh'), () => note('Copying didn\'t work. Select the key and copy it.', { bad: true }));
  const line = (k: Key) => k.revoked_at ? `Switched off ${day(k.revoked_at)}` : [k.last_used_at ? `Last used ${since(k.last_used_at)}${k.today ? `, ${k.today === 1 ? 'once' : `${k.today} times`} today` : ''}` : 'Not used yet', `made ${at(k.created_at)}`].join(', ');
  return <Block title="Agent access" count={on.length}>
    <p className="quiet-line">A read-only key lets an agent, such as the Claude session that coordinates the work, read Today, clients, projects, proposals, money, costs, visitors and the inbox. It can't change, send or delete anything, and a conversation it reads stays unread.</p>
    {shown && <div className="agent-new" role="status">
      <p><b>Copy this key now. It won't be shown again.</b> On your Mac, run scripts/agent-key.sh and paste it there.</p>
      <input readOnly aria-label="The new key" value={shown} onFocus={(e) => e.currentTarget.select()} spellCheck={false} autoComplete="off" />
      <div className="agent-acts"><button className="go" onClick={copy}>Copy</button><button className="btn" onClick={() => setShown('')}>Done</button></div>
    </div>}
    {data.keys.length > 0 && <ul className="rowlist agent-keys">{data.keys.map((k) => <li key={k.id} className={k.revoked_at ? 'off' : ''}><div>
      <span><b>{name(k)}</b><small>{line(k)}</small></span>
      {!k.revoked_at && (going.includes(k.id) ? <small className="agent-going">Switching off…</small> : <button className="btn small" onClick={() => off(k)}>Switch off</button>)}
    </div></li>)}</ul>}
    {full ? <p className="quiet-line">{data.most} keys are on. Switch one off to make another.</p>
      : <div className="agent-acts"><button className="btn" disabled={busy} onClick={make}>{busy ? 'Creating…' : 'Create read-only key'}</button></div>}
  </Block>;
}
