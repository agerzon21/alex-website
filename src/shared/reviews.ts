/**
 * Client reviews (server/reviews.ts): the rules that the server, the admin and the build all read.
 * What can ever be public: the shown name, the stars, the words and the month. Never an email, a last name or anything else about the client.
 */
export const REVIEW_MOST = 1000;
/** Google bans these on a page an ad leads to, and one click further (check-pages.mjs, NEVER). /reviews is one click from /prices. */
export const NOT_NEAR_ADS = /well[\s_-]*inhaled|grumpy|shiba?\b|vap(?:e|es|ing)\b|e-?cig|nicotine|crypto/i;
export interface ShownReview { name: string; stars: number; text: string; /** 'YYYY-MM' */ month: string }

const words = (s: string | null | undefined) => (s ?? '').normalize('NFC').split(/[^\p{L}\p{M}'’-]+/u).filter(Boolean);
/** "Dana, Reyes Bakery": the first name and the business, which is what the client says yes to. */
export function nameFor(name: string | null | undefined, company: string | null | undefined): string {
  const first = words(name)[0] ?? '', firm = (company ?? '').trim().replace(/\s+/g, ' ').slice(0, 60);
  return [first, firm].filter(Boolean).join(', ').slice(0, 80);
}
/** Why a name can't be shown, or '' when it can. Their last name may stand only where it is part of the business's own name. */
export function nameProblem(shown: string, who: { name?: string | null; email?: string | null; company?: string | null }): string {
  const s = shown.trim();
  if (!s) return '';
  if (s.length > 80) return 'Keep it short: a first name and the business.';
  if (/[@<>{}\\]|https?:|www\.|\.(com|net|org|dev|io)\b/i.test(s)) return 'No email address or link in the name.';
  if (/\d[\d\s().-]{5,}/.test(s)) return 'No phone number in the name.';
  if (who.email && s.toLowerCase().includes(who.email.toLowerCase())) return 'That is their email address.';
  // The business's name is left out only where it stands as whole words: a business called "Rey" doesn't let "Reyes" through.
  const low = (x: string | null | undefined) => words(x).map((w) => w.toLowerCase()), all = low(s), firm = low(who.company), rest: string[] = [];
  for (let i = 0; i < all.length; ) { if (firm.length && firm.every((w, j) => all[i + j] === w)) i += firm.length; else rest.push(all[i++]); }
  const last = low(who.name).slice(1).filter((w) => w.length > 1), found = last.find((w) => rest.includes(w));
  return found ? `Only their first name can show, not "${found.charAt(0).toUpperCase()}${found.slice(1)}".` : '';
}
/** Words that name a price or the monthly care: the public site shows only project prices (Alex, December 18), so the admin warns before Approve. Approving stays possible. */
export const NAMES_PRICE = /\$|\bdollars?\b|\bbucks\b|\bUSD\b|\bper\s+month\b|\bmonthly\b|\/\s?mo(nth)?\b|\bcare[\s-]+plans?\b/i;
export const namesPrice = (text: string | null | undefined) => NAMES_PRICE.test((text ?? '').normalize('NFKC'));
/** Whether a review may go on the public site at all, whoever approved it. */
export const showable = (r: { name: string; text: string; stars: number }) => !!r.name.trim() && Number.isInteger(r.stars) && r.stars >= 1 && r.stars <= 5 && !!r.text.trim() && r.text.length <= REVIEW_MOST && !NOT_NEAR_ADS.test(`${r.name} ${r.text}`);
/** Only the addresses Google gives for writing a review. */
export function googleLink(v: string | null | undefined): string | null {
  try { const u = new URL((v ?? '').trim()); return u.protocol === 'https:' && !u.username && !u.password && !u.port && /(^|\.)(g\.page|goo\.gl|google\.[a-z]{2,3}(\.[a-z]{2})?)$/.test(u.hostname) ? u.href : null; } catch { return null; }
}
