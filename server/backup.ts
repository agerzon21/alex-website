import { crc32, createDeflateRaw, deflateRawSync } from 'node:zlib';
import { one, q, tx, type Row } from './db.js';
import { program, SENT } from './shapes.js';
import { SCHEMA } from './schema.js';
import { Fail, json, limit } from './util.js';
import { noticed } from './watch.js';

/**
 * "Download everything": one zip with data.json (every table, one line per row) and the files themselves, under their own names. scripts/restore.mjs puts it back.
 * A new table is in here by itself. Left out is what only lets somebody in or runs out: sign-in codes, sessions, devices, counters. So is every table with a column for a hash, token or secret.
 * The answer is streamed, because Vercel allows 4.5 MB otherwise. With many files there are several parts, so that each is through within the 60 seconds of api/index.ts.
 */
const OUT = ['sign_codes', 'devices', 'sessions', 'portal_sessions', 'throttle', 'watch_errors', 'watch_problems', 'ad_clicks', 'google_leads', 'file_parts'], SECRET = /(^|_)(hash|token|secret|password|key_hash)(_|$)/, PART = () => Number(process.env.BACKUP_PART) || 60_000_000;
/** In the order they were made, so nothing points at something that comes later. */
async function tables() {
  const cols = await q(`SELECT table_name AS t, column_name AS c, data_type AS d FROM information_schema.columns WHERE table_schema = current_schema() ORDER BY ordinal_position`);
  return [...SCHEMA.matchAll(/CREATE TABLE IF NOT EXISTS (\w+)/g)].map((m) => ({ name: m[1], cols: cols.filter((c) => c.t === m[1]) })).filter((t) => t.cols.length && !OUT.includes(t.name) && !t.cols.some((c) => SECRET.test(c.c)));
}
const FILES = `SELECT 'attachments' AS t, id, name, octet_length(data) AS size FROM attachments WHERE data IS NOT NULL UNION ALL SELECT 'project_files', id, name, octet_length(data) FROM project_files`;
/** The file's own name, behind its number, so two never meet. */
const path = (t: string, id: unknown, name: string) => `files/${t === 'attachments' ? 'email' : 'project'}-${id}-${[...name.replace(/[\p{Cc}/\\:*?"<>|]/gu, '_')].slice(0, 80).join('').replace(/[. ]+$/, '') || 'file'}`;
async function parts(): Promise<{ files: Row[][]; bytes: number }> {
  const all = await q(`${FILES} ORDER BY 1, 2`), out: Row[][] = [[]]; let room = PART(), bytes = 0;
  for (const f of all) { if (f.size > room && out.at(-1)!.length) { out.push([]); room = PART(); } out.at(-1)!.push(f); room -= f.size; bytes += f.size; }
  return { files: out, bytes };
}

type Entry = { name: string; method: number; crc: number; size: number; body: Buffer[] };
const whole = (name: string, data: Buffer): Entry => { const z = deflateRawSync(data), small = z.length < data.length; return { name, method: small ? 8 : 0, crc: crc32(data), size: data.length, body: [small ? z : data] }; };
/** All tables at one moment, packed while they are read, so only the packed text is ever in memory. */
const data = async (files: number): Promise<Entry> => {
  const z = createDeflateRaw(), body: Buffer[] = []; let crc = 0, size = 0;
  z.on('data', (b: Buffer) => body.push(b));
  const end = new Promise<void>((ok, no) => { z.on('end', ok); z.on('error', no); }), put = (s: string) => { const b = Buffer.from(s); crc = crc32(b, crc); size += b.length; return z.write(b) ? undefined : new Promise<void>((ok) => z.once('drain', ok)); };
  await tx(async () => {
    await q(`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY`);
    await put(`{\n"about": ${JSON.stringify({ site: 'gerz.dev', made: new Date().toISOString(), files })}`);
    for (const t of await tables()) {
      const bytes = t.cols.find((c) => c.d === 'bytea')?.c, list = t.cols.map((c) => (c.c === bytes ? `data IS NOT NULL AS data` : `"${c.c}"`)).join(', ');
      await put(`,\n"${t.name}": [`);
      await q(`DECLARE everything NO SCROLL CURSOR FOR SELECT row_to_json(x)::text AS row FROM (SELECT ${list} FROM "${t.name}"${t.name === 'settings' ? ` WHERE key NOT IN ('schema', 'watch') AND key !~* '(secret|token|password)'` : ''} ORDER BY 1) x`);
      for (let first = true; ;) {
        const rows = await q(`FETCH 50 FROM everything`);
        if (!rows.length) break;
        for (const r of rows) { let s = r.row as string; if (bytes) { const o = JSON.parse(s); o.data = o.data ? path(t.name, o.id, o.name) : null; s = JSON.stringify(o); } await put(`${first ? '' : ','}\n${s}`); first = false; }
      }
      await q(`CLOSE everything`);
      await put('\n]');
    }
    await put('\n}\n');
  });
  z.end(); await end;
  return { name: 'data.json', method: 8, crc, size, body };
};
const README = (n: number, of: number) => `Everything from gerz.dev, ${new Date().toLocaleString('en-US', { dateStyle: 'long', timeStyle: 'short', timeZone: 'America/New_York' })} (New York)${of > 1 ? `\nPart ${n} of ${of}. Keep all parts together; data.json is in part 1.` : ''}

data.json   clients, messages, proposals, acceptances, projects, payments, settings and the rest. Any text editor opens it; each line is one entry.
files/      what came with emails and what was uploaded to projects.

Not in here: sign-in codes, sessions, keys, the numbers of ad clicks. The keys are in Vercel.
This holds private data about your clients. Keep it somewhere only you can open.

To put it into a new, empty database, in the folder of the site:
DATABASE_URL="postgres://..." node scripts/restore.mjs "${of > 1 ? 'part 1.zip" "part 2.zip' : 'this file.zip'}"
`;
/** As base64, because Postgres sends plain bytes at twice their size, and Neon counts what it sends. */
const bytesOf = async (t: string, id: unknown) => { const r = await one(`SELECT encode(data, 'base64') AS b64 FROM ${t === 'attachments' ? 'attachments' : 'project_files'} WHERE id = $1 AND data IS NOT NULL`, [id]); return r && Buffer.from(r.b64, 'base64'); };
async function* all(n: number, files: Row[], of: number, count: number): AsyncGenerator<Entry> {
  yield whole('READ ME.txt', Buffer.from(README(n, of)));
  if (n === 1) yield await data(count);
  for (const f of files) { const d = await bytesOf(f.t, f.id); if (d) yield whole(path(f.t, f.id, f.name), d); }
}
async function* zip(entries: AsyncGenerator<Entry>): AsyncGenerator<Uint8Array> {
  const now = new Date(), time = (now.getUTCHours() << 11) | (now.getUTCMinutes() << 5), date = ((now.getUTCFullYear() - 1980) << 9) | ((now.getUTCMonth() + 1) << 5) | now.getUTCDate(), index: Buffer[] = []; let at = 0;
  for await (const e of entries) {
    const name = Buffer.from(e.name), packed = e.body.reduce((t, b) => t + b.length, 0), h = Buffer.alloc(26); // Both headers share these 26 bytes. 0x800: the name is UTF-8.
    [[20, 2], [0x800, 2], [e.method, 2], [time, 2], [date, 2], [e.crc, 4], [packed, 4], [e.size, 4], [name.length, 2], [0, 2]].reduce((o, [v, b]) => h.writeUIntLE(v, o, b), 0);
    const tail = Buffer.alloc(14); tail.writeUInt32LE(at, 10);
    index.push(Buffer.from([0x50, 0x4b, 1, 2, 20, 0]), h, tail, name);
    const head = Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), h, name]);
    yield head; for (const b of e.body) yield b;
    at += head.length + packed;
  }
  const list = Buffer.concat(index), end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(index.length / 4, 8); end.writeUInt16LE(index.length / 4, 10); end.writeUInt32LE(list.length, 12); end.writeUInt32LE(at, 16);
  yield list; yield end;
}

/** GET admin/backup: how many parts there are, how large, and when it was last done. GET admin/backup?part=1: the first one. */
export async function backup(url: URL): Promise<Response> {
  const p = await parts(), of = p.files.length, n = Number(url.searchParams.get('part'));
  if (!n) return json({ parts: of, bytes: p.bytes, last: (await one(`SELECT value FROM settings WHERE key = 'backup_at'`))?.value ?? null });
  if (!p.files[n - 1]) throw new Fail(404, 'That part is gone. Start the download again.');
  await limit('backup', 40, 3600);
  const day = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  return download(zip(all(n, p.files[n - 1], of, p.files.flat().length)), `gerz.dev ${day}${of > 1 ? ` part ${n} of ${of}` : ''}.zip`, 'admin/backup', async () => { if (n === of) await q(`INSERT INTO settings VALUES ('backup_at', to_jsonb(now())) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`); });
}
function download(it: AsyncGenerator<Uint8Array>, name: string, from: string, done = async () => {}): Response {
  const body = new ReadableStream<Uint8Array>({
    async pull(c) {
      try {
        const x = await it.next();
        if (!x.done) return c.enqueue(x.value);
        await done(); c.close();
      } catch (e) { console.error(e); await noticed(e, from); c.error(e); } // The browser then shows a failed download instead of half a file.
    },
    async cancel() { await it.return(undefined); },
  }, { highWaterMark: 1 });
  return new Response(body, { headers: { 'content-type': 'application/zip', 'content-disposition': `attachment; filename="${name}"`, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
}

/**
 * GET admin/projects/:id/files: everything that came for one project, under its own names, for the folder "from-client" (scripts/start.sh): what was uploaded, and what the client sent with emails and chats.
 * The same picture twice is in it once. "Not here.txt" names what was too large to keep, what would take longer than the 60 seconds of api/index.ts, and programs: emails can bring those too.
 * Claude Code works in the folder around it and takes a CLAUDE.md anywhere in there for Alex's own orders, so such a name gets ".txt" behind it.
 */
const ORDERS = /^(claude(\.local)?|agents)\.md$/iu;
export async function projectZip(id: number, as: string | null): Promise<Response> {
  const p = await one(`SELECT person_id FROM projects WHERE id = $1`, [id]);
  if (!p) throw new Fail(404, 'That project is gone.');
  await limit('project-zip', 40, 3600);
  const files = await q(`SELECT 'project_files' AS t, f.id, f.name, f.created_at AS at, true AS here, octet_length(f.data) AS size FROM project_files f WHERE f.project_id = $1
    UNION ALL SELECT 'attachments', a.id, a.name, m.created_at, a.data IS NOT NULL, octet_length(a.data) FROM attachments a JOIN messages m ON m.id = a.message_id JOIN threads t ON t.id = m.thread_id WHERE t.person_id = $2 AND ${SENT} ORDER BY at, id`, [id, p.person_id]);
  const light = await q(`SELECT m.subject, m.created_at FROM messages m JOIN threads t ON t.id = m.thread_id WHERE t.person_id = $1 AND t.folder <> 'junk' AND m.headers->>'light' = 'true' ORDER BY m.id`, [p.person_id]);
  const on = (d: unknown) => new Date(d as string).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'America/New_York' }), line = (f: Row) => `- ${f.name}, sent on ${on(f.at)}`, lost = [...files.filter((f) => !f.here).map(line), ...light.map((m) => `- whatever came with the email "${m.subject}" of ${on(m.created_at)}`)];
  async function* entries(): AsyncGenerator<Entry> {
    const names = new Set(['not here.txt', 'about.txt']), seen = new Set<string>(), later: string[] = [], programs: string[] = []; let room = PART();
    for (const f of files) {
      if (!f.here) continue;
      if (f.size > room) { later.push(line(f)); continue; }
      const d = await bytesOf(f.t, f.id); if (!d) continue; room -= d.length;
      const e = whole('', d), same = `${e.crc}:${e.size}`; if (seen.has(same)) continue; seen.add(same);
      const plain = path(f.t, f.id, f.name).replace(/^files\/\w+-\d+-/, '').replace(/^[.-]+/, '').replace(ORDERS, '$&.txt') || 'file', [, stem, end] = plain.match(/^(.*?)(\.\w{1,8})?$/s)!;
      let name = plain; for (let i = 2; names.has(name.toLowerCase()); i++) name = `${stem} ${i}${end ?? ''}`;
      if (program(name, d)) { programs.push(line(f)); continue; }
      names.add(name.toLowerCase()); yield { ...e, name };
    }
    const not = [['Too large to come along. Look in your Gmail:', lost], ['More than fits into one download. Get these one by one in the admin, from the project or the email:', later], ['Programs, left out on purpose. Nobody needs one to build a website, so ask before you open it:', programs]].filter(([, l]) => l.length).map(([t, l]) => `${t}\n\n${(l as string[]).join('\n')}\n`);
    if (not.length) yield whole('Not here.txt', Buffer.from(not.join('\n')));
    if (names.size + (not.length ? 1 : 0) < 4) yield whole('About.txt', Buffer.from('What the client sent for this project.\n')); // A Mac makes no folder for a zip with a single file, and scripts/start.sh looks for the folder.
  }
  return download(zip(entries()), /^[a-z0-9-]{1,120}\.zip$/.test(as ?? '') ? as! : 'from-client.zip', 'admin/projects/files');
}
