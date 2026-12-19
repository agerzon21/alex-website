import { Arrow } from './Arrow';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type PointerEvent } from 'react';
import { EMAIL, TEL } from '../shared/contact';
import { inQuiet, isPhone, lerp, reducedMotion, useLoop } from './loop';
import { createFlow } from './flow';
import { CAMPAIGN, OPENING as AD_OPENING, PACKS } from './ads';
import Book from './Book';
import Reach from './Ways';
import { Free } from './Free';
import { dollars } from './pricing';
import Sent from './Sent';
import { fields, onward, toMistake, useDraft, useSend } from './send';
import { did, typing } from './track';
import Build from './Build';
import { useStopped } from './still';
import { NONE, OF_PACK, theirs, unwritten, write, type AnyKind, type Kind, type Wrote } from './wish';
import When, { SOON, whenSaid } from './When';
import { emailGuess, emailProblem, phoneOf, phoneTyping, shownPhone } from '../shared/typed';

/** In the order people see. `test` looks at the beginnings of words, so "carpet" has nothing to do with pets. The first one that fits wins, a plain website last. */
const KINDS: { key: Kind; label: string; hint: string; test: RegExp; color: string; idea: string }[] = [
  { key: 'site', label: 'Websites', hint: 'Get found, get calls', test: /\b(web|site|homepage|landing|portfolio|business|compan|contractor|roof|plumb|paint|electric|repair|remodel|landscap|lawn|lawyer|dentist|carpet|restaurant|bakery|caf|account|bookkeep)/i, color: '#b9460f', idea: 'A website for my roofing company' },
  { key: 'booking', label: 'Booking (appointments)', hint: 'Let clients pick a time', test: /\b(book(?!s|keep)|appoint|salon|hair|beauty|lash|brows?\b|tattoo|groom|nail|spa\b|photograph|clean|rental|schedul|class|barber|yoga|massage)/i, color: '#5c7d35', idea: 'Online booking for my salon' },
  { key: 'shop', label: 'Online stores', hint: 'Sell what you make', test: /\b(shop|store|sell|buy|order(?! to)|product|market(?!ing))/i, color: '#d7263d', idea: 'A shop for my homemade cookies' },
  { key: 'community', label: 'Communities', hint: 'Bring people together', test: /\b(friend|meet|dating|communit|social|chat|clubs?\b|dogs?\b|cats?\b|pets?\b|neighbor)/i, color: '#7a4fe0', idea: 'An app that finds my dog a friend' },
  { key: 'tracker', label: 'Trackers', hint: 'Habits, health, money', test: /\b(track|habit|logs?\b|health|fitness|workout|budget|money|diet|sleep|spend|water\b)/i, color: '#0b7f8c', idea: 'An app that tracks how much water I drink' },
  { key: 'game', label: 'Games', hint: 'Quizzes, party nights', test: /\b(game|play|puzzle|quiz|card|party|trivia)/i, color: '#cf7710', idea: 'A quiz game for family dinners' },
];
/** The most the idea box takes. */
const MAX_IDEA = 3000;
/** The buttons, on a page for ads only the ones that fit its campaign. */
const SHOWN = AD_OPENING?.kinds?.map((key) => KINDS.find((k) => k.key === key)!) ?? KINDS;
const guess = (text: string): AnyKind | undefined => !text ? undefined : KINDS.slice(1).find((k) => k.test.test(text))?.key ?? (/\bapps?\b/i.test(text) ? 'app' : KINDS[0].test.test(text) ? 'site' : undefined);
const BLUE = '#2b4fd8', named = (key: AnyKind) => KINDS.find((k) => k.key === key) ?? { key, label: '', color: BLUE };

const GLYPH: Record<Kind, JSX.Element> = {
  site: <><rect x="3" y="6" width="26" height="20" rx="4" /><path d="M3 12h26M7 9h.1M11 9h.1M8 17h8M8 21h5M21 17h3v4h-3z" /></>,
  game: <><rect x="3" y="9" width="26" height="15" rx="7.500" /><path d="M10 13v7M6.500 16.500h7" /><circle cx="20" cy="18.500" r="1.200" /><circle cx="24" cy="14.500" r="1.200" /></>,
  shop: <><path d="M5 13v14h22V13M3 13l3-8h20l3 8a4.300 4.300 0 0 1-8.700 0 4.300 4.300 0 0 1-8.600 0A4.300 4.300 0 0 1 3 13Z" /><path d="M13 27v-7h6v7" /></>,
  booking: <><rect x="4" y="6" width="24" height="22" rx="4" /><path d="M4 13h24M11 3v6M21 3v6M11.500 20.500l3.200 3 5.800-6" /></>,
  tracker: <path d="M4 28h24M7 23v-6M13.500 23V12M20 23v-8M26.500 23V5" />,
  community: <><circle cx="11" cy="11" r="5" /><path d="M2 27c0-6 4-9 9-9s9 3 9 9M21 6.500a5 5 0 0 1 0 9.500M24 19c4 1 6 4 6 8" /></>,
};
const PLATE: Record<string, string> = { vero: '/packs/v0.webp', wellinhaled: '/worlds/i-wellinhaled.svg', spysocial: '/packs/p1.webp' };
const OPENING = /^I'm interested in "[^"]*"\.\s*/;
interface Draft { idea: string; name: string; email: string; tel: string; soon: string; by?: string; pack: string | null; ticks: Ticks; held: AnyKind | null; wrote: Wrote | null }
/** Every kind keeps its own ticks, so trying another one loses nothing. */
type Ticks = Partial<Record<AnyKind, boolean[]>>;
const example = (own: string) => KINDS.some((x) => x.idea === own.trim());
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

export default function Idea({ pack, setPack }: { pack: string | null; setPack: (name: string | null) => void }) {
  const [cut, setCut] = useState(false), [idea, setIdea] = useState(''), [name, setName] = useState(''), [email, setEmail] = useState(''), [tel, setTel] = useState(''), [soon, setSoon] = useState(''), [by, setBy] = useState(''), [picked, setPicked] = useState<Kind | null>(null), [trap, setTrap] = useState(''), [seen, setSeen] = useState(false), [ticks, setTicks] = useState<Ticks>({}), [held, setHeld] = useState<AnyKind | null>(null), [wrote, setWrote] = useState<Wrote | null>(null);
  const form = useRef<HTMLFormElement>(null), sent = useRef(false), { state, waiting, fail, mail, refused, back, send, again } = useSend('gerz.draft', () => { sent.current = true; s.current.beat = 1; });
  const chosen = PACKS.find((p) => p.name === pack);
  // Choosing a package writes the first line, so nobody starts from an empty box.
  useEffect(() => { setIdea((was) => { const own = was.replace(OPENING, '').trimStart(); return pack ? `I'm interested in "${pack}".\n\n${own}` : own; }); }, [pack]);
  // Once an idea is sent, the name and address alone are not worth keeping.
  const own = idea.replace(OPENING, '').trimStart();
  const took = useDraft<Draft>('gerz.draft', own.trim() || (!sent.current && (name || email || tel || soon || by || pack || Object.values(ticks).some((t) => t.includes(true)))) ? { idea: own, name, email, tel, soon, by, pack, ticks, held, wrote } : null, (d) => { setIdea(d.idea ?? ''); setName(d.name ?? ''); setEmail(d.email ?? ''); setTel(d.tel ?? ''); setSoon(SOON.includes(d.soon) ? d.soon : ''); setBy(typeof d.by === 'string' ? d.by : ''); setTicks(d.ticks ?? {}); setHeld(d.held ?? null); setWrote(d.wrote ?? null); if (PACKS.some((p) => p.name === d.pack)) setPack(d.pack); }, state === 'done', form);
  // Once a part is ticked or written down, typing no longer changes what the phone shows. The six buttons still do.
  const stay = wrote && own.includes(wrote.mark) ? wrote.kind : held;
  const kind = useMemo(() => named(picked ?? stay ?? guess(own.trim()) ?? OF_PACK[pack ?? ''] ?? AD_OPENING?.kind ?? 'any'), [own, picked, stay, pack]);
  const on = ticks[kind.key] ?? NONE;
  /** One of the six: writes a first sentence. What somebody has written themselves stays, and it only says what kind of thing that is. */
  const choose = (k: (typeof KINDS)[number]) => {
    const mine = !!theirs(own, wrote) && !example(own);
    setHint(''); setHeld(null); setPicked(mine && (picked ?? stay) !== k.key ? k.key : null);
    if (!mine) { setWrote(null); setIdea((was) => `${was.match(OPENING)?.[0] ?? ''}${k.idea}`); }
  };
  const root = useRef<HTMLElement>(null), cv = useRef<HTMLCanvasElement>(null), phone = useRef<HTMLDivElement>(null);
  const draw = useRef<ReturnType<typeof createFlow>>(), s = useRef({ x: 0.7, y: 0.4, tx: 0.7, ty: 0.4, c: rgb(BLUE), beat: 0 });
  const make = () => { if (draw.current === undefined && cv.current) draw.current = createFlow(cv.current); };
  useEffect(() => { inQuiet(make); const io = new IntersectionObserver((es) => setSeen(es[es.length - 1].isIntersecting)); io.observe(root.current!); return () => io.disconnect(); }, []);
  useEffect(() => { if (idea) s.current.beat = 1; }, [idea]);
  const stopped = useStopped(seen, kind.key, 3000);
  useLoop((t) => {
    make();
    const q = s.current, goal = rgb(kind.color);
    q.x = lerp(q.x, q.tx, 0.05); q.y = lerp(q.y, q.ty, 0.05); q.c = q.c.map((v, i) => lerp(v, goal[i], reducedMotion() ? 1 : 0.05)); q.beat *= 0.95;
    draw.current?.(t, q.x, q.y, q.c, q.beat);
    if (!reducedMotion() && !isPhone()) phone.current!.style.transform = `perspective(1300px) rotateY(${(q.x - 0.76) * 14}deg) rotateX(${(0.5 - q.y) * 8}deg)`;
  }, seen && !stopped);
  const [hint, setHint] = useState(''), [lines, setLines] = useState(0), box = useRef<HTMLTextAreaElement>(null);
  /** Which fields say what is wrong with them: after they were left, or after a try to send. Then they say it as people type, until it is right. */
  const [nope, setNope] = useState(false), [marks, setMarks] = useState<{ email?: boolean; tel?: boolean; guess?: boolean }>({}), mailBox = useRef<HTMLInputElement>(null), telBox = useRef<HTMLInputElement>(null), uid = useId();
  const mailSays = emailProblem(email), telSays = phoneOf(tel).error, guessed = !mailSays && marks.guess ? emailGuess(email) : '';
  // The browser stops at these too, before anything is sent, and the field says why (onInvalid). An empty email is the browser's own "required".
  useEffect(() => { mailBox.current?.setCustomValidity(email.trim() ? mailSays : ''); telBox.current?.setCustomValidity(telSays); }, [email, mailSays, telSays]);
  /** To a field with a mistake, where its words can be seen (send.ts toMistake does the same for the browser's own). */
  const point = (f?: HTMLInputElement | null) => { if (!f) return; f.focus({ preventScroll: true }); f.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior }); };
  const unsaid = (field: 'email' | 'tel') => (e: FormEvent<HTMLInputElement>) => {
    e.preventDefault(); // No bubble from the browser: the field says it below itself.
    setMarks((l) => ({ ...l, [field]: true }));
    if (e.currentTarget.form?.querySelector(':invalid') === e.currentTarget) point(e.currentTarget);
  };
  /** Alex sees that somebody used the phone, not what they ticked. */
  const told = useRef(new Set<string>()), tell = (what: string) => { if (!told.current.has(what)) { told.current.add(what); did(what); } };
  const toggle = (i: number) => { tell('tick'); s.current.beat = 1; setHeld(kind.key); setTicks((was) => ({ ...was, [kind.key]: (was[kind.key] ?? NONE).map((v, k) => (k === i ? !v : v)) })); };
  /** From the phone to the form: writes down what is ticked and shows it. */
  const go = () => {
    if (waiting) return;
    tell('phone');
    const sentOne = state === 'done', head = idea.match(OPENING)?.[0] ?? '', now = sentOne ? write('', null, kind.key, on, true) : write(own, wrote, kind.key, on, example(own));
    if (sentOne) again(); // The next idea.
    s.current.beat = 1;
    setIdea(head + now.own); setWrote(now.wrote);
    setHint(on.includes(true) ? 'Here it is. Change anything you like.' : 'Tell us in your own words.');
    requestAnimationFrame(() => {
      const f = form.current, b = box.current, how = reducedMotion() ? 'instant' as ScrollBehavior : 'smooth'; if (!f || !b) return;
      // On a phone the keyboard would cover what was just written, so the line under it gets the focus there.
      const phone = isPhone();
      if (phone) f.querySelector<HTMLElement>('.hint')!.focus({ preventScroll: true }); else { b.focus({ preventScroll: true }); b.setSelectionRange(b.value.length, b.value.length); }
      (phone && innerHeight <= 500 ? b : f.querySelector('.asking')!).scrollIntoView({ block: phone ? 'start' : 'nearest', behavior: how });
    });
  };
  /** From the small phone above the field down to the one to play with. The focus goes first, because it also closes the keyboard. Android counts the way with the keyboard's height in it, so that has to be gone before. */
  const look = () => {
    const p = phone.current!, v = window.visualViewport;
    const down = () => { clearTimeout(late); v?.removeEventListener('resize', down); p.scrollIntoView({ block: 'start', behavior: reducedMotion() ? 'instant' as ScrollBehavior : 'smooth' }); };
    const late = window.setTimeout(down, v && innerHeight - v.height * v.scale > 120 ? 600 : 0);
    v?.addEventListener('resize', down);
    p.parentElement!.focus({ preventScroll: true });
  };
  // The field is as tall as what is in it: the sentence the phone wrote, or a long message of their own. Past a maximum (in the CSS, about half the screen) it scrolls.
  const measured = useRef<Wrote | null>(null), [wide, setWide] = useState(0);
  useEffect(() => { const b = box.current; if (!b) return; const ro = new ResizeObserver(() => setWide(b.clientWidth)); ro.observe(b); return () => ro.disconnect(); }, [state]);
  useLayoutEffect(() => {
    const b = box.current, anew = measured.current !== wrote; measured.current = wrote;
    if (!b) return;
    const was = b.rows, c = getComputedStyle(b); b.rows = 2;
    const need = Math.max(2, Math.min(60, Math.ceil((b.scrollHeight - parseFloat(c.paddingTop) - parseFloat(c.paddingBottom)) / parseFloat(c.lineHeight) - 0.1))); b.rows = was;
    // What the phone wrote: as tall as that, and taller as they add to it. Their own words: never below the usual size.
    setLines((n) => (wrote ? (anew ? need : Math.max(n, need)) : need > 2 ? need : 0));
  }, [wrote, idea, wide]);
  // What they began to write on the first screen of the page for ads, and didn't send, comes along to this form once.
  const brought = useRef('');
  useEffect(() => {
    if (!seen || !form.current) return;
    const top = document.querySelector<HTMLFormElement>('form[data-slot="gerz.quick"]');
    // Sent up there in the meantime: once is enough.
    if (!top && brought.current) { const gone = brought.current; brought.current = ''; setIdea((was) => was.replace(OPENING, '').trim() === gone.trim() ? was.match(OPENING)?.[0] ?? '' : was); }
    if (!top) return;
    const { idea: words, email: mail } = fields(top);
    if (words.trim() && words !== brought.current) { brought.current = words; setIdea((was) => was.replace(OPENING, '').trim() ? was : `${was}${words}`); }
    setEmail((was) => was || mail);
  }, [seen]);
  const move = (e: PointerEvent) => { const r = root.current!.getBoundingClientRect(); s.current.tx = (e.clientX - r.left) / r.width; s.current.ty = (e.clientY - r.top) / r.height; };
  // "Start with this" brings the form up while the keyboard is still on its way. It covers the lower half of a phone, so once it is there
  // and the page has come to rest, the field they write in moves up to where it can be seen.
  useEffect(() => {
    const v = window.visualViewport; if (!v) return;
    const zoom = v.scale; // Safari's "bigger text" counts as zoom too.
    let open = false, at = -1, t = 0;
    const rest = () => {
      if (Math.abs(scrollY - at) > 1) { at = scrollY; t = window.setTimeout(rest, 120); return; }
      const f = document.activeElement; if (!f?.matches('input, textarea') || !form.current?.contains(f)) return;
      const hidden = f.getBoundingClientRect().bottom + scrollY + 24 - v.pageTop - v.height;
      if (hidden > 0) scrollBy({ top: hidden, behavior: 'instant' as ScrollBehavior });
    };
    const sized = () => { const was = open; open = innerHeight - v.height * v.scale / zoom > 120; if (open && !was) { clearTimeout(t); at = -1; rest(); } };
    v.addEventListener('resize', sized);
    return () => { clearTimeout(t); v.removeEventListener('resize', sized); };
  }, []);
  // The package stands below, so their own words come first: Alex reads them in the subject and on a lock screen.
  const message = (words = idea, when = whenSaid(soon, by)) => `${words.replace(OPENING, '').trim() || words.trim()}${picked ? `\n\nKind: ${kind.label}` : ''}${pack ? `\n\nPackage: ${pack}` : ''}${when ? `\nWhen: ${when}` : ''}`;
  const letter = `mailto:${EMAIL}?subject=${encodeURIComponent('I have an idea')}&body=${encodeURIComponent(`Hi Alex,\n\n${message()}\n\n${name.trim()}`)}`;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const now = fields(form.current), said = now.idea.replace(OPENING, '').trimStart();
    // Ticked, and sent without the phone's button: the parts go along all the same, after their words.
    if (unwritten(said, wrote, kind.key, on)) { const w = write(said, wrote, kind.key, on, false); now.idea = (now.idea.match(OPENING)?.[0] ?? '') + w.own; setWrote(w.wrote); }
    setIdea(now.idea); setName(now.name); setEmail(now.email); setTel(now.tel); setSoon(now.soon ?? soon); setBy(now.by ?? '');
    // The same checks as the server's (typed.ts). The browser has already stopped at an empty field; these say what is wrong, next to it.
    const wrong = { email: emailProblem(now.email), tel: phoneOf(now.tel).error };
    if (wrong.email || wrong.tel) { setMarks({ email: !!wrong.email, tel: !!wrong.tel }); point(form.current?.querySelector<HTMLInputElement>(`[data-field=${wrong.email ? 'email' : 'tel'}]`)); return; }
    send({ name: now.name, email: now.email.trim(), phone: phoneOf(now.tel).phone, idea: message(now.idea, whenSaid(now.soon ?? soon, now.by ?? '')), campaign: CAMPAIGN }, { website: now.website, took: took() });
  };
  // What went wrong while sending stands under the button: it comes up far enough to be read, also when the button was at the bottom of the screen.
  useEffect(() => { if (fail || state === 'slow') form.current?.querySelector('.fail')?.scrollIntoView({ block: 'nearest', behavior: 'instant' as ScrollBehavior }); }, [fail, state]);
  // On a phone the one to play with is below the form. A small copy looks over the box, so what you write or pick shows right there.
  const [small, setSmall] = useState(false);
  useEffect(() => setSmall(isPhone()), []);
  const title = (wrote ? own.replace(wrote.mark, '') : own).trim().split('\n')[0].replace(/^(an?|the|my)\s+/i, '').replace(/[\s.]+$/, '');
  const build = { kind: kind.key, title: title ? title[0].toUpperCase() + title.slice(1, 60) : 'Your idea', on, toggle, go }, count = on.filter(Boolean).length;
  return (
    <section id="start" className="idea" ref={root} onPointerMove={move} style={{ '--c': kind.color } as CSSProperties}>
      <canvas ref={cv} className="fill" aria-hidden />
      <noscript><div className="no-js"><h2>What do you want to build?</h2><p>The form needs JavaScript. Write to us instead, we answer within 24 hours: <a href={`mailto:${EMAIL}`}>{EMAIL}</a></p></div></noscript>
      {state === 'done' ? <div className="thanks"><Sent name={name} email={email} idea={own} mail={mail} refused={refused} back={back} again={() => { again(true); requestAnimationFrame(() => { const i = root.current?.querySelector<HTMLInputElement>('.send input[type=email]'); i?.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior }); i?.focus({ preventScroll: true }); i?.select(); }); }} /><button className="more-ideas" onClick={() => { again(); setIdea(''); setPicked(null); setTicks({}); setHeld(null); setWrote(null); setHint(''); }}>Send another idea</button></div> : <form ref={form} data-slot="gerz.draft" onSubmit={submit} onFocus={typing}>
        <div className="asking"><h2>What do you want to build?</h2>{small && <div className="peek"><div className="mock" key={kind.key} aria-hidden {...{ inert: '' }}><Build {...build} /></div><button type="button" aria-label="Go to the phone and pick parts" onClick={look}><svg viewBox="0 0 24 24" aria-hidden><path d="M12 4v15M6 13l6 6 6-6" /></svg></button></div>}</div>
        {chosen && <div className="plate"><img src={PLATE[chosen.example]} alt="" /><p><b>{chosen.name}</b>from {dollars(chosen.from)}</p><a href="#pricing">Change</a><button type="button" onClick={() => setPack(null)} disabled={waiting}>Remove</button></div>}
        <textarea ref={box} id="idea" onInvalid={toMistake} data-field="idea" aria-label="Your idea, in a sentence" value={idea} onChange={(e) => { if (!on.includes(true)) setHeld(null); setIdea(e.target.value); if (e.target.value.length < MAX_IDEA) setCut(false); }} onPaste={(e) => { const t = e.currentTarget, room = MAX_IDEA - (t.value.length - (t.selectionEnd - t.selectionStart)); if (e.clipboardData.getData('text').length > room) setCut(true); }} rows={Math.max(lines, wrote && lines ? 0 : chosen || (small && idea.length > 44) ? 5 : 2)} maxLength={MAX_IDEA} readOnly={waiting} required={!on.includes(true)} placeholder="Who is it for, and what should it do?" />
        {hint && <p className="hint" role="status" tabIndex={-1} key={hint}>{hint}</p>}
        {/* The box takes 3,000 characters. Pasted text that is longer is cut by the browser, so it says so instead of cutting without a word (QA sweep 2). */}
        <p className="hint full" role="status" hidden={!(cut || idea.length >= MAX_IDEA)}>{cut ? `That was longer than ${MAX_IDEA.toLocaleString('en-US')} characters, so only the first ${MAX_IDEA.toLocaleString('en-US')} fit. Send us the rest in a message after this.` : `${MAX_IDEA.toLocaleString('en-US')} characters is the most here. Tell us the rest in a message after this.`}</p>
        <div className={`kinds${SHOWN.length === 2 ? ' two' : SHOWN.length === 3 ? ' three' : ''}`} role="group" aria-label="Or start from one of these">{SHOWN.map((k) => <button type="button" key={k.key} aria-pressed={k.key === kind.key} disabled={waiting} onClick={() => choose(k)} style={{ '--k': k.color } as CSSProperties}><svg viewBox="0 0 32 32" aria-hidden>{GLYPH[k.key]}</svg><b>{k.label.replace(/ \(.*$/, '')}{/\(/.test(k.label) && <i> {k.label.replace(/^[^(]*/, '')}</i>}</b><span>{k.hint}</span></button>)}</div>
        <input data-field="website" className="trap" tabIndex={-1} autoComplete="off" aria-hidden value={trap} onChange={(e) => setTrap(e.target.value)} name="website" />
        <div className="send"><input data-field="name" onInvalid={toMistake} aria-label="Your name" placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" enterKeyHint="next" onKeyDown={onward} readOnly={waiting} required />
          <div className="field"><input ref={mailBox} data-field="email" onInvalid={unsaid('email')} type="email" inputMode="email" aria-label="Your email" placeholder="Your email" value={email} onChange={(e) => setEmail(e.target.value)} onBlur={() => email.trim() && setMarks((l) => ({ ...l, email: true, guess: true }))} autoComplete="email" autoCapitalize="none" spellCheck={false} enterKeyHint="send" readOnly={waiting} required maxLength={254} aria-invalid={marks.email && !!mailSays} aria-describedby={marks.email && mailSays ? `${uid}-mail` : guessed ? `${uid}-guess` : undefined} />
            <div aria-live="polite">{marks.email && mailSays ? <p id={`${uid}-mail`} className="says bad">{mailSays}</p> : guessed ? <p id={`${uid}-guess`} className="says">Did you mean <button type="button" onClick={() => { setEmail(guessed); setMarks((l) => ({ ...l, guess: false })); mailBox.current?.focus(); }}>{guessed}</button>?</p> : null}</div></div>
          <div className="field"><input ref={telBox} data-field="tel" onInvalid={unsaid('tel')} type="tel" inputMode="tel" aria-label="Phone, optional" placeholder="Phone (optional)" value={tel} onChange={(e) => { const el = e.target, t = phoneTyping(el.value, tel); setNope(t.refused); setTel(el.selectionStart === el.value.length ? t.value : el.value.replace(/[^\d\s().+\-/]/g, '')); }} onBlur={() => { setNope(false); if (!tel.trim()) return; setMarks((l) => ({ ...l, tel: true })); if (phoneOf(tel).dial.startsWith('+1') && !tel.trim().startsWith('+')) setTel(shownPhone(tel)); }} autoComplete="tel" enterKeyHint="send" readOnly={waiting} maxLength={40} aria-invalid={marks.tel && !!telSays} aria-describedby={marks.tel && telSays ? `${uid}-tel` : undefined} />
            <div aria-live="polite">{marks.tel && telSays ? <p id={`${uid}-tel`} className="says bad">{telSays}</p> : nope && <p className="says">Only numbers here, please.</p>}</div></div>
          <When value={soon} by={by} set={setSoon} setBy={setBy} disabled={waiting} />{/* Not `disabled` while sending: that would throw the keyboard's focus away. */}<button type="submit" aria-disabled={state === 'busy'}>{state === 'busy' ? <>Sending<i className="dots" aria-hidden><b /><b /><b /></i></> : state === 'slow' ? 'Try again' : AD_OPENING ? <Book /> : 'Send it'}<Arrow to="send" /></button></div>
        {state === 'slow' ? <p className="small fail" role="alert">This is taking longer than usual. Try again, or <a href={letter}>send it as an email instead</a>.</p> : fail ? <p className="small fail" role="alert">{fail} <a href={letter}>Send it as an email instead</a>.</p> : <p className="small">{AD_OPENING ? 'We answer within 24 hours.' : <>Book your <Free /> consultation: we answer within 24 hours.</>} <a href="/privacy">Privacy</a></p>}
      </form>}
      <div className="mock-wrap" tabIndex={-1} role="group" aria-label="Put your project together"><div className="mock" ref={phone}><Build {...build} /></div>
        <p aria-hidden>{count === 6 ? 'A whole project, for one fixed price.' : count ? 'Watch it come together.' : 'Go on, tick what you need.'}</p><p className="sr" aria-live="polite">{count ? `${count} of 6 selected` : ''}</p></div>
      {/* After everything else, for who would rather not fill in a form. */}
      {(state !== 'done' || TEL) && <Reach />}
    </section>
  );
}
