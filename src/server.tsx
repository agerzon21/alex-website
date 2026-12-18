/** What prerender.ts runs while the site is built. Nothing here reaches a visitor's browser. */
import { StrictMode } from 'react';
import { renderToStaticMarkup, renderToString } from 'react-dom/server';
import App from './App';
import { PROJECTS } from './site/projects';
import { NOT_FOUND, PAGES, type Page } from './pages/list';
import Frame from './pages/Frame';
import OneInbox from './site/OneInbox';
import Reach from './site/Ways';
import Reviews from './site/Reviews';
import { INSTAGRAM, LINKEDIN, QUICK, TEL, WHATSAPP } from './shared/contact';
import { homeGraph, pageGraph } from './pages/schema';
import Salon from './examples/salon/App';
import Demo, { titleOf } from './demo/App';
import { DEMOS, SLUGS } from './shared/demos';
import { CALL, EXTRAS, type Pack } from './shared/scope';
import { PACKAGES, RUNS, SEO_NAME } from './site/pricing';

export { PAGES, NOT_FOUND };
export const ORIGIN = 'https://www.gerz.dev';
/** The last real change of the home page. Change it together with its words or pictures: search engines compare it with the page. */
export const HOME_CHANGED = '2026-12-17';

/** The living page, for the home page and the one ads lead to. The browser takes it over (main.tsx). */
export const drawApp = () => renderToString(<StrictMode><App Inbox={OneInbox} /></StrictMode>);
/** The made-up salon at /examples/salon. */
export const drawSalon = () => renderToString(<StrictMode><Salon /></StrictMode>);
/** The demos for calls: /demo, and /demo/<slug> for each slug in src/shared/demos.ts. */
export const DEMO_PATHS = ['/demo', ...SLUGS.map((s) => `/demo/${s}`)];
export const drawDemo = (path: string) => renderToString(<StrictMode><Demo path={path} /></StrictMode>);
export const demoHead = (path: string) => { const d = DEMOS[path.slice(6)]; return { title: titleOf(path.slice(6)), text: d ? `${d.what} A demo with made-up data.` : 'Small interactive demos of what gerz.dev builds, with made-up data.' }; };
/** Everything gerz.dev offers has a demo under the same name as in the price list, so the admin can link to it. */
export function demoGaps(): string[] {
  const named: [string, string][] = [...([['website', PACKAGES[0].name], ['brain', PACKAGES[1].name], ['runs', RUNS.name], ['app', PACKAGES[2].name]] as [Pack, string][]), ...EXTRAS.map((x): [string, string] => [x.key, x.name]), ...CALL.map((x): [string, string] => [x.slug, x.what]), ['seo', SEO_NAME]];
  return named.flatMap(([slug, name]) => (!DEMOS[slug] ? [`${slug} has no demo in src/shared/demos.ts`] : DEMOS[slug].title !== name ? [`the demo ${slug} is called "${DEMOS[slug].title}", the price list says "${name}"`] : []));
}
/** A page for reading. It needs no JavaScript at all. */
export const drawPage = (p: Page) => renderToStaticMarkup(<Frame page={p} />);

/** For /support, whose first lines already name the email address: nothing as long as there is no other way. */
export const drawReach = () => (QUICK || INSTAGRAM || LINKEDIN ? renderToStaticMarkup(<Reach />) : '');
/** For /support, /terms and /privacy, whose footer is written by hand: where to leave a review, once there is an address for it. */
export const drawReviews = () => renderToStaticMarkup(<Reviews />);
/** For /privacy: who else a call or a message goes through, as soon as one of these ways is on. */
export const callsNote = () => `${TEL ? ' If you call or text me, that goes through Google Voice. I see your number, and I keep messages the same way as emails.' : ''}${WHATSAPP || INSTAGRAM ? ` If you write to me on ${[WHATSAPP && 'WhatsApp', INSTAGRAM && 'Instagram'].filter(Boolean).join(' or ')}, your message goes through Meta.` : ''}${LINKEDIN ? ' If you write to me on LinkedIn, your message goes through LinkedIn.' : ''}`;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const ld = (graph: object[]) => `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c')}</script>`;
export const homeData = () => ld(homeGraph(HOME_CHANGED));
export function headOf(p: Page) {
  const url = ORIGIN + p.path, image = `${ORIGIN}${p.image}`;
  return [
    `<title>${esc(p.title)}</title>`,
    `<meta name="description" content="${esc(p.description)}" />`,
    p === NOT_FOUND ? '<meta name="robots" content="noindex" />' : `<link rel="canonical" href="${url}" />`,
    ...(p === NOT_FOUND ? [] : [
      `<meta property="og:type" content="article" />`, `<meta property="og:site_name" content="gerz.dev" />`, `<meta property="og:url" content="${url}" />`, `<meta property="og:title" content="${esc(p.title)}" />`, `<meta property="og:description" content="${esc(p.tap)}" />`,
      `<meta property="og:image" content="${image}" />`, `<meta property="og:image:width" content="1200" />`, `<meta property="og:image:height" content="630" />`, `<meta property="og:image:alt" content="${esc(p.imageAlt)}" />`, `<meta name="twitter:card" content="summary_large_image" />`, `<meta name="twitter:image" content="${image}" />`,
      ld(pageGraph(p)),
    ]),
    p.preload ?? '',
    p.css ? `<style>${p.css.trim()}</style>` : '',
  ].filter(Boolean).join('\n    ');
}
export const sitemap = () => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[{ path: '/', changed: HOME_CHANGED }, ...PAGES].map((p) => `  <url><loc>${ORIGIN}${p.path}</loc><lastmod>${p.changed}</lastmod></url>`).join('\n')}
</urlset>
`;
/** Our projects' footers link here with ?from=<project>. This puts the greeting in place before anything is painted; Stage.tsx says the same words. */
export const greet = () => `<script>(function(){var n=${JSON.stringify(Object.fromEntries(PROJECTS.map((p) => [p.id, p.name])))}[new URLSearchParams(location.search).get('from')],p=n&&document.querySelector('.intro p');if(p)p.textContent='You came from '+n+'. We made it, and these too.'})()</script>`;
