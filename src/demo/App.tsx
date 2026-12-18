import { useEffect, useRef, useState } from 'react';
import Logo from '../site/Logo';
import { DEMOS, GROUP_ORDER, SLUGS } from '../shared/demos';
import { VERO } from './bits';
import { WIDGETS } from './w';

/** The slug in an address such as /demo/booking, or '' for the list. */
export const slugOf = (path: string) => path.replace(/^\/demo\/?/, '').replace(/\/+$/, '');
export const titleOf = (slug: string) => (DEMOS[slug] ? `${DEMOS[slug].title}. A demo by gerz.dev` : 'Demos by gerz.dev');

/** /demo and /demo/<slug>. Every page is drawn while the site is built, then the browser takes it over. */
export default function App({ path }: { path: string }) {
  const slug = slugOf(path);
  return (
    <>
      <header className="dm-top">
        <a className="dm-home" href="/demo"><Logo still /><span>Demos</span></a>
        {slug && DEMOS[slug] ? <p className="dm-count">{SLUGS.indexOf(slug) + 1} of {SLUGS.length}</p> : null}
      </header>
      {slug && DEMOS[slug] ? <One slug={slug} /> : <List missing={slug} />}
    </>
  );
}

function One({ slug }: { slug: string }) {
  const d = DEMOS[slug], { default: W, photos } = WIDGETS[slug], [round, setRound] = useState(0), stage = useRef<HTMLElement>(null);
  const at = SLUGS.indexOf(slug), prev = SLUGS[(at + SLUGS.length - 1) % SLUGS.length], next = SLUGS[(at + 1) % SLUGS.length];
  useEffect(() => { document.title = titleOf(slug); }, [slug]);
  const again = () => { setRound((n) => n + 1); stage.current?.scrollIntoView({ block: 'nearest' }); };
  return (
    <main className="dm-one">
      <div className="dm-say">
        <p className="dm-group">{d.group === 'Packages' ? 'Package' : d.group === 'Before a price' ? 'Before a price' : `Extra · ${d.group}`}</p>
        <h1>{d.title}</h1>
        <p className="dm-what">{d.what}</p>
      </div>
      <section className="dm-stage" ref={stage} aria-label="The demo">
        <div className="dm-tools"><p>Made up. Nothing is sent or saved.</p><button type="button" className="btn" onClick={again}>Start over</button></div>
        <div className="dm-w"><W key={round} /></div>
        {photos ? <p className="dm-credit">{VERO.credit}. The clients and messages are made up.</p> : null}
      </section>
      <div className="dm-more">
        <p className="dm-why"><b>Why it's worth it.</b> {d.why}</p>
        <div className="dm-try"><h2>Try this</h2><ol>{d.try.map((t) => <li key={t}>{t}</li>)}</ol></div>
        <nav className="dm-near" aria-label="Other demos">
          <a href={`/demo/${prev}`}><small>Before</small>{DEMOS[prev].title}</a>
          <a href={`/demo/${next}`}><small>Next</small>{DEMOS[next].title}</a>
        </nav>
      </div>
    </main>
  );
}

function List({ missing }: { missing: string }) {
  useEffect(() => { document.title = titleOf(''); }, []);
  return (
    <main className="dm-list">
      <h1>Demos</h1>
      <p className="dm-what">{missing ? `There is no demo called "${missing}". Here are all of them.` : 'One small widget for each thing we build. The data is made up, nothing is sent, and every page starts over when you reload it.'}</p>
      {GROUP_ORDER.map((g) => {
        const l = SLUGS.filter((s) => DEMOS[s].group === g);
        return l.length ? <section key={g} aria-labelledby={`g-${l[0]}`}><h2 id={`g-${l[0]}`}>{g}</h2><ul>{l.map((s) => <li key={s}><a href={`/demo/${s}`}><b>{DEMOS[s].title}</b><span>{DEMOS[s].what}</span></a></li>)}</ul></section> : null;
      })}
    </main>
  );
}
