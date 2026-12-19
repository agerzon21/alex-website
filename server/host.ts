/**
 * Where this server runs, in one place. Vercel sets VERCEL. Cloady sets CLOADY_SVCID, and our own Node server (main.ts, also in Docker) sets GERZ_HOSTED.
 * On this Mac and in the tests none of them is set. Everything that answers differently on a real host asks here, so a new host can't make it fail silently.
 * On Vercel every answer is the same as before this file existed. No imports, so any file may use it while it loads.
 */
const env = (k: string) => (process.env[k] ?? '').trim();
export const onVercel = () => !!process.env.VERCEL;
/** A real host: a missing database must stop it, sign-in cookies are __Host- and Secure, and quiet answers take the long time. */
export const hosted = () => onVercel() || !!env('CLOADY_SVCID') || !!env('GERZ_HOSTED');
/** The real site for visitors. On Vercel its production deployment; elsewhere only with SITE_ENV=production, which we set ourselves (Cloady names no environment). */
export const production = () => (onVercel() ? process.env.VERCEL_ENV === 'production' : hosted() && env('SITE_ENV') === 'production');
/** Which release answers: Vercel's deployment, or RELEASE_ID set at build. */
export const release = () => env('VERCEL_DEPLOYMENT_ID') || env('RELEASE_ID');

/** The address of the connection itself, which main.ts writes into every request after taking out any that came with it. Never read on Vercel. */
export const PEER = 'x-gerz-peer';
/**
 * The caller's address, for limits and sign-in throttles (util.ts `who`). Never stored as such.
 * Vercel: x-real-ip, then the first x-forwarded-for, as always; Vercel sets both itself.
 * Elsewhere only the header named in TRUSTED_IP_HEADER, which the host's proxy sets and overwrites. In a list (x-forwarded-for) the proxy adds the address it saw at the end,
 * so the entry TRUSTED_IP_HOPS from the end counts (1, the last, by default) and whatever a visitor wrote in front of it never does.
 * Without that setting on a host: the connection's own address. That is the proxy's, so everybody shares one limit, but nobody can pretend to be somebody else.
 */
export function clientIp(req: Request): string {
  if (onVercel() || !hosted()) return (req.headers.get('x-real-ip') ?? req.headers.get('x-forwarded-for') ?? 'local').split(',')[0].trim();
  const peer = req.headers.get(PEER) || 'unknown', name = env('TRUSTED_IP_HEADER').toLowerCase();
  if (name === 'none' || !/^[a-z0-9-]{1,60}$/.test(name)) return peer; // none: on purpose, the connection's own address
  const list = (req.headers.get(name) ?? '').split(',').map((s) => s.trim()).filter(Boolean), hops = Math.min(10, Math.max(1, Number(env('TRUSTED_IP_HOPS')) || 1));
  return list[list.length - hops] ?? peer;
}
/**
 * Country and US state of a visitor, as the host guesses them (where.ts, stats.ts). Vercel and the tests: Vercel's headers.
 * Elsewhere only headers named in GEO_COUNTRY_HEADER and GEO_REGION_HEADER (none on Cloady yet), otherwise nothing: the pages then leave the words about a state out,
 * and the robot check doesn't mark ad clicks by place (checks.ts `robotOf` needs a country for that).
 */
export function geo(req: Request): { country: string | null; region: string | null } {
  const read = (n: string) => (n ? req.headers.get(n) : null);
  if (onVercel() || !hosted()) return { country: read('x-vercel-ip-country'), region: read('x-vercel-ip-country-region') };
  const c = env('GEO_COUNTRY_HEADER').toLowerCase(), r = env('GEO_REGION_HEADER').toLowerCase(), ok = (n: string) => (/^[a-z0-9-]{1,60}$/.test(n) ? n : '');
  return { country: read(ok(c)), region: read(ok(r)) };
}
