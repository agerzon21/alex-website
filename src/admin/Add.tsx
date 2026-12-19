import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { appName } from '../shared/access';
import { titleOf } from '../shared/change';
import { nameOf } from '../shared/names';
import type { CalEvent, Kind, Person, Project, Request } from '../shared/platform';
import { api } from './api';
import { useEdit } from './Newer';
import { create, note, oops, refresh, remove, useData } from './store';
import { addDays, dayOf, local, moment, today } from './time';
import { Area, DateField, Dollars, Field, Icon, Seg, Select, Sheet, Switch, Tick, TimeField } from './ui';
import { go } from './where';

export const KINDS: [Kind, string][] = [['website', 'Website'], ['business', 'Business site'], ['app', 'App'], ['other', 'Other']];
export const EVENT_KINDS: [CalEvent['kind'], string][] = [['call', 'Call'], ['due', 'Deadline'], ['launch', 'Launch'], ['other', 'Other']];
/** An email or a message that becomes a request. `pictures` came with it; those `inside` the text can also be a logo in a signature. */
export interface Wish { id: number; text: string; who: string; /** Why this may not be from the client. */ doubt: string; projects: Pick<Project, 'id' | 'name' | 'phase'>[]; pictures: { id: number; name: string; size: number; inside: boolean }[]; done: () => void }
export type Asked = { what: 'request'; wish?: Wish } | { what: 'client'; person?: Person } | { what: 'project'; project?: Project; person_id?: number } | { what: 'event'; event?: CalEvent; person_id?: number; project_id?: number; day?: string; min?: number; end?: number; kind?: CalEvent['kind']; /** Days off: whole days, "I'm away" on. Clients on care see them, and their 24-hour clocks stand still (server/clocks.ts). */ away?: boolean };
let show: (a: Asked | null) => void = () => {};
/** Opens the form for something new, or for something that exists, from anywhere. */
export const openAdd = (a: Asked) => show(a);
export const called = (p: Pick<Person, 'name' | 'email'>) => p.name || nameOf(p.email)[0] || 'Somebody';
/** Opens the conversation with somebody, also when nobody has written yet. */
export const writeTo = async (p: Pick<Person, 'id' | 'thread'>) => { try { go(String(p.thread ?? (await api<{ id: number }>(`admin/people/${p.id}/thread`, {})).id)); } catch (e) { oops(e); } };
export const first = (p: Pick<Person, 'name' | 'email'>) => (p.name ?? '').split(' ')[0] || nameOf(p.email)[1] || 'them';
/** A new call starts at the first time Alex can talk (Calendar, "You can talk"), not at 10 in the morning. */
/**
 * Where "Plan a call" starts: a time Alex offered them in his last email (the one they chose, if it is clear), else the first free weekday time, else the first free time.
 * The times an email suggests can fall on a weekend, for people who work all week (server/talk.ts), but a call Alex plans himself shouldn't start there by itself (the rehearsal of December 18, 2026).
 */
export const callAt = (times?: string[], offered?: string[]) => { const t = offered?.[0] ?? times?.find((x) => !/^(Sat|Sun)/.test(new Date(x).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'America/New_York' }))) ?? times?.[0]; return t ? local(t) : {}; };

export function Adding() {
  const [asked, set] = useState<Asked | null>(null);
  useEffect(() => { show = set; return () => { show = () => {}; }; }, []);
  if (!asked) return null;
  const close = () => set(null);
  return asked.what === 'request' ? <RequestForm {...asked} close={close} /> : asked.what === 'client' ? <ClientForm {...asked} close={close} /> : asked.what === 'project' ? <ProjectForm {...asked} close={close} /> : <EventForm {...asked} close={close} />;
}
function Foot({ left, save, busy, close }: { left?: ReactNode; save: string; busy: boolean; close: () => void }) {
  return <footer>{left}<i /><button type="button" className="btn" onClick={close}>Cancel</button><button className="go" disabled={busy}>{save}</button></footer>;
}
const usePeople = () => useData<{ people: Person[] }>('admin/people').data?.people ?? [];
const peopleItems = (l: Person[]) => l.map((p) => ({ v: String(p.id), label: called(p), hint: p.company ?? p.email ?? undefined }));

function ClientForm({ person, close }: { person?: Person; close: () => void }) {
  const [f, setF] = useState({ name: person?.name ?? '', email: person?.email ?? '', phone: person?.phone ?? '', company: person?.company ?? '', note: '', one_time: person?.one_time ?? 0, monthly: person?.monthly ?? 0 }), [busy, setBusy] = useState(false), edit = useEdit('people', person);
  const put = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const save = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    if (person) { const { note: _, one_time, monthly, ...own } = f, added = !person.email && !!f.email.trim(), rest = person.projects ? own : { ...own, one_time, monthly }; if (await edit.save({ ...rest, email: f.email.trim() || null, name: f.name.trim() || null, phone: f.phone.trim() || null, company: f.company.trim() || null }, added ? undefined : 'Saved')) { if (added) note('Saved'); return close(); } } // An address can be corrected but not taken away again, so there is no Undo for the first one.
    else { const { one_time: _, monthly: __, ...rest } = f, r = await create<{ id: number }>('people', rest, `${f.name || f.email} is added`); if (r) { close(); go(`client/${r.id}`); return; } }
    setBusy(false);
  };
  return (
    <Sheet title={person ? 'Their details' : 'New client'} close={close}><form onSubmit={save} className="form">
      <Field label="Name"><input value={f.name} onChange={put('name')} autoComplete="off" required={!person?.email} data-first /></Field>
      <Field label="Email"><input type="email" value={f.email} onChange={put('email')} autoComplete="off" required={!person || !!person.email} /></Field>
      <Field label="Phone"><input type="tel" value={f.phone} onChange={put('phone')} autoComplete="off" /></Field>
      <Field label="Company"><input value={f.company} onChange={put('company')} autoComplete="off" /></Field>
      {person ? person.projects ? <p className="soft wide">Their price comes from {person.projects === 1 ? 'the project' : 'the projects'}.</p> : <><Field label="Project price" group><Dollars label="Project price" value={f.one_time} set={(n) => setF({ ...f, one_time: n })} /></Field><Field label="Every month" group><Dollars label="Every month" value={f.monthly} set={(n) => setF({ ...f, monthly: n })} /></Field></>
        : <Field label="What you know so far" hint="Only you and the assistant see this." wide><Area value={f.note} onChange={put('note')} min={3} /></Field>}
      {edit.newer}
      <Foot save={person ? 'Save' : 'Add client'} busy={busy} close={close} />
    </form></Sheet>
  );
}

function ProjectForm({ project, person_id, close }: { project?: Project; person_id?: number; close: () => void }) {
  const people = usePeople(), [busy, setBusy] = useState(false), [miss, setMiss] = useState('');
  const [f, setF] = useState(() => ({ person_id: project?.person_id ?? person_id ?? 0, name: project?.name ?? '', kind: project?.kind ?? 'website' as Kind, summary: project?.summary ?? '', one_time: project?.one_time ?? 0, monthly: project?.monthly ?? 0, care: project?.care ?? false, start_on: project ? project.start_on : today(), due_on: project?.due_on ?? null, live_on: project?.live_on ?? null, url: project?.url ?? '', admin_url: project?.admin_url ?? '', preview_url: project?.preview_url ?? '', repo: project?.repo ?? '', app_name: project?.app_name ?? '' }));
  const edit = useEdit('projects', project), put = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const address = (s: string) => { const t = s.trim(); return !t ? null : /^https?:\/\//i.test(t) ? t : `https://${t}`; };
  const save = async (e: FormEvent) => {
    e.preventDefault(); if (!f.person_id) return setMiss('Choose who it is for.'); setBusy(true);
    const links = { url: address(f.url), admin_url: address(f.admin_url), preview_url: address(f.preview_url), repo: address(f.repo) };
    if (project) { const { person_id: _, ...rest } = f; if (await edit.save({ ...rest, ...links }, 'Saved')) return close(); }
    else { const { live_on: _, url: _a, admin_url: _b, preview_url: _c, repo: _d, ...rest } = f, r = await create<{ id: number }>('projects', rest, `${f.name} is added`); if (r) { close(); go(`project/${r.id}`); return; } }
    setBusy(false);
  };
  return (
    <Sheet title={project ? 'Project details' : 'New project'} close={close} wide={!!project}><form onSubmit={save} className="form">
      {!project && <Field label="For whom" wide group><Select label="For whom" value={String(f.person_id)} items={peopleItems(people)} find="Find a client" none="Choose a client" set={(v) => { setF({ ...f, person_id: Number(v) }); setMiss(''); }} />{miss && <p className="warn" role="alert">{miss}</p>}</Field>}
      <Field label="Name" wide><input value={f.name} onChange={put('name')} required autoComplete="off" data-first /></Field>
      <Field label="What is it?" wide group><Seg label="What is it?" value={f.kind} items={KINDS} set={(kind) => setF({ ...f, kind })} className="full" /></Field>
      {(f.kind === 'app' || !!f.app_name) && <Field label="The app's name in the stores" hint={`For the invite steps: "Under Apps, choose ${appName(f)} only." Empty: from the name.`} wide><input value={f.app_name} onChange={put('app_name')} placeholder={appName({ name: f.name })} autoComplete="off" maxLength={80} /></Field>}
      <Field label="In one or two sentences" hint="The client sees this." wide><Area value={f.summary} onChange={put('summary')} /></Field>
      <Field label="Price" group><Dollars label="Price" value={f.one_time} set={(n) => setF({ ...f, one_time: n })} /></Field>
      <Field label="Care, a month" hint="Their choice, after launch." group><Dollars label="Care, a month" value={f.monthly} set={(n) => setF({ ...f, monthly: n })} /></Field>
      <Field label="Start" group><DateField label="Start" value={f.start_on} set={(start_on) => setF({ ...f, start_on })} /></Field>
      <Field label="Ready by" group><DateField label="Ready by" value={f.due_on} set={(due_on) => setF({ ...f, due_on })} /></Field>
      {project && <>
        <Field label="Live site"><input value={f.url} onChange={put('url')} inputMode="url" placeholder="theirsite.com" autoComplete="off" /></Field><Field label="Its admin"><input value={f.admin_url} onChange={put('admin_url')} inputMode="url" autoComplete="off" /></Field>
        <Field label="Preview"><input value={f.preview_url} onChange={put('preview_url')} inputMode="url" autoComplete="off" /></Field><Field label="Code" hint="Never shown to them."><input value={f.repo} onChange={put('repo')} inputMode="url" autoComplete="off" /></Field>
        <Field label="Went live" group><DateField label="Went live" value={f.live_on} set={(live_on) => setF({ ...f, live_on })} none="Not yet" /></Field></>}
      <div className="f wide"><Switch on={f.care} set={(care) => setF({ ...f, care })}>They chose the care plan</Switch></div>
      {edit.newer}
      <Foot save={project ? 'Save' : 'Add project'} busy={busy} close={close} />
    </form></Sheet>
  );
}

/** A change somebody asked for in an email or on the phone, written down as a request. */
const inView = (p: HTMLElement | null) => p?.scrollIntoView({ block: 'center' });
function RequestForm({ wish, close }: { wish?: Wish; close: () => void }) {
  const all = useData<{ projects: (Project & { person: string })[] }>(wish ? null : 'admin/projects').data?.projects, projects = wish?.projects ?? all ?? [], going = projects.filter((p) => p.phase !== 'ended');
  const [f, setF] = useState(() => ({ project_id: wish && going.length === 1 ? going[0].id : wish?.projects.length === 1 ? wish.projects[0].id : 0, body: wish?.text ?? '', title: '' })), [pics, setPics] = useState(() => (wish?.pictures ?? []).filter((x) => !x.inside || x.size > 30_000).map((x) => x.id));
  const [busy, setBusy] = useState(false), [fail, setFail] = useState(''), who = wish?.who ?? all?.find((p) => p.id === f.project_id)?.person.split(' ')[0] ?? 'The client';
  const save = async (e: FormEvent) => {
    e.preventDefault(); if (busy) return; if (!f.project_id) return setFail('Choose the project.'); if (!f.body.trim()) return setFail('Write down what should change.'); setBusy(true); setFail('');
    try {
      const r = await api<Request>('admin/requests', { ...f, ...(wish ? { message_id: wish.id, pictures: pics } : {}) });
      close(); refresh(); if (wish) { wish.done(); note('It is a request now', { go: { text: 'Open it', to: `#requests/${r.id}` } }); } else go(`requests/${r.id}`);
    } catch (x) { setFail((x as Error).message); setBusy(false); wish?.done(); }
  };
  return (
    <Sheet title={wish ? 'Make it a request' : 'New request'} close={close}><form onSubmit={save} className="form">
      {wish?.doubt && <p className="warn wide">{wish.doubt}</p>}
      {(!wish || projects.length > 1) && <Field label="Project" wide group><Select label="Project" value={String(f.project_id)} items={projects.map((p) => ({ v: String(p.id), label: p.name, hint: 'person' in p ? String(p.person) : undefined }))} find={wish ? undefined : 'Find a project'} none="Choose a project" set={(v) => { setF({ ...f, project_id: Number(v) }); setFail(''); }} /></Field>}
      <Field label="What should change" wide><Area value={f.body} onChange={(e) => { setF({ ...f, body: e.target.value }); setFail(''); }} min={4} data-first /></Field>
      <Field label="In a few words" hint="Its title, also in emails." wide><input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder={f.body.trim() ? titleOf(f.body) : ''} maxLength={160} autoComplete="off" /></Field>
      {wish && wish.pictures.length > 0 && <div className="f wide pics" role="group" aria-label="Pictures that come along"><span>Pictures that come along</span>{wish.pictures.map((x) => <div key={x.id}><Tick on={pics.includes(x.id)} set={(on) => setPics(on ? [...pics, x.id] : pics.filter((y) => y !== x.id))} label={x.name} /><span>{x.name}</span></div>)}</div>}
      <p className="soft wide">{who} sees this on their page, as what they asked for. No email goes out now.</p>
      {fail && <p className="warn wide" role="alert" ref={inView}>{fail}</p>}
      <Foot save={busy ? 'Saving…' : wish ? 'Make it a request' : 'Add request'} busy={busy} close={close} />
    </form></Sheet>
  );
}

function EventForm({ event: ev, person_id, project_id, day, min, end: till, kind, away, close }: Extract<Asked, { what: 'event' }> & { close: () => void }) {
  const people = usePeople(), projects = useData<{ projects: Project[] }>('admin/projects').data?.projects ?? [], [busy, setBusy] = useState(false), edit = useEdit('events', ev);
  const [f, setF] = useState(() => {
    const s = ev ? local(ev.starts_at.length === 10 ? moment(ev.starts_at, 600) : ev.starts_at) : { day: day ?? addDays(today(), local(Date.now()).min >= 1200 ? 1 : 0), min: min ?? nextHour(day) }, e = ev?.ends_at ? local(ev.ends_at) : null;
    if (away && !ev) return { kind: 'other' as CalEvent['kind'], title: 'Away', person_id: 0, project_id: 0, day: day ?? addDays(today(), 1), min: 600, end: 630, last: null as string | null, all: true, link: '', note: '', visible: true };
    return { kind: ev?.kind ?? kind ?? 'call' as CalEvent['kind'], title: ev?.title ?? '', person_id: ev?.person_id ?? person_id ?? 0, project_id: ev?.project_id ?? project_id ?? 0, day: ev ? dayOf(ev.starts_at) : s.day, min: ev?.all_day ? 600 : s.min, end: ev?.all_day || (e && e.day !== s.day) ? s.min + 30 : e?.min ?? till ?? s.min + 30, last: ev?.all_day && ev.ends_at ? dayOf(ev.ends_at) : null as string | null, all: ev?.all_day ?? false, link: ev?.link ?? '', note: ev?.note ?? '', visible: ev ? ev.visible : !!person_id };
  });
  const who = people.find((p) => p.id === f.person_id), theirs = projects.filter((p) => p.person_id === f.person_id), own = theirs.find((p) => p.id === f.project_id);
  const auto = f.kind === 'call' ? (who ? `Call with ${first(who)}` : 'Call') : f.kind === 'launch' ? `${own?.name ?? 'Launch'}${own ? ' goes live' : ''}` : f.kind === 'due' ? 'Deadline' : '';
  const save = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    const b = { kind: f.kind, title: f.title.trim() || auto || 'Something', person_id: f.person_id || null, project_id: f.project_id || null, all_day: f.all, starts_at: moment(f.day, f.all ? 0 : f.min), ends_at: f.all ? (f.last && f.last > f.day ? moment(f.last, 0) : null) : moment(f.day, Math.max(f.end, f.min + 15)), link: f.link.trim() || null, note: f.note, visible: f.person_id || f.all ? f.visible : false };
    const r = ev ? await edit.save(b, 'Saved') : await create<{ id: number }>('events', b);
    if (r && 'id' in r && !ev) note(`${b.title} is on the calendar`, b.kind === 'call' && b.person_id ? { go: { text: 'Open the call', to: `#client/${b.person_id}/call/${r.id}` } } : {});
    if (r) return close();
    setBusy(false);
  };
  return (
    <Sheet title={ev ? 'Change the event' : away ? 'Days off' : 'New event'} close={close}><form onSubmit={save} className="form">
      <Field label="What" wide group><Seg label="What" value={f.kind} items={EVENT_KINDS} set={(k) => setF({ ...f, kind: k, all: ev ? f.all : k === 'due' || k === 'launch' })} className="full" /></Field>
      {f.kind === 'call' && f.person_id > 0 && (ev || who?.phone) && <a className="btn wide" href={`#client/${f.person_id}/call${ev ? `/${ev.id}` : ''}`} onClick={close}><Icon n="phone" s={18} />{ev ? 'Open the call' : 'Call now instead'}</a>}
      {f.kind === 'call' && <a className="txt wide" href="#prices">Price list, to talk them through</a>}
      <Field label="With whom" group wide={!theirs.length}><Select label="With whom" value={String(f.person_id)} items={[{ v: '0', label: 'Nobody' }, ...peopleItems(people)]} find="Find a client" set={(v) => { const p = projects.filter((x) => x.person_id === Number(v)); setF({ ...f, person_id: Number(v), project_id: p.length === 1 ? p[0].id : 0, visible: Number(v) > 0 }); }} /></Field>
      {theirs.length > 0 && <Field label="Project" group><Select label="Project" value={String(f.project_id)} items={[{ v: '0', label: 'No project' }, ...theirs.map((p) => ({ v: String(p.id), label: p.name }))]} set={(v) => setF({ ...f, project_id: Number(v) })} /></Field>}
      <Field label="Title" wide><input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder={auto || 'What is it?'} required={!auto} autoComplete="off" {...(auto ? {} : { 'data-first': true })} /></Field>
      <Field label="Day" group wide={false}><DateField label="Day" value={f.day} clear={false} set={(d) => d && setF({ ...f, day: d, last: f.last && f.last > d ? f.last : null })} /></Field>
      {f.all ? <Field label="Until" group><DateField label="Until" value={f.last} none="The same day" set={(d) => setF({ ...f, last: d && d > f.day ? d : null })} /></Field>
        : <div className="f times"><span>From and to</span><div><TimeField label="Starts" value={f.min} set={(m) => setF({ ...f, min: m, end: Math.min(1439, m + (f.end - f.min)) })} /><TimeField label="Ends" value={f.end} from={f.min} set={(m) => setF({ ...f, end: m })} /></div></div>}
      <div className="f wide"><Switch on={f.all} set={(all) => setF({ ...f, all })}>All day</Switch></div>
      {!f.all && <Field label="Link to join" wide><input value={f.link} onChange={(e) => setF({ ...f, link: e.target.value })} inputMode="url" placeholder="https://" autoComplete="off" /></Field>}
      <Field label="Note" hint="Only for you." wide><Area value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
      {f.person_id > 0 ? <div className="f wide"><Switch on={f.visible} set={(visible) => setF({ ...f, visible })}>{who ? first(who) : 'The client'} sees it on their page. No email goes out about it.</Switch></div>
        : f.all && <div className="f wide"><Switch on={f.visible} set={(visible) => setF({ ...f, visible })}>I'm away. Clients read on their page when you are back, from a week before. The 24-hour clocks of clients on care stand still on these days.</Switch></div>}
      {edit.newer}
      <Foot save={ev ? 'Save' : 'Add event'} busy={busy} close={close} left={ev && <button type="button" className="btn bad" onClick={() => { remove('events', ev.id, `${ev.title} is removed`); close(); }}><Icon n="trash" s={18} />Remove</button>} />
    </form></Sheet>
  );
}
/** The next full hour, but nobody calls a client at night. */
const nextHour = (day?: string) => { const h = Math.floor(local(Date.now()).min / 60) + 1; return (day && day !== today()) || h < 9 || h > 20 ? 600 : h * 60; };
