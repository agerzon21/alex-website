import { useState } from 'react';
import { Btn, Chip, Field, PHOTOS, Photo, Seg, Two, VERO, cx } from '../bits';
import './seo.css';

export const photos = true;

/** Vero's page title, description and profile, and a search result that follows them as she types. A plain look, no search engine's logo. */
const TITLE_MAX = 60, DESC_MAX = 160;
const PICS = [['running', PHOTOS.running], ['camera', PHOTOS.camera], ['lotus', PHOTOS.lotus]] as const;
type Pic = (typeof PICS)[number][0];
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

const Count = ({ n, max }: { n: number; max: number }) => <span className={cx('w-seo-count', n > max && 'over')} aria-live="polite">{n} / {max}{n > max ? `. Too long: search cuts it off after about ${max}.` : ''}</span>;

export default function Demo() {
  const [title, setTitle] = useState('Vero Photography | Wedding and portrait photographer');
  const [desc, setDesc] = useState('Weddings, elopements and portraits by Veronika. Warm, natural photos by the sea, in the city and in the mountains. Ask about your date.');
  const [name, setName] = useState(''), [cat, setCat] = useState(''), [hours, setHours] = useState(''), [pic, setPic] = useState<Pic | null>(null);
  const [look, setLook] = useState<'phone' | 'computer'>('computer'), [side, setSide] = useState<0 | 1>(0);
  const filled = !!(name && cat && hours && pic), photo = PICS.find(([k]) => k === pic)?.[1];
  const fill = () => { setName(VERO.name); setCat('Wedding photographer'); setHours('By appointment'); setPic('running'); };

  const form = (
    <div className="w-seo-card">
      <h3>This page</h3>
      <div className="w-seo-f"><Field label="Page title" value={title} set={setTitle} autoComplete="off" /><Count n={title.length} max={TITLE_MAX} /></div>
      <div className="w-seo-f"><Field label="Description" value={desc} set={setDesc} area /><Count n={desc.length} max={DESC_MAX} /></div>
      <h3 className="w-seo-h2">Google profile</h3>
      <div className="w-seo-grid">
        <Field label="Business name" value={name} set={setName} placeholder={VERO.name} autoComplete="off" />
        <Field label="Category" value={cat} set={setCat} placeholder="Wedding photographer" autoComplete="off" />
        <Field label="Hours" value={hours} set={setHours} placeholder="By appointment" autoComplete="off" />
      </div>
      <div className="w-seo-pics" role="group" aria-label="Profile photo">
        <p className="w-seo-k">Profile photo</p>
        <div>{PICS.map(([k, p]) => <Chip key={k} on={pic === k} onClick={() => setPic(k)} aria-label={p.alt}><Photo p={p} className="w-seo-thumb" sizes="64px" /></Chip>)}</div>
      </div>
      <div className="w-seo-row">
        <Btn quiet onClick={fill} disabled={filled}>Fill in the profile for me</Btn>
        <Btn quiet className="two-only" onClick={() => setSide(1)}>See the search result</Btn>
      </div>
    </div>
  );
  const max = look === 'phone' ? 120 : DESC_MAX;
  const result = (
    <div className="w-seo-card w-seo-serp">
      <div className="w-seo-top">
        <p className="w-seo-q" aria-label="Searched for"><span aria-hidden className="w-seo-glass" />wedding photographer near me</p>
        <Seg label="Show the result on" options={[['phone', 'Phone'], ['computer', 'Computer']] as const} value={look} set={setLook} />
      </div>
      <div className={cx('w-seo-res', look)}>
        <article className="w-seo-hit" aria-label="Your search result">
          <p className="w-seo-site"><span className="w-seo-fav" aria-hidden>V</span><span><b>{name || VERO.name}</b><small>https://{VERO.host}</small></span></p>
          <p className="w-seo-title">{cut(title.trim() || VERO.host, TITLE_MAX) }</p>
          <p className="w-seo-desc">{desc.trim() ? cut(desc.trim(), max) : 'No description yet, so search picks some words from the page.'}</p>
        </article>
        <aside className={cx('w-seo-prof', !filled && 'empty')} aria-label="Your Google profile">
          {photo ? <Photo p={photo} className="w-seo-ppic" sizes="(max-width: 700px) 80vw, 300px" /> : <div className="w-seo-nopic">No photo yet</div>}
          <div className="w-seo-pin">
            <b>{name || 'Your business name'}</b>
            <span>{cat || 'Category'}</span>
            <span><em>Hours:</em> {hours || 'not filled in'}</span>
            <span className="w-seo-pills" aria-hidden><i>Website</i><i>Call</i><i>Directions</i></span>
          </div>
        </aside>
      </div>
      <p className="w-seo-honest">Nobody can promise a place on Google. This makes sure Google understands the site.</p>
      <Btn quiet className="two-only" onClick={() => setSide(0)}>Change the words</Btn>
    </div>
  );
  return <div className="w-seo"><Two a={form} b={result} labels={['You fill it in', 'In search']} at={side} set={setSide} /></div>;
}
