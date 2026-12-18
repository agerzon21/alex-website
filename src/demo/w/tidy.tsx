import { useState } from 'react';
import { Browser, Btn, Chip, NURSERY, Said, cx, useTimers } from '../bits';
import './tidy.css';

/** Fernway's plant list as it came in: three ways to write a price, light in many words, a double, a blank. Then put in order. */
type Change = 'spell' | 'light' | 'price' | 'merge' | 'open' | '';
interface Cell { raw: string; clean: string; ch: Change }
interface Row { id: string; plant: Cell; price: Cell; light: Cell; dup?: boolean; merged?: boolean }
const c = (raw: string, clean = raw, ch: Change = ''): Cell => ({ raw, clean, ch });
const ROWS: Row[] = [
  { id: 'hosta', plant: c('Hosta  ', 'Hosta', 'spell'), price: c('$14.5', '$14.50', 'price'), light: c('Part shade'), merged: true },
  { id: 'hosta2', plant: c('hosta', 'Hosta', 'spell'), price: c('14,50', '$14.50', 'price'), light: c('part-shade', 'Part shade', 'light'), dup: true },
  { id: 'june', plant: c("HOSTA 'June'", "Hosta 'June'", 'spell'), price: c('eighteen', '$18', 'price'), light: c('shade', 'Shade', 'light') },
  { id: 'cone', plant: c('coneflower', 'Coneflower', 'spell'), price: c('$9'), light: c('full sun', 'Sun', 'light') },
  { id: 'lady', plant: c('Lady Fern', 'Lady fern', 'spell'), price: c('16.00', '$16', 'price'), light: c('Shade') },
  { id: 'switch', plant: c('Switchgrass'), price: c('$ 22', '$22', 'price'), light: c('sunny', 'Sun', 'light') },
  { id: 'redbud', plant: c('Red-bud', 'Redbud', 'spell'), price: c('85', '$85', 'price'), light: c('sun, some shade?', '?', 'open') },
  { id: 'salvia', plant: c("salvia 'may night'", "Salvia 'May Night'", 'spell'), price: c('$13.5', '$13.50', 'price'), light: c('full sun', 'Sun', 'light') },
  { id: 'fescue', plant: c('blue fescue', 'Blue fescue', 'spell'), price: c('8.5', '$8.50', 'price'), light: c('SUN', 'Sun', 'light') },
  { id: 'oak', plant: c('Oakleaf hydrangea'), price: c('', '?', 'open'), light: c('part shade', 'Part shade', 'light') },
];
const LEGEND: [Change, string][] = [['spell', 'Fixed spelling'], ['light', 'One word for light'], ['price', 'One format for prices'], ['merge', 'Merged duplicate']];
const QUESTIONS = [
  { id: 'redbud', col: 'light' as const, ask: 'Redbud: the light was written "sun, some shade?". Which one?', opts: ['Sun', 'Part shade'] },
  { id: 'oak', col: 'price' as const, ask: 'Oakleaf hydrangea had no price. What does it cost?', opts: ['$38', '$42', '$45'] },
];

export default function Demo() {
  const [done, setDone] = useState(-1), [show, setShow] = useState(false), [ask, setAsk] = useState(false), [ans, setAns] = useState<Record<string, string>>({}), later = useTimers();
  const clean = done >= ROWS.length, open = QUESTIONS.filter((q) => !ans[q.id]).length;
  const go = () => { setDone(0); ROWS.forEach((_, i) => later(() => setDone(i + 1), 160 * (i + 1))); };
  const rows = ROWS.filter((r, i) => !(r.dup && i < done));
  const cell = (r: Row, col: 'plant' | 'price' | 'light', i: number) => {
    const x = r[col], isClean = i < done, a = x.ch === 'open' ? ans[r.id] : undefined;
    const text = !isClean ? x.raw : a ?? x.clean, mark: Change = isClean && show ? (col === 'plant' && r.merged ? 'merge' : x.ch === 'open' && a ? '' : x.ch) : '';
    return (
      <td className={cx(!isClean && 'raw', mark && `w-tidy-${mark}`, isClean && x.ch === 'open' && !a && 'w-tidy-q', isClean && a && 'w-tidy-ans')}>
        {text === '' ? <span className="w-tidy-empty">empty</span> : text === '?' ? <span className="w-tidy-open">Open</span> : <span className="w-tidy-v">{text}</span>}
        {isClean && col === 'plant' && r.merged && show && <small> 2 rows → 1</small>}
      </td>
    );
  };
  const status = done < 0 ? `${ROWS.length} rows, as they came in` : !clean ? 'Cleaning…' : open ? `${rows.length} rows, ${open} open` : `Done: ${rows.length} rows, 0 open`;

  return (
    <div className="w-tidy">
      <Browser host={NURSERY.host} path="/admin/plants">
        <div className="w-tidy-in">
          <div className="w-tidy-sheet">
            <p className="w-tidy-title"><b>{NURSERY.name} plant list</b> <span className={cx(clean && !open && 'ok')}>{status}</span></p>
            <table>
              <thead><tr><th scope="col">Plant</th><th scope="col">Price</th><th scope="col">Light</th></tr></thead>
              <tbody>{rows.map((r) => { const i = ROWS.indexOf(r); return (
                <tr key={r.id} className={cx(i < done && 'cleaned', r.dup && 'w-tidy-dup')}>{cell(r, 'plant', i)}{cell(r, 'price', i)}{cell(r, 'light', i)}</tr>
              ); })}</tbody>
            </table>
          </div>
          <div className="w-tidy-side">
            <div className="w-tidy-acts">
              <Btn disabled={done >= 0} onClick={go}>{clean ? 'Cleaned' : 'Clean the table'}</Btn>
              <Btn quiet disabled={!clean} onClick={() => setShow(!show)} aria-pressed={show}>{show ? 'Hide the changes' : 'See what changed'}</Btn>
              <Btn quiet disabled={!clean || ask} onClick={() => setAsk(true)}>Decide the open questions</Btn>
            </div>
            {show && <ul className="w-tidy-legend" aria-label="What the colors mean">{LEGEND.map(([k, l]) => <li key={k}><i className={`w-tidy-${k}`} aria-hidden />{l}</li>)}<li><i className="w-tidy-q" aria-hidden />Open: we couldn't decide</li></ul>}
            {ask && <div className="w-tidy-qs">
              {QUESTIONS.map((q) => <div key={q.id} className="w-tidy-ask" role="group" aria-label={q.ask}>
                <p>{q.ask}</p>
                <div className="seg">{q.opts.map((o) => <Chip key={o} on={ans[q.id] === o} onClick={() => setAns({ ...ans, [q.id]: o })}>{o}</Chip>)}</div>
              </div>)}
            </div>}
            {clean && <Said>{open ? (ask ? `${open === 2 ? 'Two questions' : 'One question'} left. Your answer goes straight into the table.` : `One way to write each thing, the double Hosta merged. ${open} things we couldn't decide wait for you.`) : `Done: ${rows.length} rows, 0 open. The clean table is yours to keep.`}</Said>}
            {!clean && done < 0 && <Said>Prices written three ways, light in five words, one plant twice and an empty cell.</Said>}
          </div>
        </div>
      </Browser>
    </div>
  );
}
