import type { CSSProperties } from 'react';
import Logo from '../site/Logo';
import { PROJECTS } from '../site/projects';
import Reach, { Card, Quickly } from '../site/Ways';
import { NOT_FOUND, PAGES, type Page } from './list';
import { Go } from './parts';
import Book from '../site/Book';
import Links from '../site/Links';
import Reviews from '../site/Reviews';

const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });

/** Everything around a reading page: the bar from the home page, where you are, what to read next, and the footer. */
export default function Frame({ page: p }: { page: Page }) {
  const next = p.next.map((path) => PAGES.find((x) => x.path === path)!), by = p !== NOT_FOUND && <p className="by">By Alex Gerzon. <time dateTime={p.changed}>{day(p.changed)}</time></p>;
  const start = p.kind === 'offer' ? '/build#start' : '/#start';
  return (
    <div className={`page is-${p.kind}`} style={{ '--c': p.color, '--on': p.on ?? '#fff' } as CSSProperties} data-project={p.project} data-page={p.path.split('/').pop()} data-start={p.start}>
      <a className="skip" href="#main">Skip to the text</a>
      <header className="nav"><a href="/" className="me" aria-label="gerz.dev, home"><Logo /></a>
        <nav aria-label="Main"><a href="/#work">Work</a><a href="/prices" aria-current={p.path === '/prices' ? 'page' : undefined}>Prices</a><Quickly /><Go to={start}><Book /></Go></nav><Card start={start} />
        <div className="ribbon" aria-hidden>{PROJECTS.map((x) => <i key={x.id} style={{ flexGrow: x.weight, background: x.color }} />)}</div>
      </header>
      <main id="main">
        <header className={`hero${p.side ? '' : ' alone'}${p.ask ? ' asks' : ''}`}>
          <div className="say">
            {p !== NOT_FOUND && <nav className="crumbs" aria-label="You are here"><ol><li><a href="/">gerz.dev</a></li><li aria-current="page">{p.name}</li></ol></nav>}
            <h1>{p.h1}</h1>
            <div className="lead">{p.lead}</div>
            {p.actions && <div className="acts">{p.actions}</div>}
            {!p.ask && by}
          </div>
          {p.ask && <div className="send-it" id={p.form?.slice(1)}>{p.ask}{by}</div>}
          {p.side && <div className="side" data-k={p.sideKind}>{p.side}</div>}
        </header>
        {p.body}
        {p !== NOT_FOUND && <section className="end"><h2>{p.end ?? 'Tell us what you need.'}</h2><div><p data-where={p.endWhere}>{p.endLine ?? 'Tell us in a sentence what you have in mind. We answer within 24 hours, then we talk on a free consultation of about 30 minutes.'}</p><p className="two"><Go to={p.form ?? start}>{p.endAct ?? <Book />}</Go></p><Reach /></div></section>}
        {next.length > 0 && <nav className="next" aria-label="Read next">{next.map((n) => <a key={n.path} href={n.path} style={{ '--c': n.color, '--on': n.on ?? '#fff' } as CSSProperties}><span>{n.teaser}</span>{' '}<b>{n.name}</b></a>)}</nav>}
      </main>
      <footer className="foot"><Links all={p.kind === 'work' && p.path !== '/work/spysocial'} /><div className="foot-row"><a href="/" className="big-name" aria-label="gerz.dev, home"><Logo /></a><Reviews read={PAGES.some((x) => x.path === '/reviews')} /><small>© <span>{p.changed.slice(0, 4)}</span> Gerz.dev LLC, Pennsylvania, USA. <span style={{ whiteSpace: 'nowrap' }}><a href="/support">Support</a> · <a href="/terms">Terms</a> · <a href="/privacy">Privacy</a></span></small></div></footer>
    </div>
  );
}
