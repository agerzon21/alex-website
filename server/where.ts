import { stateOf } from '../src/shared/states.js';

/**
 * GET /api/where: the visitor's US state, as Vercel guesses it from the address, for a few words on the pages (src/site/where.ts). `{ "state": "Ohio" }`, or `{}`.
 * Nothing is stored or logged, and the answer may not be kept by any cache: it belongs to this one visitor.
 * Vercel sets both headers itself. Somebody who sends their own only changes the words on their own page; the test servers send them to choose a state.
 */
export function where(req: Request): Response {
  const state = stateOf(req.headers.get('x-vercel-ip-country'), req.headers.get('x-vercel-ip-country-region'));
  return new Response(JSON.stringify(state ? { state } : {}), { headers: { 'content-type': 'application/json', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' } });
}
