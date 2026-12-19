import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { existsSync, readFileSync, statSync, createReadStream as open } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import * as api from '../api/index.js';
import { PEER } from './host.js';
import { startTimer, stopTimer } from './timer.js';

/**
 * gerz.dev as one Node server, for a host that runs containers (Cloady, Docker): `node .server/server/main.js` in the folder with dist/ and vercel.json.
 * It does what Vercel does for us, read from vercel.json at start so one file stays the truth for both hosts: redirects, trailingSlash, files before rewrites,
 * rewrites with their query conditions, every matching header rule, and /api/* to the same handler as Vercel's function (api/index.ts, server/app.ts).
 * Never imported on Vercel or by the server itself (start-server.mjs only builds it). Work started with later() is finished before a SIGTERM ends it.
 */
// compose.yml passes every setting, the unset ones as empty text. Empty counts as unset, as on Vercel: `ADMIN_EMAIL ?? ...` must not read ''.
for (const [k, v] of Object.entries(process.env)) if (v === '') delete process.env[k];
process.env.GERZ_HOSTED ||= '1'; // host.ts: a real host, with __Host- cookies, the long quiet answers and no database of its own.
const ROOT = resolve(process.env.SITE_ROOT ?? process.cwd()), DIST = join(ROOT, 'dist'), PORT = Number(process.env.PORT) || 3000, MAX_BODY = 4_500_000, MAX_HELD = 64_000_000, SMALL_BODY = 65_536;
/** Bytes of large request bodies (file parts) read and not yet answered, all together: Vercel gave each request its own memory, this server shares 512 MB.
 * Small ones (ideas, sign-in, Stripe's messages) never count and are never refused, so stalled uploads can't keep anybody from writing. */
let held = 0;
if (!(process.env.DATABASE_URL ?? '').trim()) { console.error('main: DATABASE_URL is not set. Stopping, instead of keeping data on a disk that goes away.'); process.exit(1); }
if (process.env.CLOADY_SVCID && !process.env.SITE_ENV) console.warn('main: SITE_ENV is not set, so this is no production: card payments take test keys only, and the daily check writes to nobody.');
// Without it every caller counts as the proxy's address, and one stranger could use up everybody's sign-in and form limits. The real site doesn't start so;
// TRUSTED_IP_HEADER=none says on purpose that the connection's address is the caller's (a host without a proxy in front).
if (!process.env.TRUSTED_IP_HEADER) { if (process.env.SITE_ENV === 'production') { console.error('main: TRUSTED_IP_HEADER is not set. Set it to the header the host\'s proxy sets and overwrites (or none). Stopping.'); process.exit(1); } console.warn("main: TRUSTED_IP_HEADER is not set, so every caller counts as the proxy's address and shares one limit."); }

type Rule = { re: RegExp; has?: { key: string; value?: string }[]; to?: string; headers?: { key: string; value: string }[]; permanent?: boolean };
/** vercel.json's sources (path-to-regexp): `:name`, `:name*` and regex groups in brackets. */
export function pattern(src: string): RegExp {
  let re = '';
  for (let i = 0; i < src.length;) {
    const c = src[i];
    if (c === '(') { let depth = 0, j = i; for (; j < src.length; j++) { if (src[j] === '\\') { j++; continue; } if (src[j] === '(') depth++; else if (src[j] === ')' && --depth === 0) break; } re += src.slice(i, j + 1); i = j + 1; continue; }
    const m = c === ':' ? /^:(\w+)([*+?]?)/.exec(src.slice(i)) : null;
    if (m) {
      const many = m[2] === '*' || m[2] === '+', group = `(?<${m[1]}>${many ? '.+' : '[^/]+'})`;
      if (m[2] === '*' || m[2] === '?') { if (re.endsWith('/')) re = re.slice(0, -1); re += `(?:/${group})?`; } else re += group;
      i += m[0].length; continue;
    }
    re += c.replace(/[.+*?^${}|[\]\\]/g, '\\$&'); i++;
  }
  return new RegExp(`^${re}$`);
}
const config = JSON.parse(readFileSync(join(ROOT, 'vercel.json'), 'utf8'));
const redirects: Rule[] = (config.redirects ?? []).map((r: any) => ({ re: pattern(r.source), to: r.destination, permanent: !!r.permanent }));
const rewrites: Rule[] = (config.rewrites ?? []).map((r: any) => ({ re: pattern(r.source), has: r.has, to: r.destination }));
const headerRules: Rule[] = (config.headers ?? []).map((r: any) => ({ re: pattern(r.source), headers: r.headers }));
const fill = (to: string, groups: Record<string, string | undefined>) => to.replace(/:(\w+)\*?/g, (_, n) => groups[n] ?? '');

const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg', '.pdf': 'application/pdf', '.webmanifest': 'application/manifest+json', '.map': 'application/json', '.wasm': 'application/wasm', '.csv': 'text/csv; charset=utf-8', '.zip': 'application/zip' };
const SMALL = /^(text\/|application\/(javascript|json|xml|manifest\+json)|image\/svg)/;
/** A file of dist/, or null. Never anything outside it. */
function file(path: string): { full: string; size: number; mtime: number } | null {
  let name: string; try { name = decodeURIComponent(path); } catch { return null; }
  if (name.includes('\0') || name.split('/').some((p) => p === '..')) return null;
  const full = normalize(join(DIST, name === '/' ? '/index.html' : name));
  if (!full.startsWith(DIST + '/')) return null;
  try { const s = statSync(full); return s.isFile() ? { full, size: s.size, mtime: s.mtimeMs } : null; } catch { return null; }
}
/** Packed copies of text files, kept while their file is unchanged, up to 64 MB in all. */
const packed = new Map<string, { mtime: number; br: Buffer; gz: Buffer }>(); let packedBytes = 0;
function pack(f: { full: string; size: number; mtime: number }) {
  const was = packed.get(f.full); if (was?.mtime === f.mtime) return was;
  const raw = readFileSync(f.full), p = { mtime: f.mtime, br: brotliCompressSync(raw, { params: { [constants.BROTLI_PARAM_QUALITY]: 6, [constants.BROTLI_PARAM_SIZE_HINT]: raw.length } }), gz: gzipSync(raw, { level: 7 }) };
  if (was) packedBytes -= was.br.length + was.gz.length;
  if (packedBytes + p.br.length + p.gz.length > 64e6) { packed.clear(); packedBytes = 0; }
  packed.set(f.full, p); packedBytes += p.br.length + p.gz.length; return p;
}
/** Every header rule whose source matches the path the visitor asked for, in order; a later one wins. */
function ruled(path: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const r of headerRules) if (r.re.test(path)) for (const h of r.headers!) out[h.key.toLowerCase()] = h.value;
  return out;
}
function serve(req: IncomingMessage, res: ServerResponse, path: string, f: { full: string; size: number; mtime: number }, status = 200) {
  const type = TYPES[extname(f.full).toLowerCase()] ?? 'application/octet-stream', etag = `W/"${f.size.toString(16)}-${Math.floor(f.mtime).toString(16)}"`;
  const h: Record<string, string> = { 'content-type': type, 'cache-control': 'public, max-age=0, must-revalidate', etag, 'accept-ranges': 'bytes', ...ruled(path) };
  if (status === 200 && req.headers['if-none-match'] === etag) { res.writeHead(304, h); res.end(); return; }
  const accepts = String(req.headers['accept-encoding'] ?? ''), small = SMALL.test(type) && f.size > 1024 && f.size < 8e6;
  if (small && /\b(br|gzip)\b/.test(accepts)) {
    const p = pack(f), br = /\bbr\b/.test(accepts), body = br ? p.br : p.gz;
    res.writeHead(status, { ...h, 'content-encoding': br ? 'br' : 'gzip', 'content-length': String(body.length), vary: 'accept-encoding' }); res.end(req.method === 'HEAD' ? undefined : body); return;
  }
  const range = status === 200 && /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range ?? ''));
  if (range && (range[1] || range[2])) {
    const start = range[1] ? Number(range[1]) : Math.max(0, f.size - Number(range[2])), end = range[1] && range[2] ? Math.min(Number(range[2]), f.size - 1) : f.size - 1;
    if (start > end || start >= f.size) { res.writeHead(416, { ...h, 'content-range': `bytes */${f.size}` }); res.end(); return; }
    res.writeHead(206, { ...h, 'content-range': `bytes ${start}-${end}/${f.size}`, 'content-length': String(end - start + 1) });
    if (req.method === 'HEAD') res.end(); else open(f.full, { start, end }).pipe(res); return;
  }
  res.writeHead(status, { ...h, 'content-length': String(f.size) });
  if (req.method === 'HEAD') res.end(); else open(f.full).pipe(res);
}
const plain = (res: ServerResponse, status: number, text: string, more: Record<string, string> = {}) => { res.writeHead(status, { 'content-type': 'text/plain; charset=utf-8', ...more }); res.end(text); };
function missing(req: IncomingMessage, res: ServerResponse, path: string) { const f = file('/404.html'); if (f) serve(req, res, path, f, 404); else plain(res, 404, 'Not found'); }

/** Waits for work that answers don't wait for (later.ts): the same hook Vercel offers its functions, so later() works here unchanged. */
const pending = new Set<Promise<unknown>>();
(globalThis as any)[Symbol.for('@vercel/request-context')] = { get: () => ({ waitUntil: (p: Promise<unknown>) => { const w = Promise.resolve(p).catch(() => {}); pending.add(w); void w.finally(() => pending.delete(w)); } }) };

async function toApi(req: IncomingMessage, res: ServerResponse, url: URL, path: string) {
  const method = req.method ?? 'GET', handler = (api as Record<string, unknown>)[method] as ((r: Request) => Promise<Response>) | undefined;
  if (!handler) { plain(res, 405, 'Method Not Allowed'); return; }
  const chunks: Buffer[] = []; let size = 0;
  try {
    if (method !== 'GET' && method !== 'HEAD') for await (const c of req) {
      const was = size; size += (c as Buffer).length; held += Math.max(0, size - Math.max(was, SMALL_BODY));
      if (size > MAX_BODY) { plain(res, 413, 'Request Entity Too Large'); req.destroy(); return; }
      if (size > SMALL_BODY && held > MAX_HELD) { plain(res, 503, 'Busy, try again in a moment', { 'retry-after': '5' }); req.destroy(); return; }
      chunks.push(c as Buffer);
    }
    await answerApi(req, res, url, path, method, handler, chunks);
  } finally { held -= Math.max(0, size - SMALL_BODY); }
}
async function answerApi(req: IncomingMessage, res: ServerResponse, url: URL, path: string, method: string, handler: (r: Request) => Promise<Response>, chunks: Buffer[]) {
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (v !== undefined && k !== PEER && !k.startsWith(':')) for (const x of Array.isArray(v) ? v : [v]) headers.append(k, x);
  headers.set(PEER, (req.socket.remoteAddress ?? 'unknown').replace(/^::ffff:/, '')); // Never what a visitor sent under that name (host.ts `clientIp`).
  const target = new URL(url); target.searchParams.set('path', path);
  let r: Response;
  try { r = await handler(new Request(target, { method, headers, body: chunks.length ? Buffer.concat(chunks) : undefined })); }
  catch (e) { console.error('main: the handler failed:', (e as Error)?.message); plain(res, 500, 'Internal Server Error'); return; }
  const out: Record<string, string | string[]> = {};
  for (const [k, v] of Object.entries(ruled(url.pathname))) out[k] = v;
  r.headers.forEach((v, k) => { if (k !== 'set-cookie') out[k] = v; });
  const cookies = r.headers.getSetCookie(); if (cookies.length) out['set-cookie'] = cookies;
  res.writeHead(r.status, out);
  if (!r.body || method === 'HEAD') { res.end(); return; }
  Readable.fromWeb(r.body as any).on('error', () => res.destroy()).pipe(res);
}

async function route(req: IncomingMessage, res: ServerResponse) {
  // Glued on, never resolved against a base: a request for //evil.com must stay a path on this site.
  let url: URL; try { url = new URL(`${req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http'}://${String(req.headers.host ?? 'localhost').replace(/[^\w.:[\]-]/g, '') || 'localhost'}/${(req.url ?? '/').replace(/^\/+/, '')}`); } catch { plain(res, 400, 'Bad Request'); return; }
  const path = url.pathname;
  res.setHeader('strict-transport-security', 'max-age=63072000');
  if (config.trailingSlash === false && path.length > 1 && path.endsWith('/')) { plain(res, 308, 'Redirecting...', { location: `/${path.replace(/^\/+|\/+$/g, '')}${url.search}` }); return; } // One slash in front, always: //evil.com/ must never become a redirect to evil.com.
  for (const r of redirects) if (r.re.test(path)) { plain(res, r.permanent ? 308 : 307, 'Redirecting...', { location: r.to! }); return; }
  const isApi = path === '/api' || path.startsWith('/api/');
  if (!isApi) { const f = file(path); if (f) { if (req.method !== 'GET' && req.method !== 'HEAD') plain(res, 405, 'Method Not Allowed'); else serve(req, res, path, f); return; } }
  for (const r of rewrites) {
    const m = r.re.exec(path); if (!m) continue;
    if (r.has?.some((c) => !url.searchParams.has(c.key) || (c.value !== undefined && url.searchParams.get(c.key) !== c.value))) continue;
    const to = new URL(fill(r.to!, m.groups ?? {}), url);
    if (to.pathname === '/api/index') return toApi(req, res, url, to.searchParams.get('path') ?? '');
    const f = file(to.pathname); if (!f) break;
    if (req.method !== 'GET' && req.method !== 'HEAD') { plain(res, 405, 'Method Not Allowed'); return; }
    serve(req, res, path, f); return;
  }
  missing(req, res, path);
}

const server = createServer((req, res) => { route(req, res).catch((e) => { console.error('main:', (e as Error)?.message); if (!res.headersSent) plain(res, 500, 'Internal Server Error'); else res.destroy(); }); });
server.keepAliveTimeout = 65_000; server.headersTimeout = 70_000; server.requestTimeout = 120_000;
if (!existsSync(join(DIST, 'index.html'))) console.warn(`main: no build in ${DIST}; only /api answers.`);
server.listen(PORT, () => { console.log(`main: gerz.dev on port ${PORT}${startTimer() ? ', with the timer' : ', timer off'}`); });

let leaving = false;
async function leave(signal: string) {
  if (leaving) return; leaving = true;
  console.log(`main: ${signal}, finishing what was started`);
  const closed = new Promise((ok) => server.close(() => ok(null))); server.closeIdleConnections();
  // Requests under way, work they started, and the timer's job; a backup in the middle stops at once (its locks would hold up the next release's tables), the next slot makes it.
  await Promise.race([Promise.allSettled([closed, stopTimer(), ...pending]), new Promise((ok) => setTimeout(ok, 30_000))]);
  process.exit(0);
}
process.on('SIGTERM', () => void leave('SIGTERM')); process.on('SIGINT', () => void leave('SIGINT'));
