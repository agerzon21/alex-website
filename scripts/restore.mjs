#!/usr/bin/env node
/**
 * Puts a download from the admin ("Download everything") into an EMPTY database. It makes the tables itself, writes everything or nothing, and refuses a database that already holds something.
 *   DATABASE_URL="postgres://..." node scripts/restore.mjs "gerz.dev 2026-12-16.zip" [more parts]
 * Give it the zip, or the folder if the Mac has already opened it. With DATA_DIR=<new folder> instead of DATABASE_URL it fills a local one, to look at.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { crc32, inflateRawSync } from 'node:zlib';
import { build } from 'esbuild';

const stop = (why) => { console.error(`\nNothing was changed. ${why}`); process.exit(1); };
const from = process.argv.slice(2);
if (!from.length) stop('Say which file: node scripts/restore.mjs "gerz.dev 2026-12-16.zip"');
if (!process.env.DATABASE_URL && !process.env.DATA_DIR) stop('Say where to: put DATABASE_URL="postgres://..." in front, from Neon, with the new and empty database.');

/** The files inside a zip, unpacked when asked for and checked against their checksum. */
function unzip(file) {
  const z = readFileSync(file), end = z.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6])), out = new Map();
  if (end < 0) stop(`${file} isn't complete. The download may have been cut off; download it again.`);
  for (let i = 0, p = z.readUInt32LE(end + 16); i < z.readUInt16LE(end + 10); i++) {
    const method = z.readUInt16LE(p + 10), crc = z.readUInt32LE(p + 16), packed = z.readUInt32LE(p + 20), n = z.readUInt16LE(p + 28), at = z.readUInt32LE(p + 42), name = z.toString('utf8', p + 46, p + 46 + n);
    out.set(name, () => { const start = at + 30 + z.readUInt16LE(at + 26) + z.readUInt16LE(at + 28), raw = z.subarray(start, start + packed), data = method ? inflateRawSync(raw) : raw; if (crc32(data) !== crc) throw new Error(`${name} in ${file} is damaged.`); return data; });
    p += 46 + n + z.readUInt16LE(p + 30) + z.readUInt16LE(p + 32);
  }
  return (name) => out.get(name)?.();
}
for (const f of from) if (!existsSync(f)) stop(`There is no ${f}.`);
const sources = from.map((f) => (statSync(f).isDirectory() ? (name) => (existsSync(join(f, name)) ? readFileSync(join(f, name)) : undefined) : unzip(f)));
const get = (name) => { for (const s of sources) { const d = s(name); if (d) return d; } };
const raw = get('data.json');
if (!raw) stop('data.json is missing. It is in part 1.');
const { about, ...tables } = JSON.parse(raw.toString());
const lacking = ['attachments', 'project_files'].flatMap((t) => (tables[t] ?? []).filter((r) => r.data && !sources.some((s) => s(r.data))).map((r) => r.data));
if (lacking.length) stop(`${lacking.length} files are missing, such as ${lacking[0]}. Name all parts of the download.`);

// The site's own code makes the tables, so they are exactly the ones it expects.
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), outfile = join(root, 'node_modules/.cache/restore-db.mjs');
await build({ entryPoints: [join(root, 'server/db.ts')], bundle: true, platform: 'node', format: 'esm', packages: 'external', outfile, logLevel: 'error' });
const { q, one, tx } = await import(pathToFileURL(outfile).href);
try {
  const cols = await q(`SELECT table_name AS t, column_name AS c FROM information_schema.columns WHERE table_schema = current_schema()`), has = (t) => cols.filter((x) => x.t === t).map((x) => x.c);
  const full = [];
  for (const t of Object.keys(tables)) if (t !== 'settings' && has(t).length && (await one(`SELECT 1 FROM "${t}" LIMIT 1`))) full.push(t);
  if (full.length) stop(`This database isn't empty: there is something in ${full.join(', ')}. Make a new one in Neon and use its address.`);
  const unknown = Object.keys(tables).filter((t) => tables[t].length && !has(t).length);
  if (unknown.length) stop(`This code doesn't know ${unknown.join(', ')}. Use the version of the site from the day of the download, ${about.made.slice(0, 10)}.`);
  await tx(async () => {
    for (const [t, rows] of Object.entries(tables)) {
      if (!rows.length) continue;
      const names = Object.keys(rows[0]), own = names.filter((c) => has(t).includes(c)), list = own.map((c) => `"${c}"`).join(', ');
      if (own.length < names.length) throw new Error(`${t} has lost the columns ${names.filter((c) => !own.includes(c)).join(', ')} since the download. Use the version of the site from ${about.made.slice(0, 10)}.`);
      const put = (some) => q(`INSERT INTO "${t}" (${list}) SELECT ${list} FROM jsonb_populate_recordset(NULL::"${t}", $1::text::jsonb)${t === 'settings' ? ' ON CONFLICT (key) DO NOTHING' : ''}`, [JSON.stringify(some)]);
      if (own.includes('data') && ['attachments', 'project_files'].includes(t)) for (const r of rows) await put([{ ...r, data: r.data && `\\x${get(r.data).toString('hex')}` }]);
      else for (let i = 0; i < rows.length; i += 200) await put(rows.slice(i, i + 200));
      const n = (await one(`SELECT count(*)::int AS n FROM "${t}"`)).n;
      if (n < rows.length) throw new Error(`${t}: only ${n} of ${rows.length} arrived.`);
      // New entries go on counting after the last old one.
      if (own.includes('id') && (await one(`SELECT pg_get_serial_sequence($1, 'id') AS s`, [t])).s) await q(`SELECT setval(pg_get_serial_sequence($1, 'id'), (SELECT max(id) FROM "${t}"))`, [t]);
      console.log(`${String(n).padStart(7)}  ${t}`);
    }
  });
  console.log(`\nDone. This is gerz.dev as it was on ${new Date(about.made).toLocaleString('en-US', { dateStyle: 'long', timeStyle: 'short' })}.\nEverybody has to sign in again. To use this database, put its address into Vercel as DATABASE_URL and redeploy.`);
  process.exit(0);
} catch (e) { stop(`${e.message}${e.detail ? ` ${e.detail}` : ''}`); }
