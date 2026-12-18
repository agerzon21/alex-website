import { NOT_NEAR_ADS, showable, type ShownReview } from '../shared/reviews';
import { TRUSTPILOT_REVIEW } from '../shared/contact';
import { Out, Part, Points } from './parts';
import type { Page } from './types';

/**
 * gerz.dev/reviews: what clients wrote, approved by Alex in the admin (server/reviews.ts). prerender.ts asks the live site for them while it builds and puts them here as GERZ_REVIEWS;
 * without any there is no page and no link to it. The words are the client's own and stand in the HTML, so the page needs no JavaScript.
 * No Review or AggregateRating data for search engines: Google calls reviews of a business on its own site "self-serving" and doesn't allow them for an Organization (checked December 18, 2026).
 */
const given = (globalThis as { GERZ_REVIEWS?: { reviews: ShownReview[]; changed: string | null } }).GERZ_REVIEWS;
/** Checked once more here, whatever the server said. Nothing Google doesn't allow near an ad: /prices, where ads lead, links here. */
export const SHOWN: ShownReview[] = (given?.reviews ?? []).filter((r) => showable(r) && /^\d{4}-\d\d$/.test(r.month) && !NOT_NEAR_ADS.test(r.name + r.text)).slice(0, 60);
const DAY = '2026-12-18', changed = given?.changed && /^\d{4}-\d\d-\d\d$/.test(given.changed) && given.changed > DAY ? given.changed : DAY;
const month = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });

export const REVIEWS: Page | null = !SHOWN.length ? null : {
  path: '/reviews', name: 'Reviews', kind: 'none', color: '#ffb938', on: '#191204', published: DAY, changed,
  title: 'Reviews of gerz.dev, from clients in their own words',
  description: 'What small business owners say about working with gerz.dev, written by clients whose website or app went live. Their words, never edited.',
  image: '/shots/share-home-2.jpg', imageAlt: 'Projects made by gerz.dev, each of which started as an idea',
  tap: 'What clients say about working with gerz.dev, in their own words.',
  teaser: 'What clients say', h1: 'What clients say.',
  lead: <p>{SHOWN.length === 1 ? 'A review from a client whose project went live. It is written in their own words, on their own project page.' : `${SHOWN.length} reviews from clients whose project went live. Each one is written in their own words, on their own project page.`}</p>,
  body: <>
    <section className="said" aria-label="Reviews"><ul>{SHOWN.map((r, i) => <li key={i}><figure>
      <p className="said-stars" role="img" aria-label={`${r.stars} of 5 stars`}>{[1, 2, 3, 4, 5].map((n) => <span key={n} className={n <= r.stars ? 'on' : ''} aria-hidden>★</span>)}</p>
      <blockquote data-theirs>{r.text}</blockquote>
      <figcaption><b>{r.name}</b> <time dateTime={r.month}>{month(r.month)}</time></figcaption>
    </figure></li>)}</ul></section>
    <Part h="How these get here">
      <Points list={[
        ['Only clients.', 'A review can only be written by a client, signed in to their own project page, once the project is live. One per project.'],
        ['Their words.', 'We read each one before it shows, and we never change a word. We can only show it or leave it out.'],
        ['Their yes.', 'It shows only if they said yes, with their first name and business. Never their email or last name.'],
      ]} />
      {TRUSTPILOT_REVIEW && <p className="fine">Worked with us? You can also leave a review on <Out to={TRUSTPILOT_REVIEW}>Trustpilot</Out>.</p>}
    </Part>
  </>,
  next: ['/prices', '/work/spysocial'],
};
