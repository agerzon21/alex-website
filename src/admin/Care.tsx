import { useState } from 'react';
import type { CareInfo } from '../shared/platform';
import { api } from './api';
import { putReply } from './desk';
import { note, oops, refresh, useData } from './store';
import { between, clock, local, nameDay, shortDay, today } from './time';
import { Block, DateField, Icon } from './ui';
import { go } from './where';
import './care.css';

const when = (iso: string) => { const l = local(iso); return l.day !== today() ? nameDay(l.day).replace('Yesterday', 'yesterday') : l.min < 720 ? 'this morning' : `today at ${clock(l.min)}`; };
function useCare(id: number | null) {
  const { data: d } = useData<CareInfo>(id ? `admin/care/${id}` : null, 60_000), [busy, setBusy] = useState(false);
  const open = async () => { setBusy(true); try { const r = await api<{ thread: number; text: string; fresh: boolean }>(`admin/care/${id}/note`, {}); if (r.fresh) putReply(r.thread, r.text); else go(String(r.thread)); } catch (e) { oops(e); } setBusy(false); };
  const skip = async () => { try { await api(`admin/care/${id}/skip`, {}); note(`No note about ${d!.note} this time`); refresh(); } catch (e) { oops(e); } };
  const backup = async (backup_on: string | null, undo = false) => { const before = d!.backup_on; try { await api(`admin/care/${id}`, { backup_on }); if (!undo) note(backup_on ? 'Backup noted' : 'Date removed', { undo: () => backup(before, true) }); refresh(); } catch (e) { oops(e); } };
  return { d, busy, open, skip, backup };
}
/** What care needs from Alex, for the card at the top of the project: null while there is nothing. */
export function useCareNext(id: number | null): { text: string; act: string; go: () => void; busy: boolean } | null {
  const { d, busy, open, backup } = useCare(id);
  return d?.site?.state === 'bad' ? null : d?.note ? { text: `The note about ${d.note} is ready`, act: 'Read it', go: open, busy } : d?.backup_late ? { text: 'Time for a backup', act: 'Backup is made', go: () => backup(today()), busy } : null;
}
/** On the page of a live project with care: how its site does, when the last backup was made, and the note about the month. Quiet while all is well. */
export function Care({ id, name }: { id: number; name: string }) {
  const { d, busy, open, skip, backup } = useCare(id), s = d?.site;
  if (!d) return null;
  const more = s?.state === 'ok' ? [s.ms != null && `It answered in ${(s.ms / 1000).toFixed(1)} seconds.`, s.cert_until && `Certificate until ${shortDay(s.cert_until)}.`, s.domain_until && `Address until ${shortDay(s.domain_until)}.`].filter(Boolean).join(' ') : '';
  return <Block title="Care" className="care">
    {!d.url ? <p className="quiet-line">Without a web address, there is nothing to check every day.</p> : !s ? <p className="quiet-line">The first daily check is still to come.</p>
      : s.state === 'bad' ? <><p><b className="late">{s.wrong}</b></p><p className="soft">Since {when(s.since)}, checked {when(s.at)}. {s.todo}</p></>
        : <p className="carefine">{s.state === 'ok' && <Icon n="check" s={18} />}<span>Checked {when(s.at)}{s.state === 'ok' ? ', fine' : ''}</span></p>}
    {more && <p className="soft">{more}</p>}
    {s?.state !== 'bad' && s?.notes.map((x) => <p key={x} className="soft">{x}</p>)}
    <div className="careline"><span>Last backup on{d.backup_late && <small className="late">{d.backup_on ? `${between(d.backup_on, today())} days ago` : 'Due now'}</small>}</span><DateField className="inline" label="Last backup on" none="Not noted" value={d.backup_on} set={(v) => backup(v)} /></div>
    {d.note && <div className="careline"><span>The note about {d.note} is ready. {name} gets it when you send it.</span><div><button className="btn small" disabled={busy} onClick={open}>Read it</button><button className="txt" onClick={skip}>Skip</button></div></div>}
  </Block>;
}
