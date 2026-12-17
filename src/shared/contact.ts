/**
 * Every way to reach Alex, in one place. The site, the emails and the data for search engines all read it, and what has no value here shows up nowhere.
 * Two of them are ready and wait for their switch, which turns them on everywhere at once:
 * TEL for calls and texts gets its number once Alex has confirmed it, not before, because this code is public. INSTAGRAM_ON is on since December 17, 2026, when the first posts were there.
 */
const INSTAGRAM_ON: boolean = true;
export const EMAIL = 'alex@gerz.dev';
/** Calls and texts. With the country code, such as +15550100199. */
export const TEL: string = '';
/** With the country code, such as +15550100199. */
export const WHATSAPP: string = '';
/** The name of the account, without the @. */
export const INSTAGRAM = INSTAGRAM_ON ? 'gerz.dev' : '';

/** As people here write it: (555) 010-0199. */
export const TEL_SHOWN = TEL && `(${TEL.slice(2, 5)}) ${TEL.slice(5, 8)}-${TEL.slice(8)}`;
/** The beginning of a text, so nobody starts from an empty one. */
const HI = encodeURIComponent('Hi, I have an idea: ');

export type Way = 'call' | 'text' | 'whatsapp' | 'instagram' | 'mail' | 'form';
/** In the order people see. The form comes last, because a button leads to it everywhere. `?&body=` is the one way to write it that iPhones and Android both understand. */
export const WAYS = ([
  { way: 'call', name: 'Call', shown: TEL_SHOWN, href: TEL && `tel:${TEL}` },
  { way: 'text', name: 'Text', shown: TEL_SHOWN, href: TEL && `sms:${TEL}?&body=${HI}` },
  { way: 'whatsapp', name: 'WhatsApp', shown: 'Write there', href: WHATSAPP && `https://wa.me/${WHATSAPP.replace(/\D/g, '')}?text=${HI}` },
  { way: 'instagram', name: 'Instagram', shown: `@${INSTAGRAM}`, href: INSTAGRAM && `https://www.instagram.com/${INSTAGRAM}/` },
  { way: 'mail', name: 'Email', shown: EMAIL, href: `mailto:${EMAIL}` },
  { way: 'form', name: 'Your idea', shown: 'Write it down', href: '/#start' },
] satisfies { way: Way; name: string; shown: string; href: string }[]).filter((w) => w.href);
/** Somebody can be reached faster than by email. Then the small button in the header shows too. */
export const QUICK = !!(TEL || WHATSAPP);
