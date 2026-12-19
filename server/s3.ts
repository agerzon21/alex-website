import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, scryptSync } from 'node:crypto';

/**
 * Object storage outside the host (Cloudflare R2, Backblaze B2 or any S3-compatible one) and the lock on what goes there. Used by the backup (offsite.ts) and by
 * scripts/offsite-get.ts, which recover.sh runs on a Mac, so this file imports nothing but node:crypto and uses no TypeScript that Node can't strip by itself.
 * Signed with AWS Signature V4 by hand: no new package.
 */
export type Store = { endpoint: string; bucket: string; region: string; keyId: string; secret: string };

/** Only https, except a stand-in on this computer. A key never travels in the clear. */
export function storeOf(e: Record<string, string | undefined>): Store | null {
  const v = (k: string) => (e[k] ?? '').trim(), endpoint = v('OFFSITE_ENDPOINT').replace(/\/+$/, '');
  const s = { endpoint, bucket: v('OFFSITE_BUCKET'), region: v('OFFSITE_REGION') || 'auto', keyId: v('OFFSITE_KEY_ID'), secret: v('OFFSITE_SECRET') };
  if (!s.endpoint || !s.bucket || !s.keyId || !s.secret) return null;
  if (!/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(endpoint) && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(endpoint)) throw new Error('OFFSITE_ENDPOINT must be https://host');
  if (!/^[a-z0-9][a-z0-9.-]{1,62}$/.test(s.bucket)) throw new Error('OFFSITE_BUCKET is not a bucket name');
  return s;
}

const hex = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');
const hmac = (k: Buffer | string, s: string) => createHmac('sha256', k).update(s).digest();
const enc = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
/** AWS Signature V4 over host, x-amz-content-sha256 and x-amz-date. `qs` already encoded and sorted. Exported so a test can hold it against AWS's own example. */
export function signature(s: Pick<Store, 'region' | 'keyId' | 'secret'>, method: string, host: string, path: string, qs: string, hash: string, now: string) {
  const day = now.slice(0, 8), scope = `${day}/${s.region}/s3/aws4_request`, names = 'host;x-amz-content-sha256;x-amz-date';
  const canonical = [method, path, qs, `host:${host}\nx-amz-content-sha256:${hash}\nx-amz-date:${now}\n`, names, hash].join('\n');
  const sign = hmac(hmac(hmac(hmac(hmac(`AWS4${s.secret}`, day), s.region), 's3'), 'aws4_request'), `AWS4-HMAC-SHA256\n${now}\n${scope}\n${hex(canonical)}`).toString('hex');
  return `AWS4-HMAC-SHA256 Credential=${s.keyId}/${scope}, SignedHeaders=${names}, Signature=${sign}`;
}
/** One request, signed, path-style (endpoint/bucket/key), which R2 and B2 both take. `query` signed sorted, as V4 wants. */
export async function call(s: Store, method: string, key: string, query: [string, string][] = [], body?: Buffer, ms = 120_000): Promise<Response> {
  const url = new URL(s.endpoint), path = `/${s.bucket}${key ? `/${key.split('/').map(enc).join('/')}` : ''}`;
  const qs = query.map(([k, v]) => [enc(k), enc(v)]).sort(([a, x], [b, y]) => (a < b ? -1 : a > b ? 1 : x < y ? -1 : x > y ? 1 : 0)).map(([k, v]) => `${k}=${v}`).join('&');
  const now = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''), hash = hex(body ?? '');
  const headers = { 'x-amz-content-sha256': hash, 'x-amz-date': now, authorization: signature(s, method, url.host, path, qs, hash, now) };
  return fetch(`${url.origin}${path}${qs ? `?${qs}` : ''}`, { method, headers, body: body as unknown as BodyInit | undefined, signal: AbortSignal.timeout(ms) });
}
/** What went wrong, from S3's answer: its status and error code only. The body can repeat a key's id, so nothing else of it is ever shown. */
export async function failed(r: Response, what: string): Promise<Error> {
  const text = await r.text().catch(() => ''), code = text.match(/<Code>([A-Za-z]{1,60})<\/Code>/)?.[1] ?? '';
  return new Error(`${what}: storage answered ${r.status}${code ? ` ${code}` : ''}`);
}
const tag = (xml: string, name: string) => [...xml.matchAll(new RegExp(`<${name}>([^<]*)</${name}>`, 'g'))].map((m) => m[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'"));

export async function put(s: Store, key: string, body: Buffer) { const r = await call(s, 'PUT', key, [], body); if (!r.ok) throw await failed(r, 'upload'); await r.arrayBuffer().catch(() => null); }
export async function remove(s: Store, key: string) { const r = await call(s, 'DELETE', key); if (!r.ok && r.status !== 404) throw await failed(r, 'delete'); await r.arrayBuffer().catch(() => null); }
export async function get(s: Store, key: string): Promise<Buffer> { const r = await call(s, 'GET', key, [], undefined, 900_000); if (!r.ok) throw await failed(r, 'download'); return Buffer.from(await r.arrayBuffer()); }
/** Every object under `prefix`, with its time, a thousand per page. */
export async function list(s: Store, prefix: string): Promise<{ key: string; at: number; size: number }[]> {
  const out: { key: string; at: number; size: number }[] = [];
  for (let token = '', page = 0; page < 100; page++) {
    const r = await call(s, 'GET', '', [['list-type', '2'], ['prefix', prefix], ...(token ? [['continuation-token', token] as [string, string]] : [])]);
    if (!r.ok) throw await failed(r, 'list');
    const xml = await r.text();
    for (const c of xml.match(/<Contents>[\s\S]*?<\/Contents>/g) ?? []) out.push({ key: tag(c, 'Key')[0] ?? '', at: Date.parse(tag(c, 'LastModified')[0] ?? ''), size: Number(tag(c, 'Size')[0] ?? 0) });
    token = tag(xml, 'NextContinuationToken')[0] ?? '';
    if (tag(xml, 'IsTruncated')[0] !== 'true' || !token) break;
  }
  return out;
}
/** A large object in parts of at least 5 MB, as S3 wants; the parts come one after the other, so only one is in memory. */
export async function multipart(s: Store, key: string) {
  const r = await call(s, 'POST', key, [['uploads', '']]);
  if (!r.ok) throw await failed(r, 'upload start');
  const id = tag(await r.text(), 'UploadId')[0];
  if (!id) throw new Error('upload start: no upload id');
  const etags: string[] = [];
  return {
    part: async (body: Buffer) => { const x = await call(s, 'PUT', key, [['partNumber', String(etags.length + 1)], ['uploadId', id]], body); if (!x.ok) throw await failed(x, 'upload part'); etags.push(x.headers.get('etag') ?? ''); await x.arrayBuffer().catch(() => null); },
    done: async () => {
      const xml = `<CompleteMultipartUpload>${etags.map((e, i) => `<Part><PartNumber>${i + 1}</PartNumber><ETag>${e.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</ETag></Part>`).join('')}</CompleteMultipartUpload>`;
      const x = await call(s, 'POST', key, [['uploadId', id]], Buffer.from(xml));
      const text = await x.text().catch(() => '');
      if (!x.ok || /<Error>/.test(text)) throw new Error(`upload end: storage answered ${x.status}${text.match(/<Code>([A-Za-z]{1,60})<\/Code>/)?.[1] ? ` ${text.match(/<Code>([A-Za-z]{1,60})<\/Code>/)![1]}` : ''}`);
    },
    abort: async () => { await call(s, 'DELETE', key, [['uploadId', id]]).then((x) => x.arrayBuffer()).catch(() => null); },
  };
}

/* ---------- The lock ---------- */
/**
 * A backup file: MAGIC, 16 bytes of salt, 12 bytes of IV, the dump encrypted with AES-256-GCM, and GCM's 16-byte tag at the end.
 * The key comes from OFFSITE_PASSPHRASE through scrypt with that salt, so every file has a key of its own. Without the passphrase a file is noise; a changed byte fails the tag.
 */
export const MAGIC = Buffer.from('GERZBK1\n');
const keyOf = (passphrase: string, salt: Buffer) => scryptSync(passphrase, salt, 32, { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
export function locker(passphrase: string) {
  if (passphrase.length < 16) throw new Error('OFFSITE_PASSPHRASE needs at least 16 characters');
  const salt = randomBytes(16), iv = randomBytes(12), c = createCipheriv('aes-256-gcm', keyOf(passphrase, salt), iv);
  return { head: Buffer.concat([MAGIC, salt, iv]), update: (b: Buffer) => c.update(b), end: () => Buffer.concat([c.final(), c.getAuthTag()]) };
}
/** The whole file back to the dump. Throws when the passphrase is wrong or a byte was changed. */
export function unlock(file: Buffer, passphrase: string): Buffer {
  if (file.length < MAGIC.length + 44 || !file.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error('not a gerz.dev backup file');
  const salt = file.subarray(8, 24), iv = file.subarray(24, 36), body = file.subarray(36, file.length - 16), d = createDecipheriv('aes-256-gcm', keyOf(passphrase, salt), iv);
  d.setAuthTag(file.subarray(file.length - 16));
  try { return Buffer.concat([d.update(body), d.final()]); } catch { throw new Error('the passphrase is wrong, or the file was changed'); }
}
