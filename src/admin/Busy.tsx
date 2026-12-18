import { useEffect, useState, type FormEvent } from 'react';
import type { CalEvent } from '../shared/platform';
import { AHEAD_DAYS, BOOK_HOURS, LONG, type BookHours, type BusyTime } from '../shared/slots';
import { api } from './api';
import { note, oops, refresh, useData } from './store';
import { addDays, clock, local, longDay, moment, today } from './time';
import { DateField, Field, Icon, Select, Sheet, Switch, TimeField } from './ui';

/**
 * Booking a free call at gerz.dev/call (#193), the admin's side, in the calendar:
 * - Busy times: Alex blocks a time, once or every week (work, personal), and nobody can book it. Everything else in the calendar with a time blocks too.
 * - When people can book: Alex's hours for calls, every day 9 AM to 8 PM unless changed, the notice, the room between calls and the meeting link.
 * - The week: from Sunday 6 PM a push and a line on Today ask Alex to fill in the coming week, until the week view was open (server/booking.ts week).
 */
export interface Booking { hours: BookHours; week: { due: boolean; since: string; looked: string | null }; page: string; upcoming: number; meet: string }
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/* ---------- Busy times ---------- */
type Ask = { event?: CalEvent; day?: string; min?: number; end?: number };
/** Opens the sheet for a busy time from anywhere: a chip in the calendar, or the button. */
export const openBusy = (a: Ask = {}) => dispatchEvent(new CustomEvent('gerz:busy', { detail: a }));
/** Where the sheet lives: once, in the calendar. */
export function BusyHost() {
  const [ask, setAsk] = useState<Ask | null>(null);
  useEffect(() => { const on = (e: Event) => setAsk((e as CustomEvent<Ask>).detail); addEventListener('gerz:busy', on); return () => removeEventListener('gerz:busy', on); }, []);
  return ask ? <BusyForm ask={ask} close={() => setAsk(null)} /> : null;
}
function BusyForm({ ask, close }: { ask: Ask; close: () => void }) {
  const all = useData<{ busy: BusyTime[] }>('admin/busy').data?.busy, id = ask.event?.id, b = id ? all?.find((x) => x.id === id) : undefined, [busy, setBusy] = useState(false);
  const [f, setF] = useState(() => {
    const e = ask.event, s = e ? local(e.starts_at) : { day: ask.day ?? today(), min: ask.min ?? 9 * 60 }, z = e?.ends_at ? local(e.ends_at).min : ask.end ?? s.min + 8 * 60;
    return { title: e && e.title !== 'Busy' ? e.title : '', day: s.day, min: s.min, end: z > s.min ? z : Math.min(1439, s.min + 60), weekly: false, until: null as string | null };
  });
  // A weekly one opens as the whole series: what changes, changes every week.
  useEffect(() => { if (b) setF((x) => ({ ...x, weekly: b.weekly, until: b.until })); }, [b]);
  if (id && !all) return null;
  if (id && !b) { close(); note('That busy time is gone.', { bad: true }); return null; }
  const save = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    const body = { title: f.title.trim(), starts_at: moment(f.day, f.min), ends_at: moment(f.day, Math.max(f.end, f.min + 15)), weekly: f.weekly, until: f.weekly ? f.until : null };
    try { await api(id ? `admin/busy/${id}` : 'admin/busy', body); note(f.weekly ? `Busy every ${DAYS[new Date(`${f.day}T12:00:00Z`).getUTCDay()]}, ${clock(f.min)} to ${clock(f.end)}` : `Busy ${longDay(f.day)}, ${clock(f.min)} to ${clock(f.end)}`); refresh(); close(); }
    catch (x) { oops(x); setBusy(false); }
  };
  const remove = async () => { setBusy(true); try { await api(`admin/busy/${id}/remove`, {}); note(b?.weekly ? 'The weekly busy time is removed' : 'The busy time is removed'); refresh(); close(); } catch (x) { oops(x); setBusy(false); } };
  return (
    <Sheet title={id ? 'Change the busy time' : 'Busy time'} close={close}><form className="form" onSubmit={save}>
      <p className="soft wide">Nobody can book a call at gerz.dev/call while you are busy. Only you see this.</p>
      <Field label="What" hint="Optional. Only for you." wide><input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Work, gym, dinner…" maxLength={120} autoComplete="off" data-first /></Field>
      <Field label="Day" group wide={false}><DateField label="Day" value={f.day} clear={false} set={(d) => d && setF({ ...f, day: d })} /></Field>
      <div className="f times"><span>From and to</span><div><TimeField label="Busy from" value={f.min} set={(m) => setF({ ...f, min: m, end: Math.min(1439, Math.max(m + 15, m + (f.end - f.min))) })} /><TimeField label="Busy until" value={f.end} from={f.min} set={(m) => setF({ ...f, end: m })} /></div></div>
      <div className="f wide"><Switch on={f.weekly} set={(weekly) => setF({ ...f, weekly })}>Every week, {DAYS[new Date(`${f.day}T12:00:00Z`).getUTCDay()]}s at this time</Switch></div>
      {f.weekly && <Field label="Until" group><DateField label="Until" value={f.until} none="No end" set={(d) => setF({ ...f, until: d && d >= f.day ? d : null })} /></Field>}
      <footer>{id ? <button type="button" className="btn bad" disabled={busy} onClick={remove}><Icon n="trash" s={18} />{b?.weekly ? 'Remove every week' : 'Remove'}</button> : <i />}<button type="button" className="btn" onClick={close}>Cancel</button><button className="go" disabled={busy}>{id ? 'Save' : 'Block it'}</button></footer>
    </form></Sheet>
  );
}

/* ---------- When people can book ---------- */
const hm = ([a, z]: [number, number]) => `${clock(a).replace(' ', ' ')} to ${clock(z).replace(' ', ' ')}`;
/** "Every day 9 am to 8 pm", or the days one by one when they differ. */
export function hoursLine(h: BookHours) {
  const on = h.days.map((d, i) => (d ? `${DAYS[i].slice(0, 3)} ${hm(d)}` : '')).filter(Boolean), same = h.days.every((d) => d && h.days[0] && d[0] === h.days[0][0] && d[1] === h.days[0][1]);
  if (!h.on || !on.length) return 'Booking online is off.';
  return same ? `Every day ${hm(h.days[0]!)}` : on.join(', ');
}
export function BookLine() {
  const { data } = useData<Booking>('admin/booking'), [f, setF] = useState<BookHours | null>(null), [busy, setBusy] = useState(false);
  if (!data) return <p className="talkline" />;
  const save = async (e: FormEvent) => { e.preventDefault(); setBusy(true); try { await api('admin/booking', f); note('Saved. The booking page shows these times now'); setF(null); refresh(); } catch (x) { oops(x); } setBusy(false); };
  const day = (i: number) => f && <li key={i} className="bookday"><Switch on={!!f.days[i]} set={(v) => setF({ ...f, days: f.days.map((d, k) => (k === i ? (v ? d ?? BOOK_HOURS.days[i] : null) : d)) })}>{DAYS[i]}</Switch>
    {f.days[i] && <div className="times"><TimeField label={`${DAYS[i]}, from`} value={f.days[i]![0]} set={(m) => setF({ ...f, days: f.days.map((d, k) => (k === i && d ? [m, Math.max(d[1], Math.min(1440, m + LONG))] : d)) })} /><TimeField label={`${DAYS[i]}, until`} value={Math.min(1439, f.days[i]![1])} from={f.days[i]![0]} set={(m) => setF({ ...f, days: f.days.map((d, k) => (k === i && d ? [d[0], m] : d)) })} /></div>}</li>;
  return <><p className="talkline">People can book a {LONG}-minute call: {hoursLine(data.hours)}, up to {AHEAD_DAYS} days ahead{data.upcoming ? `. ${data.upcoming} booked` : ''}. <a className="txt" href={data.page} target="_blank" rel="noopener">The page</a> <button className="txt" onClick={() => setF(data.hours)}>Change</button></p>
    {f && <Sheet title="When people can book" close={() => setF(null)}><form className="form" onSubmit={save}>
      <div className="f wide"><Switch on={f.on} set={(on) => setF({ ...f, on })}>People can book a free call at gerz.dev/call</Switch></div>
      <p className="soft wide">New York time. The page shows the next {AHEAD_DAYS} days in the visitor's own time, without your busy times and what is in your calendar. Calling and WhatsApp stay on the page either way.</p>
      <ul className="bookdays wide">{DAYS.map((_, i) => day(i))}</ul>
      <Field label="Notice" group><Select label="Notice" value={String(f.notice)} items={[60, 120, 240, 720, 1440].map((m) => ({ v: String(m), label: m < 1440 ? `${m / 60} hour${m > 60 ? 's' : ''} ahead` : 'A day ahead' }))} set={(v) => setF({ ...f, notice: Number(v) })} /></Field>
      <Field label="Between calls" group><Select label="Between calls" value={String(f.gap)} items={[0, 15, 30, 60].map((m) => ({ v: String(m), label: m ? `${m} minutes free` : 'Nothing' }))} set={(v) => setF({ ...f, gap: Number(v) })} /></Field>
      <Field label="Meeting link" hint={data.meet === 'connected' ? 'Google makes a new Meet link for every call.' : 'Goes into every booked call, such as your own Google Meet room. Empty: paste one into the call later, or call their phone.'} wide><input value={f.link} onChange={(e) => setF({ ...f, link: e.target.value })} inputMode="url" placeholder="https://meet.google.com/abc-defg-hij" autoComplete="off" /></Field>
      <footer><i /><button type="button" className="btn" onClick={() => setF(null)}>Cancel</button><button className="go" disabled={busy}>Save</button></footer>
    </form></Sheet>}</>;
}

/* ---------- The week ---------- */
/** Marks the week as looked at, once the week view has been open for a moment. */
export function useLooked(on: boolean) {
  const { data } = useData<Booking>('admin/booking');
  useEffect(() => {
    if (!on || !data?.week.due) return;
    const t = setTimeout(() => { api('admin/booking/looked', {}).then(refresh, () => {}); }, 2500);
    return () => clearTimeout(t);
  }, [on, data?.week.due]);
  return data;
}
/** On Today, gently, until the week has been looked at. */
export function WeekNudge() {
  const { data } = useData<Booking>('admin/booking', 300_000);
  if (!data?.week.due || !data.hours.on) return null;
  return <p className="quiet-line weeknudge"><Icon n="calendar" s={18} /><span>Fill in the next {AHEAD_DAYS} days: add work and personal times, so nobody books them. <a className="txt" href="#calendar/week">Open the week</a></span></p>;
}
/** In the calendar's head while the week waits. */
export function WeekBanner({ week }: { week: boolean }) {
  const data = useLooked(week);
  if (!data?.week.due || !data.hours.on) return null;
  return <p className="weekbanner" role="status">Add your work and personal times for the next {AHEAD_DAYS} days, so nobody books them. <button className="txt" onClick={() => openBusy({ day: addDays(today(), 1) })}>Add a busy time</button></p>;
}
