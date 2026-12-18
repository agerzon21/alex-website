import { backOn, BACK_DAYS, FREE_LENGTH, includedIn, linesOfSheet, MOST_CENTS, MOST_FREE, openLines, percentOf, rateOf, totalsOf, VALID_DAYS, type EstDiscount, type Estimate, type EstimateVersion, type EstLine, type FreeLine, type Sheet } from '../src/shared/estimate.js';
import { begin, starts, type Known } from '../src/shared/kit.js';
import { LIST, MOST } from '../src/shared/rates.js';
import { extrasOf, NO_CHARGE, type Pack } from '../src/shared/scope.js';
import { one, q, tx, type Row } from './db.js';
import { estimateLetter } from './letters.js';
import { MailFail } from './mail.js';
import { dayOf, inDays } from './next.js';
import { ansi, Doc, widthOf } from './pdf.js';
import { withDiscount } from '../src/shared/discount.js';
import { person, personPage, saveProposal } from './platform.js';
import { sendTo } from './reach.js';
import { day, idOf, insert, no, PROPOSAL } from './shapes.js';
import { taxOn } from './tax.js';
import { Fail, limit, NO_EMAIL, str } from './util.js';

/**
 * Estimates from the worksheet of a call (src/admin/Worksheet.tsx; Alex, December 18, 2026, #170). The sums are in src/shared/estimate.ts.
 * The server counts everything again from scope.ts and what Alex ticked: a price or a total sent along is never taken as it is.
 *   GET  admin/estimates?person=:id          {estimates: Estimate[]}, newest first
 *   POST admin/estimates                     {person_id, estimate_id?, pack, keys, more, prices, discount, note} -> {estimate, version, same?}   a new version; `same`: nothing changed, so none was made
 *   POST admin/estimates/:id/send            {version} -> {estimate, emailed}   the newest version, as an email with its PDF to the address on file
 *   GET  admin/estimates/:id/pdf?v=:version  the PDF
 *   POST admin/estimates/:id/proposal        {version} -> {proposal, unsure, existing?}   a draft proposal with the same lines and amounts; the usual way takes over from there
 *   After the call (done, recap, recap-send, prompt, answer): server/callflow.ts.
 * All behind the owner's sign-in and origin check in app.ts, like every admin route.
 */
const gone = (): never => { throw new Fail(404, 'That estimate is gone.'); };
const V = `v.id::int, v.estimate_id::int, v.version, v.pack, v.lines, v.included, v.discount, v.subtotal, v.discount_cents, v.tax_rate::float8, v.tax, v.total, v.note, v.said, v.back_by::text, v.valid_until::text, v.created_at, v.sent_at, v.sent_to, v.proposal_id::int`;
const E = `e.id::int, e.person_id::int, 'E-' || (100 + e.id) AS number, e.created_at, e.done_at, e.recap, e.recap_sent_at`;
const PACKS = LIST.map(([k]) => k);

async function list(person: number): Promise<Estimate[]> {
  const es = await q(`SELECT ${E} FROM estimates e WHERE e.person_id = $1 ORDER BY e.id DESC LIMIT 50`, [person]);
  const vs = es.length ? await q(`SELECT ${V} FROM estimate_versions v WHERE v.estimate_id = ANY($1) ORDER BY v.version DESC`, [es.map((e) => e.id)]) : [];
  return es.map((e) => ({ ...e, versions: vs.filter((v) => v.estimate_id === e.id) })) as Estimate[];
}
export async function estimate(id: number): Promise<Estimate> {
  const e = (await one(`SELECT ${E} FROM estimates e WHERE e.id = $1`, [id])) ?? gone();
  return { ...e, versions: await q(`SELECT ${V} FROM estimate_versions v WHERE v.estimate_id = $1 ORDER BY v.version DESC`, [id]) } as Estimate;
}
/** The newest version, and only if it is the one Alex is looking at. */
export const newest = (e: Estimate, seen: unknown): EstimateVersion => {
  const v = e.versions[0] ?? gone();
  if (Number(seen) !== v.version) throw new Fail(409, `There is a newer version of ${e.number} (version ${v.version}). Read it before you go on.`);
  return v;
};

/** What Alex ticked, checked: a package of the price list, parts that exist in it, whole pages, prices from $0 to ten million, and a discount in dollars or in percent. */
function sheetOf(b: Row): Sheet {
  const pack = (PACKS.includes(b.pack) ? b.pack : no('Choose a package.')) as Pack, allowed = extrasOf(pack).map((x) => x.key);
  const keys = [...new Set((Array.isArray(b.keys) ? b.keys : []).slice(0, 80).filter((k: unknown): k is string => typeof k === 'string' && k !== 'pages' && allowed.includes(k)))];
  const more = b.more == null ? 0 : Number.isInteger(b.more) && b.more >= 0 && b.more <= MOST ? b.more : no(`More pages: a whole number from 0 to ${MOST}.`);
  if (b.prices != null && (typeof b.prices !== 'object' || Array.isArray(b.prices))) no('The prices could not be read.');
  const prices: Record<string, number> = Object.create(null);
  for (const [k, v] of Object.entries(b.prices ?? {}).slice(0, 80)) {
    if (v == null || (k !== 'pack' && !allowed.includes(k))) continue;
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > MOST_CENTS) no('A price has to be an amount of dollars, from $0 to $10,000,000.');
    prices[k] = v;
  }
  let discount: EstDiscount | null = null;
  if (b.discount != null) {
    const d = b.discount, v = d?.value;
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) no('A discount has to be a number, zero or more.');
    if (d.kind === 'amount') discount = v > MOST_CENTS ? no('That discount is too large.') : { kind: 'amount', value: Math.round(v) };
    else if (d.kind === 'percent') discount = v > 10_000 ? no('A discount in percent goes up to 100%.') : { kind: 'percent', value: Math.round(v) };
    else no('A discount is in dollars or in percent.');
    if (!discount!.value) discount = null;
  }
  // Something else they asked for: their words, each with a price or none yet. An empty line drops out.
  if (b.free != null && !Array.isArray(b.free)) no('The other wishes could not be read.');
  const free: FreeLine[] = [];
  for (const f of (b.free ?? []) as Row[]) {
    const text = str(f?.text, FREE_LENGTH * 2), price = f?.price;
    if (!text) continue;
    if (price != null && (typeof price !== 'number' || !Number.isFinite(price) || price < 0 || price > MOST_CENTS)) no('A price has to be an amount of dollars, from $0 to $10,000,000.');
    if (free.length === MOST_FREE) no(`At most ${MOST_FREE} other wishes. Put several in one line.`);
    free.push({ text, price: price ?? null });
  }
  const back = day(b.back) as string | null;
  if (back && (back < inDays(0) || back > inDays(90))) no('Choose a day from today to three months ahead to come back with the prices.');
  return { pack, keys, more, prices, discount, note: str(b.note, 4000), free, said: str(b.said, 20_000), back };
}
/** The same thing in any order of keys, for comparing what came back from jsonb. */
const canon = (v: unknown): string => JSON.stringify(v, (_, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a.localeCompare(b))) : x));

/** Compiling: a new version, the first one of a new estimate, or nothing when it is the same as the newest. */
async function compile(b: Row) {
  const s = sheetOf(b), who = await person(idOf(String(b.person_id ?? ''))), lines = linesOfSheet(s, LIST, MOST), t = totalsOf(lines, s.discount, rateOf(await taxOn(), who as { tax_rate: number | null }, s.pack));
  if (t.subtotal > MOST_CENTS) no('That is more than $10,000,000 together.');
  // The day we come back on the lines without a price: Alex's, or three days from now. Without such lines there is none.
  const back_by = openLines(lines).length ? s.back ?? inDays(BACK_DAYS) : null;
  const row = { pack: s.pack, lines, included: includedIn(s.pack), discount: s.discount, subtotal: t.subtotal, discount_cents: t.discount, tax_rate: t.rate, tax: t.tax, total: t.total, note: s.note, said: s.said ?? '', back_by };
  return tx(async () => {
    let id: number;
    if (b.estimate_id == null) id = await insert('estimates', { person_id: who.id });
    else { id = idOf(String(b.estimate_id)); if (!(await one(`SELECT 1 FROM estimates WHERE id = $1 AND person_id = $2 FOR UPDATE`, [id, who.id]))) gone(); }
    const last = (await one(`SELECT ${V} FROM estimate_versions v WHERE v.estimate_id = $1 ORDER BY v.version DESC LIMIT 1`, [id])) as EstimateVersion | null;
    const keys = Object.keys(row) as (keyof typeof row)[];
    if (last && keys.every((k) => canon(last[k as keyof EstimateVersion]) === canon(row[k]))) return { estimate: await estimate(id), version: last.version, same: true };
    const version = (last?.version ?? 0) + 1;
    await insert('estimate_versions', { estimate_id: id, version, ...row, lines: JSON.stringify(lines), included: JSON.stringify(row.included), discount: s.discount && JSON.stringify(s.discount), valid_until: inDays(VALID_DAYS) });
    return { estimate: await estimate(id), version };
  });
}

/** Dollars with cents only where there are some: "$1,490", "$89.40". */
export const usd = (cents: number) => `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
export const longDay = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
/** What the client sees, line by line, and below: never a guide price, a note or anything else of Alex's. */
function shown(v: EstimateVersion) {
  const lines: [string, string][] = v.lines.map((l) => [l.name, l.open ? backOn(v.back_by ?? inDays(BACK_DAYS)) : l.price ? usd(l.price) : 'Included']), below: [string, string][] = [];
  if (v.discount_cents || v.tax) below.push(['Subtotal', usd(v.subtotal)]);
  if (v.discount_cents) below.push([`Discount${v.discount?.kind === 'percent' ? ` (${percentOf(v.discount.value)})` : ''}`, `-${usd(v.discount_cents)}`]);
  if (v.tax) below.push([`Sales tax, ${v.tax_rate}%`, usd(v.tax)]);
  return { lines, below, total: usd(v.total) };
}
/** A name the PDF's fonts can write, or nothing. */
const writable = (s: string | null | undefined) => (s && !ansi(s).some((c, i) => c === 63 && [...s.normalize('NFC')][i] !== '?') ? s : '');

/** The PDF of one version: the same as the email, on paper. */
type Who = { name: string | null; company: string | null; email: string | null };
export function pdfOf(e: Pick<Estimate, 'number'>, v: EstimateVersion, who: Who): Buffer {
  const d = new Doc(), L = d.margin, R = d.right, W = R - L, ink = '#10131c', soft = '#5b6374', day = longDay(dayOf(v.created_at)), until = longDay(v.valid_until), s = shown(v);
  // The seven colors of gerz.dev, as at the top of every email, then the name and the word.
  const COLORS = ['#f39a1d', '#6f7f4e', '#3a3580', '#0a7784', '#7a5cf0', '#58b82c', '#0069b8'], WIDTHS = [23, 23, 15, 15, 8, 8, 8];
  let x = 0; COLORS.forEach((c, i) => { const w = (d.width * WIDTHS[i]) / 100; d.box(x, d.height - 6, w, 6, c); x += w; });
  d.y -= 6; d.text(L, d.y, 'gerz.dev', { size: 22, font: 'B', color: ink }); d.text(R, d.y, 'Estimate', { size: 22, font: 'B', color: ink, align: 'right' });
  d.y -= 30;
  // Who it is for, and the facts of this estimate.
  const them = [writable(who.name), writable(who.company), writable(who.email)].filter((x, i, l) => x && l.indexOf(x) === i) as string[];
  const facts: [string, string][] = [['Number', `${e.number}${v.version > 1 ? `, version ${v.version}` : ''}`], ['Date', day], ['Valid until', `${until} (${VALID_DAYS} days)`]];
  const top = d.y; d.text(L, d.y, 'FOR', { size: 8, font: 'B', color: soft }); them.forEach((t, i) => d.text(L, top - 15 - i * 14, d.clip(t, R - 222 - L, 11, i ? 'R' : 'B'), { size: 11, font: i ? 'R' : 'B', color: ink })); // A long name ends in "..." before the facts beside it.
  facts.forEach(([k, val], i) => { const y = top - i * 15; d.text(R - 210, y, k, { size: 9, color: soft }); d.text(R, y, val, { size: 9, font: 'B', color: ink, align: 'right' }); });
  d.y = Math.min(top - 15 - Math.max(1, them.length) * 14, top - facts.length * 15) - 22;
  d.text(L, d.y, 'FROM', { size: 8, font: 'B', color: soft }); d.y -= 15; d.text(L, d.y, 'Gerz.dev LLC, gerz.dev', { size: 11, font: 'B', color: ink }); d.y -= 30;
  // The lines: the package with what is in it, then each part.
  d.text(L, d.y, 'WHAT YOU GET', { size: 8, font: 'B', color: soft }); d.text(R, d.y, 'PRICE', { size: 8, font: 'B', color: soft, align: 'right' }); d.y -= 8; d.rule(L, R, d.y, ink, 1);
  const col = W - 110;
  v.lines.forEach((l: EstLine, i) => {
    const detail = d.wrap(l.open ? `${s.lines[i][1]}.` : l.detail, col, 9.5), inside = i === 0 ? v.included : [];
    d.need(22 + detail.length * 13 + Math.min(2, inside.length) * 13); d.y -= 18;
    d.text(L, d.y, d.wrap(l.name, col, 11, 'B')[0] ?? '', { size: 11, font: 'B', color: ink }); d.text(R, d.y, l.open ? 'To come' : s.lines[i][1], { size: 11, font: 'B', color: l.price ? ink : soft, align: 'right' });
    for (const t of detail) { d.y -= 13; d.text(L, d.y, t, { size: 9.5, color: soft }); }
    if (inside.length) { d.y -= 6; for (const x of inside) d.wrap(x.text, col - 14, 9.5).forEach((t, k) => { d.need(13); d.y -= 13; if (!k) d.text(L + 2, d.y, '•', { size: 9.5, color: ink }); d.text(L + 14, d.y, t, { size: 9.5, color: '#2a3040' }); }); }
    d.y -= 10; d.rule(L, R, d.y);
  });
  // The sum: subtotal, discount and tax only when there are any.
  d.need(30 + s.below.length * 18); d.y -= 8;
  for (const [k, val] of s.below) { d.y -= 18; d.text(R - 150, d.y, k, { size: 10, color: soft, align: 'right' }); d.text(R, d.y, val, { size: 10, font: 'B', color: ink, align: 'right' }); }
  d.y -= 28; const tw = widthOf(s.total, 18, 'B'); d.box(R - tw - 12, d.y - 7, tw + 12, 3, '#ffb938');
  d.text(R - tw - 24, d.y, 'Total', { size: 12, font: 'B', color: ink, align: 'right' }); d.text(R, d.y, s.total, { size: 18, font: 'B', color: ink, align: 'right' });
  d.y -= 34;
  const open = openLines(v.lines).length;
  for (const t of [...(open ? [`The total is without ${open === 1 ? 'the part' : `the ${open} parts`} marked "To come". ${backOn(v.back_by ?? inDays(BACK_DAYS))}, with ${open === 1 ? 'its price' : 'their prices'}.`] : []), `This is an estimate, not a bill or a contract. Prices are in US dollars${v.tax ? ', and the total has the sales tax' : ''}. It is good for ${VALID_DAYS} days, until ${until}.`, 'When you are happy with it, it becomes a proposal that you read and accept on your own page at gerz.dev. Half of the price starts the work, the other half is due when it goes live.']) { d.para(L, t, W, { size: 9.5, color: soft }); d.y -= 6; }
  d.each((page, of) => { d.footText(L, 30, 'Gerz.dev LLC  ·  www.gerz.dev', { size: 8, color: soft }); d.footText(R, 30, `Estimate ${e.number}${of > 1 ? `  ·  page ${page} of ${of}` : ''}`, { size: 8, color: soft, align: 'right' }); });
  return d.bytes(`Estimate ${e.number}`, new Date(v.created_at));
}

async function send(id: number, b: Row) {
  const e = await estimate(id), v = newest(e, b.version), h = await person(e.person_id);
  if (!h.email) no(NO_EMAIL);
  await limit('estimates:send', 30, 3600);
  // As with proposals: one at a time, and not twice within a minute.
  const sent = await one(`UPDATE estimate_versions SET sent_at = date_trunc('milliseconds', now()), sent_to = $2 WHERE id = $1 AND (sent_at IS NULL OR sent_at < now() - interval '60 seconds') RETURNING sent_at`, [v.id, h.email]);
  if (!sent) throw new Fail(409, 'You sent this a moment ago.');
  const s = shown(v), letter = estimateLetter(h.name ?? '', { number: e.number, version: v.version, day: longDay(dayOf(v.created_at)), until: longDay(v.valid_until), rows: [...s.lines, ...s.below, ['Total', s.total]], open: openLines(v.lines).length, back: v.back_by ? longDay(v.back_by) : '' });
  let emailed = true;
  try { await sendTo({ ...letter, to: h.email, attachments: [{ filename: `Estimate ${e.number}.pdf`, content: pdfOf(e, v, h as Who).toString('base64') }] }); }
  catch (err) {
    // No answer from the email service: it may still arrive, so it stays sent. Anything else: as it was.
    if (err instanceof MailFail && err.code === 0) emailed = false;
    else { await q(`UPDATE estimate_versions SET sent_at = $2, sent_to = $3 WHERE id = $1 AND sent_at = $4`, [v.id, v.sent_at, v.sent_to, sent.sent_at]); throw err; }
  }
  return { estimate: await estimate(id), emailed };
}

/**
 * A draft proposal from the newest version: the words of the ready-made beginning for that package (kit.ts), with the estimate's lines and amounts.
 * Every line keeps its price in whole dollars. A discount on the whole project is a line of its own, "Discount", with its amount below zero (src/shared/discount.ts):
 * in percent it stays in percent, so a price Alex changes later keeps it, and the client reads it. The parts add up to the total, the estimate's total before tax.
 * The tax is fixed when the proposal is sent, by the same rule and on that total, so it comes to the same cents.
 */
async function toProposal(id: number, b: Row) {
  const first = await estimate(id), page = (await personPage(first.person_id)) as unknown as Known;
  return tx(async () => {
    if (!(await one(`SELECT 1 FROM estimates WHERE id = $1 FOR UPDATE`, [id]))) gone();
    const e = await estimate(id), v = newest(e, b.version);
    if (v.proposal_id) { const o = await one(`SELECT ${PROPOSAL} FROM proposals o WHERE o.id = $1`, [v.proposal_id]); if (o) return { proposal: o, unsure: [], existing: true }; }
    if (openLines(v.lines).length) no(`${openLines(v.lines).length === 1 ? 'One part has' : `${openLines(v.lines).length} parts have`} no price yet. Give ${openLines(v.lines).length === 1 ? 'it one' : 'them one'} on the sheet, or let Claude price ${openLines(v.lines).length === 1 ? 'it' : 'them'} after the call.`);
    const extras = v.lines.filter((l) => l.key !== 'pack'), pack = v.lines.find((l) => l.key === 'pack')!, names = new Set(extrasOf(v.pack).map((x) => x.name));
    const start = begin(starts(page).best, page, { pack: v.pack, keys: extras.filter((l) => l.key !== 'pages' && !l.own).map((l) => l.key), more: extras.find((l) => l.key === 'pages')?.qty ?? 0, free: [] });
    // What the package holds, as the ready-made proposal words it. The parts come from the estimate instead.
    const inside = start.form.items.slice(1).filter((i) => !i.price && !names.has(i.text) && !/^\d+ more pages?$/.test(i.text));
    const one_time = (v.subtotal - v.discount_cents) / 100;
    if (!Number.isInteger(one_time) || extras.some((l) => l.price % 100)) throw new Fail(500, 'This estimate has cents in it, and a proposal is in whole dollars.');
    const items = [
      { text: pack.name, detail: start.form.items[0]?.detail || pack.detail, price: pack.price / 100 }, ...inside,
      ...extras.map((l) => ({ text: l.name, detail: !l.price && l.guide ? `${NO_CHARGE} ${l.detail}` : l.detail, price: l.price / 100 })),
      ...(v.discount_cents ? [{ text: 'Discount', detail: v.discount?.kind === 'percent' ? `${percentOf(v.discount.value)} off the whole project.` : 'Off the whole project.', price: 0 - v.discount_cents / 100, off: v.discount?.kind === 'percent' ? v.discount.value : 0 }] : []),
    ];
    // The proposal counts a discount in percent again from its parts: it has to come to the estimate's dollar.
    if (withDiscount(items).reduce((t, x) => t + x.price, 0) !== one_time) throw new Fail(500, 'The proposal would not come to the same total as the estimate.');
    const o = await saveProposal(0, { ...start.form, items, one_time, deposit: Math.round(one_time / 2), person_id: e.person_id, project_id: null, card_pricing: 'dual', valid_until: inDays(21) });
    await q(`UPDATE estimate_versions SET proposal_id = $2 WHERE id = $1`, [v.id, o.id]);
    const unsure = [`Made from estimate ${e.number}${v.version > 1 ? `, version ${v.version}` : ''}: the prices are the ones from the call.`, ...(v.discount_cents ? [`The discount of ${usd(v.discount_cents)} is the part "Discount"${v.discount?.kind === 'percent' ? `: ${percentOf(v.discount.value)} of the other parts, also when you change a price` : ''}. The client sees it.`] : []), ...start.check.filter((x) => !/is where this package starts|^Without a charge|^Not mentioned, so left out/.test(x) && !v.lines.some((l) => x.startsWith(`${l.name}:`)))];
    return { proposal: o, unsure };
  });
}

/** admin/estimates... `rest` is what follows. */
export async function estimates(rest: string[], post: boolean, b: Row, url: URL): Promise<unknown> {
  const [id, what, more] = rest, n = idOf(id);
  if (more || (id && !n)) throw new Fail(404, 'Not found.');
  if (!id && !post) { const p = idOf(url.searchParams.get('person') ?? ''); if (!p) no('Which client?'); await person(p); return { estimates: await list(p) }; }
  if (!id && post) return compile(b);
  if (what === 'send' && post) return send(n, b);
  if (what === 'proposal' && post) return toProposal(n, b);
  if (what === 'pdf' && !post) {
    const e = await estimate(n), v = e.versions.find((x) => x.version === Number(url.searchParams.get('v'))) ?? e.versions[0] ?? gone(), h = await person(e.person_id);
    return new Response(new Uint8Array(pdfOf(e, v, h as Who)), { headers: { 'content-type': 'application/pdf', 'content-disposition': `inline; filename="Estimate ${e.number}${v.version > 1 ? ` v${v.version}` : ''}.pdf"`, 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' } });
  }
  throw new Fail(404, 'Not found.');
}
