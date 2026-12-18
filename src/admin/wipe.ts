/**
 * What the admin keeps in this browser's storage, and what signing out takes away. A laptop that was shared keeps nothing of a client:
 * no reply that wasn't sent, no words that weren't saved, no notes from a call, nothing about who was open or read.
 * Kept: what says nothing about clients. The address used to sign in while its code is on its way (gerz.asked), that this browser is Alex's (gerz.me),
 * where the assistant panel and the calendar were (gerz.helper, gerz.cal), whether the assistant under the reply box is open (gerz.aside.open; a question half typed there, gerz.aside.<thread>, is about a client and goes), hidden hints (gerz.setup, gerz.push.nudge), and what the public site keeps for itself.
 * A new key that holds anything about a client belongs in CLIENT, and whatever writes it asks `closed()` first when it can run after an answer or when a page closes.
 */
const CLIENT = /^gerz\.((reply|desk|typed|jot|want|kind|read)(\.|$)|aside\.\d)/, SIGNED = /^gerz\.(ready|who|push\.device|push\.sent)$/;
const keys = (s: Storage) => Array.from({ length: s.length }, (_, i) => s.key(i)).filter((k): k is string => !!k);

/**
 * Signed out, until the next sign-in. What was still on its way then (a draft being written, a save as a page closes, a reply in another tab) writes nothing about clients back:
 * the 401 that ends it arrives only after this wipe, and another tab hears of the sign-out only after the keys are gone.
 */
let out = false;
export const closed = () => out;
export const reopen = () => { out = false; };

/** Takes every admin key about clients and about this sign-in out of localStorage and sessionStorage. The admin keeps nothing in IndexedDB or in a cache (admin-sw.js has no fetch handler). */
export function wipe() {
  out = true;
  for (const s of [localStorage, sessionStorage]) { try { for (const k of keys(s)) if (CLIENT.test(k) || SIGNED.test(k)) s.removeItem(k); } catch { /* blocked storage: there is nothing in it either */ } }
}

/** What only this device has: replies typed and not sent, and words the server has not taken yet (Newer.tsx typed, jot.ts). Signing out would take them away. */
export function unsent() {
  let drafts = 0, changes = 0;
  try {
    for (const k of keys(localStorage)) {
      const v = localStorage.getItem(k) ?? '';
      if (k.startsWith('gerz.reply.') && v.trim()) drafts++;
      else if (k.startsWith('gerz.typed.') && v !== 'null' && v !== '""') changes++;
      else if (k === 'gerz.jot') changes += Object.keys(JSON.parse(v || '{}')).length;
    }
  } catch { /* blocked storage: nothing waits in it */ }
  return { drafts, changes };
}
const many = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
/** "1 unsent draft on this device will be removed.", or nothing. */
export function lost({ drafts, changes }: ReturnType<typeof unsent>) {
  const what = [drafts && many(drafts, 'unsent draft'), changes && many(changes, 'unsaved change')].filter(Boolean).join(' and ');
  return what ? `${what} on this device will be removed.` : '';
}
