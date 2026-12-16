import { PACKAGES, RUNS, type Package } from './pricing';

/**
 * www.gerz.dev/build is where ads lead. It is the same site without Well Inhaled and GrumpyShib, because Google doesn't allow
 * e-cigarettes or crypto tokens on a page an ad leads to. Everybody who opens that address sees the same page.
 */
export const ADS = typeof location !== 'undefined' && /^\/(build\/?|pages\/build\.html)$/.test(location.pathname);
export const PACKS: Package[] = ADS ? [PACKAGES[0], RUNS, PACKAGES[2]] : PACKAGES;

/** The headline answers the search that led here. The names are the campaigns' names in Google Ads. */
const LINES: Record<string, string> = {
  'Booking-sites': 'A website that takes bookings. Even while you work.',
  'App-ideas': "You have the idea. I'll build the app.",
  'New-website': "A website for your business. Built by one person.",
};
export const adLine = () => ADS ? LINES[new URLSearchParams(location.search).get('utm_campaign') ?? ''] ?? 'You have the idea. I build the website or the app.' : null;
