import { spawn } from 'node:child_process';
import { closeSync, mkdtempSync, openSync, readSync, rmSync, writeFileSync, writeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { internal, one, q } from './db.js';
import { list, locker, multipart, put, remove, storeOf, type Store } from './s3.js';
import { Fail, json, same } from './util.js';
import { offsiteProblem } from './watch.js';

/**
 * The copy outside the host (CLOADY-MIGRATION.md section 8): every 15 minutes the timer (timer.ts) takes a pg_dump of the whole database, locks it with
 * OFFSITE_PASSPHRASE (s3.ts: AES-256-GCM, a key of its own per file) while it is read, and puts it into S3-compatible storage at another company: Cloudflare R2 or Backblaze B2.
 * Uploaded files are in it too: they live in the database (attachments, project_files), not on a disk. Files older than OFFSITE_KEEP_DAYS (30) go.
 * recover.sh brings the newest one back (scripts/offsite-get.ts).
 *
 * Does nothing at all until OFFSITE_ENDPOINT, OFFSITE_BUCKET, OFFSITE_KEY_ID, OFFSITE_SECRET and OFFSITE_PASSPHRASE are set; on Vercel none of them is.
 * Never writes a key, the passphrase or the database address anywhere: pg_dump gets the address in its environment, never on its command line, and what it or the storage
 * says comes back with every secret taken out. When no copy worked for 40 minutes, Alex hears it like every other problem (watch.ts: email once a day, and on their devices).
 */
const env = (k: string) => (process.env[k] ?? '').trim(), PART = 8 * 1024 * 1024, PREFIX = () => `${env('OFFSITE_PREFIX').replace(/[^\w/-]/g, '') || 'gerz/'}db/`;
const keepDays = () => Math.min(365, Math.max(1, Number(env('OFFSITE_KEEP_DAYS')) || 30)), QUIET = 40 * 60_000, LONGEST = 10 * 60_000;
let current: { kill: () => void } | null = null;
/** On SIGTERM (main.ts): pg_dump holds a lock on every table, which would make the next release's schema change wait. */
export const abortOffsite = () => current?.kill();
export const offsiteOn = () => !!(env('OFFSITE_ENDPOINT') && env('OFFSITE_BUCKET') && env('OFFSITE_KEY_ID') && env('OFFSITE_SECRET') && env('OFFSITE_PASSPHRASE'));

/** Every secret this job knows, so none of them can reach a log or an email. */
function secrets(): string[] {
  const out = [env('OFFSITE_SECRET'), env('OFFSITE_KEY_ID'), env('OFFSITE_PASSPHRASE'), env('DATABASE_URL')];
  try { const u = new URL(env('DATABASE_URL')); out.push(u.password, decodeURIComponent(u.password), u.username); } catch { /* no address */ }
  return out.filter((s) => s.length >= 4).sort((a, b) => b.length - a.length);
}
export const scrub = (text: string) => secrets().reduce((t, s) => t.split(s).join('***'), text).replace(/postgres(ql)?:\/\/\S+/gi, 'postgres://***').slice(0, 300);

/** pg_dump's settings, from DATABASE_URL, as environment variables: the address never stands on a command line, where `ps` shows it. */
function dumpEnv(dir: string): Record<string, string> {
  const u = new URL(env('DATABASE_URL')), p = u.searchParams, mode = p.get('sslmode') ?? '', ca = (process.env.DATABASE_CA ?? '').replace(/\\n/g, '\n').trim();
  const out: Record<string, string> = { PATH: process.env.PATH ?? '/usr/bin:/bin', HOME: dir, PGHOST: decodeURIComponent(u.hostname), PGPORT: u.port || '5432', PGUSER: decodeURIComponent(u.username), PGPASSWORD: decodeURIComponent(u.password), PGDATABASE: decodeURIComponent(u.pathname.slice(1)), PGCONNECT_TIMEOUT: '20', PGAPPNAME: 'gerz offsite backup' };
  // The same choice as db.ts `tls`: a given certificate, or verify-full against the system's authorities for anything that encrypts.
  if (ca) { writeFileSync(join(dir, 'ca.pem'), ca, { mode: 0o600 }); Object.assign(out, { PGSSLROOTCERT: join(dir, 'ca.pem'), PGSSLMODE: internal(u.hostname) ? 'verify-ca' : 'verify-full' }); }
  else if (/^(prefer|require|verify-ca|verify-full)$/.test(mode)) Object.assign(out, { PGSSLMODE: 'verify-full', PGSSLROOTCERT: 'system' });
  else if (mode) out.PGSSLMODE = mode;
  for (const [k, v] of [['options', 'PGOPTIONS'], ['channel_binding', 'PGCHANNELBINDING']] as const) if (p.get(k)) out[v] = p.get(k)!;
  return out;
}

/** One copy: dump, lock, upload, then forget what is too old. Returns the name and size; throws with words that hold no secret. */
async function once(store: Store, now = new Date()): Promise<{ key: string; bytes: number; removed: number }> {
  const key = `${PREFIX()}${now.toISOString().slice(0, 10)}/${now.toISOString().replace(/[:.]/g, '-')}.dump.enc`, dir = mkdtempSync(join(tmpdir(), 'gerz-offsite-'));
  let upload = null as Awaited<ReturnType<typeof multipart>> | null, child: ReturnType<typeof spawn> | null = null;
  try {
    const lock = locker(env('OFFSITE_PASSPHRASE'));
    // --lock-wait-timeout: never wait behind a schema change; that copy fails, the next one comes in 15 minutes.
    child = spawn(env('PG_DUMP') || 'pg_dump', ['--format=custom', '--compress=6', '--no-owner', '--no-privileges', '--lock-wait-timeout=10000'], { env: dumpEnv(dir), stdio: ['ignore', 'pipe', 'pipe'] });
    if (!child.stdout || !child.stderr) throw new Error('pg_dump did not start');
    let why = ''; const c0 = child, stop = (w: string) => { why ||= w; c0.kill(); };
    current = { kill: () => stop('the server is stopping') }; const timer = setTimeout(() => stop(`it took longer than ${LONGEST / 60_000} minutes`), LONGEST); child.on('close', () => clearTimeout(timer));
    let said = ''; child.stderr.on('data', (b: Buffer) => { said = (said + b.toString()).slice(-2000); });
    const c = child, ended = new Promise<number>((ok) => { c.on('error', (e: NodeJS.ErrnoException) => { said = e.code === 'ENOENT' ? 'pg_dump is not installed' : e.message; ok(-1); }); c.on('close', (n) => ok(n ?? -1)); });
    // Locked into a file first and uploaded afterwards: pg_dump holds a lock on every table until it ends, and a slow upload must not stretch that
    // (a release's schema change waits behind those locks). Only locked bytes ever touch the disk. Parts of exactly PART bytes: R2 refuses parts of different sizes.
    const file = join(dir, 'dump.enc'), fd = openSync(file, 'w', 0o600); let bytes = 0;
    try {
      const put1 = (b: Buffer) => { if (b.length) { writeSync(fd, b); bytes += b.length; } };
      put1(lock.head);
      for await (const chunk of child.stdout) put1(lock.update(chunk as Buffer));
      const code = await ended;
      if (code !== 0) throw new Error(`pg_dump stopped (${code})${why ? `: ${why}` : ''}: ${scrub(said.trim().split('\n').slice(-2).join(' ')) || 'no reason given'}`);
      put1(lock.end());
    } finally { closeSync(fd); }
    if (bytes < 64 + 100) throw new Error('pg_dump wrote nothing');
    const rd = openSync(file, 'r'), chunk = (at: number) => { const b = Buffer.alloc(Math.min(PART, bytes - at)); readSync(rd, b, 0, b.length, at); return b; };
    try {
      if (bytes <= PART) await put(store, key, chunk(0));
      else { upload = await multipart(store, key); for (let at = 0; at < bytes; at += PART) await upload.part(chunk(at)); await upload.done(); }
    } finally { closeSync(rd); }
    upload = null;
    // Only after a copy is safe, and only our own files: never one of the last day, whatever the clocks say, and never the newest.
    const cut = Date.now() - keepDays() * 86_400_000, all = (await list(store, PREFIX())).filter((o) => o.key.endsWith('.dump.enc')).sort((a, b) => b.at - a.at);
    const old = all.slice(1).filter((o) => Number.isFinite(o.at) && o.at < cut && o.at < Date.now() - 86_400_000 && o.key !== key);
    for (const o of old) await remove(store, o.key);
    return { key, bytes, removed: old.length };
  } finally {
    current = null;
    if (child && child.exitCode === null) child.kill(); // A failed upload leaves pg_dump waiting to be read.
    if (upload) await upload.abort();
    rmSync(dir, { recursive: true, force: true });
  }
}

let busy: Promise<unknown> | null = null;
/** One bad moment is no problem yet: the next copy comes in 15 minutes. Without any good copy for 40 minutes, Alex hears it. */
async function quiet(error: string) {
  const last = await one(`SELECT value FROM settings WHERE key = 'offsite'`).catch(() => null), at = Date.parse(last?.value?.at ?? '');
  if (!Number.isFinite(at) || Date.now() - at > QUIET) await offsiteProblem(error).catch((x) => console.error('offsite backup: Alex could not be told:', scrub(x?.message ?? '')));
}
/** The timer's job. Never throws, and never runs twice at the same time in one server; the slot in timer.ts keeps two servers apart. */
export async function offsite(): Promise<{ ok: boolean; key?: string; bytes?: number; removed?: number; error?: string; skipped?: string }> {
  if (!offsiteOn()) return { ok: true, skipped: 'not set up' };
  if (busy) { await quiet('a copy has been running since the last one'); return { ok: false, skipped: 'still busy' }; }
  const run = (async () => {
    const started = Date.now();
    try {
      const store = storeOf(process.env); if (!store) throw new Error('the storage settings are incomplete');
      const r = await once(store);
      await q(`INSERT INTO settings VALUES ('offsite', jsonb_build_object('at', now(), 'key', $1::text, 'bytes', $2::bigint, 'ms', $3::int)) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [r.key, r.bytes, Date.now() - started]);
      console.log(`offsite backup: ${(r.bytes / 1e6).toFixed(1)} MB in ${Math.round((Date.now() - started) / 1000)} s${r.removed ? `, ${r.removed} older than ${keepDays()} days removed` : ''}`);
      await offsiteProblem(null).catch(() => {});
      return { ok: true, ...r };
    } catch (e) {
      const error = scrub((e as Error)?.message ?? String(e));
      console.error(`offsite backup failed: ${error}`);
      await quiet(error);
      return { ok: false, error };
    }
  })();
  busy = run; try { return await run; } finally { busy = null; }
}

/** POST /api/offsite: a copy now, for recover.sh's drill and after a restore. Only with OFFSITE_TOKEN; without it the address doesn't exist. */
export async function offsiteNow(req: Request): Promise<Response> {
  const want = env('OFFSITE_TOKEN'), got = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (want.length < 24 || !got || !same(got, want)) throw new Fail(404, 'Not found.');
  return json(await offsite());
}
