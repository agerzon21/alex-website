import { useRef, useState } from 'react';
import { Browser, Btn, Lnk, PHOTOS, Photo, VERO, cx, useTimers, type Pic } from '../bits';
import './moved.css';

export const photos = true;

/** Vero's old blog moves into the journal of her new site, photos and all, and every old link still lands on its post. */
const OLD = 'veros-old-blog.com';
interface Post { title: string; old: string; slug: string; when: string; pic: Pic; text: string }
const POSTS: Post[] = [
  { title: 'Five tips for a beach session', old: '/2023/05/beach-tips.html', slug: 'five-tips-for-a-beach-session', when: 'May 2023', pic: PHOTOS.running, text: 'Come an hour before sunset, bring shoes you can take off, and let the wind do its part. The best photos happen when you stop posing and walk.' },
  { title: 'What to wear for portraits', old: '/2023/02/what-to-wear.html', slug: 'what-to-wear-for-portraits', when: 'February 2023', pic: PHOTOS.poppy, text: 'One strong color, or soft plain ones. Skip small patterns and big logos, and wear something you can move in.' },
  { title: 'Why golden hour is worth the wait', old: '/2022/09/golden-hour.html', slug: 'why-golden-hour-is-worth-the-wait', when: 'September 2022', pic: PHOTOS.camera, text: 'Low light is warm and kind to every face. It lasts less than an hour, so we plan the day around it.' },
  { title: 'A wedding day with room to breathe', old: '/2022/04/wedding-timeline.html', slug: 'a-wedding-day-with-room-to-breathe', when: 'April 2022', pic: PHOTOS.veil, text: 'Leave ten quiet minutes between the big moments. That is where the photos you love most come from.' },
  { title: 'Black and white, or color?', old: '/2021/11/black-and-white.html', slug: 'black-and-white-or-color', when: 'November 2021', pic: PHOTOS.embrace, text: 'Color tells where you were. Black and white tells how it felt. You get both, and choose later.' },
  { title: 'Using water for reflections', old: '/2021/06/reflections.html', slug: 'using-water-for-reflections', when: 'June 2021', pic: PHOTOS.lotus, text: 'A pond, a puddle or a calm bay doubles the picture. We look for still water and stand close to its edge.' },
];

export default function Demo() {
  const [moved, setMoved] = useState(0), [busy, setBusy] = useState(false), [open, setOpen] = useState<number | null>(null), [landed, setLanded] = useState(false), later = useTimers(), oldRef = useRef<HTMLElement>(null), newRef = useRef<HTMLElement>(null);
  /** On a phone the two sites stand one above the other: bring the one that changed into view. */
  const show = (r: { current: HTMLElement | null }) => later(() => r.current?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }), 30);
  const done = moved === POSTS.length, p = open === null ? null : POSTS[open];
  const move = () => { setBusy(true); show(newRef); POSTS.forEach((_, n) => later(() => { setMoved(n + 1); if (n === POSTS.length - 1) setBusy(false); }, 250 + n * 320)); };
  const visit = (n: number) => { setOpen(n); setLanded(false); show(oldRef); };
  const lead = () => { setLanded(true); show(newRef); };

  return (
    <div className="w-moved">
      <div className="w-moved-two">
        <section aria-label="The old site" ref={oldRef}>
          <p className="w-moved-label">Old site</p>
          <Browser host={OLD} path={p ? p.old : '/blog'} className="w-moved-old">
            {p ? (
              <div className="w-moved-req" role="status">
                <p className="w-moved-url">{OLD}{p.old}</p>
                <p className="w-moved-code"><b>301</b> Moved permanently</p>
                <p>This page lives at a new address now:</p>
                <p className="w-moved-url to">{VERO.host}/journal/{p.slug}</p>
                <Btn disabled={landed} onClick={lead}>{landed ? 'You are there' : 'See where it leads'}</Btn>
                <Lnk onClick={() => setOpen(null)}>Back to the old list</Lnk>
              </div>
            ) : (
              <div className="w-moved-blog">
                <p className="w-moved-oldname">Vero's blog</p>
                <ul>{POSTS.map((x, n) => (
                  <li key={x.slug} className={cx(n < moved && 'gone')}>
                    {done ? <button type="button" onClick={() => visit(n)}>{x.title}</button> : <span>{x.title}</span>}
                    <small>{x.when}{n < moved ? ' · moved' : ''}</small>
                  </li>
                ))}</ul>
              </div>
            )}
          </Browser>
        </section>
        <section aria-label="The new site" ref={newRef}>
          <p className="w-moved-label">New site</p>
          <Browser host={VERO.host} path={p && landed ? `/journal/${p.slug}` : '/journal'} className="w-moved-new">
            <div className="w-moved-site">
              <p className="w-moved-brand">{VERO.name}</p>
              {p && landed ? (
                <article className="w-moved-post">
                  <Lnk onClick={() => setLanded(false)}>Journal</Lnk>
                  <h3>{p.title}</h3>
                  <p className="w-moved-when">{p.when}</p>
                  <Photo p={p.pic} className="w-moved-big" sizes="(max-width: 700px) 90vw, 420px" />
                  <p>{p.text}</p>
                </article>
              ) : (
                <>
                  <h3>Journal</h3>
                  {moved === 0 ? <p className="w-moved-empty">No posts here yet.</p> : (
                    <ul className="w-moved-grid">{POSTS.slice(0, moved).map((x, n) => (
                      <li key={x.slug}><button type="button" disabled={!done} onClick={() => { setOpen(n); setLanded(true); }}><Photo p={x.pic} className="w-moved-thumb" sizes="200px" /><span>{x.title}</span></button></li>
                    ))}</ul>
                  )}
                </>
              )}
            </div>
          </Browser>
        </section>
      </div>
      <div className="w-moved-bar">
        {!done ? <Btn disabled={busy} onClick={move}>{busy ? `Moving ${moved} of ${POSTS.length}` : 'Move the posts'}</Btn>
          : <Btn onClick={() => visit(0)} disabled={open === 0 && !landed}>Open an old link</Btn>}
        <p className="w-moved-note" role="status">
          {!done ? (busy ? 'Each post moves with its words, its photos and its date.' : 'Six posts on the old blog, none on the new site yet.')
            : !p ? 'All six moved, with their photos. Now open one of the old links, the kind Google and old messages still point to.'
            : !landed ? <>The old address answers with <b>301</b>: "moved for good, here is the new address". The browser follows it in a blink.</>
            : <>Anybody with the old link lands on the new post. Google sees the 301 too, so it swaps the address and keeps sending people there.</>}
        </p>
      </div>
    </div>
  );
}
