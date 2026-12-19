import { useEffect, useRef, useState } from 'react';
import type { Clash } from './api';
import { money } from './api';
import { change, note } from './store';
import { shortDay } from './time';
import { closed } from './wipe';
import { same } from '../shared/same';

/**
 * Two tabs, or a phone and a computer. The server only saves over what this page showed (server/clash.ts). When the same thing was changed elsewhere meanwhile, it says so,
 * nothing is saved, what Alex typed stays where it is, and Alex decides.
 */
const NAMES: Record<string, string> = {
  title: 'the title', name: 'the name', intro: 'the opening', items: 'the parts', needs: 'what you need from them', steps: 'the steps', without: 'what is not included', after: 'after launch', one_time: 'the price', monthly: 'the monthly price', deposit: 'what they pay to start', credit_line: 'the gerz.dev line', line_free: 'the gerz.dev line', weeks: 'the weeks', valid_until: 'the last day to accept',
  note: 'the note', private_note: 'the note', app_name: "the app's name", summary: 'the description', email: 'the email address', phone: 'the phone number', company: 'the company', label: 'what it is for', amount: 'the amount', due_on: 'the date it is due', paid_on: 'the day it was paid', method: 'how it was paid', start_on: 'the start', live_on: 'the day it went live', starts_at: 'the time', ends_at: 'the end', url: 'the link', care: 'the care plan', days: 'the days', week: 'the times on weekdays', weekend: 'the times on weekends', visible: 'what they see', status: 'its state', taxed: 'the sales tax',
};
const DOLLARS = /^(one_time|monthly|deposit|amount)$/, DAY = /^\d{4}-\d\d-\d\d$/;
/** Short things with how they are now, so nobody has to look for them. */
export const changedTo = ({ now, fields }: Clash) => {
  const l = [...new Set(fields.map((k) => { const v = now[k], is = DOLLARS.test(k) ? money(Number(v)) : typeof v === 'string' && DAY.test(v) ? shortDay(v) : typeof v === 'string' && v && v.length < 60 && !/\n|^\d{4}-/.test(v) ? `“${v}”` : ''; return `${NAMES[k] ?? 'something'}${is && ` (now ${is})`}`; }))];
  return l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0] ?? 'something';
};

/** For a form with Save: the first Save says what is different, the second one means it. */
export function Newer({ clash }: { clash: Clash | null }) {
  const el = useRef<HTMLParagraphElement>(null); useEffect(() => { el.current?.scrollIntoView({ block: 'center' }); }, [clash]);
  return clash && <p className="warn wide" role="alert" ref={el}>Nothing was saved. In another tab or on another device you changed {changedTo(clash)}. What you typed is still here: save again to keep yours, or close this to keep the other.</p>;
}
/** What Alex was told about. The form still shows the older values of everything else, so those must go on counting as not changed here, or a second Save would bring them back without a word. */
export const told = (c: Clash) => Object.fromEntries(c.fields.map((k) => [k, c.now[k]]));
/** The connection broke before the answer came, but the server had saved it. Then the "other" change is the one from here. */
export const fromHere = (c: Clash, sent: Record<string, unknown> | null) => !!sent && c.fields.every((k) => k in sent && same(c.now[k], sent[k]));
/** Nobody knows whether this arrived. */
export const maybe = (e: unknown) => { const s = (e as { status?: number }).status ?? 0; return !s || s >= 500; };
export function useEdit<T extends { id: number }>(kind: string, thing: T | undefined) {
  const base = useRef(thing), [clash, setClash] = useState<Clash | null>(null);
  const save = (fields: Partial<T>, said?: string) => change(kind, base.current!, fields, said, (c) => { base.current = { ...base.current!, ...told(c) }; setClash(c); });
  return { save, newer: <Newer clash={clash} /> };
}
/** For what saves itself: it waits until Alex chose. */
export function Choose({ clash, keep, take, children, mine = 'Keep mine' }: { clash: Clash; keep: () => void; take: () => void; children?: string; mine?: string }) {
  // Alex may be typing far below it. The page doesn't jump then, but says so at the bottom.
  const el = useRef<HTMLDivElement>(null); useEffect(() => { const r = el.current!.getBoundingClientRect(); if (r.bottom < 60 || r.top > innerHeight - 60) note('Not saved yet: this was changed somewhere else meanwhile. Choose above which one to keep', { bad: true }); }, []);
  return <div className="second" role="alert" ref={el}><div><h2>Changed somewhere else meanwhile</h2><p>{children ?? `In another tab or on another device you changed ${changedTo(clash)}.`} What you typed here is kept, but not saved yet.</p></div><div className="actions"><button type="button" className="btn" onClick={take}>Take the newer one</button><button type="button" className="go" onClick={keep}>{mine}</button></div></div>;
}

/* What the server didn't take stays on this device until it is settled, so a closed tab loses nothing. */
const KEY = 'gerz.typed.';
export const typed = {
  get: <T,>(key: string): T | null => { try { return JSON.parse(localStorage.getItem(KEY + key) ?? 'null'); } catch { return null; } },
  set: (key: string, v: unknown) => { try { if (v && closed()) return; if (v) localStorage.setItem(KEY + key, JSON.stringify(v)); else localStorage.removeItem(KEY + key); } catch { /* private mode: it is still on the page */ } },
};
