import { useState } from 'react';
import { api } from './api';
import { note, oops, refresh, useData } from './store';
import { clock, local, nameDay, since, today } from './time';
import { Block } from './ui';
import './watch.css';

interface Problem { key: string; bad: boolean; title: string; means: string; todo: string; since: string; told: boolean }
interface State { at: string | null; missed: boolean; checks: { name: string; said: string }[]; problems: Problem[]; /** Whether this place writes emails to Alex at all. */ mails: boolean }
const useWatch = () => useData<State>('admin/watch', 60_000).data;
const at = (iso: string) => { const l = local(iso); return `${l.day === today() ? '' : `${nameDay(l.day)}, `}${clock(l.min)}`; };
function Again({ className = 'txt' }: { className?: string }) {
  const [busy, setBusy] = useState(false);
  const look = async () => { setBusy(true); try { const s = await api<State>('admin/watch', {}); if (!s.problems.length) note('All checks passed'); refresh(); } catch (e) { oops(e); } setBusy(false); };
  return <button className={className} disabled={busy} onClick={look}>{busy ? 'Checking, up to a minute' : 'Check again now'}</button>;
}
/** On top of Today. Nothing at all while everything works. */
export function Alarm() {
  const d = useWatch(), l = d?.problems ?? [];
  if (!l.length) return null;
  const bad = l.filter((p) => p.bad), mail = l.some((p) => p.key === 'email' || p.key === 'notice');
  return <section className={`alarm${bad.length ? '' : ' mild'}`} role="alert"><header><h2>{bad.length ? (bad.length === 1 ? 'Something is broken' : `${bad.length} things are broken`) : 'Worth a look'}</h2><Again /></header>
    <ul>{l.map((p) => <li key={p.key}><b>{p.title}</b><p>{p.means}</p><p className="do">{p.todo}</p><p>Noticed {since(p.since)}.{d!.mails && !p.told && (mail ? ' This could not be emailed to you.' : ' The email about this has not gone out.')}</p></li>)}</ul></section>;
}
const NAME: Record<string, string> = { database: 'Database', form: 'Idea form', email: 'Email', notice: 'Emails to you', limit: 'Daily email limit', lost: 'Delivery', incoming: 'Incoming email', assistant: 'Assistant', instagram: 'Instagram', whatsapp: 'WhatsApp', budget: 'Its monthly budget', requests: 'Change requests', payments: 'Payments', site: 'Pages', hourly: 'Every hour', care: 'Client sites', errors: 'Errors' };
/** At the very end of Today: when everything was last looked at. */
export function Checked() {
  const d = useWatch();
  if (!d) return null;
  if (!d.at) return <p className="checked">The daily check hasn't run yet. <Again /></p>;
  return <details className="checked"><summary>{d.missed ? `The daily check last ran ${at(d.at)}` : d.problems.length ? `Last checked ${at(d.at)}` : `All checks passed, ${at(d.at)}`}</summary><ul>{d.checks.map((c) => <li key={c.name}><b>{NAME[c.name] ?? c.name}</b><span>{c.said}</span></li>)}</ul><Again /></details>;
}

const size = (n: number) => (n < 1e6 ? 'under 1 MB of files' : `${Math.round(n / 1e6)} MB of files`);
/** Everything in one file for Alex's own computer. Large ones come in parts, one after the other. */
export function Everything() {
  const { data: d } = useData<{ parts: number; bytes: number; last: string | null }>('admin/backup'), [busy, setBusy] = useState(false);
  const get = async () => {
    setBusy(true);
    try {
      const { parts } = await api<{ parts: number }>('admin/backup');
      for (let n = 1; n <= parts; n++) {
        const a = document.createElement('a'); a.href = `/api/admin/backup?part=${n}`; a.download = ''; document.body.append(a); a.click(); a.remove();
        if (n < parts) await new Promise((ok) => setTimeout(ok, 2500));
      }
      note(parts > 1 ? `${parts} files are being saved. Keep them together. If the browser asks, allow several downloads.` : 'Your copy is being saved to your downloads'); setTimeout(refresh, 5000);
    } catch (e) { oops(e); }
    setBusy(false);
  };
  return <Block title="Your own copy"><div className="everything"><p className="quiet-line">Clients, messages, proposals, projects, settings and all files{d ? ` (${size(d.bytes)}${d.parts > 1 ? `, in ${d.parts} parts` : ''})` : ''}. {d && (d.last ? `Last saved ${since(d.last)}. ` : 'Never saved so far. ')}Once a month is a good habit. It holds private data, so keep it where only you can open it.</p><button className="btn" onClick={get} disabled={busy}>Download everything</button></div></Block>;
}
