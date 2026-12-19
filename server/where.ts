import { stateOf } from '../src/shared/states.js';
import { geo } from './host.js';

/**
 * GET /api/where: the visitor's US state, as Vercel guesses it from the address, for a few words on the pages (src/site/where.ts). `{ "state": "Ohio" }`, or `{}`.
 * Nothing is stored or logged, and the answer may not be kept by any cache: it belongs to this one visitor.
 * Vercel adds both headers, but its docs don't promise to replace ones the client sent, so a client may send its own. That only changes the words on
 * their own page, since the answer is never stored or shared; the test servers send them to choose a state.
 */
export function where(req: Request): Response {
  const { country, region } = geo(req), state = stateOf(country, region); // Without such headers (a host other than Vercel, host.ts): {}, and the pages leave the words out.
  return new Response(JSON.stringify(state ? { state } : {}), { headers: { 'content-type': 'application/json', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' } });
}
