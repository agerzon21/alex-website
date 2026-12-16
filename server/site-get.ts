import { Resolver } from 'node:dns/promises';
import { request } from 'node:https';
import { BlockList, isIPv4 } from 'node:net';
import type { TLSSocket } from 'node:tls';

/**
 * Opens a web address that somebody else controls, for care.ts. Only https on its usual port, only to public addresses: the name is looked up first, every answer is checked,
 * and the connection goes to exactly that answer, so a name that changes its mind in between leads nowhere. The same goes for every redirect. Time, size and redirects are limited.
 */
export type Why = /** Not a place we go to. */ 'closed' | /** The name leads nowhere. */ 'name' | /** The certificate is wrong. */ 'cert' | 'silent' | /** Ends at an address without https. */ 'plain' | /** Too many redirects. */ 'loop';
export class Shut extends Error { constructor(public why: Why, /** How many redirects it was away. */ public hop = 0) { super(why); } }
export interface Page { status: number; headers: Record<string, string | string[] | undefined>; body: string; /** There was more than we read. */ cut: boolean; url: URL; /** Until the answer began, redirects included. */ ms: number; cert: { from: number; until: number } | null; /** On the way, it sent us to an address without https. We asked for the same one with https instead. */ plain: boolean }

const inner = new BlockList();
for (const [net, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3]] as [string, number][]) inner.addSubnet(net, bits);
export const isPublic = (ip: string) => isIPv4(ip) && !inner.check(ip);
/** Vercel reaches only IPv4, so only that is asked for. Not getaddrinfo: it does four at a time and can't be told to hurry. */
export const wire = { find: (host: string): Promise<string[]> => new Resolver({ timeout: 2500, tries: 2 }).resolve4(host), open: isPublic, port: 443, ca: undefined as string | undefined }; // Changed only by the tests.

const BAD_CERT = /^(CERT_|ERR_TLS_|ERR_SSL_|DEPTH_ZERO|SELF_SIGNED|UNABLE_TO_|HOSTNAME_MISMATCH|EPROTO)/;
/** An https address with a real name, without a port or a sign-in. */
export function publicUrl(s: string | URL, base?: URL): URL | null {
  let u: URL; try { u = new URL(s, base); } catch { return null; }
  return u.protocol === 'https:' && !u.port && !u.username && !u.password && /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z][a-z0-9-]*\.?$/.test(u.hostname) && !/\.(local|localhost|internal|lan|home|arpa|onion)\.?$/.test(u.hostname) ? u : null;
}
function ask(u: URL, ip: string, o: { left: number; max: number; accept: string }): Promise<Omit<Page, 'ms' | 'url' | 'plain'> & { at: number }> {
  return new Promise((ok, no) => {
    const r = request({ host: ip, port: wire.port, servername: u.hostname.replace(/\.$/, ''), path: u.pathname + u.search, agent: false, ca: wire.ca, maxHeaderSize: 32_768, headers: { host: u.host, 'user-agent': 'Mozilla/5.0 (compatible; site-check/1.0)', accept: o.accept, 'accept-encoding': 'identity' } }, (res) => {
      const at = Date.now(), c = (res.socket as TLSSocket).getPeerCertificate(), from = Date.parse(c?.valid_from), until = Date.parse(c?.valid_to), parts: Buffer[] = []; let size = 0;
      const end = (cut: boolean) => { clearTimeout(stop); ok({ at, status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(parts).subarray(0, o.max).toString('utf8'), cut, cert: Number.isFinite(from) && Number.isFinite(until) ? { from, until } : null }); r.destroy(); };
      if ([301, 302, 303, 307, 308].includes(res.statusCode ?? 0)) return end(false);
      res.on('data', (b: Buffer) => { parts.push(b); if ((size += b.length) >= o.max) end(true); });
      res.on('end', () => end(false)); res.on('error', fail); res.on('aborted', () => fail(new Error('aborted')));
    });
    const fail = (e: Error & { code?: string }) => { clearTimeout(stop); r.destroy(); no(new Shut(BAD_CERT.test(e.code ?? '') ? 'cert' : 'silent')); }, stop = setTimeout(() => fail(new Error('time')), o.left);
    r.on('error', fail); r.end();
  });
}
/** `turn` picks another of the site's addresses on each try. */
export async function siteGet(address: string, { ms = 8000, max = 800_000, accept = 'text/html,*/*;q=0.5', turn = 0 } = {}): Promise<Page> {
  const start = Date.now(), left = () => ms - (Date.now() - start); let u = publicUrl(address), cert: Page['cert'] = null, plain = false;
  if (!u) throw new Shut('closed');
  const shut = (why: Why, hop: number) => new Shut(plain ? 'plain' : why, hop);
  for (let hop = 0; hop <= 5; hop++) {
    let ips: string[], late: ReturnType<typeof setTimeout> | undefined;
    try { ips = await Promise.race([wire.find(u.hostname), new Promise<never>((_, no) => { late = setTimeout(() => no(new Error('time')), Math.max(1, left())); })]); }
    catch (e) { throw shut(/^(ENOTFOUND|ENODATA)$/.test((e as { code?: string }).code ?? '') ? 'name' : 'silent', hop); } finally { clearTimeout(late); }
    if (!ips.length) throw shut('name', hop);
    if (!ips.every(wire.open)) throw shut('closed', hop);
    if (left() <= 0) throw shut('silent', hop);
    const { at, ...p }: Awaited<ReturnType<typeof ask>> = await ask(u, ips[turn % ips.length], { left: left(), max, accept }).catch((e) => { throw shut(e instanceof Shut ? e.why : 'silent', hop); });
    if (p.cert && (!cert || p.cert.until < cert.until)) cert = p.cert;
    const to: string | undefined = [301, 302, 303, 307, 308].includes(p.status) ? (p.headers.location as string | undefined) : undefined;
    if (!to) return { ...p, cert, plain, url: u, ms: at - start };
    let next: URL | null; try { next = new URL(to, u); } catch { next = null; }
    if (next?.protocol === 'http:') { plain = true; next = new URL(next.href.replace(/^http:/, 'https:')); if (next.port === '80') next.port = ''; }
    u = next && publicUrl(next); if (!u) throw shut('closed', hop + 1);
  }
  throw shut('loop', 5);
}
