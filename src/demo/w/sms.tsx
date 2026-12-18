import { useEffect, useRef, useState } from 'react';
import { Btn, Browser, Chip, Field, Lnk, Phone, SALON, Said, Toast, Two, cx, useTimers } from '../bits';
import './sms.css';

/** Curlew, the made-up salon: a text the day before, with a reply to confirm or move, and a link to cancel. The owner's day follows. */
const ME = 'Alex Rivera';
const DAY: { at: string; who?: string; what?: string; st?: string }[] = [
  { at: '9:00', who: 'Ana R.', what: 'Blow-dry', st: 'Confirmed' }, { at: '10:30' }, { at: '12:00', who: 'Leo M.', what: 'Haircut', st: 'Confirmed' },
  { at: '14:00' }, { at: '15:30', who: 'June K.', what: 'Color', st: 'Reminder sent' }, { at: '17:00' },
];
const MOVES = [['A', '10:30', 'tomorrow at 10:30'], ['B', '17:00', 'tomorrow at 17:00'], ['C', 'Fri 9:00', 'Friday at 9:00']] as const;
const LINK = 'curlew-salon.com/c/K7Q2';
type Stage = 'idle' | 'asked' | 'move' | 'done' | 'gone';
interface Msg { me?: boolean; text: string; link?: boolean }

export default function Demo() {
  const [stage, setStage] = useState<Stage>('idle'), [msgs, setMsgs] = useState<Msg[]>([]), [at, setAt] = useState('14:00'), [st, setSt] = useState('Reminder not sent');
  const [typed, setTyped] = useState(''), [sheet, setSheet] = useState(false), [side, setSide] = useState<0 | 1>(0), [pingC, setPingC] = useState(false), [pingO, setPingO] = useState(''), [busy, setBusy] = useState(false), later = useTimers();
  const end = useRef<HTMLDivElement>(null);
  /** The newest text stays in view, as in a real phone. */
  useEffect(() => { const box = end.current?.closest('.frame-in'); if (box && msgs.length) box.scrollTop = box.scrollHeight; }, [msgs.length, busy, sheet, stage]);
  const salon = (text: string, owner?: string, then?: () => void) => { setBusy(true); later(() => { setMsgs((m) => [...m, { text }]); setBusy(false); then?.(); if (owner) { setPingO(''); later(() => setPingO(owner), 200); } }, 800); };

  const send = () => {
    setMsgs([{ text: 'Reminder: haircut tomorrow at 14:00 at Curlew. Reply 1 to confirm, 2 to move it, or tap to cancel: ', link: true }]);
    setStage('asked'); setSt('Reminder sent'); later(() => setPingC(true), 500);
  };
  const reply = (raw: string) => {
    const t = raw.trim(), u = t.toUpperCase();
    if (!t || busy) return;
    setMsgs((m) => [...m, { me: true, text: t }]); setTyped('');
    if (stage === 'asked' && /^(1|YES|Y|OK|CONFIRM)\b/.test(u)) { setStage('done'); salon('Thanks, Alex! See you tomorrow at 14:00.', `${ME} confirmed 14:00.`, () => setSt('Confirmed')); }
    else if (stage === 'asked' && /^(2|MOVE)\b/.test(u)) { setStage('move'); salon(`No problem. Free times: reply ${MOVES.map(([k, , l]) => `${k} for ${l}`).join(', ')}.`, `${ME} wants to move the 14:00 haircut.`, () => setSt('Wants to move')); }
    else if (stage === 'move' && MOVES.some(([k, h]) => u === k || t === h)) {
      const [, h, l] = MOVES.find(([k, x]) => u === k || t === x)!;
      setStage('done'); salon(`Done. Your haircut is now ${l}. See you then!`, `${ME} moved from 14:00 to ${h === 'Fri 9:00' ? 'Friday 9:00' : h}.`, () => { setAt(h); setSt('Moved by text'); });
    }
    else salon(stage === 'asked' ? 'Sorry, I only understand 1 or 2. Maren will read your message too.' : stage === 'move' ? 'Please reply A, B or C. Maren will read your message too.' : 'Thanks! Maren will read your message.', `${ME} wrote: “${t}”`);
  };
  const cancel = () => { setSheet(false); setStage('gone'); salon('Your haircut tomorrow at 14:00 is cancelled. Book again any time at curlew-salon.com.', `${ME} cancelled. 14:00 is free again.`, () => { setAt(''); setSt('Cancelled'); }); };

  const rows = DAY.map((r) => (r.at === at ? { ...r, who: ME, what: 'Haircut', st, me: true } : r));
  const owner = (
    <Browser host={SALON.host} path="/day">
      <div className="w-sms-own">
        {pingO && <Toast gone={() => setPingO('')}><b>Text from {ME}</b><br />{pingO}</Toast>}
        <p className="w-sms-brand">{SALON.name} · your day</p>
        <h3>Tomorrow, Thursday June 10</h3>
        <ol className="w-sms-day">
          {rows.map((r) => (
            <li key={r.at} className={cx('me' in r && 'me', !r.who && 'free')}>
              <time>{r.at}</time>
              {r.who ? <span><b>{r.who}</b> {r.what}</span> : <span>{r.at === '14:00' && at !== '14:00' ? `Free: ${ME} ${at ? 'moved' : 'cancelled'}` : 'Free'}</span>}
              {r.st && <small className={cx(r.st === 'Confirmed' && 'ok', r.st === 'Reminder not sent' && 'not')}>{r.st}</small>}
            </li>
          ))}
        </ol>
        {at === 'Fri 9:00' && <p className="w-sms-note">{ME} is now on <b>Friday, June 11 at 9:00</b>.</p>}
        <div className="w-sms-act">
          <Btn onClick={send} disabled={stage !== 'idle'}>{stage === 'idle' ? `Send the reminder to ${ME.split(' ')[0]}` : 'Reminder sent'}</Btn>
          {stage !== 'idle' && <Btn quiet className="two-only" onClick={() => { setPingC(false); setSide(1); }}>See the client's phone</Btn>}
        </div>
        <Said>{stage === 'idle' ? 'Normally the reminders go out by themselves the day before. Here you send it.' : 'Replies change your day by themselves. A free time is open on the site again.'}</Said>
      </div>
    </Browser>
  );
  const client = (
    <Phone label={`${ME}'s phone`}>
      <div className="w-sms-ph">
        {pingC && <Toast onTap={() => setPingC(false)} gone={() => setPingC(false)}><b>{SALON.name}</b><br />Reminder: haircut tomorrow at 14:00…</Toast>}
        <div className="w-sms-head"><span className="w-sms-av" aria-hidden>C</span><b>{SALON.name}</b><small>Text message</small></div>
        <div className="w-sms-thread" aria-live="polite">
          {!msgs.length && <p className="w-sms-empty">No messages yet. Send the reminder from {SALON.owner}'s side.</p>}
          {msgs.map((m, i) => <p key={i} className={cx('w-sms-b', m.me && 'me')}>{m.text}{m.link && <Lnk onClick={() => setSheet(true)} disabled={stage === 'gone'}>{LINK}</Lnk>}</p>)}
          {busy && <p className="w-sms-b w-sms-dots" aria-label="Curlew is typing"><i /><i /><i /></p>}
        </div>
        {sheet && <div className="w-sms-sheet" role="dialog" aria-label="Cancel the haircut">
          <p className="w-sms-brand">{LINK.split('/')[0]}</p>
          <p><b>Cancel your haircut tomorrow at 14:00?</b></p>
          <div className="w-sms-act"><Btn onClick={cancel}>Cancel it</Btn><Btn quiet onClick={() => setSheet(false)}>Keep it</Btn></div>
        </div>}
        <div className="w-sms-reply" ref={end}>
          {(stage === 'asked' || stage === 'move') && <div className="w-sms-chips" role="group" aria-label="Quick replies">
            {(stage === 'asked' ? ['1', '2'] : MOVES.map(([k]) => k)).map((k) => <Chip key={k} on={false} onClick={() => reply(k)} disabled={busy}>{k}</Chip>)}
          </div>}
          <form className="w-sms-form" onSubmit={(e) => { e.preventDefault(); reply(typed); }}>
            <Field label="Text message" placeholder="Text message" value={typed} set={setTyped} autoComplete="off" disabled={stage === 'idle'} />
            <button type="submit" className="btn" disabled={!typed.trim() || busy || stage === 'idle'}>Send</button>
          </form>
          {(stage === 'done' || stage === 'gone') && <Btn quiet className="two-only" onClick={() => { setPingO(''); setSide(0); }}>See {SALON.owner}'s day</Btn>}
        </div>
      </div>
    </Phone>
  );
  return <div className="w-sms"><Two a={owner} b={client} labels={[`${SALON.owner}'s day`, "The client's phone"]} at={side} set={setSide} /></div>;
}
