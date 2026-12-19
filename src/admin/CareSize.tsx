import { useEffect, useState, type FormEvent } from 'react';
import { baseOf, BY_POINTS, CARE_SIZES, chartMonthly, itemPrice, perMonth, RUBRIC, SERVICES, sizeLine, sizeOf, SIZES } from '../shared/careplan';
import { charged } from '../shared/careflow';
import type { CareItem, CareSize, ProjectPage } from '../shared/platform';
import { NO_CREDIT } from '../site/pricing';
import { money } from './api';
import { change, create, note, remove } from './store';
import { Block, Dollars, Field, Icon, Menu, Pop, Seg, Sheet, Switch, usePop } from './ui';
import './careplan.css';

/** The chart and the rubric, behind the "i" beside the size. On a phone it comes up from the bottom. */
export function SizeHelp({ now }: { now?: string | null }) {
  const pop = usePop();
  return <>
    <button type="button" ref={pop.at} className="ico sizeinfo" aria-label="How the size is set" aria-expanded={pop.open} onClick={pop.toggle}><span aria-hidden>i</span></button>
    {pop.open && <Pop pop={pop} label="How the size is set" className="sizehelp" right>
      <div className="sizehelpin">
        <h3>The size, by points</h3>
        <p className="soft">Add the points of everything the project has. The size sets the chart price; you can still give them their own price.</p>
        <table className="rubric"><tbody>{RUBRIC.map(([what, n]) => <tr key={what}><td>{what}</td><td>{n}</td></tr>)}</tbody></table>
        <p className="bypoints">{BY_POINTS.map(([pts, s]) => <span key={s}><b>{s}</b> {pts}</span>)}</p>
        <h3>The chart</h3>
        <ul className="chart">{CARE_SIZES.map((x) => <li key={x.size} className={x.size === now ? 'me' : ''}><b>{x.size}</b><span>{x.typical}<small>{x.minutes} min of changes a month</small></span><em>{money(x.month)}</em></li>)}</ul>
      </div>
    </Pop>}
  </>;
}

/** Five sizes with their chart price, and the "i". `value` empty: none picked yet. */
export function SizePicker({ value, set, clear }: { value: CareSize | null | undefined; set: (s: CareSize) => void; clear?: () => void }) {
  return <div className="sizepick">
    <Seg className="full sizes" label="Care size" value={(value ?? '') as CareSize} items={SIZES.map((s) => [s, <span key={s} className="szb"><b>{s}</b><small>{money(sizeOf(s)!.month)}</small></span>] as const)} set={set} />
    <SizeHelp now={value} />
    {value && clear && <button type="button" className="txt sizeclear" onClick={clear}>No size</button>}
  </div>;
}

/** Whether their care includes the $10 for leaving out the gerz.dev line: what the last accepted proposal said (stripe.ts `plansOf`). */
const bareOf = (d: ProjectPage) => { const o = d.proposals.filter((x) => x.status === 'accepted' && x.project_id === d.project.id).sort((a, b) => (b.answered_at ?? '').localeCompare(a.answered_at ?? ''))[0]; return !!o && !o.credit_line && !o.line_free && o.monthly >= NO_CREDIT; };

/**
 * The project's care plan: its size, their own price, and the services they pay directly, which their page lists under "Your care plan".
 * A plan that already runs keeps its price: picking a size only notes it (CARE-PLAN.md, "How existing clients move").
 */
export function CarePlanBox({ d, name }: { d: ProjectPage; name: string }) {
  const p = d.project, bare = bareOf(d), line = bare ? NO_CREDIT : 0, running = !!d.plan && ['active', 'late', 'ending', 'hand'].includes(d.plan.state), items = d.care_items ?? [];
  // A price the client accepted with a proposal is theirs too, like a running plan's: a size only notes it. Alex changes "Your price" on purpose.
  const agreed = p.monthly > 0 && d.proposals.some((x) => x.status === 'accepted' && x.project_id === p.id && x.monthly > 0), keep = running || agreed;
  const [price, setPrice] = useState(p.monthly), [edit, setEdit] = useState<CareItem | Omit<CareItem, 'id' | 'project_id' | 'sort'> | null>(null);
  useEffect(() => setPrice(p.monthly), [p.monthly]);
  const pick = (s: CareSize) => change('projects', p, keep ? { care_size: s } : { care_size: s, monthly: chartMonthly(s, bare) }, keep ? `Size ${s} noted. ${running ? 'Their running plan' : 'The price they accepted'} stays ${money(running ? d.plan!.amount : p.monthly)} a month` : `Size ${s}: ${money(chartMonthly(s, bare))} a month`);
  const save = () => { if (price !== p.monthly) change('projects', p, { monthly: price }, price ? `Their price is ${money(price)} a month` : 'No care price now'); };
  // What was agreed about care (careflow.ts). Only a proposal from before December 19, 2026 left the choice for after launch.
  const careSaid = p.care_plan === 'none' ? 'No care, as agreed in the proposal.' : charged(p.care_plan) ? `${p.care_plan === 'year' ? 'Yearly' : 'Monthly'} care, as agreed in the proposal.` : d.proposals.some((x) => x.status === 'accepted' && x.project_id === p.id) ? `${name} chooses care after launch.` : 'Care is set in the proposal.';
  const chart = sizeOf(p.care_size), base = baseOf(price, line), them = items.reduce((t, x) => t + perMonth(x), 0);
  return <Block title="Care plan" className="careplan" act={<Menu label="Add a service they pay" className="txt" items={[...SERVICES.map((x, i) => ({ v: String(i), label: `${x.name} · ${x.vendor}`, hint: itemPrice(x) })), { v: 'own', label: 'Another service' }]} choose={(v) => setEdit(v === 'own' ? { name: '', vendor: '', price: 0, every: 'month', needed: true, about: false, note: '' } : SERVICES[Number(v)])}>Add a service</Menu>}>
    <div className="f wide"><span>Size{chart && <small>{sizeLine(p.care_size, base)}{line ? ` · +${money(line)} without the gerz.dev line` : ''}</small>}</span><SizePicker value={p.care_size} set={pick} clear={() => change('projects', p, { care_size: null }, 'No size now')} /></div>
    <label className="f wide yourprice"><span>Your price, a month<small>{running ? `Their plan runs at ${money(d.plan!.amount)}. A new price starts on the next billing date.` : chart && price !== chartMonthly(chart.size, bare) ? `Not the chart: ${money(chartMonthly(chart.size, bare))}.` : careSaid}</small></span><Dollars label="Your price, a month" value={price} set={setPrice} onBlur={save} /></label>
    <h3 className="cphead">Paid by {name}, directly to the services</h3>
    {items.length ? <ul className="rowlist cpitems">{items.map((x) => <li key={x.id}><div><button type="button" className="rowtext" onClick={() => setEdit(x)}><span><b>{x.name}{x.vendor && ` · ${x.vendor}`}</b><small>{x.needed ? 'Needed' : 'Optional'}{x.note && `. ${x.note}`}</small></span><em>{itemPrice(x)}</em></button></div></li>)}</ul>
      : <p className="quiet-line">Hosting, the web address and the rest, at the vendor's price. {name} sees them line by line, marked “you pay them directly”.</p>}
    {items.length > 0 && <p className="soft cpsum">About {money(Math.round(them))} a month to the services{chart || price ? `, ${money(price)} to us` : ''}.</p>}
    {edit && <ItemForm item={edit} project={p.id} close={() => setEdit(null)} />}
  </Block>;
}

/** One service they pay directly. Dollars with cents, because vendors' prices have them. */
function ItemForm({ item, project, close }: { item: CareItem | Omit<CareItem, 'id' | 'project_id' | 'sort'>; project: number; close: () => void }) {
  const old = 'id' in item ? item : null, [f, setF] = useState({ name: item.name, vendor: item.vendor, price: item.price ? String(item.price) : '', every: item.every, needed: item.needed, about: item.about, note: item.note }), [busy, setBusy] = useState(false);
  const save = async (e: FormEvent) => {
    e.preventDefault(); const price = Number(f.price.replace(/[^\d.]/g, '')) || 0, b = { ...f, name: f.name.trim(), vendor: f.vendor.trim(), note: f.note.trim(), price };
    if (!b.name) { note('Say what the service is, such as Hosting.', { bad: true }); return; }
    setBusy(true); const r = old ? await change('plan_items', old, b, 'Saved') : await create('plan_items', { project_id: project, ...b }, `${b.name} is on their page`);
    if (r) close(); else setBusy(false);
  };
  return <Sheet title={old ? `${old.name}${old.vendor ? ` · ${old.vendor}` : ''}` : 'A service they pay directly'} close={close}><form className="form" onSubmit={save}>
    <Field label="What it is" hint="As the client says it: Hosting, Web address."><input value={f.name} maxLength={80} onChange={(e) => setF({ ...f, name: e.target.value })} required data-first /></Field>
    <Field label="Who bills it"><input value={f.vendor} maxLength={80} onChange={(e) => setF({ ...f, vendor: e.target.value })} placeholder="Vercel Pro" /></Field>
    <Field label="Their price" group><span className="dollars"><i aria-hidden>$</i><input inputMode="decimal" aria-label="Their price" value={f.price} placeholder="0" onChange={(e) => setF({ ...f, price: e.target.value.replace(/[^\d.]/g, '').slice(0, 10) })} /></span></Field>
    <Field label="Every" group><Seg className="full" label="Every" value={f.every} items={[['month', 'Month'], ['year', 'Year'], ['once', 'Once']]} set={(every) => setF({ ...f, every })} /></Field>
    <Field label="A few words for the client" wide><input value={f.note} maxLength={300} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="Keeps your site online. Billed to your card by Vercel." /></Field>
    <div className="f wide"><Switch on={f.needed} set={(needed) => setF({ ...f, needed })}><span className="two-line"><b>Needed to run the site</b><small>{f.needed ? 'On: marked “needed”.' : 'Off: marked “optional”, such as the AI assistant.'}</small></span></Switch>
      <Switch on={f.about} set={(about) => setF({ ...f, about })}><span className="two-line"><b>About this much</b><small>{f.about ? 'On: billed by use, so the page says “about”.' : 'Off: a fixed price.'}</small></span></Switch></div>
    <footer>{old && <button type="button" className="btn bad" onClick={() => { close(); remove('plan_items', old.id, `Removed: ${old.name}`); }}><Icon n="trash" s={18} />Remove</button>}<i /><button type="button" className="btn" onClick={close}>Cancel</button><button className="go" disabled={busy}>Save</button></footer>
  </form></Sheet>;
}
