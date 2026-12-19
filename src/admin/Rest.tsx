import { useState, type FormEvent } from 'react';
import { LoginBoxSetup } from './LoginBox';
import { ago, api } from './api';
import { fix, Known } from './Helper';
import { note, oops, refresh, useData } from './store';
import { Block, Bones, Loading, Seg, Trouble } from './ui';
import { SignOut } from './SignOut';
import { Landing } from './Landing';
import { SampleList, TaughtList } from './Samples';
import { Everything } from './Watch';
import { ChatState } from './ChatState';
import { CHATS, type Chat } from '../shared/chats';
import { NotifyLink } from './NotifyBits';
import { Mic } from './Mic';
import { AgentAccess } from './Agents';

type Any = any;
const KIND: Record<string, string> = { fact: 'Facts', rule: 'Rules', style: 'How you write' };
export function Assistant({ signOut, signOutAll, ready }: { signOut: () => void; signOutAll: () => Promise<unknown>; ready: Any }) {
  const { data: d, fail, again } = useData<Any>('admin/knowledge'), [text, setText] = useState(''), [kind, setKind] = useState('fact');
  if (!d) return fail ? <Trouble text={fail} again={again} /> : <Loading><header className="head"><h1>Assistant</h1></header><Bones n={4} h={64} /></Loading>;
  const set = (i: Any, status: string, said: string) => api(`admin/knowledge/${i.id}`, { status }).then(() => { note(said, i.status === 'active' ? { undo: () => { api(`admin/knowledge/${i.id}`, { status: 'active' }).then(refresh, oops); } } : {}); refresh(); }, oops);
  const add = (e: FormEvent) => { e.preventDefault(); if (text.trim()) api('admin/knowledge', { kind, text }).then(() => { setText(''); note('It knows that now'); refresh(); }, oops); };
  const waiting = d.items.filter((i: Any) => i.status === 'proposed'), theirs: Any[] = d.theirs ?? [], s = d.score;
  const tell = (i: Any, status: string, said: string) => api('admin/helper/memory', { person: i.person, id: i.id, status }).then(() => { note(said); refresh(); }, oops);
  return (
    <main className="pg">
      <header className="head"><div><h1>Assistant</h1><p className="lead">{s.sent ? <>You sent <b>{s.sent} of its drafts</b>. Lately you kept <b>{Math.round((s.lately ?? 0) * 100)}%</b> of what it wrote{s.sent > 10 ? `, against ${Math.round(s.kept * 100)}% overall` : ''}. Higher means it sounds more like you.</> : 'It learns by itself from how you change its drafts. Nothing to answer: you see what it learned below, and can remove any of it.'}</p></div></header>
      {waiting.length + theirs.length > 0 && <Block title="Should it remember this?" count={waiting.length + theirs.length} className="asking"><ul className="rowlist">{waiting.map((i: Any) => <li key={i.id}><div><span><b>{i.text}</b><small>For everybody</small></span><button className="btn small" onClick={() => set(i, 'off', 'Left out')}>No</button><button className="btn small solid" onClick={() => set(i, 'active', 'It will use that')}>Yes, use it</button></div></li>)}{theirs.map((i) => <li key={`p${i.id}`}><div><span><b>{i.text}</b><small>Only for {i.name}</small></span><button className="btn small" onClick={() => tell(i, 'off', 'Left out')}>No</button><button className="btn small solid" onClick={() => tell(i, 'active', `Remembered, only for ${i.name}`)}>Yes</button></div></li>)}</ul></Block>}
      <Block title="Teach it something"><p className="quiet-line">This counts for everybody: every client's assistant reads it. What belongs to one client is on their own page.</p><form className="teachline" onSubmit={add}><Seg label="Kind" value={kind} items={[['fact', 'A fact'], ['rule', 'A rule'], ['style', 'How I write']]} set={setKind} /><input value={text} onChange={(e) => setText(e.target.value)} placeholder={kind === 'fact' ? 'I answer within one day' : kind === 'rule' ? 'Never promise a date' : 'Short sentences, no exclamation marks'} aria-label="What it should know" /><Mic /><button className="go" disabled={!text.trim()}>Add</button></form></Block>
      <div className="day3 thirds">{Object.entries(KIND).map(([k, l]) => { const list = d.items.filter((i: Any) => i.kind === k && i.status === 'active'); return <Block key={k} title={l} count={list.length}>{list.length ? <Known items={list.map((i: Any) => ({ id: i.id, text: i.text, small: i.learned ? `Learned ${ago(i.created_at) === 'now' ? 'just now' : ago(i.created_at)}` : undefined }))} save={(id, text, was, again) => fix(`knowledge/${id}`, { text, was, ...(again ? { status: 'active' } : {}) }, 'Corrected')} remove={(id) => set(list.find((i: Any) => i.id === id), 'off', 'Removed')} /> : <p className="quiet-line">Nothing yet.</p>}{k === 'fact' && <details><summary>What it already knows from your site ({d.site.length})</summary><ul className="plainlist words">{d.site.map((x: string) => <li key={x}><span>{x}</span></li>)}</ul></details>}</Block>; })}</div>
      {d.taught && <TaughtList items={d.taught} lessons={d.lessons} />}
      <SampleList items={d.samples ?? []} />
      {(Object.keys(CHATS) as Chat[]).filter((k) => ready[k]).map((k) => <ChatState key={k} of={k} />)}
      <Landing />
      <Everything />
      <NotifyLink />
      <LoginBoxSetup />
      <Block title="Our names"><p className="quiet-line">The email, GitHub, Apple and Google names clients invite us with. <a href="#names">See and change them</a></p></Block>
      <AgentAccess />
      <SignOut here={signOut} everywhere={signOutAll} />
    </main>
  );
}
