import { whole } from '../shared/tax';
import { money } from './api';
import { AccessMore } from './Access';
import { stateOf } from './Offer';
import { Row, Top, usePortal } from './ui';

export default function More() {
  const { home, project: p, signOut } = usePortal(), left = p?.payments.filter((x) => !x.paid_on).reduce((n, x) => n + whole(x), 0) ?? 0;
  return <>
    <Top title={home.me.name || 'Your account'} sub={[home.me.company, home.me.email].filter(Boolean).join(', ')} />
    <div className="wide body two even">
      <div><div className="rows">
        {p && <Row href="#payments" icon="card" title="Payments" text={left && home.soon ? 'Payment opens here soon' : left ? `${money(left)} open` : p.payments.length ? 'Everything is paid' : 'Nothing to pay right now'} />}
        {home.proposals.map((o) => <Row key={o.id} href={`#proposal/${o.id}`} icon="offer" title={o.title} text={stateOf(o)} />)}
        <AccessMore />
        <Row href="#help" icon="help" title="Help" text="Questions, the care plan, and how to reach me" />
      </div></div>
      <div><div className="rows"><Row onClick={signOut} icon="door" title="Sign out" text="You'll get a new code when you come back" /></div></div>
    </div>
  </>;
}
