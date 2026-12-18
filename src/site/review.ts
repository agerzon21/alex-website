import { EMAIL } from '../shared/contact';
import { LISTS, siteOf, STAGES, type Report } from '../shared/review';
import { emailProblem } from '../shared/typed';
import { came, did, typing, visitId } from './track';

/**
 * The form on /review: an address, an email, two optional lines. It asks server/review.ts for a review, then asks every second and a half how far it is,
 * and shows the three lists in the form's place. Everything from the server is put on the page as text, never as HTML.
 * What was typed survives a reload, a second press is the same review, and a review under way comes back after a reload too.
 */
const HUMAN = 2600, EVERY = 1500, GIVE_UP = 100_000, PATIENCE = 20_000;
const read = (k: string) => { try { return JSON.parse(sessionStorage.getItem(k) ?? 'null'); } catch { return null; } };
const write = (k: string, v: unknown) => { try { if (v) sessionStorage.setItem(k, JSON.stringify(v)); else sessionStorage.removeItem(k); } catch { /* storage is off */ } };
const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', more: Partial<HTMLElementTagNameMap[K]> = {}) => Object.assign(document.createElement(tag), { textContent: text }, more);
const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
interface Run { id: number; token: string; site: string; email: string; at: number; line?: string }

export function reviews(form: HTMLFormElement) {
  const slot = form.dataset.slot!, run = `${slot}.run`, early = window.early, field = (n: string) => form.querySelector<HTMLInputElement>(`[data-field=${n}]`)!;
  const site = field('site'), email = field('email'), name = field('name'), business = field('business'), all = [site, email, name, business];
  const slip = form.querySelector<HTMLElement>('.slip')!, button = form.querySelector<HTMLButtonElement>('[type=submit]')!, small = form.querySelector<HTMLElement>('form > small')!, label = button.querySelector('span')!, words = [...label.childNodes], calm = small.textContent!;
  const draft = read(slot), opened = Math.min(draft?.opened ?? Infinity, Date.now() - performance.now());
  let busy = false, key = '', what = '';

  all.forEach((f) => { if (!f.value && draft?.[f.dataset.field!]) f.value = draft[f.dataset.field!]; });
  const keep = () => write(slot, all.some((f) => f.value) ? { ...Object.fromEntries(all.map((f) => [f.dataset.field, f.value])), opened } : null);
  form.addEventListener('input', () => { typing({ currentTarget: form }); keep(); });
  all.forEach((f, i) => f.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing && all[i + 1]) { e.preventDefault(); all[i + 1].focus(); } }));
  const face = (text = '') => { label.replaceChildren(...(text ? [text] : words)); button.setAttribute('aria-disabled', String(!!text)); };

  /** Says kindly what is wrong with a field, and offers what they may have meant. */
  const say = (f: HTMLInputElement | null, text: string, guess?: string) => {
    all.forEach((x) => x.setAttribute('aria-invalid', String(x === f)));
    slip.hidden = !text; slip.replaceChildren(text);
    if (f && f !== site) f.after(slip); else site.after(slip);
    if (guess) slip.append(' ', make('button', "Yes, that's it", { type: 'button', onclick: () => { site.value = guess; say(null, ''); keep(); email.focus(); } }));
  };
  const check = () => {
    const x = siteOf(site.value);
    if ('say' in x) { say(site, x.say, x.guess); return null; }
    const bad = emailProblem(email.value);
    if (bad) { say(email, bad); return null; }
    say(null, ''); return x;
  };
  site.addEventListener('change', () => { const x = siteOf(site.value); if (site.value.trim() && 'say' in x) say(site, x.say, x.guess); else if (slip.previousElementSibling === site) say(null, ''); });
  const mailto = () => `mailto:${EMAIL}?subject=${encodeURIComponent('Please review my website')}&body=${encodeURIComponent(site.value.trim())}`;
  const tell = (text: string) => { small.setAttribute('role', 'alert'); small.replaceChildren(`${text} `, make('a', 'Send it as an email instead', { href: mailto() }), '.'); };

  async function send() {
    if (busy) return;
    const x = check();
    if (!x) { (slip.previousElementSibling as HTMLInputElement | null)?.focus(); return; }
    const mine = { site: site.value.trim(), email: email.value.trim(), name: name.value.trim(), business: business.value.trim() }, now = JSON.stringify(mine);
    // One key per thing they asked for: a second press, or a try after a lost answer, is the same review.
    if (now !== what) { const before = read(`${slot}.try`); key = before?.what === now ? before.key : Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join(''); what = now; write(`${slot}.try`, { key, what }); }
    busy = true; all.forEach((f) => { f.readOnly = true; }); face('Sending'); small.removeAttribute('role'); small.textContent = calm;
    const stop = new AbortController(), late = setTimeout(() => stop.abort(), PATIENCE);
    try {
      await wait(HUMAN - (Date.now() - opened));
      const r = await fetch('/api/review', { method: 'POST', signal: stop.signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...mine, website: field('website').value, took: Math.max(HUMAN, Math.round(Date.now() - opened)), key, visit: visitId(), came: came() }) });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) { busy = false; face(); all.forEach((f) => { f.readOnly = false; }); if (r.status === 400 && body.error) { const onSite = !/email/i.test(body.error); say(onSite ? site : email, body.error, body.guess); (onSite ? site : email).focus(); return; } tell(body.error ?? "That didn't go through."); return; }
      write(slot, null); write(`${slot}.try`, null); did('review');
      if (!body.id) { done(null, mine.email); return; }
      const it: Run = { id: body.id, token: body.token, site: body.site, email: body.email, at: Date.now(), line: body.promise?.line };
      write(run, it); show(it);
    } catch {
      busy = false; face(); all.forEach((f) => { f.readOnly = false; });
      tell(stop.signal.aborted ? 'No answer came back.' : 'You seem to be offline.');
    } finally { clearTimeout(late); }
  }

  /** Takes the form's place: the steps while it works, then the lists. */
  function show(it: Run) {
    const tpl = document.getElementById('rv-tpl') as HTMLTemplateElement, box = (tpl.content.firstElementChild as HTMLElement).cloneNode(true) as HTMLElement;
    form.hidden = true; slip.hidden = true; document.querySelector('.send-it')?.querySelector('.rv')?.remove(); form.after(box);
    box.querySelectorAll('.rv-site').forEach((s) => { s.textContent = it.site; });
    if (it.line) box.querySelector('.rv-line')!.textContent = it.line;
    const steps = [...box.querySelectorAll<HTMLElement>('.rv-steps li')], wait1 = box.querySelector<HTMLElement>('.rv-wait')!, live = make('p', '', { className: 'sr' });
    live.setAttribute('aria-live', 'polite'); box.prepend(live);
    const mark = (stage: string) => { const n = STAGES.findIndex(([k]) => k === stage); steps.forEach((s, i) => { s.toggleAttribute('data-done', i < n); s.toggleAttribute('data-on', i === n); }); if (n >= 0) live.textContent = STAGES[n][1]; };
    mark('open');
    const r = box.getBoundingClientRect(); if (r.top < 70 || r.top > innerHeight * 0.6) box.scrollIntoView({ block: 'start', behavior: 'instant' as ScrollBehavior });
    const failed = () => { write(run, null); const p = make('p', '', { className: 'rv-soft' }); wait1.replaceChildren(make('p', 'Something went wrong on our side.', { className: 'rv-head' }), p); p.append('Your request reached us all the same. We will look at ', make('b', it.site), ' ourselves and write to ', make('b', it.email), '.'); live.textContent = 'Something went wrong on our side. We will write to you by email.'; };
    const report = (x: Report, mailed: boolean) => {
      write(run, null); did('review:done');
      const rep = box.querySelector<HTMLElement>('.rv-report')!;
      for (const [k] of LISTS) { const ul = rep.querySelector(`[data-k=${k}] ul`)!; ul.replaceChildren(...(Array.isArray(x?.[k]) ? x[k] : []).slice(0, 8).map((t) => make('li', String(t)))); }
      const sent = rep.querySelector('.rv-sent')!;
      if (mailed) sent.append('A copy is on its way to ', make('b', it.email), '.'); else sent.append('Our email to ', make('b', it.email), " didn't go out, so keep this page or take a screenshot.");
      wait1.hidden = true; rep.hidden = false; live.textContent = '';
      rep.querySelector('h2')!.focus({ preventScroll: true }); rep.scrollIntoView({ block: 'start', behavior: 'instant' as ScrollBehavior });
      // The button at the end leads to the form for a consultation, with what they typed here already in it.
      rep.querySelector('.rv-end a')?.addEventListener('click', () => { try { if (!sessionStorage.getItem('gerz.draft')) sessionStorage.setItem('gerz.draft', JSON.stringify({ idea: `I'd like to see the mock-up for ${it.site}, and talk about a better website.`, email: it.email, name: name.value.trim(), opened: Date.now() })); } catch { /* storage is off */ } did('review:book'); });
    };
    (async () => {
      while (Date.now() - it.at < GIVE_UP) {
        await wait(EVERY);
        try {
          const r = await fetch('/api/review/status', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: it.id, token: it.token }) });
          if (r.status === 404) return failed();
          if (!r.ok) continue;
          const s = await r.json();
          if (s.stage === 'done') return report(s.report, !!s.mailed);
          if (s.stage === 'failed') return failed();
          mark(s.stage);
        } catch { /* offline for a moment: ask again */ }
      }
      failed();
    })();
  }
  /** A robot's answer, or one that came back without a review to follow. */
  function done(_: null, to: string) { form.hidden = true; const note = make('div', '', { className: 'rv' }), p = make('p', '', { className: 'rv-soft' }); p.append('The review goes to ', make('b', to), '.'); note.append(make('p', 'Thanks. We will look at it.', { className: 'rv-head' }), p); form.after(note); }

  form.addEventListener('submit', (e) => { e.preventDefault(); void send(); });
  // The buttons at the top and at the end lead to the first empty field. Focus comes first, while this is still a tap, or iPhones won't open the keyboard.
  document.addEventListener('click', (e) => {
    const a = (e.target as Element).closest?.('a[href="#send"]');
    if (!a || form.hidden || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault(); (all.find((f) => !f.value.trim() && (f === site || f === email)) ?? site).focus({ preventScroll: true });
    form.scrollIntoView({ block: matchMedia('(max-width: 900px)').matches ? 'start' : 'center', behavior: 'instant' as ScrollBehavior });
  });
  document.getElementById('fix')?.addEventListener('change', () => did('fix'), { once: true });

  // A review under way before a reload goes on here.
  const was: Run | null = read(run);
  if (was && Date.now() - was.at < GIVE_UP && was.id && was.token) show(was);
  // Sent before this script was there (early.js): it goes out now.
  early?.stop(); if (all.some((f) => f.value)) setTimeout(() => typing({ currentTarget: form }));
  if (early?.slots[slot]) { delete early.slots[slot]; early.done(); form.removeAttribute('data-early'); if (!form.hidden) form.requestSubmit(); }
}
