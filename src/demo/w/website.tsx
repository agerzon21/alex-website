import { useCallback, useEffect, useRef, useState } from 'react';
import { Browser, Btn, Face, Field, Lnk, PHOTOS, Phone, Photo, Said, Seg, Toast, VERO, cx, type Pic } from '../bits';
import './website.css';

export const photos = true;

/** Vero's small public site: a few pages, a gallery that opens large, and a form that lands in her inbox. */
type Page = 'home' | 'weddings' | 'portraits' | 'about' | 'contact';
const MENU: [Page, string][] = [['home', 'Home'], ['weddings', 'Weddings'], ['portraits', 'Portraits'], ['about', 'About'], ['contact', 'Contact']];
const PATH: Record<Page, string> = { home: '', weddings: '/weddings', portraits: '/portraits', about: '/about', contact: '/contact' };
const GALLERY: Record<'weddings' | 'portraits', Pic[]> = {
  weddings: [PHOTOS.running, PHOTOS.veil, PHOTOS.lotus, PHOTOS.embrace, PHOTOS.camera],
  portraits: [PHOTOS.shadow, PHOTOS.poppy, PHOTOS.glacier, PHOTOS.horse],
};
interface Msg { who: string; from: string; text: string; when: string; fresh?: boolean }
const OLD: Msg[] = [
  { who: 'Sofia Reyes', from: 'Instagram', text: 'Do you have a free Saturday in May for portraits?', when: '9:40' },
  { who: 'Priya & Sam', from: 'Email', text: 'A question about the timeline for our day', when: 'Yesterday' },
];

export default function Demo() {
  const [view, setView] = useState<'phone' | 'computer'>('computer'), [page, setPage] = useState<Page>('home'), [menu, setMenu] = useState(false);
  const [open, setOpen] = useState<{ set: 'weddings' | 'portraits'; i: number } | null>(null);
  const [name, setName] = useState('Maya Brooks'), [email, setEmail] = useState('maya@example.com'), [date, setDate] = useState('June 12, 2027');
  const [text, setText] = useState("Hi Veronika, we're getting married by the sea on June 12, 2027. Are you free that day?");
  const [sent, setSent] = useState(false), [inbox, setInbox] = useState<Msg[]>(OLD), [ping, setPing] = useState<Msg | null>(null);
  const scroller = useRef<HTMLDivElement>(null), opener = useRef<HTMLElement | null>(null), closeBtn = useRef<HTMLButtonElement>(null), hide = useCallback(() => setPing(null), []);

  const go = (p: Page) => { setPage(p); setMenu(false); scroller.current?.scrollTo({ top: 0 }); };
  const show = (set: 'weddings' | 'portraits', i: number, el: HTMLElement) => { opener.current = el; setOpen({ set, i }); };
  const close = () => { setOpen(null); opener.current?.focus(); };
  const step = (d: number) => setOpen((o) => o && { ...o, i: (o.i + d + GALLERY[o.set].length) % GALLERY[o.set].length });
  useEffect(() => { if (open) closeBtn.current?.focus(); }, [open !== null]); // eslint-disable-line react-hooks/exhaustive-deps

  const send = () => {
    const m: Msg = { who: name.trim(), from: 'Website form', text: text.trim(), when: 'Now', fresh: true };
    setSent(true); setInbox((l) => [m, ...l.map((x) => ({ ...x, fresh: false }))]); setPing(m);
  };
  const ready = name.trim() && /\S+@\S+\.\S+/.test(email) && text.trim();

  const gallery = (set: 'weddings' | 'portraits', n = 9) => (
    <ul className={cx("w-website-grid", n < 9 && "w-website-strip")}>{GALLERY[set].slice(0, n).map((p, i) => <li key={p.src}><button type="button" className="w-website-thumb" aria-label={`Open: ${p.alt}`} onClick={(e) => show(set, i, e.currentTarget)}><Photo p={p} sizes="(max-width: 700px) 45vw, 260px" /></button></li>)}</ul>
  );

  const site = (
    <div className="w-website-shell">
      <div className="w-website-site" ref={scroller}>
        <header className="w-website-top">
          <Lnk className="w-website-logo" aria-current={page === 'home' ? 'page' : undefined} onClick={() => go('home')}>{VERO.name}</Lnk>
          <button type="button" className="w-website-burger" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>{menu ? 'Close' : 'Menu'}</button>
          <nav aria-label="Vero's menu" className={cx('w-website-nav', menu && 'open')}>
            {MENU.map(([k, l]) => <button key={k} type="button" aria-current={page === k ? 'page' : undefined} onClick={() => go(k)}>{l}</button>)}
          </nav>
        </header>
        <div className="w-website-page" key={page}>
          {page === 'home' && <>
            <div className="w-website-hero">
              <Photo p={PHOTOS.running} lazy={false} sizes="(max-width: 700px) 90vw, 860px" />
              <div className="w-website-over"><h2>Weddings and portraits, in natural light</h2><Btn onClick={() => go('weddings')}>See the weddings</Btn></div>
            </div>
            <section className="w-website-text">
              <p>Calm days, real moments and photos you will want to look at for years.</p>
              {gallery('weddings', 3)}
              <div className="w-website-row"><Btn quiet onClick={() => go('portraits')}>Portraits</Btn><Btn onClick={() => go('contact')}>Ask about your date</Btn></div>
            </section>
          </>}
          {(page === 'weddings' || page === 'portraits') && <section className="w-website-text">
            <h2>{page === 'weddings' ? 'Weddings' : 'Portraits'}</h2>
            <p>{page === 'weddings' ? 'The whole day, from getting ready to the last dance.' : 'An hour or two outdoors, for one person or two.'} Tap a photo to see it large.</p>
            {gallery(page)}
            <Btn onClick={() => go('contact')}>Ask about your date</Btn>
          </section>}
          {page === 'about' && <section className="w-website-text w-website-about">
            <Photo p={PHOTOS.camera} sizes="(max-width: 700px) 90vw, 320px" />
            <div><h2>Hi, I'm Veronika</h2><p>I photograph weddings, couples and portraits. I like open places, soft light and moments nobody planned.</p><p>Tell me about your day, and I will tell you how I would photograph it.</p><Btn onClick={() => go('contact')}>Write to me</Btn></div>
          </section>}
          {page === 'contact' && <section className="w-website-text">
            <h2>Contact</h2>
            {sent ? <div className="w-website-sent"><p className="w-website-ok" aria-hidden>✓</p><p><b>Thank you, {name.trim().split(' ')[0]}!</b> Veronika answers within a day.</p><Said>Your message went straight to her inbox.</Said><Lnk onClick={() => setSent(false)}>Write another message</Lnk></div> : <>
              <p>Tell me about your day. I answer within a day.</p>
              <form className="w-website-form" onSubmit={(e) => { e.preventDefault(); if (ready) send(); }}>
                <Field label="Your name" value={name} set={setName} autoComplete="off" />
                <Field label="Your email" value={email} set={setEmail} type="email" autoComplete="off" />
                <Field label="Your date" value={date} set={setDate} autoComplete="off" />
                <Field label="Message" value={text} set={setText} area />
                <button type="submit" className="btn" disabled={!ready}>Send</button>
              </form>
            </>}
          </section>}
          <footer className="w-website-foot">{VERO.name} · {VERO.host}</footer>
        </div>
      </div>
      {open && <div className="w-website-box" role="dialog" aria-modal="true" aria-label="Photo, large" onKeyDown={(e) => { if (e.key === 'Escape') close(); if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); }}>
        <Photo p={GALLERY[open.set][open.i]} lazy={false} sizes="(max-width: 700px) 90vw, 860px" />
        <div className="w-website-boxbar">
          <button type="button" onClick={() => step(-1)} aria-label="Previous photo">‹ Previous</button>
          <span>{open.i + 1} of {GALLERY[open.set].length}</span>
          <button type="button" onClick={() => step(1)} aria-label="Next photo">Next ›</button>
          <button type="button" ref={closeBtn} onClick={close}>Close</button>
        </div>
      </div>}
    </div>
  );

  return (
    <div className={cx('w-website', `is-${view}`)}>
      <div className="w-website-tools"><Seg label="See the site on" options={[['phone', 'Phone'], ['computer', 'Computer']] as const} value={view} set={(v) => { setView(v); setMenu(false); }} /></div>
      <div className="w-website-stage">
        {view === 'phone' ? <Phone label="The site on a phone" className="w-website-ph">{site}</Phone> : <Browser host={VERO.host} path={PATH[page]}>{site}</Browser>}
        <section className="w-website-inbox" aria-label="Veronika's inbox">
          {ping && <Toast key={ping.when + ping.text} gone={hide}><b>New message from the website</b><br />{ping.who}: {ping.text.slice(0, 60)}{ping.text.length > 60 ? '…' : ''}</Toast>}
          <p className="w-website-ibrand">Veronika's inbox</p>
          <ul>{inbox.slice(0, 3).map((m) => <li key={m.who + m.text} className={cx(m.fresh && 'new')}><Face name={m.who} size={34} /><span className="w-website-msg"><b>{m.who}</b> <small>{m.from} · {m.when}</small><br />{m.text}</span></li>)}</ul>
        </section>
      </div>
    </div>
  );
}
