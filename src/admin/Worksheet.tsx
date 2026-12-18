import { useEffect, useRef, useState } from 'react';
import { BACK_DAYS, backOn, FREE_LENGTH, includedIn, linesOfSheet, MOST_FREE, openLines, percentOf, rateOf, totalsOf, VALID_DAYS, type EstDiscount, type Estimate, type EstimateVersion, type EstLine, type FreeLine, type Sheet } from '../shared/estimate';
import { starts } from '../shared/kit';
import type { PersonPage, Proposal } from '../shared/platform';
import { groupsOf, LIST, MOST } from '../shared/rates';
import { DECIDED, EXTRAS, weeksFor, type Extra, type Pack } from '../shared/scope';
import { called, first } from './Add';
import { api, money } from './api';
import { chosenFor } from './chosen';
import { pickedKind, unsure } from './Proposal';
import { note, oops, refresh, useData } from './store';
import { addDays, shortDay, since, today } from './time';
import { Area, Bones, DateField, Icon, Loading, Menu, Seg, Trouble } from './ui';
import { go } from './where';
import './worksheet.css';
import Transcript from './Transcript';

/**
 * "I'm on a call now" (Alex, December 18, 2026, #170): the estimate, made together with the client, on a screen Alex may share.
 * What the client may see is all there is at first: the package, what is in it, the parts with their prices, and the total. What is only Alex's, the guide prices
 * behind a changed price, the notes, the careful words and the versions, opens with N or the "…" menu. The discount on the whole project opens with D, or there.
 * Compiling saves a version on the server (server/estimates.ts), which counts everything again. Until then the sheet stays on this device.
 * What is on no list is written down too (#180): "What they said", everything they say as it comes (W), and "Something else they asked for", a line in their words with a price
 * or none yet (F). A line without a price reads "We'll come back to you on this by …" in the email and the PDF, and is priced after the call.
 */
const cents = (c: number) => money(c / 100);
/** Where the example of a part lives (another page of the site). It shows only once the page is there. */
export const demoOf = (key: string) => `/demo/${key}`;
const seen = new Map<string, Promise<boolean>>();
const hasDemo = (key: string) => { if (!seen.has(key)) seen.set(key, fetch(demoOf(key), { method: 'HEAD', cache: 'no-store' }).then((r) => r.ok && /html/.test(r.headers.get('content-type') ?? ''), () => false)); return seen.get(key)!; };
function useDemos(keys: string[]) {
  const [ok, set] = useState<Record<string, true>>({}), all = keys.join();
  useEffect(() => { let on = true; all.split(',').filter(Boolean).forEach((k) => hasDemo(k).then((v) => { if (on && v) set((o) => ({ ...o, [k]: true })); })); return () => { on = false; }; }, [all]);
  return ok;
}

/** The sheet that isn't compiled yet, on this device: for which estimate, and on top of which version of it. */
type Draft = { sheet: Sheet; estimate: number | null; base: number | null };
const KEY = (person: number) => `gerz.sheet.${person}`;
const kept = (person: number): Draft | null => { try { return JSON.parse(localStorage.getItem(KEY(person)) ?? 'null'); } catch { return null; } };
const keep = (person: number, d: Draft) => { try { localStorage.setItem(KEY(person), JSON.stringify(d)); } catch { /* private mode */ } };

const PACKS: Record<string, Pack> = { website: 'website', brain: 'brain', runs: 'runs', app: 'app' };
/** A sheet from a version: what was ticked, and every price that wasn't the guide. */
const sheetOf = (v: EstimateVersion): Sheet => ({ pack: v.pack, keys: v.lines.filter((l) => l.key !== 'pack' && l.key !== 'pages' && !l.own).map((l) => l.key), more: v.lines.find((l) => l.key === 'pages')?.qty ?? 0, prices: Object.fromEntries(v.lines.filter((l) => !l.own && l.price !== l.guide).map((l) => [l.key, l.price])), discount: v.discount, note: v.note,
  free: v.lines.filter((l) => l.own).map((l) => ({ text: l.name, price: l.open ? null : l.price })), said: v.said ?? '', back: v.back_by ?? null });
/** A new sheet: what Alex chose in the price list for them, or else the package that fits what they wrote. */
const fresh = (d: PersonPage): Sheet => { const w = chosenFor(d.person.id); return { pack: w?.pack ?? PACKS[starts(d, pickedKind(d.person.id)).best.key] ?? 'website', keys: w?.keys ?? [], more: w?.more ?? 0, prices: Object.fromEntries((w?.free ?? []).map((k) => [k, 0])), discount: null, note: '', free: [], said: '', back: null }; };
const sameAs = (lines: EstLine[], s: Sheet, v: EstimateVersion | undefined) => !!v && v.pack === s.pack && v.note === s.note && (v.said ?? '') === (s.said ?? '') && (v.back_by ?? null) === backFor(s, lines) && `${v.discount?.kind}:${v.discount?.value}` === `${s.discount?.kind}:${s.discount?.value}` && JSON.stringify(lines.map(shape)) === JSON.stringify(v.lines.map(shape));
const shape = (l: EstLine) => [l.key, l.qty, l.price, !!l.open, l.own ? l.name : ''];
/** The day we come back on the lines without a price: the one Alex chose, or three days from today. None without such lines. */
const backFor = (s: Sheet, lines: EstLine[]) => (openLines(lines).length ? s.back ?? addDays(today(), BACK_DAYS) : null);
const typing = (t: EventTarget | null) => !!(t as HTMLElement)?.closest?.('input,textarea,select,[contenteditable]');

export default function Worksheet({ d, id }: { d: PersonPage; id: number | null }) {
  const { data, fail, again } = useData<{ estimates: Estimate[] }>(`admin/estimates?person=${d.person.id}`);
  if (!data) return fail ? <Trouble text={fail} again={again} /> : <Loading><div className="ws-grid"><Bones n={5} h={90} /><Bones n={1} h={420} /></div></Loading>;
  return <Board key={d.person.id} d={d} list={data.estimates} want={id} />;
}

function Board({ d, list: given, want }: { d: PersonPage; list: Estimate[]; want: number | null }) {
  const p = d.person, name = first(p);
  // Which estimate, and the sheet: what this device kept, if it is still on top of the newest version; else the newest version; else a new one.
  const [start] = useState(() => {
    const k = kept(p.id), pickE = (eid: number | null) => given.find((e) => e.id === eid) ?? null;
    const est = want ? pickE(want) : k ? pickE(k.estimate) : given[0] ?? null, own = k && k.estimate === (est?.id ?? null) && k.base === (est?.versions[0]?.version ?? null) ? k.sheet : null;
    return { est: est?.id ?? null, sheet: own ?? (est?.versions[0] ? sheetOf(est.versions[0]) : fresh(d)) };
  });
  const [list, setList] = useState(given), [eid, setEid] = useState<number | null>(start.est), [s, setS] = useState<Sheet>(start.sheet);
  const [mine, setMine] = useState(false), [off, setOff] = useState(false), [offText, setOffText] = useState(() => (start.sheet.discount ? String(start.sheet.discount.value / 100) : '')); // Dollars or percent: both are stored in hundredths.
  const [busy, setBusy] = useState(''), [asking, setAsking] = useState(false), [editing, setEditing] = useState<string | null>(null), offInput = useRef<HTMLInputElement>(null);
  const est = list.find((e) => e.id === eid) ?? null, last = est?.versions[0], lines = linesOfSheet(s, LIST, MOST), rate = rateOf(d.tax, p, s.pack), t = totalsOf(lines, s.discount, rate), same = sameAs(lines, s, last);
  useEffect(() => { keep(p.id, { sheet: s, estimate: eid, base: last?.version ?? null }); }, [p.id, s, eid, last?.version]);
  const put = (b: Partial<Sheet>) => setS((o) => ({ ...o, ...b }));
  const tick = (k: string) => put({ keys: s.keys.includes(k) ? s.keys.filter((x) => x !== k) : [...s.keys, k], prices: Object.fromEntries(Object.entries(s.prices).filter(([x]) => x !== k)) });
  const price = (k: string, c: number | null) => put({ prices: c == null ? Object.fromEntries(Object.entries(s.prices).filter(([x]) => x !== k)) : { ...s.prices, [k]: c } });
  /** The discount: a number of dollars or a percent, as typed. Nothing typed is no discount. */
  const discount = (kind: EstDiscount['kind'], text: string) => { setOffText(text); const n = Number(text.replace(/[$,%\s]/g, '')); put({ discount: n > 0 && Number.isFinite(n) ? { kind, value: Math.round(n * 100) } : null }); };
  const [offKind, setOffKind] = useState<EstDiscount['kind']>(start.sheet.discount?.kind ?? 'percent');
  const openOff = (show = !off) => setOff(show); // The field takes the focus as it opens (autoFocus), so what Alex types next lands in it.
  // D: the discount. N: what only Alex sees. Never while typing, and never with a window open.
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || typing(e.target) || document.querySelector('dialog[open]')) return;
      if (e.key === 'd' || e.key === 'D') { e.preventDefault(); openOff(); } else if (e.key === 'n' || e.key === 'N') { e.preventDefault(); setMine((m) => !m); }
      else if (e.key === 'w' || e.key === 'W') { e.preventDefault(); const a = document.getElementById('ws-said'); a?.scrollIntoView({ block: 'center', behavior: 'smooth' }); (a as HTMLTextAreaElement | null)?.focus({ preventScroll: true }); }
      else if (e.key === 'f' || e.key === 'F') { e.preventDefault(); addFree(); }
    };
    addEventListener('keydown', keys); return () => removeEventListener('keydown', keys);
  });
  // Something else they asked for. A new line takes the focus, so their words go straight in.
  const free = s.free ?? [], [focusFree, setFocusFree] = useState(-1);
  const putFree = (i: number, f: Partial<FreeLine> | null) => put({ free: f ? free.map((x, k) => (k === i ? { ...x, ...f } : x)) : free.filter((_, k) => k !== i) });
  const addFree = () => { if (free.length >= MOST_FREE) return note(`At most ${MOST_FREE} lines. Put several wishes in one.`, { bad: true }); setFocusFree(free.length); put({ free: [...free, { text: '', price: null }] }); };
  const run = async (what: string, fn: () => Promise<void>) => { if (busy) return; setBusy(what); try { await fn(); } catch (e) { oops(e); } setBusy(''); };
  const took = (e: Estimate) => setList((l) => [e, ...l.filter((x) => x.id !== e.id)]);
  const save = async () => {
    const back = backFor(s, lines); if (back !== (s.back ?? null)) put({ back });
    const r = await api<{ estimate: Estimate; version: number; same?: boolean }>('admin/estimates', { person_id: p.id, estimate_id: eid, ...s, free: free.filter((f) => f.text.trim()), back });
    took(r.estimate); setEid(r.estimate.id); return r;
  };
  const compile = () => run('compile', async () => { const r = await save(); note(r.same ? `Nothing changed since version ${r.version}` : `${r.estimate.number}${r.version > 1 ? `, version ${r.version},` : ''} is saved`); });
  /** The call is over: compiled first if anything changed, then on to the recap and the proposal (AfterCall.tsx). */
  const finish = () => run('done', async () => {
    const r = same && est && last ? { estimate: est, version: last.version } : await save();
    const x = await api<{ estimate: Estimate }>(`admin/estimates/${r.estimate.id}/done`, { version: r.version }); took(x.estimate); refresh();
    go(`client/${p.id}/estimate/${r.estimate.id}/after`);
  });
  const send = () => run('send', async () => {
    const r = await api<{ estimate: Estimate; emailed: boolean }>(`admin/estimates/${est!.id}/send`, { version: last!.version });
    took(r.estimate); setAsking(false); note(r.emailed ? `The estimate went to ${p.email}, with the PDF` : 'Saved as sent. The email service did not answer, so check in a minute whether it went out.', { bad: !r.emailed });
  });
  const propose = () => run('proposal', async () => {
    const r = await api<{ proposal: Proposal; unsure: string[]; existing?: boolean }>(`admin/estimates/${est!.id}/proposal`, { version: last!.version });
    if (r.unsure.length) unsure.set(r.proposal.id, r.unsure);
    refresh(); go(`client/${p.id}/proposal/${r.proposal.id}`); if (r.existing) note('This version already is a proposal. Here it is.');
  });
  const anew = () => { setEid(null); setS(fresh(d)); setOff(false); setOffText(''); note('A new estimate. The others stay as they are.'); };
  const open = openLines(lines).length, backDay = backFor(s, lines);
  const order = groupsOf(s.pack), all = order.flatMap(([, l]) => l), demos = useDemos(all.map((x) => x.key)), chosen = (k: string) => lines.find((l) => l.key === k);
  const guideAll = lines.reduce((x, l) => x + l.guide, 0), weeks = weeksFor(s.pack, lines.filter((l) => l.key !== 'pack').reduce((x, l) => x + l.guide, 0) / 100);
  const status = est && last ? `${est.number}${last.version > 1 ? `, version ${last.version}` : ''}${last.sent_at ? `, sent ${since(last.sent_at)}` : ''}` : '';

  /** A price that counts, and Alex can change on the spot. With "only you" open, the guide stands beside a changed one. */
  const priceOf = (l: EstLine) => editing === l.key
    ? <PriceInput key={l.key} l={l} done={(c) => { setEditing(null); if (c !== undefined) price(l.key, c === null || c === l.guide ? null : c); }} />
    : <button type="button" key={l.key} className="ws-price" aria-label={`Price of ${l.name}: ${l.price ? cents(l.price) : 'in the price'}. Change it`} onClick={() => setEditing(l.key)}>{mine && l.price !== l.guide && <s>{cents(l.guide)}</s>}{l.price ? cents(l.price) : l.guide ? cents(0) : 'In the price'}</button>;
  const row = (x: Extra) => {
    const l = chosen(x.key), on = !!l, link = demos[x.key] && <a className="ws-demo" href={demoOf(x.key)} target="_blank" rel="noopener">See how it works<Icon n="right" s={15} /></a>;
    if (x.key === 'pages') return <li key={x.key} className={on ? 'on' : ''}><div className="ws-line"><span className="ws-what"><b>{x.name}</b><small>{cents(x.price * 100)} each. {x.detail}</small>{link}</span>
      <span className="ws-count" role="group" aria-label={x.name}><button type="button" className="ico" aria-label="One page less" disabled={!s.more} onClick={() => put({ more: s.more - 1 })}><Icon n="minus" s={18} /></button><b aria-live="polite">{s.more}</b><button type="button" className="ico" aria-label="One page more" disabled={s.more >= MOST} onClick={() => put({ more: s.more + 1 })}><Icon n="plus" s={18} /></button></span>
      {l ? priceOf(l) : <em className="ws-guide">{cents(x.price * 100)}</em>}</div>{mine && on && <p className="ws-mine">{x.trap}</p>}</li>;
    return <li key={x.key} className={on ? 'on' : ''}><div className="ws-line"><button type="button" role="checkbox" aria-checked={on} className="ws-tick" onClick={() => tick(x.key)}><i><Icon n="check" s={15} /></i><span className="ws-what"><b>{x.name}</b><small>{x.detail}</small></span></button>
      {l ? priceOf(l) : <em className="ws-guide">{x.one?.includes(s.pack) && !lines.some((y) => y.key !== x.key && EXTRAS.find((e) => e.key === y.key)?.one?.includes(s.pack)) ? 'One in the price' : cents(x.price * 100)}</em>}</div>{link && <div className="ws-under">{link}</div>}{mine && on && <p className="ws-mine">{x.trap}</p>}</li>;
  };

  const more = [{ v: 'off', label: off ? 'Hide the discount field' : 'Discount on the whole project', hint: 'D' }, { v: 'mine', label: mine ? 'Hide what only you see' : 'Show what only you see', hint: 'N' }, ...(est ? [{ v: 'new', label: 'Start a new estimate' }] : [])];
  const sums = <dl className="ws-sums">
    {(t.discount > 0 || t.tax > 0) && <div><dt>Subtotal</dt><dd>{cents(t.subtotal)}</dd></div>}
    {t.discount > 0 && <div><dt>Discount{s.discount?.kind === 'percent' ? ` (${percentOf(s.discount.value)})` : ''}</dt><dd>-{cents(t.discount)}</dd></div>}
    {t.tax > 0 && <div><dt>Sales tax, {t.rate}%</dt><dd>{cents(t.tax)}</dd></div>}
    <div className="ws-total"><dt>Total</dt><dd aria-live="polite">{cents(t.total)}</dd></div></dl>;
  return (
    <main className="pg ws">
      <a className="backlink" href={`#client/${p.id}`}><Icon n="left" s={16} />{called(p)}</a>
      <header className="head"><div><h1>Estimate</h1><p className="lead">For {called(p)}{p.company && p.company !== called(p) ? `, ${p.company}` : ''}{status && <span className="ws-status">{status}</span>}</p></div>
        <Menu items={more} label="More" className="ico ws-more" choose={(v) => (v === 'off' ? openOff() : v === 'mine' ? setMine(!mine) : anew())}><Icon n="more" s={22} /></Menu></header>
      <div className="ws-grid">
        <div className="ws-main">
          <section className="ws-block"><h2>Package</h2><div className="ws-packs" role="group" aria-label="Package">{LIST.map(([k, x]) => <button type="button" key={k} aria-pressed={k === s.pack} onClick={() => put({ pack: k, keys: s.keys.filter((y) => EXTRAS.find((e) => e.key === y)?.in.includes(k)), prices: Object.fromEntries(Object.entries(s.prices).filter(([y]) => y !== 'pack')), more: k === 'app' ? 0 : s.more })}><b>{money(x.from)}</b><span>{x.name}</span></button>)}</div>
            <h3>Already in it</h3><ul className="ws-in">{includedIn(s.pack).map((x) => <li key={x.text}><Icon n="check" s={17} /><span><b>{x.text}</b><small>{x.detail}</small></span></li>)}</ul></section>
          <section className="ws-block ws-said"><h2><label htmlFor="ws-said">What they said</label></h2><p className="soft">Everything, as it comes. It goes into the recap and the prompt for Claude, never into the email or the PDF.</p>
            <Area id="ws-said" value={s.said ?? ''} min={5} maxLength={20_000} onChange={(e) => put({ said: e.target.value })} placeholder="Their business, what bothers them, what they want, dates, budget, names…" /></section>
          <section className="ws-block ws-adds"><h2>Add-ons</h2><p className="soft">Each is paid once, on top of the package.</p>
            {order.map(([group, l]) => <div key={group} role="group" aria-label={group}><h3>{group}</h3><ul>{l.map(row)}</ul></div>)}</section>
          <section className="ws-block ws-free"><h2>Something else they asked for</h2><p className="soft">In their words. Without a price, we price it after the call.</p>
            {free.length > 0 && <ul>{free.map((f, i) => <FreeRow key={i} f={f} i={i} focus={focusFree === i} put={(x) => putFree(i, x)} enter={() => (i === free.length - 1 ? addFree() : document.getElementById(`ws-free-${i + 1}`)?.focus())} />)}</ul>}
            <button type="button" className="btn ws-addfree" onClick={addFree}><Icon n="plus" s={18} />Add a line</button></section>
        </div>
        <aside className="ws-side" aria-label="The estimate">
          <section className="ws-block ws-sum"><h2>Your estimate</h2>
            <ul className="ws-lines">{lines.map((l) => <li key={l.key} className={l.open ? 'ws-open' : undefined}><span>{l.name}</span>{l.key === 'pack' ? priceOf(l) : <em>{l.open ? 'After the call' : l.price ? cents(l.price) : 'Included'}</em>}</li>)}</ul>
            {sums}
            {off && <div className="ws-off" role="group" aria-label="Discount on the whole project"><Seg label="Discount in" value={s.discount?.kind ?? offKind} items={[['percent', '%'], ['amount', '$']]} set={(k) => { setOffKind(k); discount(k, offText); }} />
              <input ref={offInput} autoFocus inputMode="decimal" aria-label={`Discount on the whole project, in ${(s.discount?.kind ?? offKind) === 'percent' ? 'percent' : 'dollars'}`} placeholder={(s.discount?.kind ?? offKind) === 'percent' ? '10' : '100'} value={offText} maxLength={12} onChange={(e) => discount(s.discount?.kind ?? offKind, e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); setOff(false); } }} />
              <button type="button" className="ico" aria-label="No discount" onClick={() => { discount(offKind, ''); setOff(false); }}><Icon n="x" s={18} /></button></div>}
            {open > 0 && backDay && <div className="ws-back"><p>{open === 1 ? 'One part comes' : `${open} parts come`} after the call. The total is without {open === 1 ? 'it' : 'them'}.</p><div className="ws-backday"><span>We come back by</span><DateField label="We come back on the open parts by" value={backDay} clear={false} className="inline" set={(v) => v && put({ back: v })} /></div><small className="soft">They read: “{backOn(backDay)}.”</small></div>}
            <p className="soft ws-valid">Good for {VALID_DAYS} days. Half to start, half at launch.</p>
            <div className="ws-acts">
              {same ? <p className="ws-done"><Icon n="check" s={18} />Compiled{last && last.version > 1 ? `, version ${last.version}` : ''}</p> : <button type="button" className="go" disabled={!!busy} onClick={compile}>{busy === 'compile' ? 'Compiling…' : last ? `Compile version ${last.version + 1}` : 'Compile the estimate'}</button>}
              {same && last && (asking ? <div className="ws-ask"><p>Send {est!.number}{last.version > 1 ? `, version ${last.version},` : ''} to <b>{p.email}</b> with the PDF?</p><div className="actions"><button type="button" className="go" autoFocus disabled={!!busy} onClick={send}>{busy === 'send' ? 'Sending…' : 'Send now'}</button><button type="button" className="btn" onClick={() => setAsking(false)}>Not yet</button></div></div>
                : <div className="actions"><button type="button" className="go" disabled={!!busy || !p.email} title={p.email ? undefined : 'Add their email first'} onClick={() => setAsking(true)}><Icon n="mail" s={18} />{last.sent_at ? 'Send again' : `Send to ${name}`}</button>
                  <button type="button" className="btn" disabled={!!busy} onClick={propose}>{busy === 'proposal' ? 'Making it…' : last.proposal_id ? 'Open the proposal' : 'Turn into a proposal'}</button>
                  <a className="txt" href={`/api/admin/estimates/${est!.id}/pdf?v=${last.version}`} target="_blank" rel="noopener">PDF</a></div>)}
              {!same && last && <p className="soft">Changed since version {last.version}. Compile it to send it.</p>}
              <div className="ws-end">{est?.done_at && same ? <a className="btn" href={`#client/${p.id}/estimate/${est.id}/after`}><Icon n="right" s={18} />After the call</a>
                : <button type="button" className="btn" disabled={!!busy} onClick={finish}><Icon n="check" s={18} />{busy === 'done' ? 'One moment…' : 'Call done'}</button>}
                <small className="soft">{est?.done_at && same ? 'The recap and the proposal.' : 'Compiles it, then the recap for them and the way to the proposal.'}</small></div>
            </div>
          </section>
          {mine && <section className="ws-block ws-only" aria-label="Only you see this"><h2><Icon n="hidden" s={18} />Only you</h2>
            <label className="f"><span>Your notes<small>Never in the email or the PDF</small></span><Area value={s.note} min={3} maxLength={4000} onChange={(e) => put({ note: e.target.value })} placeholder="What they said, what to check" /></label>
            {lines.some((l) => l.price !== l.guide) && <><h3>Your prices</h3><ul className="ws-diff">{lines.filter((l) => l.price !== l.guide).map((l) => <li key={l.key}><span>{l.name}</span><em>{cents(l.guide)} → {cents(l.price)}</em></li>)}</ul></>}
            <p>By the guide: <b>{cents(guideAll)}</b>{guideAll !== t.net && <>, now {cents(t.net)} ({t.net < guideAll ? '-' : '+'}{cents(Math.abs(guideAll - t.net))})</>}. About {weeks} weeks{DECIDED ? '' : ', suggested'}.{!DECIDED && ' The guide prices are suggested too.'}</p>
            {p.tax_rate === 0 && d.tax && <p className="soft">No sales tax for {name}: {p.tax_why}</p>}
            {est && <><h3>Versions of {est.number}</h3><ul className="ws-versions">{est.versions.map((v) => <li key={v.id}><a href={`/api/admin/estimates/${est.id}/pdf?v=${v.version}`} target="_blank" rel="noopener"><span>Version {v.version}, {shortDay(v.created_at.slice(0, 10))}</span><em>{cents(v.total)}</em></a><small>{v.sent_at ? `Sent to ${v.sent_to} ${since(v.sent_at)}` : 'Not sent'}{v.proposal_id ? ', made into a proposal' : ''}</small></li>)}</ul></>}
            {list.length > 1 && <p className="soft">Other estimates: {list.filter((e) => e.id !== eid).map((e, i) => <span key={e.id}>{i ? ', ' : ''}<a className="txt" href={`#client/${p.id}/estimate/${e.id}`} onClick={() => { const v = e.versions[0]; if (v) { setEid(e.id); setS(sheetOf(v)); } }}>{e.number}</a></span>)}</p>}
            <p className="soft">Keys: W for what they said, F for another wish, D for a discount on the whole project, N for this part. Or the “…” at the top.</p></section>}
        </aside>
        <Transcript person={p.id} estimate={eid} />
      </div>
      <div className="ws-bar"><p><span>Total</span><b>{cents(t.total)}</b></p>{same ? <button type="button" className="btn" onClick={() => document.querySelector('.ws-sum')?.scrollIntoView({ block: 'start', behavior: 'smooth' })}>Send or turn into a proposal</button> : <button type="button" className="go" disabled={!!busy} onClick={compile}>{busy === 'compile' ? 'Compiling…' : 'Compile'}</button>}</div>
    </main>
  );
}

/** One wish in their words, with a price or none yet. Enter goes to the next line, or makes one. */
function FreeRow({ f, i, focus, put, enter }: { f: FreeLine; i: number; focus: boolean; put: (f: Partial<FreeLine> | null) => void; enter: () => void }) {
  const [v, setV] = useState(f.price == null ? '' : String(f.price / 100)), was = useRef(f.price);
  if (was.current !== f.price) { was.current = f.price; setV(f.price == null ? '' : String(f.price / 100)); }
  const keep = () => { const t = v.replace(/[$,\s]/g, ''), n = Number(t); put({ price: !t ? null : Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : f.price }); };
  return <li className={f.price == null ? 'ws-freeline ws-open' : 'ws-freeline'}>
    <input id={`ws-free-${i}`} autoFocus={focus} aria-label={`Wish ${i + 1}, in their words`} value={f.text} maxLength={FREE_LENGTH} placeholder="In their words" onChange={(e) => put({ text: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); enter(); } }} />
    <span className="ws-price ws-editing"><i aria-hidden>$</i><input inputMode="decimal" aria-label={`Price of wish ${i + 1}, in dollars. Empty: after the call`} value={v} maxLength={12} placeholder="Later" onChange={(e) => setV(e.target.value)} onBlur={keep} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); keep(); } }} /></span>
    <button type="button" className="ico" aria-label={`Remove wish ${i + 1}`} onClick={() => put(null)}><Icon n="x" s={18} /></button>
    {f.price == null && f.text.trim() && <small className="ws-later">We price it after the call</small>}
  </li>;
}

/** Dollars, typed over the price. Enter or leaving keeps it; Escape doesn't; empty is the guide again. */
function PriceInput({ l, done }: { l: EstLine; done: (cents: number | null | undefined) => void }) {
  const [v, setV] = useState(String(l.price / 100)), end = useRef(false), finish = (c: number | null | undefined) => { if (end.current) return; end.current = true; done(c); };
  const value = () => { const t = v.replace(/[$,\s]/g, ''); if (!t) return null; const n = Number(t); return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : undefined; };
  return <span className="ws-price ws-editing"><i aria-hidden>$</i><input autoFocus inputMode="decimal" aria-label={`Price of ${l.name}, in dollars`} value={v} maxLength={12} onFocus={(e) => e.target.select()} onChange={(e) => setV(e.target.value)} onBlur={() => finish(value())} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); finish(value()); } if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(undefined); } }} /></span>;
}
