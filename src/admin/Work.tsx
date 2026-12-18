import { useState } from 'react';
import type { Request } from '../shared/platform';
import type { Work as Info } from '../shared/worker';
import { api } from './api';
import { note, oops, refresh, useData } from './store';
import { since } from './time';
import { Area } from './ui';
import { WithMic } from './Mic';

const NOW = { request: 'The assistant is preparing a preview. That takes about 10 minutes.', publish: 'It is going live. That takes a few minutes.', undo: 'It is being taken back. That takes a few minutes.' };
/** What the worker does with this request, and the buttons for it. Shows nothing while the worker isn't connected. */
export function Work({ r }: { r: Request }) {
  const { data: w } = useData<Info>(`admin/worker/${r.id}`, 10_000), [open, setOpen] = useState<'plan' | 'undo' | null>(null), [plan, setPlan] = useState(''), [busy, setBusy] = useState(false);
  if (!w?.on) return null;
  const send = async (what: 'start' | 'undo', body: object, said: string) => { setBusy(true); try { await api(`admin/worker/${r.id}/${what}`, body); note(said); setOpen(null); } catch (e) { oops(e); } refresh(); setBusy(false); };
  const start = (p = '') => send('start', p ? { plan: p } : {}, 'The assistant is on it'), watch = w.url && <a className="btn small" href={w.url} target="_blank" rel="noreferrer">Watch</a>;
  if (w.now) return <div className="going" role="status"><p><b>{NOW[w.now]}</b> {w.since && `Started ${since(w.since)}.`}</p>{watch}</div>;
  if (open === 'undo') return <div className="going" role="group" aria-label="Before it is undone"><p><b>Take this change back?</b> The site goes back to how it was before. {r.person} is not told, so write to them if they should know.</p><button className="btn small" onClick={() => setOpen(null)}>Not now</button><button className="btn small" disabled={busy} onClick={() => send('undo', { commit: w.can.undo }, 'It is being taken back')}>Yes, undo it</button></div>;
  if (open === 'plan') return <div className="going"><div style={{ flex: 1, minWidth: 220 }}><WithMic><Area autoFocus value={plan} min={2} onChange={(e) => setPlan(e.target.value)} aria-label="What the assistant should change" placeholder="What exactly should change, and to what?" /></WithMic></div><button className="btn small" onClick={() => setOpen(null)}>Cancel</button><button className="btn small" disabled={busy || plan.trim().length < 5} onClick={() => start(plan.trim())}>Start</button></div>;
  if (!w.problem && !w.stale && !w.can.start && !w.can.undo) return null;
  return (
    <div className="going">
      <p>{w.stale ? <><b>This preview is out of date.</b> Something else went live since. Prepare it again.</> : w.problem ? <><b>The last try didn't work.</b> {w.problem}</> : w.can.undo ? 'This is live.' : r.status === 'ready' ? 'Not quite right?' : 'The assistant can prepare this.'}</p>
      {w.problem && watch}
      {w.can.start && <button className="btn small" disabled={busy} onClick={() => (w.stale || r.level === 'simple' && r.status !== 'ready' ? start() : setOpen('plan'))}>{w.stale || r.status === 'ready' || w.problem ? 'Prepare it again' : 'Let the assistant do it'}</button>}
      {w.can.undo && <button className="btn small" disabled={busy} onClick={() => setOpen('undo')}>Undo</button>}
    </div>
  );
}
