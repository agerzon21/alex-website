import { useState } from 'react';
import type { PortalHome } from '../shared/platform';
import { byCard } from '../shared/pay';
import { plusTax, sums, whole } from '../shared/tax';
import { updateLink } from '../shared/markup';
import { arrived, call, daysTo, fileUrl, keyFor, money, near, setDraft, tooLong, up, useDraft, web } from './api';
import { ApiError } from './api';
import { isLive, late, wantsFile, type Deliv, type Proj, type StepT, type Turn } from './logic';
import { OverTime, PayButton } from './Pay';
import { useAccessToDo } from './Access';
import { Fits, Go, Grow, Icon, Pick, toTop, Uploads, Words, usePortal, useUploads } from './ui';

const now = () => new Date().toISOString();
export const SAFE = "You pay on a secure page by Stripe. We never see your card.";
/** Changes one project inside the home answer. */
const inside = (id: number, f: (p: Proj) => Proj) => (h: PortalHome): PortalHome => ({ ...h, projects: h.projects.map((p) => (p.id === id ? f(p) : p)) });
export const linkOf = (d: Deliv) => (d.file_id ? fileUrl(d.file_id) : web(d.url));

/** Something finished: open it, then say what you think. The amber button moves along with what comes next. */
export function TryIt({ d, p, big, quiet }: { d: Deliv; p: Proj; big?: boolean; quiet?: boolean }) {
  const { later, reload, say } = usePortal(), href = linkOf(d), [opened, setOpened] = useState(!href), [note, setNote] = useDraft(`d${d.id}`), [asking, setAsking] = useState(!!note.trim()) /* Words they began with are in sight again. */, [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const good = () => { if (big) requestAnimationFrame(toTop); later({ text: d.kind === 'guide' ? 'Good. You find it here whenever you need it.' : p.phase === 'review' && d.kind === 'link' ? "Great, thank you. I'll put it live and email you." : 'Great, thank you. I go on with it.', path: `deliverables/${d.id}`, body: { answer: 'accepted', note: '' }, show: inside(p.id, (x) => ({ ...x, deliverables: x.deliverables.map((y) => (y.id === d.id ? { ...y, status: 'accepted', answered_at: now() } : y)) })) }); };
  const change = async () => {
    if (busy) return;
    if (!note.trim()) { setErr('Tell me in a few words what should be different.'); return document.getElementById(`c${d.id}`)?.focus(); }
    const long = tooLong(note, 5000); if (long) return setErr(long);
    setBusy(true); setErr('');
    try { await call(`deliverables/${d.id}`, { answer: 'changes', note: note.trim() }); arrived(`d${d.id}`, note); say("Got it. I'll change that and email you."); await reload(); } catch (e) { setErr(`${(e as ApiError).message} What you wrote is still here.`); } finally { setBusy(false); }
  };
  const guide = d.kind === 'guide', H = big ? 'h2' : 'h3';
  return (
    <div className="try">
      <H>{d.title}</H>
      {d.note ? <Words text={d.note} /> : <p>{d.kind === 'guide' ? 'Have a read.' : 'Open it, try everything, and tell me what you think.'}</p>}
      {asking ? <form className="ask" onSubmit={(e) => { e.preventDefault(); change(); }}>
        <label htmlFor={`c${d.id}`}>{guide ? 'What is unclear?' : 'What should be different?'}</label>
        <Grow id={`c${d.id}`} value={note} onChange={(v) => { setNote(v); setErr(''); }} onSend={change} placeholder={guide ? 'For example: where do I sign in?' : 'For example: the photo at the top should be brighter.'} autoFocus aria-invalid={!!err} aria-describedby={`e${d.id}`} />
        <p className="err" id={`e${d.id}`} role="alert">{err}</p>
        <div className="acts"><Go type="submit" busy={busy}>Send it to me</Go><button type="button" className="calm" onClick={() => setAsking(false)}>Never mind</button></div>
      </form> : <div className="acts">
        {href && (opened || quiet ? <a className="calm" href={href} {...(d.file_id ? {} : { target: '_blank', rel: 'noreferrer' })} onClick={() => setOpened(true)}><Icon n={d.file_id ? 'get' : 'out'} />{d.kind === 'file' ? (opened ? 'Download it again' : 'Download it') : opened ? 'Open it again' : 'Open and try it'}</a> : <Go href={href} icon={d.kind === 'file' ? 'get' : 'out'} onClick={() => setOpened(true)}>{d.kind === 'file' ? 'Download it' : 'Open and try it'}</Go>)}
        {opened && !quiet ? <Go icon="check" onClick={good}>{guide ? 'Got it' : 'Looks good'}</Go> : <button type="button" className="calm" onClick={good}><Icon n="check" />{guide ? 'Got it' : 'Looks good'}</button>}
        <button type="button" className="calm" onClick={() => setAsking(true)}><Icon n={guide ? 'chat' : 'pen'} />{guide ? 'Something is unclear' : "I'd like a change"}</button>
      </div>}
    </div>
  );
}

/** Something only the client can do, such as sending pictures. */
function DoIt({ s, p }: { s: StepT; p: Proj }) {
  // A step that asks for invites leads to the access list, where each one has its steps; one that names a login says how it travels instead (the walk after G-101, December 18, 2026).
  const access = useAccessToDo(), gate = /\binvit/i.test(`${s.title} ${s.detail}`) && !!access?.ask, login = /\b(log ?ins?|passwords?|credentials|test accounts?)\b/i.test(`${s.title} ${s.detail}`);
  const { later, reload, say } = usePortal(), up = useUploads(p.id, reload, s.id), files = wantsFile(s), [text, setText] = useDraft(`s${s.id}`), [typing, setTyping] = useState(!!text.trim()), [told, setTold] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState(''), sent = up.sent || told;
  // What they type arrives as a message. The list of what to send stays above it, so nobody has to remember it.
  const tell = async () => {
    if (busy) return;
    if (!text.trim()) { setErr('Write something first.'); return document.getElementById(`s${s.id}`)?.focus(); }
    const long = tooLong(text, 10_000); if (long) return setErr(long);
    setBusy(true); setErr('');
    try { await call('messages', { text: text.trim(), step: s.id, key: keyFor(`s${s.id}`, text.trim()) }); arrived(`s${s.id}`, text); setTold(true); setTyping(false); say('Sent.'); await reload(); } catch (e) { setErr(`${(e as ApiError).message} What you wrote is still here.`); } finally { setBusy(false); }
  };
  const done = () => { requestAnimationFrame(toTop); later({ text: 'Thank you. Marked as done.', path: `steps/${s.id}/done`, body: {}, show: inside(p.id, (x) => ({ ...x, steps: x.steps.map((y) => (y.id === s.id ? { ...y, done_at: now() } : y)) })) }); };
  return (
    <div className="try">
      <h2>{s.title}</h2>
      {s.detail && <Words text={s.detail} />}
      {login && <p className="soft">Never type a password here or put one in a file. A login travels as a Bitwarden link that deletes itself.{access?.any && <> <a href="#access">How it works</a></>}</p>}
      <Uploads up={up} />
      {sent && !up.busy && !typing && <p className="ok">{!up.sent ? 'What you wrote is with me.' : up.sent === 1 ? 'One file is with me.' : `${up.sent} files are with me.`} Send more, or tell me that's everything.</p>}
      {typing ? <form className="ask" onSubmit={(e) => { e.preventDefault(); tell(); }}>
        <label htmlFor={`s${s.id}`}>Your message to Alex</label>
        <Grow id={`s${s.id}`} value={text} onChange={(v) => { setText(v); setErr(''); }} onSend={tell} placeholder="A few words are enough" autoFocus aria-invalid={!!err} aria-describedby={`se${s.id}`} />
        <p className="err" id={`se${s.id}`} role="alert">{err}</p>
        <div className="acts"><Go type="submit" busy={busy}>Send</Go><button type="button" className="calm" onClick={() => setTyping(false)}>Never mind</button></div>
      </form> : <div className="acts">
        {gate && <Go href="#access" icon="door">Give access</Go>}
        {files && !sent ? <Pick amber={!gate} onFiles={up.add}>Choose files</Pick> : gate ? <button type="button" className="calm" onClick={done}><Icon n="check" />{sent ? "That's everything" : "I've done this"}</button> : <Go icon="check" onClick={done}>{sent ? "That's everything" : "I've done this"}</Go>}
        {files && !sent ? <button type="button" className="calm" onClick={done}><Icon n="check" />I've done this</button> : <Pick onFiles={up.add}>{sent ? 'Send more' : 'Send a file'}</Pick>}
        <button type="button" className="calm" onClick={() => setTyping(true)}><Icon n="chat" />{sent ? 'Type something' : 'Type it instead'}</button>
      </div>}
      {files && !sent && !typing && <Fits />}
    </div>
  );
}

/** Enough to know what it is about. The whole text is one tap away. */
const brief = (s: string) => (s.length > 320 ? `${s.slice(0, 300).replace(/\s+\S*$/, '')}...` : s);
export function TurnCard({ t }: { t: Turn }) {
  const { home } = usePortal();
  if (t.kind === 'offer') return <div className="try"><h2>Your proposal is ready</h2><p>{t.offer.title}, for {money(t.offer.one_time)}{plusTax(sums(t.offer).tax)}. Take your time reading it, and ask me anything.</p><div className="acts"><Go href={`#proposal/${t.offer.id}`}>Read the proposal</Go></div></div>;
  if (t.kind === 'payment' && home.cards) return <div className="try"><h2>{t.pay.label}: {money(byCard(t.pay))}{t.pay.dual && ' by card'}</h2>{t.pay.dual && home.others && <p>Or {money(whole(t.pay))} paid another way ({home.others}), a lower price.</p>}<p>{t.pay.state === 'failed' ? "The payment didn't go through. Nothing was charged." : SAFE}</p>{t.project?.costs && <p>{t.project.costs}</p>}<div className="acts"><PayButton x={t.pay} />{home.ways ? <a className="calm" href="#payments">Pay another way</a> : <a className="calm" href="#messages" onClick={() => setDraft('message', 'About the payment: ')}>Pay another way</a>}</div><OverTime x={t.pay} /></div>;
  if (t.kind === 'payment') return <div className="try"><h2>{t.pay.label}: {money(whole(t.pay))}</h2><p>{isLive(t.project) ? 'Due now that it is live. ' : ''}I write to you about how to pay. Nothing is charged by itself.</p><div className="acts"><Go href="#payments">See your payments</Go></div></div>;
  if (t.kind === 'answer' || t.kind === 'message') return <div className="try"><h2>{t.kind === 'message' ? (t.asks ? 'I asked you something' : 'I wrote to you') : t.request.title}</h2><blockquote><Words text={brief(t.kind === 'message' ? t.message.text : t.text)} links={t.kind === 'answer' && t.update ? updateLink : undefined} /></blockquote><div className="acts"><Go href={t.kind === 'message' ? '#messages' : `#changes/${t.request.id}`}>{t.asks ? 'Answer' : 'Read and answer'}</Go></div></div>;
  return t.kind === 'step' ? <DoIt s={t.step} p={t.project!} /> : <TryIt d={t.item} p={t.project!} big />;
}
export const turnName = (t: Turn) => (t.kind === 'offer' ? (late(t.offer) ? 'Your proposal' : 'Your proposal is ready') : t.kind === 'payment' ? `${t.pay.label}: ${money(byCard(t.pay))}${t.pay.dual ? ' by card' : ''}` : t.kind === 'step' ? t.step.title : t.kind === 'answer' ? t.request.title : t.kind === 'message' ? 'A message from me' : t.item.title);
export const turnDue = (t: Turn) => (t.due ? (t.kind === 'offer' ? `Good until ${near(t.due)}` : up(`${daysTo(t.due) < 0 ? (t.kind === 'payment' ? 'was due' : 'was planned for') : t.kind === 'payment' ? 'due' : 'please by'} ${near(t.due)}`)) : t.kind === 'answer' ? (t.asks ? 'I have a question' : 'I answered') : t.kind === 'message' ? (t.asks ? 'Waiting for your answer' : up(near(t.message.created_at))) : t.kind === 'deliverable' ? (t.item.kind === 'guide' ? 'To read and keep' : 'Waiting for your opinion') : '');
