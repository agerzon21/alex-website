import { useState } from 'react';
import { WAY_NAMES, waysNamed, type Ways as Handles } from '../shared/pay';
import { api } from './api';
import { note, oops, refresh, useData } from './store';
import { Block, Field } from './ui';

/** The other ways to pay that are set up, by name, as clients read them: "Zelle or Venmo", or '' when there is none. */
export const useOthers = () => waysNamed(useData<{ ways: Handles }>('admin/ways').data?.ways);

/** Where clients can send money besides the card. Every client's Payments page shows them once they have a project, and the assistants know them. */
export function Ways() {
  const { data: d } = useData<{ ways: Handles }>('admin/ways'), [f, setF] = useState<Handles | null>(null), [busy, setBusy] = useState(false);
  if (!d) return null;
  const w = d.ways, save = async () => { setBusy(true); try { await api('admin/ways', f); note('Saved. Clients see it on their Payments page'); setF(null); refresh(); } catch (e) { oops(e); } setBusy(false); };
  return <Block title="Other ways to pay" act={f ? <button className="txt" onClick={() => setF(null)}>Close</button> : <button className="txt" onClick={() => setF(w)}>Change</button>}>
    {!f && <><ul className="rowlist">{WAY_NAMES.map(([k, name]) => <li key={k}><div><span><b>{name}</b><small>{w[k] || 'Not set up. Clients never see it named.'}</small></span></div></li>)}</ul><p className="soft" style={{ marginTop: 10 }}>Clients with a project see the ones set up under Payments. With two prices, these pay the lower one. With none set up, clients see only the card price.</p></>}
    {f && <form className="form" onSubmit={(e) => { e.preventDefault(); save(); }}>
      {WAY_NAMES.map(([k, name]) => <Field key={k} label={name} hint={k === 'zelle' ? 'Empty until the business account has it' : 'Empty takes it away everywhere'} wide><input value={f[k]} maxLength={60} autoComplete="off" onChange={(e) => setF({ ...f, [k]: e.target.value })} placeholder={k === 'zelle' ? 'Phone number or email' : k === 'venmo' ? '@name' : '$name'} /></Field>)}
      <div className="actions wide"><button className="go" disabled={busy}>Save</button></div>
    </form>}
  </Block>;
}
