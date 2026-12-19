import { HEADLINE } from './copy';
import { PACKAGES, RUNS, type Package } from './pricing';
import type { AnyKind, Kind } from './wish';

/**
 * www.gerz.dev/build is where ads lead: a short form on the first screen, the work that fits the campaign, prices, how it works.
 * Well Inhaled and GrumpyShib never appear there, because Google doesn't allow e-cigarettes or crypto tokens on a page an ad leads to.
 * The reasons for this order are in docs/redesign/ads/LANDING.md. Each campaign's page is drawn ahead of time (prerender.ts, vercel.json).
 */
const PATH = /^\/(build\/?|pages\/build[a-z-]*\.html)$/;
/**
 * The names are the campaigns' names in Google Ads. Only 'film' isn't one: the page for the ads with pictures and the showcase film, whose campaign may get another name.
 * That name stands in one place, vercel.json, beside /pages/build-film.html. The finished page says itself that it is this one.
 */
export type Campaign = 'Booking-sites' | 'App-ideas' | 'New-website' | 'film';
const NAMES: string[] = ['Booking-sites', 'App-ideas', 'New-website'];
/** Google's search ads around Alex's home in Pennsylvania: one campaign, and utm_content names the page it leads to (vercel.json). Without one of the names it is the page for any idea. */
const LOCAL = 'Local-visits';
const inAddress = () => new URLSearchParams(location.search).get('utm_campaign'), named = (n: string | null) => document.getElementById('root')?.dataset.page === 'film' ? 'film' : NAMES.includes(n ?? '') ? n as Campaign : 'any';
const page = () => inAddress() === LOCAL ? new URLSearchParams(location.search).get('utm_content') : inAddress();
/** Which page this is: nothing on the home page, the campaign on the page for ads, or 'any' there without one. While the site is built, prerender.ts says it. */
export const AD: Campaign | 'any' | null = typeof location === 'undefined' ? (globalThis as { ADS_PAGE?: Campaign | 'any' }).ADS_PAGE ?? null : PATH.test(location.pathname) ? named(page()) : null;
export const ADS = AD !== null;
/** Goes along with every idea, for visits that couldn't be counted. */
export const CAMPAIGN = AD && typeof location !== 'undefined' && inAddress() === LOCAL ? LOCAL : AD === 'film' ? (typeof location === 'undefined' ? undefined : inAddress() ?? undefined) : AD && AD !== 'any' ? AD : undefined;
/** These visitors live near Alex, so they can meet him: the first screen says so after it has come to life (Quick.tsx), as the page was drawn for everyone. */
export const NEARBY = CAMPAIGN === LOCAL;
/** What each campaign promises comes first, in the prices too. */
const [SITE, , APP] = PACKAGES;
/** The home page shows the three packages Alex sells (December 18, 2026): a basic website, the one that runs a business from one place, and an app. The brain site stays a package for proposals only. */
const ORDER: Record<Campaign | 'any', Package[]> = { 'Booking-sites': [RUNS, SITE, APP], 'App-ideas': [APP, SITE, RUNS], 'New-website': [SITE, RUNS, APP], film: [SITE, RUNS, APP], any: [SITE, RUNS, APP] };
export const PACKS: Package[] = AD ? ORDER[AD] : [SITE, RUNS, APP];

/** Only the work that fits the search. */
const WORK: Record<Campaign | 'any', string[]> = { 'Booking-sites': ['vero'], 'App-ideas': ['spysocial'], 'New-website': ['vero'], film: ['spysocial', 'vero'], any: ['vero', 'spysocial'] };
export const AD_WORK = AD && WORK[AD];

/** The first screen answers the search that led here: the headline, what they get, and an example for the short form. No price (Alex, December 17, 2026): it stands at the prices. `kind` is what the phone beside the long form begins with, `kinds` the buttons there: only what these visitors came for, so their name and email come sooner. Without it all six. */
interface Opening { kind: AnyKind; kinds?: Kind[]; line: string; offer: string; small?: string; example: string; after?: string }
const OPENINGS: Record<Campaign | 'any', Opening> = {
  'Booking-sites': { kind: 'booking', kinds: ['booking', 'site'], line: 'A website that takes bookings. Even while you work.', offer: 'Clients pick a time, sign and pay on your own site.', example: 'Online booking for my salon' },
  'App-ideas': { kind: 'app', kinds: ['community', 'tracker', 'game'], line: "You have the idea. We'll build the app.", offer: 'One app for iPhone and Android, with its website and store listing.', example: 'An app that finds my dog a friend' },
  'New-website': { kind: 'site', kinds: ['site', 'shop'], line: 'A website for your business. Built by one person.', offer: 'Designed, built and put online by Alex, in Pennsylvania.', example: 'A website for my bakery' },
  // They saw the film a second ago and searched for nothing: its last picture goes on here (Film.tsx), with Alex's own headline and the film's words: we, not I.
  film: { kind: 'any', line: HEADLINE, offer: 'Websites and apps. We design them, then we build them.', small: 'Three are real, the salon is made up.', example: 'A website for my bakery', after: 'We\u00a0answer within 24\u00a0hours.' },
  any: { kind: 'any', line: 'You have the idea. We build the website or the app.', offer: 'Designed, built and put online by Alex, in Pennsylvania.', example: 'A website for my bakery' },
};
/** The part of Vero's website that is on its devices first: the client's page for bookings, the galleries for everybody else. */
export const FIRST_PART = AD === 'Booking-sites' ? 4 : AD ? 1 : 0;
export const OPENING = AD && OPENINGS[AD];
