import { useState } from 'react';
import { Blank, Btn, Face, Field, Lnk, Phone, Said, Seg, Two } from '../bits';
import './posts.css';

/** Stride, the made-up running club app: a club feed where people post and comment, and can report or block. */
const Mark = ({ s = 28 }: { s?: number }) => (
  <svg width={s} height={s} viewBox="0 0 32 32" aria-hidden><rect width="32" height="32" rx="9" fill="#e4572e" /><path d="M8 21l5-8 4 5 6-8" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
interface Note { id: string; by: string; text: string }
interface Post extends Note { at: string; pic?: [string, number]; comments: Note[] }
const ME = 'Sam Okafor';
const POSTS: Post[] = [
  { id: 'p1', by: 'Maya Lin', at: '2 h', text: 'Sunrise loop done! The fog over the river was something else.', pic: ['Fog over the river', 200], comments: [{ id: 'c1', by: 'Jon Price', text: 'Wish I had been there.' }, { id: 'c2', by: 'Rob Vance', text: 'Cheap watches at my link, best deals!!!' }] },
  { id: 'p2', by: 'Rob Vance', at: '4 h', text: 'FREE running shoes for the first 40 people, send me your card number.', comments: [] },
  { id: 'p3', by: 'Jon Price', at: '5 h', text: 'Who wants to share a ride to the race on Sunday? I have three seats.', comments: [{ id: 'c3', by: 'Kit Rowe', text: 'Me, please! I live near the bridge.' }] },
];
const REASONS = [['spam', 'Spam'], ['rude', 'Rude or mean'], ['off', 'Not about running'], ['else', 'Something else']] as const;
type Reason = (typeof REASONS)[number][0];
interface Report { id: string; by: string; text: string; why: string; fate: '' | 'removed' | 'kept' }

export default function Demo() {
  const [extra, setExtra] = useState<Record<string, Note[]>>({}), [writing, setWriting] = useState<string | null>(null), [draft, setDraft] = useState('');
  const [menu, setMenu] = useState<string | null>(null), [reporting, setReporting] = useState<string | null>(null), [reason, setReason] = useState<Reason | ''>('');
  const [hidden, setHidden] = useState<string[]>([]), [blocked, setBlocked] = useState<string[]>([]), [lastBlock, setLastBlock] = useState(''), [reports, setReports] = useState<Report[]>([]), [removed, setRemoved] = useState<string[]>([]);
  const [side, setSide] = useState<0 | 1>(0), [n, setN] = useState(0);
  const first = (s: string) => s.split(' ')[0];
  const all = POSTS.map((p) => ({ ...p, comments: [...p.comments, ...(extra[p.id] ?? [])] }));
  const find = (id: string) => all.flatMap((p) => [p as Note, ...p.comments]).find((x) => x.id === id)!;
  const send = (pid: string) => { const t = draft.trim(); if (!t) return; setN((k) => k + 1); setExtra((e) => ({ ...e, [pid]: [...(e[pid] ?? []), { id: `m${n}`, by: ME, text: t }] })); setDraft(''); setWriting(null); };
  const report = () => {
    const x = find(reporting!);
    setReports((r) => [{ id: x.id, by: x.by, text: x.text, why: REASONS.find(([k]) => k === reason)![1], fate: '' }, ...r]);
    setHidden((h) => [...h, x.id]); setReporting(null); setReason('');
  };
  const block = (who: string) => { setBlocked((b) => [...b, who]); setLastBlock(who); setMenu(null); };
  const decide = (id: string, fate: 'removed' | 'kept') => { setReports((r) => r.map((x) => (x.id === id ? { ...x, fate } : x))); if (fate === 'removed') setRemoved((r) => [...r, id]); };

  /** One post or comment: its "..." menu, the report form, or the note that it's hidden. */
  const item = (x: Note, body: (more: JSX.Element | null) => JSX.Element) => {
    if (hidden.includes(x.id)) return <div className="w-posts-gone" role="status"><b>Thanks, we'll look at it.</b>You won't see this {x.id.startsWith('p') ? 'post' : 'comment'} anymore.<Btn quiet className="two-only" onClick={() => setSide(1)}>See Dana's reports</Btn></div>;
    const mine = x.by === ME;
    const more = mine ? null : <button type="button" className="w-posts-more" aria-expanded={menu === x.id} aria-label={`More about ${first(x.by)}'s ${x.id.startsWith('p') ? 'post' : 'comment'}`} onClick={() => { setMenu(menu === x.id ? null : x.id); setReporting(null); }}>···</button>;
    return <>
      {body(more)}
      {menu === x.id && <div className="w-posts-menu"><Btn onClick={() => { setReporting(x.id); setMenu(null); setReason(''); }}>Report</Btn><Btn className="red" onClick={() => block(x.by)}>Block {first(x.by)}</Btn></div>}
      {reporting === x.id && <div className="w-posts-report">
        <b>What's wrong with it?</b>
        <Seg label="Reason" options={REASONS} value={reason as Reason} set={setReason} />
        <div className="w-posts-row"><Btn disabled={!reason} onClick={report}>Send report</Btn><Lnk onClick={() => setReporting(null)}>Cancel</Lnk></div>
      </div>}
    </>;
  };

  const shown = all.filter((p) => !blocked.includes(p.by) && !removed.includes(p.id));
  const phone = (
    <Phone label="Sam's phone">
      <div className="w-posts-app">
        <p className="w-posts-brand"><Mark />Stride · Club feed</p>
        {lastBlock && blocked.includes(lastBlock) && <p className="w-posts-blocked" role="status"><span>You blocked {lastBlock}. Their posts are gone.</span><Lnk onClick={() => { setBlocked((b) => b.filter((x) => x !== lastBlock)); setLastBlock(''); }}>Undo</Lnk></p>}
        <ul className="w-posts-feed">{shown.map((p) => (
          <li key={p.id} className="w-posts-post">{item(p, (more) => <>
            <div className="w-posts-who"><Face name={p.by} /><span><b>{p.by}</b><small>{p.at} ago</small></span>{more}</div>
            <p>{p.text}</p>
            {p.pic && <Blank className="w-posts-pic" label={p.pic[0]} hue={p.pic[1]} ratio="16 / 7" />}
          </>)}
            {!hidden.includes(p.id) && <div className="w-posts-comments">
              {p.comments.filter((c) => !blocked.includes(c.by) && !removed.includes(c.id)).map((c) => (
                <div key={c.id} className="w-posts-c">{item(c, (more) => <div className="w-posts-who"><Face name={c.by} size={30} /><p className="w-posts-bubble"><b>{c.by === ME ? 'You' : c.by}</b>{c.text}</p>{more}</div>)}</div>
              ))}
              {writing === p.id ? <div className="w-posts-write">
                <Field label="Your comment" value={draft} set={setDraft} placeholder="Say something nice" autoFocus onKeyDown={(e) => { if (e.key === 'Enter') send(p.id); }} />
                <div className="w-posts-row"><Btn disabled={!draft.trim()} onClick={() => send(p.id)}>Post</Btn><Lnk onClick={() => setWriting(null)}>Cancel</Lnk></div>
              </div> : <Lnk onClick={() => { setWriting(p.id); setDraft(''); }}>Write a comment</Lnk>}
            </div>}
          </li>
        ))}</ul>
      </div>
    </Phone>
  );
  const owner = (
    <div className="w-posts-own">
      <h3>Reports to look at</h3>
      {reports.length ? <ul className="w-posts-feed">{reports.map((r) => (
        <li key={r.id} className={`w-posts-rep${r.fate ? '' : ' new'}`}>
          <span className="w-posts-tag">{r.why}</span>
          <p><b>{r.by}</b>: <q>{r.text}</q></p>
          <p className="w-posts-dim">Reported by Sam Okafor, just now</p>
          {r.fate ? <p className="w-posts-done" role="status">{r.fate === 'removed' ? 'Removed for everyone.' : 'Kept. Only Sam no longer sees it.'}</p>
            : <div className="w-posts-row"><Btn onClick={() => decide(r.id, 'removed')}>Remove for everyone</Btn><Btn quiet onClick={() => decide(r.id, 'kept')}>Keep it</Btn></div>}
        </li>
      ))}</ul> : <Said>No reports yet. When somebody reports a post or a comment, it lands here.</Said>}
      {blocked.length ? <p className="w-posts-dim">Sam blocked {blocked.join(', ')}. Only Sam stops seeing them.</p> : null}
      <p className="w-posts-law">Apple and Google both require apps where people post to let them report content and block people. Both are built in.</p>
    </div>
  );
  return <div className="w-posts"><Two a={phone} b={owner} labels={["Sam's phone", 'What Dana, the owner, sees']} at={side} set={setSide} /></div>;
}
