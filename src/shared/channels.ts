/**
 * The ways people find Alex, for the page "Where clients come from" (server/channels.ts, src/admin/Channels.tsx).
 * A visit gets its channel once, when it begins (server/stats.ts), from what its address and the page before it said. Later nothing changes it.
 * The last five are for people who never came through the site before they wrote.
 */
export const CHANNELS = {
  'google-ads': 'Google Ads', 'instagram-ads': 'Instagram ads', 'facebook-ads': 'Facebook ads', 'microsoft-ads': 'Microsoft Ads', 'reddit-ads': 'Reddit ads', 'other-ads': 'Other ads and lead sites',
  google: 'Google search', youtube: 'YouTube', instagram: 'Instagram, not paid', facebook: 'Facebook, not paid', sites: 'Other sites', projects: 'Your projects', mail: 'Links in your emails', direct: 'Typed the address',
  email: 'Email, without a visit', whatsapp: 'WhatsApp, without a visit', 'instagram-dm': 'Instagram messages, without a visit', hand: 'Added by you', unknown: 'Visit not counted',
} as const;
export type Channel = keyof typeof CHANNELS;
/** Channels that cost money. Google sends its own costs; for the others Alex writes down what a week cost (server/spend.ts). */
export const PAID: Channel[] = ['google-ads', 'instagram-ads', 'facebook-ads', 'microsoft-ads', 'reddit-ads', 'other-ads'];
export const BY_HAND: Channel[] = PAID.slice(1);
/** Kinds of click numbers that only an ad adds. Meta's fbclid isn't one: Meta puts it on every link, also on posts that cost nothing. */
export const AD_CLICKS = ['gclid', 'msclkid', 'rdt_cid'];

/** Alex's own projects, as their links say it (?from=spysocial) or their address. */
const PROJECTS: [RegExp, string][] = [[/spysocial/, 'SpySocial'], [/(^|\.)vero\.photography$|^vero( photography)?$/, 'Vero Photography'], [/wellinhaled/, 'Well Inhaled'], [/whathelped/, 'What Helped'], [/neptolab/, 'NeptoLab'], [/duotrackr/, 'DuoTrackr'], [/grumpyshib/, 'GrumpyShib']];
const SITES: [RegExp, string][] = [[/(^|\.)bing\.|^bing$/, 'Bing'], [/duckduckgo/, 'DuckDuckGo'], [/yahoo\./, 'Yahoo'], [/ecosia/, 'Ecosia'], [/reddit|^redd\.it/, 'Reddit'], [/upwork/, 'Upwork'], [/fiverr/, 'Fiverr'], [/linkedin|lnkd/, 'LinkedIn'], [/nextdoor/, 'Nextdoor'], [/chatgpt|openai|perplexity|claude\.ai|gemini\.google/, 'AI assistants'], [/github/, 'GitHub']];
/** utm_medium of a paid visit. `lead`: lead sites such as Thumbtack, where every request costs. */
export const PAID_MEDIUM = /^(cpc|ppc|paid.*|ads?|lead)$/i;
const name = (l: [RegExp, string][], s: string) => l.find(([r]) => r.test(s))?.[1];
const nice = (s: string) => s.replace(/^partner-/, 'Partner ').replace(/[-_]+/g, ' ').replace(/^./, (c) => c.toUpperCase()).slice(0, 60);

export interface Came {
  /** utm_source, or ?from= when there is no utm_source. */ source?: string | null; medium?: string | null; campaign?: string | null;
  /** Only the name of the page before, never its path. */ host?: string | null;
  /** The kind of click number in the address: gclid (also gbraid and wbraid), msclkid, rdt_cid or fbclid. */ click?: string | null;
}
/** Where one visit came from: its channel, and the campaign or the site within it. Never a guess: what nothing says is "Typed the address". */
export function channelOf(c: Came): { channel: Channel; detail: string | null } {
  const s = (c.source ?? '').trim().toLowerCase().slice(0, 60), host = (c.host ?? '').toLowerCase().replace(/^(www|m|l|lm|out)\./, ''), camp = (c.campaign ?? '').trim().slice(0, 80) || null;
  const paid = AD_CLICKS.includes(c.click ?? '') || PAID_MEDIUM.test(c.medium ?? '');
  if (paid) {
    if (c.click === 'msclkid' || /bing|microsoft/.test(s)) return { channel: 'microsoft-ads', detail: camp };
    if (c.click === 'rdt_cid' || /reddit/.test(s)) return { channel: 'reddit-ads', detail: camp };
    if (c.click === 'gclid' || /google|^adwords$/.test(s)) return { channel: 'google-ads', detail: camp };
    // "Facebook or Instagram" is what an old visit says when Meta's number alone told it: Facebook, as the visitors page says.
    if (/facebook|^fb$|^meta$/.test(s)) return { channel: 'facebook-ads', detail: camp };
    if (/instagram|^ig$/.test(s)) return { channel: 'instagram-ads', detail: camp };
    if (/youtube|^yt$/.test(s)) return { channel: 'youtube', detail: camp ? `${camp} (ad)` : 'An ad' };
    return { channel: 'other-ads', detail: camp ?? (s ? nice(s) : null) };
  }
  const project = name(PROJECTS, s) ?? (host ? name(PROJECTS, host) : undefined);
  if (project) return { channel: 'projects', detail: project };
  if (s === 'email' || s === 'mail') return { channel: 'mail', detail: camp };
  if (/instagram|^ig$/.test(s) || /(^|\.)instagram\.com$/.test(host)) return { channel: 'instagram', detail: camp ?? (s ? 'Link' : 'Profile or post') };
  if (/facebook|^fb$/.test(s) || /(^|\.)(facebook\.com|fb\.com|fb\.me)$/.test(host)) return { channel: 'facebook', detail: camp };
  if (c.click === 'fbclid') return { channel: 'facebook', detail: 'Facebook or Instagram, unclear which' };
  if (/youtube|^yt$/.test(s) || /(^|\.)(youtube\.com|youtu\.be)$/.test(host)) return { channel: 'youtube', detail: camp };
  if (s === 'google' || /(^|\.)google\.[a-z.]+$/.test(host)) return { channel: 'google', detail: camp ?? (s ? null : 'Search') };
  if (s) return { channel: 'sites', detail: name(SITES, s) ?? nice(s) };
  if (host && !/(^|\.)gerz\.dev$|^localhost$/.test(host)) return { channel: 'sites', detail: name(SITES, host) ?? host.slice(0, 60) };
  return { channel: 'direct', detail: null };
}

/**
 * A short code that a link to WhatsApp, a text or an email carries in its words (src/site/track.ts), so that a message can be linked to the visit it came from.
 * It is a piece of the visit's random number and says nothing else. Visits that early.js began start with "early".
 */
export const refOf = (visit: string) => visit.replace(/^early/, '').slice(0, 8).toUpperCase();
/** Finds the code in what somebody wrote: only as the link wrote it, so that no ordinary word after "ref" counts as one (server/channels.ts). */
export const REF = /\(ref ([A-Z2-7]{8})\)/;
