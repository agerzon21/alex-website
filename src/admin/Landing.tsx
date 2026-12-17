import { useEffect, useState, type FormEvent } from 'react';
import { api } from './api';
import { oops, patch, refresh, useData } from './store';
import { clock, local, shortDay } from './time';
import { Block, Seg } from './ui';

type Place = '' | 'inbox' | 'promotions' | 'spam' | 'none';
interface Mail { to: string; kind: 'confirmation' | 'code' | 'proposal'; place: Place; /** It couldn't even be sent. */ error?: string }
interface Test { at: string; mails: Mail[] }
const PATH = 'admin/landing', KIND = { confirmation: 'Answer to the form', code: 'Sign-in code', proposal: 'Proposal' }, PLACES = [['inbox', 'Inbox'], ['promotions', 'Promotions'], ['spam', 'Spam'], ['none', 'Not there']] as const, NAMES = ['Gmail', 'Outlook', 'iCloud'];
const service = (to: string) => { const d = to.split('@')[1] ?? ''; return /^(gmail|googlemail)\./.test(d) ? 'Gmail' : /^(outlook|hotmail|live|msn)\./.test(d) ? 'Outlook' : /^(icloud|me|mac)\./.test(d) ? 'iCloud' : d; };
const list = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
/** What the ticks mean, the worst first. */
function advice(all: Mail[]): string {
  const sent = all.filter((m) => !m.error), at = (p: Place) => sent.filter((m) => m.place === p), where = (l: Mail[]) => list([...new Set(l.map((m) => service(m.to)))]), left = at('').length, spam = at('spam'), none = at('none'), side = at('promotions');
  if (spam.length) return `${spam.length === 1 ? 'One email is' : `${spam.length} emails are`} in Spam at ${where(spam)}. Open ${spam.length === 1 ? 'it' : 'each one'} and press "Not spam", and tell clients to look in Spam too until a later test looks better.`;
  if (none.length) return `${none.length === 1 ? 'One email is' : `${none.length} emails are`} missing at ${where(none)}. Wait ten minutes, look again, and check that the address is spelled right.`;
  if (left === sent.length) return '';
  if (left) return `Good so far. ${left === 1 ? 'One is' : `${left} are`} left to look at.`;
  return side.length ? `Nothing is in Spam. ${side.length === 1 ? 'One is' : `${side.length} are`} under Promotions at ${where(side)}: that is fine, but if you drag ${side.length === 1 ? 'it' : 'them'} to the main inbox, later ones may follow.` : 'Everything is in the inbox. There is nothing to do.';
}
/** Three real emails to Alex's own mailboxes, and where they arrived (server/landing.ts). */
export function Landing() {
  const { data: d, fail } = useData<{ test: Test | null }>(PATH), [to, setTo] = useState(['', '', '']), [step, setStep] = useState<'' | 'write' | 'check' | 'send'>(''), t = d?.test, full = [...new Set(to.map((x) => x.trim().toLowerCase()).filter(Boolean))];
  useEffect(() => { if (t) setTo((o) => (o.some(Boolean) ? o : NAMES.map((_, i) => [...new Set(t.mails.map((m) => m.to))][i] ?? ''))); }, [t]);
  const send = async () => { setStep('send'); try { const r = await api(PATH, { to: full }); patch((x, p) => (p === PATH ? r : x)); setStep(''); } catch (e) { oops(e); setStep('write'); } };
  const tick = (n: number, place: Place) => { patch((x, p) => (p === PATH ? { test: { ...x.test, mails: x.test.mails.map((m: Mail, i: number) => (i === n ? { ...m, place } : m)) } } : x)); api(PATH, { at: t!.at, n, place }).catch((e) => { oops(e); refresh(); }); };
  const say = t ? advice(t.mails) : '', when = t && local(t.at);
  return <Block title="See where our emails land" className="landing" act={t && !step && <button className="txt" onClick={() => setStep('write')}>Test again</button>}>
    {!d ? <p className="quiet-line">{fail || 'Loading'}</p> : step === 'check' || step === 'send' ? <div className="landask" role="group" aria-label="Check before sending"><p>Send {full.length * 3} emails to <b>{list(full)}</b>? Use only mailboxes of your own.</p><div className="actions"><button className="btn" disabled={step === 'send'} onClick={() => setStep('write')}>Cancel</button><button className="btn solid" autoFocus disabled={step === 'send'} onClick={send}>{step === 'send' ? 'Sending…' : 'Send now'}</button></div></div>
      : !t || step === 'write' ? <form onSubmit={(e: FormEvent) => { e.preventDefault(); if (full.length) setStep('check'); }}><p className="quiet-line">Type up to three of your own addresses. Each one gets the emails your clients get: the answer to the form, a sign-in code and a proposal. They say that they are a test.</p>
        <div className="landto">{NAMES.map((n, i) => <input key={n} type="email" value={to[i]} onChange={(e) => setTo(to.map((x, k) => (k === i ? e.target.value : x)))} placeholder={`Your ${n} address`} aria-label={`Your ${n} address`} autoComplete="off" />)}</div>
        <div className="actions">{t && <button type="button" className="btn" onClick={() => setStep('')}>Cancel</button>}<button className="btn solid" disabled={!full.length}>Send</button></div></form>
        : <><p className="quiet-line">Sent {shortDay(when!.day)} at {clock(when!.min)}. Look into each mailbox and tap where the email is.</p>
          {say && <p className="landsay" role="status">{say}</p>}
          <div className="landed">{[...new Set(t.mails.map((m) => m.to))].map((x) => <div key={x}><h3>{x.split('@')[0]}<wbr />@{x.split('@')[1]}</h3><ul>{t.mails.map((m, n) => m.to === x && <li key={n}><span>{KIND[m.kind]}</span>{m.error ? <em>Not sent. {m.error}</em> : <Seg label={`${KIND[m.kind]} at ${x}`} value={m.place} items={PLACES as readonly (readonly [Place, string])[]} set={(p) => tick(n, p)} />}</li>)}</ul></div>)}</div></>}
  </Block>;
}
