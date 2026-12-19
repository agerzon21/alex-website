import { useState } from 'react';
import { LATER_FROM, LATER_NAMES, OTHER_WAYS, WAY_NAMES, waysNamed, type Later as Lenders, type Ways as Handles } from '../shared/pay';
import { api } from './api';
import { note, oops, refresh, useData } from './store';
import { Block, Field, Switch } from './ui';

/** The other ways to pay that are set up, by name, as clients read them: "Zelle or Venmo", or '' when there is none. */
export const useOthers = () => waysNamed(useData<{ ways: Handles }>('admin/ways').data?.ways);

/** Where clients can send money besides the card. Every client's Payments page shows them once they have a project, and the assistants know them. */
export function Ways() {
  const { data: d } = useData<{ ways: Handles }>('admin/ways'), [f, setF] = useState<Handles | null>(null), [busy, setBusy] = useState(false);
  if (!d) return null;
  const w = d.ways, any = WAY_NAMES.some(([k]) => !!w[k]), save = async () => { setBusy(true); try { await api('admin/ways', f); note('Saved. Clients see it on their Payments page'); setF(null); refresh(); } catch (e) { oops(e); } setBusy(false); };
  return <Block title="Other ways to pay" act={f ? <button className="txt" onClick={() => setF(null)}>Close</button> : <button className="txt" onClick={() => setF(w)}>Change</button>}>
    {!f && <><ul className="rowlist">{WAY_NAMES.map(([k, name]) => <li key={k}><div><span><b>{name}</b><small>{w[k] || (any ? 'Not set up. Clients don’t see it named.' : 'Not set up yet.')}</small></span></div></li>)}</ul><p className="soft" style={{ marginTop: 10 }}>Clients with a project see the ones set up under Payments. With two prices, these pay the lower one. {any ? 'Only the ones set up are named to clients.' : <>With none set up, proposals, emails and their page still name “{OTHER_WAYS}” beside the card price, with no handle to send it to.</>}</p></>}
    {f && <form className="form" onSubmit={(e) => { e.preventDefault(); save(); }}>
      {WAY_NAMES.map(([k, name]) => <Field key={k} label={name} hint={k === 'zelle' ? 'Empty until the business account has it' : 'Empty takes it away everywhere'} wide><input value={f[k]} maxLength={60} autoComplete="off" onChange={(e) => setF({ ...f, [k]: e.target.value })} placeholder={k === 'zelle' ? 'Phone number or email' : k === 'venmo' ? '@name' : '$name'} /></Field>)}
      <div className="actions wide"><button className="go" disabled={busy}>Save</button></div>
    </form>}
  </Block>;
}

/**
 * Pay over time on Stripe's page (src/shared/pay.ts `Later`): Affirm or Klarna lend, and we get the whole amount at once. Off until Alex switches it on here,
 * and it only works once Stripe has it switched on too: until then Stripe's page simply leaves it out. One switch per lender, because Stripe may allow one and not the other.
 */
export function Later() {
  const { data: d } = useData<{ ways: Handles; later?: Lenders }>('admin/ways'), [busy, setBusy] = useState(false);
  if (!d?.later) return null;
  const l = d.later, set = async (k: keyof Lenders, on: boolean) => { setBusy(true); try { await api('admin/ways', { later: { [k]: on } }); note(on ? `${LATER_NAMES.find(([x]) => x === k)![1]} is on for single payments from $${LATER_FROM / 100}` : 'Off. Clients pay by card'); refresh(); } catch (e) { oops(e); } setBusy(false); };
  return <Block title="Pay over time (Affirm, Klarna)">
    <div className="form" aria-busy={busy || undefined}>{LATER_NAMES.map(([k, name]) => <div key={k} className="f wide"><Switch on={l[k]} set={(on) => !busy && set(k, on)}>{name}</Switch></div>)}</div>
    <p className="soft" style={{ marginTop: 10 }}>Needs switching on in Stripe first, under Settings, Payment methods. Affirm likely refuses this kind of business, so switch it on here only once Stripe shows it approved. Then clients can choose it on Stripe's page for a single payment from ${LATER_FROM / 100}, never for care, and never a client with a company: both lenders are for consumers only. They pay the card price, and the lender pays us all of it at once.</p>
    <p className="soft" style={{ marginTop: 10 }}><b>Not offered while a lower price stands beside the card price.</b> Proposals always show two prices: the agreed price, paid by Zelle, Venmo or Cash App, and the card price beside it, which covers Stripe's fee. Affirm and Klarna don't allow a cheaper price elsewhere, so a payment with two prices never offers pay over time; only one with a single price can.</p>
  </Block>;
}
