import { useState } from 'react';
import { Blank, Browser, Btn, Chip, Field, Lnk, NURSERY, Said, Seg, cx, money } from '../bits';
import { KINDS, LIGHTS, PLANTS, type Kind, type Light, type Plant } from './e-data';
import './brain.css';

/** Fernway's catalog: people search, filter, sort, open a plant, and compare up to three. */
type Sort = 'name' | 'price' | 'height';
const HUE: Record<Kind, number> = { Tree: 95, Shrub: 130, Perennial: 330, Fern: 150, Grass: 55 };
const lightWords: Record<Light, string> = { Sun: 'full sun, six hours or more', 'Part shade': 'part shade, morning sun is best', Shade: 'shade, out of the afternoon sun' };
const ROWS: [string, (p: Plant) => string][] = [
  ['Kind', (p) => p.kind], ['Light', (p) => p.light], ['Height', (p) => `${p.height} ft`], ['Water', (p) => p.water], ['Price', (p) => money(p.price)], ['Safe for pets', (p) => (p.pets ? 'Yes' : 'No')],
];

export default function Demo() {
  const [q, setQ] = useState(''), [kind, setKind] = useState<'all' | Kind>('all'), [light, setLight] = useState<Light | ''>(''), [pets, setPets] = useState(false), [sort, setSort] = useState<Sort>('name');
  const [open, setOpen] = useState(''), [cmp, setCmp] = useState<string[]>([]), [view, setView] = useState<'list' | 'plant' | 'compare'>('list'), [copied, setCopied] = useState(false);
  const words = q.trim().toLowerCase();
  const list = PLANTS.filter((p) => (kind === 'all' || p.kind === kind) && (!light || p.light === light) && (!pets || p.pets) && (!words || `${p.name} ${p.kind} ${p.light}`.toLowerCase().includes(words)))
    .sort((a, b) => (sort === 'price' ? a.price - b.price : sort === 'height' ? a.height - b.height : 0) || a.name.localeCompare(b.name));
  const plant = PLANTS.find((p) => p.id === open), picked = cmp.map((id) => PLANTS.find((p) => p.id === id)!);
  const toggle = (id: string) => setCmp((c) => (c.includes(id) ? c.filter((x) => x !== id) : c.length < 3 ? [...c, id] : c));
  const go = (id: string) => { setOpen(id); setCopied(false); setView('plant'); };
  const copy = () => {
    try { void navigator.clipboard?.writeText(`https://${NURSERY.host}/plants/${open}`).catch(() => {}); } catch { /* the demo says copied either way */ }
    setCopied(true);
  };
  const clear = () => { setQ(''); setKind('all'); setLight(''); setPets(false); };
  const path = view === 'plant' && plant ? `/plants/${plant.id}` : view === 'compare' ? '/compare' : '/plants';

  const tray = (
    <div className="w-brain-tray">
      <p>{cmp.length ? <><b>{cmp.length} of 3</b> to compare</> : 'Tap + on up to 3 plants to compare'}</p>
      {cmp.length > 0 && <Lnk onClick={() => setCmp([])}>Clear</Lnk>}
      <Btn disabled={cmp.length < 2} onClick={() => setView('compare')}>Compare</Btn>
    </div>
  );

  return (
    <div className="w-brain">
      <Browser host={NURSERY.host} path={path}>
        <div className="w-brain-site">
          <p className="w-brain-brand">{NURSERY.name} <span>plant nursery</span></p>

          {view === 'list' && <>
            <div className="w-brain-tools">
              <Field label="Search plants" value={q} set={setQ} type="search" placeholder="Try fern, shade or maple" autoComplete="off" className="w-brain-q" />
              <Seg label="Kind" className="w-brain-kinds" options={[['all', 'All'], ...KINDS.map((k) => [k, k === 'Grass' ? 'Grasses' : `${k}s`] as const)]} value={kind} set={setKind} />
              <div className="w-brain-more" role="group" aria-label="Light and pets">
                {LIGHTS.map((l) => <Chip key={l} on={light === l} onClick={() => setLight(light === l ? '' : l)}>{l}</Chip>)}
                <Chip on={pets} onClick={() => setPets(!pets)}>Pet safe</Chip>
              </div>
            </div>
            <div className="w-brain-bar">
              <p className="w-brain-count" role="status"><b>{list.length}</b> {list.length === 1 ? 'plant' : 'plants'}{words ? ` for "${q.trim()}"` : ''}</p>
              <div className="w-brain-sort"><span aria-hidden>Sort by</span><Seg label="Sort by" options={[['name', 'Name'], ['price', 'Price'], ['height', 'Height']]} value={sort} set={setSort} /></div>
            </div>
            {list.length ? (
              <ul className="w-brain-grid">{list.map((p) => { const on = cmp.includes(p.id); return (
                <li key={p.id} className={cx(on && 'on')}>
                  <button type="button" className="w-brain-open" onClick={() => go(p.id)}>
                    <span className="w-brain-dot" aria-hidden style={{ background: `hsl(${HUE[p.kind]} 40% 82%)` }} />
                    <span><b>{p.name}</b><small>{p.kind} · {p.light} · {p.height} ft{p.pets ? ' · pet safe' : ''}</small></span>
                    <em>{money(p.price)}</em>
                  </button>
                  <Chip on={on} disabled={!on && cmp.length >= 3} onClick={() => toggle(p.id)} aria-label={`Compare ${p.name}`} className="w-brain-add">{on ? '✓' : '+'}</Chip>
                </li>
              ); })}</ul>
            ) : <div className="w-brain-none"><p>No plant fits all of that.</p><Lnk onClick={clear}>Show all plants</Lnk></div>}
            {tray}
          </>}

          {view === 'plant' && plant && <div className="w-brain-page">
            <Lnk onClick={() => setView('list')}>← All plants</Lnk>
            <div className="w-brain-hero">
              <Blank label={plant.kind} hue={HUE[plant.kind]} ratio="4 / 3" className="w-brain-pic" />
              <div>
                <h3>{plant.name}</h3>
                <p className="w-brain-price">{money(plant.price)} <small>in a {plant.kind === 'Tree' ? '5-gallon' : '1-gallon'} pot</small></p>
                <ul className="w-brain-facts">
                  <li>Grows to about <b>{plant.height} ft</b> tall.</li>
                  <li>Likes <b>{lightWords[plant.light]}</b>.</li>
                  <li>Water: <b>{plant.water.toLowerCase()}</b>.</li>
                  <li>{plant.pets ? <>Safe around <b>cats and dogs</b>.</> : <><b>Keep away</b> from cats and dogs.</>}</li>
                </ul>
                <div className="w-brain-acts">
                  <Btn quiet onClick={copy}>{copied ? 'Link copied' : 'Copy link'}</Btn>
                  <Btn quiet disabled={!cmp.includes(plant.id) && cmp.length >= 3} onClick={() => toggle(plant.id)}>{cmp.includes(plant.id) ? 'Remove from compare' : 'Add to compare'}</Btn>
                </div>
                {copied && <Said>Link copied: {NURSERY.host}/plants/{plant.id}. Every plant has its own page, so a friend opens exactly this one.</Said>}
              </div>
            </div>
            {tray}
          </div>}

          {view === 'compare' && <div className="w-brain-page">
            <Lnk onClick={() => setView('list')}>← All plants</Lnk>
            <h3>Side by side</h3>
            <p className="w-brain-legend"><i aria-hidden /> Where they differ</p>
            <div className="w-brain-cmp" style={{ ['--n' as string]: picked.length }}>
              <div className="w-brain-cmp-row w-brain-cmp-head">{picked.map((p) => <div key={p.id}><button type="button" className="w-brain-cmp-name" onClick={() => go(p.id)}>{p.name}</button><Lnk onClick={() => { const rest = cmp.filter((x) => x !== p.id); setCmp(rest); if (rest.length < 2) setView('list'); }} aria-label={`Remove ${p.name}`}>Remove</Lnk></div>)}</div>
              {ROWS.map(([label, f]) => { const vals = picked.map(f), diff = new Set(vals).size > 1; return (
                <div key={label} className={cx('w-brain-cmp-row', diff && 'diff')}>
                  <p className="w-brain-cmp-label">{label}{diff && <span className="sr"> (they differ)</span>}</p>
                  {vals.map((v, i) => <p key={picked[i].id}>{v}</p>)}
                </div>
              ); })}
            </div>
            {cmp.length < 3 && <Said>Add one more from the list to compare three.</Said>}
          </div>}
        </div>
      </Browser>
    </div>
  );
}
