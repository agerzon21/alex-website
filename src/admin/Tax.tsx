import { useState } from 'react';
import type { PersonPage } from '../shared/platform';
import type { TaxSetting } from '../shared/tax';
import { first } from './Add';
import { api } from './api';
import { change, note, oops, refresh, useData } from './store';
import { addDays, monthName } from './time';
import { Block, Field, Select, Switch } from './ui';

const month = (day: string) => monthName(day).split(' ')[0], usd = (c: number) => (c / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
/** One switch for the whole business. Only what is sent or written down from then on gets the tax. */
export function Tax() {
  const { data: d } = useData<{ tax: TaxSetting; quarters: { from: string; until: string; cents: number; /** Of `cents`: from test clients (people.is_test), and their names. An older server sends neither. */ test?: number; who?: string[] }[] }>('admin/tax'), [f, setF] = useState<(Omit<TaxSetting, 'rate'> & { rate: string }) | null>(null), [busy, setBusy] = useState(false);
  if (!d) return null;
  const t = d.tax, some = d.quarters.some((x) => x.cents), open = () => setF({ ...t, rate: String(t.rate) });
  const save = async (on: boolean) => { setBusy(true); try { await api('admin/tax', on ? { ...f, on, rate: f!.rate.replace(',', '.').replace('%', '') } : { on }); note(on ? (t.on ? 'Saved' : 'New proposals have sales tax from now on') : 'Sales tax is off. What has it already keeps it'); setF(null); refresh(); } catch (e) { oops(e); } setBusy(false); };
  const what = [t.sites && 'websites', t.apps && 'apps', t.care && 'monthly care'].filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' and $1');
  return <Block title="Sales tax" act={f ? <button className="txt" onClick={() => setF(null)}>Close</button> : <button className="txt" onClick={open}>{t.on ? 'Change' : 'Set it up'}</button>}>
    {!f && <p>{t.on ? <>On. <b>{t.rate}%</b> comes on top of {what}. For a client in another place, or one who pays none, change it on their page.</> : 'Off. What you send or write down has no tax on it.'}</p>}
    {f && <form className="form" onSubmit={(e) => { e.preventDefault(); save(true); }}>
      <Field label="Rate, in percent" hint="Pennsylvania: 6"><input value={f.rate} inputMode="decimal" required onChange={(e) => setF({ ...f, rate: e.target.value })} /></Field>
      <div className="f wide"><span>Charge it on</span>{([['sites', 'Websites, and changes to them'], ['apps', "Apps (custom software isn't taxed in Pennsylvania)"], ['care', 'Monthly care']] as const).map(([k, l]) => <Switch key={k} on={f[k]} set={(v) => setF({ ...f, [k]: v })}>{l}</Switch>)}</div>
      <p className="soft wide">{t.on ? '' : 'Turn it on only once you have your sales tax license. '}What was sent, accepted or started before keeps its numbers. To change a proposal that is out already, press “Change it” there and send it again.</p>
      <div className="actions wide"><button className="go" disabled={busy}>{t.on ? 'Save' : 'Turn it on'}</button>{t.on && <button type="button" className="btn" disabled={busy} onClick={() => save(false)}>Turn it off</button>}</div>
    </form>}
    {some && <><ul className="rowlist" style={{ marginTop: 14 }}>{d.quarters.map((q) => <li key={q.from}><div><span><b>{month(q.from)} to {month(addDays(q.until, -1))}</b><small>{q === d.quarters[0] ? 'This quarter so far' : 'Last quarter'}</small>{!!q.test && <small className="late">{usd(q.test)} of it from a test client ({q.who?.join(', ')}). Refund that payment in Stripe if it was a test; then it comes off.</small>}</span><em>{usd(q.cents)}</em></div></li>)}</ul><p className="soft">Collected for the state. It isn't yours, so it counts in no other sum here.</p></>}
  </Block>;
}

const NAMES: Record<string, string> = { 7: 'Allegheny County, 7%', 8: 'Philadelphia, 8%', 0: 'None' }, WHY = ['Not in Pennsylvania', 'Exempt, and I have their certificate'];
/** Where one client differs. Only there while sales tax is on. */
export function ClientTax({ d }: { d: PersonPage }) {
  const p = d.person, [why, setWhy] = useState<string | null>(null);
  if (!d.tax) return null;
  const now = p.tax_rate === null ? '' : String(p.tax_rate), usual = `The usual, ${d.tax.rate}%`, items = ['', ...new Set([...(d.tax.rate === 6 ? ['7', '8'] : []), ...(now && now !== '0' ? [now] : []), '0'])];
  const set = (tax_rate: number | null, tax_why = '') => change('people', p, { tax_rate, tax_why }, tax_rate === 0 ? `${first(p)} pays no sales tax` : 'Saved').then((ok) => ok && setWhy(null));
  const keeps = d.proposals.some((x) => x.status === 'sent') ? 'The proposal they have keeps its numbers until you change it and send it again.' : now === '0' && d.payments.some((x) => !x.paid_on && x.tax) && 'Open payments still have the tax. Take it off each one, in the project.';
  return <Block title="Sales tax"><Select label="Sales tax" value={why === null ? now : '0'} items={items.map((v) => ({ v, label: v ? NAMES[v] ?? `${v}%` : usual }))} set={(v) => (v === '0' ? setWhy(p.tax_why) : set(v ? Number(v) : null))} />
    {why !== null ? <form className="form" style={{ marginTop: 14 }} onSubmit={(e) => { e.preventDefault(); set(0, why.trim()); }}>
      <Field label="Why none?" hint="The state can ask." wide><input value={why} autoFocus required maxLength={200} onChange={(e) => setWhy(e.target.value)} /></Field>
      <div className="usual wide" style={{ marginTop: 0 }} role="group" aria-label="Usual reasons">{WHY.map((x) => <button key={x} type="button" onClick={() => setWhy(x)}>{x}</button>)}</div>
      <div className="actions wide"><button className="btn solid" disabled={!why.trim()}>Save</button><button type="button" className="btn" onClick={() => setWhy(null)}>Cancel</button></div></form>
      : <>{now === '0' && <p className="soft" style={{ marginTop: 10 }}>{p.tax_why}</p>}{keeps && <p className="soft" style={{ marginTop: 10 }}>{keeps}</p>}</>}
  </Block>;
}
