import { useState } from 'react';
import { careDraft, notReady, plainCare } from '../shared/careterms';
import type { Agreement as Text, CareConsent } from '../shared/platform';
import { api, money, type ApiError } from './api';
import { note, oops, refresh, useData } from './store';
import { dayOf, longDay } from './time';
import { Area, Block } from './ui';

/**
 * The Care terms (server/careterms.ts), beside the agreement under Money: published and kept like it. "Start from the draft" fills in the text with Alex's answers
 * (src/shared/careterms.ts CARE_DECISIONS); publishing refuses any "[Alex decides" left in it.
 */
export function CareTermsBlock() {
  const { data: d } = useData<{ terms: Text | null }>('admin/care-terms'), [text, setText] = useState<string | null>(null), [busy, setBusy] = useState(false), [sure, setSure] = useState(false), [from, setFrom] = useState<Text | null>(null);
  if (!d) return null;
  const now = d.terms, newer = text !== null && now && now.id !== (from?.id ?? 0) ? now : null, begin = () => { setText(now?.text ?? careDraft()); setFrom(now); }, changed = text !== null && text.trim() !== (now?.text ?? ''), open = text === null ? '' : notReady(text);
  const publish = async () => { setBusy(true); try { const r = await api<{ terms: Text }>('admin/care-terms', { text, from: from?.id ?? 0 }); note(`Care terms version ${r.terms.id} are published`); setText(null); refresh(); } catch (e) { if ((e as ApiError).clash) refresh(); else oops(e); } setSure(false); setBusy(false); };
  return <Block title="Care terms" id="care-terms" act={text === null ? <button className="txt" onClick={begin}>{now ? 'Read or change' : 'Add the text'}</button> : <button className="txt" onClick={() => { setText(null); setSure(false); }}>Close</button>}>
    <p>{now ? <>Clients tick a box under <b>version {now.id}</b> from {longDay(dayOf(now.created_at))} when care starts, and when they accept a proposal with care. Earlier yeses keep the words they saw.</> : 'None yet, so care starts without a box to tick. "Add the text" starts from the draft with your answers.'}</p>
    {newer && <div className="second" role="alert"><div><h2>Version {newer.id} is newer than this text</h2><p>It was published from another tab or device.</p></div><div className="actions"><button className="btn" onClick={() => { const own = text; begin(); setSure(false); note(`This is version ${newer.id}`, { undo: () => setText(own) }); }}>Show version {newer.id}</button><button className="go" onClick={() => { setFrom(now); setSure(false); }}>Keep mine</button></div></div>}
    {text !== null && <><p className="soft">{'{{monthly_price}}'}, {'{{size}}'}, {'{{email}}'} and the others are filled in for each client. {now && <button className="txt" onClick={() => { setText(careDraft()); setSure(false); }}>Start from the draft</button>}</p>
      <Area value={text} min={10} onChange={(e) => { setText(e.target.value); setSure(false); }} aria-label="Text of the Care terms" />
      {open && <p className="notready" role="status">Not ready yet: {open}.</p>}
      <div className="actions">{newer ? null : sure ? <><button className="go" disabled={busy} onClick={publish}>{busy ? 'Publishing…' : 'Publish it'}</button><button className="btn" onClick={() => setSure(false)}>Not yet</button><span className="soft">From then on care starts under this text.</span></> : <button className="btn solid" disabled={!changed || !!open} onClick={() => setSure(true)}>Publish as version {(now?.id ?? 0) + 1}</button>}</div></>}
  </Block>;
}

const when = (iso: string) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' });
/** On a client's page: every yes to the Care terms, with the exact words they saw. Nothing while there is none. */
export function CareConsents({ list }: { list?: CareConsent[] }) {
  if (!list?.length) return null;
  return <Block title="Care terms" count={list.length} className="consents"><ul className="rowlist yeses">{list.map((c) => <li key={c.id}><details><summary><span><b>Version {c.terms_id}, {c.via === 'proposal' ? `with proposal G-${100 + (c.proposal_id ?? 0)}` : 'starting care'}{c.project && ` for ${c.project}`}</b><small>{when(c.at)} New York · {money(c.plan.monthly)}{c.plan.tax ? ` + ${money(c.plan.tax)} tax` : ''} a month · {c.email}{c.name && ` · signed "${c.name}"`}</small></span></summary>
    <p className="soft">They ticked: “{c.box}”</p><div className="yestext">{plainCare(c.text)}</div></details></li>)}</ul></Block>;
}
