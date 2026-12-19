import { Fail } from './util.js';
import { hosted } from './host.js';

/**
 * Work that nobody should wait for. Vercel stops a function once it has answered, unless it is told about such work: that is waitUntil,
 * which keeps it running after the answer, up to the function's own limit (60 seconds, api/index.ts). These lines do what @vercel/functions does.
 * Should it ever be missing, the answer waits for `patience` milliseconds instead, and the rest may be lost.
 */
export async function later(work: Promise<unknown>, patience = 0): Promise<void> {
  const safe = work.catch((e) => { console.error('in the background:', e?.message ?? e); }), here = (globalThis as any)[Symbol.for('@vercel/request-context')]?.get?.();
  if (typeof here?.waitUntil === 'function') here.waitUntil(safe);
  else if (process.env.VERCEL && patience) await Promise.race([safe, new Promise((ok) => setTimeout(ok, patience))]);
}
/** Sends a code. A browser that was signed in before already knows that it belongs to somebody, so it hears the truth when the email can't go out. */
export async function codeOut(known: boolean, send: () => Promise<unknown>) {
  if (!known) { await quietly(send); return; }
  await send().catch((e) => { console.error('code not sent:', e?.message); throw new Fail(502, "We couldn't send the code. Email isn't working right now. Try again in a few minutes."); });
}
/** For answers that must not give away, by their words or their speed, whether anything happened. */
export const quietly = (work: () => Promise<unknown>) => Promise.all([later(Promise.resolve().then(work), 1200), new Promise((ok) => setTimeout(ok, hosted() ? 1200 : 150))]); // On every real host (host.ts), or the time of the answer tells whether an address has an account.
