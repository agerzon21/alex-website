import { useEffect, useState } from 'react';
import { PHONE } from './loop';

/**
 * Only on the page for the ads with the showcase film. The film ends with its four phones, spread like cards, and an empty one in front of them: "What's yours?"
 * The first screen goes on from there. The short form (Quick.tsx) stands in the empty phone.
 * The pictures are the film's own screens. Phones load small ones that end where the empty phone covers them.
 */
const SCREENS = ['spysocial', 'vero', 'what-helped', 'salon'];
const Go = () => <svg viewBox="0 0 24 24" aria-hidden><path d="M4 12h15M13 6l6 6-6 6" /></svg>;

export const Fan = () => (
  <a className="fan" href="#pieces" aria-label="SpySocial, Vero Photography, What Helped and the made-up salon. See them below">
    {SCREENS.map((s) => <picture key={s}><source media={PHONE} srcSet={`/shots/film-${s}-330.webp`} width={330} height={480} /><img src={`/shots/film-${s}.webp`} width={640} height={1391} alt="" /></picture>)}
  </a>
);

/** The two from the film that don't open on this page stand beside those that do. */
const TILES = [
  { screen: 'what-helped', name: 'What Helped', what: 'A health diary', go: 'Open it', href: 'https://whathelped.app/?home', away: true },
  { screen: 'salon', name: 'Curlew', what: 'A salon I made up', go: 'Try it', href: '/examples/salon', away: false },
];
export function Tiles() {
  // The campaign goes along to the salon in the address.
  const [q, setQ] = useState('');
  useEffect(() => setQ(location.search), []);
  return <>{TILES.map((t) => (
    <a key={t.screen} className={`tile for-${t.screen}`} href={t.away ? t.href : t.href + q} {...(t.away && { target: '_blank', rel: 'noopener' })}>
      <b>{t.name}</b><span>{t.what}</span><em>{t.go}<Go /></em>
      <img src={`/shots/film-${t.screen}.webp`} width={640} height={1391} alt="" loading="lazy" decoding="async" />
    </a>
  ))}</>;
}
