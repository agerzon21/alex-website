/**
 * Reads the finished site in dist the way a search engine does, and stops the build when something is broken.
 * Runs at the end of `npm run build`, or alone with `npm run check:pages [folder]`. It needs no packages and no internet.
 * `node check-pages.mjs dist weigh` writes down what the pages for ads weigh now (weights.json). From then on that counts as agreed.
 */
import fs from 'node:fs'
import path from 'node:path'
import { brotliCompressSync, constants } from 'node:zlib'

const DIST = path.resolve(process.argv[2] ?? 'dist'), ORIGIN = 'https://www.gerz.dev'
const problems = [], bad = (page, what) => problems.push(`${page}: ${what}`)
const file = (p) => path.join(DIST, p), has = (p) => fs.existsSync(file(p)) && fs.statSync(file(p)).isFile(), read = (p) => fs.readFileSync(file(p), 'utf8')
if (!has('index.html')) { console.error(`check-pages: no finished site in ${DIST}. Run npm run build first.`); process.exit(1) }

/* ---------- Reading a page ---------- */
const plain = (s) => s.replace(/<[^>]+>/g, '').replace(/&#x27;|&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
const tags = (html, name) => [...html.matchAll(new RegExp(`<${name}(?=[\\s>/])((?:[^>"']|"[^"]*"|'[^']*')*)>`, 'gi'))].map(([, a]) => Object.fromEntries([...a.matchAll(/([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)].map((m) => [m[1].toLowerCase(), plain(m[2] ?? m[3] ?? m[4] ?? '')])))
function look(f) {
  const html = read(f), all = html.replace(/<!--[\s\S]*?-->/g, ''), body = all.slice(all.search(/<body/i)).replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ''), meta = tags(all, 'meta'), link = tags(all, 'link')
  const named = (n) => meta.filter((m) => (m.name ?? m.property) === n).map((m) => m.content)
  return { f, html, body, meta, link, named, titles: [...all.replace(/<svg[\s\S]*?<\/svg>/g, '').matchAll(/<title>([\s\S]*?)<\/title>/gi)].map((m) => plain(m[1])), canonical: link.filter((l) => l.rel === 'canonical').map((l) => l.href), noindex: named('robots').some((r) => /noindex/.test(r)), ids: [...body.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]) }
}

/* ---------- Which pages there are ---------- */
/** Pages that exist only once there is something to show: /reviews once Alex approved one (src/pages/reviews.tsx). Until then the address is a 404. */
const SOMETIMES = ['/reviews']
/** What clients wrote stands in these, word for word. Their words may name any price or phrase, so the rules about our own words skip them (Google's words for ads still count). */
const theirs = (html) => html.replace(/<blockquote data-theirs[^>]*>[\s\S]*?<\/blockquote>/g, '')
const vercel = JSON.parse(fs.readFileSync(new URL('./vercel.json', import.meta.url), 'utf8')), routes = new Map(), ads = new Set()
for (const r of vercel.rewrites) {
  if (r.destination.startsWith('/api/')) continue
  if (!has(r.destination)) { if (!SOMETIMES.includes(r.source)) bad('vercel.json', `${r.source} leads to ${r.destination}, which isn't in the build`); continue }
  if (r.source === '/build') ads.add(r.destination.slice(1))
  if (!r.has) routes.set(r.source, r.destination.slice(1))
}
routes.set('/', 'index.html')
if (ads.size !== 5) bad('/build', `expected five versions (four campaigns and a general one), found ${ads.size}`)
const LEGAL = ['/privacy', '/support', '/terms'] // Plain files in public/, for clients rather than for search.
// The demos for calls (src/demo) are for Alex to show, not for search engines.
const DEMO = [...routes.keys()].filter((p) => /^\/demo(\/|$)/.test(p))
const PRIVATE = ['/admin', '/login', '/portal', '/as-client', '/build', '/examples/salon', ...DEMO], open = [...routes].filter(([p]) => !PRIVATE.includes(p))
// Finished pages nobody can reach: forgotten in vercel.json.
const walk = (d) => fs.readdirSync(file(d), { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.html') ? [path.join(d, e.name)] : [])
for (const f of walk('.')) if (f !== '404.html' && !/^google[0-9a-f]+\.html$/.test(f) && ![...routes.values(), ...ads].includes(f)) bad(f, 'is in the build, but vercel.json has no address for it')
if (!fs.readdirSync(DIST).some((f) => /^google[0-9a-f]+\.html$/.test(f))) bad('google….html', 'the file that proves the site is ours to Google Search Console is gone')

/* ---------- Older iPhones ---------- */
// Before iOS 16.4, Safari can't read a pattern that looks back, (?<=...) or (?<!...). One of them stops the whole script: no form, no projects.
const scripts = new Set([...routes].filter(([p]) => p !== '/admin').map(([, f]) => f).concat([...ads]).flatMap((f) => read(f).match(/\/assets\/[\w.-]+\.js/g) ?? []))
for (const f of scripts) if (has(f) && /\(\?<[=!]/.test(read(f))) bad(f, 'has a pattern that looks back, (?<=...), and iPhones before iOS 16.4 stop there')

/* ---------- Links and pictures ---------- */
const seen = new Map(), page = (f) => seen.get(f) ?? seen.set(f, look(f)).get(f)
function target(from, href) {
  if (/^(mailto:|tel:|sms:|data:|https?:)/.test(href) && !href.startsWith(ORIGIN)) return
  const u = new URL(href, `${ORIGIN}${from}`), at = u.pathname === '/' ? '/' : decodeURIComponent(u.pathname).replace(/\/$/, ''), f = routes.get(at) ?? (has(at) ? at.slice(1) : null)
  if (!f) return bad(from, `leads to ${at}, which doesn't exist`)
  if (u.hash && f.endsWith('.html') && !page(f).ids.includes(decodeURIComponent(u.hash.slice(1)))) bad(from, `leads to ${at}${u.hash}, but there is no such place on that page`)
}
/** Width and height of a JPEG, read from the file itself. */
function size(f) {
  const b = fs.readFileSync(file(f))
  for (let i = 2; i < b.length - 9;) { const m = b[i + 1], n = b.readUInt16BE(i + 2); if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; i += 2 + n }
  return []
}
/** The picture and words shown when somebody shares the page. scripts/share.mjs makes the pictures. Those of earlier rounds stay for messages that were sent with them. */
function preview(name, p) {
  for (const k of ['og:title', 'og:description', 'og:url', 'og:image', 'og:image:alt', 'twitter:card', 'twitter:image']) if (p.named(k).length !== 1 || !p.named(k)[0]) bad(name, `needs one ${k}`)
  const [image = ''] = p.named('og:image'), f = image.replace(`${ORIGIN}/`, '')
  if (p.named('twitter:image')[0] !== image) bad(name, "twitter:image isn't the same picture as og:image")
  const [, base, round] = f.match(/^(shots\/share-[a-z-]+)-(\d+)\.jpg$/) ?? []
  if (!round || has(`${base}-${+round + 1}.jpg`)) bad(name, `still shows an old picture: ${f}`)
  const [title = ''] = p.named('og:title'), [text = ''] = p.named('og:description')
  if (title.length > 62) bad(name, `og:title has ${title.length} characters, messages cut it after about 60`)
  if (text.length < 40 || text.length > 112) bad(name, `og:description has ${text.length} characters, should be 40 to 112`)
  if (!image.startsWith(`${ORIGIN}/`) || !has(f)) return bad(name, `the shared picture doesn't exist: ${image}`)
  if (size(f).join('x') !== '1200x630') bad(name, `the shared picture should be 1200x630, is ${size(f).join('x')}`)
  if (fs.statSync(file(f)).size > 300_000) bad(name, 'the shared picture is over 300 KB, which WhatsApp may not show')
}
function common(name, at, p) {
  if (p.titles.length !== 1 || !p.titles[0]) bad(name, `needs one title, has ${p.titles.length}`)
  const h1 = tags(p.body, 'h1').length
  if (h1 !== 1) bad(name, `needs one h1, has ${h1}`)
  if (!/<html[^>]*\blang="[a-z-]+"/i.test(p.html)) bad(name, 'says no language')
  if (p.named('viewport').length !== 1) bad(name, 'has no viewport line for phones')
  if (!LEGAL.includes(at)) {
    if (!p.html.slice(0, p.html.search(/<body/i)).includes('window.early')) bad(name, 'lost early.js: links into the page and quick visitors at the forms need it')
    if (/(?:^|[},>])(?:html|:root|\*)\{[^}]*scroll-behavior:\s*smooth/.test(p.html)) bad(name, 'scrolls smoothly from the start, so Safari stops halfway. Use .glide (base.css)')
  }
  for (const i of [...tags(p.body, 'input'), ...tags(p.body, 'textarea')]) if (/data-slot/.test(p.body) && i.type !== 'range' && i.type !== 'checkbox' && !i['data-field']) bad(name, `a form field has no data-field, so early typing in it is lost: ${i['aria-label'] ?? i.name}`)
  const twice = [...new Set(p.ids.filter((x, i) => p.ids.indexOf(x) !== i))]
  if (twice.length) bad(name, `uses an id twice: ${twice.join(', ')}`)
  for (const i of tags(p.body, 'img')) {
    if (!('alt' in i)) bad(name, `a picture has no alt text: ${i.src}`)
    for (const s of [i.src, ...(i.srcset ?? '').split(',').map((x) => x.trim().split(/\s+/)[0])].filter(Boolean)) target(at, s)
  }
  for (const t of ['a', 'link']) for (const l of t === 'a' ? tags(p.body, t) : p.link) if (l.href && l.rel !== 'canonical') target(at, l.href)
  for (const t of ['script', 'source', 'video']) for (const s of tags(p.html, t)) for (const k of ['src', 'srcset', 'poster']) if (s[k]) target(at, s[k].split(/[\s,]/)[0])
}

/* ---------- Structured data: only what Google reads or schema.org knows, spelled right ---------- */
const THING = ['name', 'alternateName', 'description', 'url', 'image', 'sameAs', 'mainEntityOfPage'], WORK = [...THING, 'headline', 'datePublished', 'dateModified', 'author', 'publisher', 'inLanguage', 'about', 'isPartOf']
const KNOWN = {
  WebSite: WORK, WebPage: WORK, CreativeWork: WORK, Article: WORK, Country: THING, BreadcrumbList: ['itemListElement'], ListItem: ['position', 'name', 'item'],
  Person: [...THING, 'jobTitle', 'email', 'knowsAbout'], Organization: [...THING, 'legalName', 'logo', 'email', 'telephone', 'contactPoint', 'founder', 'address'], ContactPoint: ['contactType', 'telephone', 'email', 'areaServed', 'availableLanguage'], PostalAddress: ['addressRegion', 'addressCountry', 'addressLocality', 'postalCode', 'streetAddress'],
  Service: [...THING, 'serviceType', 'provider', 'areaServed', 'offers'], Offer: [...THING, 'price', 'priceCurrency', 'priceSpecification'], PriceSpecification: ['minPrice', 'maxPrice', 'price', 'priceCurrency'], UnitPriceSpecification: ['minPrice', 'maxPrice', 'price', 'priceCurrency', 'unitCode'],
}
const NEEDS = { WebSite: ['name', 'url'], Article: ['headline', 'image', 'datePublished', 'dateModified', 'author'], Person: ['name', 'url'], Organization: ['name', 'url', 'logo'], ListItem: ['position', 'name', 'item'], BreadcrumbList: ['itemListElement'], Service: ['name', 'provider'], PriceSpecification: ['priceCurrency'], UnitPriceSpecification: ['price', 'priceCurrency'] }
const day = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s ?? '') && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s), today = new Date(Date.now() + 14 * 3_600_000).toISOString().slice(0, 10)
const wanted = new Map(), given = new Set()
function data(name, at, p, changed) {
  const blocks = [...p.html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
  if (blocks.length !== 1) return bad(name, `needs one block of structured data, has ${blocks.length}`)
  let top
  try { top = JSON.parse(blocks[0][1]) } catch (e) { return bad(name, `structured data can't be read: ${e.message}`) }
  if (top['@context'] !== 'https://schema.org' || !Array.isArray(top['@graph'])) return bad(name, 'structured data has no context or graph')
  const visit = (o) => {
    if (Array.isArray(o)) return o.forEach(visit)
    if (!o || typeof o !== 'object') return
    const t = o['@type'], keys = Object.keys(o).filter((k) => k[0] !== '@')
    if (!t) { if (o['@id'] && !keys.length) wanted.set(o['@id'], name); else bad(name, `structured data has a part without a type: ${JSON.stringify(o).slice(0, 80)}`); return }
    if (!KNOWN[t]) return bad(name, `structured data uses the type ${t}. Check it at schema.org, then add it to check-pages.mjs`)
    if (o['@id']) given.add(o['@id'])
    for (const k of keys) { if (!KNOWN[t].includes(k)) bad(name, `structured data: ${t} doesn't take "${k}"`); if (o[k] === '' || o[k] == null) bad(name, `structured data: ${t}.${k} is empty`) }
    for (const k of NEEDS[t] ?? []) if (!(k in o)) bad(name, `structured data: ${t} needs "${k}"`)
    for (const k of ['datePublished', 'dateModified']) if (k in o && (!day(o[k]) || o[k] > today)) bad(name, `structured data: ${t}.${k} isn't a real date: ${o[k]}`)
    // 0 only as the price of an offer that is free, such as the review on /review.
    for (const k of ['price', 'minPrice']) if (k in o && !(typeof o[k] === 'number' && (o[k] > 0 || (k === 'price' && o[k] === 0 && t === 'Offer')))) bad(name, `structured data: ${t}.${k} isn't a price: ${o[k]}`)
    for (const k of ['url', 'item', 'image', 'logo', 'mainEntityOfPage']) for (const u of [o[k]].flat()) if (typeof u === 'string' && u.startsWith(ORIGIN)) target(at, u)
    if (t === 'BreadcrumbList') [o.itemListElement].flat().forEach((x, i) => { if (x?.position !== i + 1) bad(name, 'structured data: the breadcrumbs are out of order') })
    keys.forEach((k) => visit(o[k]))
  }
  visit(top['@graph'])
  const article = top['@graph'].find((x) => x['@type'] === 'Article' || x['@type'] === 'WebPage')
  if (article?.dateModified !== changed) bad(name, `the sitemap says it changed on ${changed}, the page says ${article?.dateModified}`)
}

/* ---------- The checks ---------- */
const map = new Map(has('sitemap.xml') ? [...read('sitemap.xml').matchAll(/<url><loc>([^<]+)<\/loc><lastmod>([^<]+)<\/lastmod><\/url>/g)].map((m) => [m[1], m[2]]) : [])
if (!map.size) bad('sitemap.xml', 'is missing or empty')
if (!has('robots.txt') || !read('robots.txt').includes(`Sitemap: ${ORIGIN}/sitemap.xml`)) bad('robots.txt', 'is missing or names no sitemap')
else if (/^Disallow:\s*\/\s*$/m.test(read('robots.txt'))) bad('robots.txt', 'keeps every search engine out')
const titles = new Map(), texts = new Map(), once = (seenIn, what, kind, name) => { if (seenIn.has(what)) bad(name, `has the same ${kind} as ${seenIn.get(what)}`); seenIn.set(what, name) }
for (const [at, f] of open) {
  const p = page(f), url = ORIGIN + at, [title = ''] = p.titles, said = p.named('description'), text = said[0] ?? '', legal = LEGAL.includes(at)
  common(at, at, p)
  if (p.noindex) bad(at, 'tells search engines to stay away')
  once(titles, title, 'title', at); once(texts, text, 'description', at)
  if (title.length < (legal ? 5 : 30) || title.length > 65) bad(at, `title has ${title.length} characters, should be 30 to 65: ${title}`)
  if (said.length !== 1 || text.length < 70 || text.length > 160) bad(at, `needs one description of 70 to 160 characters, has ${said.length} with ${text.length}`)
  if (p.canonical.length !== 1 || p.canonical[0] !== url) bad(at, `canonical should be ${url}, is ${p.canonical.join(', ') || 'missing'}`)
  if (legal) { preview(at, p); continue } // A page everybody can read, but not one to be found by.
  if (!map.has(url)) bad(at, 'is missing in the sitemap')
  if (plain(p.body).split(' ').length < (at === '/reviews' ? 80 : 250)) bad(at, 'has hardly any words in its HTML. Was it drawn at all?')
  preview(at, p)
  if (p.named('og:url')[0] !== url) bad(at, `og:url should be ${url}`)
  data(at, at, p, map.get(url))
}
for (const [url, d] of map) {
  if (!open.some(([at]) => ORIGIN + at === url)) bad('sitemap.xml', `lists ${url}, which isn't a page for search engines`)
  if (!day(d) || d > today) bad('sitemap.xml', `${url} has no real date: ${d}`)
}
for (const [id, name] of wanted) if (!given.has(id)) bad(name, `structured data points to ${id}, which is described nowhere`)

// Every page can be reached by a link from another one.
const linked = new Set(open.flatMap(([at, f]) => tags(page(f).body, 'a').map((a) => a.href ?? '').filter((h) => h.startsWith('/')).map((h) => h.split(/[?#]/)[0]).filter((h) => h !== at)))
for (const [at] of open) if (at !== '/' && !linked.has(at)) bad(at, 'no other page leads here')

if (!has('404.html')) bad('404', 'is missing')
else { routes.set('/404', '404.html'); const p = page('404.html'); common('404', '/404', p); if (!p.noindex) bad('404', 'should say noindex') }
for (const at of PRIVATE) if (routes.has(at) && !page(routes.get(at)).noindex && !vercel.headers.some((h) => new RegExp(`^${h.source}$`).test(at) && h.headers.some((x) => /^x-robots-tag$/i.test(x.key) && /noindex/.test(x.value)))) bad(at, 'should say noindex')

// vercel.json lets the admin and the client pages run only files of their own. A script inside the page would silently not run.
for (const at of ['/admin', '/login', '/portal', '/as-client']) if (routes.has(at)) {
  if (!vercel.headers.some((h) => new RegExp(`^${h.source}$`).test(at) && h.headers.some((x) => x.key === 'Content-Security-Policy'))) bad(at, 'lost its Content-Security-Policy in vercel.json')
  if (/<script(?![^>]*\ssrc=)/i.test(page(routes.get(at)).html)) bad(at, 'has a script inside the page, which its Content-Security-Policy forbids. Put it into a file')
}

// Google bans e-cigarettes and crypto tokens on a page an ad leads to, also one click further.
const NEVER = /well[\s_-]*inhaled|grumpy|shiba?\b|vap(?:e|es|ing)\b|e-?cig|nicotine|crypto/i, MAY = ['/', '/build', '/call', '/privacy', '/support', '/terms', '/login', '/examples/salon']
// The ad pages lead to /call to pick a time for the consultation, so it must stay clean too.
if (routes.has('/call')) { const hit = page(routes.get('/call')).html.match(NEVER); if (hit) bad('/call', `is linked from the pages for ads, but mentions "${hit[0]}"`) }
for (const f of ads) {
  const p = page(f), name = `/build (${f.replace(/^pages\/build-?|\.html$/g, '') || 'general'})`, hit = p.html.match(NEVER)
  common(name, '/build', p)
  preview(name, p)
  if (hit) bad(name, `mentions "${hit[0]}", near: ${p.html.slice(Math.max(0, hit.index - 40), hit.index + 40).replace(/\s+/g, ' ')}`)
  if (!p.noindex) bad(name, 'should say noindex')
  if (plain(p.body).split(' ').length < 250) bad(name, 'has hardly any words in its HTML. Was it drawn at all?')
  for (const a of tags(p.body, 'a')) if (a.href?.startsWith('/') && !MAY.includes(a.href.split(/[?#]/)[0])) bad(name, `leads to ${a.href}, where those names appear`)
}

// No price in the opening of any page for ads: it stands at the prices (Alex, December 17, 2026). The main button says what the films end with. And nobody may take the salon from the film for a real one.
for (const f of ads) {
  const first = plain(page(f).body.split('id="pieces"')[0])
  if (/\$\s?\d|fixed price|half to start/i.test(first)) bad(f, 'talks about money on its first screen')
  if (f.endsWith('build-film.html') && !/salon is made up/.test(first)) bad(f, "doesn't say on the first screen that the salon is made up")
  const book = page(f).body.match(/<(a|button)\b[^>]*>\s*<span><span class="your">Book your <\/span><strong class="free">free<\/strong> consultation<\/span>/g) ?? []
  if (book.length !== 4) bad(f, `should say "Book your free consultation" on four buttons (top, short form, long form, footer), does on ${book.length}`)
}

// The links under the ads, as they stand in Google Ads (December 17, 2026). A place that goes away here has to be changed there first, or Google stops the ad.
const UNDER_ADS = ['/build#start', '/build#how', '/build#spysocial', '/examples/salon', '/booking', '/prices', '/photographers', '/work/spysocial', '/yours', '/apps', '/seo', '/leave-wix', '/designer-gone']
for (const to of UNDER_ADS) {
  const [at, place] = to.split('#'), f = routes.get(at)
  if (!f) { bad(to, 'is linked from the ads, but is gone'); continue }
  // Only the ads for apps lead to SpySocial, and their page, the general one and the one for the film always show it.
  for (const x of at !== '/build' ? [f] : place === 'spysocial' ? [...ads].filter((y) => /build(-app-ideas|-film)?\.html$/.test(y)) : ads) {
    const hit = page(x).html.match(NEVER)
    if (place && !page(x).ids.includes(place) && !page(x).html.includes(`data-id="${place}"`)) bad(x, `has no place called ${place}, where a link under the ads leads`)
    if (hit) bad(at, `is linked from the ads and mentions "${hit[0]}"`)
    if (at !== '/build') for (const a of tags(page(x).body, 'a')) if (NEVER.test(a.href ?? '')) bad(at, `is linked from the ads and leads to ${a.href}`)
  }
}

// Reviews: /prices, where ads lead, links to them, so Google's words for ads count there too. Their words never come with markup for stars: Google calls that self-serving.
if (routes.has('/reviews')) {
  const p = page(routes.get('/reviews')), hit = p.html.match(NEVER)
  if (hit) bad('/reviews', `mentions "${hit[0]}", and /prices, where ads lead, links here`)
  if (/"@type":"(Review|AggregateRating)"/.test(p.html)) bad('/reviews', 'has Review or AggregateRating data, which Google calls self-serving on our own site')
  if (!/<blockquote data-theirs/.test(p.html)) bad('/reviews', 'shows no review')
}

// The example salon must never pass for a real one, and ads may lead to it.
{
  const at = '/examples/salon', f = routes.get(at)
  if (!f) bad(at, 'is missing')
  else {
    const p = page(f), said = plain(p.body), hit = p.html.match(NEVER)
    if (!/An example by gerz\.dev\. This salon doesn't exist\./.test(said)) bad(at, "doesn't say that the salon is made up")
    if (!p.noindex) bad(at, 'should say noindex')
    if (map.has(ORIGIN + at)) bad(at, "doesn't belong in the sitemap")
    if (tags(p.body, 'h1').length !== 1) bad(at, 'needs one h1')
    if (hit) bad(at, `mentions "${hit[0]}"`)
    for (const a of tags(p.body, 'a')) if (!MAY.includes((a.href ?? '').split(/[?#]/)[0])) bad(at, `leads to ${a.href}`)
    preview(at, p)
  }
}

// The free review: found by search engines, a form whose robots' field stays hidden, and the review it shows is only ever text the script puts in (src/site/review.ts).
{
  const at = '/review', f = routes.get(at)
  if (!f) bad(at, 'is missing')
  else {
    const p = page(f), form = p.body.match(/<form data-slot="gerz\.review"[\s\S]*?<\/form>/)?.[0] ?? '', fields = tags(form, 'input').map((i) => i['data-field'])
    if (!map.has(ORIGIN + at)) bad(at, 'is missing in the sitemap')
    if (fields.join() !== 'site,email,name,business,website') bad(at, `should ask for the address, the email, and optionally a name and what the business does, nothing else: ${fields.join(', ')}`)
    if (!tags(form, 'input').some((i) => i['data-field'] === 'website' && i.tabindex === '-1' && 'aria-hidden' in i)) bad(at, "lost the hidden field that robots fill in")
    if (!/id="rv-tpl"/.test(p.body) || !/Want to see it better\?/.test(p.body) || !/mock-up within 24 hours\. Free, no strings\./.test(plain(p.body))) bad(at, 'lost the place for the review or its promise of a mock-up')
    const graph = JSON.parse(p.html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1] ?? '{"@graph":[]}')['@graph']
    if (!graph.some((x) => x['@type'] === 'Service' && x.offers?.price === 0 && x.offers?.priceCurrency === 'USD')) bad(at, 'should tell search engines that the review is a free service (Service, offers price 0)')
    if (!open.some(([x, g]) => x !== at && tags(page(g).body, 'a').some((a) => a.href === at))) bad(at, 'no other page links here')
  }
  const js = fs.readdirSync(file('assets')).filter((x) => /^review-.*\.js$/.test(x)).map((x) => read(`assets/${x}`)).join('')
  if (/innerHTML|insertAdjacentHTML|outerHTML/.test(js)) bad('review.js', 'writes HTML into the page. The review comes from a stranger\'s site: only text may go in')
}

// The site names three prices of its own and no other: everything else is for the free consultation (Alex, December 17, 2026). And nobody should wonder what a second call costs.
// Other amounts belong to other companies, to the goods of made-up shops, or to what a project shows. A new one has to be added here, so nobody adds one of ours by accident.
{
  const OURS = ['$490', '$1,490', '$3,900'], THEIRS = {
    '/': '$35.99 $19.99 $16.00', '/apps': '$10,000 $50,000', '/booking': '$0 $49 $34.99 $20 $1,260 $100 $23.99 $30 $1,044 $25 $1', '/leave-wix': '$19 $684', '/photographers': '$36 $59 $129 $1,296 $4,644', '/prices': '$19 $25 $500 $5,000 $15,000',
    '/examples/salon': '$68 $24 $145 $96 $45 $80', 'main.js': '$35.99 $19.99 $16.00 $40 $95 $320 $4 $13 $25 $2 $1',
  }
  const check = (name, s) => { for (const a of new Set(s.match(/\$\d(?:[\d,.]*\d)?/g) ?? [])) if (!OURS.includes(a) && !(THEIRS[name] ?? '').split(' ').includes(a)) bad(name, `shows ${a}. The site names only ${OURS.join(', ')}. If it is somebody else's price, add it to THEIRS in check-pages.mjs`) }
  for (const [at, f] of [...[...routes].filter(([p]) => !['/admin', '/login', '/portal', '/as-client', '/build', ...LEGAL, ...DEMO].includes(p)), ...[...ads].map((f) => [f, f])]) {
    const p = page(f), html = theirs(p.html.replace(/<style[\s\S]*?<\/style>/g, '')), said = plain(theirs(p.body)), first = said.match(/.{0,40}(first call|free call|call is free).{0,20}/i), monthly = said.match(/.{0,40}(monthly care|(my|our) monthly|care plan).{0,20}/i)
    check(at, html)
    for (const [, n] of html.matchAll(/"(?:price|minPrice|maxPrice)":(\d+)/g)) if (+n !== 0 && !OURS.includes(`$${(+n).toLocaleString('en-US')}`)) bad(at, `tells search engines a price of ${n}`)
    if (first) bad(at, `should say consultation: "${first[0]}"`)
    if (monthly) bad(at, `talks about what we take each month: "${monthly[0]}"`)
  }
  // Only this release's own: the files of earlier ones lie beside them for a week, with their old words (keep-old.mjs).
  const old = fs.existsSync(file('kept.json')) ? JSON.parse(read('kept.json')) : {};
  for (const f of fs.readdirSync(file('assets')).filter((f) => /^(main|page)-.*\.js$/.test(f) && !old[f])) { const js = read(`assets/${f}`); check(f.replace(/-.*/, '.js'), js); if (/first call is free|free call/i.test(js)) bad(f, 'should say consultation') }
  for (const at of ['/', '/booking']) if (!/made-up salon/i.test(plain(page(routes.get(at)).body.split('class="ib"')[1] ?? ''))) bad(at, "doesn't say beside the inbox that the salon is made up")
}

// The demos: one page for each thing on the price list, kept out of search engines. They may be shown on a call, so none of our own prices stands in them: Alex says those. Made-up businesses have prices of their own.
{
  const src = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8'), ours = new Set([...src('./src/shared/scope.ts').matchAll(/\bprice: (\d+)/g), ...src('./src/site/pricing.ts').matchAll(/\b(?:from|care): (\d+)|\b(?:SEO_ONCE|NO_CREDIT) = (\d+)/g)].map((m) => `$${(+(m[1] ?? m[2])).toLocaleString('en-US')}`))
  if (!DEMO.includes('/demo') || DEMO.length < 40) bad('/demo', `expected the list and a page for every offer, found ${DEMO.length} pages`)
  const js = new Set()
  for (const at of DEMO) {
    const p = page(routes.get(at)), said = plain(p.body)
    if (p.titles.length !== 1 || !p.titles[0]) bad(at, 'needs one title')
    if (tags(p.body, 'h1').length !== 1) bad(at, 'needs one h1')
    if (!p.noindex) bad(at, 'should say noindex')
    if (map.has(ORIGIN + at)) bad(at, "doesn't belong in the sitemap")
    if (at !== '/demo' && !/Start over/.test(said)) bad(at, 'has no "Start over"')
    for (const i of tags(p.body, 'img')) { if (!('alt' in i)) bad(at, `a picture has no alt text: ${i.src}`); if (/\/source\//.test(i.src ?? '')) bad(at, `shows a picture from a source folder: ${i.src}`); target(at, i.src) }
    for (const a of tags(p.body, 'a')) if (a.href) target(at, a.href)
    for (const t of ['script', 'link']) for (const x of tags(p.html, t)) { const u = x.src ?? x.href ?? ''; if (/^\/assets\/.*\.js$/.test(u)) js.add(u.slice(1)) }
    for (const a of new Set(p.html.replace(/<style[\s\S]*?<\/style>/g, '').match(/\$\d(?:[\d,.]*\d)?/g) ?? [])) if (ours.has(a)) bad(at, `shows ${a}, one of our own prices. Alex says prices on the call`)
  }
  for (const f of js) if (has(f)) for (const a of new Set(read(f).match(/\$\d(?:[\d,.]*\d)?/g) ?? [])) if (ours.has(a) && /demo/.test(f)) bad(f, `holds ${a}, one of our own prices, in the demos' script`)
}

// What a phone loads for the pages ads lead to. Each kind may grow by a tenth over what was agreed (weights.json), so a release can't make them slow without anybody noticing.
// Only files the page itself names count, so those of earlier releases in the same folder (kept.json) change nothing. What a script fetches later isn't seen here.
{
  const AGREED = new URL('./weights.json', import.meta.url), agreed = fs.existsSync(AGREED) ? JSON.parse(fs.readFileSync(AGREED, 'utf8')) : {}, now = {}, kb = (n) => `${Math.round(n / 1024)} KB`, all = (o) => Object.values(o).reduce((a, n) => a + n, 0)
  const KINDS = { page: 'the page itself, with its styles', scripts: 'its scripts', letters: 'its letters', first: 'the pictures it loads at once', later: 'the pictures further down' }
  // Text travels compressed, about like this on the live site.
  const packed = (x) => brotliCompressSync(x, { params: { [constants.BROTLI_PARAM_QUALITY]: 4 } }).length, weight = (f) => { const b = fs.readFileSync(file(f)); return /\.(js|svg)$/.test(f) ? packed(b) : b.length }
  const named = (f) => path.basename(f).replace(/-[\w-]{8}(?=\.(js|css|woff2)$)/, ''), small = (set) => set.split(',').map((x) => x.trim().split(/\s+/)).sort((a, b) => parseFloat(a[1]) - parseFloat(b[1]))[0][0]
  const weigh = (f) => {
    const p = page(f), html = p.html.replace(/<style>[\s\S]*?<\/style>/g, ''), w = { page: { [f]: packed(html), 'the styles in it': packed((p.html.match(/<style>[\s\S]*?<\/style>/g) ?? []).join('')) }, scripts: {}, letters: {}, first: {}, later: {} }, add = (kind, src) => { const x = src?.replace(/^\//, ''); if (x && !/^(data|https?):/.test(x) && has(x)) w[kind][named(x)] = weight(x) }
    for (const s of tags(html, 'script')) add('scripts', s.src)
    for (const l of p.link) { if (l.rel === 'modulepreload') add('scripts', l.href); if (l.as === 'font' && !/min-width/.test(l.media ?? '')) add('letters', l.href) }
    // A phone takes the picture made for it, or the smallest there is.
    const phone = html.replace(/<picture>\s*<source([^>]*)>\s*<img([^>]*)>/g, (all, s, i) => /max-width/.test(s) ? `<img${i.replace(/\s(src|srcset)="[^"]*"/gi, '')} src="${s.match(/srcset="([^"\s]+)/i)?.[1]}">` : all)
    for (const i of tags(phone, 'img')) { const set = i['data-srcset'] ?? i.srcset; add(i.loading === 'lazy' || i['data-src'] ? 'later' : 'first', set ? small(set) : i['data-src'] ?? i.src) }
    for (const x of Object.keys(w.first)) delete w.later[x]
    return w
  }
  for (const [at, f] of [['/', 'index.html'], ...[...ads].map((f) => [`/build (${f.replace(/^pages\/build-?|\.html$/g, '') || 'general'})`, f]), ...[...new Set(UNDER_ADS.map((to) => to.split('#')[0]))].filter((at) => at !== '/build' && routes.has(at)).map((at) => [at, routes.get(at)])]) {
    now[at] = weigh(f)
    if (process.argv[3] === 'weigh') continue
    if (!agreed[at]) { bad(at, 'has no agreed weight. Write it down with: node check-pages.mjs dist weigh'); continue }
    for (const [kind, what] of Object.entries(KINDS)) {
      const was = agreed[at][kind], is = now[at][kind], more = all(is) - all(was)
      // Below 3 KB nobody notices.
      if (more <= Math.max(3072, all(was) / 10)) continue
      const grew = Object.entries(is).filter(([x, n]) => n > (was[x] ?? 0) * 1.02).sort(([x, n], [y, m]) => m - (was[y] ?? 0) - n + (was[x] ?? 0)).slice(0, 4).map(([x, n]) => was[x] ? `${x} grew from ${kb(was[x])} to ${kb(n)}` : `${x} is new with ${kb(n)}`)
      bad(at, `got too heavy for phones: ${what} went from ${kb(all(was))} to ${kb(all(is))}. ${grew.join(', ')}. Make it lighter, or agree to it with: node check-pages.mjs dist weigh`)
    }
  }
  if (process.argv[3] === 'weigh') fs.writeFileSync(AGREED, `{\n${Object.entries(now).map(([at, w]) => `  ${JSON.stringify(at)}: {\n${Object.entries(w).map(([k, o]) => `    ${JSON.stringify(k)}: ${JSON.stringify(o)}`).join(',\n')}\n  }`).join(',\n')}\n}\n`)
}

if (problems.length) { console.error(`\ncheck-pages: ${problems.length} ${problems.length === 1 ? 'problem' : 'problems'}\n${problems.map((x) => `  - ${x}`).join('\n')}\n`); process.exit(1) }
console.log(`check-pages: ${open.length} pages, ${ads.size} for ads, the example and the 404 are fine`)
