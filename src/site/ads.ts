import { dollars, PACKAGES, RUNS, type Package } from './pricing';
import type { AnyKind, Kind } from './wish';

/**
 * www.gerz.dev/build is where ads lead: a short form on the first screen, the work that fits the campaign, prices, how it works.
 * Well Inhaled and GrumpyShib never appear there, because Google doesn't allow e-cigarettes or crypto tokens on a page an ad leads to.
 * The reasons for this order are in docs/redesign/ads/LANDING.md. Each campaign's page is drawn ahead of time (prerender.ts, vercel.json).
 */
const PATH = /^\/(build\/?|pages\/build[a-z-]*\.html)$/;
/** The names are the campaigns' names in Google Ads. */
export type Campaign = 'Booking-sites' | 'App-ideas' | 'New-website';
const NAMES: string[] = ['Booking-sites', 'App-ideas', 'New-website'];
const named = (n: string | null | undefined) => NAMES.includes(n ?? '') ? n as Campaign : 'any';
/** Which page this is: nothing on the home page, the campaign on the page for ads, or 'any' there without one. While the site is built, prerender.ts says it. */
export const AD: Campaign | 'any' | null = typeof location === 'undefined' ? (globalThis as { ADS_PAGE?: Campaign | 'any' }).ADS_PAGE ?? null : PATH.test(location.pathname) ? named(new URLSearchParams(location.search).get('utm_campaign')) : null;
export const ADS = AD !== null;
/** Goes along with every idea, for visits that couldn't be counted. */
export const CAMPAIGN = AD && AD !== 'any' ? AD : undefined;
/** What each campaign promises comes first, in the prices too. */
const [SITE, , APP] = PACKAGES;
const ORDER: Record<Campaign | 'any', Package[]> = { 'Booking-sites': [RUNS, SITE, APP], 'App-ideas': [APP, SITE, RUNS], 'New-website': [SITE, RUNS, APP], any: [SITE, RUNS, APP] };
export const PACKS: Package[] = AD ? ORDER[AD] : PACKAGES;

/** Only the work that fits the search. */
const WORK: Record<Campaign | 'any', string[]> = { 'Booking-sites': ['vero'], 'App-ideas': ['spysocial'], 'New-website': ['vero'], any: ['vero', 'spysocial'] };
export const AD_WORK = AD && WORK[AD];

/** The first screen answers the search that led here: the headline, what they get, what it costs, and an example for the short form. `kind` is what the phone beside the long form begins with, `kinds` the buttons there: only what these visitors came for, so their name and email come sooner. Without it all six. */
interface Opening { kind: AnyKind; kinds?: Kind[]; line: string; offer: string; example: string; button: string }
const ONE = 'one fixed price.';
const OPENINGS: Record<Campaign | 'any', Opening> = {
  'Booking-sites': { kind: 'booking', kinds: ['booking', 'site'], line: 'A website that takes bookings. Even while you work.', offer: `Clients pick a time, sign and pay on your own site. From ${dollars(RUNS.from)}, ${ONE}`, example: 'Online booking for my salon', button: 'Ask for my price' },
  'App-ideas': { kind: 'app', kinds: ['community', 'tracker', 'game'], line: "You have the idea. I'll build the app.", offer: `One app for iPhone and Android, with its website and store listing. From ${dollars(APP.from)}, ${ONE}`, example: 'An app that finds my dog a friend', button: 'Tell me your idea' },
  'New-website': { kind: 'site', kinds: ['site', 'shop'], line: 'A website for your business. Built by one person.', offer: `I'm Alex, in Pennsylvania. I\u00a0design it, build it and put it online. From ${dollars(SITE.from)}, ${ONE}`, example: 'A website for my bakery', button: 'Ask for my price' },
  any: { kind: 'any', line: 'You have the idea. I build the website or the app.', offer: `Websites from ${dollars(SITE.from)}, apps from ${dollars(APP.from)}. One fixed price.`, example: 'A website for my bakery', button: 'Ask for my price' },
};
/** The part of Vero's website that is on its devices first: the client's page for bookings, the galleries for everybody else. */
export const FIRST_PART = AD === 'Booking-sites' ? 4 : AD ? 1 : 0;
export const OPENING = AD && OPENINGS[AD];
