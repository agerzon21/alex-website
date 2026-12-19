import { AD } from './ads';
import { VERO } from './numbers';

/** The page for ads only: what happens after they write, when they pay, and where they can check the work. */
/** Some of the ads for New-website promise people with an old site that they keep its address. */
/** The third words name the visitor's state, wherever that is (where.ts): never as if we were there. */
const STEPS: [string, string, string?][] = [
  ['Tell us what you need.', `A sentence is enough. ${AD === 'New-website' ? 'Have a website already? Send us the link, and you keep your address. ' : ''}We answer within 24 hours.`],
  ['We talk.', 'The consultation is free. You get one fixed price in writing.', 'The consultation is free, wherever you are in {in}. You get one fixed price in writing.'],
  ['We build it.', 'You pay half to start. You see it grow and say what to change.'],
  ['It goes live.', 'You pay the other half at launch. Everything is yours.'],
];
const Arrow = () => <svg viewBox="0 0 24 24" aria-hidden><path d="M7 17 17 7M9 7h8v8" /></svg>;

export default function How() {
  return (
    <>
      <section id="how" className="how-it"><h2>How it works</h2><ol>{STEPS.map(([b, t, w]) => <li key={b}><h3>{b}</h3><p data-where={w}>{t}</p></li>)}</ol></section>
      <section className="proof-it"><div><h2>Check the work yourself</h2><p>Open both on your phone. We designed and built them.</p></div>
        <ul><li style={{ background: '#5f6e43' }}><a href="https://vero.photography" target="_blank" rel="noopener"><span>My wife's photography business runs on it: {VERO.contracts} contracts signed online and {VERO.galleries} galleries delivered</span><b>vero.photography<Arrow /></b><div className="real-it"><div className="as-site"><i /><i /><i /><img src="/shots/proof-vero.webp" width={800} height={600} alt="" loading="lazy" decoding="async" /></div></div></a></li><li style={{ background: '#25477c' }}><a href="https://www.spysocial.app" target="_blank" rel="noopener"><span>Our party game, live on the App Store and Google Play</span><b>spysocial.app<Arrow /></b><div className="real-it"><div className="as-app"><img src="/shots/proof-spysocial.webp" width={440} height={836} alt="" loading="lazy" decoding="async" /></div><div className="as-app"><img src="/packs/p1.webp" width={440} height={957} alt="" loading="lazy" decoding="async" /></div></div></a></li></ul></section>
    </>
  );
}
