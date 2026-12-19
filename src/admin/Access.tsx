import { useState, type FormEvent } from 'react';
import { howTo, secretIn, SECRET_REFUSED, SERVICES, serviceOf, settled, TEMPLATES, type AccessPage, type AccessState, type Accounts, type AdminLine, type Service } from '../shared/access';
import { api } from './api';
import { note, oops, refresh, useData } from './store';
import { shortDay, today } from './time';
import { Area, Block, Bones, DateField, Field, Icon, Loading, Menu, Seg, Select, Sheet, Trouble } from './ui';
import './access.css';

const STATE: Record<AccessState, string> = { asked: 'Asked', sent: 'Invite sent', got: 'Got it', removed: 'Removed' };
const stateName = (l: AdminLine) => (l.state !== 'removed' && l.why.trim() ? 'Stays' : STATE[l.state]);
const dates = (l: AdminLine) => [['Asked', l.asked_on], ['sent', l.sent_on], ['got', l.got_on], ['removed', l.removed_on]].filter(([, d]) => d).map(([w, d]) => `${w} ${shortDay(d!)}`).join(' · ');
/** What Alex types is checked here as well, so a pasted key is never even sent. The server checks again. */
const leak = (...t: string[]) => t.map((x) => secretIn(x)).find(Boolean) ?? null;
const copy = (s: string) => navigator.clipboard.writeText(s).then(() => note('Copied'), () => note('Copying is blocked in this browser. Mark it and copy it yourself', { bad: true }));

/**
 * The access list of one project (server/access.ts): which invites we asked for, got and gave back, each with its day.
 * The client sees the same lines in the portal, with steps for each service, and says when an invite is sent. Never a password or a key.
 */
export function Access({ id, name }: { id: number; name: string }) {
  const path = `admin/access/${id}`, { data: d } = useData<AccessPage>(path, 60_000), [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<AdminLine | 'new' | null>(null), [hand, setHand] = useState(false), [names, setNames] = useState(false);
  if (!d) return null;
  const post = async (more: string, body: object, said?: string) => { setBusy(true); try { const r = await api<AccessPage>(`${path}${more}`, body); refresh(); if (said) note(said); return r; } catch (e) { oops(e); return null; } finally { setBusy(false); } };
  const fill = (t: string) => post('', { template: t }, 'The list is filled');
  const move = (l: AdminLine, state: AccessState, said: string) => post(`/lines/${l.id}`, { state }, said);
  const add = (v: string) => (v === 'line' ? setOpen('new') : fill(v));
  const menu = [...TEMPLATES.map((t) => ({ v: t.key, label: t.name, hint: t.hint })), { v: 'line', label: 'One line', hint: 'Any service' }];
  // The stores' steps say "choose <the app> only". A name made from a long proposal title reads badly there (the walk after G-101, December 18, 2026).
  const unnamed = !d.app_name?.trim() && (d.name.length > 30 || /[:,]/.test(d.name)) && d.lines.some((l) => ['apple', 'google', 'expo', 'login'].includes(l.service) && !l.step.trim() && l.state === 'asked');
  const noGithub = !d.accounts.github && d.lines.some((l) => l.service === 'github' && !l.step.trim() && l.state === 'asked');
  return <Block title="Access" count={d.lines.length} className="access" act={<Menu label="Add to the access list" items={menu} choose={add} className="txt" right>Add</Menu>}>
    {!d.lines.length ? <><p className="quiet-line">Which invites {name} sends us, and which we give back at the end. One tap fills the list:</p>
      <div className="acc-fill">{TEMPLATES.map((t) => <button key={t.key} className="btn small" disabled={busy} onClick={() => fill(t.key)}><Icon n="plus" s={16} />{t.name}</button>)}</div></>
      : <ul className="acc-list">{d.lines.map((l) => <li key={l.id} className={`acc-${l.state}`}>
        <button className="acc-text" onClick={() => setOpen(l)}><b>{l.name}</b>{l.role && <small>{l.role}</small>}<small className="acc-days">{dates(l)}</small>{l.why.trim() && l.state !== 'removed' && <small>Stays: {l.why}</small>}{l.note && <small className="acc-note">{l.note}</small>}</button>
        <div className="acc-act"><span className={`acc-state ${l.state !== 'removed' && l.why.trim() ? 'stays' : l.state}`}>{stateName(l)}</span>
          {l.state === 'sent' ? <button className="go small" disabled={busy} onClick={() => move(l, 'got', `Got it: ${l.name}`)}>Got it</button>
            : l.state === 'asked' ? <button className="btn small" disabled={busy} onClick={() => move(l, 'got', `Got it: ${l.name}`)}>Got it</button>
              : l.state === 'got' ? <button className="btn small" disabled={busy} onClick={() => move(l, 'removed', `Removed: ${l.name}`)}>Mark removed</button> : null}</div>
      </li>)}</ul>}
    {unnamed && <AppName id={id} now={d.name} name={name} />}
    {noGithub && <p className="acc-warn"><Icon n="alert" s={18} />Our GitHub name isn't set, so {name} is told to wait for it in Messages. <button className="txt" onClick={() => setNames(true)}>Add it</button></p>}
    {d.phase === 'ended' && d.open > 0 && !d.handoff && <p className="acc-warn"><Icon n="alert" s={18} />The project is over, and {d.open === 1 ? 'one access is' : `${d.open} accesses are`} not given back yet.</p>}
    {d.handoff ? <div className="careline"><span>Handed back on {shortDay(d.handoff.done_on)}.<small>Every access is removed or explained.</small></span><div><button className="txt" onClick={() => copy(d.handoff!.checklist)}>Copy the checklist</button><button className="txt" disabled={busy} onClick={() => post('/handoff', { undo: true }, 'The handoff is open again')}>Undo</button></div></div>
      : d.lines.length > 0 && <div className="careline"><span>{d.open ? `${d.open} not given back yet` : 'Everything is given back or explained.'}<small>{name} sees this list with steps for each service.</small></span><div><button className="txt" onClick={() => setNames(true)}>Our names</button><button className="btn small" onClick={() => setHand(true)}>Hand back</button></div></div>}
    {open && <LineForm key={open === 'new' ? 0 : open.id} line={open === 'new' ? null : open} d={d} path={path} close={() => setOpen(null)} />}
    {hand && <HandBack d={d} path={path} name={name} close={() => setHand(false)} />}
    {names && <Names now={d.accounts} close={() => setNames(false)} />}
  </Block>;
}

/** The app's name in the stores, for the invite steps, right where the list shows that it is missing. Saved on the project (projects.app_name), as under Edit. */
function AppName({ id, now, name }: { id: number; now: string; name: string }) {
  const [v, setV] = useState(''), [busy, setBusy] = useState(false);
  const save = async (e: FormEvent) => { e.preventDefault(); if (!v.trim()) return; setBusy(true); try { await api(`admin/projects/${id}`, { app_name: v.trim() }); refresh(); note('Saved. The steps name it now'); } catch (x) { oops(x); } setBusy(false); };
  return <form className="acc-warn acc-app" onSubmit={save}><Icon n="alert" s={18} /><span>{name} reads “Under Apps, choose {now} only”. The app's name in the stores:</span><input aria-label="The app's name in the stores" value={v} onChange={(e) => setV(e.target.value)} placeholder="For example: QiQ Social" maxLength={80} autoComplete="off" /><button className="btn small" disabled={busy || !v.trim()}>Save</button></form>;
}

function LineForm({ line, d, path, close }: { line: AdminLine | null; d: AccessPage; path: string; close: () => void }) {
  const [f, setF] = useState({ service: (line?.service ?? 'other') as Service, name: line?.name ?? '', role: line?.role ?? '', note: line?.note ?? '', step: line?.step ?? '', why: line?.why ?? '', state: line?.state ?? 'asked' as AccessState, asked_on: line?.asked_on ?? today(), sent_on: line?.sent_on ?? null, got_on: line?.got_on ?? null, removed_on: line?.removed_on ?? null });
  const [busy, setBusy] = useState(false), s = serviceOf(f.service), bad = leak(f.name, f.role, f.note, f.step, f.why), usual = howTo(f.service, d.accounts, d.name);
  // A state sets its own day, and the days after it go, as on the server.
  const state = (v: AccessState) => setF({ ...f, state: v, sent_on: v === 'asked' ? null : f.sent_on ?? (v === 'sent' ? today() : null), got_on: v === 'got' || v === 'removed' ? f.got_on ?? (v === 'got' ? today() : null) : null, removed_on: v === 'removed' ? f.removed_on ?? today() : null });
  const save = async (e: FormEvent) => {
    e.preventDefault(); if (bad) return; setBusy(true);
    const words = { service: f.service, name: f.name.trim() || s.name, role: f.role.trim(), note: f.note.trim(), step: f.step.trim() };
    try {
      if (!line) await api(path, words);
      else await api(`${path}/lines/${line.id}`, { ...words, why: f.why.trim(), state: f.state, asked_on: f.asked_on, sent_on: f.sent_on, got_on: f.got_on, removed_on: f.removed_on });
      refresh(); note(line ? 'Saved' : `${words.name} is on the list`); close();
    } catch (x) { oops(x); setBusy(false); }
  };
  const remove = async () => { setBusy(true); try { await api(`${path}/lines/${line!.id}/remove`, {}); refresh(); note(`Taken off the list: ${line!.name}`); close(); } catch (x) { oops(x); setBusy(false); } };
  return <Sheet title={line ? line.name : 'New line'} close={close}><form className="form acc-form" onSubmit={save}>
    <Field label="Service" group><Select label="Service" value={f.service} items={SERVICES.map((x) => ({ v: x.key, label: x.label }))} set={(v) => { const n = serviceOf(v); setF({ ...f, service: v as Service, name: !f.name || f.name === s.name ? n.name : f.name, role: !f.role || f.role === s.role ? n.role : f.role }); }} /></Field>
    <Field label="Name"><input value={f.name} placeholder={s.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={80} autoComplete="off" /></Field>
    <Field label="Role we get" wide><input value={f.role} placeholder={s.role} onChange={(e) => setF({ ...f, role: e.target.value })} maxLength={160} autoComplete="off" /></Field>
    {line && <div className="f wide"><span>Where it stands</span><Seg label="Where it stands" value={f.state} set={state} items={(['asked', 'sent', 'got', 'removed'] as const).map((k) => [k, STATE[k]] as const)} /></div>}
    {line && <><Field label="Asked" group><DateField label="Asked" value={f.asked_on} clear={false} set={(v) => setF({ ...f, asked_on: v ?? f.asked_on })} /></Field>
      <Field label="Invite sent" group><DateField label="Invite sent" none="Not yet" value={f.sent_on} set={(sent_on) => setF({ ...f, sent_on })} /></Field>
      <Field label="Got it" group><DateField label="Got it" none="Not yet" value={f.got_on} set={(got_on) => setF({ ...f, got_on })} /></Field>
      <Field label="Removed" group><DateField label="Removed" none="Not yet" value={f.removed_on} set={(removed_on) => setF({ ...f, removed_on })} /></Field></>}
    {line && !f.removed_on && <Field label="Why it stays after the handoff" hint="Only if it stays. The client sees this" wide><input value={f.why} onChange={(e) => setF({ ...f, why: e.target.value })} maxLength={300} placeholder="For example: DNS stays with us for the care plan" autoComplete="off" /></Field>}
    <Field label="Steps for the client" hint={f.step.trim() ? 'One step per line' : 'Empty: the usual ones below'} wide><Area value={f.step} min={2} maxLength={2000} placeholder="Your own steps, one per line, if the usual ones don't fit" onChange={(e) => setF({ ...f, step: e.target.value })} /></Field>
    {!f.step.trim() && <ol className="acc-how wide">{usual.map((x) => <li key={x}>{x}</li>)}</ol>}
    <Field label="Note" hint="Only you see this" wide><input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} maxLength={1000} autoComplete="off" /></Field>
    {bad ? <p className="acc-warn wide" role="alert"><Icon n="alert" s={18} />{SECRET_REFUSED(bad)}</p> : <p className="soft wide">Never a password or a key here. An invite is always enough.</p>}
    <footer>{line && <button type="button" className="btn bad" disabled={busy} onClick={remove}><Icon n="trash" s={18} />Remove</button>}<i /><button type="button" className="btn" onClick={close}>Cancel</button><button className="go" disabled={busy || !!bad}>{line ? 'Save' : 'Add'}</button></footer>
  </form></Sheet>;
}

/** At the handoff every line is given back, or has a reason why it stays. Then the checklist goes into the handoff. */
function HandBack({ d, path, name, close }: { d: AccessPage; path: string; name: string; close: () => void }) {
  const [why, setWhy] = useState<Record<number, string>>(() => Object.fromEntries(d.lines.map((l) => [l.id, l.why]))), [busy, setBusy] = useState(false), [done, setDone] = useState<string | null>(d.handoff?.checklist ?? null);
  const lines = d.lines.map((l) => ({ ...l, why: why[l.id] ?? '' })), left = lines.filter((l) => !settled(l)), bad = leak(...Object.values(why));
  const removed = async (l: AdminLine) => { setBusy(true); try { await api(`${path}/lines/${l.id}`, { state: 'removed' }); refresh(); } catch (e) { oops(e); } finally { setBusy(false); } };
  const go = async () => {
    setBusy(true);
    try {
      for (const l of lines) if (!l.removed_on && l.why.trim() !== (d.lines.find((x) => x.id === l.id)!.why ?? '').trim()) await api(`${path}/lines/${l.id}`, { why: l.why.trim() });
      const r = await api<AccessPage>(`${path}/handoff`, {}); refresh(); setDone(r.handoff?.checklist ?? ''); note('Handed back');
    } catch (e) { oops(e); } finally { setBusy(false); }
  };
  if (done !== null) return <Sheet title="Handed back" close={close}><div className="form"><p className="wide">Every access is removed or explained. Put this checklist into the handoff for {name}:</p><pre className="acc-check wide">{done}</pre>
    <footer><i /><button type="button" className="btn" onClick={close}>Close</button><button type="button" className="go" onClick={() => copy(done)}><Icon n="copy" s={18} />Copy</button></footer></div></Sheet>;
  return <Sheet title="Hand back" close={close}><div className="form">
    <p className="wide">Ask {name} to remove us from each service, then mark it here. Anything that stays needs a reason.</p>
    <ul className="acc-hand wide">{lines.map((l) => <li key={l.id}><div><b>{l.name}</b><small>{l.removed_on ? `Removed ${shortDay(l.removed_on)}` : l.got_on ? `Got it ${shortDay(l.got_on)}` : l.sent_on ? `Invite sent ${shortDay(l.sent_on)}, never confirmed` : 'Asked, never arrived'}</small></div>
      {l.removed_on ? <Icon n="check" /> : <><button type="button" className="btn small" disabled={busy} onClick={() => removed(l)}>Mark removed</button><input aria-label={`Why ${l.name} stays`} placeholder="Or: why it stays" value={l.why} maxLength={300} onChange={(e) => setWhy({ ...why, [l.id]: e.target.value })} /></>}</li>)}</ul>
    {bad && <p className="acc-warn wide" role="alert"><Icon n="alert" s={18} />{SECRET_REFUSED(bad)}</p>}
    <footer><span className="soft">{left.length ? `${left.length} still open` : 'All set'}</span><i /><button type="button" className="btn" onClick={close}>Cancel</button><button type="button" className="go" disabled={busy || left.length > 0 || !!bad} onClick={go}>Hand back</button></footer>
  </div></Sheet>;
}

/** Our account names, as clients type them into their invites. One that isn't known stays empty, and the steps say to ask. */
function Names({ now, close }: { now: Accounts; close: () => void }) {
  return <Sheet title="Our names for invites" close={close}><NamesForm now={now} done={close} cancel={close} /></Sheet>;
}
/** The same names, in the sheet of a project and on their own page in Settings (#names). */
function NamesForm({ now, done, cancel }: { now: Accounts; done?: () => void; cancel?: () => void }) {
  const [f, setF] = useState(now), [busy, setBusy] = useState(false), dirty = (Object.keys(now) as (keyof Accounts)[]).some((k) => f[k] !== now[k]);
  const save = async (e: FormEvent) => { e.preventDefault(); setBusy(true); try { await api('admin/access/accounts', f); refresh(); note('Saved'); done?.(); } catch (x) { oops(x); } setBusy(false); };
  return <form className="form" onSubmit={save}>
    <Field label="Email for invites" hint="Netlify, Vercel, the web address, other services" wide><input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} autoComplete="off" required /></Field>
    <Field label="GitHub name" hint="A person's account, not the organization: only people can be collaborators" wide><input value={f.github} placeholder="Not set: clients wait for it in Messages" onChange={(e) => setF({ ...f, github: e.target.value })} autoComplete="off" /></Field>
    <Field label="Apple account" hint={`Empty: ${f.email || 'the email above'}`} wide><input type="email" value={f.apple} placeholder={f.email} onChange={(e) => setF({ ...f, apple: e.target.value })} autoComplete="off" /></Field>
    <Field label="Google account" hint={`Empty: ${f.email || 'the email above'}`} wide><input type="email" value={f.google} placeholder={f.email} onChange={(e) => setF({ ...f, google: e.target.value })} autoComplete="off" /></Field>
    <footer><i />{cancel && <button type="button" className="btn" onClick={cancel}>Cancel</button>}<button className="go" disabled={busy || (!cancel && !dirty)}>Save</button></footer>
  </form>;
}
/** Settings, Our names (#names): reachable from More and the Assistant page, not only from inside a project. */
export function NamesPage() {
  const { data: d, fail, again } = useData<{ accounts: Accounts }>('admin/access/accounts');
  const head = <header className="head"><div><h1>Our names</h1><p className="lead">The names and handles clients type into their invites, so we get access to their services. Every project's access list uses them.</p></div></header>;
  if (!d) return fail ? <Trouble text={fail} again={again} /> : <Loading>{head}<Bones n={4} h={64} /></Loading>;
  return <main className="pg names">{head}<Block title="Our names for invites"><NamesForm key={JSON.stringify(d.accounts)} now={d.accounts} /></Block></main>;
}
