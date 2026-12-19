import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { type Draft, MOST_SAMPLES, type Sample, SAMPLE_KINDS, type SampleKind } from '../shared/samples';
import type { Taught } from '../shared/taught';
import { ago, api } from './api';
import { note, oops, refresh, remove } from './store';
import { Area, Block, Field, Icon, Select, Sheet, Switch } from './ui';

const KINDS = Object.entries(SAMPLE_KINDS).map(([v, label]) => ({ v, label }));
/** An answer of Alex's as an example for the assistant: from an email (`message`), or one that is there already (`sample`). Nothing is kept before Save. */
export function SampleSheet({ message, sample, close, done }: { message?: number; sample?: Sample; close: () => void; done?: () => void }) {
  const [f, setF] = useState<(Draft & { status: Sample['status'] }) | null>(sample ? { ...sample, alone: '' } : null), [fail, setFail] = useState(''), [busy, setBusy] = useState(false);
  const get = useCallback(() => { let here = true; setFail(''); api<Draft>('admin/samples/clean', { message }).then((x) => here && setF({ ...x, status: 'active' }), (e) => here && setFail(e.message)); return () => { here = false; }; }, [message]);
  useEffect(() => (sample ? undefined : get()), [sample, get]);
  const save = async (e: FormEvent) => {
    e.preventDefault(); if (!f || busy) return; setBusy(true); setFail('');
    try {
      const { kind, asked, reply, status } = f, r = await api<{ out: string[] }>(sample ? `admin/samples/${sample.id}` : 'admin/samples', { message, kind, asked, reply, status });
      note(r.out.length ? `Saved, but without ${r.out.join(', ')}` : sample ? 'Saved' : 'Saved. The assistant takes it as an example', sample ? {} : { go: { text: 'All examples', to: '#assistant' } }); refresh(); done?.(); close();
    } catch (x) { setFail((x as Error).message); setBusy(false); }
  };
  // At the end of the page, because the inbox has styles of its own for everything inside it.
  return createPortal(<Sheet title={sample ? 'Example' : 'Use as an example'} close={close}>
    {!f ? fail ? <div className="form"><p className="warn wide" role="alert">{fail}</p><footer><button type="button" className="btn" onClick={close}>Close</button><button type="button" className="btn" onClick={get}>Try again</button></footer></div> : <p className="soft samplewait" role="status">Taking out names, numbers and places…</p>
      : <form className="form" onSubmit={save}>
        <p className="soft wide">{f.alone ? <><b className="warn">Please check it for names.</b> {f.alone} So only fixed rules took the details out.</> : <>Words such as [name] stand for what was taken out. The assistant copies how you answer, never a price or a day.</>}</p>
        <Field label="What it is" wide group><Select label="What it is" value={f.kind} items={KINDS} set={(v) => setF({ ...f, kind: v as SampleKind })} /></Field>
        <Field label="They asked" wide><Area value={f.asked} min={2} maxLength={600} onChange={(e) => setF({ ...f, asked: e.target.value })} placeholder="Nothing: you wrote first" /></Field>
        <Field label="You answered" wide><Area value={f.reply} min={4} maxLength={4000} required onChange={(e) => setF({ ...f, reply: e.target.value })} /></Field>
        {sample && <div className="f wide"><Switch on={f.status === 'active'} set={(on) => setF({ ...f, status: on ? 'active' : 'off' })}>The assistant uses it</Switch></div>}
        {fail && <p className="warn wide" role="alert">{fail}</p>}
        <footer>{sample && <button type="button" className="btn bad" onClick={() => { remove('samples', sample.id, 'The example is removed'); close(); }}><Icon n="trash" s={18} />Remove</button>}<i /><button type="button" className="btn" onClick={close}>Cancel</button><button className="go" disabled={busy || !f.reply.trim()}>{busy ? 'Saving…' : 'Save'}</button></footer>
      </form>}
  </Sheet>, document.body);
}

/** On the Assistant page. */
export function SampleList({ items }: { items: Sample[] }) {
  const [open, setOpen] = useState<Sample | null>(null), full = items.length >= MOST_SAMPLES;
  return <Block title="Examples of how you answer" count={items.length}>
    {items.length ? <><p className="quiet-line">When somebody asks something similar, the assistant looks at one or two of these.{full && ` ${MOST_SAMPLES} are plenty. Remove one before you add another.`}</p>
      <ul className="rowlist samples">{items.map((x) => <li key={x.id}><div><button className="rowtext" onClick={() => setOpen(x)}><span><b>{SAMPLE_KINDS[x.kind]}{x.status === 'off' && <i>Off</i>}</b><small className="clip">{x.asked || x.reply}</small></span></button></div></li>)}</ul></>
      : <p className="quiet-line">Nothing yet. Open an email you sent and press “Use as an example”. The assistant then answers others in the same way.</p>}
    {open && <SampleSheet sample={open} close={() => setOpen(null)} />}
  </Block>;
}

/** One thing it learned, in a line. Words in square brackets were details, which are never kept. */
const said = (x: Taught): [string, string] => {
  const q = (s: string) => `“${s}”`, when = ago(x.created_at), at = when === 'now' ? 'just now' : when, chat = x.chat ? 'In a chat. ' : '';
  if (x.kind === 'change') return [`You asked: ${x.preset ? x.ask : q(x.ask)}`, `${chat}${x.words_before && x.words_after ? `${x.words_before} words became ${x.words_after}. ` : ''}${at}`];
  if (x.kind === 'edit') return [x.gone[0] && x.came[0] ? `You changed ${q(x.gone[0])} to ${q(x.came[0])}` : x.gone[0] ? `You took out ${q(x.gone[0])}` : `You wrote ${q(x.came[0])}`, `${chat}Your edit before sending${x.gone.length + x.came.length > 2 ? `, ${x.gone.length + x.came.length} sentences` : ''}. ${at}`];
  return [`You wrote one alone: ${q(x.came[0] ?? '')}`, `${x.words_after} words. Counts less, because it may come from somewhere else. ${at}`];
};
/**
 * "What it learned from you" on the Assistant page (Alex, December 19, 2026): what it keeps from how Alex changes its drafts (server/taught.ts), newest first. Each can go for good.
 */
/** One of its own lessons from an edit, saved without a question: for everybody (`person` empty) or for one client. */
export interface Lesson { key: string; id: number; text: string; person: number | null; name: string | null; created_at: string }
export function TaughtList({ items, lessons = [] }: { items: Taught[]; lessons?: Lesson[] }) {
  const [all, setAll] = useState(false), shown = all ? items : items.slice(0, 8);
  const drop = (x: Taught) => api(`admin/taught/${x.id}/remove`, {}).then(() => { note('Removed. It no longer learns from that'); refresh(); }, oops);
  const forget = (l: Lesson) => (l.person ? api('admin/helper/memory', { person: l.person, id: l.id, status: 'off' }) : api(`admin/knowledge/${l.id}`, { status: 'off' })).then(() => { note('Forgotten'); refresh(); }, oops);
  return <Block title="What it learned from you" count={items.length}>
    <p className="quiet-line">{items.length + lessons.length ? 'It learns by itself from how you change its drafts: the quick buttons, what you ask for, and what you edit before sending. A reply you write alone counts less. Only the manner is kept, never names, numbers or prices.' : 'Nothing yet. When you press Shorter or Warmer, say what to change, or edit a draft before sending, it learns from that by itself.'}</p>
    {lessons.length > 0 && <ul className="rowlist taught">{lessons.map((l) => <li key={l.key}><div><span><b>{l.text}</b><small>{l.person ? `Only for ${l.name}` : 'For everybody'}. From an edit of yours, {ago(l.created_at) === 'now' ? 'just now' : ago(l.created_at)}</small></span><button className="btn small" aria-label={`Forget: ${l.text}`} onClick={() => forget(l)}>Forget</button></div></li>)}</ul>}
    {items.length > 0 && <ul className="rowlist taught">{shown.map((x) => { const [b, small] = said(x); return <li key={x.id}><div><span><b>{b}</b><small>{small}</small></span><button className="btn small" aria-label={`Remove: ${b}`} onClick={() => drop(x)}>Remove</button></div></li>; })}</ul>}
    {items.length > 8 && <button className="txt" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${items.length}`}</button>}
  </Block>;
}
