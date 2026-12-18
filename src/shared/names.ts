/** Addresses that belong to a business, not a person: then its name is the part after the @. */
const SHARED = /^(info|hello|hi|hey|contact|office|admin|mail|email|sales|team|support|help|bookings?|orders?|enquiries|inquiries|service|reception|studio|shop|store|owner|manager|frontdesk)$/;
/** Starts of an address that are no first name either: dr.smith@…, the.bakery@…, noreply@…. */
const NOT_A_NAME = /^(no|noreply|donotreply|do|not|the|my|our|your|mr|mrs|ms|miss|dr|web|www|it|hr|billing|accounts?|marketing|jobs|careers|news|newsletter|postmaster|webmaster|test|user|me|you|us|we|official|real|best|biz|company|business|online|home)$/;

const VOWEL = /[aeiouyàáâäãåèéêëìíîïòóôöõùúûüýÿ]/;

/** Somebody without a name, as from the short form in an ad: the start of their address as words, so dana.whitfield@… is Dana Whitfield. [all, first] */
export const nameOf = (email?: string | null): [string, string] => {
  const [box = '', host = ''] = String(email ?? '').toLowerCase().split('@'), own = box.split('+')[0], shared = SHARED.test(own);
  const words = (shared ? host.split('.')[0] : own).split(/[._-]+/).map((w) => w.replace(/\d+$/, '')).filter(Boolean);
  if (!words.length || words.some((w) => !/^\p{L}+$/u.test(w))) return [own, own];
  const all = words.map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
  return [all, shared ? all : all.split(' ')[0]];
};

/**
 * A first name read from the address, for an assistant that greets: dana.whitfield@… gives Dana.
 * Empty for an address of a business (info@, hello@…), for one letter (j.smith@…), for digits inside (dw1984x@…) and for what reads like a random string.
 * Only a guess: whoever uses it says so. It never makes up a name that isn't in the address.
 */
export const firstGuess = (email?: string | null): string => {
  const own = String(email ?? '').toLowerCase().split('@')[0].split('+')[0];
  if (!own || SHARED.test(own)) return '';
  const words = own.split(/[._-]+/).map((w) => w.replace(/\d+$/, '')).filter(Boolean), w = words[0] ?? '';
  const word = words.length > 0 && words.length <= 3 && words.every((x) => /^\p{L}+$/u.test(x)) && w.length >= 2 && w.length <= 14;
  // A name has a vowel and a consonant, and no five letters in a row without a vowel: "aa", "xkcdq" or "zxcvb" are no names.
  if (!word || SHARED.test(w) || NOT_A_NAME.test(w) || !VOWEL.test(w) || !/[^aeiouyàáâäãåèéêëìíîïòóôöõùúûüýÿ]/.test(w) || /[^aeiouyàáâäãåèéêëìíîïòóôöõùúûüýÿ]{5}/.test(w)) return '';
  return w[0].toUpperCase() + w.slice(1);
};
