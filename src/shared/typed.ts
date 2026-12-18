/**
 * What somebody typed into the form as their phone number and email address: whether it can be one, and in which shape it is kept.
 * The page and the server both use it, so the page says exactly what the server would refuse.
 */

/** A US or Canadian number: area code and exchange never start with 0 or 1. */
const NANP = /^[2-9]\d{2}[2-9]\d{6}$/;

/**
 * A phone number in the one shape it is kept in, or an error in plain words. Empty stays empty: the phone is optional.
 * `phone` is what is stored and shown: (224) 822-6090 for the US and Canada, +447700900124 for anywhere else. It is the shape people here read and the admin,
 * the reminders and the drafts have always shown, and server/same.ts finds the same number in it either way. `dial` is the same number for tel: links, +12248226090.
 * Ten digits, or eleven with a 1 first, are a US number in any common way of writing it: (224) 822-6090, 224.822.6090, 1-224-822-6090.
 * Anything else needs a + (or 00) and the country code: 7 to 15 digits in all, as phone companies count them (E.164).
 */
export function phoneOf(typed: string): { phone: string; dial: string; error: string } {
  // A number copied from a contact card or a chat carries invisible direction marks and dashes that only look like "-". From abroad many write "(+44) 7700 900124"
  // or "+44 (0) 20 7946 0958": that (0) is only dialed inside the country, so it goes.
  const s = String(typed ?? '').replace(/[​-‏‪-‮⁠-⁩﻿]/g, '').replace(/[‐-―−﹘﹣－]/g, '-').trim()
      .replace(/^\(\s*\+\s*(\d{1,4})\s*\)/, '+$1 ').replace(/^((?:\+|00)\s*\d{1,4})[\s.-]*\(0\)/, '$1 '),
    no =(error: string) => ({ phone: '', dial: '', error }), us = (d: string) => ({ phone: `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`, dial: `+1${d}`, error: '' });
  if (!s) return no('');
  if (s.length > 40 || /[^\d\s().+\-/]/.test(s.replace(/\s*(?:ext\.?|x)\s*\d{1,6}$/i, ''))) return no('A phone number has only digits, spaces, dashes and ( ).');
  if (/\s*(?:ext\.?|x)\s*\d{1,6}$/i.test(s)) return no('Please leave out the extension, just the number.');
  if (/\+/.test(s.slice(1))) return no('Only one + please, at the very beginning.');
  const digits = s.replace(/\D/g, ''), abroad = s.startsWith('+') || (s.startsWith('00') && digits.length > 11);
  if (abroad) {
    const d = s.startsWith('+') ? digits : digits.slice(2);
    if (d.startsWith('1')) return NANP.test(d.slice(1)) ? us(d.slice(1)) : no("That isn't a US number. Check the area code and the number after +1.");
    if (d.length < 7 || d.length > 15 || d.startsWith('0')) return no('Check the number: after the + come the country code and the number, 7 to 15 digits in all.');
    return { phone: `+${d}`, dial: `+${d}`, error: '' };
  }
  const ten = digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits;
  if (ten.length < 10) return no('That is too short. Add the area code, like (215) 555-0142.');
  if (ten.length > 10) return no('For a number outside the US, start with + and the country code.');
  if (!NANP.test(ten)) return no("That isn't a US number. Check the area code, or start with + and the country code.");
  return us(ten);
}

/** The digits of a US number as far as they are typed: (570, (570) 555, (570) 555-0100. */
const usSoFar = (d: string) => (d.length <= 3 ? `(${d}` : d.length <= 6 ? `(${d.slice(0, 3)}) ${d.slice(3)}` : `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`);
/**
 * The phone field while somebody types (Alex, December 18, 2026: only phone numbers, in the right shape). `prev` is what stood there before.
 * Letters and other signs don't get in: `refused` says one was typed, for a short hint. A US number takes its shape as it grows, (570) 555-0100, also with +1 or 1 first.
 * With a + (or 00) the digits stay together after it, 15 at most. More than ten digits without a + stay as typed, so phoneOf can ask for the +.
 * Deleting a sign of the shape, such as ")" or "-", takes the digit before it too, so Backspace never gets stuck. What iPhone fills in arrives at once and takes the same shape.
 */
export function phoneTyping(next: string, prev = ''): { value: string; refused: boolean } {
  const s = String(next ?? '').replace(/[​-‏‪-‮⁠-⁩﻿]/g, '').replace(/[‐-―−﹘﹣－]/g, '-').slice(0, 40);
  const refused = /[^\d\s().+\-/]/.test(s), plus = /^\s*\(?\s*\+/.test(s), was = String(prev ?? '');
  let d = s.replace(/\D/g, '');
  if (d && d === was.replace(/\D/g, '') && s.replace(/[^\d\s().+\-/]/g, '').length < was.length && plus === /^\s*\(?\s*\+/.test(was)) d = d.slice(0, -1);
  if (!d) return { value: plus ? '+' : '', refused };
  if (plus) return { value: d.startsWith('1') && d.length > 1 ? `+1 ${usSoFar(d.slice(1, 11))}` : `+${d.slice(0, 15)}`, refused };
  if (d.startsWith('00')) return { value: d.slice(0, 17), refused };
  if (d === '1') return { value: '1', refused };
  if (d.startsWith('1') && d.length > 1 && d.length <= 11) return { value: `1 ${usSoFar(d.slice(1))}`, refused };
  return { value: d.length <= 10 ? usSoFar(d) : d.slice(0, 17), refused };
}

/** A number as people here read it: (224) 822-6090 for the US, +447700900124 for anywhere else, also when it was kept as +12248226090. What isn't a number stays as it was typed. */
export const shownPhone = (typed: string | null | undefined): string => { const s = String(typed ?? '').trim(); return phoneOf(s).phone || s; };

/** One label of a domain: letters, digits and dashes, not at either end. */
const LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;
/** The part before the @, as mail servers really accept it. Dots, but not two in a row, and not at either end. No look-behind: iPhones before iOS 16.4 stop at it. */
const USER = /^(?!\.)(?!.*\.\.)(?!.*\.$)[a-z0-9!#$%&'*+/=?^_`{|}~.-]{1,64}$/i;

/** What is wrong with an email address, in plain words, or '' when it can be one. */
export function emailProblem(typed: string): string {
  const s = typed.trim();
  if (!s) return 'Please add your email, so you get an answer.';
  if (/\s/.test(s)) return 'An email address has no spaces.';
  const at = s.split('@');
  if (at.length < 2) return 'An email address needs an @, like name@gmail.com.';
  if (at.length > 2) return 'An email address has only one @.';
  const [user, host] = at;
  if (!user) return 'Something is missing before the @.';
  if (!host) return 'Something is missing after the @, like gmail.com.';
  if (s.length > 254 || !USER.test(user)) return "The part before the @ doesn't look right. Check it once more.";
  const labels = host.split('.');
  if (labels.length < 2) return 'Check the part after the @. It ends with something like .com.';
  if (!labels.every((l) => LABEL.test(l))) return "The part after the @ doesn't look right. Check it once more.";
  if (!/^(?:[a-z]{2,24}|xn--[a-z0-9-]{1,59})$/i.test(labels.at(-1)!)) return 'Check the ending after the last dot, like .com.';
  return '';
}

/** The mail services most people here use. A domain close to one of these is most likely a typo. */
const COMMON = ['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'icloud.com', 'aol.com', 'live.com', 'msn.com', 'me.com', 'mac.com', 'comcast.net', 'att.net', 'verizon.net', 'sbcglobal.net', 'protonmail.com', 'proton.me', 'ymail.com', 'googlemail.com', 'yahoo.ca', 'hotmail.ca'];
/** Real services whose names are close to one above. */
const KNOWN = ['mail.com', 'gmx.com', 'gmx.net', 'zoho.com', 'fastmail.com', 'hey.com', 'pm.me', 'live.ca', 'aim.com', 'yandex.com', 'qq.com', 'mail.ru'];
/** Endings that are a slip of the finger on ".com". */
const SLIPS: Record<string, string> = { con: 'com', cmo: 'com', ocm: 'com', vom: 'com', xom: 'com', comm: 'com', coom: 'com', cpm: 'com', clm: 'com', om: 'com', nte: 'net', ent: 'net', nett: 'net' };
/** How many letters to change, add, remove or swap to get from one word to the other. */
function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)] as number[]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
/** The address they most likely meant, such as name@gmail.com for name@gmial.com, or ''. Only a hint: the address as typed may be right. */
export function emailGuess(typed: string): string {
  const s = typed.trim().toLowerCase(), i = s.lastIndexOf('@');
  if (i < 1 || s.length > 254) return '';
  const user = s.slice(0, i), host = s.slice(i + 1);
  if (!host || COMMON.includes(host) || KNOWN.includes(host)) return '';
  if (!host.includes('.') && COMMON.includes(`${host}.com`)) return `${user}@${host}.com`;
  let best = '', far = Infinity;
  for (const c of COMMON) { const n = distance(host, c); if (n < far) { far = n; best = c; } }
  if (best && far <= (best.length > 8 ? 2 : 1)) return `${user}@${best}`;
  const end = host.match(/\.([a-z]+)$/)?.[1];
  if (end && SLIPS[end]) return `${user}@${host.slice(0, -end.length)}${SLIPS[end]}`;
  return '';
}
