import { useCallback, useState } from 'react';
import { Blank, Browser, Btn, Field, Lnk, Phone, STUDIO, Said, Toast, Two, cx, useTimers } from '../bits';
import './newsletter.css';

/** Clayhouse, the made-up pottery studio: people sign up on the site, the owner writes the news, and it lands in their inbox looking like the studio. Nothing is sent. */
type View = 'site' | 'list' | 'mail';
interface Sent { subject: string; text: string; to: number }
const OTHERS = [['City Library', 'Your book is ready to pick up', 'Mon'], ['Mom', 'Sunday dinner at 6?', 'Sun']] as const;

export default function Demo() {
  const [count, setCount] = useState(213), [email, setEmail] = useState('sam@example.com'), [inList, setInList] = useState(false), [view, setView] = useState<View>('site');
  const [subject, setSubject] = useState('New mugs are out of the kiln'), [text, setText] = useState('Twelve new mugs in a soft blue glaze, made this week. Come by on Saturday, or pick yours in the shop. Ines');
  const [phase, setPhase] = useState<'draft' | 'sending' | 'sent'>('draft'), [sent, setSent] = useState<Sent | null>(null), [got, setGot] = useState(false), [left, setLeft] = useState(0);
  const [ping, setPing] = useState(false), [side, setSide] = useState<0 | 1>(0), [opened, setOpened] = useState(false), [shop, setShop] = useState(false), later = useTimers();
  const unping = useCallback(() => setPing(false), []);
  const ok = /^\S+@\S+\.\S+$/.test(email.trim());

  const signUp = () => { if (!ok) return; setInList(true); setCount((c) => c + 1); };
  const send = () => {
    setPhase('sending');
    const s = { subject: subject.trim() || 'News from Clayhouse', text: text.trim(), to: count };
    later(() => { setPhase('sent'); setSent(s); if (inList) { setGot(true); setOpened(false); setPing(true); } }, 900);
  };
  const open = () => { setView('mail'); setOpened(true); setPing(false); setShop(false); };
  const unsubscribe = () => { setInList(false); setCount((c) => c - 1); setLeft((n) => n + 1); };

  const visitor = (
    <Phone label="A visitor's phone">
      <div className="w-newsletter-ph">
        {ping && sent && <Toast onTap={() => { setSide(0); open(); }} gone={unping}><b>{STUDIO.name}</b><br />{sent.subject}</Toast>}
        {view === 'site' && <div className="w-newsletter-site">
          <p className="w-newsletter-logo">{STUDIO.name}</p>
          <Blank label="The studio" hue={22} ratio="4 / 3" />
          <h3>Handmade pottery, and classes on Saturdays.</h3>
          <div className="w-newsletter-box">
            <p className="w-newsletter-k">News, once a month</p>
            {inList ? <><p className="w-newsletter-ok">Thanks! You're on the list. The next news comes to {email.trim()}.</p><Btn quiet className="two-only" onClick={() => setSide(1)}>Write the news</Btn></> : <>
              <p>New pieces and open class places, first.</p>
              <form className="w-newsletter-sign" onSubmit={(e) => { e.preventDefault(); signUp(); }}>
                <Field label="Your email" type="email" value={email} set={setEmail} placeholder="you@example.com" autoComplete="off" />
                <Btn type="submit" disabled={!ok}>Sign up</Btn>
              </form>
              {left > 0 && <p className="w-newsletter-small">You unsubscribed. You can sign up again anytime.</p>}
            </>}
          </div>
          {got && <Lnk onClick={() => setView('list')}>Open your email</Lnk>}
        </div>}
        {view === 'list' && <div className="w-newsletter-mailapp">
          <div className="w-newsletter-bar"><Lnk onClick={() => setView('site')}>Back to the site</Lnk></div>
          <h3>Inbox</h3>
          <ul className="w-newsletter-rows">
            {sent && got && <li><button type="button" className={cx('w-newsletter-row', !opened && 'new')} onClick={open}><b>{STUDIO.name}</b><span>{sent.subject}</span><time>Now</time></button></li>}
            {OTHERS.map(([f, s, t]) => <li key={f}><div className="w-newsletter-row"><b>{f}</b><span>{s}</span><time>{t}</time></div></li>)}
          </ul>
        </div>}
        {view === 'mail' && sent && <div className="w-newsletter-mailapp">
          <div className="w-newsletter-bar"><Lnk onClick={() => setView('list')}>Inbox</Lnk></div>
          <p className="w-newsletter-from"><b>{STUDIO.name}</b> &lt;news@{STUDIO.host}&gt;<br /><span>to {email.trim() || 'you'}</span></p>
          <article className="w-newsletter-mail">
            <p className="w-newsletter-band">{STUDIO.name}</p>
            <div className="w-newsletter-in">
              <h3>{sent.subject}</h3>
              <Blank label="New mugs, blue glaze" hue={205} ratio="16 / 10" />
              {sent.text && <p>{sent.text}</p>}
              <Btn onClick={() => setShop(true)}>See the new mugs</Btn>
              {shop && <p className="w-newsletter-small">This opens the shop on {STUDIO.host}.</p>}
            </div>
            <footer>
              You get this because you signed up at {STUDIO.host}.{' '}
              {inList ? <Lnk onClick={unsubscribe}>Unsubscribe</Lnk> : <b className="w-newsletter-gone" role="status">You're unsubscribed. No more news from {STUDIO.name}.</b>}
            </footer>
          </article>
        </div>}
      </div>
    </Phone>
  );
  const owner = (
    <Browser host={STUDIO.host} path="/admin/news">
      <div className="w-newsletter-own">
        <div className="w-newsletter-head"><h3>Your news</h3><p className="w-newsletter-count"><b>{count}</b> people on your list</p></div>
        {phase === 'sent' && sent ? <div className="w-newsletter-done">
          <p className="w-newsletter-k">Sent</p>
          <p><b>“{sent.subject}”</b> went to {sent.to} people.</p>
          {left > 0 && <p className="w-newsletter-left">{left} {left === 1 ? 'person' : 'people'} unsubscribed. You don't have to do anything: they're off the list.</p>}
          <Said>{inList || got ? 'Open it on the phone, as your readers see it.' : 'Sign up on the site first, and the next one lands in that inbox too.'}</Said>
          <div className="w-newsletter-row2">
            {got && <Btn quiet className="two-only" onClick={() => { setSide(0); open(); }}>See it in their inbox</Btn>}
            <Lnk onClick={() => setPhase('draft')}>Write the next one</Lnk>
          </div>
        </div> : <>
          <Field label="Subject" value={subject} set={setSubject} autoComplete="off" />
          <Field label="Your news" value={text} set={setText} area />
          <div className="w-newsletter-pic"><Blank label="New mugs, blue glaze" hue={205} ratio="16 / 7" /><span>Photo</span></div>
          <Btn onClick={send} disabled={phase === 'sending' || !count}>{phase === 'sending' ? 'Sending…' : `Send to ${count} people`}</Btn>
          <p className="w-newsletter-small">In this demo nothing leaves the page.</p>
        </>}
      </div>
    </Browser>
  );
  return <div className="w-newsletter"><Two a={visitor} b={owner} labels={['The reader', 'You write the news']} at={side} set={setSide} /></div>;
}
