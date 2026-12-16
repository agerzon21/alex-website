// Keeps the files of earlier releases for a week. For some seconds after a release a visitor can still get the old page, and an open tab stays old for hours:
// without this, the files it asks for are gone and the page doesn't start. /kept.json lists them: 0 is in use now, a number is when a file was last in use.
// It must never stop a release, so whatever goes wrong here is only said.
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
const SITE = process.env.KEEP_FROM ?? 'https://www.gerz.dev', WEEK = 7 * 86_400_000, MOST = 600, ROOM = 40e6, now = Date.now();
const list = Object.fromEntries(readdirSync('dist/assets').map((f) => [f, 0]));
if (process.env.VERCEL || process.env.KEEP_FROM) {
  try {
    const stop = AbortSignal.timeout(40_000), get = async (path) => { const r = await fetch(SITE + path, { signal: stop, redirect: 'error' }); if (!r.ok) throw new Error(`${path} ${r.status}`); return r; };
    const old = Object.entries(await (await get('/kept.json')).json()).map(([f, t]) => [f, Number(t) || now])
      .filter(([f, t]) => /^[\w-]+(\.[\w-]+)+$/.test(f) && !existsSync(`dist/assets/${f}`) && now - t < WEEK).sort((a, b) => b[1] - a[1]).slice(0, MOST);
    let size = 0, kept = 0;
    for (let i = 0; i < old.length && size < ROOM; i += 8) await Promise.all(old.slice(i, i + 8).map(async ([f, t]) => {
      try {
        const r = await get(`/assets/${f}`), data = Buffer.from(await r.arrayBuffer());
        if (/text\/html/.test(r.headers.get('content-type') ?? '')) return;
        writeFileSync(`dist/assets/${f}`, data); list[f] = t; size += data.length; kept++;
      } catch (e) { console.warn('keep-old: left out', f, e.message); }
    }));
    console.log(`keep-old: ${kept} files of earlier releases, ${(size / 1e6).toFixed(1)} MB`);
  } catch (e) { console.warn('keep-old: nothing kept,', e.message); }
}
writeFileSync('dist/kept.json', JSON.stringify(list));
