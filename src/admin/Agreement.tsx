import { useState } from 'react';
import type { Agreement as Text } from '../shared/platform';
import { api, type ApiError } from './api';
import { note, oops, refresh, useData } from './store';
import { Tax } from './Tax';
import { CareTermsBlock } from './CareTerms';
import { Later, Ways } from './Ways';
import { dayOf, longDay } from './time';
import { Area, Block } from './ui';

const CARDS: Record<string, string> = {
  on: 'On. Clients pay by card on their page, or with a link you copy from a payment.', sandbox: "On, with a test key. Nobody's money moves.", off: "Not connected. Clients read that you will send them the details.", 'no-key': 'Not connected: STRIPE_SECRET_KEY is missing.', 'no-secret': "Not connected: STRIPE_WEBHOOK_SECRET is missing. Without it, nothing could be marked as paid.",
  'live-key-here': 'Off. There is a live key on this computer, and a live key only works on the real site.', 'test-key-there': 'Off. The real site has a test key. With it, pretend payments would count as real ones.', 'bad-key': 'Off. STRIPE_SECRET_KEY has to start with sk_ or rk_.',
};
/** Whether cards work, sales tax, and the agreement clients accept together with a proposal. */
export default function Papers() {
  const { data: d } = useData<{ agreement: Text | null; cards: string }>('admin/agreement'), [text, setText] = useState<string | null>(null), [busy, setBusy] = useState(false), [sure, setSure] = useState(false), [from, setFrom] = useState<Text | null>(null);
  if (!d) return null;
  // `from`: the version this text began as. A newer one, from another tab or device, is never replaced without a word.
  const now = d.agreement, newer = text !== null && now && now.id !== (from?.id ?? 0) ? now : null, begin = () => { setText(now?.text ?? ''); setFrom(now); }, changed = text !== null && text.trim() !== (now?.text ?? '');
  const publish = async () => { setBusy(true); try { const r = await api<{ agreement: Text }>('admin/agreement', { text, from: from?.id ?? 0 }); note(`Version ${r.agreement.id} is published`); setText(null); refresh(); } catch (e) { if ((e as ApiError).clash) refresh(); else oops(e); } setSure(false); setBusy(false); };
  return <div className="two"><div className="col"><Block title="Card payments"><p>{CARDS[d.cards]}</p></Block><Ways /><Later /><Tax /></div>
    <div className="col"><Block title="Agreement" act={text === null ? <button className="txt" onClick={begin}>{now ? 'Read or change' : 'Add the text'}</button> : <button className="txt" onClick={() => { setText(null); setSure(false); }}>Close</button>}>
      <p>{now ? <>Clients accept <b>version {now.id}</b> from {longDay(dayOf(now.created_at))} together with a proposal. Earlier versions stay readable for those who accepted them.</> : 'None yet, so clients only accept the proposal itself.'}</p>
      {newer && <div className="second" role="alert"><div><h2>Version {newer.id} is newer than this text</h2><p>It was published from another tab or device. {text!.trim() === (from?.text ?? '') ? 'You see the one before it.' : 'What you typed is still here.'}</p></div><div className="actions"><button className="btn" onClick={() => { const own = text; begin(); setSure(false); note(`This is version ${newer.id}`, { undo: () => setText(own) }); }}>Show version {newer.id}</button>{text!.trim() !== (from?.text ?? '') && <button className="go" onClick={() => { setFrom(now); setSure(false); }}>Keep mine</button>}</div></div>}
      {text !== null && <><Area value={text} min={10} onChange={(e) => { setText(e.target.value); setSure(false); }} aria-label="Text of the agreement" placeholder="Paste your agreement here, once a lawyer has read it." />
        <div className="actions">{newer ? null : sure ? <><button className="go" disabled={busy} onClick={publish}>{busy ? 'Publishing…' : 'Publish it'}</button><button className="btn" onClick={() => setSure(false)}>Not yet</button><span className="soft">From then on every new yes is to this text.</span></> : <button className="btn solid" disabled={!changed} onClick={() => setSure(true)}>Publish as version {(now?.id ?? 0) + 1}</button>}</div></>}
    </Block><CareTermsBlock /></div></div>;
}
