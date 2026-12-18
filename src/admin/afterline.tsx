import { AFTER_STEPS, afterCall, type Estimate } from '../shared/estimate';
import type { Proposal } from '../shared/platform';
import { Icon } from './ui';
import './after.css';

/** After the call, as on the person's page and above the after-call page: call done, recap sent, waiting for prices, proposal sent, signed (#180). Small, so the person's page doesn't load the rest. */
export function AfterLine({ e, proposals }: { e: Estimate; proposals: Pick<Proposal, 'id' | 'status'>[] }) {
  const s = afterCall(e, proposals);
  if (!s) return null;
  return <ol className="afterline" aria-label="After the call">{AFTER_STEPS.map(([k, label]) => <li key={k} className={s.done.includes(k) ? 'on' : s.now === k ? 'now' : ''} aria-current={s.now === k ? 'step' : undefined}><i aria-hidden>{s.done.includes(k) ? <Icon n="check" s={13} /> : null}</i>{k === 'prices' && s.done.includes(k) ? 'Prices ready' : label}</li>)}</ol>;
}
