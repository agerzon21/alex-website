import { useState } from 'react';
import { shownPhone } from '../shared/typed';
import type { Person, PersonPage } from '../shared/platform';
import { first, openAdd } from './Add';
import { api } from './api';
import { note, oops, refresh } from './store';
import { dayOf, shortDay } from './time';
import { Block } from './ui';

/** Why nothing more goes to an address, and the ways out of it (server/reach.ts). */
export function Shut({ p, link = 'txt', done }: { p: Pick<Person, 'id' | 'name' | 'email' | 'phone' | 'mail_bad' | 'mail_bad_at'>; link?: string; done?: () => void }) {
  const [busy, setBusy] = useState(false), [no, setNo] = useState(''), spam = p.mail_bad === 'complained', day = p.mail_bad_at ? ` on ${shortDay(dayOf(p.mail_bad_at))}` : '';
  const again = async () => { setBusy(true); try { const r = await api(`admin/people/${p.id}/mail-again`, no ? { by_hand: true } : {}); setNo(r.refused ?? ''); if (!r.refused) note(`Emails go to ${p.email} again`), refresh(), done?.(); } catch (e) { oops(e); } setBusy(false); };
  return <>
    <p>{spam ? <>{first(p)} marked an email from you as spam{day}. Nothing more goes to <b>{p.email}</b>.</> : <>An email to <b>{p.email}</b> came back{day}. Nothing more goes there until the address is right.</>}{p.phone && <> You can call <a href={`tel:${p.phone}`}>{shownPhone(p.phone)}</a>.</>}</p>
    {no && <p role="alert">Resend refused to open this address again: "{no}" So it is still closed. Take it off the list yourself at <a href="https://resend.com/emails/suppressions" target="_blank" rel="noreferrer">resend.com</a>, then press the button.</p>}
    <div className="actions">{!spam && <button className={link === 'txt' ? 'btn solid' : link} onClick={() => openAdd({ what: 'client', person: { ...p, id: Number(p.id) } as Person })}>Correct the address</button>}<button className={link === 'txt' ? 'btn' : link} disabled={busy} onClick={again}>{no ? 'I took it off the list' : spam ? 'It was a mistake, send again' : 'It is right, try again'}</button></div>
  </>;
}
/** On a client's page, above everything else: emails that don't reach them. Nothing at all while they do. */
export function Unreached({ d }: { d: PersonPage }) {
  const p = d.person, gone = d.lost.filter((x) => x.state !== 'late'), late = d.lost.filter((x) => x.state === 'late');
  if (!p.mail_bad && !d.lost.length) return null;
  return <Block title={p.mail_bad ? (p.mail_bad === 'complained' ? 'They get no more emails' : "Emails don't reach them") : gone.length ? "An email didn't arrive" : 'An email is late'} className={p.mail_bad || gone.length ? 'asking unreached' : 'unreached'}>
    {p.mail_bad && <Shut p={p} />}
    {gone.length > 0 && <p>They never got {gone.map((x, i) => <span key={x.created_at}>{i > 0 && ', '}<b>{x.what}</b></span>)}. {p.mail_bad ? 'Send it again once the address is right.' : 'Send it again, or tell them another way.'}</p>}
    {late.length > 0 && <p>Still on its way: {late.map((x, i) => <span key={x.created_at}>{i > 0 && ', '}<b>{x.what}</b></span>)}. Their mail service hasn't taken it yet, so it is tried again by itself.</p>}
  </Block>;
}
