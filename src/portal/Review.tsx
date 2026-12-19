import { useEffect, useId, useRef, useState } from 'react';
import { nameFor, REVIEW_MOST } from '../shared/reviews';
import { ApiError, arrived, call, keyFor, recall, remember, tooLong, useDraft } from './api';
import type { Proj } from './logic';
import { Go, Grow, Row, usePortal } from './ui';

const LATER = 21 * 864e5, WORDS = ['', 'Not good', 'Could be better', 'Good', 'Very good', 'Excellent'];
/** The link in Alex's email: #review, or #review/<project>. */
const asked = () => /^#review(\/\d+)?$/.test(location.hash);

/**
 * Once a project is live: a gentle "How was it?" with stars, a few words, and their yes or no to showing it (server/reviews.ts).
 * After it is sent: what they wrote, which can't be changed, and Google's page when there is one. "Not now" hides it on this device for three weeks.
 */
export default function Review({ p }: { p: Proj }) {
  const { home, reload, say, pick } = usePortal(), r = p.review, id = useId(), box = useRef<HTMLElement>(null);
  const [text, setText] = useDraft(`review${p.id}`), [stars, setStars] = useState(0), [may, setMay] = useState(false), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const [away, setAway] = useState(() => !asked() && Date.now() - Number(recall(`review-later:${p.id}`) || 0) < LATER);
  useEffect(() => {
    if (!asked()) return;
    const want = Number(location.hash.split('/')[1]) || home.projects.find((x) => x.review === null)?.id;
    if (want && want !== p.id && home.projects.some((x) => x.id === want)) return pick(want);
    requestAnimationFrame(() => box.current?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (r === undefined || (away && r === null)) return null;
  const shown = nameFor(home.me.name, home.me.company) || 'my first name', google = home.google_review;

  if (r) return <section className="group" ref={box} aria-labelledby={`${id}h`}><h2 id={`${id}h`}>Your review</h2><div className="sheet review done">
    <p className="stars" role="img" aria-label={`${r.stars} of 5 stars`}>{[1, 2, 3, 4, 5].map((n) => <span key={n} className={n <= r.stars ? 'on' : ''} aria-hidden>★</span>)}</p>
    <p className="said">{r.text}</p>
    <p className="soft">{r.may_show ? `Thank you! We read it before anything shows. On gerz.dev it would show with "${shown}" and nothing else about you.` : 'Thank you! It stays between us.'}</p>
  </div>{google && <div className="rows"><Row out href={google} icon="chat" title="Also on Google?" text="It helps other owners find gerz.dev" /></div>}</section>;

  const send = async () => {
    if (busy) return;
    if (!stars) return setErr('Choose from one to five stars first.');
    if (!text.trim()) { setErr('Write a few words first. One sentence is plenty.'); return document.getElementById(`${id}t`)?.focus(); }
    const long = tooLong(text, REVIEW_MOST); if (long) return setErr(long.replace('Send it in two parts, or as a file.', 'A few sentences are plenty.'));
    setBusy(true); setErr('');
    try {
      const was = text, body = { stars, text: was.trim(), may_show: may };
      await call(`projects/${p.id}/review`, { ...body, key: keyFor(`review${p.id}`, JSON.stringify(body)) });
      arrived(`review${p.id}`, was); await reload(); say('Thank you! We read every word.');
    } catch (e) { setErr(`${(e as ApiError).message}${(e as ApiError).status === 409 ? '' : ' What you wrote is still here.'}`); if ((e as ApiError).status === 409) reload(); } finally { setBusy(false); }
  };
  return <section className="group" ref={box} aria-labelledby={`${id}h`}><form className="sheet review" onSubmit={(e) => { e.preventDefault(); send(); }}>
    <h2 id={`${id}h`}>How was it?</h2>
    <p>{p.name} is out in the world. A few words about working with us help other owners decide, and they help us. Good or bad, in your own words.</p>
    <fieldset className="pick"><legend className="sr">How many stars?</legend>
      {[1, 2, 3, 4, 5].map((n) => <label key={n} className={n <= stars ? 'on' : ''}><input type="radio" name={`${id}s`} value={n} checked={stars === n} onChange={() => { setStars(n); setErr(''); }} /><span aria-hidden>★</span><span className="sr">{n} {n === 1 ? 'star' : 'stars'}, {WORDS[n].toLowerCase()}</span></label>)}
      <span className="soft" aria-hidden>{WORDS[stars]}</span>
    </fieldset>
    <label htmlFor={`${id}t`} className="sr">Your review</label>
    <Grow id={`${id}t`} rows={3} value={text} onChange={(v) => { setText(v); setErr(''); }} onSend={send} placeholder="What was it like?" aria-invalid={!!err && !!stars} aria-describedby={`${id}e`} />
    <label className="yes"><input type="checkbox" checked={may} onChange={(e) => setMay(e.target.checked)} /><span>You may show it on gerz.dev with <b>{shown}</b>. Never my email or last name.</span></label>
    <p className="err" id={`${id}e`} role="alert">{err}</p>
    <div className="acts"><Go type="submit" busy={busy} icon="out">Send my review</Go><button type="button" className="link" onClick={() => { remember(`review-later:${p.id}`, String(Date.now())); setAway(true); }}>Not now</button></div>
    <p className="soft fine">We read it before anything is shown, and we never change your words.</p>
  </form></section>;
}
