import { build, transformWithEsbuild, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

/** What src/server.tsx offers. */
interface Page { path: string }
interface Server { PAGES: Page[]; NOT_FOUND: Page; drawApp(): string; drawSalon(): string; DEMO_PATHS: string[]; drawDemo(path: string): string; demoHead(path: string): { title: string; text: string }; demoGaps(): string[]; drawPage(p: Page): string; drawReach(): string; drawReviews(): string; callsNote(): string; headOf(p: Page): string; homeData(): string; greet(): string; sitemap(fine?: { path: string; changed: string }[]): string }

/**
 * Tells the browser to run nothing but our own files and exactly the scripts that stand in the page now. The admin and the client pages have the same in vercel.json.
 * Something from another company, such as a Google tag, has to be allowed here first.
 */
const locked = (html: string) => {
  const own = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => ` 'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`).join('')
  if (!html.includes('<meta charset="UTF-8" />')) throw new Error('prerender: a page has no charset line, so the rule about scripts has no place')
  return html.replace('<meta charset="UTF-8" />', (m) => `${m}\n    <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'${own}; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'" />`)
}

/**
 * Pieces that aren't on every page, and how their styles begin. Each piece is always drawn into the HTML (a project: its place on the stage), so where it isn't, its styles can't match anything and stay out of the page.
 * A piece that comes back, such as the card for calls, brings them along again by itself.
 */
const PIECES: [there: string, styles: string][] = [['class="ib"', 'ib'], ['class="bands"', 'bands|bd'], ['id="reach-card"', 'reach-card|reach-head|reach-tel|reach-note|quickly'], ['class="proof"', 'proof(?!-)|read'], ['data-ad="film"', 'film|fan|tile|blank|on-paper'], ['class="how-it"', 'how-it|proof-it']]
const WORLDS: [there: string, styles: string][] = [['data-id="wellinhaled"', 'inhaled|vapes?|lab'], ['data-id="whathelped"', 'helped|cap|log'], ['data-id="grumpyshib"', 'grumpy|give'], ['data-id="duotrackr"', 'duo'], ['data-id="neptolab"', 'nepto|lineup']]
/** The styles without the rules for these names. What stands in brackets, such as :not(.log), doesn't count: the rest of it may still match. */
const without = (css: string, names: RegExp): string => {
  let kept = ''
  for (let i = 0; i < css.length;) {
    // One rule or one block such as @media, up to its last bracket. Text in quotes may hold brackets too.
    let open = -1, deep = 0, quote = '', j = i
    for (; j < css.length; j++) {
      const c = css[j]
      if (quote) { if (c === '\\') j++; else if (c === quote) quote = '' }
      else if (c === '"' || c === "'") quote = c
      else if (c === '{') { if (!deep++) open = j }
      else if ((c === '}' && !--deep) || (c === ';' && !deep)) break
    }
    const head = css.slice(i, Math.max(open, i)), body = css.slice(open + 1, j), whole = css.slice(i, j + 1)
    i = j + 1
    // An animation that begins with a piece's name and a dash, such as bd-drop, goes with it. Others, such as tile, may belong to something else.
    if (/^\s*@keyframes/.test(head) && /-/.test(head.trim().slice(11)) && names.test(`.${head.trim().split(/\s+/)[1]}`)) continue
    if (open < 0 || /^\s*@(?!media|supports|container)/.test(head)) kept += whole
    else if (/^\s*@/.test(head)) { const rest = without(body, names); if (rest.trim()) kept += `${head}{${rest}}` }
    else {
      // The commas between selectors, not those inside :is(...). What is inside is blanked out for the test.
      let deep = 0
      const flat = [...head].map((c) => { if (c === ')') deep--; const out = deep ? ' ' : c; if (c === '(') deep++; return out }).join('')
      let at = 0
      const left = flat.split(',').map((one) => { const from = at; at += one.length + 1; return names.test(one) ? '' : head.slice(from, at - 1) }).filter(Boolean)
      if (left.length) kept += `${left.join(',')}{${body}}`
    }
  }
  return kept
}
/** The page with the styles of only those pieces that are on it. */
const slim = (html: string) => {
  const drawn = html.replace(/<style>[\s\S]*?<\/style>/g, ''), gone = [...PIECES, ...(drawn.includes('<div id="root"') ? WORLDS : [])].filter(([there]) => !drawn.includes(there)).map(([, styles]) => styles)
  return gone.length ? html.replace(/(<style>)([\s\S]*?)(?=<\/style>)/g, (_, tag, css) => tag + without(css, new RegExp(`(\\.|\\[data-ad=)(${gone.join('|')})(?![a-z])`))) : html
}

/**
 * What clients wrote and Alex approved (server/reviews.ts), for gerz.dev/reviews (src/pages/reviews.tsx). Only the real site's build asks the real site; REVIEWS_FROM names another, such as a copy on this Mac.
 * Nothing there, or no answer in time: no page and no link to it, never a failed build. A hidden review is gone with the next build (the admin can ask for one, see `rebuild` in server/reviews.ts).
 */
async function approved() {
  const from = (process.env.REVIEWS_FROM ?? (process.env.VERCEL_ENV === 'production' ? 'https://www.gerz.dev' : '')).replace(/\/$/, '')
  if (!/^https?:\/\/[^/]+$/.test(from)) return undefined
  try {
    const r = await fetch(`${from}/api/reviews`, { signal: AbortSignal.timeout(10_000) }), j = await r.json() as { reviews?: unknown; changed?: unknown }
    if (!r.ok || !Array.isArray(j.reviews)) throw new Error(`it answered ${r.status}`)
    type R = { name: string; stars: number; text: string; month: string }
    const reviews = (j.reviews as Partial<R>[]).filter((x): x is R => !!x && typeof x.name === 'string' && typeof x.text === 'string' && typeof x.month === 'string' && Number.isInteger(x.stars)).map(({ name, stars, text, month }) => ({ name, stars, text, month }))
    console.log(`prerender: ${reviews.length} approved reviews from ${from}`)
    return { reviews, changed: typeof j.changed === 'string' ? j.changed : null }
  } catch (e) { console.warn(`prerender: no reviews from ${from}, so no page for them: ${(e as Error).message}`); return undefined }
}

/**
 * Puts real text into every public page while the site is built, so search engines, AI assistants and slow phones get it in the first answer.
 * - index.html and the pages for ads are drawn from src/App.tsx; the browser then takes them over (src/main.tsx).
 * - The pages in src/pages/list.ts are finished HTML, made from the template pages/page.html.
 * The example at /examples/salon is drawn from src/examples/salon. Search engines are asked to leave it alone, so it is not in the sitemap.
 * It also writes sitemap.xml and 404.html.
 */
export const prerender = (): Plugin => {
  let out = '', root = '', building = false
  const fill = (html: string, s: Server, p: Page) => html.replace('<!--head-->', () => s.headOf(p)).replace('<!--page-->', () => s.drawPage(p))
  return {
    name: 'prerender',
    configResolved(c) { root = c.root; out = path.resolve(c.root, c.build.outDir); building = c.command === 'build' },
    // In every page that asks for it, also while developing.
    async transformIndexHtml(html, at) {
      // While developing, /build opens the page for the film like the live site does: vercel.json knows the campaign's name.
      if (at.server && at.originalUrl?.startsWith('/build')) {
        const { rewrites } = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8')) as { rewrites: { destination: string; has?: { value: string }[] }[] }, ad = new URL(at.originalUrl, 'http://x').searchParams.get('utm_campaign')
        if (rewrites.some((r) => r.destination === '/pages/build-film.html' && r.has?.[0].value === ad)) html = html.replace('<div id="root">', '<div id="root" data-page="film">')
      }
      if (!html.includes('<!--early-->')) return html
      const { code } = await transformWithEsbuild(fs.readFileSync(path.join(root, 'src/early.js'), 'utf8'), 'early.js', { minify: true, target: 'es2015' })
      return html.replace('<!--early-->', () => `<script>${code.trim()}</script>`)
    },
    configureServer(server) {
      // The reading pages look the same while developing. The home page starts empty there, as before.
      server.middlewares.use(async (req, res, next) => {
        const at = (req.url ?? '').split('?')[0].replace(/(.)\/$/, '$1')
        if (!/^\/(sitemap\.xml|404|[a-z-]+|work\/[a-z-]+)$/.test(at) || /^\/(api|admin|login|portal|build|privacy|support|terms|examples|demo)\b/.test(at)) return next()
        try {
          const s = await server.ssrLoadModule('/src/server.tsx') as Server
          if (at === '/sitemap.xml') { res.setHeader('content-type', 'application/xml'); return res.end(s.sitemap()) }
          const p = at === '/404' ? s.NOT_FOUND : s.PAGES.find((x) => x.path === at)
          if (!p) return next()
          res.setHeader('content-type', 'text/html; charset=utf-8')
          res.end(await server.transformIndexHtml(at, fill(fs.readFileSync(path.join(root, 'pages/page.html'), 'utf8'), s, p)))
        } catch (e) { next(e) }
      })
    },
    async closeBundle() {
      if (!building) return
      // Each copy of the project has its own place here: worktrees share node_modules, and two builds at once emptied each other's.
      const tmp = path.join(root, `node_modules/.cache/gerz-pages-${createHash('sha256').update(root).digest('hex').slice(0, 8)}`)
      await build({ configFile: false, root, logLevel: 'warn', plugins: [react()], build: { ssr: 'src/server.tsx', outDir: tmp, emptyOutDir: true, copyPublicDir: false, minify: false, rollupOptions: { output: { entryFileNames: 'server.mjs' } } } })
      // ads.ts decides once, when it loads, which page this is. So each one gets its own copy.
      const load = async (ad?: string): Promise<Server> => { (globalThis as { ADS_PAGE?: string }).ADS_PAGE = ad; return import(`${pathToFileURL(path.join(tmp, 'server.mjs')).href}?${Date.now()}-${ad ?? 'home'}`) }
      const read = (f: string) => fs.readFileSync(path.join(out, f), 'utf8'), write = (f: string, s: string) => { fs.mkdirSync(path.dirname(path.join(out, f)), { recursive: true }); fs.writeFileSync(path.join(out, f), f.endsWith('.html') ? locked(slim(s)) : s) }
      const must = (html: string, a: string, b: string) => { if (!html.includes(a)) throw new Error(`prerender: "${a}" is missing in the page`); return html.replace(a, () => b) }
      // The one font every page needs starts loading with the page, not after the style sheet: the one for phones or the other, as in archivo.css.
      const font = (name: string, media: string) => {
        const f = fs.readdirSync(path.join(out, 'assets')).find((f) => f.startsWith(`${name}-`) && f.endsWith('.woff2'))
        if (!f) throw new Error(`prerender: the font ${name} is missing`)
        return `<link rel="preload" as="font" type="font/woff2" href="/assets/${f}" media="${media}" crossorigin />`
      }
      const fonts = font('archivo-phone', '(max-width: 500px), (max-height: 500px)') + font('archivo-core', '(min-width: 501px) and (min-height: 501px)')
      // The styles travel inside the page: one trip to the server less before anything shows, and they are checked again together with the page anyway.
      const early = (html: string) => must(html, '<!--font-->', fonts)
        .replace(/<link rel="stylesheet"[^>]*href="\/(assets\/[^"]+\.css)"[^>]*>/g, (_, f) => `<style>${read(f).trim()}</style>`)
        // The words and the first photo go ahead of the scripts.
        .replace(/<script type="module" crossorigin src=/g, '<script type="module" fetchpriority="low" crossorigin src=').replace(/<link rel="modulepreload" crossorigin/g, '<link rel="modulepreload" fetchpriority="low" crossorigin')

      // On a phone only the first two projects are on the first screen. Pictures after them wait for early.js, so they don't slow those down.
      // On the page for the film even these two stand below it. Their pictures are lazy there, so the film's own phones come first.
      const BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=='
      const hold = (html: string, below = false) => {
        const at = html.split('<article').slice(0, 3).join('<article').length
        const top = below ? html.slice(0, at).replace(/(<article[\s\S]*)/, (two) => two.replace(/<img /g, '<img loading="lazy" ')) : html.slice(0, at)
        return `${top}${html.slice(at).replace(/<img [^>]*>/g, (img) => !/ src="[^"]+\.(webp|png|jpg)"/.test(img) ? img : img.replace(/ srcSet="/i, ' data-srcset="').replace(/ src="([^"]+)"/, ` src="${BLANK}" data-src="$1"`))}</div><script>early.later()</script>`
      }

      ;(globalThis as { GERZ_REVIEWS?: unknown }).GERZ_REVIEWS = await approved()
      const s = await load()
      const home = must(must(early(read('index.html')), '<div id="root"></div>', `<div id="root" data-page="">${hold(s.drawApp())}${s.greet()}`), '<!--data-->', s.homeData())
      write('index.html', home)
      // One page per ad campaign, so the right headline is there before anything else. vercel.json picks it by utm_campaign.
      // Its styles also cover projects that Google doesn't let ads lead to. Those never appear there, so their names go too. What stands there instead must not be the name of a class in use.
      const ads = early(read('pages/build.html')), unnamed = (html: string) => html.replace(/<style>[\s\S]*?<\/style>/g, (css) => css.replace(/wellinhaled|inhaled|grumpyshib|grumpy|duotrackr|whathelped|vapes?/g, 'left-out'))
      for (const ad of ['any', 'Booking-sites', 'App-ideas', 'New-website', 'film']) {
        const html = unnamed(slim(must(ads, '<div id="root"></div>', `<div id="root" data-page="${ad}">${hold((await load(ad)).drawApp(), ad === 'film')}`)))
        // The photo that loads first on the other pages isn't on these two.
        write(ad === 'any' ? 'pages/build.html' : `pages/build-${ad.toLowerCase()}.html`, ad === 'App-ideas' || ad === 'film' ? html.replace(/\s*<link rel="preload" as="image"[^>]*>/, '').replace(/(<meta name="theme-color" content=)"#0b0e17"/, ad === 'film' ? '$1"#f8f7f2"' : '$&') : html)
      }

      // The example has its own letters and colors. They travel inside the page as well.
      const letters = fs.readdirSync(path.join(out, 'assets')).filter((f) => /^(caprasimo|hanken-500)-.*\.woff2$/.test(f))
      if (letters.length !== 2) throw new Error('prerender: the fonts of the salon are missing')
      write('pages/salon.html', must(must(read('pages/salon.html'), '<div id="root"></div>', `<div id="root">${s.drawSalon()}</div>`), '<!--font-->', letters.map((f) => `<link rel="preload" as="font" type="font/woff2" href="/assets/${f}" crossorigin />`).join(''))
        .replace(/<link rel="stylesheet"[^>]*href="\/(assets\/[^"]+\.css)"[^>]*>/g, (_, f) => `<style>${read(f).trim()}</style>`))

      // The demos for calls (src/demo): drawn like the salon, each at its own address, and never shown to search engines. Not slimmed: their own class names may sound like pieces of the home page.
      const gaps = s.demoGaps(), { rewrites: routes } = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8')) as { rewrites: { source: string; destination: string }[] }
      for (const at of s.DEMO_PATHS) if (!routes.some((r) => r.source === at && r.destination === `${at}/index.html`)) gaps.push(`vercel.json has no address for ${at}`)
      if (gaps.length) throw new Error(`prerender: the demos aren't complete: ${gaps.join('; ')}`)
      const demo = early(read('pages/demo.html')), esc = (x: string) => x.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
      for (const at of s.DEMO_PATHS) {
        const h = s.demoHead(at), f = path.join(out, at.slice(1), 'index.html')
        fs.mkdirSync(path.dirname(f), { recursive: true })
        fs.writeFileSync(f, locked(must(demo, '<div id="root"></div>', `<div id="root">${s.drawDemo(at)}</div>`).replace(/<title>[^<]*<\/title>/, () => `<title>${esc(h.title)}</title>`).replace(/(<meta name="description" content=")[^"]*/, (_, a) => a + esc(h.text))))
      }
      fs.rmSync(path.join(out, 'pages/demo.html'))

      const page = early(read('pages/page.html'))
      // Ads also lead to the pages about prices and services, so the name Google doesn't let ads lead to isn't in their styles either.
      for (const p of s.PAGES) { const html = fill(page, s, p); write(`${p.path.slice(1)}/index.html`, p.path.startsWith('/work/') ? html : html.replace(/<style>[\s\S]*?<\/style>/g, (css) => css.replace(/well-inhaled/g, 'left-out'))) }
      write('404.html', fill(page, s, s.NOT_FOUND))
      // The pages with the fine print are plain files in public/. They get the letters, the header and the footer of the reading pages, without the name Google doesn't let ads lead to.
      const dress = fonts + [...page.matchAll(/<style>[\s\S]*?<\/style>/g)].join('').replace(/well-inhaled/g, 'left-out') + `<style>${fs.readFileSync(path.join(root, 'src/site/glow.css'), 'utf8').replace(/\/\*[\s\S]*?\*\/\s*/g, '')}</style>`
      for (const n of ['support', 'terms', 'privacy']) fs.writeFileSync(path.join(out, n, 'index.html'), slim(must(read(`${n}/index.html`), '<!--site-->', dress).replace('<!--reach-->', s.drawReach).replace('<!--reviews-->', s.drawReviews).replace('<!--calls-->', s.callsNote)))
      // They can be found too (QA sweep 2), each with the day of its "Updated December 18, 2026." line. A page without that line stays out rather than get a made-up day.
      const fine = ['support', 'terms', 'privacy'].flatMap((n) => { const d = read(`${n}/index.html`).match(/Updated ([A-Z][a-z]+ \d{1,2}, \d{4})\./)?.[1], t = d ? new Date(`${d} 12:00 UTC`) : null; return t && !isNaN(+t) ? [{ path: `/${n}`, changed: t.toISOString().slice(0, 10) }] : []; })
      write('sitemap.xml', s.sitemap(fine))
      fs.rmSync(path.join(out, 'pages/page.html'))
      fs.rmSync(tmp, { recursive: true, force: true })
      console.log(`prerendered: home, build, 404, ${s.PAGES.length} pages and ${s.DEMO_PATHS.length} demo pages`)
    },
  }
}
