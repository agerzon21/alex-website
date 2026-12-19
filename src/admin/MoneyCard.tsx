import { useData } from './store';
import { Icon } from './ui';
import type { Data } from './SpendMake';
import './spendmake.css';

/** Like SpendMake.tsx, without loading it: Today stays small. */
const usd = (c: number) => (c < 0 ? '−' : '') + (Math.abs(c) / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: c % 100 === 0 ? 0 : 2, maximumFractionDigits: 2 });

/** Spend vs make on Today, small: this month's made, spent and net in one line, and the way to every line on Money. Nothing until it has loaded, so Today never waits for it. */
export default function MoneyCard() {
  const d = useData<Data>('admin/money/overview', 300_000).data, p = d?.periods[0];
  if (!d || !p) return null;
  const gaps = d.sources.filter((s) => s.state === 'missing').length;
  return <a className="sm-card" href="#money" aria-label={`${p.title} so far: made ${usd(p.made)}, spent ${usd(p.spent)}, net ${usd(p.net)}. Open Money`}>
    <span className="sm-card-t">{p.title}<small>so far</small></span>
    <span><small>Made</small><b>{usd(p.made)}</b></span>
    <span><small>Spent</small><b>{p.estimated > 0 ? '~' : ''}{usd(p.spent)}</b></span>
    <span><small>Net</small><b className={p.net < 0 ? 'sm-neg' : 'sm-pos'}>{usd(p.net)}</b></span>
    {gaps > 0 && <span className="sm-card-gap">{gaps} {gaps === 1 ? 'cost' : 'costs'} not in yet</span>}
    <Icon n="right" s={18} />
  </a>;
}
