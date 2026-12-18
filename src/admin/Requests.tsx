import { useEffect, useRef, useState, type ReactNode } from 'react';
import { FormatArea } from './Format';
import { Marked } from '../shared/Marked';
import { updateLink } from '../shared/markup';
import type { ProjectPage, Proposal, Request, RequestNote } from '../shared/platform';
import { openAdd } from './Add';
import { api, ApiError } from './api';
import { useAbout } from './desk';
import { Loop, Shown } from './Loop';
import { Work } from './Work';
import { change, mailed, note, oops, refresh, useData } from './store';
import { addDays, due as dueText, since, today } from './time';
import { Area, Bones, Icon, Loading, Nothing, PHONE, Trouble, useMedia } from './ui';
import { go, waits } from './where';

/** The one thing to do on a page, with its button. */
export function Lead({ text, urgent = false, due, children }: { text: ReactNode; urgent?: boolean; due?: string | null; children?: ReactNode }) {
  const d = due ? dueText(due) : null;
  return <section className={`next${urgent ? ' urgent' : ''}`} aria-label="Next step"><div><span>Next</span><p>{text}{d && <em className={d.late ? 'late' : ''}> {d.late ? d.text : `due ${d.text}`}</em>}</p></div>{children}</section>;
}
const AddRequest = () => <button className="btn" onClick={() => openAdd({ what: 'request' })}><Icon n="plus" s={18} />New request</button>;
const open = (r: Request) => ['new', 'working', 'ready'].includes(r.status);
const STATUS = (r: Request): [string, string] => {
  if (r.status === 'ready' && r.approved_at) return ['Publishing', 'green']; if (r.status === 'ready') return ['Ready for your check', 'amber']; if (r.status === 'working') return ['Being worked on', 'blue']; if (r.status === 'live') return ['Published', 'green'];
  if (r.status === 'answered') return ['Answered', 'gray']; if (r.status === 'declined') return ['Declined', 'gray'];
  return r.level === 'flagged' ? ['Be careful', 'red'] : r.level === 'alex' ? ['Needs you', 'amber'] : r.level === 'simple' ? ['New, looks simple', 'blue'] : ['New', 'blue'];
};
export const Status = ({ r }: { r: Request }) => { const [t, c] = STATUS(r); return <span className="status"><i className={`dot ${c}`} />{t}</span>; };
export function RequestRow({ r, who = true, now = false }: { r: Request; who?: boolean; now?: boolean }) {
  return <li><a href={`#requests/${r.id}`} aria-current={now ? 'true' : undefined} className="reqrow"><span><b>{r.title}</b><small>{who && `${r.person}, `}{since(r.done_at ?? r.created_at)}</small></span><Status r={r} /></a></li>;
}

export default function Requests({ open: id }: { open: number | null }) {
  const { data, fail, again } = useData<{ requests: Request[] }>('admin/requests', 30_000), [old, setOld] = useState(false), phone = useMedia(PHONE), last = useRef<number | null>(null);
  if (!data) return fail ? <Trouble text={fail} again={again} /> : <Loading><header className="head"><h1>Requests</h1></header><Bones n={4} h={70} /></Loading>;
  const l = [...data.requests].sort((a, b) => b.created_at.localeCompare(a.created_at)), mine = l.filter(waits).sort((a, b) => Number(b.status === 'ready') - Number(a.status === 'ready')), going = l.filter((r) => open(r) && !waits(r)), done = l.filter((r) => !open(r));
  if (!l.length) return <main className="pg"><header className="head"><h1>Requests</h1><AddRequest /></header><Nothing title="No requests yet">When a client asks for a change in their portal, the assistant reads it, says how risky it is and prepares a preview. Nothing goes live before you approve it here. A change from an email or a call you can add yourself.</Nothing></main>;
  // What is open stays open, also when approving it moves it to another group.
  const at = id ?? l.find((r) => r.id === last.current)?.id ?? mine[0]?.id ?? going[0]?.id ?? done[0]?.id, group = (t: string, g: Request[]) => g.length > 0 && <section><h2>{t}<span>{g.length}</span></h2><ul className="rowlist">{g.map((r) => <RequestRow key={r.id} r={r} now={r.id === at && !(phone && !id)} />)}</ul></section>;
  last.current = at;
  return (
    <main className={`pg wide split${id ? ' picked' : ''}`}>
      <div className="splitlist"><header className="head"><div><h1>Requests</h1><p className="lead">{mine.length ? `${mine.length} ${mine.length === 1 ? 'is' : 'are'} waiting for you.` : 'Nothing is waiting for you.'}</p></div><AddRequest /></header>
        {group('Waiting for you', mine)}{group('In the works', going)}{done.length > 0 && (old || !mine.length && !going.length || done.some((r) => r.id === id) ? group('Done', done) : <button className="txt" onClick={() => setOld(true)}>Show {done.length} finished</button>)}</div>
      <One key={at} id={at} shown={!(phone && !id)} />
    </main>
  );
}

const WHO: Record<RequestNote['who'], string> = { client: '', me: 'You', agent: 'Agent', system: 'gerz.dev' };
/**
 * What the checker wrote down, in any of the ways it may arrive: pairs of before and after, warnings, or plain lines.
 * Warnings are repeated in the second look, because a wrong price or phone number is easy to miss.
 */
interface Report { pairs: { file?: string; before: string; after: string }[]; warnings: string[]; lines: string[] }
export function report(text: string | null): Report {
  const out: Report = { pairs: [], warnings: [], lines: [] }, t = text?.trim(); if (!t) return out;
  if (/^[[{]/.test(t)) try {
    const j = JSON.parse(t), list: any[] = Array.isArray(j) ? j : j.changes ?? [];
    for (const c of list) if (typeof c === 'string') out.lines.push(c); else if (c && ('before' in c || 'after' in c)) out.pairs.push({ file: c.file, before: String(c.before ?? ''), after: String(c.after ?? '') });
    for (const w of j.warnings ?? []) out.warnings.push(String(w?.text ?? w)); return out;
  } catch { /* plain text after all */ }
  let before: string | null = null;
  for (const raw of t.split(/\n+/)) {
    const l = raw.replace(/^[-•*]\s+/, '').trim(), b = l.match(/^before:\s*(.*)$/i), a = l.match(/^after:\s*(.*)$/i), arrow = l.match(/^(.+?)\s+(?:→|->|=>)\s+(.+)$/); if (!l) continue;
    if (b) before = b[1]; else if (a) { out.pairs.push({ before: before ?? '', after: a[1] }); before = null; } else if (/^(warning|careful|check)\s*:|^!|^(a (price|phone number) changes|a link now leads)/i.test(l)) out.warnings.push(l.replace(/^(warning|careful|check)\s*:\s*|^!\s*/i, '')); else if (arrow) out.pairs.push({ before: arrow[1], after: arrow[2] }); else out.lines.push(l);
  }
  return out;
}
/** Which version Alex looked at, by request. Only that one can be published. */
const looked = new Map<number, string | null>();
type Mode = 'ask' | 'no' | 'answer' | 'note' | 'offer';
function One({ id, shown: onScreen }: { id: number; shown: boolean }) {
  useAbout('requests', onScreen ? id : null);
  const { data, fail, again } = useData<{ request: Request; notes: RequestNote[] }>(`admin/requests/${id}`, 10_000), was = useRef('');
  const [seen, setSeen] = useState<string | null | undefined>(looked.get(id)), [moved, setMoved] = useState(''), [mode, setMode] = useState<Mode | null>(null), [text, setText] = useState(''), [check, setCheck] = useState(false), [busy, setBusy] = useState(false), shown = useRef(0), panel = useRef<HTMLDivElement>(null), phone = useMedia(PHONE), r = data?.request, quick = r?.status === 'ready' && !!r.approved_at;
  useEffect(() => { if (!r) return; if (was.current === 'ready' && r.status === 'live') { note(`Published: ${r.title}`); refresh(); } was.current = r.status; }, [r]);
  const other = seen !== undefined && !!r && seen !== r.commit, ready = seen !== undefined && !other, stale = other ? 'This changed since you looked at it.' : moved;
  useEffect(() => { if (mode || check) panel.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [mode, check, stale]);
  // On a phone Send stays in sight while Alex writes (admin.css .second.write>.actions): above the tab bar, and above the keyboard while it is open, which the page itself doesn't know of.
  useEffect(() => {
    const vv = window.visualViewport, e = panel.current; if (!mode || !phone || !vv || !e) return;
    const keep = () => { const kb = innerHeight - vv.height - vv.offsetTop; if (innerHeight - vv.height > 120 && kb > 0) e.style.setProperty('--keep', `${Math.round(kb)}px`); else e.style.removeProperty('--keep'); };
    keep(); vv.addEventListener('resize', keep); vv.addEventListener('scroll', keep);
    return () => { vv.removeEventListener('resize', keep); vv.removeEventListener('scroll', keep); e.style.removeProperty('--keep'); };
  }, [mode, phone]);
  if (!r) return <article className="one" aria-busy={!fail}>{fail ? <Nothing title="This didn't load" act={<button className="btn" onClick={again}>Try again</button>}>{fail}</Nothing> : <Bones n={3} h={130} />}</article>;
  const H = phone ? 'h1' : 'h2', S = phone ? 'h2' : 'h3', name = r.person.split(' ')[0], notes = data!.notes.filter((n) => !n.draft), live = open(r) && !quick;
  const forget = () => { looked.delete(id); setSeen(undefined); }, look = () => { looked.set(id, r.commit); setSeen(r.commit); setMoved(''); };
  const start = (m: Mode) => { setCheck(false); setMode(m); setText(m === 'no' ? 'Thank you for the idea. I would leave this one out for now, because \n\nIf it matters a lot to you, tell me more and we find a way.' : m === 'offer' ? "I can build that. It is more than a small change, so I'm writing you a proposal with one fixed price. You get an email when it's ready, and nothing starts before you say yes." : ''); }; // The email adds the greeting and the name.
  // The proposal belongs to the same project, so a yes adds to it instead of starting a second one.
  const offer = async () => { const { project } = await api<ProjectPage>(`admin/projects/${r.project_id}`), x = await api<Proposal>('admin/proposals', { person_id: project.person_id, project_id: r.project_id, title: 'An addition to what you have', intro: `Hi ${name},\n\nYou asked: "${(r.body || r.title).split('\n')[0].slice(0, 300)}" This is what I would build for it.`, items: [], steps: ['You say yes, and half of the price gets us started.', 'I build it, and you try it.', 'It goes live when you say so. Then the other half is due.'], credit_line: true, valid_until: addDays(today(), 21) }); go(`client/${project.person_id}/proposal/${x.id}`); };
  const send = async () => {
    setBusy(true);
    try {
      const sent = await api(`admin/requests/${id}/note`, { text: text.trim(), visible: mode !== 'note' });
      if (mode === 'no' || mode === 'answer' || mode === 'offer') await api(`admin/requests/${id}`, { status: mode === 'no' ? 'declined' : 'answered' });
      if (sent?.emailed === false) mailed(sent, r.person); else note(mode === 'note' ? 'Note saved' : `Sent to ${r.person}`); setMode(null); refresh(); if (mode === 'offer') await offer();
    } catch (e) { oops(e); } setBusy(false);
  };
  const publish = async () => {
    if (busy || Date.now() - shown.current < 600) return; // A double click on the first button must not skip the second look.
    if (!ready) return; setBusy(true);
    // The version from the moment the preview was opened, never the one that was loaded since.
    try { await api(`admin/requests/${id}/approve`, { commit: seen ?? null }); setCheck(false); note(`Approved. ${name} hears from you as soon as it is live.`); refresh(); } catch (e) { if (e instanceof ApiError && e.status === 409) { forget(); setMoved(e.message); refresh(); } else oops(e); } setBusy(false);
  };
  const live1 = async () => { setBusy(true); try { const x = await api(`admin/requests/${id}`, { status: 'live' }); if (x?.emailed === false && r.by === 'client') mailed(x, r.person); else note(r.by === 'client' ? `Published, and ${name} knows` : 'Published'); setCheck(false); refresh(); } catch (e) { oops(e); } setBusy(false); };
  const did = report(r.changes), changed = did.pairs.length + did.lines.length + did.warnings.length > 0, bad = r.level === 'flagged';
  const verdict = r.level === 'simple' ? 'Simple. The assistant can do it.' : r.level === 'alex' ? (r.status === 'new' ? 'This needs your decision.' : 'What the assistant thinks') : bad ? 'Be careful with this one.' : 'Not judged yet.';
  const empty = mode !== 'note' && text.trim().length < 3, gap = mode === 'no' && /because \n/.test(text);
  return (
    <article className="one">
      <button className="backlink onlyphone" onClick={() => go('requests')}><Icon n="left" s={16} />Requests</button>
      <header><div><H className="asktitle">{r.title}</H><p className="reach"><a href={`#project/${r.project_id}`}>{r.project}</a><span>{r.person}, {since(r.created_at)}</span>{r.follows && <a href={`#requests/${r.follows}`}>A change to an earlier request</a>}</p></div><Status r={r} /></header>
      <Work r={r} />
      {quick && <div className="going" role="status"><p><b>Approved.</b> It goes live next, and then {name} gets an email.</p><button className="btn small" disabled={busy} onClick={live1}>It is live already</button></div>}
      <div className="onebody"><div className="oneparts">
        <section><S>What {r.by === 'client' ? name : 'you'} asked for</S><p className="pre asked">{r.body || r.title}</p>{r.thread && <a className="txt" href={`#${r.thread}`}>See their message</a>}</section>
        <section className={bad ? 'careful' : ''}><S>{verdict}</S>{r.reason && <p>{r.reason}</p>}{r.plan && !changed && <p><b>The plan:</b> {r.plan}</p>}
          </section>
        <Loop r={r} notes={data!.notes} name={name} />
        {(changed || (r.status === 'ready' && r.preview_url)) && <section className="did"><S>What was changed</S>
          {did.warnings.length > 0 && <ul className="warnings">{did.warnings.map((c, i) => <li key={i}>{c}</li>)}</ul>}
          {did.pairs.length > 0 && <ul className="pairs">{did.pairs.map((c, i) => <li key={i}>{c.file && <small>{c.file}</small>}<del>{c.before || 'Nothing'}</del><ins>{c.after || 'Nothing'}</ins></li>)}</ul>}
          {did.lines.length > 0 && <ul className="changelist">{did.lines.map((c, i) => <li key={i}>{c}</li>)}</ul>}
          {r.preview_url && r.status === 'ready' && !quick && <a className="btn" href={r.preview_url} target="_blank" rel="noreferrer" onClick={look} onAuxClick={look}><Icon n="out" s={18} />Open the preview</a>}</section>}
      </div>
      {notes.length > 0 && <section className="noteslist"><S>So far</S><ul>{notes.map((n) => <li key={n.id} className={n.who}><p><b>{n.update ? `Update for ${name}` : WHO[n.who] || name}</b><time>{since(n.created_at)}</time>{!n.visible && <span>only you see this</span>}</p>{n.who === 'agent' && n.text.length > 280 ? <details><summary>{n.text.split('\n')[0].slice(0, 90) || 'The handoff'}</summary><p className="pre">{n.text}</p></details> : (n.who === 'me' && n.visible) || n.update ? <Marked text={n.text} links={n.update ? updateLink : undefined} /> : <p className="pre">{n.text}</p>}{n.update && <Shown n={n} name={name} />}</li>)}</ul></section>}</div>
      <div ref={panel} className="foot">
        {check ? <div className="second" role="group" aria-label="Before it goes live" onKeyDown={(e) => { if (e.key === 'Escape') setCheck(false); }}><div><h2>{r.status === 'working' ? `Tell ${name} it is live?` : `Publish this to ${r.project}?`}</h2><p>{r.status === 'working' ? `This closes the request and emails ${r.person}.` : `It replaces what visitors see now. ${r.person} gets an email when it is live.`}</p>{bad && <p className="warn">The assistant marked this as risky: {r.reason}</p>}{did.warnings.map((w) => <p key={w} className="warn">{w}</p>)}{r.status === 'ready' && (stale ? <p className="warn" role="alert">{stale} Look again, then publish.</p> : !ready && r.preview_url && <p>You haven't opened the preview yet.</p>)}</div><div className="actions"><button className="btn" onClick={() => setCheck(false)}>Not yet</button>{r.status === 'ready' && !ready && r.preview_url ? <a className="go" href={r.preview_url} target="_blank" rel="noreferrer" onClick={look} onAuxClick={look}>Open the preview</a> : <button className="go" disabled={busy} onClick={r.status === 'working' ? live1 : publish}>{busy ? 'One moment…' : r.status === 'working' ? `Yes, tell ${name}` : 'Yes, publish it'}</button>}</div></div>
          : mode ? <div className="second write"><h2>{mode === 'ask' ? `Ask ${name} a question` : mode === 'no' ? 'Say no kindly' : mode === 'answer' ? `Answer ${name}` : mode === 'offer' ? `Tell ${name} a proposal is coming` : 'A note for yourself'}</h2>{mode === 'note' ? <Area autoFocus value={text} min={3} onChange={(e) => setText(e.target.value)} aria-label="Your text" /> : <FormatArea autoFocus value={text} min={3} who={name} onChange={setText} aria-label="Your text" />}{mode !== 'note' && <p className="soft">{name} gets this as an email, with a greeting and your name around it{mode === 'no' ? ', and the request is closed' : mode === 'answer' ? ', and the request is done' : mode === 'offer' ? '. Then you write the proposal' : ''}.{gap && <b className="warn"> Finish the sentence after “because”.</b>}</p>}<div className="actions"><button className="btn" onClick={() => setMode(null)}>Cancel</button><button className="go" disabled={busy || !text.trim() || empty || gap} onClick={send}>{busy ? 'Sending…' : mode === 'note' ? 'Save note' : `Send to ${name}`}</button></div></div>
            : <div className="actions">{live && r.status === 'ready' && <button className="go" onClick={() => { shown.current = Date.now(); if (!r.preview_url && !ready) look(); setCheck(true); }}>Approve and publish</button>}{r.status === 'new' && (bad ? <button className="go" onClick={() => start('ask')}>Ask a question</button> : <button className="go" onClick={() => change('requests', r, { status: 'working' }, `Started: ${r.title}`)}>Start on it</button>)}{r.status === 'working' && <button className="go" onClick={() => { shown.current = Date.now(); setCheck(true); }}>It is live</button>}{live && !(bad && r.status === 'new') && <button className="btn" onClick={() => start('ask')}>Ask a question</button>}{live && r.by === 'client' && r.status === 'new' && r.level !== 'simple' && <button className="btn" onClick={() => start('offer')}>Make a proposal</button>}{live && (r.status === 'new' || r.status === 'working') && <button className="btn" onClick={() => start('answer')}>Answer without a change</button>}{live && <button className="btn" onClick={() => start('no')}>Say no kindly</button>}<button className="txt" onClick={() => start('note')}>Note for yourself</button></div>}
      </div>
    </article>
  );
}
