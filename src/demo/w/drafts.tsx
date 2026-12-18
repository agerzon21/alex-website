import { useState } from 'react';
import { Browser, Btn, Face, Lnk, Said, VERO, cx, useTimers } from '../bits';
import './drafts.css';

/** Vero's inbox with an assistant: it sums up a message and drafts a reply in her words. Prewritten here; nothing is generated and nothing is sent. */
interface Msg { id: string; who: string; via: string; at: string; subject: string; text: string; sum: [string, string][]; draft: string }
const MSGS: Msg[] = [
  {
    id: 'm1', who: 'Maya & Jon', via: 'Email', at: '9:12', subject: 'Wedding in June?',
    text: 'Hi Veronika! We are getting married on June 12, 2027 at a small vineyard near the coast, about 80 guests. We love your photos by the sea. Are you free that day, and what would a full day look like?',
    sum: [['Date', 'Sat, June 12, 2027 (open in your calendar)'], ['Place', 'A vineyard near the coast, about 80 guests'], ['What they want', 'A full day'], ['Missing', 'The start time and the name of the vineyard']],
    draft: 'Hi Maya and Jon, thank you so much for writing, and congratulations! A vineyard by the coast in June sounds beautiful, and June 12 is still open for me. A full day usually starts while you get ready and ends after the first dance, so nothing important is missed. Could you tell me the name of the vineyard and when the ceremony starts? Then I can send you the details. Warmly, Veronika',
  },
  {
    id: 'm2', who: 'Sofia Reyes', via: 'Instagram', at: '8:40', subject: 'Portraits for my mom',
    text: 'hey! my mom turns 60 in May and I want to surprise her with a portrait session, maybe outside? we live close to the lake. is that something you do?',
    sum: [['Date', 'May 2027, no day yet'], ['Place', 'Outside, near the lake'], ['What they want', 'A surprise portrait session for a 60th birthday'], ['Missing', 'The day, and how many people come']],
    draft: 'Hi Sofia, what a lovely idea for your mom! Yes, I do portrait sessions outside, and the lake is a wonderful place for them, especially in the soft light before sunset. Which day in May are you thinking of, and will it be just the two of you or the whole family? I will keep it a secret, of course. Veronika',
  },
  {
    id: 'm3', who: 'Daniel Ortiz', via: 'Site form', at: 'Mon', subject: 'Elopement question',
    text: 'Hello, we want to elope in the mountains in September 2027, just us and two friends. Do you travel for that? We have not picked the exact spot.',
    sum: [['Date', 'September 2027, no day yet'], ['Place', 'The mountains, spot not picked'], ['What they want', 'An elopement with two friends'], ['Missing', 'The day and the place']],
    draft: 'Hi Daniel, thank you for thinking of me! An elopement in the mountains with your two closest friends sounds perfect, and yes, I travel for that. If you like, I can send you a few places I love that are easy to reach and beautiful in September. Do you already have a few days in mind? Warmly, Veronika',
  },
];
interface State { text: string; phase: 'idle' | 'typing' | 'ready' | 'sent'; sent?: string }

export default function Demo() {
  const [open, setOpen] = useState<string | null>(null), [st, setSt] = useState<Record<string, State>>({}), later = useTimers();
  const m = MSGS.find((x) => x.id === open) ?? null, s: State = (m && st[m.id]) || { text: '', phase: 'idle' };
  const put = (id: string, f: (o: State) => State) => setSt((all) => ({ ...all, [id]: f(all[id] ?? { text: '', phase: 'idle' }) }));

  const draft = () => {
    if (!m) return;
    const words = m.draft.split(' '), id = m.id, still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (still) { put(id, () => ({ text: m.draft, phase: 'ready' })); return; }
    put(id, () => ({ text: '', phase: 'typing' }));
    words.forEach((_, i) => later(() => put(id, (o) => ({ ...o, text: words.slice(0, i + 1).join(' '), phase: i === words.length - 1 ? 'ready' : 'typing' })), 300 + i * 45));
  };
  const send = () => m && put(m.id, (o) => ({ ...o, phase: 'sent', sent: o.text.trim() }));
  const edited = m && s.phase !== 'idle' && s.text.trim() !== m.draft;

  return (
    <div className="w-drafts">
      <Browser host={VERO.host} path="/admin/inbox">
        <div className={cx('w-drafts-app', m && 'is-open')}>
          <section className="w-drafts-list" aria-label="Messages">
            <h3>Inbox</h3>
            <ul>{MSGS.map((x) => {
              const done = st[x.id]?.phase === 'sent';
              return <li key={x.id}><button type="button" className={cx('w-drafts-row', x.id === open && 'on')} aria-current={x.id === open ? 'true' : undefined} onClick={() => setOpen(x.id)}>
                <Face name={x.who} size={36} /><span><b>{x.who}</b><small>{x.via} · {x.subject}</small></span><em className={done ? 'ok' : ''}>{done ? 'Answered' : x.at}</em>
              </button></li>;
            })}</ul>
          </section>
          <section className="w-drafts-main" aria-label="The message">
            {m ? <>
              <Lnk className="w-drafts-back" onClick={() => setOpen(null)}>Back to the inbox</Lnk>
              <div className="w-drafts-msg">
                <p className="w-drafts-from"><Face name={m.who} size={30} /><b>{m.who}</b><span>{m.via} · {m.at}</span></p>
                <p>{m.text}</p>
              </div>
              {s.phase === 'idle' && <div className="w-drafts-go"><Btn onClick={draft}>Draft a reply</Btn><p className="w-drafts-safe">Nothing is sent until you press Send.</p></div>}
              {s.phase !== 'idle' && <>
                <div className="w-drafts-sum">
                  <p className="w-drafts-k">What they asked</p>
                  <ul>{m.sum.map(([k, v]) => <li key={k} className={k === 'Missing' ? 'miss' : ''}><b>{k}:</b> {v}</li>)}</ul>
                </div>
                {s.phase === 'sent' ? (
                  <div className="w-drafts-sent"><p className="w-drafts-k">You sent</p><p>{s.sent}</p></div>
                ) : (
                  <div className="w-drafts-edit">
                    <label className="field"><span>{s.phase === 'typing' ? 'Drafting your reply…' : 'Your reply. Change anything you like.'}</span>
                      <textarea value={s.text} readOnly={s.phase === 'typing'} rows={6} onChange={(e) => put(m.id, (o) => ({ ...o, text: e.target.value }))} aria-busy={s.phase === 'typing'} />
                    </label>
                    <div className="w-drafts-row2">
                      <p className="w-drafts-safe">Nothing is sent until you press Send.</p>
                      <Btn onClick={send} disabled={s.phase !== 'ready' || !s.text.trim()}>Send</Btn>
                    </div>
                  </div>
                )}
              </>}
              <Said>{s.phase === 'sent' ? `Sent to ${m.who}${edited ? ', with your changes' : ''}. Open another message to try again.` : s.phase === 'ready' ? (edited ? 'You changed the draft. It sends what you see.' : 'Read it, change a word, then press Send.') : s.phase === 'typing' ? 'Drafting it in your voice. Prewritten for this demo.' : 'Let it draft a reply. You decide what goes out.'}</Said>
            </> : <p className="w-drafts-empty">Open a message. The assistant reads it with you.</p>}
          </section>
        </div>
      </Browser>
    </div>
  );
}
