import { useState } from 'react';
import { api } from './api';
import { note, oops, refresh, useData } from './store';
import { local, nameDay } from './time';
import { Block, Dollars } from './ui';

/** The day in New York, as a part of a sentence. */
const since = (iso: string) => { const n = nameDay(local(iso).day); return n === 'Today' || n === 'Yesterday' ? n.toLowerCase() : n; };
interface LineInfo { on: boolean; open: boolean; line_key_at: string | null; line_changes: number | null; line_extra: number | null; included: number; used: number; left: number; extra: number | null; made?: { site: string; key: string } }

/**
 * The direct line of a client in care: their own site's admin sends requests here, signed with a key of its own (server/line.ts).
 * The key is shown once, right after it was made, for the site's settings at its host. A new one turns the old one off.
 */
export function Line({ id, name }: { id: number; name: string }) {
  const { data: d } = useData<LineInfo>(`admin/line/${id}`, 60_000), [made, setMade] = useState<LineInfo['made'] | null>(null), [busy, setBusy] = useState(false), [edit, setEdit] = useState<{ changes: string; extra: number } | null>(null), [sure, setSure] = useState<'key' | 'off' | null>(null);
  if (!d) return null;
  const post = async (body: object, path = '') => { setBusy(true); try { const r = await api<LineInfo>(`admin/line/${id}${path}`, body); refresh(); return r; } catch (e) { oops(e); } finally { setBusy(false); } };
  const key = async () => { setSure(null); const r = await post({}, '/key'); if (r?.made) setMade(r.made); };
  const off = async () => { setSure(null); if (await post({ off: true })) note('The line is closed'); };
  const save = async () => { if (!edit) return; if (await post({ changes: edit.changes.trim() === '' ? null : Number(edit.changes), extra: edit.extra || null })) { setEdit(null); note('Saved'); } };
  const copy = (s: string) => navigator.clipboard.writeText(s).then(() => note('Copied'), () => note('Copying is blocked in this browser. Mark it and copy it yourself', { bad: true }));
  return <Block title="Direct line" className="care line">
    {!d.on ? <p className="quiet-line">SECRET at Vercel is missing or too short, so no site can sign its requests yet.</p>
      : made ? <div className="linekey"><p>Put these two into the settings of {name}'s site at its host, then release it once. They are shown only now.</p>
        <dl><div><dt>GERZ_LINE_SITE</dt><dd><code>{made.site}</code><button className="txt" onClick={() => copy(made.site)}>Copy</button></dd></div><div><dt>GERZ_LINE_KEY</dt><dd><code>{made.key}</code><button className="txt" onClick={() => copy(made.key)}>Copy</button></dd></div></dl>
        <button className="btn small" onClick={() => setMade(null)}>Done</button></div>
      : <p className="carefine"><span>{d.open ? `${name}'s site can ask you directly${d.line_key_at ? `, since ${since(d.line_key_at)}` : ''}.` : `${name}'s site has no key yet. Requests from the portal still arrive.`}</span></p>}
    <div className="careline"><span>Small changes this month<small>{d.used} of {d.included} used{d.left === 0 ? '. More are extra' : ''}{d.extra ? `, $${d.extra} each` : d.left === 0 ? ', and you tell them the price first' : ''}</small></span>
      {!edit && <div><button className="txt" onClick={() => setEdit({ changes: d.line_changes == null ? '' : String(d.line_changes), extra: d.line_extra ?? 0 })}>Change</button></div>}</div>
    {edit && <form className="lineedit" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <label><span>Small changes a month<small>Empty: 2, as for everybody</small></span><input inputMode="numeric" value={edit.changes} placeholder="2" onChange={(e) => setEdit({ ...edit, changes: e.target.value.replace(/\D/g, '').slice(0, 2) })} /></label>
      <label><span>Price for one more<small>Empty: you tell them first</small></span><Dollars label="Price for one more" value={edit.extra} set={(extra) => setEdit({ ...edit, extra })} /></label>
      <div className="acts"><button type="button" className="btn small" onClick={() => setEdit(null)}>Cancel</button><button className="go" disabled={busy}>Save</button></div></form>}
    {d.on && !made && (sure ? <div className="careline" role="group" aria-label="Are you sure?"><span>{sure === 'off' ? `${name}'s site can no longer send requests. The portal still works.` : `The key on ${name}'s site stops working at once.`}</span><div><button className="txt" onClick={() => setSure(null)}>Not now</button><button className="btn small" disabled={busy} onClick={sure === 'off' ? off : key}>{sure === 'off' ? 'Close the line' : 'Make a new key'}</button></div></div>
      : <div className="careline"><span>{d.open ? 'A new key turns the old one off.' : 'Make the key on the day of handover.'}</span><div>{d.open && <button className="txt" disabled={busy} onClick={() => setSure('off')}>Close the line</button>}<button className="btn small" disabled={busy} onClick={d.open ? () => setSure('key') : key}>{d.open ? 'New key' : 'Make the key'}</button></div></div>)}
  </Block>;
}
