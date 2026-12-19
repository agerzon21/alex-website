/**
 * What the admin keeps in this browser's storage, and what signing out takes away. A laptop that was shared keeps nothing of a client:
 * no reply that wasn't sent, no words that weren't saved, no notes from a call, nothing about who was open or read.
 * A sign-in that ended by itself is different (wipe(true)): the session ran out, or "Sign out everywhere" on another device. On Alex's own browser what only this device has (replies typed and not sent, words not saved yet) stays until the next sign-in,
 * and the sign-in screen says so. Another address signing in next takes it away (signedIn). Sign out here, or everywhere from here, always takes everything.
 * Kept words last 7 days (KEPT_DAYS): a page of the admin that opens later takes them away first (expire). And when the next sign-in hears from the server that Sign out everywhere was pressed after they were kept,
 * they go before anything is brought back. The server tells that only a browser that just signed in with a code, so a stranger never learns it; until then the 7 days hold.
 * Kept: what says nothing about clients. The address used to sign in while its code is on its way (gerz.asked), that this browser is Alex's (gerz.me),
 * where the assistant panel and the calendar were (gerz.helper, gerz.cal), whether the assistant under the reply box is open (gerz.aside.open; a question half typed there, gerz.aside.<thread>, is about a client and goes), hidden hints (gerz.setup, gerz.push.nudge), and what the public site keeps for itself.
 * A new key that holds anything about a client belongs in CLIENT, and whatever writes it asks `closed()` first when it can run after an answer or when a page closes.
 */
const CLIENT = /^gerz\.((reply|desk|typed|jot|want|kind|read)(\.|$)|aside\.\d)/, SIGNED = /^gerz\.(ready|who|push\.device|push\.sent)$/;
const keys = (s: Storage) => Array.from({ length: s.length }, (_, i) => s.key(i)).filter((k): k is string => !!k);
/** What stays when a sign-in ended by itself, and the key that says it did: {"who": the address that was signed in (gerz.who), "at": when they were kept, by this device's clock}. */
const UNSENT = /^gerz\.(reply\.\d|typed\.|jot$)/, ENDED = 'gerz.ended', KEPT_DAYS = 7;
type Kept = { who: string; at: number };
const keptOf = (v: string | null): Kept | null => { if (v === null) return null; try { const k = JSON.parse(v); return { who: typeof k?.who === 'string' ? k.who : '', at: Number(k?.at) }; } catch { return { who: '', at: NaN }; } };

/**
 * Signed out, until the next sign-in. What was still on its way then (a draft being written, a save as a page closes, a reply in another tab) writes nothing about clients back:
 * the 401 that ends it arrives only after this wipe, and another tab hears of the sign-out only after the keys are gone.
 */
let out = false;
export const closed = () => out;
export const reopen = () => { out = false; };

/**
 * Takes every admin key about clients and about this sign-in out of localStorage and sessionStorage. The admin keeps nothing in IndexedDB or in a cache (admin-sw.js has no fetch handler).
 * `ended`: nobody pressed Sign out here (a 401, or another tab learned of one). Then, on this browser of Alex's (gerz.me) and only when it was signed in, unsent words stay in localStorage.
 * ENDED is written before gerz.ready goes, so another tab that hears of it keeps them too.
 */
export function wipe(ended = false) {
  out = true;
  let keep = false;
  try {
    keep = ended && localStorage.getItem('gerz.me') === '1' && (localStorage.getItem('gerz.ready') !== null || localStorage.getItem(ENDED) !== null);
    if (keep && localStorage.getItem(ENDED) === null) localStorage.setItem(ENDED, JSON.stringify({ who: localStorage.getItem('gerz.who') ?? '', at: Date.now() } satisfies Kept));
  } catch { /* blocked storage: nothing to keep */ }
  for (const s of [localStorage, sessionStorage]) { try { for (const k of keys(s)) if ((CLIENT.test(k) && !(keep && s === localStorage && UNSENT.test(k))) || SIGNED.test(k) || (!keep && k === ENDED)) s.removeItem(k); } catch { /* blocked storage: there is nothing in it either */ } }
}
/** The sign-in ended by itself, and the sign-in screen says so. */
export function ended() { try { return localStorage.getItem(ENDED) !== null; } catch { return false; } }
/**
 * Kept words that are too old go, with the key that kept them: after KEPT_DAYS, or when Sign out everywhere was pressed after they were kept (`pressed`, by this device's clock).
 * A time that can't be read counts as too old. Says whether they went.
 */
export function expire(pressed?: number) {
  try {
    const k = keptOf(localStorage.getItem(ENDED)); if (!k) return false;
    if (Number.isFinite(k.at) && Date.now() - k.at < KEPT_DAYS * 86_400_000 && !(pressed !== undefined && pressed > k.at)) return false;
    for (const key of keys(localStorage)) if (CLIENT.test(key)) localStorage.removeItem(key);
    localStorage.removeItem(ENDED);
    return true;
  } catch { return false; /* blocked storage: nothing was kept */ }
}
// Every page of the admin looks first, before anything reads what was kept (jot.ts imports this file for that).
expire();
/**
 * Signed in again. The same address finds its unsent words where they were. Another one (or one that can't be told) finds nothing of them: they go first.
 * So do words kept 7 days ago or longer, and words kept before Sign out everywhere was pressed: the sign-in's answer says when that was (`everywhere_at`), and `now` by the server's clock, so a device whose clock is off still compares right.
 * Says whether they went.
 */
export function signedIn(email: string, answer?: { everywhere_at?: string | null; now?: string }) {
  let gone = false;
  try {
    const pressed = Date.parse(answer?.everywhere_at ?? ''), now = Date.parse(answer?.now ?? '');
    if (expire(Number.isFinite(pressed) ? pressed - (Number.isFinite(now) ? now - Date.now() : 0) : undefined)) return true;
    const was = keptOf(localStorage.getItem(ENDED)); if (!was) return false;
    if (!was.who || was.who !== email.trim().toLowerCase()) { gone = true; for (const k of keys(localStorage)) if (CLIENT.test(k)) localStorage.removeItem(k); }
    localStorage.removeItem(ENDED);
  } catch { /* blocked storage: nothing was kept */ }
  return gone;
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
