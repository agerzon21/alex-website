import { live } from '../site/inbox';
import { reach } from '../site/reach';
import { shine } from '../site/shine';
import { pull } from '../site/pull';
import { saw, startTracking } from '../site/track';
import { where } from '../site/where';

// The page is complete without this, the inbox on /booking too. It counts the visit, the same way as the home page does, and takes the topic along to the form.
startTracking();
where(); // Only on pages with a line that can name the visitor's state (site/where.ts).
reach();
shine();
pull();
const { project, start } = document.querySelector<HTMLElement>('.page')?.dataset ?? {};
if (project) saw(project);
const inbox = document.querySelector<HTMLElement>('.ib');
if (inbox) live(inbox);
const form = document.querySelector<HTMLFormElement>('form[data-slot="gerz.review"]');
if (form) import('../site/review').then((m) => m.reviews(form)); // Only /review has it. What somebody sends before it is here waits in window.early.
const booker = document.querySelector<HTMLElement>('[data-booker]');
if (booker) import('../site/call').then((m) => m.booker(booker)); // Only /call has it.
// Links under an ad lead here too. From then on the way to the form goes through the page for ads: it answers the same search, and shows nothing Google doesn't let ads lead to.
// The pages about my work have the plain address, so there the page before tells.
const ours = (u: string) => { try { const { origin, search } = new URL(u); return origin === location.origin && new URLSearchParams(search).get('utm_medium') === 'cpc' ? search : ''; } catch { return ''; } };
const ad = ours(location.href) || ours(document.referrer);
if (ad) document.querySelectorAll<HTMLAnchorElement>('a[href^="/"]').forEach((a) => {
  const to = new URL(a.href);
  if (/^\/(login|privacy|support|terms|work)\b/.test(to.pathname)) return;
  if (to.pathname === '/') to.pathname = '/build';
  to.search = ad; a.href = to.href;
});
// Other visits keep the utm_ part of their address on the way to that form too, from this page or the one before, so the admin knows where they came from.
const utm = (u: string) => { try { const { origin, searchParams } = new URL(u), k = new URLSearchParams([...searchParams].filter(([n]) => n.startsWith('utm_'))).toString(); return origin === location.origin && k ? `?${k}` : ''; } catch { return ''; } };
const came = ad ? '' : utm(location.href) || utm(document.referrer);
if (came) document.querySelectorAll<HTMLAnchorElement>('a[href^="/build"]').forEach((a) => { const to = new URL(a.href); to.search = came; a.href = to.href; });
// The form keeps its draft there (site/send.ts). What somebody wrote themselves stays.
if (start) addEventListener('click', (e) => {
  if (!(e.target as Element).closest?.('a[href$="#start"]')) return;
  try {
    const was = JSON.parse(sessionStorage.getItem('gerz.draft') ?? 'null'), mine = sessionStorage.getItem('gerz.start');
    if (was && (was.idea !== mine || was.name || was.email)) return;
    sessionStorage.setItem('gerz.draft', JSON.stringify({ idea: start, opened: Date.now() })); sessionStorage.setItem('gerz.start', start);
  } catch { /* storage is off */ }
});
