/**
 * Makes the pictures people see when somebody sends a link to the site (og:image), 1200 x 630, from the finished site and its project pictures.
 *   npm run build && node scripts/share.mjs [word]     all of them, or only those whose name contains the word
 * Messages show them about 300 px wide, and some apps cut a square out of the middle. So what matters stands in the middle 630 px, in big letters.
 * Apps keep a picture for a long time. When all change, raise ROUND, or give a single one its own `round`, run this, and change the names in the pages; check-pages.mjs finds the ones forgotten.
 * Needs Playwright with its browser, which isn't part of this project: PLAYWRIGHT=<folder with node_modules and browsers>. Without it, the copy of the phone tests is used.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import { dollars, PACKAGES, RUNS } from '../src/site/pricing.ts';

const ROUND = 2, HERE = path.resolve(import.meta.dirname, '..'), DIST = path.join(HERE, 'dist'), only = process.argv[2] ?? '';
const [SITE, , APP] = PACKAGES;
if (!fs.existsSync(path.join(DIST, 'index.html'))) { console.error('share: run npm run build first.'); process.exit(1); }

/* ---------- The pieces ---------- */
const phones = (...l) => `<div class="phones">${l.map((s) => `<div class="ph${s.startsWith('data:') ? ' bar' : ''}"><img src="${s}"></div>`).join('')}</div>`;
const win = (src, host) => `<div class="win"><p><i></i><i></i><i></i><span>${host}</span></p><img src="${src}"></div>`;
const list = (yes, no = []) => `<ul class="list">${yes.map((t) => `<li><b><svg viewBox="0 0 24 24"><path d="M5 12.500l5 5L19.500 7"/></svg></b>${t}</li>`).join('')}${no.map((t) => `<li class="no"><b></b>${t}</li>`).join('')}</ul>`;
const INK = '#0b0e17', PAPER = '#f7f0e3';

/** `say`: one short line, as it breaks. `art`: what stands below it, or a function that photographs the finished site. */
const PICTURES = {
  home: { say: ['These all started', 'as an idea.'], art: (b) => strips(b, '/', ['spysocial', 'vero', 'whathelped']) },
  build: { say: ['You have the idea.', "We'll build it."], round: 3, art: (b) => strips(b, '/build', ['vero', 'spysocial']) },
  salon: { whole: salon },
  prices: { say: [`A website from ${dollars(SITE.from)},`, 'paid once.'], color: INK, art: `<div class="tags">${[[SITE.from, 'A website', '#6f7f4e', '#fff'], [RUNS.from, 'With booking', '#3a3580', '#fff'], [APP.from, 'An app', '#f39a1d', '#10131c']].map(([n, t, c, on]) => `<div style="background:${c};color:${on}"><small>from</small><b>${dollars(n)}</b><span>${t}</span></div>`).join('')}</div>` },
  booking: { say: ['Your own booking site,', 'or just an app?'], color: '#1d6b52', art: async (b) => phones(...await booking(b)) },
  photographers: { say: ['Photos, contracts and', 'payments in one place'], color: '#5f6e43', art: win('/play/vcam-p.webp', 'vero.photography') },
  yours: { say: ['Who owns', 'your website?'], color: PAPER, art: list(['The address', 'The design', 'The code', 'The accounts']) },
  'leave-wix': { say: ['Leave Wix,', 'keep your address'], color: PAPER, art: list(['Your address', 'Your words', 'Your photos'], ['The design']) },
  'designer-gone': { say: ['Web designer', 'disappeared?'], color: PAPER, art: list(['The domain', 'The hosting', 'The files', 'The Google profile']) },
  review: { say: ['Free website review,', 'in about a minute'], color: PAPER, art: list(['Phone layout', 'Speed', 'Being found', 'Contact paths']) },
  seo: { say: ['Can people', 'find you?'], color: PAPER, art: `<div class="seek"><p><svg viewBox="0 0 24 24"><circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500 21 21"/></svg>who can fix my roof</p><b>A page that answers it</b><b>A profile that is right</b></div>` },
  apps: { say: ['What does an app', 'for a business cost?'], color: '#b9460f', art: phones('/play/a-online.webp', '/play/b-item.webp') },
  spysocial: { say: ['A party game, built', 'by one person'], color: '#2f5fb3', art: phones('/play/a-lobby.webp', '/play/b-fake.webp') },
  'what-helped': { say: ['A private log that', 'needs no account'], color: '#0a7784', art: phones('/shots/what-helped-today.webp', '/shots/what-helped-calendar.webp') },
  'well-inhaled': { say: ['Thousands of facts,', 'easy to compare'], color: '#3a3580', art: win('/shots/well-inhaled-home.webp', 'wellinhaled.com') },
};

const CSS = `@font-face{font-family:A;src:url(data:font/woff2;base64,${fs.readFileSync(path.join(HERE, 'src/site/fonts/archivo-core.woff2'), 'base64')});font-weight:100 900;font-stretch:62% 125%}
*{box-sizing:border-box;margin:0;padding:0}body{position:relative;width:1200px;height:630px;overflow:hidden;background:${INK};color:#fff;font:600 30px/1.1 A}
h1{position:absolute;top:38px;left:50%;transform:translateX(-50%);white-space:nowrap;text-align:center;font-size:84px;line-height:1;font-weight:780;font-stretch:88%;letter-spacing:-.025em}
.art{position:absolute;inset:240px 0 10px;overflow:hidden;border-top:2px solid #fff}.ribbon{position:absolute;inset:auto 0 0;height:10px;display:flex}.ribbon i{flex:1}
.strips{display:flex;height:100%;background:#fff;gap:2px}.strips img{flex:1 1 0;min-width:0;height:100%;object-fit:cover}
.phones{display:flex;justify-content:center;gap:34px;padding-top:34px}.ph{width:262px;padding:9px;border-radius:40px;background:#07080c;box-shadow:0 0 0 2px #4b5160,0 20px 50px rgba(5,7,14,.45)}.ph+.ph{margin-top:34px}.ph.bar{background:#3d0c24;border:9px solid #07080c;padding:28px 0 0}.ph.bar img{border-radius:0 0 30px 30px}.ph img{display:block;width:100%;border-radius:32px}
.win{width:760px;margin:34px auto 0;border-radius:14px;overflow:hidden;background:#e8e9ed;box-shadow:0 20px 50px rgba(5,7,14,.45)}.win p{display:flex;align-items:center;gap:9px;height:44px;padding:0 18px;color:#555d6c;font-size:20px}.win i{width:13px;height:13px;border-radius:50%;background:#b9bec9}.win span{flex:1;text-align:center;padding-right:60px}.win img{display:block;width:100%}
.list{width:540px;margin:20px auto 0;color:#10131c;list-style:none;font-size:46px;font-weight:700;letter-spacing:-.015em}.list li{display:flex;align-items:center;gap:22px;height:83px;border-bottom:3px solid #10131c}.list li:last-child{border:0}.list b{width:46px;height:46px;border-radius:10px;border:4px solid #10131c;background:#ffb938}.list svg{display:block;width:38px;fill:none;stroke:#10131c;stroke-width:4}.list .no{color:#737885}.list .no b{background:none;border-color:#737885}
.tags{display:flex;height:100%;justify-content:center}.tags div{flex:0 0 204px;display:flex;flex-direction:column;justify-content:center;gap:8px;padding:0 14px;white-space:nowrap}.tags div:first-child{flex:0 0 498px;padding-left:310px}.tags div:last-child{flex:0 0 498px}.tags small{font-size:32px}.tags b{font-size:68px;font-weight:800;font-stretch:80%;letter-spacing:-.03em}.tags span{font-size:32px}
.seek{width:590px;margin:38px auto 0;color:#10131c}.seek p{display:flex;align-items:center;gap:18px;height:96px;padding:0 30px;border-radius:48px;background:#fff;box-shadow:0 12px 34px rgba(16,19,28,.16);font-size:45px;font-weight:500;letter-spacing:-.02em;white-space:nowrap}.seek svg{width:46px;flex:none;fill:none;stroke:#2b4fd8;stroke-width:3;stroke-linecap:round}.seek b{display:block;margin:34px 0 0 30px;padding-left:20px;border-left:6px solid #ffb938;color:#2447c4;font-size:45px;font-weight:700;letter-spacing:-.02em}`;
const RIBBON = [['#f39a1d', 23], ['#6f7f4e', 23], ['#3a3580', 15], ['#0a7784', 15], ['#7a5cf0', 8], ['#58b82c', 8], ['#0069b8', 8]].map(([c, w]) => `<i style="background:${c};flex-grow:${w}"></i>`).join('');

/* ---------- Photographs of the finished site ---------- */
const shot = async (p, o) => `data:image/png;base64,${(await p.screenshot(o)).toString('base64')}`;
async function open(b, at, width, height, deviceScaleFactor) {
  const c = await b.newContext({ viewport: { width, height }, deviceScaleFactor, reducedMotion: 'reduce', timezoneId: 'America/New_York' }), p = await c.newPage();
  await p.goto(BASE + at); await p.waitForLoadState('networkidle'); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(1500);
  return p;
}
/** Projects side by side, each as it stands on the first screen of a phone, without its button and the name below its logo. */
async function strips(b, at, ids) {
  const width = 1200 / ids.length, p = await open(b, at, width, 900, 2), all = [];
  await p.addStyleTag({ content: `.strip{height:378px!important}.strip :is(.hit,.name),.strip::before,.strip::after{display:none!important}` });
  for (const id of ids) { const s = p.locator(`.strip[data-id=${id}]`).first(); await s.scrollIntoViewIfNeeded(); await p.waitForTimeout(2500); all.push(await s.screenshot()); }
  await p.context().close(); return `<div class="strips">${all.map((i) => `<img src="data:image/png;base64,${i.toString('base64')}">`).join('')}</div>`;
}
/** The example as it opens, without its two smallest lines, so that the button fits. */
async function salon(b) {
  const p = await open(b, '/examples/salon', 1320, 693, 1);
  await p.addStyleTag({ content: '.hero :is(.lead,.soon){display:none}' }); await p.waitForTimeout(300);
  const img = await p.screenshot(); await p.context().close(); return img;
}
/** The example salon on a phone: the first screen, and choosing a time. */
async function booking(b) {
  const p = await open(b, '/examples/salon', 390, 780, 2), first = await shot(p);
  await p.click('.hero .go');
  for (const _ of ['what', 'who']) { await p.waitForTimeout(900); await p.locator('.choices label').first().click(); await p.locator('.bar .go').click(); }
  await p.waitForTimeout(1500);
  const second = await shot(p); await p.context().close(); return [first, second];
}

/* ---------- Making them ---------- */
const main = path.dirname(path.resolve(HERE, execFileSync('git', ['rev-parse', '--git-common-dir'], { cwd: HERE, encoding: 'utf8' }).trim()));
const KIT = path.resolve(process.env.PLAYWRIGHT ?? path.join(main, 'docs/redesign/tests/phone/pw')), browsers = path.join(KIT, 'browsers'), shell = fs.readdirSync(browsers).find((f) => f.startsWith('chromium_headless_shell'));
const exe = fs.readdirSync(path.join(browsers, shell), { recursive: true }).find((f) => path.basename(f) === 'chrome-headless-shell');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' }, ROUTES = { '/': '/index.html', '/build': '/pages/build.html', '/examples/salon': '/pages/salon.html', '/blank': null };
const server = createServer((q, r) => {
  const at = new URL(q.url, 'http://x').pathname, f = path.join(DIST, ROUTES[at] ?? at);
  if (at === '/blank') return r.writeHead(200, { 'content-type': 'text/html' }).end('');
  if (!f.startsWith(DIST) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return r.writeHead(404).end();
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream' }).end(fs.readFileSync(f));
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const BASE = `http://127.0.0.1:${server.address().port}`, b = await createRequire(path.join(KIT, 'x.js'))('playwright').chromium.launch({ executablePath: path.join(browsers, shell, exe), args: ['--in-process-gpu'] });
try {
  const p = await b.newPage({ viewport: { width: 1200, height: 630 } });
  for (const [name, { say, art, color = INK, whole, round = ROUND }] of Object.entries(PICTURES)) {
    if (!name.includes(only)) continue;
    const inside = whole ? `<img src="data:image/png;base64,${(await whole(b)).toString('base64')}" style="display:block;width:1200px">` : `<h1>${say.join('<br>')}</h1><div class="art" style="background:${color}">${typeof art === 'string' ? art : await art(b)}</div><div class="ribbon">${RIBBON}</div>`;
    await p.goto(`${BASE}/blank`); await p.setContent(`<style>${CSS}</style>${inside}`, { waitUntil: 'networkidle' });
    await p.evaluate(async () => {
      await document.fonts.ready; await Promise.all([...document.images].map((i) => i.decode()));
      const h = document.querySelector('h1'); if (!h) return; let s = 84; while (h.offsetWidth > 594) h.style.fontSize = `${--s}px`;
      h.style.top = `${(240 - h.offsetHeight) / 2 - 2}px`;
    });
    const file = path.join(HERE, `public/shots/share-${name}-${round}.jpg`);
    let quality = 88; do { await p.screenshot({ path: file, type: 'jpeg', quality }); quality -= 6; } while (fs.statSync(file).size > 200_000 && quality > 50);
    console.log(path.relative(HERE, file), `${Math.round(fs.statSync(file).size / 1000)} KB`);
  }
} finally { await b.close(); server.close(); }
