/**
 * Every way to reach Alex, in one place. The site, the emails and the data for search engines all read it, and what has no value here shows up nowhere.
 * WHATSAPP and TEL are one number since December 17, 2026: Alex's Google Voice number, on WhatsApp and for calls (Alex said yes to showing it, ALEX-WORDS 119). INSTAGRAM_ON is on since December 17, 2026, when the first posts were there.
 */
const INSTAGRAM_ON: boolean = true;
export const EMAIL = 'alex@gerz.dev';
/** WhatsApp. With the country code, such as +15550100199. */
export const WHATSAPP: string = '+15704453516';
/** Calls, on the same number as WhatsApp: its card gets a second button to call. */
export const TEL: string = '+15704453516';
/** The name of the account, without the @. */
export const INSTAGRAM = INSTAGRAM_ON ? 'gerz.dev' : '';
/** The gerz.dev company page on LinkedIn: only what follows linkedin.com/company/, such as gerz-dev. Never Alex's own profile. */
export const LINKEDIN: string = 'gerz-dev';

/** Where people leave a review, in the footer. Empty: the line is not there. Stars and a count come only once there are reviews (Reviews.tsx). */
export const TRUSTPILOT_REVIEW: string = 'https://www.trustpilot.com/evaluate/gerz.dev';
/** Google's "write a review" address of the Business Profile, such as https://g.page/r/.../review. */
export const GOOGLE_REVIEW: string = '';

/** As people here write it: (555) 010-0199. */
export const TEL_SHOWN = TEL && `(${TEL.slice(2, 5)}) ${TEL.slice(5, 8)}-${TEL.slice(8)}`;
/** The beginning of a message, so nobody starts from an empty one. */
const HI = encodeURIComponent('Hi, I have an idea: ');

export type Way = 'whatsapp' | 'instagram' | 'mail' | 'linkedin' | 'form' | 'call';
/** The order people see. Move 'whatsapp' to change where it stands. The form comes last, because a button leads to it everywhere. */
export const ORDER: Way[] = ['instagram', 'mail', 'whatsapp', 'linkedin', 'form'];
export const WAY: Record<Way, { name: string; shown: string; href: string }> = {
  whatsapp: { name: 'WhatsApp', shown: TEL === WHATSAPP ? TEL_SHOWN : 'Write there', href: WHATSAPP && `https://wa.me/${WHATSAPP.replace(/\D/g, '')}?text=${HI}` },
  instagram: { name: 'Instagram', shown: `@${INSTAGRAM}`, href: INSTAGRAM && `https://www.instagram.com/${INSTAGRAM}/` },
  mail: { name: 'Email', shown: EMAIL, href: `mailto:${EMAIL}` },
  linkedin: { name: 'LinkedIn', shown: 'gerz.dev', href: LINKEDIN && `https://www.linkedin.com/company/${LINKEDIN}/` },
  form: { name: 'Your idea', shown: 'Write it down', href: '/#start' },
  /** Not in ORDER: the second button of the WhatsApp card, and beside it under the short form for ads. */
  call: { name: 'Call', shown: TEL_SHOWN, href: TEL && `tel:${TEL}` },
};
/** Somebody can be reached faster than by email. Then the small button in the header shows too. */
export const QUICK = !!WHATSAPP;
