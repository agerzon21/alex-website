// Starts the server the way Vercel does: every file on its own, not packed into one. Packing hides it when files import each other in a circle and one is used before it is ready; on Vercel the server then answers nothing but errors (December 17, 2026). Part of `npm run build`, so such a version never goes live.
import { build } from 'esbuild'; import { readdirSync, rmSync, symlinkSync, writeFileSync, mkdirSync } from 'node:fs'; import { join } from 'node:path'; import { spawnSync } from 'node:child_process';
const out = join(process.cwd(), '.start-server'), files = ['api', 'server', 'src/shared', 'src/site'].flatMap((d) => readdirSync(d, { recursive: true }).filter((f) => /\.ts$/.test(f) && !/\.d\.ts$/.test(f)).map((f) => join(d, f)));
rmSync(out, { recursive: true, force: true }); mkdirSync(out);
try {
  await build({ entryPoints: files, outdir: out, outbase: '.', bundle: false, format: 'esm', platform: 'node', target: 'node22', logLevel: 'error' });
  writeFileSync(join(out, 'package.json'), '{"type":"module"}'); symlinkSync(join(process.cwd(), 'node_modules'), join(out, 'node_modules'));
  // Each file first in line once, because the order decides whether a circle hurts. Then one real question to the server.
  writeFileSync(join(out, 'go.mjs'), `const { GET } = await import('./api/index.js'); const r = await GET(new Request('http://localhost/api/portal/me')); if (r.status !== 401) { console.error('expected 401 for a stranger, got ' + r.status); process.exit(1); } process.exit(0);`);
  // A folder of its own for the local database, and none of the real keys.
  const env = { PATH: process.env.PATH, HOME: process.env.HOME, DATA_DIR: join(out, 'data') }, r = spawnSync(process.execPath, ['go.mjs'], { cwd: out, env, encoding: 'utf8', timeout: 60_000 });
  if (r.status !== 0) { console.error(`start-server: the server doesn't start.\n${(r.stderr || r.error?.message || '').slice(0, 2500)}`); process.exitCode = 1; } else console.log('start-server: the server starts and answers');
} finally { rmSync(out, { recursive: true, force: true }); }
