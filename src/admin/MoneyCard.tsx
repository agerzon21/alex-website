import { useData } from './store';
import { Icon } from './ui';
import type { Data } from './SpendMake';
import './spendmake.css';

/** Like SpendMake.tsx, without loading it: Today stays small. */
const usd = (c: number, whole = false) => (c < 0 ? '−' : '') + (Math.abs(c) / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: whole || c % 100 === 0 ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 });
/** The sum to the cent, and in whole dollars for a narrow phone, where "~$1,234.56" doesn't fit a third of the card (spendmake.css). The exact sums are in the link's label. */
const sum = (c: number, about = false) => <><span className="sm-full">{about ? '~' : ''}{usd(c)}</span><span className="sm-whole">{about ? '~' : ''}{usd(c, true)}</span></>;

/** Spend vs make on Today, small: this month's made, spent and net in one line, and the way to every line on Money. Nothing until it has loaded, so Today never waits for it. */
export default function MoneyCard() {
  const d = useData<Data>('admin/money/overview', 300_000).data, p = d?.periods[0];
  if (!d || !p) return null;
  const gaps = d.sources.filter((s) => s.state === 'missing').length;
  return <a className="sm-card" href="#money" aria-label={`${p.title} so far: made ${usd(p.made)}, spent ${usd(p.spent)}, net ${usd(p.net)}. Open Money`}>
    <span className="sm-card-t">{p.title}<small>so far</small></span>
    <span><small>Made</small><b>{sum(p.made)}</b></span>
    <span><small>Spent</small><b>{sum(p.spent, p.estimated > 0)}</b></span>
    <span><small>Net</small><b className={p.net < 0 ? 'sm-neg' : 'sm-pos'}>{sum(p.net)}</b></span>
    {gaps > 0 && <span className="sm-card-gap">{gaps} {gaps === 1 ? 'cost' : 'costs'} not in yet</span>}
    <Icon n="right" s={18} />
  </a>;
}
