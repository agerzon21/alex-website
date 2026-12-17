import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { dollars } from '../../site/pricing';
import { SHADES, type Kind, type Shade } from './hair';
import { able, CHAIRS, clock, day, free, KIND_NAMES, lasts, long, PEOPLE, person, plus, service, SERVICES, SHADE_NAMES, short, soonest, weekday, type Book, type Chair, type Service, type Visit, type Who } from './data';
import { Head } from './Heads';
import { Arrow, type View } from './App';

export const STEPS = ['what', 'who', 'when', 'you', 'pay'] as const;
export type Step = (typeof STEPS)[number];
export interface Draft { what: Service['id'] | null; shade: Shade | null; who: Who | 'any' | null; date: string | null; at: number | null; /** Who it is when anyone will do. */ hands: Who | null; name: string; chair: Chair | null }
export const blank: Draft = { what: null, shade: null, who: null, date: null, at: null, hands: null, name: '', chair: null };
const TITLES: Record<Step, string> = { what: 'What would you like?', who: 'With whom?', when: 'When?', you: 'And you are?', pay: 'The deposit' };
const HINT: Record<Step, string> = { what: '', who: 'Pick a person', when: 'Pick a time', you: 'What do we call you?', pay: '' };
const NEXT: Record<Step, string> = { what: 'With whom?', who: 'When?', when: 'Almost there', you: 'To the deposit', pay: '' };

/** The whole booking is one sentence that fills itself in. Every word that was chosen can be tapped to change it. */
export default function Booking({ step, draft: d, set, kind, setKind, book, go, made }: { step: Step; draft: Draft; set: (d: Partial<Draft>) => void; kind: Kind | null; setKind: (k: Kind | null) => void; book: Book; go: (v: View) => void; made: (v: Visit) => void }) {
  const s = d.what && service(d.what), hands = d.hands ?? (d.who === 'any' ? null : d.who), [busy, setBusy] = useState(false), timer = useRef(0), shades = useRef<HTMLFieldSetElement>(null);
  // The colors come up below the services, so the page makes room for them.
  useEffect(() => { shades.current?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }, [d.what]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const gap = (to: Step, filled: string | null, empty: string, end = '') => <button type="button" className={`gap${filled ? '' : ' empty'}`} aria-current={step === to ? 'step' : undefined} disabled={!filled && step !== to} onClick={() => go(to)} aria-label={filled ? `${filled}, change` : empty}>{filled ?? empty}{end}</button>;
  const ready = step === 'what' ? !!d.what && (d.what !== 'color' || !!d.shade) : step === 'who' ? !!d.who : step === 'when' ? d.at !== null : step === 'you' ? !!d.name.trim() : true;
  /** "ginger hair", or "ginger for my curly hair" */
  const shade = d.shade && SHADE_NAMES.find(([x]) => x === d.shade)![2], want = shade ? kind ? shade.replace(' hair', '').replace('-', ' ') : shade : s && s.want;
  const i = STEPS.indexOf(step), next = () => go(STEPS[i + 1]);
  /** Keeps the rest of the choices only as long as they still fit. */
  const choose = (what: Service['id']) => { const keep = !d.who || d.who === 'any' || person(d.who).does.includes(what); set({ what, shade: what === 'color' ? d.shade : null, ...(!keep && { who: null }), ...(what !== d.what && { date: null, at: null, hands: null }) }); };
  const pay = () => {
    if (busy || !s || !hands || !d.date || d.at === null) return;
    setBusy(true);
    timer.current = window.setTimeout(() => made({ who: hands, date: d.date!, at: d.at!, what: s.id, name: d.name.trim(), mine: true, ...(d.shade && { shade: d.shade }), ...(kind && { kind }), ...(d.chair && { chair: d.chair }) }), 1400);
  };
  return (
    <section className="booking">
      <button className="txt back" type="button" onClick={() => history.back()}><Arrow />Back</button>
      <h1 tabIndex={-1} className="sr">{TITLES[step]} Step {i + 1} of {STEPS.length}</h1>
      <p className="wish"><i /><i />I'd{'\u00a0'}like {gap('what', want, 'something')}{kind && <> for my {gap('what', `${kind} hair`, '')}</>} with {gap('who', hands ? person(hands).name : d.who ? 'anyone' : null, 'someone')} on {d.at !== null && d.date ? <>{gap('when', short(d.date), '')} at {gap('when', clock(d.at), '', '.')}</> : gap('when', null, 'some day', '.')}</p>
      <div className="ask" key={step}>
        {step === 'what' && <>
          <Kinds kind={kind} set={setKind} />
          <Choices label="Services">{SERVICES.map((x) => <Choice key={x.id} name="what" on={d.what === x.id} pick={() => choose(x.id)}><b>{x.name}</b><em>{dollars(x.price)}</em><span>{lasts(x.minutes)}</span></Choice>)}</Choices>
          {d.what === 'color' && <fieldset className="shades" ref={shades}><legend>Which way?</legend><div>{SHADE_NAMES.map(([x, n]) => <label key={x}><input type="radio" name="shade" checked={d.shade === x} onChange={() => set({ shade: x })} /><i style={{ background: `repeating-linear-gradient(90deg, ${SHADES[x].map((c, k) => `${c} ${k * 7}px ${k * 7 + 7}px`).join(',')})` }} /><b>{n}</b></label>)}</div></fieldset>}
        </>}
        {step === 'who' && <Choices label="People" big>
          <Choice name="who" on={d.who === 'any'} pick={() => set({ who: 'any', date: null, at: null, hands: null })}><Head who="any" /><b>Anyone</b><span>Most free times</span></Choice>
          {PEOPLE.map((p) => { const can = able(d.what).includes(p); return <Choice key={p.id} name="who" off={!can} on={d.who === p.id} pick={() => set({ who: p.id, date: null, at: null, hands: null })}><Head who={p.id} /><b>{p.name}</b><span>{can ? p.line : "Doesn't do this one"}</span></Choice>; })}
        </Choices>}
        {step === 'when' && d.what && d.who && <div className="sheet"><When what={d.what} who={d.who} d={d} set={set} book={book} /></div>}
        {step === 'you' && <form id="you" className="sheet" onSubmit={(e: FormEvent) => { e.preventDefault(); if (ready) next(); }}>
          <label className="field">Your first name<input value={d.name} onChange={(e) => set({ name: e.target.value })} maxLength={40} autoComplete="off" autoCapitalize="words" enterKeyHint="next" required /><small>Make one up if you like. It stays in this browser tab. A real salon would also ask for your email, for the reminder.</small></label>
          <fieldset className="chairs"><legend>Which chair?</legend><div>{CHAIRS.map(([x, n]) => <label key={x}><input type="radio" name="chair" checked={d.chair === x} onChange={() => set({ chair: x })} /><span>{n}</span></label>)}</div></fieldset>
        </form>}
        {step === 'pay' && s && <div className="pay sheet">
          <dl><div><dt>{s.name}, {lasts(s.minutes)}</dt><dd>{dollars(s.price)}</dd></div><div><dt>Today, to hold your chair</dt><dd>{dollars(s.deposit)}</dd></div><div><dt>Later, at the salon</dt><dd>{dollars(s.price - s.deposit)}</dd></div></dl>
          <div className="plastic" aria-hidden><i /><b>Pretend card</b><span>No number needed</span></div>
          <p>On a real site, Stripe's card form is here. This one has no card field, and no money moves.</p>
        </div>}
      </div>
      <div className={`bar${ready ? ' up' : ''}`}>
        <p>{s ? <><b>{dollars(s.price)}</b> {step === 'what' ? lasts(s.minutes) : <>{dollars(s.deposit)} deposit</>}</> : 'Pick one to begin'}</p>{!ready && s && <p className="hint">{step === 'what' ? 'Pick a color' : HINT[step]}</p>}
        {step === 'pay' ? <button className="go paying" type="button" onClick={pay} aria-disabled={busy}>{busy ? <span role="status">Holding your chair</span> : <>Pretend to pay {s && dollars(s.deposit)}<Arrow /></>}</button>
          : ready && <button className="go" key={step} type={step === 'you' ? 'submit' : 'button'} form={step === 'you' ? 'you' : undefined} onClick={step === 'you' ? undefined : next}>{NEXT[step]}<Arrow /></button>}
      </div>
    </section>
  );
}

const Choices = ({ label, big, children }: { label: string; big?: boolean; children: ReactNode }) => <div role="radiogroup" aria-label={label} className={big ? 'choices big' : 'choices'}>{children}</div>;
const Choice = ({ name, on, off, pick, children }: { name: string; on: boolean; off?: boolean; pick: () => void; children: ReactNode }) => <label className={off ? 'off' : ''}><input type="radio" name={name} checked={on} disabled={off} onChange={pick} />{children}</label>;
/** Four little drawings of hair. The whole page becomes the one that is picked; picking it again takes it back. */
export const Kinds = ({ kind, set }: { kind: Kind | null; set: (k: Kind | null) => void }) => <fieldset className="kinds"><legend>Your hair</legend><div>{KIND_NAMES.map(([k, n, line]) => <label key={k}><input type="radio" name="kind" checked={kind === k} onChange={() => set(k)} onClick={() => { if (kind === k) set(null); }} onKeyDown={(e) => { if (e.key === ' ' && kind === k) { e.preventDefault(); set(null); } }} /><svg viewBox="0 0 32 32" aria-hidden><path d={line} /></svg><span>{n}</span></label>)}</div></fieldset>;

/** Three weeks at a glance, then the free times of one day. */
function When({ what, who, d, set, book }: { what: Service['id']; who: Who | 'any'; d: Draft; set: (d: Partial<Draft>) => void; book: Book }) {
  const first = soonest(who, what, book), [shown, setShown] = useState(d.date ?? first?.date ?? book.today), monday = plus(book.today, -((day(book.today).getDay() + 6) % 7));
  const times = free(who, what, shown, book), later = times.length ? null : soonest(who, what, book, shown) ?? first;
  const list = (name: string, part: typeof times) => part.length > 0 && <fieldset className="times"><legend>{name}</legend><div>{part.map((t) => <label key={t.at}><input type="radio" name="time" checked={d.date === shown && d.at === t.at} onChange={() => set({ date: shown, at: t.at, hands: t.who })} /><span>{clock(t.at)}</span></label>)}</div></fieldset>;
  return (
    <>
      <div className="days" role="group" aria-label="Days">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((w) => <i key={w} aria-hidden>{w}</i>)}
        {Array.from({ length: 21 }, (_, i) => {
          const k = plus(monday, i), n = k < book.today ? 0 : free(who, what, k, book).length, shut = [0, 1].includes(day(k).getDay()), off = k < book.today || shut || !PEOPLE.some((p) => (who === 'any' || p.id === who) && p.days.includes(day(k).getDay()));
          return <button key={k} type="button" disabled={off} aria-pressed={shown === k} aria-label={`${long(k)}, ${n ? `${n} free` : off ? 'closed' : 'full'}`} className={!off && !n ? 'full' : ''} onClick={() => setShown(k)}><b>{day(k).getDate()}</b><span>{off ? '' : n ? <i style={{ transform: `scaleX(${Math.min(1, 0.2 + n / 14)})` }} /> : 'full'}</span></button>;
        })}
      </div>
      <div aria-live="polite">
        <h2>{long(shown)}</h2>
        {times.length ? <>{list('Morning', times.filter((t) => t.at < 720))}{list('Afternoon', times.filter((t) => t.at >= 720))}</>
          : <div className="none"><p>{weekday(shown)} is full{who !== 'any' && ` for ${person(who).name}`}.</p>{later && <button type="button" className="go line" onClick={() => { setShown(later.date); set({ date: later.date, at: later.at, hands: later.who }); }}>Take {short(later.date)} at {clock(later.at)}</button>}</div>}
      </div>
    </>
  );
}
