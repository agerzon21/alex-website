import { saw, startTracking } from '../site/track';

// The page is complete without this. It only counts the visit, the same way as the home page does.
startTracking();
const project = document.querySelector<HTMLElement>('[data-project]')?.dataset.project;
if (project) saw(project);
// Links under an ad lead here too. From then on the way to the form goes through the page for ads: it answers the same search, and shows nothing Google doesn't let ads lead to.
if (new URLSearchParams(location.search).get('utm_medium') === 'cpc') document.querySelectorAll<HTMLAnchorElement>('a[href^="/"]').forEach((a) => {
  const to = new URL(a.href);
  if (/^\/(login|privacy|work)\b/.test(to.pathname)) return;
  if (to.pathname === '/') to.pathname = '/build';
  to.search = location.search; a.href = to.href;
});
