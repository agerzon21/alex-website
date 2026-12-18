import { PACKAGES, RUNS } from '../site/pricing';
import { EMAIL, INSTAGRAM, TEL, WAY } from '../shared/contact';
import type { Page } from './list';

/**
 * What the pages say, for machines. Everything here is also written on the page. Left out on purpose: reviews and ratings (Google calls those of a business on its own site "self-serving" and doesn't allow them for an Organization or LocalBusiness, so /reviews has none),
 * LocalBusiness (Google asks for a street address), and FAQPage (Google stopped showing it in May 2026).
 */
const O = 'https://www.gerz.dev', ME = { '@id': `${O}/#alex` }, STUDIO = { '@id': `${O}/#studio` };
const alex = { '@type': 'Person', ...ME, name: 'Alex Gerzon', url: `${O}/`, image: `${O}/worlds/alex.webp`, jobTitle: 'Software developer', email: EMAIL, knowsAbout: ['Web design', 'Web development', 'Mobile app development'], sameAs: ['https://github.com/agerzon21', ...(INSTAGRAM ? [`https://www.instagram.com/${INSTAGRAM}/`] : [])] };
const studio = { '@type': 'Organization', ...STUDIO, name: 'gerz.dev', legalName: 'Gerz.dev LLC', alternateName: 'Alex Gerzon', url: `${O}/`, logo: `${O}/icon-192.png`, email: EMAIL, ...(TEL && { telephone: TEL, contactPoint: { '@type': 'ContactPoint', contactType: 'sales', telephone: TEL, email: EMAIL, areaServed: 'US', availableLanguage: 'en' } }), founder: ME, ...(WAY.linkedin.href && { sameAs: [WAY.linkedin.href] }), description: 'A one-person studio that designs and builds websites, apps and games for small businesses.', address: { '@type': 'PostalAddress', addressRegion: 'PA', addressCountry: 'US' } };
const from = (n: number, url: string) => ({ '@type': 'Offer', url, priceSpecification: { '@type': 'PriceSpecification', minPrice: n, priceCurrency: 'USD' } });
const service = (path: string, name: string, type: string, price: number | null, about: string) => ({ '@type': 'Service', '@id': `${O}${path}#service`, name, serviceType: type, description: about, url: `${O}${path}`, provider: STUDIO, areaServed: { '@type': 'Country', name: 'United States' }, ...(price && { offers: from(price, `${O}${path}`) }) });
const SERVICES: Record<string, object> = {
  '/prices': service('/prices', 'A website for a small business', 'Web design', PACKAGES[0].from, PACKAGES[0].line),
  '/booking': service('/booking', 'A website with booking and payments', 'Web development', RUNS.from, RUNS.line),
  '/photographers': service('/photographers', 'A website for photographers, with contracts, payments and galleries', 'Web development', RUNS.from, RUNS.line),
  '/apps': service('/apps', 'An app for iPhone and Android', 'Mobile app development', PACKAGES[2].from, PACKAGES[2].line),
  // Without an amount: the site names only the three prices.
  '/seo': service('/seo', 'Search help for small businesses', 'Search engine optimization', null, 'A cleanup of your Google profile and up to five pages, once.'),
  // Free, so its offer says a price of 0: the review itself, not the work that may follow.
  '/review': { ...service('/review', 'Free website review', 'Website review', null, "A free first look at your website's first page: what's wrong on phones, in speed and on Google, what we'd fix, and a mock-up within 24 hours."), offers: { '@type': 'Offer', url: `${O}/review`, price: 0, priceCurrency: 'USD' } },
};
export const homeGraph = (changed: string) => [
  { '@type': 'WebSite', '@id': `${O}/#site`, name: 'gerz.dev', alternateName: ['Alex Gerzon'], url: `${O}/`, inLanguage: 'en', publisher: STUDIO },
  { '@type': 'WebPage', '@id': `${O}/#page`, url: `${O}/`, isPartOf: { '@id': `${O}/#site` }, about: STUDIO, image: `${O}/shots/share-home-2.jpg`, dateModified: changed, inLanguage: 'en' },
  alex, studio, SERVICES['/prices'], SERVICES['/booking'], SERVICES['/apps'],
];
export function pageGraph(p: Page) {
  const url = O + p.path, crumbs = [['gerz.dev', `${O}/`], [p.name, url]];
  const author = { '@type': 'Person', ...ME, name: 'Alex Gerzon', url: `${O}/` }, publisher = { '@type': 'Organization', ...STUDIO, name: 'gerz.dev', url: `${O}/`, logo: `${O}/icon-192.png` };
  return [
    { '@type': 'Article', '@id': `${url}#article`, headline: p.h1, description: p.description, image: [O + p.image], datePublished: p.published, dateModified: p.changed, author, publisher, mainEntityOfPage: url, inLanguage: 'en', ...(p.about && { about: { '@type': 'CreativeWork', name: p.about[0], url: p.about[1] } }) },
    { '@type': 'BreadcrumbList', itemListElement: crumbs.map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })) },
    ...(SERVICES[p.path] ? [SERVICES[p.path]] : []),
  ];
}
