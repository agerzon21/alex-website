import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ApiError, call, clock, daysTo, markRead, near, up, useDraft } from './api';
import { soon } from './logic';
import { Face, Go, Grow, Top, Words, usePortal } from './ui';

export default function Messages() {
  const { home, project, reload } = usePortal(), [text, setText] = useDraft('message'), [going, setGoing] = useState<{ text: string; failed?: string } | null>(null), end = useRef<HTMLDivElement>(null);
  const list = [...home.messages].sort((a, b) => +new Date(a.created_at) - +new Date(b.created_at)), last = Math.max(0, ...list.filter((m) => m.from === 'alex').map((m) => m.id)), latest = list[list.length - 1];
  useEffect(() => markRead('seen', 'messages', last, home.read), [last]); // eslint-disable-line
  // Opens at the newest message, and follows along when one arrives.
  useLayoutEffect(() => { if (list.length || going) end.current?.scrollIntoView({ block: 'end' }); }, [list.length, going]);
  useEffect(() => { const t = document.getElementById('message') as HTMLTextAreaElement | null; if (t?.value && document.documentElement.dataset.moved) { t.focus({ preventScroll: true }); t.setSelectionRange(t.value.length, t.value.length); } }, []);
  const send = async (s = text) => {
    if (!s.trim() || (going && !going.failed)) return document.getElementById('message')?.focus();
    setGoing({ text: s.trim() }); if (s === text) setText('');
    try { await call('messages', { text: s.trim() }); await reload(); setGoing(null); } catch (e) {
      // Signed out while sending: put the words back where they will be found again.
      if ((e as ApiError).status === 401) { setText(s); setGoing(null); } else setGoing({ text: s.trim(), failed: (e as ApiError).message });
    }
  };
  let before = '';
  return <>
    <Top title="Messages" sub={`You write to me, Alex. I answer ${soon(home)}, and you get an email when I do.`}>{project && <p className="sub"><a href="#files">Send photos or files</a></p>}</Top>
    <div className="wide body chat">
      <section className="talk" role="log" aria-label="Conversation">
        {!list.length && !going && <div className="say"><Face /><span>Alex</span><div><p>Hi{home.me.name ? ` ${home.me.name.trim().split(/\s+/)[0]}` : ''}. This is the quickest way to reach me. Ask anything, there are no silly questions.</p></div></div>}
        {list.map((m) => { const d = daysTo(m.created_at), label = d === 0 ? 'Today' : up(near(m.created_at)), head = label !== before; before = label;
          return <div key={m.id}>{head && <p className="when">{label}</p>}<div className={`say${m.from === 'me' ? ' mine' : ''}`}>{m.from === 'alex' && <Face />}<span>{m.from === 'me' ? 'You' : 'Alex'}, {clock(m.created_at)}</span><div><Words text={m.text} /></div></div></div>; })}
        {going && <div className={`say mine${going.failed ? ' failed' : ' going'}`}><span>{going.failed ? 'Not sent' : 'Sending'}</span><div><Words text={going.text} /></div>{going.failed && <p className="bad" role="alert">{going.failed} <button className="link" onClick={() => send(going.text)}>Send again</button> <button className="link" onClick={() => { setText(text ? `${going.text}\n${text}` : going.text); setGoing(null); }}>Edit</button></p>}</div>}
        {latest?.from === 'me' && !going && <p className="event">It's with me. I'll answer {soon(home)}.</p>}
      </section>
      <form className="write dock" onMouseDown={(e) => { if ((e.target as HTMLElement).closest('button')) e.preventDefault(); }} onSubmit={(e) => { e.preventDefault(); send(); }}><label htmlFor="message" className="sr">Your message to Alex</label><Grow id="message" rows={1} maxLength={5000} value={text} onChange={setText} onSend={() => send()} placeholder="Write to Alex" /><Go type="submit">Send</Go></form>
      <div ref={end} className="end" />
    </div>
  </>;
}
