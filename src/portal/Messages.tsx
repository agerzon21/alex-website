import { useEffect, useLayoutEffect, useRef } from 'react';
import { READ_ONLY } from '../shared/platform';
import { AS, clock, daysTo, markRead, near, tooLong, up, useDraft } from './api';
import { awayNote, onCare, soon } from './logic';
import { again, drop, post, useOutbox } from './outbox';
import { Face, Go, Grow, Top, Words, usePortal } from './ui';

export default function Messages() {
  const { home, project, say } = usePortal(), [text, setText] = useDraft('message'), going = useOutbox(), end = useRef<HTMLDivElement>(null);
  const list = [...home.messages].sort((a, b) => +new Date(a.created_at) - +new Date(b.created_at)), last = Math.max(0, ...list.filter((m) => m.from === 'alex').map((m) => m.id)), latest = list[list.length - 1];
  useEffect(() => markRead('seen', 'messages', last, home.read), [last]); // eslint-disable-line
  // Opens at the newest message, and follows along when one arrives.
  useLayoutEffect(() => { if (list.length || going.length) end.current?.scrollIntoView({ block: 'end' }); }, [list.length, going.length]);
  useEffect(() => { const t = document.getElementById('message') as HTMLTextAreaElement | null; if (t?.value && document.documentElement.dataset.moved) { t.focus({ preventScroll: true }); t.setSelectionRange(t.value.length, t.value.length); } }, []);
  const send = () => {
    if (!text.trim()) return document.getElementById('message')?.focus();
    if (AS) return say(READ_ONLY, true);
    const long = tooLong(text, 10_000); if (long) return say(long, true);
    post(text.trim()); setText('');
  };
  let before = '';
  return <>
    <Top title="Messages" sub={`You write to us here. We answer ${soon(home, onCare(home))}, and you get an email when we do.`}>{awayNote(home) && <p className="sub away">{awayNote(home)}</p>}{project && <p className="sub"><a href="#files">Send photos or files</a></p>}</Top>
    <div className="wide body chat">
      <section className="talk" role="log" aria-label="Conversation">
        {!list.length && !going.length && <div className="say"><Face /><span>Alex</span><div><p>Hi{home.me.name ? ` ${home.me.name.trim().split(/\s+/)[0]}` : ''}. This is the quickest way to reach me. Ask anything, there are no silly questions.</p></div></div>}
        {list.map((m) => { const d = daysTo(m.created_at), label = d === 0 ? 'Today' : up(near(m.created_at)), head = label !== before; before = label;
          return <div key={m.id}>{head && <p className="when">{label}</p>}<div className={`say${m.from === 'me' ? ' mine' : ''}`}>{m.from === 'alex' && <Face />}<span>{m.from === 'me' ? 'You' : 'Alex'}, {clock(m.created_at)}</span><div><Words text={m.text} /></div></div></div>; })}
        {going.map((m) => <div key={m.key} className={`say mine${m.failed ? ' failed' : ' going'}`}><span>{m.failed ? 'Not sent' : 'Sending'}</span><div><Words text={m.text} /></div>{m.failed && <p className="bad" role="alert">{m.failed} <button className="link" onClick={() => again(m.key)}>Send again</button> <button className="link" onClick={() => { setText(text ? `${m.text}\n${text}` : m.text); drop(m.key); document.getElementById('message')?.focus(); }}>Edit</button></p>}</div>)}
        {latest?.from === 'me' && !going.length && <p className="event">It's with us. We'll answer {soon(home, onCare(home))}.</p>}
      </section>
      <form className="write dock" onMouseDown={(e) => { if ((e.target as HTMLElement).closest('button')) e.preventDefault(); }} onSubmit={(e) => { e.preventDefault(); send(); }}><label htmlFor="message" className="sr">Your message to Alex</label><Grow id="message" rows={1} value={text} onChange={setText} onSend={send} placeholder="Write to Alex" /><Go type="submit" rests>Send</Go></form>
      <div ref={end} className="end" />
    </div>
  </>;
}
