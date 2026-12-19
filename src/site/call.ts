import { emailGuess, emailProblem, phoneOf } from '../shared/typed';
import { RECORD, ZONE, clockIn, sameClock, whenIn } from '../shared/slots';
import { came, did, typing, visitId } from './track';

/**
 * The calendar on /call (src/pages/call.tsx): the free times from server/booking.ts, by day, in the visitor's own time zone with New York time beside them.
 * A time, four fields and a box, then the confirmation in the same place, with a calendar file. A link ending in #manage=<token> shows that call instead, to move or cancel.
 * Everything from the server goes on the page as text, never as HTML.
 */
interface Slots { on: boolean; slots: string[]; zone: string; long: number; ahead: number }
interface View { state: 'booked' | 'cancelled' | 'over'; at: string; end: string; zone: string; name: string; email: string; link: string | null; record: boolean; moves: number; soon: boolean; ics?: string; /** The number Alex calls, as the email says it; true when the server only says that there is one. */ phone?: string | boolean }
type Kid = Node | string;

const HUMAN = 2600, STALE = 5 * 60_000, SLOT = 'gerz.call';
const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', more: Partial<HTMLElementTagNameMap[K]> = {}) => Object.assign(document.createElement(tag), { textContent: text }, more);
const kids = <K extends keyof HTMLElementTagNameMap>(tag: K, list: Kid[], more: Partial<HTMLElementTagNameMap[K]> = {}) => { const e = make(tag, '', more); e.append(...list); return e; };
const read = (k: string) => { try { return JSON.parse(sessionStorage.getItem(k) ?? 'null'); } catch { return null; } };
const write = (k: string, v: unknown) => { try { if (v) sessionStorage.setItem(k, JSON.stringify(v)); else sessionStorage.removeItem(k); } catch { /* storage is off */ } };
const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const rand = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
/** The visitor's zone, as the browser knows it. */
const ours = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ZONE; } catch { return ZONE; } })();
const dayIn = (t: string | number, zone: string) => new Date(t).toLocaleDateString('en-CA', { timeZone: zone });
const place = (zone: string) => zone.split('/').pop()!.replace(/_/g, ' ');
const zoneShort = (t: number, zone: string) => new Date(t).toLocaleTimeString('en-US', { timeZone: zone, timeZoneName: 'short' }).split(' ').pop() ?? '';

async function post(path: string, body: object): Promise<{ status: number; body: any }> {
  const stop = new AbortController(), late = setTimeout(() => stop.abort(), 20_000);
  try { const r = await fetch(`/api/${path}`, { method: 'POST', signal: stop.signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); return { status: r.status, body: await r.json().catch(() => ({})) }; }
  catch { return { status: 0, body: { error: stop.signal.aborted ? 'No answer came back.' : 'You seem to be offline.' } }; }
  finally { clearTimeout(late); }
}

export function booker(root: HTMLElement) {
  const $ = <T extends Element = HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const zoneLine = $('.bk-zone'), days = $('.bk-days'), head = $('.bk-head'), times = $('.bk-times'), form = $<HTMLFormElement>('.bk-form'), chosen = $('.bk-chosen'), done = $('.bk-done'), live = $('#bk-live');
  const field = (n: string) => form.querySelector<HTMLInputElement>(`[data-field=${n}]`)!;
  const name = field('name'), email = field('email'), phone = field('phone'), idea = field('idea'), record = field('record'), all = [name, email, phone, idea];
  const slip = $('.bk-slip'), button = form.querySelector<HTMLButtonElement>('[type=submit]')!, label = button.querySelector('span')!, opened = Date.now() - performance.now();
  const differs = (t: number) => !sameClock(t, ours, ZONE);
  let data: Slots | null = null, fetched = 0, day = '', slot = '', busy = false, mode: 'book' | 'move' = 'book', token = '', key = '', what = '';

  // The words above the days: whose clock the times are on.
  const now = Date.now();
  zoneLine.textContent = ours === ZONE ? 'Times are in New York time (Eastern), where Alex is.'
    : differs(now) ? `Times are in your time zone, ${place(ours)} (${zoneShort(now, ours)}). New York time, where Alex is, stands beside each.`
    : `Times are in your time zone, ${place(ours)}. It is the same clock as New York, where Alex is.`;

  /* ---------- What is on screen ---------- */
  const show = (what: 'pick' | 'form' | 'done') => {
    days.hidden = times.hidden = head.hidden = zoneLine.hidden = what !== 'pick';
    form.hidden = what !== 'form'; done.hidden = what !== 'done';
  };
  const say = (text: string) => { live.textContent = ''; requestAnimationFrame(() => { live.textContent = text; }); };
  const contact = () => kids('p', ['Call or WhatsApp Alex instead, at the number below, or write to ', make('a', 'alex@gerz.dev', { href: 'mailto:alex@gerz.dev' }), '.'], { className: 'bk-soft' });

  /* ---------- The free times ---------- */
  async function load(force = false) {
    if (!force && data && Date.now() - fetched < STALE) return data;
    try {
      const r = await fetch('/api/book/slots', { cache: 'no-store' });
      if (!r.ok) throw new Error(String(r.status));
      data = await r.json(); fetched = Date.now();
    } catch { if (!data) data = null; }
    return data;
  }
  /** The visitor's days from today to the last free time, empty ones too, so the week reads like a calendar. */
  function byDay(list: string[]) {
    const map = new Map<string, string[]>();
    if (!list.length) return map;
    const first = dayIn(Date.now(), ours), last = dayIn(list[list.length - 1], ours);
    for (let d = first, n = 0; d <= last && n < 10; n++) { map.set(d, []); d = new Date(Date.parse(`${d}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10); }
    for (const t of list) { const d = dayIn(t, ours); if (!map.has(d)) map.set(d, []); map.get(d)!.push(t); }
    return map;
  }
  function drawDays(map: Map<string, string[]>) {
    days.replaceChildren(...[...map].map(([d, list]) => {
      const t = Date.parse(`${d}T12:00:00Z`), wd = new Date(t).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }), long = new Date(t).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
      const b = kids('button', [make('span', wd), make('b', String(new Date(t).getUTCDate())), make('small', list.length ? `${list.length} free` : 'Full')], { type: 'button', className: 'bk-day' });
      b.dataset.day = d; b.setAttribute('aria-label', `${long}, ${list.length ? `${list.length} free ${list.length === 1 ? 'time' : 'times'}` : 'no free times'}`);
      b.setAttribute('aria-pressed', String(d === day)); if (!list.length) b.setAttribute('aria-disabled', 'true');
      b.onclick = () => { if (!list.length) { say(`${long} has no free times.`); return; } pickDay(d, map); did('call:day'); };
      return b;
    }));
  }
  function pickDay(d: string, map: Map<string, string[]>) {
    day = d; const list = map.get(d) ?? [];
    days.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.day === d)));
    const long = new Date(Date.parse(`${d}T12:00:00Z`)).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
    head.textContent = long;
    times.replaceChildren(...list.map((t) => {
      const b = kids('button', [make('b', clockIn(t, ours))], { type: 'button', className: 'bk-time' });
      if (differs(+new Date(t))) { const ny = `${clockIn(t, ZONE)}${dayIn(t, ZONE) !== d ? ` ${new Date(t).toLocaleDateString('en-US', { weekday: 'short', timeZone: ZONE })}` : ''} in New York`; b.append(make('small', ny)); }
      b.onclick = () => (mode === 'move' ? confirmMove(t) : fill(t));
      return make('li', '', {}).appendChild(b).parentElement!;
    }));
    say(`${list.length} free ${list.length === 1 ? 'time' : 'times'} on ${long}.`);
  }
  async function pick(how: 'book' | 'move', force = false) {
    mode = how; show('pick'); head.textContent = 'Loading the free times'; if (!times.querySelector('.bk-ghost')) times.replaceChildren(); // The first time, the empty tiles of the page keep their room until the times come.
    const s = await load(force);
    if (!s) { head.textContent = "The free times didn't load."; days.replaceChildren(); times.replaceChildren(kids('li', [kids('button', ['Try again'], { type: 'button', className: 'bk-again', onclick: () => void pick(how, true) })]), make('li', '').appendChild(contact()).parentElement!); return; }
    if (!s.on || !s.slots.length) { days.replaceChildren(); head.textContent = s.on ? `No free times in the next ${s.ahead} days.` : 'Booking online is paused right now.'; times.replaceChildren(make('li', '').appendChild(contact()).parentElement!); say(head.textContent); return; }
    const map = byDay(s.slots), first = [...map].find(([, l]) => l.length)![0];
    drawDays(map); pickDay(map.get(day)?.length ? day : first, map);
  }

  /* ---------- The fields ---------- */
  const draft = read(SLOT);
  if (draft) { for (const f of all) if (draft[f.dataset.field!]) f.value = draft[f.dataset.field!]; record.checked = !!draft.record; }
  const keep = () => write(SLOT, { ...Object.fromEntries(all.map((f) => [f.dataset.field, f.value])), record: record.checked });
  form.addEventListener('input', () => { typing({ currentTarget: { dataset: { slot: SLOT } } as unknown as Element }); keep(); });
  all.forEach((f, i) => f.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing && all[i + 1]) { e.preventDefault(); all[i + 1].focus(); } }));
  function fill(t: string) {
    slot = t; did('call:time');
    chosen.replaceChildren(make('b', whenIn(t, ours)), ...(differs(+new Date(t)) ? [make('small', `${whenIn(t, ZONE)} in New York`)] : []));
    mark(null, ''); show('form');
    (all.find((f) => f !== phone && !f.value.trim()) ?? button).focus({ preventScroll: true });
    root.scrollIntoView({ block: 'start', behavior: 'instant' as ScrollBehavior });
  }
  $('.bk-other').addEventListener('click', () => { show('pick'); (times.querySelector<HTMLButtonElement>('button') ?? days.querySelector<HTMLButtonElement>('[aria-pressed=true]'))?.focus(); });
  /** Says kindly what is wrong with a field, right under it. */
  function mark(f: HTMLInputElement | null, text: string, guess = '') {
    all.forEach((x) => x.setAttribute('aria-invalid', String(x === f)));
    slip.hidden = !text; slip.replaceChildren(text);
    if (f) { f.closest('label')!.after(slip); f.setAttribute('aria-describedby', 'bk-slip'); } else button.before(slip);
    slip.id = 'bk-slip';
    if (guess) slip.append(' ', make('button', `Use ${guess}`, { type: 'button', className: 'bk-link', onclick: () => { email.value = guess; mark(null, ''); keep(); email.focus(); } }));
  }
  function check() {
    if (!name.value.trim()) return mark(name, 'Please add your name.'), name;
    const e = emailProblem(email.value); if (e) return mark(email, e, emailGuess(email.value)), email;
    if (phone.value.trim()) { const p = phoneOf(phone.value); if (p.error) return mark(phone, `Your phone number: ${p.error}`), phone; }
    if (idea.value.trim().length < 2) return mark(idea, 'Please add a line about your idea.'), idea;
    const g = emailGuess(email.value); if (g && slip.dataset.guessed !== email.value) { slip.dataset.guessed = email.value; return mark(email, `Did you mean ${g}?`, g), email; }
    mark(null, ''); return null;
  }
  const face = (text = '') => { label.textContent = text || 'Book this time'; button.setAttribute('aria-disabled', String(!!text)); };

  async function send() {
    if (busy) return;
    const wrong = check(); if (wrong) { wrong.focus(); return; }
    const mine = { name: name.value.trim(), email: email.value.trim(), phone: phone.value.trim(), idea: idea.value.trim(), record: record.checked, slot }, now = JSON.stringify(mine);
    // One key per thing they asked for: a second press, or a try after a lost answer, is the same booking.
    if (now !== what) { const before = read(`${SLOT}.try`); key = before?.what === now ? before.key : rand(); what = now; write(`${SLOT}.try`, { key, what }); }
    busy = true; all.forEach((f) => { f.readOnly = true; }); face('Booking');
    await wait(HUMAN - (Date.now() - opened));
    const campaign = new URLSearchParams(location.search).get('utm_campaign') ?? undefined;
    const r = await post('book', { ...mine, tz: ours, website: field('website').value, took: Math.max(HUMAN, Math.round(Date.now() - opened)), key, visit: visitId(), came: came(), campaign });
    busy = false; face(); all.forEach((f) => { f.readOnly = false; });
    if (r.status === 200 && r.body.ok) {
      write(SLOT, null); write(`${SLOT}.try`, null); did('call:booked');
      if (r.body.token) history.replaceState(history.state, '', `#manage=${r.body.token}`);
      token = r.body.token;
      return booked({ state: 'booked', at: r.body.at, end: r.body.end ?? new Date(Date.parse(r.body.at) + 30 * 60_000).toISOString(), zone: ours, name: mine.name.split(/\s+/)[0], email: r.body.email ?? mine.email, link: r.body.link ?? null, record: mine.record, moves: 3, soon: false, ics: r.body.ics, phone: mine.phone && (phoneOf(mine.phone).phone || mine.phone) }, r.body.fake ? true : !!r.body.mailed, true);
    }
    if (r.status === 409 && r.body.taken) { data = null; await pick('book', true); mark(null, ''); say(r.body.error); head.focus(); head.textContent = `${r.body.error} ${head.textContent}`; return; }
    const f = ({ name, email, phone, idea } as Record<string, HTMLInputElement>)[r.body.field];
    if (r.status === 400 && f) { mark(f, r.body.error); f.focus(); return; }
    mark(null, r.body.error ?? "That didn't go through."); slip.append(' ', contact());
    button.focus();
  }
  form.addEventListener('submit', (e) => { e.preventDefault(); void send(); });

  /* ---------- After booking, and from the link in our emails ---------- */
  function calendarLinks(v: View) {
    const out: Kid[] = [];
    if (v.ics) {
      const url = URL.createObjectURL(new Blob([v.ics], { type: 'text/calendar;charset=utf-8' }));
      out.push(make('a', 'Add to my calendar', { href: url, download: 'gerz-dev-call.ics', className: 'bk-btn' }));
    }
    const g = (t: string) => new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const q = new URLSearchParams({ action: 'TEMPLATE', text: 'Free consultation with gerz.dev', dates: `${g(v.at)}/${g(v.end)}`, details: `${v.link ? `Join: ${v.link}\n` : ''}Move or cancel: ${location.href}` });
    out.push(make('a', 'Google Calendar', { href: `https://calendar.google.com/calendar/render?${q}`, target: '_blank', rel: 'noopener', className: 'bk-btn' }));
    return kids('p', out, { className: 'bk-acts' });
  }
  function booked(v: View, mailed: boolean, fresh = false) {
    const when = kids('p', [make('b', whenIn(v.at, ours))], { className: 'bk-when' });
    if (differs(+new Date(v.at))) when.append(make('small', `${whenIn(v.at, ZONE)} in New York`));
    // As the email says it (server/letters.ts): with a number, Alex calls it.
    const how = make('p', v.link ? 'Join with the link below, or from our email.' : v.phone ? `Alex calls you at ${typeof v.phone === 'string' ? v.phone : 'the number you gave'}. If you'd rather meet on video, reply to our email and we send a link.` : "We send the link to join before the call. If you'd rather talk on the phone, reply to our email with your number.", { className: 'bk-soft' });
    const list: Kid[] = [make('h2', fresh ? `You're booked${v.name ? `, ${v.name}` : ''}.` : `Your call${v.name ? `, ${v.name}` : ''}`, { tabIndex: -1 }), when, how];
    if (v.link) list.push(kids('p', [make('a', 'Join the call', { href: v.link, target: '_blank', rel: 'noopener', className: 'cta' })]));
    if (fresh) list.push(kids('p', mailed ? ['We sent the details to ', make('b', v.email), '. If it is in spam, please tap Not spam.'] : ['Our email to ', make('b', v.email), " didn't go out, so keep this page. Your time is saved either way."], { className: 'bk-soft' }));
    list.push(make('p', v.record ? RECORD.yes : RECORD.no, { className: 'bk-soft' }));
    list.push(calendarLinks(v));
    const acts: Kid[] = [];
    if (v.moves > 0 && !v.soon) acts.push(make('button', 'Move it', { type: 'button', className: 'bk-btn', onclick: () => { did('call:move'); void pick('move', true); } }));
    acts.push(make('button', 'Cancel the call', { type: 'button', className: 'bk-btn', onclick: () => askCancel(v) }));
    list.push(kids('p', acts, { className: 'bk-acts' }));
    if (v.soon) list.push(make('p', 'It starts within the hour, so it can no longer move here. To change it, call or WhatsApp Alex.', { className: 'bk-soft' }));
    else if (!v.moves) list.push(make('p', 'It moved three times already. To move it again, call or WhatsApp Alex.', { className: 'bk-soft' }));
    end(list);
  }
  /** Replaces the calendar with these, and takes the focus to their heading. */
  function end(list: Kid[]) {
    done.replaceChildren(...list); show('done');
    const h = done.querySelector<HTMLElement>('h2') ?? done; h.focus({ preventScroll: true });
    const r = root.getBoundingClientRect(); if (r.top < 0 || r.top > innerHeight * 0.6) root.scrollIntoView({ block: 'start', behavior: 'instant' as ScrollBehavior });
  }
  function askCancel(v: View) {
    end([make('h2', 'Cancel your call?', { tabIndex: -1 }), kids('p', [make('b', whenIn(v.at, ours))], { className: 'bk-when' }),
      kids('p', [make('button', 'Yes, cancel it', { type: 'button', className: 'cta', onclick: () => void cancel() }), make('button', 'Keep it', { type: 'button', className: 'bk-btn', onclick: () => booked(v, true) })], { className: 'bk-acts' })]);
  }
  async function cancel() {
    const r = await post('book/cancel', { t: token });
    if (r.status !== 200) return gone(r.body.error);
    did('call:cancel'); over(r.body);
  }
  function confirmMove(t: string) {
    end([make('h2', 'Move your call here?', { tabIndex: -1 }), kids('p', [make('b', whenIn(t, ours)), ...(differs(+new Date(t)) ? [make('small', `${whenIn(t, ZONE)} in New York`)] : [])], { className: 'bk-when' }),
      kids('p', [make('button', 'Yes, move it', { type: 'button', className: 'cta', onclick: () => void moveTo(t) }), make('button', 'Pick another time', { type: 'button', className: 'bk-btn', onclick: () => void pick('move') })], { className: 'bk-acts' })]);
  }
  async function moveTo(t: string) {
    const r = await post('book/move', { t: token, slot: t });
    if (r.status === 409 && r.body.taken) { data = null; await pick('move', true); head.textContent = `${r.body.error} ${head.textContent}`; head.focus(); return; }
    if (r.status !== 200) return gone(r.body.error);
    did('call:moved'); booked({ ...r.body, zone: ours }, true, false);
    done.querySelector('h2')!.textContent = 'Moved. Your new time:';
  }
  function over(v: View) {
    if (v.state === 'booked') return booked(v, true);
    end([make('h2', v.state === 'cancelled' ? 'This call is cancelled.' : 'This call is over.', { tabIndex: -1 }), kids('p', [make('b', whenIn(v.at, ours))], { className: 'bk-when' }),
      make('p', v.state === 'cancelled' ? 'We sent a short note about it. Want another time?' : 'Thanks for talking with us. Want another call?', { className: 'bk-soft' }),
      kids('p', [make('button', 'Pick a new time', { type: 'button', className: 'cta', onclick: fresh })], { className: 'bk-acts' })]);
  }
  function gone(text = "We can't find that call.") { end([make('h2', text, { tabIndex: -1 }), contact(), kids('p', [make('button', 'Pick a new time', { type: 'button', className: 'cta', onclick: fresh })], { className: 'bk-acts' })]); }
  function fresh() { token = ''; history.replaceState(history.state, '', location.pathname + location.search); void pick('book', true); head.focus(); }

  /* ---------- Start ---------- */
  async function open() {
    const m = /^#manage=([0-9]+-[a-f0-9]{32})$/.exec(location.hash);
    if (!m) { token = ''; return pick('book'); }
    token = m[1]; show('done'); done.replaceChildren(make('p', 'Looking up your call', { className: 'bk-soft' }));
    const r = await post('book/manage', { t: token });
    if (r.status !== 200) return gone(r.body.error);
    over(r.body);
  }
  addEventListener('hashchange', () => void open());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !times.hidden && Date.now() - fetched > STALE) void pick(mode, true); });
  // The buttons at the top and at the end lead to the calendar, to the day that is picked.
  document.addEventListener('click', (e) => {
    const a = (e.target as Element).closest?.('a[href="#pick"]');
    if (!a || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault(); root.scrollIntoView({ block: 'start' });
    (days.querySelector<HTMLElement>('[aria-pressed=true]') ?? root.querySelector<HTMLElement>('button'))?.focus({ preventScroll: true });
  });
  void open();
}
