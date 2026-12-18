import { useState } from 'react';
import { Browser, Btn, Chip, Face, Lnk, SALON, Said, cx, useTimers } from '../bits';
import './import.css';

/** Curlew, the made-up salon: the table from the old system comes in, gets checked, and becomes the client list of the new admin. */
const HEAD = ['Name', 'Phone', 'E-mail', 'Last visit', 'Next appt'];
const RAW: string[][] = [
  ['ana ruiz', '555-014-0141', 'ANA.RUIZ@EXAMPLE.COM ', '03/02/2027', 'Color 3/18 2pm'],
  ['Tom Becker', '(555) 014-0177', 'tom.b@example.com', '2027-01-28', 'Haircut 3/12 10:30'],
  ['Priya Shah', '5550140192', '', 'Feb 9 2027', 'blowdry 3/15 9am'],
  ['LEO MARTIN', '555 014 0123', 'leo@example.com', '1/30/27', ''],
  ['June Kim', '555.014.0155', 'june.kim@example.com', '2027/02/20', 'COLOR 4/2 12:00'],
  ['Ana Ruiz', '5550140141', 'ana.ruiz@example.com', '', ''],
  [' Sam Ortiz', '(555) 014-0108', 'sam.ortiz@example.com', '02-14-2027', 'Haircut 3/20 5pm'],
  ['Mia', '', '', '?', 'Color 2/30'],
];
interface Client { name: string; contact: string; next: string; what: string; note?: string }
const CLIENTS: Client[] = [
  { name: 'Ana Ruiz', contact: '(555) 014-0141 · ana.ruiz@example.com', next: 'Thu, Mar 18, 2:00 PM', what: 'Color', note: 'Two rows merged' },
  { name: 'Tom Becker', contact: '(555) 014-0177 · tom.b@example.com', next: 'Fri, Mar 12, 10:30 AM', what: 'Haircut' },
  { name: 'Priya Shah', contact: '(555) 014-0192 · no email', next: 'Mon, Mar 15, 9:00 AM', what: 'Blow-dry' },
  { name: 'Leo Martin', contact: '(555) 014-0123 · leo@example.com', next: '', what: '', note: 'Last visit Jan 30' },
  { name: 'June Kim', contact: '(555) 014-0155 · june.kim@example.com', next: 'Fri, Apr 2, 12:00 PM', what: 'Color' },
  { name: 'Sam Ortiz', contact: '(555) 014-0108 · sam.ortiz@example.com', next: 'Sat, Mar 20, 5:00 PM', what: 'Haircut' },
];
const MIA: Client = { name: 'Mia', contact: 'No phone or email yet', next: '', what: '', note: 'Ask her for the right date' };
type Step = 0 | 1 | 2;
const STEPS = ['Drop in the table', 'Check what came over', 'See your clients'];

export default function Demo() {
  const [step, setStep] = useState<Step>(0), [busy, setBusy] = useState(false), [mia, setMia] = useState<'keep' | 'out' | null>(null), later = useTimers();
  const drop = () => { setBusy(true); later(() => { setBusy(false); setStep(1); }, 900); };
  const list = mia === 'keep' ? [...CLIENTS, MIA] : CLIENTS;

  return (
    <div className="w-import">
      <Browser host={SALON.host} path="/admin/import">
        <div className="w-import-app">
          <p className="w-import-brand">{SALON.name} · Moving over</p>
          <ol className="w-import-steps">{STEPS.map((s, i) => <li key={s} className={cx(i < step && 'done', i === step && 'now')} aria-current={i === step ? 'step' : undefined}><i aria-hidden>{i < step ? '✓' : i + 1}</i>{s}</li>)}</ol>

          {step === 0 && <>
            <h3>The table your old system saved</h3>
            <p className="w-import-file"><span aria-hidden className="w-import-doc" />clients-export.csv · 8 rows</p>
            <div className="w-import-scroll" tabIndex={0} role="region" aria-label="The old table, 8 rows">
              <table className="w-import-raw">
                <thead><tr><th>#</th>{HEAD.map((h) => <th key={h}>{h}</th>)}</tr></thead>
                <tbody>{RAW.map((r, i) => <tr key={i}><td>{i + 1}</td>{r.map((c, j) => <td key={j}>{c ? `"${c}"` : <span className="w-import-blank">empty</span>}</td>)}</tr>)}</tbody>
              </table>
            </div>
            <div className="w-import-row"><Btn onClick={drop} disabled={busy}>{busy ? 'Reading 8 rows…' : 'Drop in the table'}</Btn><span className="w-import-small">Names, phones and dates in any style. It sorts them out.</span></div>
          </>}

          {step === 1 && <>
            <h3>Check what came over</h3>
            <ul className="w-import-check">
              <li className="ok"><i aria-hidden>✓</i><div><b>6 clients matched</b><span>{CLIENTS.map((c) => c.name).join(', ')}. Names, phones and dates are written one way now.</span></div></li>
              <li className="ok"><i aria-hidden>✓</i><div><b>1 duplicate merged</b><span>Rows 1 and 6, “ana ruiz” and “Ana Ruiz”, are one client: same phone, same email.</span></div></li>
              <li className={cx('ask', mia && 'ok')}><i aria-hidden>{mia ? '✓' : '!'}</i><div><b>1 row to decide</b><span>Row 8, “Mia”: no phone, no email, and a color on Feb 30, a day that doesn't exist.</span>
                <div className="w-import-pick" role="group" aria-label="What to do with row 8">
                  <Chip on={mia === 'keep'} onClick={() => setMia('keep')}>Keep Mia, skip the booking</Chip>
                  <Chip on={mia === 'out'} onClick={() => setMia('out')}>Leave the row out</Chip>
                </div></div></li>
            </ul>
            <div className="w-import-row"><Btn onClick={() => setStep(2)} disabled={!mia}>See your clients</Btn><Lnk onClick={() => { setStep(0); setMia(null); }}>Start with another table</Lnk></div>
            {!mia && <Said>Decide about row 8 first. Nothing is guessed.</Said>}
          </>}

          {step === 2 && <>
            <div className="w-import-top"><h3>Clients</h3><span>{list.length} clients · {list.filter((c) => c.next).length} upcoming bookings</span></div>
            <ul className="w-import-clients">{list.map((c) => (
              <li key={c.name}><Face name={c.name} size={38} /><div className="w-import-who"><b>{c.name}</b><span>{c.contact}</span></div>
                <div className="w-import-next">{c.next ? <><small>Next</small><b>{c.next}</b><span>{c.what}</span></> : <span className="w-import-none">No booking</span>}{c.note && <em>{c.note}</em>}</div></li>
            ))}</ul>
            <div className="w-import-row"><Lnk onClick={() => setStep(1)}>Back to the check</Lnk></div>
            <Said>{mia === 'keep' ? 'Mia is in, without the booking. ' : ''}Every booking is in the new calendar, and the reminders will go out as usual.</Said>
          </>}
        </div>
      </Browser>
    </div>
  );
}
