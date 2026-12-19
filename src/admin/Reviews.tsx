import { useState } from 'react';
import type { Review } from '../shared/platform';
import { nameProblem, namesPrice } from '../shared/reviews';
import { api } from './api';
import { note, oops, refresh, useData } from './store';
import { Bones, Icon, Loading, Nothing, Seg, Trouble } from './ui';
import './reviews.css';

type Show = Review['status'];
interface Page { reviews: Review[]; google: string | null; site: 'soon' | 'release' }
const day = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' });
const where = (site: Page['site']) => (site === 'soon' ? 'in a few minutes' : 'with the next release');

/**
 * What clients wrote about their project (server/reviews.ts). New ones wait here until Alex approves or hides them; only approved ones with the client's yes show on gerz.dev/reviews.
 * Alex can change the name it shows with, never the words or the stars.
 */
export default function Reviews() {
  const { data, fail, again } = useData<Page>('admin/reviews'), [show, setShow] = useState<Show | ''>('');
  const head = (say?: React.ReactNode, seg?: React.ReactNode) => <header className="head"><div><h1>Reviews</h1>{say && <p className="lead">{say}</p>}</div>{seg}</header>;
  if (!data) return fail ? <Trouble text={fail} again={again} /> : <Loading>{head()}<Bones n={3} h={160} /></Loading>;
  const count = (s: Show) => data.reviews.filter((r) => r.status === s).length, open = count('pending'), now: Show = show || (open || !count('approved') ? 'pending' : 'approved');
  const list = data.reviews.filter((r) => r.status === now);
  const say = <>{open ? <><b>{open === 1 ? 'One new review' : `${open} new reviews`}</b> to read. </> : ''}Approved ones show on <a href="https://www.gerz.dev/reviews" target="_blank" rel="noopener noreferrer">gerz.dev/reviews</a> {where(data.site)}, with the name you see and nothing else about the client.{data.google ? ' Clients who wrote one also see your Google review link.' : ''}</>;
  if (!data.reviews.length) return <main className="pg">{head(say)}<Nothing title="No reviews yet">Once a project is live, its client sees "How was it?" on their page. Today reminds you to ask, with a ready email that has the link.</Nothing></main>;
  return <main className="pg rvpage">{head(say, <Seg label="Show" value={now} items={[['pending', <>New{open > 0 && <b className="n">{open}</b>}</>], ['approved', 'On the site'], ['hidden', 'Hidden']] as const} set={setShow} />)}
    {list.length ? <ul className="rv-list">{list.map((r) => <One key={r.id} r={r} />)}</ul> : <p className="quiet-line">{now === 'pending' ? 'Nothing new. You have read them all.' : now === 'approved' ? 'None on the site yet.' : 'Nothing hidden.'}</p>}
  </main>;
}

function One({ r }: { r: Review }) {
  const [name, setName] = useState(r.shown_name), [busy, setBusy] = useState(false), first = r.client.split(/\s+/)[0];
  const local = nameProblem(name, { name: r.client, company: r.company }), dirty = name.trim() !== r.shown_name;
  const save = async (o: { status?: Show; shown_name?: string }, said: string) => {
    setBusy(true);
    try { const x = await api<{ site: Page['site'] }>(`admin/reviews/${r.id}`, o); note(said.replace('{when}', where(x.site))); refresh(); } catch (e) { oops(e); } finally { setBusy(false); }
  };
  const approve = () => save({ status: 'approved', ...(dirty ? { shown_name: name.trim() } : {}) }, 'Approved. It shows on gerz.dev/reviews {when}.');
  return <li className={`rv ${r.status}`}>
    <div className="rv-top"><p className="rv-stars" role="img" aria-label={`${r.stars} of 5 stars`}>{[1, 2, 3, 4, 5].map((n) => <span key={n} className={n <= r.stars ? 'on' : ''} aria-hidden>★</span>)}</p>
      <p className="soft"><a href={`#client/${r.person}`}>{r.client}</a>, {r.project}. {day(r.created_at)}</p></div>
    <blockquote className="rv-said">{r.text}</blockquote>
    {r.may_show ? <form className="rv-name" onSubmit={(e) => { e.preventDefault(); if (dirty && !local) save({ shown_name: name.trim() }, r.status === 'approved' ? 'Renamed. The site shows it {when}.' : 'Saved.'); }}>
      <label htmlFor={`rv${r.id}`}>Shown as</label>
      <span className="rv-field"><input id={`rv${r.id}`} value={name} maxLength={80} autoComplete="off" aria-invalid={!!local} aria-describedby={`rv${r.id}h`} onChange={(e) => setName(e.target.value)} />{dirty && <button className="btn small" disabled={busy || !!local}>Save</button>}</span>
      <small id={`rv${r.id}h`} className={local ? 'bad' : 'soft'}>{local || `${first} said yes to showing it with their first name and business. The words stay exactly as written.`}</small>
    </form> : <p className="rv-no"><Icon n="hidden" s={18} />{first} wants it kept between you. It can't go on the site.</p>}
    {r.status !== 'approved' && r.may_show && namesPrice(r.text) && <p className="rv-warn" role="note"><Icon n="alert" s={18} />This review names a price. The public site shows only project prices.</p>}
    <div className="rv-acts">
      {r.status !== 'approved' && r.may_show && <button className="go" disabled={busy || !!local || !name.trim()} onClick={approve}><Icon n="check" s={18} />Approve</button>}
      {r.status !== 'hidden' && <button className="btn" disabled={busy} onClick={() => save({ status: 'hidden' }, r.status === 'approved' ? 'Hidden. It leaves the site {when}.' : 'Hidden.')}><Icon n="hidden" s={18} />Hide</button>}
      {r.status !== 'pending' && <button className="btn" disabled={busy} onClick={() => save({ status: 'pending' }, r.status === 'approved' ? 'Back with the new ones. It leaves the site {when}.' : 'Back with the new ones.')}><Icon n="undo" s={18} />Back to new</button>}
    </div>
  </li>;
}
