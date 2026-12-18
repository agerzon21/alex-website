import { useState } from 'react';
import type { Person, PersonPage } from '../shared/platform';
import { called, first } from './Add';
import { api } from './api';
import { Chan, CHAN } from './chan';
import { note, oops, refresh, useData } from './store';
import { Block, Select } from './ui';
import { go } from './where';

type Mini = { id: number; name: string | null; email: string | null };
/** `strength` weak: a name, or a number or address anybody can type. Shown too, marked "maybe" with what it proves (Alex, December 18, 2026). An older server sends no strength. */
type Match = Mini & { company: string | null; channels: string[]; why: string; strength?: 'strong' | 'weak'; proof?: string; warn?: string | null; from: number; into: number; emails: boolean; blocked: string | null };
/** One person with every channel (server/same.ts, GET people/:id/same). */
interface SameAs { channels: { channel: string; handle: string | null; threads: { id: number }[] }[]; matches: Match[]; merges: { id: number; at: string; from: Mini; channels: string[] }[] }
const Signs = ({ of }: { of: string[] }) => <span className="same-ways">{[...new Set(of.map((c) => (c === 'google' ? 'site' : c)))].map((c) => <Chan key={c} of={c} size="s" />)}</span>;

/**
 * On a client's page: who else could be the same person, with their channels, and who was joined in already. Nothing comes together without Alex's press, and every join can be undone.
 * An older server without people/:id/same: nothing shows.
 */
export function Same({ d }: { d: PersonPage }) {
  const p = d.person, { data, again } = useData<SameAs>(`admin/people/${p.id}/same`), [busy, setBusy] = useState(0), [sure, setSure] = useState(0), [gone, setGone] = useState<number[]>([]), [picked, pick] = useState<Person | null>(null), [find, setFind] = useState(false);
  const all = useData<{ people: Person[] }>(data ? 'admin/people' : null).data?.people.filter((x) => x.id !== p.id) ?? [];
  if (!data) return null;
  const list = data.matches.filter((m) => !gone.includes(m.id));
  // Nothing to suggest: a quiet way in, for somebody Alex knows from elsewhere.
  if (!list.length && !data.merges.length && !d.loose && !picked && !find) return <p className="same-link"><button className="txt" onClick={() => setFind(true)}>Same person as somebody else?</button></p>;
  const join = async (from: number, into: number, who: Mini & { channels?: string[] }, emails = false) => {
    setBusy(from === p.id ? into : from); setSure(0);
    try {
      const r = await api<{ id: number; merge: number }>(`admin/people/${from}/merge`, { into, ...(emails ? { emails: true } : {}) });
      note(`Joined: ${called(who)}${who.channels?.length ? `, ${[...new Set(who.channels.map((c) => CHAN[c] ?? c))].join(', ')}` : ''}`, { undo: () => { api(`admin/people/${into}/unmerge`, { merge: r.merge }).then(() => { refresh(); again(); }, oops); } });
      pick(null); refresh(); again(); if (from === p.id) go(`client/${into}`);
    } catch (e) { oops(e); }
    setBusy(0);
  };
  const not = (m: Mini) => {
    setGone((l) => [...l, m.id]);
    api(`admin/people/${p.id}/apart`, { person: m.id }).then(() => note(`${called(m)} is somebody else`, { undo: () => { api(`admin/people/${p.id}/apart`, { person: m.id, no: false }).then(() => { setGone((l) => l.filter((y) => y !== m.id)); again(); }, oops); } }), (e) => { setGone((l) => l.filter((y) => y !== m.id)); oops(e); });
  };
  const undo = (merge: number, who: Mini) => api(`admin/people/${p.id}/unmerge`, { merge }).then(() => { note(`${called(who)} is apart again`); refresh(); again(); }, oops);
  // Somebody picked by hand: the one who only wrote on a chat becomes part of the other.
  const by = picked && { id: picked.id, name: picked.name, email: picked.email }, hand = by && (d.loose ? { from: p.id, into: by.id } : { from: by.id, into: p.id });
  return (
    <Block title="Same person?" className={list.length ? 'asking same' : 'same'}>
      {list.map((m) => <div key={m.id} className="maybe"><p>{m.strength === 'weak' && <small className="maybe-tag">maybe</small>}This could be <a href={`#client/${m.id}`}><b>{called(m)}</b></a>. <span>{[m.why, m.company, m.email].filter(Boolean).join(', ')}</span> <Signs of={m.channels} /></p>
        {m.strength === 'weak' && m.proof && <p className="soft">{m.proof}</p>}{!m.blocked && m.warn && <p className="warn">{m.warn}</p>}
        {m.blocked ? <p className="soft">{m.blocked}</p> : sure === m.id ? <div className="actions" role="group" aria-label="Both addresses are theirs?"><p>{m.email} and {p.email} both belong to {first(p)}?</p><button className="btn solid" disabled={!!busy} onClick={() => join(m.from, m.into, m, true)}>Yes, one person</button><button className="btn" onClick={() => setSure(0)}>Cancel</button></div>
          : <div className="actions"><button className="btn solid" disabled={!!busy} onClick={() => (m.emails ? setSure(m.id) : join(m.from, m.into, m))}>{busy === m.id ? 'Joining…' : 'Same person'}</button><button className="btn" disabled={!!busy} onClick={() => not(m)}>Somebody else</button></div>}</div>)}
      {by && hand && <div className="maybe"><p>Is this <b>{called(by)}</b>? <span>{by.email}</span></p><div className="actions"><button className="btn solid" disabled={!!busy} onClick={() => join(hand.from, hand.into, by, !!by.email && !!p.email)}>Same person</button><button className="btn" onClick={() => pick(null)}>Cancel</button></div></div>}
      {data.merges.map((x) => <p key={x.id} className="joined">Joined: <b>{called(x.from)}</b> <Signs of={x.channels} /> <button className="txt" onClick={() => undo(x.id, x.from)}>Undo</button></p>)}
      {!list.length && !picked && d.loose && <p className="quiet-line">{first(p)} is new here. If you know them already, find them in your list and the two become one.</p>}
      {all.length > 0 && !picked && <Select label="Find them in your list" none="Find them in your list" value="" find="Name or email" items={all.map((x) => ({ v: String(x.id), label: called(x), hint: x.company ?? x.email ?? undefined }))} set={(v) => pick(all.find((x) => String(x.id) === v) ?? null)} />}
    </Block>
  );
}
