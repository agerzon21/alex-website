import { useState } from 'react';
import type { Person, PersonPage } from '../shared/platform';
import { chatName } from '../shared/chats';
import { called, first } from './Add';
import { api } from './api';
import { later, note, oops, refresh, useData } from './store';
import { Block, Select } from './ui';
import { go } from './where';

type Other = Pick<Person, 'id' | 'name' | 'email'> & { why?: string };
/** Who is about to become one, until the time for Undo is over. It has to survive a look at another page. */
const joining = new Map<number, Other>();
/** On the page of somebody who only wrote on WhatsApp or Instagram: whether Alex knows them already. Nothing comes together without Alex's click. */
export function Same({ d }: { d: PersonPage }) {
  const p = d.person, on = [...new Set(d.threads.map((t) => chatName(t.channel)).filter(Boolean))].join(' and '), [, again] = useState(0), [picked, pick] = useState<Other | null>(null), [gone, setGone] = useState<number[]>([]), wait = joining.get(p.id);
  const all = useData<{ people: Person[] }>(d.loose ? 'admin/people' : null).data?.people.filter((x) => x.id !== p.id) ?? [];
  if (!d.loose) return null;
  const list: Other[] = [...(picked ? [picked] : []), ...(d.same ?? []).filter((x) => x.id !== picked?.id && !gone.includes(x.id))];
  const join = (x: Other) => {
    joining.set(p.id, x); again((n) => n + 1);
    later(`Same person as ${called(x)}`, () => api(`admin/people/${p.id}/merge`, { into: x.id }).then(() => { joining.delete(p.id); if (location.hash.startsWith(`#client/${p.id}`)) go(`client/${x.id}`); refresh(); }, (e) => { joining.delete(p.id); again((n) => n + 1); oops(e); refresh(); }), () => { joining.delete(p.id); again((n) => n + 1); });
  };
  const not = (x: Other) => {
    if (x === picked) return pick(null);
    setGone((l) => [...l, x.id]);
    api(`admin/people/${p.id}/apart`, { person: x.id }).then(() => { note(`${called(x)} is somebody else`, { undo: () => { api(`admin/people/${p.id}/apart`, { person: x.id, no: false }).then(() => { setGone((l) => l.filter((y) => y !== x.id)); refresh(); }, oops); } }); refresh(); }, (e) => { setGone((l) => l.filter((y) => y !== x.id)); oops(e); });
  };
  return (
    <Block title="Do you know them?" className={list.length && !wait ? 'asking same' : 'same'}>
      {wait ? <p role="status">This is {called(wait)}. Their messages move there as soon as the note with Undo is gone.</p> : <>
        {list.map((x) => <div key={x.id} className="maybe"><p>{x.why ? 'This could be' : 'Is this'} <b>{called(x)}</b>{x.why ? '.' : '?'} <span>{[x.why, x.name && x.email].filter(Boolean).join(', ')}</span></p><div className="actions"><button className="btn solid" onClick={() => join(x)}>Same person</button><button className="btn" onClick={() => not(x)}>{x === picked ? 'Cancel' : 'Somebody else'}</button></div></div>)}
        {!list.length && <p className="quiet-line">{p.email ? <>Emails to {p.email} come back. If they wrote again from the right address, find that one here, and the two become one.</> : <>{first(p)} is new here, because they wrote on {on}.</>}</p>}
        {all.length > 0 && !picked && <Select label="Find them in your list" none="Find them in your list" value="" find="Name or email" items={all.map((x) => ({ v: String(x.id), label: called(x), hint: x.company ?? (x.name ? x.email ?? undefined : undefined) }))} set={(v) => pick(all.find((x) => String(x.id) === v) ?? null)} />}
      </>}
    </Block>
  );
}
