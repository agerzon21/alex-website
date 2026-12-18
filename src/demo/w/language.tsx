import { useState } from 'react';
import { Browser, Btn, Chip, Field, Lnk, PHOTOS, Photo, Seg, VERO, cx, type Pic } from '../bits';
import './language.css';

export const photos = true;

/** Vero's site in English and Spanish: every word, the menu and the address change, and the inquiry works in both. */
type Lang = 'en' | 'es';
type Page = 'home' | 'weddings' | 'portraits' | 'about' | 'contact' | 'book';
const MENU: Exclude<Page, 'book'>[] = ['home', 'weddings', 'portraits', 'about', 'contact'];
const PATH: Record<Lang, Record<Page, string>> = {
  en: { home: '/', weddings: '/weddings', portraits: '/portraits', about: '/about', contact: '/contact', book: '/book' },
  es: { home: '/es', weddings: '/es/bodas', portraits: '/es/retratos', about: '/es/sobre-mi', contact: '/es/contacto', book: '/es/reservar' },
};
const NAME: Record<Lang, Record<Page, string>> = {
  en: { home: 'Home', weddings: 'Weddings', portraits: 'Portraits', about: 'About', contact: 'Contact', book: 'Book a date' },
  es: { home: 'Inicio', weddings: 'Bodas', portraits: 'Retratos', about: 'Sobre mí', contact: 'Contacto', book: 'Reservar una fecha' },
};
const PAGE: Record<Exclude<Page, 'book'>, { pic: Pic; en: [string, string]; es: [string, string] }> = {
  home: { pic: PHOTOS.running, en: ['Weddings and portraits, by the sea and beyond', 'Calm, natural photos of your day. Tell me your date, and I will tell you if it is free.'], es: ['Bodas y retratos, junto al mar y más allá', 'Fotos tranquilas y naturales de tu día. Dime tu fecha y te digo si está libre.'] },
  weddings: { pic: PHOTOS.veil, en: ['Weddings', 'From getting ready to the last dance, or only the part that matters most to you. A full day or a half day.'], es: ['Bodas', 'Desde los preparativos hasta el último baile, o solo la parte que más te importa. Un día completo o medio día.'] },
  portraits: { pic: PHOTOS.shadow, en: ['Portraits', 'About an hour outdoors, in soft light, with no stiff poses.'], es: ['Retratos', 'Más o menos una hora al aire libre, con luz suave y sin poses rígidas.'] },
  about: { pic: PHOTOS.camera, en: ['About', 'I am Veronika. I look for quiet moments and real light, and I help you feel at ease in front of the camera.'], es: ['Sobre mí', 'Soy Veronika. Busco momentos tranquilos y luz real, y te ayudo a sentirte a gusto frente a la cámara.'] },
  contact: { pic: PHOTOS.embrace, en: ['Contact', 'Write to me with your date and your place. I read every message myself.'], es: ['Contacto', 'Escríbeme con tu fecha y el lugar. Leo cada mensaje yo misma.'] },
};
const DATES = [['jun12', 'Saturday, June 12', 'sábado 12 de junio'], ['jun19', 'Saturday, June 19', 'sábado 19 de junio'], ['jul10', 'Saturday, July 10', 'sábado 10 de julio']] as const;
const KINDS = [['full', 'Full day', 'Día completo'], ['half', 'Half day', 'Medio día'], ['portrait', 'Portraits', 'Retratos']] as const;
const T = {
  en: { lang: 'Language', menu: 'Menu', more: 'Open another page', bookIt: 'Book a date', name: 'Your name', date: 'Date', kind: 'What would you like?', msg: 'Message', ph: 'Tell me about your day', send: 'Send', need: 'Pick a date to send.',
    thanks: (n: string) => `Thank you, ${n}!`, sent: (d: string, k: string) => `Your request for ${d} (${k.toLowerCase()}) is with Veronika. She will write to you soon.`, again: 'Back to the home page' },
  es: { lang: 'Idioma', menu: 'Menú', more: 'Abrir otra página', bookIt: 'Reservar una fecha', name: 'Tu nombre', date: 'Fecha', kind: '¿Qué te gustaría?', msg: 'Mensaje', ph: 'Cuéntame sobre tu día', send: 'Enviar', need: 'Elige una fecha para enviar.',
    thanks: (n: string) => `¡Gracias, ${n}!`, sent: (d: string, k: string) => `Tu solicitud para el ${d} (${k.toLowerCase()}) ya le llegó a Veronika. Te escribirá pronto.`, again: 'Volver al inicio' },
};
interface Sent { name: string; date: string; kind: string; lang: Lang }

export default function Demo() {
  const [lang, setLang] = useState<Lang>('en'), [page, setPage] = useState<Page>('home');
  const [name, setName] = useState('Sofia Reyes'), [date, setDate] = useState(''), [kind, setKind] = useState('full'), [msg, setMsg] = useState(''), [sent, setSent] = useState<Sent | null>(null), [inbox, setInbox] = useState<Sent[]>([]);
  const t = T[lang], i = lang === 'en' ? 1 : 2;
  const go = (p: Page) => { if (p === 'book' && sent) { setSent(null); setDate(''); } setPage(p); };
  /** "Open another page": the next one in the menu, in whichever language is on. */
  const next = () => { const at = MENU.indexOf(page as Exclude<Page, 'book'>); go(MENU[(at + 1) % MENU.length]); };
  const send = () => { const m = { name: name.trim() || 'Sofia Reyes', date, kind, lang }; setSent(m); setInbox((l) => [m, ...l]); };
  const label = (m: Sent) => `${DATES.find(([x]) => x === m.date)![1]}, ${KINDS.find(([x]) => x === m.kind)![1].toLowerCase()}`;
  const sd = sent && DATES.find(([x]) => x === sent.date)!, sk = sent && KINDS.find(([x]) => x === sent.kind)!;

  return (
    <div className="w-language">
      <Browser host={VERO.host} path={PATH[lang][page] === '/' ? '' : PATH[lang][page]}>
        <div className="w-language-site" lang={lang}>
          <div className="w-language-top">
            <p className="w-language-brand">{VERO.name}</p>
            <Seg label={t.lang} className="w-language-switch" options={[['en', 'English'], ['es', 'Español']] as const} value={lang} set={setLang} />
          </div>
          <nav className="w-language-nav" aria-label={t.menu}>
            {MENU.map((p) => <button type="button" key={p} aria-current={p === page ? 'page' : undefined} onClick={() => go(p)}>{NAME[lang][p]}</button>)}
          </nav>
          {page !== 'book' ? (
            <div className="w-language-page" key={page + lang}>
              <Photo p={PAGE[page].pic} className="w-language-pic" sizes="(max-width: 700px) 90vw, 440px" lazy={false} />
              <div className="w-language-words">
                <h3>{PAGE[page][lang][0]}</h3>
                <p>{PAGE[page][lang][1]}</p>
                <div className="w-language-row">
                  <Btn onClick={() => go('book')}>{t.bookIt}</Btn>
                  <Lnk onClick={next}>{t.more}</Lnk>
                </div>
              </div>
            </div>
          ) : sent ? (
            <div className="w-language-done" key={'done' + lang}>
              <p className="w-language-ok" aria-hidden>✓</p>
              <h3>{t.thanks(sent.name.split(/\s+/)[0])}</h3>
              <p>{t.sent(sd![i], sk![i])}</p>
              <Lnk onClick={() => go('home')}>{t.again}</Lnk>
            </div>
          ) : (
            <div className="w-language-book" key={'book' + lang}>
              <h3>{t.bookIt}</h3>
              <Field label={t.name} value={name} set={setName} autoComplete="off" />
              <div className="w-language-pick"><p id="w-language-d">{t.date}</p><div role="group" aria-labelledby="w-language-d">{DATES.map((x) => <Chip key={x[0]} on={date === x[0]} onClick={() => setDate(x[0])}>{x[i]}</Chip>)}</div></div>
              <div className="w-language-pick"><p id="w-language-k">{t.kind}</p><div role="group" aria-labelledby="w-language-k">{KINDS.map((x) => <Chip key={x[0]} on={kind === x[0]} onClick={() => setKind(x[0])}>{x[i]}</Chip>)}</div></div>
              <Field label={t.msg} value={msg} set={setMsg} area placeholder={t.ph} />
              <div className="w-language-row"><Btn disabled={!date} onClick={send}>{t.send}</Btn>{!date && <span className="w-language-need">{t.need}</span>}</div>
            </div>
          )}
        </div>
      </Browser>
      <div className={cx('w-language-inbox', inbox.length > 0 && 'on')} role="status">
        <p className="w-language-inbox-h">Veronika's inbox</p>
        {inbox.length ? <ul>{inbox.map((m, n) => <li key={n}><b>{m.name}</b> {label(m)} <span className={cx('w-language-tag', m.lang)}>Written in {m.lang === 'es' ? 'Spanish' : 'English'}</span></li>)}</ul>
          : <p>Nothing new yet. A visitor whose phone is set to Spanish sees the Spanish pages first, and can switch at the top.</p>}
        {inbox.length > 0 && !inbox.some((m) => m.lang === 'es') && <Lnk onClick={() => { setLang('es'); setSent(null); setDate(''); setPage('book'); }}>Book again in Español</Lnk>}
        {inbox.some((m) => m.lang === 'es') && <p>Same form, same inbox. She sees which language to answer in.</p>}
      </div>
    </div>
  );
}
