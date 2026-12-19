import { useEffect, useState } from 'react';
import type { Person, Project, Stage } from '../shared/platform';
import { money, STAGES, subjectOf } from './api';
import { called, openAdd } from './Add';
import { change, useData } from './store';
import { due, since, until } from './time';
import { Chan } from './chan';
import { late } from './Owed';
import { Bones, Icon, Loading, Menu, Nothing, PHONE, STAGE_DOT, TestTag, Trouble, useDrag, useMedia } from './ui';

const NAME = Object.fromEntries(STAGES) as Record<Stage, string>;
const AFTER: Partial<Record<Stage, Stage>> = { new: 'talking', talking: 'quoted', quoted: 'won', lost: 'talking' };
export const worth = (p: { one_time: number; monthly: number }) => [p.one_time > 0 && money(p.one_time), p.monthly > 0 && `${money(p.monthly)} a month`].filter(Boolean).join(' + ');
/** The card comes up again under its new stage, with the focus. */
export const moveTo = (p: Person, stage: Stage) => { setTimeout(() => { if (document.activeElement?.matches('body,[tabindex="-1"]')) document.querySelector<HTMLElement>(`.view a[href="#client/${p.id}"]`)?.focus({ preventScroll: true }); }, 250); return change('people', p, { stage }, stage === 'won' ? `${called(p)} is a client now` : `${called(p)} moved to ${NAME[stage]}`); };
const big = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const idea = (s?: string) => (!s ? '' : s === 'Your idea' ? 'Asked what it would cost' : subjectOf(s).replace(/^(Re: )+/i, ''));
/** The signs of every channel they wrote on, the form and a Google lead form as one. */
const Ways = ({ p }: { p: Person }) => { const l = [...new Set((p.channels ?? (p.email ? ['email'] : [])).map((c) => (c === 'google' ? 'site' : c)))]; return l.length ? <span className="pways">{l.map((c) => <Chan key={c} of={c} size="s" />)}{(p.same ?? 0) > 0 && <em>Same person?{p.same_maybe && <small className="maybe-tag">maybe</small>}</em>}</span> : null; };
/** "Owes $2,000, 3 days late", what their Payments page asks for (server/owed.ts). */
const owesOf = (p: Person) => `Owes ${money(p.owes!.sum)}, ${late(p.owes!.late)}`;
const sortKey = (p: Person) => (p.next?.urgent ? '1' : '0') + (p.last_at ?? p.created_at);

export default function Clients({ owes: asked = false }: { owes?: boolean }) {
  const { data, fail, again } = useData<{ people: Person[] }>('admin/people'), projects = useData<{ projects: Project[] }>('admin/projects').data?.projects ?? [], inbox = useData<{ threads: any[] }>('admin/threads?folder=inbox&find=').data?.threads ?? [];
  // What clients wrote about their projects (Reviews.tsx), one link away once there is one.
  const reviews = useData<{ reviews: { status: string }[] }>('admin/reviews').data?.reviews ?? [], fresh = reviews.filter((r) => r.status === 'pending').length;
  const phone = useMedia(PHONE), roomy = useMedia('(min-width:1900px)'), [find, setFind] = useState(''), [only, setOnly] = useState<Stage | ''>(''), [lost, setLost] = useState(false), [owing, setOwing] = useState(asked);
  useEffect(() => setOwing(asked), [asked]); // #clients/owes, from the line on Today.
  const drag = useDrag((id, to) => { const p = data?.people.find((x) => x.id === id); if (p && p.stage !== to) moveTo(p, to as Stage); });
  if (!data) return fail ? <Trouble text={fail} again={again} /> : <Loading><header className="head"><h1>Clients</h1></header><div className="board">{[3, 2, 2, 3].map((n, i) => <Bones key={i} n={n} h={150} />)}</div></Loading>;
  const about = (p: Person) => big(projects.filter((x) => x.person_id === p.id).map((x) => x.name).join(', ') || idea(inbox.find((t) => Number(t.id) === Number(p.thread))?.subject) || p.note.split('\n')[0]);
  const owe = data.people.filter((p) => p.owes).length, words = find.toLowerCase().split(/\s+/).filter(Boolean), people = data.people.filter((p) => { if (owing && !p.owes) return false; const t = [p.name, p.email, p.company, p.phone, p.source, about(p)].join(' ').toLowerCase(); return words.every((w) => t.includes(w)); }).sort((a, b) => sortKey(b).localeCompare(sortKey(a)));
  // A test client (Person.is_test) stands on the board with its badge, but is in no sum or count here.
  const real = data.people.filter((p) => !p.is_test), won = real.filter((p) => p.stage === 'won'), month = won.reduce((t, p) => t + p.monthly, 0), open = real.filter((p) => p.stage === 'quoted' && !p.said_no).reduce((t, p) => t + p.one_time, 0);
  const head = <header className="head"><div><h1>Clients</h1>{data.people.length > 0 && <p className="lead">{won.length ? <><b>{money(month)} a month</b> from {won.length} {won.length === 1 ? 'client' : 'clients'}{open > 0 && <>, and {money(open)} waiting for a yes</>}.</> : 'No clients yet. Your monthly income adds up here.'}{reviews.length > 0 && <> <a className="txt" href="#reviews">{fresh ? `${fresh} new ${fresh === 1 ? 'review' : 'reviews'}` : 'Reviews'}</a></>}</p>}</div>
    {data.people.length > 0 && <label className="find"><Icon n="search" s={18} /><input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find" aria-label="Find a client" /></label>}{data.people.length > 0 && <button className="owesbtn" aria-pressed={owing} onClick={() => setOwing(!owing)}>Owes money <span>{owe}</span></button>}<button className="go" onClick={() => openAdd({ what: 'client' })}><Icon n="plus" s={18} />New client</button></header>;
  if (!data.people.length) return <main className="pg">{head}<Nothing title="Nobody here yet">Ideas from the form on your site and new emails become clients by themselves. If somebody called or told you in person, add them here.</Nothing></main>;

  const step = (p: Person) => p.next && <p className={`nextline${p.next.urgent ? ' urgent' : ''}`}><i aria-hidden /><span>{p.next.by ? `Answer ${until(p.next.by).late ? 'is ' : ''}${until(p.next.by).text}` : p.next.what}{p.next.due && p.next.where === 'project' && !p.next.what.startsWith('By ') && <em className={due(p.next.due).late ? 'late' : ''}>, {due(p.next.due).text}</em>}</span></p>;
  if (phone) {
    const groups = STAGES.map(([k]) => k as Stage).filter((k) => !only || k === only).map((k) => [k, people.filter((p) => p.stage === k)] as const).filter(([, l]) => l.length);
    return <main className="pg">{head}
      <div className="chips" role="group" aria-label="Stage"><button aria-pressed={!only} onClick={() => setOnly('')}>All</button>{STAGES.map(([k, l]) => { const n = people.filter((p) => p.stage === k).length; return <button key={k} aria-pressed={only === k} onClick={() => setOnly(only === k ? '' : k as Stage)}>{l} {n > 0 && <span>{n}</span>}</button>; })}</div>
      {groups.map(([k, l]) => <section key={k} className="plist"><h2><i className={`dot ${STAGE_DOT[k]}`} />{NAME[k]}<span>{l.length}</span></h2><ul>{l.map((p) => <li key={p.id}><a href={`#client/${p.id}`}><span className="pname"><b>{called(p)}<TestTag p={p} /></b>{p.last_at && <time>{since(p.last_at)}</time>}</span><Ways p={p} />{about(p) && <span className="pabout">{about(p)}</span>}{step(p)}<span className={`pworth${worth(p) || p.owes ? '' : ' none'}`}>{p.owes ? <span className="owes">{owesOf(p)}</span> : worth(p) || 'No price yet'}</span></a><Menu className="stagebtn" label={`Move ${called(p)}`} items={STAGES.filter(([s]) => s !== p.stage).map(([v, label]) => ({ v, label: `Move to ${label}`, dot: STAGE_DOT[v] }))} choose={(s) => moveTo(p, s as Stage)}>Move</Menu></li>)}</ul></section>)}
      {!groups.length && <p className="quiet-line">{owing && !owe ? 'Nobody owes you money right now.' : find ? 'Nobody matches that.' : 'Nobody in this stage.'}</p>}</main>;
  }
  const showLost = roomy || lost || (!!find && people.some((p) => p.stage === 'lost'));
  return (
    <main className="pg wide">{head}
      <div className={`board${showLost ? ' all' : ''}`}>{STAGES.map(([k, l]) => {
        const stage = k as Stage, list = people.filter((p) => p.stage === k), sum = list.filter((p) => !p.is_test).reduce((t, p) => t + p.one_time, 0);
        if (stage === 'lost' && !showLost) return <button key={k} data-drop={k} className="lane slim" onClick={() => setLost(true)} aria-label={`Show ${l}, ${list.length}`}><span><i className={`dot ${STAGE_DOT[k]}`} />{l} {list.length > 0 && <b>{list.length}</b>}</span></button>;
        return <section key={k} data-drop={k} className="lane" aria-label={l}><header><h2><i className={`dot ${STAGE_DOT[k]}`} />{l}<span>{list.length}</span></h2>{stage === 'lost' && !roomy ? <button className="txt" onClick={() => setLost(false)}>Hide</button> : sum > 0 && <em>{money(sum)}</em>}</header>
          <ul>{list.map((p) => { const then = AFTER[stage]; return <li key={p.id}><article className="pcard" {...drag(p.id)}>
            <a href={`#client/${p.id}`} draggable={false}><span className="pname"><b>{called(p)}<TestTag p={p} /></b>{p.last_at && <time title="Last contact">{since(p.last_at)}</time>}</span><Ways p={p} />{(p.company && p.company !== p.name) && <span className="pco">{p.company}</span>}{about(p) && about(p) !== p.company && <span className="pabout">{about(p)}</span>}{step(p)}</a>
            <footer><span>{p.owes ? <span className="owes">{owesOf(p)}</span> : worth(p) || <i>No price yet</i>}</span>{then && <button data-still onClick={() => moveTo(p, then)} title={`Move to ${NAME[then]}`} aria-label={`Move ${called(p)} to ${NAME[then]}`}>{NAME[then]}<Icon n="right" s={15} /></button>}</footer>
          </article></li>; })}</ul>
          {!list.length && <p className="laneempty">{owing ? (owe ? 'Nobody here owes money' : 'Nobody owes you money') : find ? 'No match' : { new: 'New ideas land here', talking: 'You are finding out what they need', quoted: 'They have your proposal', won: 'They said yes', lost: 'Maybe later' }[stage]}</p>}</section>;
      })}</div>
    </main>
  );
}
