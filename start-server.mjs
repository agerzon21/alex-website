// Starts the server the way Vercel does: every file on its own, not packed into one. Packing hides it when files import each other in a circle and one is used before it is ready; on Vercel the server then answers nothing but errors (December 17, 2026). Part of `npm run build`, so such a version never goes live.
import { build } from 'esbuild'; import { cpSync, readFileSync, readdirSync, rmSync, symlinkSync, unlinkSync, writeFileSync, mkdirSync } from 'node:fs'; import { dirname, join } from 'node:path'; import { spawnSync } from 'node:child_process';
const out = join(process.cwd(), '.start-server'), files = ['api', 'server', 'src/shared', 'src/site'].flatMap((d) => readdirSync(d, { recursive: true }).filter((f) => /\.ts$/.test(f) && !/\.d\.ts$/.test(f)).map((f) => join(d, f)));
rmSync(out, { recursive: true, force: true }); mkdirSync(out);
const wrong = (why) => { console.error(`start-server: the server doesn't start.\n${why.slice(0, 2500)}`); process.exitCode = 1; };
/** Runs in a process of its own, in the folder with the single files. `first`: the files the server consists of. */
async function go(first) {
  const { registerHooks } = await import('node:module'), bad = (why) => { console.error(why); process.exit(1); };
  // Each file first in line once, because the order decides whether a circle hurts: for every one of them, all files are loaded anew.
  let round = ''; registerHooks({ resolve(name, from, next) { const r = next(name, from); return round && name.startsWith('.') ? { ...r, url: `${r.url}?${round}` } : r; } });
  const odd = []; for (const [i, f] of first.entries()) { round = `n${i}`; await import(`./${f}`).catch((e) => odd.push(`When ${f} comes first: ${e.stack.split('\n').slice(0, 2).join('')}`)); } if (odd.length) bad(odd.join('\n'));
  round = ''; const api = await import('./api/index.js');
  // What needs no database, as Vercel calls it. None of these may fail, whatever is missing.
  for (const [method, path, want, body] of [['GET', 'portal/me', 401], ['GET', 'admin/today', 401], ['POST', 'admin/people', 401, '{}'], ['GET', 'no-such-thing', 404], ['HEAD', 'portal/me', 405], ['POST', 'lead', 400, '{"a":'], ['POST', 'stripe', 503, '{}']]) {
    const r = await api[method](new Request(`http://localhost/api/${path}?path=${path}`, { method, body })); if (r.status !== want) bad(`${method} /api/${path}: expected ${want}, got ${r.status} ${(await r.text()).slice(0, 200)}`);
  }
  process.exit(0);
}
try {
  await build({ entryPoints: files, outdir: out, outbase: '.', bundle: false, format: 'esm', platform: 'node', target: 'node22', logLevel: 'error' });
  // Only what api/index.ts leads to is on Vercel.
  const server = new Set(), walk = (f) => { if (server.has(f)) return; server.add(f); for (const m of readFileSync(join(out, f), 'utf8').matchAll(/(?:from|import)\s*\(?\s*["'](\.[^"']+)["']/g)) walk(join(dirname(f), m[1])); }; walk('api/index.js');
  const reads = [...server].filter((f) => /\b(readFile|createReadStream|readdir|import\.meta)/.test(readFileSync(join(out, f), 'utf8')));
  writeFileSync(join(out, 'package.json'), '{"type":"module"}'); symlinkSync(join(process.cwd(), 'node_modules'), join(out, 'node_modules'));
  writeFileSync(join(out, 'go.mjs'), `await (${go})(${JSON.stringify([...server])});`);
  // As on Vercel, but without a database and without any of the real keys.
  const env = { PATH: process.env.PATH, HOME: process.env.HOME, VERCEL: '1', VERCEL_ENV: 'preview', TZ: ':UTC' }, r = spawnSync(process.execPath, ['go.mjs'], { cwd: out, env, encoding: 'utf8', timeout: 60_000 });
  if (reads.length) wrong(`These read files while they run, and Vercel only takes along what is imported: ${reads.join(', ')}. Put the content into a .ts file.`);
  else if (r.status !== 0) wrong(r.stderr || r.error?.message || 'It took longer than a minute.'); else console.log(`start-server: the server starts and answers, whichever of its ${server.size} files comes first`);
  // For a host that runs containers (Dockerfile): the very files that just passed, kept in SERVER_OUT, with server/main.js to start them. Vercel never sets it.
  if (process.env.SERVER_OUT && !process.exitCode) { const keep = join(process.cwd(), process.env.SERVER_OUT); rmSync(keep, { recursive: true, force: true }); unlinkSync(join(out, 'node_modules')); unlinkSync(join(out, 'go.mjs')); cpSync(out, keep, { recursive: true }); console.log(`start-server: kept in ${process.env.SERVER_OUT}`); }
} catch (e) { wrong(e.message); } finally { rmSync(out, { recursive: true, force: true }); }
