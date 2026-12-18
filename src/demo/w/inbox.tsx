import { useCallback, useState } from 'react';
import { Browser, Btn, Face, Field, Lnk, Said, Seg, Toast, VERO, cx } from '../bits';
import './inbox.css';

/** Vero's one inbox: Email, Instagram, WhatsApp and the site's form in one list, each next to its booking. Made-up clients. */
type Src = 'mail' | 'ig' | 'wa' | 'form';
const SRC: Record<Src, { name: string; sent: string; note: string }> = {
  mail: { name: 'Email', sent: 'Sent by email', note: 'It goes back by email, where they wrote.' },
  ig: { name: 'Instagram', sent: 'Sent on Instagram', note: 'It goes back on Instagram, where they wrote.' },
  wa: { name: 'WhatsApp', sent: 'Sent on WhatsApp', note: 'It goes back on WhatsApp, where they wrote.' },
  form: { name: 'Form', sent: 'Sent by email', note: 'It goes by email, to the address they typed in the form.' },
};
interface Booking { date: string; pack: string; status: string }
interface Line { me?: boolean; text: string; at: string; via?: string }
interface Msg { id: string; src: Src; who: string; at: string; unread: boolean; lines: Line[]; booking: Booking }

const START: Msg[] = [
  { id: 's1', src: 'wa', who: 'Maya & Jon', at: '9:12', unread: true, booking: { date: 'Sat, June 12, 2027', pack: 'Wedding, full day', status: 'Deposit paid' },
    lines: [{ text: 'Hi Veronika! Could we add a short walk on the beach before dinner? Around 6:30?', at: '9:12' }] },
  { id: 's2', src: 'mail', who: 'Sofia Reyes', at: '8:40', unread: true, booking: { date: 'Sun, May 2, 2027', pack: 'Portrait session', status: 'Contract signed' },
    lines: [{ text: 'Hello! Is it fine if my sister joins for the last half hour? She flies in that morning.', at: '8:40' }] },
  { id: 's3', src: 'ig', who: 'Lena Park', at: 'Yesterday', unread: false, booking: { date: 'Fri, Sept 17, 2027', pack: 'Engagement session', status: 'Waiting for the contract' },
    lines: [{ text: 'Loved the last post! We sent the contract back, did it arrive?', at: 'Yesterday' }, { me: true, text: 'It did, thank you! I will sign it today.', at: 'Yesterday', via: SRC.ig.sent }] },
  { id: 's4', src: 'form', who: 'Daniel Ortiz', at: 'Mon', unread: false, booking: { date: 'Sat, Aug 7, 2027', pack: 'Elopement', status: 'Asked about the date' },
    lines: [{ text: 'We are thinking of a small ceremony by a lake, just the two of us and two friends. Is August 7 still free?', at: 'Mon' }] },
];
/** What each place sends next, in turn. */
const MORE: Record<Src, (Pick<Msg, 'who' | 'booking'> & { text: string })[]> = {
  wa: [
    { who: 'Priya & Sam', text: 'Hi! Our venue moved the ceremony to 4 pm. Does that still work for you?', booking: { date: 'Sat, July 24, 2027', pack: 'Wedding, full day', status: 'Deposit paid' } },
    { who: 'Nora Bell', text: 'Running 10 minutes late, so sorry! Parking is a mess.', booking: { date: 'Today, 4:00', pack: 'Portrait session', status: 'Today' } },
  ],
  ig: [
    { who: 'Ari & Theo', text: 'Your lotus pond photos are unreal. Do you have anything open in October 2027?', booking: { date: 'October 2027', pack: 'Wedding, half day', status: 'New inquiry' } },
    { who: 'Clara M.', text: 'Do you also do maternity sessions? Due in March!', booking: { date: 'Not picked yet', pack: 'Portrait session', status: 'New inquiry' } },
  ],
  mail: [
    { who: 'Hannah Cole', text: 'Hi Veronika, could you send the gallery link again? My mom wants to see them.', booking: { date: 'Sat, Apr 10, 2027', pack: 'Wedding, full day', status: 'Gallery delivered' } },
    { who: 'Marco Vitale', text: 'Hello, we got the invoice for the rest. Can we pay it in two parts?', booking: { date: 'Sat, June 26, 2027', pack: 'Wedding, full day', status: 'Balance due May 26' } },
  ],
  form: [
    { who: 'Emma Wright', text: 'Engagement photos in the city, sometime in spring 2027. What do you need from us?', booking: { date: 'Spring 2027', pack: 'Engagement session', status: 'New inquiry' } },
    { who: 'Jonah & Lea', text: 'Elopement in the mountains, Sept 2027. Do you travel?', booking: { date: 'Sept 2027', pack: 'Elopement', status: 'New inquiry' } },
  ],
};
const BUTTONS: [Src, string][] = [['wa', 'New WhatsApp message'], ['ig', 'New Instagram message'], ['mail', 'New email'], ['form', 'New form message']];
type Filter = 'all' | Src;
const FILTERS = [['all', 'All'], ['mail', 'Email'], ['ig', 'Instagram'], ['wa', 'WhatsApp'], ['form', 'Form']] as const;

/** A small badge: a simple shape and the name of the place, no logos. */
const Badge = ({ src }: { src: Src }) => <span className={`w-inbox-badge w-inbox-${src}`}><i aria-hidden />{SRC[src].name}</span>;

export default function Demo() {
  const [msgs, setMsgs] = useState<Msg[]>(START), [open, setOpen] = useState<string | null>(null), [filter, setFilter] = useState<Filter>('all');
  const [turn, setTurn] = useState<Record<Src, number>>({ wa: 0, ig: 0, mail: 0, form: 0 }), [reply, setReply] = useState(''), [ping, setPing] = useState<Msg | null>(null), [said, setSaid] = useState('');
  const gone = useCallback(() => setPing(null), []);
  const now = msgs.find((m) => m.id === open) ?? null, shown = msgs.filter((m) => filter === 'all' || m.src === filter), unread = msgs.filter((m) => m.unread).length;

  const arrive = (src: Src) => {
    const n = turn[src], m = MORE[src][n % MORE[src].length], at = `10:${String(5 + ((msgs.length * 3) % 54)).padStart(2, '0')}`;
    const msg: Msg = { id: `${src}${n}-${msgs.length}`, src, who: m.who, at, unread: true, booking: m.booking, lines: [{ text: m.text, at }] };
    setMsgs((l) => [msg, ...l]); setTurn((t) => ({ ...t, [src]: n + 1 }));
    if (filter !== 'all' && filter !== src) setFilter('all');
    if (open) setPing(msg);
    setSaid(`A new ${SRC[src].name === 'Form' ? 'form message' : `${SRC[src].name} message`} from ${m.who} is at the top.`);
  };
  const go = (id: string) => { setOpen(id); setReply(''); setPing(null); setMsgs((l) => l.map((m) => (m.id === id ? { ...m, unread: false } : m))); };
  const send = () => {
    if (!now || !reply.trim()) return;
    const line: Line = { me: true, text: reply.trim(), at: 'Now', via: SRC[now.src].sent };
    setMsgs((l) => l.map((m) => (m.id === now.id ? { ...m, lines: [...m.lines, line] } : m))); setReply('');
  };

  return (
    <div className="w-inbox">
      <div className="w-inbox-make" role="group" aria-label="Make a message arrive">
        {BUTTONS.map(([s, l]) => <Btn key={s} quiet onClick={() => arrive(s)}><span className={`w-inbox-dot w-inbox-${s}`} aria-hidden><i /></span>{l}</Btn>)}
      </div>
      <Browser host={VERO.host} path="/admin/inbox">
        <div className={cx('w-inbox-app', now && 'is-open')}>
          {ping && <Toast key={ping.id} onTap={() => go(ping.id)} gone={gone}><b>New on {SRC[ping.src].name}</b><br />{ping.who}: {ping.lines[0].text}</Toast>}
          <section className="w-inbox-list" aria-label="All messages">
            <div className="w-inbox-head"><h3>Inbox</h3><span>{unread ? `${unread} unread` : 'All read'}</span></div>
            <Seg label="Where it came from" className="w-inbox-filter" options={FILTERS} value={filter} set={setFilter} />
            <ul>
              {shown.map((m) => (
                <li key={m.id}>
                  <button type="button" className={cx('w-inbox-row', m.unread && 'unread', m.id === open && 'on')} onClick={() => go(m.id)} aria-current={m.id === open ? 'true' : undefined}>
                    <Face name={m.who} size={38} />
                    <span className="w-inbox-who"><b>{m.who}</b><span>{m.lines[m.lines.length - 1].text}</span></span>
                    <span className="w-inbox-meta"><time>{m.at}</time><Badge src={m.src} />{m.unread && <i className="w-inbox-unread" aria-label="Unread" />}</span>
                  </button>
                </li>
              ))}
              {!shown.length && <li className="w-inbox-none">Nothing from here yet.</li>}
            </ul>
          </section>
          <section className="w-inbox-thread" aria-label="The conversation">
            {now ? <>
              <div className="w-inbox-top"><Lnk className="w-inbox-back" onClick={() => setOpen(null)}>Back to the inbox</Lnk><h3>{now.who}</h3><Badge src={now.src} /></div>
              <div className="w-inbox-body">
                <aside className="w-inbox-book" aria-label="Their booking">
                  <p className="w-inbox-k">The booking</p>
                  <dl><dt>Date</dt><dd>{now.booking.date}</dd><dt>Package</dt><dd>{now.booking.pack}</dd><dt>Status</dt><dd><span className="w-inbox-status">{now.booking.status}</span></dd></dl>
                </aside>
                <div className="w-inbox-talk">
                  <ol className="w-inbox-lines">
                    {now.lines.map((l, i) => <li key={i} className={l.me ? 'me' : ''}><p>{l.text}</p><small>{l.me ? `${l.via} · ${l.at}` : `${SRC[now.src].name} · ${l.at}`}</small></li>)}
                  </ol>
                  <form className="w-inbox-reply" onSubmit={(e) => { e.preventDefault(); send(); }}>
                    <Field label={`Answer ${now.who.split(' ')[0]}`} value={reply} set={setReply} placeholder="Write your answer" autoComplete="off" />
                    <Btn type="submit" disabled={!reply.trim()}>Send</Btn>
                  </form>
                  <p className="w-inbox-note">{SRC[now.src].note}</p>
                </div>
              </div>
            </> : <p className="w-inbox-empty">Open a message to see the conversation and the booking it belongs to.</p>}
          </section>
        </div>
      </Browser>
      <Said>{said || 'Press one of the buttons above, and a message arrives at the top of the list.'}</Said>
    </div>
  );
}
