import { Arrow } from './Arrow';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { EMAIL } from '../shared/contact';
import { ADS, CAMPAIGN, NEARBY } from './ads';
import Book, { BOOK } from './Book';
import { isPhone } from './loop';
import Sent from './Sent';
import { fields, onward, useDraft, useSend } from './send';
import { typing } from './track';
import { emailGuess, emailProblem } from '../shared/typed';

/**
 * Two fields and a button: what they need in a few words, and their email. The small price card uses it, and the first screen of the page for ads.
 * What it sends belongs to the visit, which knows the campaign; the campaign's name goes along as well, for visits that couldn't be counted.
 */
export default function Quick({ id, slot = 'gerz.quick', example, small, children, onSent }: { /** The id of the heading, for screen readers. */ id?: string; /** Where the draft is kept. */ slot?: string; example: string; small: ReactNode; children?: ReactNode; onSent?: () => void }) {
  const [idea, setIdea] = useState(''), [email, setEmail] = useState(''), [trap, setTrap] = useState(''), box = useRef<HTMLInputElement>(null), form = useRef<HTMLFormElement>(null);
  const { state, waiting, fail, mail, refused, back, send, again } = useSend(slot, () => onSent?.());
  /** What is wrong with the address, said in the small line once they tried to send or left the field; or the address they likely meant. Same checks as the server's (typed.ts). */
  const [marked, setMarked] = useState(false), [guess, setGuess] = useState(false), says = marked ? emailProblem(email) : '', guessed = !says && guess ? emailGuess(email) : '';
  useEffect(() => { box.current?.setCustomValidity(email.trim() ? emailProblem(email) : ''); }, [email]);
  // Only on the first screen, and only once the page has come to life: it was drawn the same for every visitor.
  const [near, setNear] = useState(false);
  useEffect(() => { setNear(!id && NEARBY); }, [id]);
  const took = useDraft(slot, idea || email ? { idea, email } : null, (d) => { setIdea(d.idea ?? ''); setEmail(d.email ?? ''); }, state === 'done', form);
  // On the first screen of the page for ads (no heading of its own there): the yellow button at the top leads to whichever form is closer, this one or the long one.
  useEffect(() => {
    if (id) return;
    const go = (e: MouseEvent) => {
      const f = form.current, long = document.getElementById('start');
      if (!f || !long || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !(e.target as Element).closest('.nav a[href="#start"]') || document.querySelector('.stage.is-open')) return;
      if (-f.getBoundingClientRect().bottom > long.getBoundingClientRect().top) return;
      e.preventDefault();
      // Focus comes first, while this is still a tap, or iPhones won't open the keyboard. It covers the lower half of a phone, so there the fields go to the top, at once.
      f.querySelector('input')!.focus({ preventScroll: true });
      f.scrollIntoView(isPhone() ? { block: 'start', behavior: 'instant' as ScrollBehavior } : { block: 'center' });
    };
    document.addEventListener('click', go);
    return () => document.removeEventListener('click', go);
  }, [id]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const { idea, email, website } = fields(form.current);
    setIdea(idea); setEmail(email);
    if (emailProblem(email)) { setMarked(true); box.current?.focus(); return; }
    send({ name: email.split('@')[0], email, idea: idea.trim(), source: 'card', campaign: CAMPAIGN, ...(id ? {} : { book: true }) }, { website, took: took() });
  };
  const letter = `mailto:${EMAIL}?subject=${encodeURIComponent('What would my idea cost?')}&body=${encodeURIComponent(`Hi Alex,\n\n${idea.trim()}`)}`;
  if (state === 'done') return <Sent id={id} name="" email={email} idea={idea} mail={mail} refused={refused} back={back} blank={!idea.trim()} book={!id} again={() => { again(true); requestAnimationFrame(() => { box.current?.focus(); box.current?.select(); }); }} />;
  return (
    <form ref={form} data-slot={slot} onSubmit={submit} onFocus={typing} aria-label={id ? undefined : BOOK}>
      {children}
      <input data-field="idea" aria-label="Your idea in a few words, optional" placeholder={example} value={idea} onChange={(e) => setIdea(e.target.value)} readOnly={waiting} maxLength={500} enterKeyHint="next" onKeyDown={onward} />
      <input ref={box} data-field="email" type="email" aria-label="Your email" placeholder="Your email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} onBlur={() => { if (email.trim()) { setMarked(true); setGuess(true); } }} onInvalid={(e) => { e.preventDefault(); setMarked(true); e.currentTarget.focus(); }} readOnly={waiting} required maxLength={254} enterKeyHint="send" autoCapitalize="none" spellCheck={false} aria-invalid={!!says} aria-describedby={says || guessed ? `${slot}-says` : undefined} />
      <input data-field="website" className="trap" tabIndex={-1} autoComplete="off" aria-hidden value={trap} onChange={(e) => setTrap(e.target.value)} name="website" />
      <button className="cta" type="submit" aria-disabled={state === 'busy'}>{state === 'busy' ? 'Sending' : state === 'slow' ? 'Try again' : ADS ? <Book /> : 'Ask for my price'}<Arrow /></button>
      {says ? <small role="alert" id={`${slot}-says`} className="bad">{says}</small> : guessed ? <small id={`${slot}-says`}>Did you mean <button type="button" className="txt" onClick={() => { setEmail(guessed); setGuess(false); box.current?.focus(); }}>{guessed}</button>?</small> : state === 'slow' ? <small role="alert">This is taking longer than usual. Try again, or <a href={letter}>send it as an email instead</a>.</small> : fail ? <small role="alert">{fail} <a href={letter}>Send it as an email instead</a>.</small> : <small>{small}{near && <> We're nearby, so we can also meet you in person.</>}</small>}
    </form>
  );
}
