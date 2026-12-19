/**
 * The newest backup from outside the host (server/offsite.ts), unlocked, for recover.sh. Runs with Node 22.18 or newer, which reads TypeScript by itself.
 *   node scripts/offsite-get.ts newest                 names the newest backup and its age
 *   node scripts/offsite-get.ts fetch <file> [key]     downloads it (or the one named), unlocks it into <file> (only you may read it) and checks it
 * Takes OFFSITE_ENDPOINT, OFFSITE_BUCKET, OFFSITE_REGION, OFFSITE_KEY_ID, OFFSITE_SECRET, OFFSITE_PASSPHRASE and OFFSITE_PREFIX from its environment,
 * never from its command line, and prints none of them.
 */
import { writeFileSync } from 'node:fs';
import { get, list, storeOf, unlock } from '../server/s3.ts';

const die = (s: string): never => { console.error(`offsite-get: ${s}`); process.exit(1); };
const store = (() => { try { return storeOf(process.env); } catch (e) { return die((e as Error).message); } })() ?? die('set OFFSITE_ENDPOINT, OFFSITE_BUCKET, OFFSITE_KEY_ID and OFFSITE_SECRET');
const prefix = `${(process.env.OFFSITE_PREFIX ?? '').replace(/[^\w/-]/g, '') || 'gerz/'}db/`, [what, out, named] = process.argv.slice(2);
const ago = (t: number) => { const m = Math.round((Date.now() - t) / 60_000); return m < 120 ? `${m} minutes ago` : `${Math.round(m / 60)} hours ago`; };
try {
  const all = (await list(store, prefix)).filter((o) => o.key.endsWith('.dump.enc')).sort((a, b) => b.at - a.at);
  if (!all.length) die(`no backups under ${prefix}`);
  const pick = named ? all.find((o) => o.key === named) ?? die(`no backup called ${named}`) : all[0];
  if (what === 'newest') console.log(`${pick.key}\t${new Date(pick.at).toISOString()}\t${(pick.size / 1e6).toFixed(1)} MB\t${ago(pick.at)}\t${all.length} kept`);
  else if (what === 'fetch' && out) {
    const pass = process.env.OFFSITE_PASSPHRASE ?? '';
    if (!pass) die('set OFFSITE_PASSPHRASE');
    const dump = unlock(await get(store, pick.key), pass);
    if (dump.subarray(0, 5).toString() !== 'PGDMP') die('the unlocked file is not a pg_dump');
    writeFileSync(out, dump, { mode: 0o600 });
    console.log(`${pick.key}\t${new Date(pick.at).toISOString()}\t${(dump.length / 1e6).toFixed(1)} MB unlocked\t${ago(pick.at)}`);
  } else die('use: newest | fetch <file> [key]');
} catch (e) { die((e as Error).message); }
