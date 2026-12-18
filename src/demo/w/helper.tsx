import { useEffect, useRef, useState } from 'react';
import { Blank, Browser, Btn, Chip, Field, SALON, Said, Two, cx, money, useTimers } from '../bits';
import './helper.css';

/** Curlew, the made-up salon: a chat on its site answers from the owner's facts, found by simple words. When it can't know, it gives Maren's number. */
interface Facts { week: string; sat: string; sun: string; cut: string; color: string; blow: string; services: string; parking: string; phone: string }
const START: Facts = {
  week: '9:00 to 7:00', sat: '9:00 to 5:00', sun: 'Closed', cut: '45', color: '120', blow: '35',
  services: 'Cuts, color, blow-dry, curly hair (dry cuts), kids under 12', parking: 'Free lot behind the salon, and street parking on Elm St.', phone: '(555) 014-2290',
};
const ASK = ['How much is a haircut?', 'Are you open Sunday?', 'Do you do curly hair?', 'Can I park nearby?', 'Do you sell gift cards?'];
interface Line { me?: boolean; text: string; from?: string }

const has = (q: string, ...w: string[]) => w.some((x) => q.includes(x));
const $ = (v: string) => (/^\d+(\.\d+)?$/.test(v.trim()) ? money(Number(v)) : v.trim() || 'not set');
/** Simple keywords to one of the facts. Nothing is generated. */
function answer(qRaw: string, f: Facts): { text: string; from?: string } {
  const q = qRaw.toLowerCase(), tel = f.phone.trim().replace(/ /g, '\u00a0'), call = `I'm not sure. Please call ${SALON.owner} at ${tel}.`;
  const price = has(q, 'how much', 'price', 'cost', 'charge', '$');
  if (has(q, 'gift', 'voucher')) return { text: call };
  if (price && has(q, 'color', 'colour', 'dye', 'highlight')) return { text: `Color starts at ${$(f.color)}.`, from: 'Prices' };
  if (price && has(q, 'blow')) return { text: `A blow-dry is ${$(f.blow)}.`, from: 'Prices' };
  if (has(q, 'haircut', 'hair cut', 'cut') && price) return { text: `A haircut is ${$(f.cut)}.`, from: 'Prices' };
  if (price) return { text: `A haircut is ${$(f.cut)}, color starts at ${$(f.color)}, and a blow-dry is ${$(f.blow)}.`, from: 'Prices' };
  if (has(q, 'sunday')) return { text: /closed/i.test(f.sun) || !f.sun.trim() ? `We're closed on Sunday. Saturday we're open ${f.sat}.` : `Yes, on Sunday we're open ${f.sun}.`, from: 'Hours' };
  if (has(q, 'saturday')) return { text: /closed/i.test(f.sat) ? `We're closed on Saturday.` : `On Saturday we're open ${f.sat}.`, from: 'Hours' };
  if (has(q, 'open', 'hours', 'close', 'when')) return { text: `Monday to Friday ${f.week}, Saturday ${f.sat}, Sunday ${f.sun.toLowerCase() === 'closed' ? 'closed' : f.sun}.`, from: 'Hours' };
  if (has(q, 'curl', 'curly', 'wavy')) return /curl/i.test(f.services) ? { text: 'Yes! We do curly hair, with dry cuts that follow your curls.', from: 'Services' } : { text: call };
  if (has(q, 'kid', 'child', 'children')) return /kid|child/i.test(f.services) ? { text: 'Yes, we cut hair for kids under 12 too.', from: 'Services' } : { text: call };
  if (has(q, 'park', 'car')) return { text: f.parking.trim() ? `${f.parking.trim().replace(/\.$/, '')}.` : call, from: f.parking.trim() ? 'Parking' : undefined };
  if (has(q, 'phone', 'call', 'number')) return { text: `You can call ${SALON.owner} at ${tel}.`, from: 'Phone' };
  if (has(q, 'service', 'do you do', 'offer')) return { text: `We do ${f.services.toLowerCase()}.`, from: 'Services' };
  return { text: call };
}

export default function Demo() {
  const [f, setF] = useState<Facts>(START), [log, setLog] = useState<Line[]>([{ text: `Hi! Ask me anything about ${SALON.name}.` }]), [q, setQ] = useState(''), [open, setOpen] = useState(true);
  const [side, setSide] = useState<0 | 1>(0), [changed, setChanged] = useState<string>(''), [busy, setBusy] = useState(false), later = useTimers(), end = useRef<HTMLOListElement>(null);
  useEffect(() => { const el = end.current; if (el) el.scrollTop = el.scrollHeight; }, [log, busy]);
  const ask = (text: string) => {
    if (!text.trim() || busy) return;
    setLog((l) => [...l, { me: true, text: text.trim() }]); setQ(''); setBusy(true);
    later(() => { setLog((l) => [...l, answer(text, f)]); setBusy(false); }, 550);
  };
  const set = (k: keyof Facts, name: string) => (v: string) => { setF((o) => ({ ...o, [k]: v })); setChanged(name); };

  const site = (
    <Browser host={SALON.host}>
      <div className="w-helper-site">
        <div className="w-helper-hero">
          <div><p className="w-helper-brand">{SALON.name}</p><h3>Good hair, close to home.</h3></div>
          <Blank label="The salon" hue={28} ratio="4 / 3" />
        </div>
        {open ? (
          <section className="w-helper-chat" aria-label="Chat with the salon">
            <div className="w-helper-chathead"><b>Ask {SALON.name}</b><button type="button" className="w-helper-x" onClick={() => setOpen(false)} aria-label="Close the chat">×</button></div>
            <ol className="w-helper-log" ref={end} aria-live="polite">
              {log.map((m, i) => <li key={i} className={m.me ? 'me' : ''}>{m.text}{m.from && <small>From your facts: {m.from}</small>}</li>)}
              {busy && <li className="w-helper-dots" aria-label="Typing"><i /><i /><i /></li>}
            </ol>
            <div className="w-helper-asks" role="group" aria-label="Questions to ask">{ASK.map((a) => <Chip key={a} on={false} onClick={() => ask(a)} disabled={busy}>{a}</Chip>)}</div>
            <form className="w-helper-form" onSubmit={(e) => { e.preventDefault(); ask(q); }}>
              <Field label="Your question" value={q} set={setQ} placeholder="Ask in your own words" autoComplete="off" />
              <Btn type="submit" disabled={!q.trim() || busy}>Ask</Btn>
            </form>
          </section>
        ) : (
          <button type="button" className="w-helper-bubble" onClick={() => setOpen(true)}><span aria-hidden className="w-helper-b" />Questions? Ask us</button>
        )}
        <Btn quiet className="two-only w-helper-to" onClick={() => setSide(1)}>Change a fact</Btn>
      </div>
    </Browser>
  );
  const facts = (
    <div className="w-helper-facts">
      <h3>Your facts</h3>
      <p className="w-helper-hint">The chat answers only from these. Change one, then ask again.</p>
      <fieldset><legend>Hours</legend>
        <div className="w-helper-grid3">
          <Field label="Mon to Fri" value={f.week} set={set('week', 'the weekday hours')} />
          <Field label="Saturday" value={f.sat} set={set('sat', 'the Saturday hours')} />
          <Field label="Sunday" value={f.sun} set={set('sun', 'the Sunday hours')} />
        </div>
        <div className="w-helper-quick"><Chip on={/closed/i.test(f.sun)} onClick={() => set('sun', 'the Sunday hours')('Closed')}>Sunday closed</Chip><Chip on={f.sun === '10:00 to 3:00'} onClick={() => set('sun', 'the Sunday hours')('10:00 to 3:00')}>Open Sunday 10 to 3</Chip></div>
      </fieldset>
      <fieldset><legend>Prices, in dollars</legend>
        <div className="w-helper-grid3">
          <Field label="Haircut" value={f.cut} set={set('cut', 'the haircut price')} inputMode="decimal" />
          <Field label="Color from" value={f.color} set={set('color', 'the color price')} inputMode="decimal" />
          <Field label="Blow-dry" value={f.blow} set={set('blow', 'the blow-dry price')} inputMode="decimal" />
        </div>
      </fieldset>
      <Field label="Services" value={f.services} set={set('services', 'the services')} />
      <Field label="Parking" value={f.parking} set={set('parking', 'parking')} />
      <Field label="Phone" value={f.phone} set={set('phone', 'the phone number')} inputMode="tel" />
      <div className={cx('w-helper-foot', changed && 'on')}>
        <Said>{changed ? `You changed ${changed}. The chat uses it from the next question.` : 'Nothing changed yet.'}</Said>
        <Btn quiet className="two-only" onClick={() => setSide(0)}>Ask again on the site</Btn>
      </div>
    </div>
  );
  return <div className="w-helper"><Two a={site} b={facts} labels={['Your visitor asks', 'Your facts']} at={side} set={setSide} /></div>;
}
