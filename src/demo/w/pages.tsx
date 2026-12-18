import { useState } from 'react';
import { Browser, Btn, Field, Lnk, PHOTOS, Photo, VERO, cx, type Pic } from '../bits';
import './pages.css';

export const photos = true;

/** Add a page to Vero's site: a name, a photo and a few words. It joins the menu, opens, and shows how Google will list it. */
interface Pg { key: string; name: string; pic: Pic; text: string; added?: boolean }
const BASE: Pg[] = [
  { key: '', name: 'Home', pic: PHOTOS.running, text: 'Weddings and portraits, by the sea and beyond. Calm, natural photos of your day.' },
  { key: 'weddings', name: 'Weddings', pic: PHOTOS.veil, text: 'From getting ready to the last dance, or only the part that matters most to you.' },
  { key: 'portraits', name: 'Portraits', pic: PHOTOS.shadow, text: 'About an hour outdoors, in soft light, with no stiff poses.' },
  { key: 'about', name: 'About', pic: PHOTOS.camera, text: 'I am Veronika. I look for quiet moments and real light.' },
  { key: 'contact', name: 'Contact', pic: PHOTOS.embrace, text: 'Write to me with your date and your place. I read every message myself.' },
];
const PICKS = [['poppy', PHOTOS.poppy, 'Red gown'], ['horse', PHOTOS.horse, 'Shoreline'], ['lotus', PHOTOS.lotus, 'Lotus pond']] as const;
const slugOf = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n).replace(/\s+\S*$/, '')}...` : s);

export default function Demo() {
  const [pages, setPages] = useState<Pg[]>(BASE), [at, setAt] = useState(''), [fresh, setFresh] = useState(''), [done, setDone] = useState(false);
  const [name, setName] = useState('Family portraits'), [pick, setPick] = useState('poppy'), [text, setText] = useState('Relaxed family sessions outdoors, at a beach or a park near you. About an hour, with everybody in the frame and nobody told to say cheese.');
  const key = slugOf(name), taken = pages.some((p) => p.key === key || p.name.toLowerCase() === name.trim().toLowerCase()), ok = key.length > 1 && !taken && text.trim().length > 0;
  const page = pages.find((p) => p.key === at) ?? pages[0], newest = pages.find((p) => p.key === fresh);
  const pic = PICKS.find(([k]) => k === pick)![1];
  const add = () => { setPages((l) => [...l.slice(0, -1), { key, name: name.trim(), pic, text: text.trim(), added: true }, l[l.length - 1]]); setFresh(key); setDone(true); };
  const another = () => { setName(''); setText(''); setDone(false); };
  /** What Google shows: the new page once added, else what is being typed. */
  const g = done && newest ? newest : { key, name: name.trim() || 'Page name', text: text.trim() || 'A short text about the page.' };

  return (
    <div className="w-pages">
      <div className="w-pages-form">
        <p className="w-pages-h">Add a page</p>
        {done && newest ? (
          <div className="w-pages-added" role="status">
            <p><b>{newest.name}</b> is in the menu. {at === newest.key ? 'It is open now, with its own address.' : 'Open it from the menu, or here.'}</p>
            <div className="w-pages-row">
              {at !== newest.key && <Btn onClick={() => setAt(newest.key)}>Open it</Btn>}
              <Lnk onClick={another}>Add another page</Lnk>
            </div>
          </div>
        ) : (
          <>
            <Field label="Page name" value={name} set={setName} autoComplete="off" maxLength={40} />
            <div className="w-pages-pick"><p id="w-pages-pic">Pick a photo</p>
              <div role="group" aria-labelledby="w-pages-pic">{PICKS.map(([k, p, l]) => (
                <button type="button" key={k} aria-pressed={pick === k} aria-label={l} onClick={() => setPick(k)}><Photo p={p} sizes="120px" /></button>
              ))}</div>
            </div>
            <Field label="A short text" value={text} set={setText} area />
            <div className="w-pages-row">
              <Btn disabled={!ok} onClick={add}>Add the page</Btn>
              {taken && key ? <span className="w-pages-hint">There is a page with that name.</span> : null}
            </div>
          </>
        )}
      </div>
        <div className="w-pages-google" aria-label="How it shows on Google" role="group">
          <p className="w-pages-glabel">{done ? 'How Google can show it' : 'How Google will show it'}</p>
          <div className="w-pages-gres">
            <p className="w-pages-gsite"><span aria-hidden>V</span><span><b>{VERO.name}</b><small>https://{VERO.host} › {g.key || 'page'}</small></span></p>
            <p className="w-pages-gtitle">{g.name} | {VERO.name}</p>
            <p className="w-pages-gtext">{cut(g.text, 155)}</p>
          </div>
        </div>
      <Browser host={VERO.host} path={page.key ? `/${page.key}` : ''} className="w-pages-win">
        <div className="w-pages-site">
          <p className="w-pages-brand">{VERO.name}</p>
          <nav className="w-pages-nav" aria-label="Menu">
            {pages.map((p) => <button type="button" key={p.key} aria-current={p.key === page.key ? 'page' : undefined} className={cx(p.key === fresh && 'new')} onClick={() => setAt(p.key)}>{p.name}{p.key === fresh && <i>New</i>}</button>)}
          </nav>
          <div className="w-pages-page" key={page.key}>
            <Photo p={page.pic} className="w-pages-img" sizes="(max-width: 700px) 90vw, 420px" lazy={false} />
            <h3>{page.key ? page.name : 'Weddings and portraits'}</h3>
            <p>{page.text}</p>
          </div>
        </div>
      </Browser>
    </div>
  );
}
