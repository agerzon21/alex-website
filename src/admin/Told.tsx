import { Fragment, useState } from 'react';
import { api } from './api';
import { note, oops, refresh, useData } from './store';
import { since } from './time';
import { Block, Icon } from './ui';

interface State { on: boolean; address: string; user: string; /** When Google last fetched the list, and how many lines it had. */ at: string | null; lines: number; password?: string }
const copy = (what: string, text: string) => navigator.clipboard.writeText(text).then(() => note(`${what} copied`), () => note('Copying is blocked in this browser. Mark the text and copy it yourself', { bad: true }));
/** Google Ads may fetch which ad clicks led to an inquiry (server/clicks.ts). Off until there is a password, which shows once, here. */
export default function Told() {
  const { data: d } = useData<State>('admin/google', 60_000), [password, setPassword] = useState(''), [sure, setSure] = useState<'' | 'new' | 'off'>(''), [busy, setBusy] = useState(false);
  if (!d) return null;
  const set = async (on: boolean) => { setBusy(true); try { setPassword((await api<State>('admin/google', { on })).password ?? ''); if (!on) note('Off. Google gets nothing any more'); refresh(); } catch (e) { oops(e); } setSure(''); setBusy(false); };
  const rows: [string, string][] = [['Address', d.address], ['User name', d.user], ...(password ? [['Password', password] as [string, string]] : [])];
  return <Block title="Tell Google about inquiries" className="vz-told">
    <p>{d.on ? 'On. Google Ads hears' : 'Off. With a password, Google Ads can fetch'} which ad clicks led to an inquiry: the click's number, the time and a code that only marks the line.</p>
    {d.on && <dl>{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v.split('/').map((x, i) => <Fragment key={i}>{i > 0 && <>/<wbr /></>}{x}</Fragment>)}</dd><button type="button" className="ico" aria-label={`Copy: ${k}`} title="Copy" onClick={() => copy(k, v)}><Icon n="copy" s={19} /></button></div>)}</dl>}
    {password && <p role="status"><b>Copy the password now.</b> It won't be shown again.</p>}
    {sure ? <div className="actions"><button className="go" disabled={busy} onClick={() => set(sure === 'new')}>{sure === 'new' ? 'Yes, replace it' : 'Yes, turn it off'}</button><button className="btn" onClick={() => setSure('')}>Cancel</button><span className="soft">{sure === 'new' ? 'The old password stops working at once.' : 'Google can no longer fetch anything.'}</span></div>
      : <div className="actions">{d.on ? <><button className="btn" onClick={() => setSure('new')}>New password</button><button className="btn" onClick={() => setSure('off')}>Turn it off</button></> : <button className="go" disabled={busy} onClick={() => set(true)}>Create password</button>}</div>}
    {d.on && <p className="vz-note">{d.at ? `Google last fetched it ${since(d.at)}: ${d.lines === 1 ? '1 line' : `${d.lines} lines`}.` : "Google hasn't fetched it yet."}</p>}
  </Block>;
}
