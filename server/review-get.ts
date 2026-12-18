import { Resolver } from 'node:dns/promises';
import { request as plainRequest, type IncomingMessage } from 'node:http';
import { request as tlsRequest } from 'node:https';
import { BlockList, isIP } from 'node:net';
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib';

/**
 * Opens a web address that a stranger typed into gerz.dev/review, for review.ts. Nothing here runs or shows what comes back: it is only read as text.
 * - Only http and https, on their usual ports, without a name and password in the address, and only names, never a number such as 127.0.0.1.
 * - The name is looked up here, every answer (IPv4 and IPv6) has to be a public address, and the connection goes to exactly that address, so a name that answers
 *   differently a moment later (DNS rebinding) leads nowhere. The same again after every redirect, and there are at most three.
 * - 8 seconds for all of it, at most 2 MB (also after unpacking), and for the page itself only HTML.
 */
export type Why = /** Not an address we open. */ 'address' | /** It leads into a private network. */ 'private' | /** The name doesn't exist. */ 'name' | /** No answer in time, or the connection broke. */ 'silent'
  | /** The https certificate is wrong. */ 'cert' | /** More than three redirects. */ 'loop' | /** Not a web page. */ 'kind';
export class Refused extends Error { constructor(public why: Why) { super(why); } }

const v4 = new BlockList(), v6 = new BlockList(), global6 = new BlockList();
// This network, private, carrier-grade NAT, loopback, link-local (cloud metadata at 169.254.169.254), IETF, documentation, 6to4 relay, benchmarking, multicast, reserved and broadcast.
for (const [net, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3]] as [string, number][]) v4.addSubnet(net, bits, 'ipv4');
// IPv6: only global unicast (2000::/3). That leaves out loopback, unspecified, IPv4-mapped (::ffff:127.0.0.1), NAT64, ULA (fc00::/7, also AWS's fd00:ec2::254), link-local and multicast.
// Within it: Teredo and the other IETF parts, documentation, and 6to4, which can carry any IPv4 address.
global6.addSubnet('2000::', 3, 'ipv6');
for (const [net, bits] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]] as [string, number][]) v6.addSubnet(net, bits, 'ipv6');
/** An address anybody on the internet can reach, and nothing inside ours or a cloud's network. */
export function publicIp(ip: string): boolean {
  const kind = isIP(ip);
  return kind === 4 ? !v4.check(ip, 'ipv4') : kind === 6 ? global6.check(ip, 'ipv6') && !v6.check(ip, 'ipv6') : false;
}
/** Names that only mean something inside somebody's own network. They never get looked up. */
const INSIDE = /(^|\.)(localhost|local|localdomain|internal|intranet|lan|home|corp|arpa|onion|invalid)\.?$/;
const NAME = /^(?=.{4,253}$)([a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,24}|xn--[a-z0-9-]{1,59})\.?$/;
/** An address we may open, or null. It is checked again after every redirect. */
export function openable(s: string | URL, base?: URL): URL | null {
  let u: URL; try { u = new URL(s, base); } catch { return null; }
  if (!/^https?:$/.test(u.protocol) || u.username || u.password || u.port || isIP(u.hostname.replace(/^\[|\]$/g, '')) || !NAME.test(u.hostname) || INSIDE.test(u.hostname) || u.href.length > 2000) return null;
  u.hash = '';
  return u;
}

async function lookup(host: string): Promise<string[]> {
  const r = new Resolver({ timeout: 2500, tries: 2 }), [a, b] = await Promise.allSettled([r.resolve4(host), r.resolve6(host)]);
  const all = [...(a.status === 'fulfilled' ? a.value : []), ...(b.status === 'fulfilled' ? b.value : [])];
  if (!all.length) { const e = a.status === 'rejected' ? a.reason : b.status === 'rejected' ? b.reason : null; throw Object.assign(new Error('no address'), { code: e?.code ?? 'ENODATA' }); }
  return all;
}
/**
 * How names are looked up and which addresses count as open. The tests change these, never the server: docs/redesign/tests/platform/test.ts can't import this file
 * (a branch without it would stop the whole suite), so it finds this object under the name below. `open` hears the name too, so a test can let exactly one name reach its own little server.
 */
export const wire = { find: lookup, open: (ip: string, _host: string) => publicIp(ip), port: { 'http:': 80, 'https:': 443 } as Record<string, number>, ca: undefined as string | undefined };
(globalThis as Record<symbol, unknown>)[Symbol.for('gerz.review.wire')] = wire;

/** Looks the name up and checks every answer. Gives the address to connect to: IPv4 first, which is what the host reaches best. */
export async function vet(u: URL, ms = 3000): Promise<string> {
  const host = u.hostname.replace(/\.$/, '');
  let ips: string[], late: ReturnType<typeof setTimeout> | undefined;
  try { ips = await Promise.race([wire.find(host), new Promise<never>((_, no) => { late = setTimeout(() => no(new Error('time')), Math.max(1, ms)); })]); }
  catch (e) { throw new Refused(/^(ENOTFOUND|ENODATA|ESERVFAIL|EREFUSED)$/.test((e as { code?: string }).code ?? '') ? 'name' : 'silent'); }
  finally { clearTimeout(late); }
  if (!Array.isArray(ips) || !ips.length) throw new Refused('name');
  if (!ips.every((ip) => typeof ip === 'string' && isIP(ip) && wire.open(ip, host))) throw new Refused('private');
  return ips.find((ip) => isIP(ip) === 4) ?? ips[0];
}

export interface Got {
  url: URL; status: number; headers: Record<string, string | string[] | undefined>; body: string; /** Bytes of the page after unpacking, and as they came over the wire. */ bytes: number; wire: number;
  /** There was more than we read. */ cut: boolean; /** From the start until the answer began, redirects included. */ ms: number; /** Every address on the way, the first one included. */ hops: string[];
}
const MOVED = [301, 302, 303, 307, 308];
const HTML = /^\s*(text\/html|application\/xhtml\+xml)\b/i;
interface Ask { method: 'GET' | 'HEAD'; max: number; keep: boolean; html: boolean; left: number }
function ask(u: URL, ip: string, o: Ask): Promise<Omit<Got, 'url' | 'ms' | 'hops'> & { at: number; to?: string }> {
  return new Promise((ok, no) => {
    const tls = u.protocol === 'https:', host = u.hostname.replace(/\.$/, '');
    let done = false;
    const fail = (e: Error & { code?: string }) => { if (done) return; done = true; clearTimeout(stop); r.destroy(); no(e instanceof Refused ? e : new Refused(/^(CERT_|ERR_TLS_|ERR_SSL_|DEPTH_ZERO|SELF_SIGNED|UNABLE_TO_|HOSTNAME_MISMATCH|EPROTO|ERR_TLS_CERT)/.test(e.code ?? '') ? 'cert' : 'silent')); };
    const stop = setTimeout(() => fail(new Error('time')), Math.max(1, o.left));
    const answer = (res: IncomingMessage) => {
      const at = Date.now(), status = res.statusCode ?? 0, headers = res.headers;
      const end = (body: string, bytes: number, wire: number, cut: boolean) => { if (done) return; done = true; clearTimeout(stop); r.destroy(); ok({ at, status, headers, body, bytes, wire, cut }); };
      if (MOVED.includes(status)) { const to = headers.location; done = true; clearTimeout(stop); r.destroy(); return ok({ at, status, headers, body: '', bytes: 0, wire: 0, cut: false, to: typeof to === 'string' ? to : undefined }); }
      if (o.method === 'HEAD') return end('', Number(headers['content-length']) || 0, 0, false);
      // The page itself has to be HTML. No type at all is read and looked at below.
      const type = String(headers['content-type'] ?? '');
      if (o.html && type && !HTML.test(type)) return fail(new Refused('kind'));
      const packed = String(headers['content-encoding'] ?? '').trim().toLowerCase(), unpack = packed === 'gzip' || packed === 'x-gzip' ? createGunzip() : packed === 'deflate' ? createInflate() : packed === 'br' ? createBrotliDecompress() : null;
      if (packed && packed !== 'identity' && !unpack) return fail(new Refused('kind'));
      const parts: Buffer[] = []; let size = 0, raw = 0;
      const take = (b: Buffer) => { if (done) return; size += b.length; if (o.keep) parts.push(b); if (size >= o.max) finish(true); };
      const finish = (cut: boolean) => { const all = Buffer.concat(parts); end(o.keep ? decode(all.subarray(0, o.max), type) : '', Math.min(size, o.max), raw, cut); unpack?.destroy(); };
      res.on('data', (b: Buffer) => { if (done) return; raw += b.length; if (raw > o.max) return finish(true); if (unpack) unpack.write(b); else take(b); });
      res.on('end', () => { if (unpack) unpack.end(); else finish(false); });
      res.on('error', fail); res.on('aborted', () => fail(new Error('aborted')));
      // A small packed answer can unpack into a huge one: the count above stops it at `max` all the same.
      unpack?.on('data', take); unpack?.on('end', () => finish(false)); unpack?.on('error', () => fail(new Refused('kind')));
    };
    const options = { host: ip, family: isIP(ip), port: wire.port[u.protocol], path: u.pathname + u.search, method: o.method, agent: false as const, maxHeaderSize: 32_768, headers: { host: u.host, 'user-agent': 'Mozilla/5.0 (compatible; gerz.dev website review; +https://www.gerz.dev/review)', accept: o.html ? 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1' : '*/*', 'accept-language': 'en-US,en;q=0.8', 'accept-encoding': 'gzip, deflate, br' } };
    const r = tls ? tlsRequest({ ...options, servername: host, ca: wire.ca }, answer) : plainRequest(options, answer);
    r.on('error', fail); r.end();
  });
}
/** Text in the page's own character set when Node knows it, otherwise UTF-8. Never more than that: nothing in it is run. */
function decode(b: Buffer, type: string): string {
  const said = type.match(/charset=["']?([\w-]+)/i)?.[1] ?? b.subarray(0, 2048).toString('latin1').match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1] ?? 'utf-8';
  try { return new TextDecoder(said, { fatal: false }).decode(b); } catch { return new TextDecoder('utf-8').decode(b); }
}

/**
 * Fetches one address with everything above. `html`: the page itself (only HTML, kept as text). Otherwise a picture or a link, which is only counted:
 * HEAD for links, never anything that could change something on their site.
 */
export async function get(address: string | URL, o: { ms?: number; max?: number; method?: 'GET' | 'HEAD'; html?: boolean } = {}): Promise<Got> {
  const { ms = 8000, max = 2_000_000, method = 'GET', html = true } = o, keep = html, start = Date.now(), left = () => ms - (Date.now() - start), hops: string[] = [];
  const first = openable(address);
  if (!first) throw new Refused('address');
  let u: URL = first;
  for (let hop = 0; hop <= 3; hop++) {
    hops.push(u.href);
    const ip = await vet(u, Math.min(3000, left()));
    if (left() <= 0) throw new Refused('silent');
    const p = await ask(u, ip, { method, max, keep, html, left: left() });
    if (!MOVED.includes(p.status)) {
      // Without a type it has to look like a page.
      if (html && !p.headers['content-type'] && !/^\s*(<!doctype html|<html|<head|<!--)/i.test(p.body.slice(0, 1024))) throw new Refused('kind');
      return { url: u, status: p.status, headers: p.headers, body: p.body, bytes: p.bytes, wire: p.wire, cut: p.cut, ms: p.at - start, hops };
    }
    const next: URL | null = p.to ? openable(p.to, u) : null;
    if (!next) throw new Refused('address');
    u = next;
  }
  throw new Refused('loop');
}
