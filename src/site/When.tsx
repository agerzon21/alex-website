import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';

/** The answers to "When do you need it?", in the order people see. Older drafts and leads used the first, third and last: those are still here word for word. */
export const SOON = ['As soon as possible', 'Within two weeks', 'In a month or two', 'In three months or more', 'By a certain date', 'Just looking'];
export const BY_DATE = 'By a certain date';
/** What the line "When:" says in the idea: the date itself when one is picked, such as "By Friday, January 15, 2027". */
export const whenSaid = (soon: string, by: string) => {
  if (soon !== BY_DATE || !/^\d{4}-\d{2}-\d{2}$/.test(by)) return soon;
  const d = new Date(`${by}T12:00:00`);
  return Number.isNaN(+d) ? soon : `By ${d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}`;
};
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/**
 * "When do you need it?": a list of its own instead of the browser's, as a sheet from the bottom on a phone and a small panel under the field on a computer.
 * It works as a select-only combobox (WAI-ARIA): the focus stays on the field, the arrows move through the answers, Enter or Space picks one, Escape closes,
 * and a letter jumps to the answer that starts with it. "By a certain date" shows a date field below.
 */
export default function When({ value, by, set, setBy, disabled }: { value: string; by: string; set: (v: string) => void; setBy: (v: string) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false), [active, setActive] = useState(0), [sheet, setSheet] = useState(false), [at, setAt] = useState<CSSProperties>({});
  const field = useRef<HTMLButtonElement>(null), list = useRef<HTMLUListElement>(null), date = useRef<HTMLInputElement>(null), id = useId(), typed = useRef({ s: '', t: 0 });
  const show = (start = SOON.indexOf(value)) => {
    if (disabled) return;
    setSheet(matchMedia('(max-width: 600px), (max-height: 500px) and (pointer: coarse)').matches);
    setActive(Math.max(0, start)); setOpen(true);
  };
  /** The sheet had the focus: it goes back to the field. */
  const close = () => { setOpen(false); if (sheet) field.current?.focus({ preventScroll: true }); };
  const pick = (i: number) => {
    set(SOON[i]); close();
    // The date field comes next. On a phone the keyboard or the calendar would cover the sheet's way out, so it only gets the focus on a computer.
    if (SOON[i] === BY_DATE && !sheet) requestAnimationFrame(() => date.current?.focus());
    else field.current?.focus({ preventScroll: true });
  };
  // Under the field, or above it when there is no room below. Follows the field while the page scrolls.
  useLayoutEffect(() => {
    if (!open || sheet) return;
    const place = () => {
      const r = field.current!.getBoundingClientRect(), h = list.current?.offsetHeight ?? 330, below = innerHeight - r.bottom - 8;
      setAt({ left: Math.max(8, Math.min(r.left, innerWidth - Math.max(r.width, 280) - 8)), width: Math.max(r.width, 280), ...(below >= h || below >= r.top ? { top: r.bottom + 6 } : { bottom: innerHeight - r.top + 6 }) });
    };
    place();
    addEventListener('scroll', place, true); addEventListener('resize', place);
    return () => { removeEventListener('scroll', place, true); removeEventListener('resize', place); };
  }, [open, sheet]);
  // The sheet holds the page still behind it.
  useEffect(() => {
    if (!open || !sheet) return;
    const r = document.documentElement, was = r.style.overflow; r.style.overflow = 'hidden';
    // A screen reader goes straight to the answers, instead of from the end of the page.
    list.current?.focus({ preventScroll: true });
    return () => { r.style.overflow = was; };
  }, [open, sheet]);
  useEffect(() => { if (open) list.current?.querySelector('.on')?.scrollIntoView({ block: 'nearest' }); }, [open, active]);
  const key = (e: KeyboardEvent) => {
    const last = SOON.length - 1;
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); show(e.key === 'ArrowUp' && SOON.indexOf(value) < 0 ? last : undefined); }
      return;
    }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(last, a + 1)); }
    else if (e.key === 'ArrowUp' && e.altKey) { e.preventDefault(); pick(active); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === 'Home' || e.key === 'PageUp') { e.preventDefault(); setActive(0); }
    else if (e.key === 'End' || e.key === 'PageDown') { e.preventDefault(); setActive(last); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(active); }
    else if (e.key === 'Tab') { if (sheet) e.preventDefault(); close(); }
    else if (e.key.length === 1 && /\S/.test(e.key)) {
      const t = typed.current, now = Date.now(); t.s = now - t.t > 700 ? e.key.toLowerCase() : t.s + e.key.toLowerCase(); t.t = now;
      const i = SOON.findIndex((x) => x.toLowerCase().startsWith(t.s)); if (i >= 0) setActive(i);
    }
  };
  const keep = (e: { preventDefault: () => void }) => e.preventDefault(); // A press in the list keeps the focus where it is: on the field, or in the sheet.
  // On a computer the focus stays on the field (a select-only combobox). The sheet on a phone is a small dialog: the list has the focus there.
  const options = <ul ref={list} id={`${id}-list`} role="listbox" aria-labelledby={`${id}-name`} className="when-list" tabIndex={-1} onMouseDown={keep} onKeyDown={sheet ? key : undefined} aria-activedescendant={sheet ? `${id}-${active}` : undefined}>
    {SOON.map((x, i) => <li key={x} id={`${id}-${i}`} role="option" aria-selected={x === value} className={i === active ? 'on' : undefined} onMouseMove={() => setActive(i)} onClick={() => pick(i)}>
      <span>{x}</span><svg viewBox="0 0 20 20" aria-hidden><path d="m4.5 10.5 3.5 3.5 7.5-8" /></svg></li>)}
  </ul>;
  return (
    <div className={`when${value === BY_DATE ? ' with-date' : ''}`}>
      <span id={`${id}-name`} className="sr">When do you need it? Optional</span>
      <button ref={field} type="button" role="combobox" className={value ? 'when-field' : 'when-field none'} aria-labelledby={`${id}-name`} aria-haspopup="listbox" aria-expanded={open} aria-controls={`${id}-list`}
        aria-activedescendant={open && !sheet ? `${id}-${active}` : undefined} aria-disabled={disabled || undefined} onClick={() => (open ? close() : show())} onKeyDown={key} onBlur={() => { if (!sheet) close(); }}>
        <span>{value || 'When do you need it?'}</span><svg viewBox="0 0 20 20" aria-hidden><path d="m4 7 6 6 6-6" /></svg>
      </button>
      <input data-field="soon" type="hidden" value={value} />
      {value === BY_DATE && <label className="when-date"><span>By when?</span><input ref={date} data-field="by" type="date" min={today()} value={by} onChange={(e) => setBy(e.target.value)} disabled={disabled} /></label>}
      {open && createPortal(sheet
        ? <div className="when-sheet" onMouseDown={keep} onClick={(e) => { if (e.target === e.currentTarget) close(); }}><div className="when-panel" role="dialog" aria-modal="true" aria-labelledby={`${id}-title`}><b id={`${id}-title`}>When do you need it?</b>{options}<button type="button" className="when-done" onClick={close}>Close</button></div></div>
        : <div className="when-pop" style={at}>{options}</div>, document.body)}
    </div>
  );
}
