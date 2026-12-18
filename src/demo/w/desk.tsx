import { useState } from 'react';
import { Blank, Browser, Btn, Chip, Field, Lnk, NURSERY, Phone, Said, Two, cx, money, useTimers } from '../bits';
import './desk.css';

/** Fernway, the made-up plant nursery: the owner changes the list on a phone, and the site shows it at once. */
const LOOKS = [['Leaves', 0], ['In the pot', 1], ['By the window', 2], ['In bloom', 3]] as const;
/** A "photo" is a stand-in: the plant's own hue, turned by the look that is picked. */
const hueOf = (base: number, look: number) => base + [0, -105, 75, 160][look];
interface Item { id: string; name: string; price: string; hue: number; look: number; shown: boolean }
const START: Item[] = [
  { id: 'monstera', name: 'Monstera', price: '45', hue: 130, look: 0, shown: true },
  { id: 'fig', name: 'Fiddle-leaf fig', price: '85', hue: 100, look: 0, shown: true },
  { id: 'snake', name: 'Snake plant', price: '28', hue: 150, look: 1, shown: true },
  { id: 'olive', name: 'Olive tree', price: '180', hue: 75, look: 2, shown: true },
  { id: 'lav', name: 'Lavender', price: '14', hue: 125, look: 3, shown: true },
  { id: 'fern', name: 'Boston fern', price: '22', hue: 115, look: 0, shown: true },
];
/** A small square of the same soft colors as `Blank`, for thumbnails that need no words. */
const Swatch = ({ hue, className }: { hue: number; className: string }) => <span aria-hidden className={className} style={{ background: `linear-gradient(135deg, hsl(${hue} 45% 88%), hsl(${hue + 25} 40% 78%))` }} />;
const price = (p: string) => (/^\d+(\.\d{1,2})?$/.test(p.trim()) ? money(Number(p)) : 'Price soon');

export default function Demo() {
  const [items, setItems] = useState<Item[]>(START), [open, setOpen] = useState<string | null>(null), [side, setSide] = useState<0 | 1>(0);
  const [flash, setFlash] = useState<{ id: string; n: number } | null>(null), [said, setSaid] = useState(''), later = useTimers();
  const it = items.find((x) => x.id === open) ?? null;
  const bump = (id: string) => { const n = Date.now(); setFlash({ id, n }); later(() => setFlash((f) => (f && f.n === n ? null : f)), 1500); };
  const change = (id: string, p: Partial<Item>, what: string) => { setItems((l) => l.map((x) => (x.id === id ? { ...x, ...p } : x))); setSaid(what); bump(id); };

  const editor = (
    <Phone label="The owner's phone">
      <div className="w-desk-app">
        <p className="w-desk-brand">{NURSERY.name} · Your list</p>
        {!it ? <>
          <h3>Plants</h3>
          <ul className="w-desk-rows">{items.map((x) => (
            <li key={x.id}><button type="button" className={cx('w-desk-row', !x.shown && 'off')} onClick={() => setOpen(x.id)} aria-label={`Edit ${x.name}`}>
              <Swatch hue={hueOf(x.hue, x.look)} className="w-desk-thumb" />
              <span><b>{x.name}</b><small>{price(x.price)}{!x.shown && ' · Hidden'}</small></span><em aria-hidden>Edit</em>
            </button></li>
          ))}</ul>
          <Said>Tap a plant to change its price, its photo, or hide it.</Said>
        </> : <>
          <Lnk className="w-desk-back" onClick={() => setOpen(null)}>All plants</Lnk>
          <h3>{it.name}</h3>
          <Field label="Price, in dollars" value={it.price} set={(v) => change(it.id, { price: v }, `${it.name} costs ${price(v)} on the site now.`)} inputMode="decimal" autoComplete="off" />
          <div className="w-desk-looks" role="group" aria-label="Photo">
            <p className="w-desk-k">Photo</p>
            <div>{LOOKS.map(([l, n]) => (
              <Chip key={l} on={it.look === n} onClick={() => change(it.id, { look: n }, `${it.name} has a new photo on the site: ${l.toLowerCase()}.`)}>
                <Swatch hue={hueOf(it.hue, n)} className="w-desk-sw" /><span>{l}</span>
              </Chip>
            ))}</div>
          </div>
          <div className="w-desk-show">
            <p>{it.shown ? 'People see it on the site.' : 'Hidden. Nobody sees it on the site.'}</p>
            <Btn quiet onClick={() => change(it.id, { shown: !it.shown }, it.shown ? `${it.name} is hidden on the site.` : `${it.name} is back on the site.`)}>{it.shown ? 'Hide this item' : 'Show it again'}</Btn>
          </div>
          <Said>{said || 'Every change shows on the site at once. No Save button.'}</Said>
          <Btn className="two-only" onClick={() => { setSide(1); bump(it.id); }}>See the site</Btn>
        </>}
      </div>
    </Phone>
  );
  const shown = items.filter((x) => x.shown);
  const site = (
    <Browser host={NURSERY.host} path="/plants" className="w-desk-win">
      <div className="w-desk-site">
        <p className="w-desk-logo">{NURSERY.name}</p>
        <h3>Plants for every room</h3>
        <ul className="w-desk-grid">{shown.map((x) => (
          <li key={x.id + (flash?.id === x.id ? flash.n : '')} className={cx(flash?.id === x.id && 'flash')}>
            <Blank label={LOOKS[x.look][0]} hue={hueOf(x.hue, x.look)} ratio="1 / 1" />
            <b>{x.name}</b><span>{price(x.price)}</span>
          </li>
        ))}</ul>
        <p className="w-desk-gone" role="status">{items.length - shown.length ? `${items.length - shown.length} hidden by you` : ''}</p>
        <Btn quiet className="two-only" onClick={() => setSide(0)}>Change something</Btn>
      </div>
    </Browser>
  );
  return <div className="w-desk"><Two a={editor} b={site} labels={['You change it', 'The site']} at={side} set={setSide} /></div>;
}
