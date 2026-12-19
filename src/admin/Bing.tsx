import { useState, type FormEvent } from 'react';
import { usd } from './advice';
import { api } from './api';
import { BING_SCRIPT } from './bing-script';
import { note, refresh, useData } from './store';
import { longDay, shortDay, since } from './time';
import { Block, Bones, Icon } from './ui';

/** server/bing.ts */
export interface Bing { seen: string | null; month: number; ever: number; first: string | null; camps: { campaign: string; status: string | null; state: string | null; budget: number | null; clicks: number; views: number; cents: number }[]; credit: Credit | null }
/** wait: it hasn't arrived yet (the ad budget on Costs says so), so nothing of it is used. */
interface Credit { cents: number; ends: string; used: number; over: number; left: number; done: boolean; days: number; wait?: boolean }
export const BING = 'admin/bing';
const num = (n: number) => n.toLocaleString('en-US'), many = (n: number, one: string, more = `${one}s`) => `${num(n)} ${n === 1 ? one : more}`;
const DELIVERY: Record<string, string> = { ELIGIBLE: 'Running', LIMITED_BY_BUDGET: 'Limited by its budget', CAMPAIGN_OUT_OF_BUDGET: 'Out of budget', CAMPAIGN_SUSPENDED: 'Suspended by Microsoft', CAMPAIGN_PAUSED: 'Paused', HOLD: 'On hold' };

/** "$420 of $1,500 free credit used, ends Jan 27". After that: used up, or ended. Also for the overview on Visitors and for Today. */
export function creditLine(c: Credit) {
  if (c.done) return c.left > 0 && c.over === 0 ? `Microsoft's free credit ended on ${shortDay(c.ends)}, with ${usd(c.left)} of ${usd(c.cents)} unused` : `Microsoft's free credit of ${usd(c.cents)} is used up${c.over ? `, and ${usd(c.over)} more was spent` : ''}`;
  if (c.wait) return `Microsoft's ${usd(c.cents)} free credit hasn't arrived yet, ends ${shortDay(c.ends)}`;
  return `${usd(c.used)} of ${usd(c.cents)} free credit used, ends ${shortDay(c.ends)}`;
}

/**
 * Microsoft Ads on "Where clients come from": whether its script sends, what each campaign cost in 30 days, the script to copy, and the free credit.
 * Microsoft's scripts can't read the credit, so Alex types its amount and end date once; spending is counted against it.
 */
export default function MicrosoftAds() {
  const { data: d } = useData<Bing>(BING, 300_000), [edit, setEdit] = useState(false), [fail, setFail] = useState(''), [busy, setBusy] = useState(false);
  const copy = () => navigator.clipboard.writeText(BING_SCRIPT).then(() => note('The script is copied. Paste it in Microsoft Advertising'), () => note('Copying is blocked in this browser', { bad: true }));
  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget); setFail(''); setBusy(true);
    try { await api(BING, { amount: f.get('amount'), ends: f.get('ends') }); setEdit(false); refresh(); } catch (x) { setFail((x as Error).message); } setBusy(false);
  };
  if (!d) return <Block title="Microsoft Ads"><Bones n={3} h={40} /></Block>;
  const c = d.credit, open = edit || !c;
  return <Block title="Microsoft Ads" id="bing" className="ms" act={d.seen ? <span className="soft">From Microsoft {since(d.seen)}</span> : undefined}>
    {d.seen ? <p className="ch-say"><b>{usd(d.month)}</b> spent in the last 30 days{d.camps.length ? `, ${many(d.camps.length, 'campaign')}` : ''}. Microsoft sends its numbers once a day; they count toward the cost per idea, call and client.</p>
      : <p className="ch-say">Microsoft's script hasn't sent anything yet. Copy it, then in Microsoft Advertising open Tools, Bulk actions, Scripts, Create script. Paste it, put the value of <code>ADS_TOKEN</code> from Vercel in place of <code>PASTE_TOKEN</code>, Save, Preview once, then Create schedule: Daily. Until it sends, write the weeks down above.</p>}
    {d.camps.length > 0 && <ul className="ms-camps">{d.camps.map((x) => <li key={x.campaign}><span><b>{x.campaign}</b><small>{[x.status === 'PAUSED' ? 'Paused' : DELIVERY[x.state ?? ''] ?? 'On', x.budget != null && `${usd(x.budget)} a day`].filter(Boolean).join(', ')}</small></span><em>{usd(x.cents)}<small>shown {many(x.views, 'time')}, {many(x.clicks, 'click')}</small></em></li>)}</ul>}
    {c && <div className={`ms-credit${c.done ? ' done' : ''}`}><p><b>{creditLine(c)}</b>{!c.done && !c.wait && c.days >= 0 && <>, {c.left ? `${usd(c.left)} left` : 'nothing left'} for {many(c.days, 'more day', 'more days')}</>}.{c.done && ' From here on its ads cost real money.'}{c.wait && ' It pays for clicks from the day it shows in Billing.'} <a href="#costs" className="ms-plan">The offer and the plan: Costs, Ad budget</a></p>
      <i className="ms-bar" role="img" aria-label={`${usd(c.used)} of ${usd(c.cents)} used`}><u style={{ width: `${Math.min(100, (c.used / c.cents) * 100)}%` }} /></i>
      {!edit && <button type="button" className="txt" onClick={() => setEdit(true)}>Change the credit</button>}</div>}
    {open && <form className="ms-form" onSubmit={save}><p className="soft">{c ? 'Change the credit, or empty the amount to take it away.' : 'Microsoft gives free credit at the start. Its scripts can\'t read it: write its amount and its last day once, as Microsoft shows them under Billing, and spending is counted against it.'}</p>
      <div className="ms-fields"><label className="f"><span>Free credit</span><span className="dollars"><i aria-hidden>$</i><input name="amount" inputMode="decimal" placeholder="1500" defaultValue={c ? String(c.cents / 100) : ''} /></span></label>
        <label className="f"><span>Last day</span><input name="ends" type="date" defaultValue={c?.ends ?? ''} /></label>
        <div className="ms-go"><button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>{c && <button type="button" className="txt" onClick={() => setEdit(false)}>Cancel</button>}</div></div>
      {fail && <p className="warn" role="alert">{fail}</p>}</form>}
    <div className="ms-copy"><button type="button" className="btn" onClick={copy}><Icon n="copy" s={17} />Copy the script</button><p className="soft">{d.first ? `Numbers since ${longDay(d.first)}.` : 'It changes nothing in the account. The token is never in it.'}</p></div>
  </Block>;
}
