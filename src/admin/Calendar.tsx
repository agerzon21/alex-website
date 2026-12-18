import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent as Pointer } from 'react';
import type { CalEvent } from '../shared/platform';
import { openAdd } from './Add';
import { Agenda, byDay, hours, inOrder, key, lastDay, openEvent, startMin, tone } from './Dates';
import type { Talk } from '../shared/talk';
import { api, type ApiError, type Clash } from './api';
import { Newer, told } from './Newer';
import { BookLine, BusyHost, openBusy, WeekBanner } from './Busy';
import { change, note, oops, refresh, useData } from './store';
import { addDays, addMonths, between, clock, dayOf, local, longDay, moment, monthName, shortDay, today, weekday } from './time';
import { Block, Bones, Icon, PHONE, Pop, Seg, Sheet, TimeField, Trouble, useDrag, useMedia, usePop } from './ui';

type View = 'month' | 'week';
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const weekOf = (d: string) => addDays(d, -weekday(d));
/** The same time of day, on another day. */
const shifted = (e: CalEvent, by: number): Partial<CalEvent> => { const s = local(e.starts_at), n = e.ends_at ? local(e.ends_at) : null; return { starts_at: moment(addDays(dayOf(e.starts_at), by), e.all_day ? 0 : s.min), ends_at: n && moment(addDays(dayOf(e.ends_at!), by), e.all_day ? 0 : n.min) }; };

export default function Calendar({ open, week = false }: { open: number | null; /** From the Sunday push or Today: the coming days (#193). */ week?: boolean }) {
  const phone = useMedia(PHONE), wide = useMedia('(min-width:1700px)'), [day, setDay] = useState(today()), [view, setV] = useState<View>(() => { try { return localStorage.getItem('gerz.cal') === 'week' ? 'week' : 'month'; } catch { return 'month'; } });
  const setView = (v: View) => { setV(v); try { localStorage.setItem('gerz.cal', v); } catch { /* private mode */ } };
  const first = `${day.slice(0, 7)}-01`, start = !phone && view === 'week' ? weekOf(day) : weekOf(first), weeks = Math.ceil((weekday(first) + between(first, addMonths(first, 1))) / 7), count = !phone && view === 'week' ? 7 : weeks * 7;
  const { data, fail, again } = useData<{ events: CalEvent[] }>(`admin/events?from=${start}&to=${phone ? addDays(start, count + 31) : addDays(start, count - 1)}`), kept = useRef<CalEvent[]>([]), events = data?.events ?? kept.current;
  useEffect(() => { if (data) kept.current = data.events; }, [data]);
  const now = today(), soon = useData<{ events: CalEvent[] }>(wide || open ? `admin/events?from=${addDays(now, open ? -120 : 0)}&to=${addDays(now, open ? 400 : 45)}` : null).data?.events;
  // The Sunday push and Today lead to the week from today on.
  useEffect(() => { if (week) { setDay(today()); if (!phone) setV('week'); history.replaceState(null, '', '#calendar'); } }, [week]); // eslint-disable-line react-hooks/exhaustive-deps
  const done = useRef<number | null>(null);
  useEffect(() => { if (!open || !soon || done.current === open) return; done.current = open; const e = soon.find((x) => x.id === open && !x.from); history.replaceState(null, '', '#calendar'); if (e) { setDay(dayOf(e.starts_at)); openEvent(e); } else note('That event is gone.', { bad: true }); }, [open, soon]);
  const move = (n: number) => setDay(view === 'week' && !phone ? addDays(day, 7 * n) : addMonths(day, n));
  useEffect(() => { const keys = (e: KeyboardEvent) => { if (e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open],[popover]') || (e.target as HTMLElement).closest('input,textarea,[role=group]')) return; if (e.key === 'ArrowLeft') move(-1); else if (e.key === 'ArrowRight') move(1); else if (e.key === 't') setDay(today()); else return; e.preventDefault(); }; addEventListener('keydown', keys); return () => removeEventListener('keydown', keys); });
  if (fail && !data) return <Trouble text={fail} again={again} />;
  const title = phone || view === 'month' ? monthName(day, phone) : start.slice(0, 7) === addDays(start, 6).slice(0, 7) ? monthName(start) : `${shortDay(start)} – ${shortDay(addDays(start, 6))}`;
  const add = (d = day, min?: number, end?: number) => openAdd({ what: 'event', day: d, min, end });
  const head = <header className="head calhead"><div className="calnav"><h1 aria-live="polite">{title}</h1><button className="ico" aria-label={view === 'week' && !phone ? 'Week before' : 'Month before'} onClick={() => move(-1)}><Icon n="left" /></button><button className="ico" aria-label={view === 'week' && !phone ? 'Week after' : 'Month after'} onClick={() => move(1)}><Icon n="right" /></button><button className="btn" onClick={() => setDay(now)}>Today</button></div>{!phone && <Seg label="View" value={view} items={[['month', 'Month'], ['week', 'Week']]} set={setView} />}<button className="go" onClick={() => add(view === 'week' || phone || day.slice(0, 7) !== now.slice(0, 7) ? day : now)}><Icon n="plus" s={18} />New event</button><button className="btn" onClick={() => openBusy({ day: view === 'week' || phone || day.slice(0, 7) !== now.slice(0, 7) ? (day < now ? now : day) : now })}><Icon n="minus" s={18} />Busy time</button><Hours /><BookLine /><WeekBanner week={phone || view === 'week'} /><BusyHost /></header>;
  if (phone) return <main className="pg">{head}<Small day={day} start={start} weeks={weeks} events={events} set={setDay} />{data ? <List events={events} day={day} add={add} /> : <Bones n={4} h={56} />}</main>;
  return (
    <main className={`pg wide cal${wide ? ' beside' : ''}`}>{head}
      {view === 'month' ? <Month start={start} weeks={weeks} month={day.slice(0, 7)} events={events} add={add} busy={!data && !kept.current.length} /> : <Week start={start} events={events} add={add} />}
      {wide && <Block title="Coming up" className="calside">{soon ? (soon.length ? <Agenda events={soon} from={now} to={addDays(now, 45)} /> : <p className="quiet-line">Nothing planned. Click a day to add something.</p>) : <Bones n={6} h={48} />}</Block>}
    </main>
  );
}

function Chip({ e, drag }: { e: CalEvent; drag?: object }) {
  return <button className={`chip ${tone(e)}`} title={`${e.title}, ${hours(e)}${e.person ? `, ${e.person}` : ''}`} onClick={(x) => { x.stopPropagation(); openEvent(e); }} {...drag}>{!e.all_day && <time>{clock(local(e.starts_at).min).replace(' ', '').replace('m', '')}</time>}<span>{e.title}</span></button>;
}
function Month({ start, weeks, month, events, add, busy }: { start: string; weeks: number; month: string; events: CalEvent[]; add: (d: string) => void; busy: boolean }) {
  const box = useRef<HTMLDivElement>(null), [fits, setFits] = useState(3), days = useMemo(() => new Map(byDay(events, start, addDays(start, weeks * 7 - 1))), [events, start, weeks]), now = today();
  useLayoutEffect(() => { const b = box.current!, size = () => { const c = b.querySelector<HTMLElement>('.cell'); if (c) setFits(Math.max(1, Math.floor((c.clientHeight - 40) / 28))); }; size(); const r = new ResizeObserver(size); r.observe(b); return () => r.disconnect(); }, [weeks]);
  const drag = useDrag((id, to) => { const e = events.find((x) => x.id === id && !x.from), by = e ? between(dayOf(e.starts_at), to) : 0; if (e && by) change('events', e, shifted(e, by), `${e.title} moved to ${shortDay(to)}`); });
  return (
    <div className="month" ref={box} aria-busy={busy} style={{ '--weeks': weeks } as CSSProperties}>
      {DAYS.map((d) => <span key={d} className="dow">{d.slice(0, 3)}</span>)}
      {Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i)).map((d) => { const l = days.get(d) ?? [], n = l.length > fits ? fits - 1 : l.length; return (
        <div key={d} data-drop={d} className={`cell${d.slice(0, 7) !== month ? ' other' : ''}${d === now ? ' now' : ''}${d < now ? ' past' : ''}`} onClick={(e: MouseEvent) => { if (!(e.target as HTMLElement).closest('button,.pop')) add(d); }}>
          <button className="dayno" onClick={() => add(d)} aria-label={`Add on ${longDay(d)}`}>{Number(d.slice(8))}</button>
          {l.slice(0, n).map((e) => <Chip key={key(e)} e={e} drag={e.from ? undefined : drag(e.id)} />)}{l.length > n && <More day={d} list={l} n={l.length - n} />}
        </div>); })}
    </div>
  );
}
function More({ day, list, n }: { day: string; list: CalEvent[]; n: number }) {
  const pop = usePop();
  return <><button ref={pop.at} className="moreday" onClick={pop.toggle} aria-label={`${n} more on ${longDay(day)}`}>{n === list.length ? list.length : `${n} more`}</button>{pop.open && <Pop pop={pop} label={longDay(day)} className="daypop"><Agenda events={list} from={day} to={day} /></Pop>}</>;
}

const HOUR = 52, TOP = 0;
/** Puts events that happen at the same time next to each other. */
function lanes(list: CalEvent[]) {
  const at = list.map((e) => { const s = startMin(e), x = e.ends_at ? local(e.ends_at) : null, end = x ? (x.day > dayOf(e.starts_at) ? 1440 : x.min) : s + 30; return { e, s, end: Math.max(end, s + 25), lane: 0, of: 1 }; }).sort((a, b) => a.s - b.s || b.end - a.end);
  let group: typeof at = [], until = -1; const close = () => { const n = Math.max(0, ...group.map((g) => g.lane)) + 1; group.forEach((g) => { g.of = n; }); group = []; };
  for (const g of at) { if (g.s >= until) { close(); until = -1; } const used = new Set(group.filter((o) => o.end > g.s).map((o) => o.lane)); while (used.has(g.lane)) g.lane++; group.push(g); until = Math.max(until, g.end); } close();
  return at;
}
type Live = { id: number | null; day: number; s: number; end: number };
function Week({ start, events, add }: { start: string; events: CalEvent[]; add: (d: string, min?: number, end?: number) => void }) {
  const box = useRef<HTMLDivElement>(null), grid = useRef<HTMLDivElement>(null), [live, setLive] = useState<Live | null>(null), [tick, setTick] = useState(() => local(Date.now())), days = Array.from({ length: 7 }, (_, i) => addDays(start, i)), now = tick.day;
  useEffect(() => { box.current!.scrollTop = HOUR * 7.6; const t = setInterval(() => setTick(local(Date.now())), 60_000); return () => clearInterval(t); }, []);
  const span = byDay(events.filter((e) => e.all_day || lastDay(e) > dayOf(e.starts_at)), start, addDays(start, 6)), all = new Map(span), spot = (x: number, y: number) => { const r = grid.current!.getBoundingClientRect(); return { day: Math.max(0, Math.min(6, Math.floor(((x - r.left) / r.width) * 7))), min: ((y - r.top) / HOUR) * 60 }; }, snap = (m: number) => Math.round(m / 15) * 15;
  /** Press on an empty place and pull to choose a time; press on an event to move it, or on its lower edge to make it longer. */
  const press = (p: Pointer<HTMLElement>, e?: CalEvent, edge = false) => {
    if (p.button || p.pointerType === 'touch' || e?.from) return; const a = spot(p.clientX, p.clientY), s0 = e ? startMin(e) : Math.floor(a.min / 30) * 30, e0 = e?.ends_at ? local(e.ends_at).min : s0 + 30, d0 = e ? between(start, dayOf(e.starts_at)) : a.day; let l: Live | null = null; p.stopPropagation(); if (!e) p.preventDefault();
    const go = (m: PointerEvent) => { if (!l && Math.hypot(m.clientX - p.clientX, m.clientY - p.clientY) < 5) return; const b = spot(m.clientX, m.clientY), by = snap(b.min - a.min); l = !e ? { id: null, day: d0, s: Math.max(0, Math.min(s0, snap(b.min))), end: Math.min(1439, Math.max(s0 + 30, snap(b.min))) } : edge ? { id: e.id, day: d0, s: s0, end: Math.min(1439, Math.max(s0 + 15, e0 + by)) } : (() => { const s = Math.max(0, Math.min(1439 - (e0 - s0), s0 + by)); return { id: e.id, day: b.day, s, end: s + e0 - s0 }; })(); setLive(l); },
      end = (ok: boolean) => { removeEventListener('pointermove', go); removeEventListener('pointerup', up); removeEventListener('pointercancel', off); removeEventListener('keydown', esc, true); setLive(null);
        if (l) { const eat = (c: Event) => { c.preventDefault(); c.stopPropagation(); }; addEventListener('click', eat, { capture: true, once: true }); setTimeout(() => removeEventListener('click', eat, true), 0); }
        if (!ok) return; if (!e) { const t = l ?? { day: d0, s: s0, end: s0 + 30 }; add(days[t.day], t.s, t.end); } else if (l && (l.day !== d0 || l.s !== s0 || l.end !== e0)) change('events', e, { starts_at: moment(days[l.day], l.s), ends_at: moment(days[l.day], l.end) }, `${e.title}: ${longDay(days[l.day]).split(',')[0]}, ${clock(l.s)}`); },
      up = () => end(true), off = () => end(false), esc = (k: KeyboardEvent) => { if (k.key === 'Escape') { k.stopPropagation(); end(false); } };
    addEventListener('pointermove', go); addEventListener('pointerup', up); addEventListener('pointercancel', off); addEventListener('keydown', esc, true);
  };
  const place = (s: number, end: number, lane = 0, of = 1): CSSProperties => ({ top: TOP + (s / 60) * HOUR, height: Math.max(22, ((end - s) / 60) * HOUR - 2), left: `calc(${(lane / of) * 100}% + 2px)`, width: `calc(${100 / of}% - 6px)` });
  return (
    <div className="week"><div className="weekhead"><span />{days.map((d) => <div key={d} className={d === now ? 'now' : ''}><button onClick={() => add(d)} aria-label={`Add on ${longDay(d)}`}>{DAYS[weekday(d)].slice(0, 3)} <b>{Number(d.slice(8))}</b></button></div>)}<span>All day</span>{days.map((d) => <div key={d} className="allday">{(all.get(d) ?? []).map((e) => <Chip key={key(e)} e={e} />)}</div>)}</div>
      <div className="weekbox" ref={box} tabIndex={0} role="group" aria-label="Hours"><div className="hours" aria-hidden style={{ height: HOUR * 24 }}>{Array.from({ length: 23 }, (_, i) => <span key={i} style={{ top: (i + 1) * HOUR }}>{clock((i + 1) * 60)}</span>)}</div>
        <div className="weekgrid" ref={grid} style={{ height: HOUR * 24, backgroundSize: `100% ${HOUR}px` }}>{days.map((d, i) => <div key={d} className={`wday${d === now ? ' now' : ''}`} onPointerDown={(p) => press(p)} onClick={(c) => { if (!matchMedia('(pointer:fine)').matches && !(c.target as HTMLElement).closest('button')) { const s = Math.floor(spot(c.clientX, c.clientY).min / 30) * 30; add(d, s, s + 30); } }}>
          {lanes(events.filter((e) => !e.all_day && lastDay(e) === dayOf(e.starts_at) && dayOf(e.starts_at) === d).sort(inOrder)).map(({ e, s, end, lane, of }) => <button key={key(e)} className={`slot ${tone(e)}${live?.id === e.id ? ' moving' : ''}`} style={place(s, end, lane, of)} title={`${e.title}, ${hours(e)}`} onPointerDown={(p) => press(p, e)} onClick={() => openEvent(e)}><b>{e.title}</b>{(of === 1 ? end - s >= 40 : end - s >= 110) && <span>{hours(e)}</span>}{!e.from && <i onPointerDown={(p) => press(p, e, true)} aria-hidden />}</button>)}
          {live?.day === i && <div className="slot live" style={place(live.s, live.end)}><b>{events.find((e) => e.id === live.id)?.title ?? 'New event'}</b><span>{clock(live.s)}–{clock(live.end)}</span></div>}
          {d === now && <hr style={{ top: (tick.min / 60) * HOUR }} aria-hidden />}</div>)}</div></div></div>
  );
}

/** On a phone: the month as dots, and below it what happens from the chosen day on. */
function Small({ day, start, weeks, events, set }: { day: string; start: string; weeks: number; events: CalEvent[]; set: (d: string) => void }) {
  const days = new Map(byDay(events, start, addDays(start, weeks * 7 - 1))), now = today();
  return <div className="smallcal"><div className="minigrid">{DAYS.map((d) => <span key={d} aria-hidden>{d[0]}</span>)}{Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i)).map((d) => { const l = days.get(d) ?? []; return <button key={d} aria-pressed={d === day} aria-current={d === now ? 'date' : undefined} aria-label={`${longDay(d)}${l.length ? `, ${l.length} ${l.length === 1 ? 'event' : 'events'}` : ''}`} className={d.slice(0, 7) === day.slice(0, 7) ? '' : 'other'} onClick={() => set(d)}>{Number(d.slice(8))}<i aria-hidden>{l.slice(0, 3).map((e) => <i key={key(e)} className={tone(e)} />)}</i></button>; })}</div></div>;
}
function List({ events, day, add }: { events: CalEvent[]; day: string; add: (d: string) => void }) {
  const here = events.filter((e) => lastDay(e) >= day), same = here.some((e) => dayOf(e.starts_at) <= day);
  return <>{!same && <p className="quiet-line">Nothing on {longDay(day)}. <button className="txt" onClick={() => add(day)}>Add something</button></p>}{here.length > 0 && <h2 className="hush">Events</h2>}{here.length > 0 && <Agenda events={here} from={day} />}</>;
}

/** "6 to 8 pm" */
const span = ([a, z]: [number, number]) => `${clock(a).slice(-2) === clock(z).slice(-2) ? clock(a).slice(0, -3) : clock(a)} to ${clock(z)}`;
const WEEK = [1, 2, 3, 4, 5], ENDS = [6, 0];
/** When Alex can talk. "Suggest a call" and the assistant take their times from it, without what is in the calendar. */
function Hours() {
  const { data } = useData<Talk>('admin/talk'), [f, setF] = useState<Talk['hours'] | null>(null), [was, setWas] = useState<Talk['hours'] | null>(null), [clash, setClash] = useState<Clash | null>(null), [busy, setBusy] = useState(false), h = data?.hours;
  if (!h) return <p className="talkline" />;
  const some = (l: number[], all: string) => { const on = l.filter((d) => h.days[d]); return on.length === l.length ? all : on.map((d) => DAYS[d].slice(0, 3)).join(', '); };
  const parts = ([[WEEK, 'weekdays', h.week], [ENDS, 'weekends', h.weekend]] as const).flatMap(([l, all, t]) => { const days = some([...l], all); return days ? [`${days} ${span([...t])}`] : []; });
  const save = async () => { setBusy(true); try { await api('admin/talk', { ...f!, was }); note('Saved. Emails suggest these times from now on'); setF(null); refresh(); } catch (e) { const c = (e as ApiError).clash; if (c) { setClash(c); setWas({ ...was!, ...told(c) }); } else oops(e); } setBusy(false); };
  const line = (l: number[], k: 'week' | 'weekend', name: string) => f && <fieldset className="f wide talkdays"><legend>{name}</legend><div>{l.map((d) => <button key={d} type="button" aria-pressed={f.days[d]} aria-label={DAYS[d]} onClick={() => setF({ ...f, days: f.days.map((x, i) => (i === d ? !x : x)) })}>{DAYS[d].slice(0, 3)}</button>)}</div>
    <div className="times"><div><TimeField label={`${name}, from`} value={f[k][0]} set={(m) => setF({ ...f, [k]: [m, Math.max(f[k][1], Math.min(1439, m + 30))] })} /><TimeField label={`${name}, until`} value={f[k][1]} from={f[k][0]} set={(m) => setF({ ...f, [k]: [f[k][0], m] })} /></div></div></fieldset>;
  return <><p className="talkline">{parts.length ? <>You can talk {parts.join(', ')}.</> : 'No times for calls. Emails ask them for theirs.'} <button className="txt" onClick={() => { setF(h); setWas(h); setClash(null); }}>Change</button> <button className="txt" onClick={() => openAdd({ what: 'event', away: true })}>Add days off</button></p>
    {f && <Sheet title="When you can talk" close={() => setF(null)}><form className="form" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <p className="soft wide">“Suggest a call” and the assistant offer times from here, Eastern time, without what is in your calendar and the days you are away. You still confirm every call.</p>
      {line(WEEK, 'week', 'Weekdays')}{line(ENDS, 'weekend', 'Weekends')}<Newer clash={clash} />
      <footer><i /><button type="button" className="btn" onClick={() => setF(null)}>Cancel</button><button className="go" disabled={busy}>Save</button></footer>
    </form></Sheet>}</>;
}
