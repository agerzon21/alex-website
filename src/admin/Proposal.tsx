import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { isSeo, makesApp, runs } from '../shared/after';
import { begin, starts, type Start } from '../shared/kit';
import { halves, letterOf, monthly, partsClash, partsSum, points, showPartPrices, type Letter } from '../shared/parts';
import type { Kind, Person, PersonPage, Proposal } from '../shared/platform';
import { DECIDED, extrasOf, hasIn, isSuggested, keysIn, notIn, packOf, toOffer, weeksFor, type Extra } from '../shared/scope';
import { cardsOf, clientWays, orList, SOON, waysNamed } from '../shared/pay';
import { groupName, groupsOf, MOST_GROUPS, whenLive, type Group } from '../shared/groups';
import { isDiscount, partPrice, percentOf, withDiscount } from '../shared/discount';
import { useOthers } from './Ways';
import { careTax, offerTax, plusTax, sums } from '../shared/tax';
import Logo from '../site/Logo';
import { NO_CREDIT, PACKAGES, RUNS, SEO_ONCE } from '../site/pricing';
import { baseOf, careOf, careOfPack, careWords, chartMonthly, sizeLine } from '../shared/careplan';
import { careGlance, minutesOf } from '../shared/carewords';
import CareExplain from '../shared/CareExplain';
import { careTexts, charged as planCharged, fixAfterLine, HALF_MONTHS, needsWhy, planOf, PREPAID_MONTHS, priceNote, promoCard, promoText, promoWrong, withAfterLine, YEAR_MONTHS, type CarePlan, type CarePromo } from '../shared/careflow';
import { SizePicker } from './CareSize';
import { api, money, type ApiError, type Clash } from './api';
import { called, first, openAdd, writeTo } from './Add';
import { changedTo, Choose, fromHere, maybe, typed } from './Newer';
import { change, create, hold, note, oops, patch, refresh, useData } from './store';
import { addDays, dayOf, longDay, since, shortDay, today } from './time';
import { Area, Block, DateField, Dollars, Field, Icon, PHONE, Seg, Switch, TestTag, useMedia } from './ui';
import { go } from './where';
import { getDesk, setDesk, type Screen } from './desk';
import { EDITABLE, type ProposalFields } from '../shared/mate';

/**
 * Opens their payments. The server emails them what is open, once ever (platform.ts `opened`), so it waits for the end of Undo, and the note says whether an email goes.
 * Also from the proposal's switch.
 */
export function openPay(person: Person, open: number) {
  const name = first(person), told = person.pay_open_told_at;
  hold('people', person, { pay_soon: false }, `${name} can pay now. ${told ? `They had the email that payment is open on ${shortDay(dayOf(told))}, so no second one goes.` : !open ? 'Nothing of theirs is open yet, so no email goes: the email after their yes says how to pay.' : !person.email ? 'They have no email address, so tell them another way.' : `${name} gets an email with what is open, once this note goes.`}`, name);
}
/** What the assistant was not sure about, until the page is closed. */
export const unsure = new Map<number, string[]>();
export const state = (p: Proposal) => (p.status === 'draft' ? 'draft' : p.status === 'accepted' ? `accepted${p.answered_at ? ` ${since(p.answered_at)}` : ''}` : p.status === 'declined' ? 'declined' : p.seen_at ? `seen ${since(p.seen_at)}` : `sent${p.sent_at ? ` ${since(p.sent_at)}` : ''}, not opened yet`);
type Form = Pick<Proposal, 'title' | keyof Letter | 'items' | 'one_time' | 'monthly' | 'deposit' | 'credit_line' | 'line_free' | 'card_pricing' | 'weeks' | 'valid_until' | 'care_size' | 'care_words' | 'care_why'> & { care_plan: CarePlan; care_promo: CarePromo | null };
const pick = (p: Proposal): Form => ({ title: p.title, ...letterOf(p), items: p.items, one_time: p.one_time, monthly: p.monthly, deposit: p.deposit, credit_line: p.credit_line, line_free: !!p.line_free, card_pricing: p.card_pricing ?? 'single', weeks: p.weeks, valid_until: p.valid_until, care_size: p.care_size ?? null, care_words: p.care_words ?? '', care_plan: planOf(p) ?? (p.monthly > 0 ? 'month' : 'none'), care_why: p.care_why ?? '', care_promo: p.care_promo ?? null });

/** "a, b and c". */
const andList = (l: string[]) => (l.length < 2 ? l[0] ?? '' : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
/** Only these fields of something. */
const only = <T extends object>(o: T, keys: string[]) => Object.fromEntries(Object.entries(o).filter(([k]) => keys.includes(k))) as Partial<T>;
const FORM = ['title', 'intro', 'items', 'needs', 'steps', 'without', 'after', 'one_time', 'monthly', 'deposit', 'credit_line', 'line_free', 'card_pricing', 'weeks', 'valid_until', 'care_size', 'care_words', 'care_plan', 'care_why', 'care_promo'];

/** What Alex picked for "Questions for" on the client's page. */
export const pickedKind = (person: number) => { try { return localStorage.getItem(`gerz.kind.${person}`) as Kind | null; } catch { return null; } };
/** The written parts, in the order the client reads them. While Alex types, each is plain text with one point per line. */
const FIELDS: [Exclude<keyof Letter, 'intro'>, string, string][] = [['needs', 'What you need from them', 'One point per line.'], ['steps', 'How it goes', 'One per line. Accepting makes these the steps of the project.'], ['without', 'Not included', 'One point per line.'], ['after', 'After launch', 'Only if there is more to say. Care, running it themselves and what others charge are always there. Name another price for hosting here, and only yours shows.']];
type Texts = Record<(typeof FIELDS)[number][0], string>;
const texts = (l: Letter): Texts => ({ needs: l.needs.join('\n'), steps: l.steps.join('\n'), without: l.without.join('\n'), after: l.after });

/** The package a proposal is made from, and what its extra parts come to. */
const packIn = (l: Proposal['items']) => l.map((i) => packOf(i.text.trim())).find(Boolean), extra = (l: Proposal['items']) => l.reduce((t, i) => t + (packOf(i.text.trim()) || isDiscount(i) ? 0 : i.price), 0);

/** Writing on the left, what the client will see on the right. Every change saves itself. A part shows its details once they are filled in or the part is being changed. */
export default function Editor({ p, page }: { p: Proposal; page: PersonPage }) {
  const key = `proposal.${p.id}`, [left] = useState(() => typed.get<{ form: Partial<Form>; was: Partial<Proposal> }>(key)); // Typed before, and not saved: somebody changed the same meanwhile, or there was no connection.
  const who = page.person, name = first(who), locked = p.status !== 'draft', [f, setF] = useState(() => ({ ...pick(p), items: p.items.length || locked ? p.items : [{ text: '', detail: '', price: 0 }], ...left?.form })), [doubts, setDoubts] = useState(unsure.get(p.id) ?? []), [st, setSt] = useState(''), [check, setCheck] = useState(false), [busy, setBusy] = useState(false), [side, setSide] = useState<'write' | 'look'>('write'), narrow = useMedia('(max-width:1050px)');
  const [grow, k] = useGrow();
  const [parts, setParts] = useState(() => texts({ ...letterOf(p), ...left?.form } as Letter)), [more, setMore] = useState(false), [opened, setOpened] = useState<number[]>([]), phone = useMedia(PHONE), bare = !f.intro.trim() && f.one_time + f.monthly === 0 && !f.items.some((i) => i.text.trim() || i.detail.trim()), [choosing, setChoosing] = useState(!locked && bare);
  const careTerms = useData<{ terms: object | null }>('admin/care-terms').data;
  const deal = useData<{ agreement: object | null }>('admin/agreement').data, extras = FIELDS.some(([k]) => parts[k].trim());
  const waiting = useRef<Partial<Form>>(left?.form ?? {}), timer = useRef<ReturnType<typeof setTimeout>>(), v = locked ? pick(p) : f;
  // What the server has, as far as this page knows. Fields that Alex is typing in keep the value they began with, so the server notices when somebody else changed them.
  const base = useRef<Proposal>({ ...p, ...left?.was }), flying = useRef<Promise<boolean> | null>(null), [clash, setClash] = useState<Clash | null>(null), stuck = useRef<Clash | null>(null), sent = useRef<Partial<Form> | null>(null); stuck.current = clash;
  const aside = useCallback(() => { const k = Object.keys(waiting.current); typed.set(key, k.length ? { form: waiting.current, was: only(base.current, [...k, 'status']) } : null); }, [key]);
  /** The newest from the server. What was changed elsewhere shows here too, unless Alex is typing there. `mine` was just saved from here. */
  const took = useCallback((r: Proposal, mine: object = {}) => {
    const was = base.current, open = Object.keys(waiting.current), news = FORM.filter((k) => !open.includes(k) && !(k in mine) && JSON.stringify((r as any)[k]) !== JSON.stringify((was as any)[k]));
    base.current = { ...r, ...only(was, open.filter((k) => !(k in mine))), ...(open.length && !Object.keys(mine).length ? { status: was.status } : {}) };
    if (news.length) { setF((o) => ({ ...o, ...only(pick(r), news) })); setParts((o) => ({ ...o, ...only(texts(letterOf(r)), news) })); }
  }, []);
  const run = useCallback(async (leaving = false) => {
    clearTimeout(timer.current); if (stuck.current) { aside(); return false; }
    const b = { ...waiting.current }; waiting.current = {}; if ('title' in b && !b.title?.trim()) delete b.title; if (!Object.keys(b).length) return true; setSt('Saving');
    try {
      const r = await api<Proposal>(`admin/proposals/${p.id}`, leaving ? b : { ...b, was: only(base.current, [...Object.keys(b), 'status']) }); sent.current = null; took(r, b); aside(); setSt('Saved');
      patch((d, path) => (path === `admin/people/${p.person_id}` ? { ...d, proposals: d.proposals.map((x: Proposal) => (x.id === p.id ? { ...x, ...r } : x)) } : d)); return true;
    } catch (e) { const c = (e as ApiError).clash, mine = !!c && fromHere(c, sent.current); waiting.current = { ...b, ...waiting.current }; if (mine) { base.current = { ...base.current, ...c.now }; sent.current = null; return run(leaving); } if (maybe(e)) sent.current = { ...sent.current, ...b }; aside(); setSt('Not saved'); if (c) { stuck.current = c; setClash(c); setCheck(false); refresh(); } else oops(e); return false; }
  }, [p.id, p.person_id, aside, took]);
  /** One after the other: the second one has to know what the first one changed. */
  const save = useCallback((): Promise<boolean> => { const next = (flying.current ?? Promise.resolve(true)).then(() => run()); flying.current = next; next.finally(() => { if (flying.current === next) flying.current = null; }); return next; }, [run]);
  // Leaving with a save on its way: the rest follows at once. It can't name what it began with, because that is changing right now.
  useEffect(() => { const leave = () => { if (flying.current) run(true); else save(); }; addEventListener('pagehide', leave); return () => { removeEventListener('pagehide', leave); save(); }; }, [run, save]);
  useEffect(() => { if (left) save(); }, [left, save]);
  useEffect(() => { if (!flying.current) took(p); }, [p, took]);
  // A draft from before the plans gets its plan as soon as it is opened (src/shared/careflow.ts): care offered is Monthly at that price, none is No care. Sending sends what is saved.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  // An older line under "Not included" about care after the first month says what is agreed now, also in the preview (sending does the same). And two prices, always.
  useEffect(() => {
    if (locked) return;
    const was = points(parts.without), w = fixAfterLine(was, f.care_plan, monthly(f, NO_CREDIT).care), b: Partial<Form> = { ...(p.care_plan == null ? { care_plan: f.care_plan } : {}), ...(f.card_pricing !== 'dual' ? { card_pricing: 'dual' as const } : {}) };
    // Two prices are always on for a proposal being written (Alex, December 19, 2026): the card price covers Stripe's fee, and the lower one shows whenever a way is set up under Money.
    if (b.card_pricing) setF((o) => ({ ...o, card_pricing: 'dual' }));
    if (w.join('\n') !== was.join('\n')) { setParts((o) => ({ ...o, without: w.join('\n') })); setF((o) => ({ ...o, without: w })); Object.assign(b, { without: w }); }
    if (Object.keys(b).length) { waiting.current = { ...waiting.current, ...b }; save(); }
  }, []);
  const settle = (mine: boolean) => {
    const c = clash!, own = { wait: waiting.current, f, parts }; base.current = { ...base.current, ...c.now }; stuck.current = null; setClash(null);
    if (mine) { save(); return; }
    waiting.current = {}; aside(); const newer = { ...base.current, ...p, ...c.now } as Proposal; base.current = newer; setF(pick(newer)); setParts(texts(letterOf(newer))); setSt('');
    note('The newer one is here', { undo: () => { setParts(own.parts); setF(own.f); put(own.wait); } });
  };
  const put = (b: Partial<Form>) => { setF((o) => ({ ...o, ...b })); waiting.current = { ...waiting.current, ...b }; setSt(''); setCheck(false); clearTimeout(timer.current); timer.current = setTimeout(save, 700); if (stuck.current) aside(); };
  // What is on the page right now, also for an undo that is pressed later.
  const now = useRef({ f, parts }); now.current = { f, parts };
  // Care after the first 30 days, as decided with the client on the call (Alex, December 19, 2026; src/shared/careflow.ts): Monthly, Yearly or No care, and the price.
  // No care is $0, and the gerz.dev line as it was chosen; a plan again brings back what it was, or the recommended price of the size, or the care of the package (pricing.ts).
  // "Not included" says the same: its care line follows the plan and the price.
  const careOn = f.care_plan !== 'none', lastCare = useRef<Partial<Form> | null>(null);
  const afterParts = (plan: CarePlan, price: number): Partial<Form> => { const was = points(parts.without), w = withAfterLine(was, plan, price); if (w.join('\n') === was.join('\n') || (!was.length && !extras)) return {}; setParts({ ...parts, without: w.join('\n') }); return { intro: f.intro, needs: points(parts.needs), steps: points(parts.steps), without: w, after: parts.after }; };
  const plan = (to: CarePlan) => {
    if (to === f.care_plan) return;
    // The gerz.dev line stays as it was chosen, whatever the plan: without care, leaving it out costs nothing, and Alex may leave it out free for anyone (Alex, December 19, 2026).
    if (to === 'none') { lastCare.current = { monthly: careNow }; return put({ care_plan: 'none', monthly: 0, line_free: false, care_promo: null, ...afterParts('none', 0) }); }
    // Back to a plan: care alone as it was, or the recommended price, or the package's. A line that was left out without care stays out, free, so nothing is added silently.
    const alone = lastCare.current?.monthly || (f.care_size ? chartMonthly(f.care_size, false) : careOf(f) || careOfPack(PACKAGES[0]));
    const b: Partial<Form> = careOn ? {} : f.credit_line ? { monthly: alone } : { monthly: alone, line_free: true };
    const m = monthly({ ...f, ...b }, NO_CREDIT);
    put({ ...b, care_plan: to, ...(to !== 'month' && f.care_promo ? { care_promo: null } : {}), ...afterParts(to, m.care) }); // A promotion goes only with Monthly.
  };
  /** A new price for care itself; the gerz.dev line keeps what it adds. */
  const setCare = (c: number) => { const add = !f.credit_line && !f.line_free && f.monthly > 0 ? NO_CREDIT : 0, to = c > 0 ? c + add : 0; put({ monthly: to, ...afterParts(f.care_plan, monthly({ ...f, monthly: to }, NO_CREDIT).care) }); };
  // One choice for the gerz.dev line (Alex, December 19, 2026): shown, left out for NO_CREDIT more a month on care, or left out free. The care field is always the price of care itself:
  // `monthly` stores care plus the line's NO_CREDIT when it is charged (shared/parts.ts `monthly`), so picking another choice never changes the care Alex typed. Without care there is nothing to charge.
  const lineCharged = !f.credit_line && !f.line_free && f.monthly > 0, careNow = Math.max(0, f.monthly - (lineCharged ? NO_CREDIT : 0));
  const lineAt: 'shown' | 'paid' | 'free' = f.credit_line ? 'shown' : careOn && !f.line_free ? 'paid' : 'free';
  const lineChoices: [typeof lineAt, string][] = careOn ? [['shown', 'Shown'], ['paid', `Left out, +${money(NO_CREDIT)} a month on care`], ['free', 'Left out, free']] : [['shown', 'Shown'], ['free', 'Left out']];
  const lineTo = (v: typeof lineAt) => put(v === 'shown' ? { credit_line: true, line_free: false, monthly: careNow } : v === 'paid' ? { credit_line: false, line_free: false, monthly: careNow > 0 ? careNow + NO_CREDIT : 0 } : { credit_line: false, line_free: careOn, monthly: careNow });
  // Every client keeps the hosting in their own name and pays it directly (Alex, December 18, 2026), so an older "Not included" line that says care includes it becomes the line of today, with or without a size, and never goes back.
  const size = (s: Form['care_size']) => {
    const was = points(parts.without), w = was.map((x) => x.replace(HOSTING_IN_ANY, HOSTING_OWN)), b: Partial<Form> = s ? { care_size: s, monthly: chartMonthly(s, !f.credit_line && !f.line_free) } : { care_size: null, care_words: '' };
    if (w.join('\n') !== was.join('\n')) { setParts({ ...parts, without: w.join('\n') }); Object.assign(b, { intro: f.intro, needs: points(parts.needs), steps: points(parts.steps), without: w, after: parts.after }); }
    put(b);
  };
  // A discount in percent is counted again from the other parts first (src/shared/discount.ts), so it stays applied and the total keeps it.
  const items = (given: Proposal['items']) => {
    const l = withDiscount(given), { f, parts } = now.current, add = (x: Proposal['items']) => x.reduce((t, i) => t + i.price, 0), sum = add(l), half = f.deposit === Math.round(f.one_time / 2), b: Partial<Form> = { items: l };
    if (sum !== add(f.items)) Object.assign(b, { one_time: sum }, half ? { deposit: Math.round(sum / 2) } : f.deposit > sum ? { deposit: sum } : {});
    // Care follows the price list while it is the one suggested: an app added to a website makes it an app's care, as the call said (careplan.ts `careOf`).
    const line = (care: number) => (care && !f.credit_line && !f.line_free ? NO_CREDIT : 0), careWas = careOf({ ...f, items: f.items }), careNow = careOf({ ...f, items: l });
    if (!f.care_size && careWas !== careNow && careNow > 0 && f.monthly === careWas + line(careWas)) b.monthly = careNow + line(careNow);
    // An extra part that comes or goes also changes the weeks and what isn't included, as long as both are still as they were suggested.
    const is = packIn(l) ?? packIn(f.items);
    if (is && keysIn(l).join() !== keysIn(f.items).join()) {
      if (f.weeks === weeksFor(is, extra(f.items))) b.weeks = weeksFor(is, extra(l));
      const was = notIn(is, keysIn(f.items))[0], to = notIn(is, keysIn(l))[0] ?? '', list = points(parts.without);
      if (was && list.includes(was)) { b.without = list.map((x) => (x === was ? to : x)).filter(Boolean); setParts({ ...parts, without: b.without.join('\n') }); }
    }
    put(b);
  };
  const total = (one_time: number) => put({ one_time, deposit: f.deposit === Math.round(f.one_time / 2) ? Math.round(one_time / 2) : Math.min(f.deposit, one_time) });
  const item = (i: number, b: Partial<Proposal['items'][number]>) => items(f.items.map((x, k) => (k === i ? { ...x, ...b } : x)));
  // One proposal, several projects (src/shared/groups.ts). With one group the editor is as it was.
  const gs = groupsOf(f), split = gs.length > 1, named = (g: Group) => (g.own ? undefined : g.name), groupOf = (x: Proposal['items'][number]) => { const g = gs.find((y) => y.items.includes(x)); return g && !g.own ? g.name : ''; };
  const withGroup = (x: Proposal['items'][number], name: string | undefined) => { const { group: _, ...rest } = x; return name ? { ...rest, group: name } : rest; };
  const regroup = (g: Group, name: string | undefined) => items(now.current.f.items.map((x, k) => (g.at.includes(k) ? withGroup(x, name) : x)));
  const addTo = (g: Group) => { const l = [...f.items], at = g.at.length ? Math.max(...g.at) + 1 : l.length; l.splice(at, 0, { text: '', detail: '', price: 0, ...(named(g) ? { group: g.name } : {}) }); setOpened([at]); items(l); };
  const another = () => { const n = gs.length + 1; setOpened([f.items.length]); items([...f.items, { text: '', detail: '', price: 0, group: `Project ${n}` }]); };
  const row = (x: Proposal['items'][number], i: number) => { const open = opened.includes(i); return <li key={i}><div className="itemtop" style={phone ? { flexWrap: 'wrap' } : undefined}>
              <input value={x.text} style={phone ? { flex: '1 1 calc(100% - 52px)' } : undefined} onFocus={() => !open && setOpened([...opened, i])} onChange={(e) => item(i, { text: e.target.value })} placeholder="Part" aria-label={`Part ${i + 1}`} />
              {isDiscount(x) ? <div className="discount" style={{ display: 'flex', alignItems: 'center', gap: 3, ...(phone ? { order: 2 } : {}) }} title={x.off ? `${percentOf(x.off)} of the other parts. Typing an amount makes it fixed.` : 'Off the whole proposal.'}><b aria-hidden>-</b><Dollars label={`Discount, part ${i + 1}${x.off ? `, ${percentOf(x.off)}` : ''}`} value={-x.price} set={(n) => item(i, { price: 0 - n, off: 0 })} /></div>
                : (!phone || open || x.price > 0) && <div style={phone ? { order: 2 } : undefined}><Dollars label={`Price of part ${i + 1}`} value={x.price} set={(price) => item(i, { price })} /></div>}
              <button type="button" className="ico" aria-label={`Remove part ${i + 1}`} onClick={() => { const gone = f.items[i]; setOpened([]); items(f.items.filter((_, k) => k !== i)); /* What was changed meanwhile stays. */ note('Part removed', { undo: () => { const l = [...now.current.f.items]; l.splice(i, 0, gone); items(l); } }); }}><Icon n="x" s={18} /></button></div>
              {(open || x.detail || !x.text) && <Area value={x.detail} min={1} onChange={(e) => item(i, { detail: e.target.value })} placeholder="What it means for them" aria-label={`Details of part ${i + 1}`} />}{split && open && <label className="soft movegroup">Project <select value={groupOf(x)} onChange={(e) => items(f.items.map((y, k) => (k === i ? withGroup(y, e.target.value || undefined) : y)))} aria-label={`Project of part ${i + 1}`}>{gs.map((g, gi) => <option key={gi} value={g.own ? '' : g.name}>{g.name || `Project ${gi + 1}`}</option>)}</select></label>}{isSuggested(x) && <small className="soft">Suggested price</small>}</li>; };
  // All of them go together, so an older proposal gets its fields at the first change.
  const part = (b: Partial<Texts>) => { const n = { ...parts, ...b }; setParts(n); put({ intro: f.intro, needs: points(n.needs), steps: points(n.steps), without: points(n.without), after: n.after }); };
  // The client's assistant (Helper.tsx, desk.ts `screen`) reads what stands here, typed but not saved too, and its changes come in here: through put and items,
  // so they save, clash and undo as Alex's own typing does. A sent proposal takes none: Alex presses "Change it" first.
  const mine = useRef({ put, items, locked }); mine.current = { put, items, locked };
  useEffect(() => {
    const screen: Screen = {
      kind: 'proposal', id: p.id, person: p.person_id, status: p.status,
      read: () => Object.fromEntries(EDITABLE.map((k) => [k, (now.current.f as Record<string, unknown>)[k] ?? null])) as ProposalFields,
      apply: (set) => {
        if (mine.current.locked) return null;
        const old = now.current, { items: list, ...rest } = set, lines = (l: string[] | undefined, was: string) => (l ? l.join('\n') : was);
        if (list) mine.current.items(list);
        if (Object.keys(rest).length) { mine.current.put(rest as Partial<Form>); setParts((o) => ({ needs: lines(rest.needs, o.needs), steps: lines(rest.steps, o.steps), without: lines(rest.without, o.without), after: rest.after ?? o.after })); }
        // Back to what stood here, in every field the change touched, also the ones the parts moved (the total, the start, care, the weeks, "not included").
        return () => { const touched = [...new Set([...Object.keys(set), 'one_time', 'deposit', 'monthly', 'weeks', 'without'])].filter((k) => JSON.stringify((old.f as Record<string, unknown>)[k]) !== JSON.stringify((now.current.f as Record<string, unknown>)[k])); if (touched.length) mine.current.put(only(old.f, touched)); setParts(old.parts); };
      },
    };
    setDesk({ screen }); return () => { if (getDesk().screen === screen) setDesk({ screen: null }); };
  }, [p.id, p.person_id, p.status]);
  const start = (s: Start) => {
    const was = f, old = parts, lines = doubts, b = begin(s, page), say = (l: string[]) => { setDoubts(l); if (l.length) unsure.set(p.id, l); else unsure.delete(p.id); };
    // A size stays when the proposal is begun again, so its chart price comes along. An older line under "Not included" that says care includes the hosting never does.
    const own = { ...b.form, without: b.form.without.map((x) => x.replace(HOSTING_IN_ANY, HOSTING_OWN)) }, form = f.care_size ? { ...own, ...(own.monthly ? { monthly: chartMonthly(f.care_size, !own.credit_line && !f.line_free) } : {}) } : own;
    put({ ...form, valid_until: f.valid_until ?? addDays(today(), 21) }); setParts(texts(form)); say(b.check); setChoosing(false); setMore(false); setOpened([]); scrollTo(0, 0);
    if (!bare) note('The proposal was replaced', { undo: () => { put(was); setParts(old); say(lines); } });
  };
  const addExtras = () => { if (!extras) { const b = texts(begin(starts(page, pickedKind(who.id)).best, page).form); part({ without: b.without.replace(HOSTING_IN_ANY, HOSTING_OWN), needs: b.needs, steps: b.steps }); } setMore(true); };
  const halves = /\bhalf\b/i.test(parts.steps) && f.deposit !== Math.round(f.one_time / 2);
  const addPart = (x: Extra, price: number) => items([...f.items.filter((i) => i.text.trim() || i.detail.trim() || i.price), { text: x.key === 'pages' ? '1 more page' : x.name, detail: x.detail, price }]);
  // The parts' prices and the total must agree before anything is sent (the server refuses it too). Parts without prices, or one part with all of it, are fine.
  const clashed = !locked && partsClash(f), clashAt = partsSum(f), clashSay = clashed ? `The parts add up to ${money(clashAt)}, but the total says ${money(f.one_time)}.` : '';
  const is = packIn(f.items), offer = is && toOffer(is, keysIn(f.items)), miss = [!f.title.trim() && 'a title', !f.items.some((i) => i.text.trim()) && 'at least one thing they get', f.one_time === 0 && 'a price'].filter(Boolean) as string[];
  // Nothing here stops Alex. It is what a tired eye misses.
  const { best, why } = starts(page, pickedKind(who.id)), pack = [...PACKAGES, RUNS].find((x) => f.items.some((i) => i.text.trim() === x.name)) ?? (/asked/.test(why) ? best.pack : undefined), least = pack?.from ?? SEO_ONCE;
  // The care named here against the price list, which the call and its email used: one number everywhere, unless Alex decided otherwise on purpose.
  const listed = careOf(f), m = monthly(f, NO_CREDIT), ownCare = m.care - m.line, careSlip = !f.care_size && listed > 0 && ownCare > 0 && ownCare !== listed && `Care is ${money(Math.max(0, ownCare))} a month here, but ${makesApp(f) ? 'with an app' : 'for this package'} the price list says ${money(listed)}, as the call and its email do.`;
  const liveOn = page.projects.find((x) => x.id === p.project_id)?.live_on, slips = [!runs(f, liveOn) && !isSeo(f) && !liveOn && !f.after.trim() && 'It names no costs after launch. If there are any, write them down first.', !p.project_id && f.one_time < least && `${money(f.one_time)} is less than ${money(least)}, where ${pack ? `"${pack.name}"` : 'your prices'} ${pack ? 'starts' : 'start'}.`, !!f.one_time && f.deposit !== Math.round(f.one_time / 2) && `They start with ${money(f.deposit)}, not with half.`, f.items.some((i) => !i.text.trim() && (i.detail.trim() || i.price)) && 'One part has no name.', ...(is ? f.items.filter((i) => i.price > 0 && keysIn([i]).some((k) => hasIn(is).includes(k))).map((i) => `"${i.text}" is in the price of this package now, but costs ${money(i.price)} here.`) : []), ...gs.filter((g) => /^Project \d+$/.test(g.name)).map((g) => `One project is still called "${g.name}". Give it its real name: it becomes the project's name on ${name}'s page.`), f.items.some(isSuggested) && `Only suggested, not decided by you: ${f.items.filter(isSuggested).map((i) => `${i.text} (${money(i.price)})`).join(', ')}.`, careSlip,
    !f.credit_line && !f.line_free && f.monthly > 0 && f.monthly <= NO_CREDIT && `Care is ${money(f.monthly)} a month here, which only pays for leaving out the gerz.dev line. Give care its price, or turn care off: without care, leaving the line out costs nothing.`,
    !split && f.title.trim().length > 60 && `The title becomes the project's name on ${name}'s page and in the emails about paying ("due when … goes live"). A shorter one reads better there, or rename the project after the yes.`,
    careOn && f.monthly > 0 && f.without.some((x) => /\b(monthly care|care plan|looking after it)\b/i.test(x)) && '"Not included" still names monthly care, but care is on.',
    planCharged(f.care_plan) && careTerms && !careTerms.terms && `No Care terms are published yet, so ${name} ticks only the box with the plan, the price, the start and cancelling. Publish them under Money first, so accepting includes them.`,
    careOn && f.care_size && needsWhy(chartMonthly(f.care_size, false), ownCare) && !f.care_why?.trim() && `Care is above the recommended ${money(chartMonthly(f.care_size, false))} for size ${f.care_size}. Write why for ${name}, or use the recommended price.`,
    promoWrong(f.care_promo, f.care_plan, monthly(f, NO_CREDIT).care) && `${promoWrong(f.care_promo, f.care_plan, monthly(f, NO_CREDIT).care)} Change the promotion, or take it out.`,
    [...f.without, f.after].some((x) => HOSTED_BY_US.test(x)) && 'The hosting stays in their name and on their card, but "Not included" or "After launch" still says it is included or in your account.'].filter(Boolean) as string[];
  const send = async () => { setBusy(true); if (await save()) { try { await api(`admin/proposals/${p.id}/send`, { was: only(base.current, [...FORM, 'status']) }); note(`The proposal went to ${who.email}`); refresh(); setCheck(false); go(`client/${who.id}`); } catch (e) { const c = (e as ApiError).clash; if (c) { took({ ...base.current, ...c.now } as Proposal); setCheck(false); refresh(); note(c.now.status === 'sent' ? 'It is already marked as sent. Read it here before you send it again.' : `Not sent. In another tab or on another device you changed ${changedTo(c)}. It shows here now, so read it once more.`, { bad: true }); } else oops(e); } } setBusy(false); };
  const reopen = async () => { try { await api(`admin/proposals/${p.id}`, { status: 'draft' }); refresh(); note(`Open again. ${name} can accept it once you send it again.`); } catch (e) { oops(e); } };
  const again = async (form: Form = pick(p), said = 'A new draft with the same text') => { const x = await create<Proposal>('proposals', { person_id: p.person_id, project_id: p.project_id, ...form, card_pricing: 'dual', valid_until: addDays(today(), 21) }, said); if (x?.id) go(`client/${who.id}/proposal/${x.id}`); return x; };
  const answered = clash?.now.status === 'accepted', moved = !!clash && clash.fields.includes('status');
  // A draft shows the tax that counts now. Sending fixes it.
  const tax = locked ? p.tax : offerTax(page.tax, who, v), t = sums({ ...v, tax });
  const paper = <Paper liveOn={liveOn} p={{ ...p, ...v, tax, ...(locked ? {} : { care_normal: planCharged(v.care_plan) && v.care_size ? chartMonthly(v.care_size, false) : null }) }} who={who.name || who.email || called(who)} deal={!!deal?.agreement} soon={!!who.pay_soon} peek={locked ? undefined : `What ${name} sees`} />;
  return (
    <main className="pg proposal">
      <a className="backlink" href={`#client/${who.id}`}><Icon n="left" s={16} />{called(who)}</a>
      <header className="head"><div><h1>{locked ? 'Proposal' : 'Write the proposal'}<TestTag p={who} /></h1><p className="lead">{p.number}{locked ? `, ${state(p)}` : st ? <span role="status">, {st.toLowerCase()}</span> : ', draft'}{p.status === 'accepted' && p.accepted_name && ` by ${p.accepted_name}`}</p></div>
        {locked ? <div className="actions">{p.status === 'accepted' && <a className="btn" href={`#client/${who.id}/signed/${p.id}`}><Icon n="file" s={18} />Signed copy</a>}{p.status !== 'accepted' && <button className="btn" onClick={reopen}><Icon n="edit" s={18} />Change it</button>}<button className="btn" onClick={() => again()}><Icon n="copy" s={18} />Copy to a new draft</button>{p.status !== 'accepted' && <button className="go" onClick={() => writeTo(who)}>Write to {name}</button>}</div> : choosing || check ? null : <button className="go" disabled={miss.length > 0 || busy || !!clash || clashed} onClick={() => setCheck(true)} title={miss.length ? `Still needs ${miss.join(', ')}` : clashSay || undefined}>Send to {name}</button>}</header>
      {clash && <Choose clash={clash} mine={answered ? 'New draft with mine' : moved ? 'Change it, with mine' : undefined} take={() => settle(false)} keep={answered ? async () => { if (await again({ ...f, ...waiting.current } as Form, 'A new draft with what you typed')) settle(false); } : () => settle(true)}>{moved ? (answered ? `${name} accepted it meanwhile, without what you typed here.` : clash.now.status === 'draft' ? undefined : `It was sent from another tab or device, without what you typed here. With yours, ${name} can't accept it until you send it again.`) : undefined}</Choose>}
      {check && <div className="second" role="group" aria-label="Check before sending"><div><h2>Send this to {called(who)}?</h2><p>{who.email ? <>An email goes to <b>{who.email}</b></> : <><b>Add their email first.</b> Then they get one</>} with a link to read and accept it. {money(t.total)} once{t.tax > 0 && `, with ${money(t.tax)} sales tax (${t.rate}%)`}{f.deposit > 0 && `, ${money(t.first)} of it to start`}{cardsOf({ ...v, tax }) && `. By card ${money(cardsOf({ ...v, tax })!.total)}`}.{who.pay_soon && ` ${SOON.replace('here ', 'on their page ')}`} {page.tax && !t.tax && `No sales tax on this one${who.tax_rate === 0 ? `: ${who.tax_why}` : ''}. `}{planCharged(f.care_plan) ? `Accepting includes care after the first 30 days: ${f.care_plan === 'year' ? `${money(monthly(f, NO_CREDIT).care * YEAR_MONTHS)} a year` : `${money(monthly(f, NO_CREDIT).care)} a month`}, from the later of day 30 or launch, with the Care terms.${f.care_plan === 'month' && f.care_promo ? ` ${promoText(f.care_promo, monthly(f, NO_CREDIT).care, promoCard(f.care_promo, tax?.care ?? 0))}.` : ''} ` : f.care_plan === 'none' ? 'No care after the first 30 days: we hand everything over then. ' : ''}{split && ` Their yes makes ${gs.length} projects: ${andList(gs.map((g) => `"${g.name}"`))}. The payments go on the first.`}</p>{slips.map((s) => <p key={s} className="slip">{s}</p>)}</div><div className="actions"><button className="btn" onClick={() => setCheck(false)}>Keep writing</button>{who.email ? <button className="go" autoFocus disabled={busy || !!promoWrong(f.care_promo, f.care_plan, monthly(f, NO_CREDIT).care)} onClick={send}>{busy ? 'Sending…' : 'Send now'}</button> : <button className="go" onClick={() => openAdd({ what: 'client', person: who })}>Add their email</button>}</div></div>}
      {!locked && !choosing && doubts.length > 0 && <div className="doubts"><p><b>Check these before you send it</b><button className="txt" onClick={() => { unsure.delete(p.id); setDoubts([]); }}>Done</button></p><ul>{doubts.map((x) => <li key={x}>{x}</li>)}</ul></div>}
      {!locked && !choosing && miss.length > 0 && <p className="quiet-line">Still needs {miss.join(', ')}.</p>}
      {!locked && !choosing && clashed && <div className="said" role="alert"><p><b>{clashSay}</b> {name} would read part prices that don't make the price. Change a part, or the total, before you send it.</p><div className="actions"><button className="btn" onClick={() => total(clashAt)}>Make the total {money(clashAt)}</button></div></div>}
      {locked ? <div className="papers">{paper}</div> : choosing ? <Starts page={page} start={start} keep={bare ? undefined : () => setChoosing(false)} /> : <>
        {narrow && <Seg label="View" className="full" value={side} items={[['write', 'Write'], ['look', `What ${name} sees`]]} set={setSide} />}
        <div className="pair" ref={grow} style={k > 1 ? { zoom: k } : undefined}>
          {(!narrow || side === 'write') && <form className="form editor" onSubmit={(e) => e.preventDefault()}>
            <Field label="Title" wide><input value={f.title} onChange={(e) => put({ title: e.target.value })} placeholder="A booking site for your studio" /></Field>
            <Field label="Opening" hint="What changes for them, in their words." wide><Area value={f.intro} min={3} onChange={(e) => put({ ...(extras ? { needs: points(parts.needs), steps: points(parts.steps), without: points(parts.without), after: parts.after } : {}), intro: e.target.value })} /></Field>
            <div className="f wide"><span>What they get</span>{split ? gs.map((g, gi) => <div key={gi} className="pgroup" role="group" aria-label={`Project ${gi + 1}`}>
              <div className="pgrouptop"><GroupName value={g.own ? '' : g.name} placeholder={f.title.trim() || 'Named after the proposal'} label={`Name of project ${gi + 1}`} first={gi === 0} set={(n) => regroup(g, n)} />{gi > 0 && <button type="button" className="ico" aria-label={`Remove project ${gi + 1}, keeping its parts`} onClick={() => { const was = f.items; regroup(g, named(gs[0])); note(`Its parts belong to ${gs[0].name || 'the first project'} now`, { undo: () => items(was) }); }}><Icon n="x" s={18} /></button>}</div>
              <small className="soft">{gi === 0 ? 'Has the payments, one set for the whole proposal.' : 'Its own project, steps and requests. Paid with this proposal.'}</small>
              <ul className="items">{g.at.map((i) => row(f.items[i], i))}</ul><button type="button" className="btn small" onClick={() => addTo(g)}><Icon n="plus" s={16} />Add a part</button></div>)
              : <><ul className="items">{f.items.map(row)}</ul><button type="button" className="btn small" onClick={() => items([...f.items, { text: '', detail: '', price: 0 }])}><Icon n="plus" s={16} />Add a part</button></>}
              {gs.length < MOST_GROUPS && <button type="button" className="btn small" style={{ marginLeft: split ? 0 : 8, display: split ? 'flex' : undefined, width: split ? 'fit-content' : undefined, marginTop: split ? 14 : undefined }} onClick={another}><Icon n="plus" s={16} />{split ? 'Add another project' : 'Make it two projects'}</button>}{is && <Extras list={extrasOf(is).filter((x) => !keysIn(f.items).includes(x.key))} free={(x) => !!x.one?.includes(is) && !extrasOf(is).some((y) => y.one?.includes(is) && keysIn(f.items).includes(y.key))} add={addPart} />}{offer && <Offer x={offer} mark={!DECIDED} add={() => addPart(offer, offer.price)} />}</div>
            {more ? FIELDS.map(([k, label, hint]) => <Field key={k} label={label} hint={hint} wide><Area value={parts[k]} min={1} onChange={(e) => part({ [k]: e.target.value })} /></Field>)
              : <div className="f wide"><button type="button" className="btn small" onClick={addExtras}><Icon n={extras ? 'edit' : 'plus'} s={16} />{extras ? 'Change' : 'Add'} what you need, the steps and what isn't included</button></div>}
            <Field label="Total, once" hint={clashed ? `The parts add up to ${money(clashAt)}.` : 'The parts add up here.'} group><Dollars label="Total, once" value={f.one_time} set={total} /></Field>
            <OnlyCard f={f} tax={tax} name={name} wide />
            <Field label="To start" hint={halves ? 'The steps still say half.' : f.one_time ? `${Math.round((f.deposit / f.one_time) * 100)}% of ${money(f.one_time)}` : undefined} group><Dollars label="To start" value={f.deposit} set={(deposit) => put({ deposit: Math.min(deposit, f.one_time) })} /></Field>
            <Field label="Weeks of work" hint={is && !DECIDED && f.weeks === weeksFor(is, extra(f.items)) ? 'Suggested.' : undefined}><input inputMode="numeric" value={f.weeks ?? ''} placeholder="Not said" onChange={(e) => put({ weeks: Math.min(104, Number(e.target.value.replace(/\D/g, ''))) || null })} /></Field>
            <Field label="Good until" group><DateField label="Good until" short value={f.valid_until} set={(valid_until) => put({ valid_until })} /></Field>
            <div className="f wide"><span>After the yes</span><div className="opts">
              <CarePlanField f={f} name={name} plan={plan} setCare={setCare} put={put} line={m.line} size={size} rate={tax?.care ?? 0} />
              <div className="opt"><Switch on={!!who.pay_soon} set={(on) => (on ? change('people', who, { pay_soon: true }, `${name}'s payments open soon`) : openPay(who, page.payments.filter((x) => !x.paid_on && !x.monthly).length))}><span className="two-line"><b>Hold payment until I open it</b><small>{who.pay_soon ? `On: ${name} can sign now, but can't pay until you open payment on their page.` : `Off: ${name} can pay by card right after accepting.`}</small></span></Switch></div>
            </div></div>
            <div className="f wide"><span id="lineq">gerz.dev line in their footer</span><div className="seg lineseg" role="group" aria-labelledby="lineq">{lineChoices.map(([v, l]) => <button type="button" key={v} aria-pressed={v === lineAt} onClick={() => v !== lineAt && lineTo(v)}>{l}</button>)}</div>
              <small className="soft linesay">{lineAt === 'shown' ? 'A small “gerz.dev” line stays in their footer.' : !careOn ? "No line. Without care the site is theirs, so leaving it out costs nothing." : lineAt === 'paid' ? `No line. Care is ${money(careNow)} + ${money(NO_CREDIT)} for leaving it out: ${money(careNow + NO_CREDIT)} a month in all.` : `No line, at no charge. Care stays ${money(careNow)} a month.`}</small></div>
            <div className="f wide"><button type="button" className="btn small" onClick={() => { setChoosing(true); scrollTo(0, 0); }}>Start over</button></div>
          </form>}
          {(!narrow || side === 'look') && <div className="look">{paper}</div>}
        </div></>}
    </main>
  );
}
/** Past this width the form and "What … sees" are as wide as they need to be: on a wider screen, or zoomed out, both grow together like the same page shown larger, so the preview keeps the lines of a page and no room is left empty. */
const WIDE = 1430;
/** How much larger the pair is drawn: 1 up to WIDE pixels of room, more after. Measured on the page around it, which the pair's size doesn't change. */
function useGrow() {
  const [el, setEl] = useState<HTMLElement | null>(null), [k, setK] = useState(1);
  useLayoutEffect(() => {
    const room = el?.parentElement; if (!room) return;
    const fit = () => { const s = getComputedStyle(room); setK(Math.max(1, Math.floor(((room.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight)) / WIDE) * 100) / 100)); };
    fit(); const o = new ResizeObserver(fit); o.observe(room); return () => o.disconnect();
  }, [el]);
  return [setEl, k] as const;
}
/**
 * Two prices are always on (src/shared/pay.ts). Without a way to pay without a card set up under Money, the client still reads the agreed price "by Zelle, Venmo or Cash App", but has
 * no handle to send it to, so only the card price, with Stripe's fee in it, can really be paid (G-101: $2,111.86 instead of $2,050, December 19, 2026). A quiet note beside the total says so, with the way to Money; it never blocks sending.
 */
function OnlyCard({ f, tax, name, wide }: { f: Form; tax: Proposal['tax']; name: string; wide?: boolean }) {
  const ways = useData<{ ways: Parameters<typeof waysNamed>[0] }>('admin/ways').data, c = cardsOf({ ...f, tax });
  if (!ways || waysNamed(ways.ways) || !c || !(f.one_time > 0)) return null; // Not before Money is known, so it never flashes.
  const say = <p className="soft onlycard" role="note">No Zelle, Venmo or Cash App set up under Money yet: <a href="#money">set one up</a> so {name} can pay {money(sums({ ...f, tax }).total)} without the card fee. By card it is {money(c.total)}.</p>;
  return wide ? <div className="f wide">{say}</div> : say;
}
/** What else this package could have, with its price and what to know before offering it. */
function Extras({ list, free, add }: { list: Extra[]; free: (x: Extra) => boolean; add: (x: Extra, price: number) => void }) {
  const [open, setOpen] = useState(false);
  return <><button type="button" className="btn small" aria-expanded={open} style={{ marginLeft: 8 }} onClick={() => setOpen(!open)}>{open ? 'Hide extra parts' : 'Extra parts'}</button>
    {open && <>{!DECIDED && <p className="soft" style={{ margin: '8px 0 2px' }}>These prices are suggested. You haven't decided them yet.</p>}<ul className="rowlist">{list.map((x) => <li key={x.key}><div><button type="button" className="rowtext" onClick={() => add(x, free(x) ? 0 : x.price)}><span><b>{x.name}</b><small>{x.trap}</small></span><em>{free(x) ? 'In the price' : money(x.price)}</em></button></div></li>)}</ul></>}</>;
}
/** What Alex offers in every proposal, unticked: it costs nothing until Alex adds it. */
function Offer({ x, mark, add }: { x: Extra; mark: boolean; add: () => void }) {
  return <ul className="rowlist" aria-label="Suggested"><li><div><button type="button" className="rowtext" role="checkbox" aria-checked={false} onClick={add}><span><b>Offer it: {x.name}</b><small>Not in the price until you tick it. {x.detail}</small></span><em>{money(x.price)}{mark && <small>Suggested</small>}</em></button></div></li></ul>;
}
/** Where a new proposal begins: the one that fits what is known, then the others. One tap fills in everything. */
function Starts({ page, start, keep }: { page: PersonPage; start: (s: Start) => void; keep?: () => void }) {
  const { best, why, rest } = starts(page, pickedKind(page.person.id)), row = (s: Start, line = s.line) => <li key={s.key}><div><button type="button" className="rowtext" onClick={() => start(s)}><span><b>{s.name}</b><small>{line}</small></span>{s.price > 0 && <em>{s.pack ? 'from ' : ''}{money(s.price)}</em>}</button></div></li>;
  return <div className="papers"><div style={{ width: '100%', maxWidth: 760 }}><Block title="Start from" act={keep && <button className="txt" onClick={keep}>Keep what I have</button>}><ul className="rowlist">{row(best, `${why} ${best.line}`.trim())}{rest.map((s) => row(s))}</ul></Block></div></div>;
}
/** Their page, in the same order. */
function Paper({ p, who, deal, liveOn, soon, peek }: { p: Proposal; who: string; deal: boolean; liveOn?: string | null; soon?: boolean; /** While writing: a band at the top of the card says it is a preview, so the cards of the form and the preview start on one line. */ peek?: string }) {
  const ways = clientWays(useOthers()), costs = runs(p, liveOn), parts = p.items.filter((i) => i.text.trim() || i.price), l = letterOf(p), { care, line } = monthly(p, NO_CREDIT), words = careWords(p, line), rest = p.one_time - p.deposit, t = sums(p), c = cardsOf(p), extra = plusTax(careTax(care, p.tax));
  // Care as agreed on the call (src/shared/careflow.ts). A proposal sent before December 19, 2026 keeps its words: the client chose after launch.
  const pl = planOf(p), ct = pl ? careTexts(pl, care, baseOf(care, line), words, p.care_normal, p.care_why, p.care_promo, promoCard(p.care_promo, p.tax?.care ?? 0)) : null;
  // With several projects, each has its own heading and parts. The price and the payments below stay one set.
  const gs = groupsOf(p), priced = showPartPrices(p), list1 = (l: Proposal['items']) => <ul>{l.map((i, k) => <li key={k}><div><b>{i.text || 'Part'}</b>{i.detail && <p>{i.detail}</p>}</div><em>{i.price !== 0 && priced && partPrice(i.price, money)}</em></li>)}</ul>;
  const list = (name: string, x: string[], numbers = false) => x.length > 0 && <div className="intro" style={{ marginTop: 20 }}><b>{name}</b>{x.map((t, k) => <span key={k} style={{ display: 'block', marginTop: 4, paddingLeft: '1.3em', textIndent: '-1.3em' }}><span style={{ display: 'inline-block', width: '1.3em', textIndent: 0 }}>{numbers ? `${k + 1}.` : '•'}</span>{t}</span>)}</div>;
  return (
    <article className="paper" aria-label="Preview">{peek && <p className="peek"><Icon n="shown" s={18} /><b>{peek}</b><span>Preview, nothing here can be pressed</span></p>}<p className="papertop"><Logo still /><span>Proposal {p.number}</span></p>
      <h2>{p.title || 'Title'}</h2><p className="for">For {who}</p>{l.intro.trim() && <div className="intro">{l.intro.trim().split(/\n{2,}/).map((b, i) => <div key={i} style={i ? { marginTop: 12 } : undefined}>{b}</div>)}</div>}
      {parts.length > 0 && (gs.length > 1 ? gs.map((g, gi) => { const l = g.items.filter((i) => i.text.trim() || i.price); return l.length > 0 && <section key={gi} className="pgroup" aria-label={g.name || `Project ${gi + 1}`}><h3>{g.name || `Project ${gi + 1}`}</h3>{list1(l)}</section>; }) : list1(parts))}
      <dl>{t.tax > 0 && <><div><dt>The whole project</dt><dd>{money(p.one_time)}</dd></div><div><dt>Sales tax, {t.rate}%{p.tax?.on?.length ? ` on ${orList(p.tax.on)}` : ''}</dt><dd>{money(t.tax)}</dd></div></>}<div className="total"><dt>Total, once{c && `, by ${ways}`}</dt><dd>{money(t.total)}</dd></div>{c && <div><dt>Or by card{t.tax > 0 && `: ${money(c.price.total)} and ${money(c.tax.total)} sales tax`}</dt><dd>{money(c.total)}</dd></div>}{p.deposit > 0 && <div><dt>{halves(p).first}, so that we can start{c && `, or ${money(c.first)} by card`}</dt><dd>{money(t.first)}</dd></div>}{p.deposit > 0 && rest > 0 && <div><dt>{halves(p).second}, only {whenLive(p)}{c && `, or ${money(c.rest)} by card`}</dt><dd>{money(t.rest)}</dd></div>}{p.weeks && <div><dt>Ready in about</dt><dd>{p.weeks} {p.weeks === 1 ? 'week' : 'weeks'}</dd></div>}</dl>
      {soon && p.status !== 'accepted' && <p className="fine">{SOON}</p>}
      {p.credit_line && <p className="fine">A small “gerz.dev” line stays in the footer. It's tiny, and it helps us. {care > 0 ? <>While we look after it, leaving it out adds {money(NO_CREDIT)}{plusTax(careTax(NO_CREDIT, p.tax))} a month to care. Without care the site is yours, line and all.</> : 'The site is yours, so you can take it off whenever you like.'}</p>}
      {!p.credit_line && (p.line_free || care === 0) && <p className="fine">Without the gerz.dev line, as you asked. At no extra charge.</p>}
      {list('What we need from you', l.needs)}{list('How it goes', l.steps, true)}{list('Not included', l.without)}
      {pl ? <div className="fine" style={{ marginTop: 20, whiteSpace: 'pre-line' }}><b>After launch</b>{l.after.trim() && <p>{l.after.trim()}</p>}<p>{ct!.first}</p><p>{ct!.then}{planCharged(pl) && extra && ` Sales tax comes on top: ${extra.replace(/^ plus /, '')} a month.`}</p>{ct!.note && <p className="carenote">{ct!.note}</p>}{ct!.promo && <p className="carenote carepromo">{ct!.promo}</p>}{planCharged(pl) && <CareExplain minutes={minutesOf(p.care_size)} />}{costs?.all && <p>You pay the services directly, at their price: {costs.all}.</p>}{planCharged(pl) && line > 0 && <p>Without the gerz.dev line, as you asked: {money(line)}{plusTax(careTax(line, p.tax))} a month of it.</p>}</div>
        : (care > 0 || line > 0 || costs || l.after.trim()) && <div className="fine" style={{ marginTop: 20, whiteSpace: 'pre-line' }}><b>After launch</b>{l.after.trim() && <p>{l.after.trim()}</p>}{care > 0 && words ? <><p>It belongs to you, and you choose: “I'll run it myself” for $0 to us: you keep the accounts you already pay, and we hand over the code and remove our access. Or “We look after it” for {money(care)}{extra} a month.</p><p><b>Care after launch.</b> {words}</p>{costs?.all && <p>Either way, you pay the services directly, at their price: {costs.all}.</p>}</> : care > 0 ? <p>It belongs to you, and you choose: “I'll run it myself” for $0 to us: you keep the accounts you already pay, and we hand over the code and remove our access. Or “We look after it” for {money(care)}{extra} a month: we look after your hosting (updates, a daily check, backups) and small changes, in your own accounts.{costs?.all && ` Either way, you pay the services directly, at their price: ${costs.all}.`}</p> : costs && <p>It belongs to you, and you run it yourself: $0 to us.{costs.all && ` Other companies charge you ${costs.all}.`}</p>}{line > 0 && !(words && !p.care_words?.trim()) && <p>Without the gerz.dev line, as you asked: {money(line)}{plusTax(careTax(line, p.tax))} a month, included in the price for care. If you run it yourself, it costs nothing.</p>}</div>}
      {p.status === 'accepted' ? <p className="yes"><Icon n="check" />Accepted{p.accepted_name && ` by ${p.accepted_name}`}{p.answered_at && `, ${shortDay(p.answered_at.slice(0, 10))}`}</p> : <>{deal && <p className="fine">Together with your agreement.</p>}<p className="papergo" aria-hidden title={peek && 'Only a preview'}><span>Accept the proposal</span><span>I have a question</span></p></>}
      {p.valid_until && p.status !== 'accepted' && <p className="fine">Good until {longDay(p.valid_until)}.</p>}
    </article>
  );
}
/** The name of one project in the proposal. Empty while typing changes nothing; the first one, left empty, is named after the proposal again. */
function GroupName({ value, placeholder, label, first, set }: { value: string; placeholder: string; label: string; first: boolean; set: (name: string | undefined) => void }) {
  const [t, setT] = useState(value), was = useRef(value);
  useEffect(() => { if (value !== was.current) { was.current = value; setT(value); } }, [value]);
  return <input className="pgroupname" value={t} placeholder={placeholder} aria-label={label} maxLength={120} onChange={(e) => { setT(e.target.value); const n = groupName(e.target.value); if (n) { was.current = n; set(n); } }} onBlur={() => { if (!groupName(t)) { if (first && value) { was.current = ''; set(undefined); } else setT(value); } }} />;
}
/** The usual line under "Not included" (src/shared/kit.ts) since every client pays the hosting directly (Alex, December 18, 2026). */
const HOSTING_OWN = 'Those companies bill you directly, also while we look after the site.';
/** The line of older proposals, in "I" or in "we", which said care includes the hosting, and any words that say so: the editor warns about them before sending. */
const HOSTING_IN_ANY = /Those companies bill you directly\. If (I|we) look after the site, hosting is included\./, HOSTED_BY_US = /\bhosting is (included|part of it)\b|\b(in|into) (my|our) account\b|\bone bill\b/i;
/** The care size of a proposal: picking one fills the chart price (the price stays Alex's to change) and writes the care words under "After launch". Alex's own words can stand in their place. */
/**
 * Care after the first 30 days, as decided with the client on the call (src/shared/careflow.ts): Monthly, Yearly or No care, and the price. Beside it the guide: the project's size and
 * its recommended price, with one click to use it. Less than that and the client reads the discount; more and the proposal says why, which the assistant can help word. The client never sees the chart.
 */
function CarePlanField({ f, name, plan, setCare, put, line, size, rate }: { f: Form; name: string; plan: (to: CarePlan) => void; setCare: (c: number) => void; put: (b: Partial<Form>) => void; line: number; size: (s: Form['care_size']) => void; /** The sales tax on care, for the card price of a prepaid promotion. */ rate: number }) {
  const on = f.care_plan !== 'none', own = baseOf(f.monthly, line), guide = f.care_size ? chartMonthly(f.care_size, false) : null, every = f.care_plan === 'year' ? 'year' : 'month';
  const note = on ? priceNote(guide, own, f.care_why, every) : '', above = on && needsWhy(guide, own), words = careWords({ ...f, care_words: '' }, line), mine = !!f.care_words?.trim();
  const ask = () => setDesk({ open: true, say: `Help me write one short sentence for ${name}'s proposal, in "we": why care is ${money(own)} a month for them, above the usual ${money(guide ?? 0)} for a project of size ${f.care_size}. Start it with "because", plain words, no prices.` });
  return <div className="opt careplan">
    <span id="careplanq" className="two-line"><b>Care after the first 30 days</b><small>Decided with {name} on the call. The first 30 days from the yes are included with every project: building, delivering and fixes.</small></span>
    <Seg className="full careplanseg" label="Care after the first 30 days" value={f.care_plan} items={[['month', 'Monthly'], ['year', 'Yearly'], ['none', 'No care']]} set={plan} />
    {on ? <>
      <div className="careprice"><Dollars label={every === 'year' ? 'Care, a month (yearly is ten of them)' : 'Care, a month'} value={own} set={setCare} /><small className="soft">{every === 'year' ? `${money(own * YEAR_MONTHS)} a year, two months free. ` : `Or ${money(own * YEAR_MONTHS)} a year. `}{line ? `Plus ${money(line)} a month for leaving out the gerz.dev line. ` : ''}It starts at the later of day 30 or launch, and {name} can cancel any time.</small></div>
      <div className="careguide"><span className="soft">{guide ? <>Size {f.care_size}: recommended <b>{money(guide)}</b> a month{own === guide ? ', which is the price now.' : '.'}</> : 'Pick the size below for the recommended price.'}</span>{guide && own !== guide && <button type="button" className="btn small" onClick={() => setCare(guide)}>Use recommended</button>}</div>
      {note && <p className="carenote"><Icon n="shown" s={16} /><span>{name} reads: “{note}”</span></p>}
      {/* One line of what care means, as the client sees it beside their price (src/shared/CareExplain.tsx). */}
      <p className="carenote careglance"><Icon n="shown" s={16} /><span>{name} sees what care means: {careGlance(minutesOf(f.care_size))}.</span></p>
      {every === 'month' && <PromoField f={f} name={name} put={put} rate={rate} />}
      {above && <Field label={`Why ${money(own)}, above the recommended ${money(guide ?? 0)}`} hint={`Required. ${name} reads it in the proposal: “Normally ${money(guide ?? 0)}; ${money(own)} for you because …”`} wide><Area value={f.care_why ?? ''} min={2} maxLength={500} placeholder="the app sends text messages, which take looking after every week" aria-invalid={!f.care_why?.trim() || undefined} onChange={(e) => put({ care_why: e.target.value })} /><div className="carewordsrow"><button type="button" className="txt" onClick={ask}><Icon n="assistant" s={16} />Ask the assistant to help word it</button></div></Field>}
      <div className="sizebox"><span className="soft">Size of the project{f.care_size ? `: ${sizeLine(f.care_size, own)}` : ''}. Only you see the sizes.</span><SizePicker value={f.care_size} set={size} clear={() => size(null)} /></div>
      {words && (mine ? <><Area value={f.care_words ?? ''} min={3} aria-label="Your care words" onChange={(e) => put({ care_words: e.target.value })} /><div className="carewordsrow"><button type="button" className="btn small" onClick={() => put({ care_words: '' })}>Use the words from the size</button></div></>
        : <><p className="carewords">{words}</p><div className="carewordsrow"><button type="button" className="btn small" onClick={() => put({ care_words: words })}>Write my own words</button></div></>)}
    </> : <p className="soft careoff">No care after the first 30 days: we hand everything over then, or at launch if that is later. {name} pays us nothing a month.</p>}
  </div>;
}

/**
 * A promotion beside Monthly (src/shared/careflow.ts CarePromo), optional: half price for the first 1 to 6 months, or 1 to 12 months prepaid in one payment, then the plan's price by card.
 * The client reads it as shown here, in the proposal, the accept box and the yes. Prepaid can't cost more than its months at the plan's price.
 */
function PromoField({ f, name, put, rate }: { f: Form; name: string; put: (b: Partial<Form>) => void; rate: number }) {
  const care = monthly(f, NO_CREDIT).care, p = f.care_promo, kind = p?.kind ?? 'none', wrong = promoWrong(p, f.care_plan, care);
  const to = (k: 'none' | 'half' | 'prepaid') => put({ care_promo: k === 'none' ? null : k === 'half' ? { kind: 'half', months: Math.min(p?.months ?? 3, HALF_MONTHS) } : { kind: 'prepaid', months: p?.months ?? 3, dollars: p?.kind === 'prepaid' ? p.dollars : Math.max(1, Math.round(care * (p?.months ?? 3) * 0.75)) } });
  const months = (n: number) => p && put({ care_promo: p.kind === 'half' ? { kind: 'half', months: n } : { ...p, months: n } });
  return <div className="carepromo-f">
    <span className="two-line"><b>Promotion</b><small>Optional. It is part of what {name} signs, and the full price comes back by itself.</small></span>
    <Seg className="full promoseg" label="Promotion" value={kind} items={[['none', 'None'], ['half', 'Half price'], ['prepaid', 'Prepaid']]} set={to} />
    {p && <div className="promorow">
      <label className="promomonths"><span>{p.kind === 'half' ? 'For the first' : 'Months paid once'}</span><select value={p.months} aria-label={p.kind === 'half' ? 'Half price for how many months' : 'How many months prepaid'} onChange={(e) => months(Number(e.target.value))}>{Array.from({ length: p.kind === 'half' ? HALF_MONTHS : PREPAID_MONTHS }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n === 1 ? '1 month' : `${n} months`}</option>)}</select></label>
      {p.kind === 'prepaid' && <label className="promodollars"><span>For all of them</span><Dollars label="Prepaid price, for all the months" value={p.dollars} set={(d) => put({ care_promo: { ...p, dollars: Math.max(1, d) } })} /></label>}
    </div>}
    {p && <p className={`carenote${wrong ? ' bad' : ''}`}><Icon n={wrong ? 'alert' : 'shown'} s={16} /><span>{wrong || <>{name} reads: “{promoText(p, care, promoCard(p, rate))}.”{p.kind === 'prepaid' ? ' One payment on the day care starts, with two prices like the project; the card plan starts when the months end.' : ' Stripe takes 50% off those charges, and the full price comes back by itself.'}</>}</span></p>}
  </div>;
}
