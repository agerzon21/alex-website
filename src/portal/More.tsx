import { AccessMore } from './Access';
import { priceOf } from './logic';
import { stateOf } from './Offer';
import { Row, Top, usePortal } from './ui';
import { Notify } from './AppHint';
import { CheckInRows, useCheckIns } from './CheckIn';

export default function More() {
  const { home, project: p, signOut } = usePortal(), checkins = useCheckIns(), open = p?.payments.filter((x) => !x.paid_on) ?? [], left = open.filter((x) => !x.confirming);
  return <>
    <Top title={home.me.name || 'Your account'} sub={[home.me.company, home.me.email].filter(Boolean).join(', ')} />
    <div className="wide body two even">
      <div><div className="rows">
        {p && <Row href="#payments" icon="card" title="Payments" text={left.length && home.soon ? 'Payment opens here soon' : left.length ? `Open: ${priceOf(home, left)}` : open.length ? 'Confirming your payment' : p.payments.length ? 'Everything is paid' : 'Nothing to pay right now'} />}
        {home.proposals.map((o) => <Row key={o.id} href={`#proposal/${o.id}`} icon="offer" title={o.title} text={stateOf(o)} />)}
        {home.proposals.filter((o) => o.status === 'accepted').map((o) => <Row key={`s${o.id}`} href={`#signed/${o.id}`} icon="file" title="Your signed copy" text={`${o.title}, ${o.number}`} />)}
        <CheckInRows list={checkins} />
        <AccessMore />
        <Row href="#help" icon="help" title="Help" text="Questions and how to reach us" />
      </div></div>
      <div className="side"><Notify /><div className="rows"><Row onClick={signOut} icon="door" title="Sign out" text="Next time we email you a code" /></div></div>
    </div>
  </>;
}
