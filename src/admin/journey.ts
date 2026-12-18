import { shortDay, dayOf, since } from './time';
import { GOOGLE_FORM } from '../shared/leadform';

/** One visit as server/stats.ts sends it. */
export interface Trip {
  id: string; started_at: string; last_at: string; came_back: boolean; landing: string | null; source: string; campaign: string | null; term: string | null; ad: boolean; /** The campaign whose ad brought this person, now or earlier. Empty: an ad without a name. */ ad_from: string | null; /** Where that ad ran. */ ad_source: string | null;
  device: string | null; system: string | null; country: string | null; seconds: number; seen: string[]; projects: string[]; last_section: string | null; form_started: boolean; lead: boolean; here: boolean; /** Only the idea arrived: something in their browser blocks the counting. */ blind: boolean;
  pages: { path: string; seconds: number; depth: number; steps: [string, number][] }[] | null; earlier: number; first_at: string | null; person: { id: number; name: string } | null;
  /** Not a person: Google's own check of an ad (server/checks.ts). */ robot?: 'burst' | 'place' | 'bot' | null;
}
export interface Line { text: string; seconds?: number; kind?: 'start' | 'page' | 'did' | 'sent' | 'end' }

const PART: Record<string, string> = { stage: 'the first screen', pricing: 'the prices', how: 'how it works', work: 'the work to check', about: 'the part about you', proof: 'what you can build', start: 'the idea form', foot: 'the very bottom' };
const PAGE: Record<string, string> = { '/': 'Home page', '/build': 'Page for ads', '/prices': 'Prices', '/photographers': 'Websites for photographers', '/yours': 'Who owns your website?', '/booking': 'Booking websites', '/leave-wix': 'Leaving Wix', '/apps': 'Apps for iPhone and Android', '/seo': 'Help with getting found', '/work/spysocial': 'SpySocial', '/work/what-helped': 'What Helped', '/work/well-inhaled': 'Well Inhaled', '/examples/salon': 'The example salon' };
export const PRODUCT: Record<string, string> = { spysocial: 'SpySocial', vero: 'Vero Photography', wellinhaled: 'Well Inhaled', whathelped: 'What Helped', grumpyshib: 'GrumpyShib', duotrackr: 'DuoTrackr', neptolab: 'NeptoLab', salon: 'the example salon' };
/** The order in which the parts follow each other on the page. */
export const PARTS = Object.keys(PART);
export const up = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const pageName = (path: string) => PAGE[path] ?? path;
/** A part of the home page, or another page. */
export const place = (k: string) => PART[k] ?? `the page “${pageName(k)}”`;
export const span = (s: number) => (s < 60 ? `${s} sec` : s < 3600 ? `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} sec` : ''}` : `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`);
export const campaign = (c: string) => c.replace(/-/g, ' ');
/** What server/stats.ts says when nothing tells where an ad ran. */
export const SOMEWHERE = 'An ad';
/** 'the Booking sites ad', 'the Google ad', 'the Booking sites ad on Facebook', or 'an ad'. Only ads outside Google say where they ran. */
const advert = (t: Trip) => (t.ad_from ? `the ${campaign(t.ad_from).replace(/ ads?$/i, '')} ad${t.ad_source && t.ad_source !== 'Google' && t.ad_source !== SOMEWHERE ? ` on ${t.ad_source}` : ''}` : t.ad_source === SOMEWHERE ? 'an ad' : `the ${t.ad_source ?? 'Google'} ad`);
export const source = (s: string) => ({ ads: 'Your ads', Google: 'Google search', Direct: 'Straight to the address', '?': 'Unknown' })[s] ?? s;
const living = (path: string) => path === '/' || path === '/build';
const country = (c: string | null) => { try { return c ? new Intl.DisplayNames('en', { type: 'region' }).of(c) ?? c : ''; } catch { return c ?? ''; } };
const an = (s: string) => (/^(iP|An|app)/i.test(s) ? `an ${s}` : `a ${s}`);

export const origin = (t: Trip) => (t.ad ? advert(t).replace(/^the /, '').replace(/^an ad$/, 'An ad') : t.ad_from !== null ? `Back after ${advert(t)}` : t.came_back ? `Back, ${source(t.source).toLowerCase() === 'straight to the address' ? 'straight to the address' : `from ${source(t.source)}`}` : source(t.source));
export const gadget = (t: Trip) => t.system ?? t.device ?? '';

const DID: Record<string, string> = { 'form:quick': 'Started the short form on the first screen', 'form:card': 'Started the small card in the corner', 'form:draft': 'Started the idea form', mail: 'Tapped your email address', tel: 'Tapped your phone number', text: 'Tapped to text you', whatsapp: 'Opened WhatsApp to write to you', instagram: 'Opened your Instagram', linkedin: 'Opened your LinkedIn page', 'copy:tel': 'Copied your phone number', 'copy:mail': 'Copied your email address', privacy: 'Opened the privacy page', tick: 'Ticked parts on the phone in the form', phone: 'Pressed the button on that phone', sent: 'Sent their idea' };
const did = (w: string) => DID[w] ?? (w.startsWith('p:') ? `Opened ${PRODUCT[w.slice(2)] ?? w.slice(2)}` : w.startsWith('pack:') ? `Chose “${up(w.slice(5).replace(/-/g, ' '))}”` : w.startsWith('out:') ? `Went to see ${w.slice(4)}` : null);

/** The whole visit in one sentence. */
export function story(t: Trip): string {
  if (t.landing === GOOGLE_FORM) return 'Sent their idea through the form inside the ad, without opening the site.';
  if (t.blind) return 'Sent their idea. Their browser blocked the counting, so nothing else is known.';
  const all = (t.pages ?? []).flatMap((p) => p.steps.map(([w, s]) => [w === 'page' ? p.path : w, s] as [string, number])), time = new Map<string, number>();
  for (const [w, s] of all) if (s > 0) time.set(w, (time.get(w) ?? 0) + s);
  const [best, most] = [...time].filter(([w]) => w !== 'stage' && w !== 'foot' && w !== 'start').sort((a, b) => b[1] - a[1])[0] ?? ['', 0], out: string[] = [], has = (w: string) => all.some(([x]) => x === w);
  const sites = new Set((t.pages ?? []).map((p) => p.path)).size, gone = [...new Set(all.map(([w]) => w).filter((w) => w.startsWith('out:')))].map((w) => w.slice(4));
  if (most >= 4) out.push(`read ${place(best)} for ${span(Math.round(most))}`); else if ((time.get('stage') ?? 0) >= 4) out.push(`looked at the first screen for ${span(Math.round(time.get('stage')!))}`);
  if (sites > 1) out.push(`opened ${sites} pages`);
  if (gone.length) out.push(`went to see ${gone[0]}`);
  for (const w of ['tel', 'copy:tel', 'text', 'whatsapp', 'instagram', 'mail', 'copy:mail']) if (has(w)) out.push(DID[w][0].toLowerCase() + DID[w].slice(1));
  if (has('tick')) out.push('ticked parts on the phone in the form');
  if (t.lead) out.push('sent their idea'); else if (t.form_started) out.push('started the form');
  const last = t.pages?.length && !living(t.pages.at(-1)!.path) ? t.pages.at(-1)!.path : t.last_section;
  if (t.here) out.push('is still here'); else if (!t.lead) out.push(out.length ? (last && last !== best && last !== 'stage' ? `left at ${place(last)}` : 'left') : t.seconds < 1 ? 'left before looking at it' : `left after ${span(t.seconds)}`);
  return `${up(out.join(', '))}.`;
}

/** The same visit step by step. */
export function lines(t: Trip): Line[] {
  const where = country(t.country), from = t.ad ? `Came from ${advert(t)}` : t.source === 'Direct' ? 'Came straight to the address' : t.blind && !t.ad ? 'Came without being counted' : `Came from ${source(t.source)}`;
  const l: Line[] = [{ kind: 'start', text: `${from}${gadget(t) ? ` on ${an(gadget(t))}` : ''}${where ? `, ${where}` : ''}` }];
  if (t.term) l.push({ text: `Searched for “${t.term}”` });
  if (t.earlier > 0 && t.first_at) l.push({ text: `Was here ${t.earlier === 1 ? 'once' : `${t.earlier} times`} before, first on ${shortDay(dayOf(t.first_at))}${!t.ad && t.ad_from !== null ? `, from ${advert(t)}` : ''}` });
  for (const p of t.pages ?? []) {
    const home = living(p.path); l.push({ kind: 'page', text: pageName(p.path), seconds: home ? undefined : p.seconds });
    if (!home && p.seconds >= 3) l.push({ text: p.depth >= 90 ? 'Read to the end' : `Got through about ${Math.max(10, Math.round(p.depth / 10) * 10)}% of it` });
    for (const [w, s] of p.steps) {
      if (PART[w]) { const before = l.at(-1)!; if (s < 2) continue; if (before.text === up(PART[w]) && before.seconds !== undefined) before.seconds += s; else l.push({ text: up(PART[w]), seconds: s }); continue; }
      const text = w.startsWith('p:') && !home ? null : did(w); if (text) l.push({ kind: w === 'sent' ? 'sent' : 'did', text });
    }
  }
  if (!t.pages && !t.blind) { if (t.seen.length) l.push({ text: `Saw ${PARTS.filter((p) => t.seen.includes(p)).map((p) => PART[p]).join(', ')}` }); if (t.form_started && !t.lead) l.push({ kind: 'did', text: 'Started the form' }); }
  if (t.lead && !l.some((x) => x.kind === 'sent')) l.push({ kind: 'sent', text: 'Sent their idea' });
  l.push({ kind: 'end', text: t.here ? 'Still here' : t.landing === GOOGLE_FORM ? 'Never opened the site' : t.blind ? 'Nothing else is known' : t.seconds < 1 ? 'Left before looking at it' : `Left after ${span(t.seconds)}` });
  return l;
}
export const ago = (t: Trip) => (t.here ? 'now' : since(t.started_at));
