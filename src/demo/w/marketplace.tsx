import { useState } from 'react';
import { Blank, Browser, Btn, Face, Field, Lnk, Phone, Said, Seg, Toast, Two, money, useTimers } from '../bits';
import './marketplace.css';

/** Market Square: a list of local makers. Buyers write to the seller; money never passes through the site. */
type Cat = 'plants' | 'ceramics' | 'textiles' | 'food';
const CATS: [Cat, string][] = [['plants', 'Plants'], ['ceramics', 'Ceramics'], ['textiles', 'Textiles'], ['food', 'Food']];
const HUE: Record<Cat, number> = { plants: 110, ceramics: 25, textiles: 280, food: 45 };
interface Offer { id: string; title: string; cat: Cat; price: number; who: string; she: 'She' | 'He' | 'They'; shop: string; where: string; about: string }
const OFFERS: Offer[] = [
  { id: 'hanger', title: 'Macramé plant hanger', cat: 'textiles', price: 38, who: 'Lena', she: 'She', shop: 'Fern & Thread', where: 'Pickup in Old Town', about: 'Hand-knotted cotton, holds a pot up to 8 inches. Natural or sage green.' },
  { id: 'starter', title: 'Herb starter box, six pots', cat: 'plants', price: 32, who: 'Theo', she: 'He', shop: 'Fernway', where: 'Pickup at Mill Street', about: 'Basil, thyme, mint, parsley, chives and sage, ready for a sunny window.' },
  { id: 'mugs', title: 'Pair of stoneware mugs', cat: 'ceramics', price: 64, who: 'Ines', she: 'She', shop: 'Clayhouse', where: 'Pickup or local delivery', about: 'Wheel-thrown, glazed in moss green. Dishwasher safe.' },
  { id: 'bread', title: 'Sourdough, two loaves a week', cat: 'food', price: 18, who: 'Omar', she: 'He', shop: 'Rye & Crumb', where: 'Pickup on Saturdays', about: 'Baked Friday night. Tell him which weeks you want.' },
  { id: 'pots', title: 'Set of three planters', cat: 'ceramics', price: 85, who: 'Ines', she: 'She', shop: 'Clayhouse', where: 'Pickup or local delivery', about: 'Small, medium and large, each with a drainage hole and saucer.' },
  { id: 'quilt', title: 'Patchwork throw', cat: 'textiles', price: 180, who: 'Rae', she: 'They', shop: 'Rae Makes', where: 'Ships in town', about: 'Made from old linen shirts. About 50 by 60 inches.' },
  { id: 'honey', title: 'Wildflower honey, 1 lb', cat: 'food', price: 14, who: 'June', she: 'She', shop: 'Hillside Hives', where: 'Pickup at the Square Market', about: 'From hives two miles out of town, bottled in June.' },
  { id: 'fern', title: 'Staghorn fern on a board', cat: 'plants', price: 45, who: 'Lena', she: 'She', shop: 'Fern & Thread', where: 'Pickup in Old Town', about: 'Mounted on reclaimed cedar, ready to hang. Care card included.' },
];
const NOTE = "Payment happens between you and the seller. The site doesn't hold or pay out money.";
type View = { at: 'list' } | { at: 'offer'; id: string } | { at: 'write'; id: string } | { at: 'sent'; id: string };
interface Msg { offer: Offer; name: string; text: string }

export default function Demo() {
  const [cat, setCat] = useState<'all' | Cat>('all'), [view, setView] = useState<View>({ at: 'list' }), [side, setSide] = useState<0 | 1>(0), later = useTimers();
  const [name, setName] = useState('Sam Ortiz'), [email, setEmail] = useState('sam@example.com'), [text, setText] = useState(''), [msgs, setMsgs] = useState<Msg[]>([]), [ping, setPing] = useState<Msg | null>(null);
  const list = OFFERS.filter((o) => cat === 'all' || o.cat === cat), o = view.at === 'list' ? null : OFFERS.find((x) => x.id === view.id)!;
  const write = (x: Offer) => { setText(`Hi ${x.who}, is the ${x.title.toLowerCase()} still available? I could pick it up this weekend.`); setView({ at: 'write', id: x.id }); };
  const send = () => { const m = { offer: o!, name: name.trim() || 'A neighbor', text: text.trim() }; setView({ at: 'sent', id: o!.id }); later(() => { setMsgs((l) => [m, ...l]); setPing(m); }, 800); };
  const ok = name.trim() && /.+@.+\..+/.test(email) && text.trim();

  const buyer = (
    <Browser host="marketsquare.town" path={o ? `/offers/${o.id}` : '/offers'}>
      <div className="w-marketplace-site">
        <p className="w-marketplace-brand">Market Square <span>a list of local makers</span></p>
        {view.at === 'list' && <>
          <Seg label="Show" options={[['all', 'All'], ...CATS] as const} value={cat} set={setCat} />
          <p className="w-marketplace-count">{list.length} offers</p>
          <ul className="w-marketplace-list">{list.map((x) => (
            <li key={x.id}><button type="button" onClick={() => setView({ at: 'offer', id: x.id })}>
              <Blank label={CATS.find(([k]) => k === x.cat)![1]} hue={HUE[x.cat]} ratio="1 / 1" className="w-marketplace-thumb" />
              <span><b>{x.title}</b><small>{x.shop} · {x.where}</small></span><em>{money(x.price)}</em>
            </button></li>
          ))}</ul>
          <p className="w-marketplace-note">{NOTE}</p>
        </>}
        {o && view.at === 'offer' && <div className="w-marketplace-page">
          <Lnk onClick={() => setView({ at: 'list' })}>← All offers</Lnk>
          <Blank label={CATS.find(([k]) => k === o.cat)![1]} hue={HUE[o.cat]} ratio="16 / 7" />
          <h3>{o.title}</h3>
          <p className="w-marketplace-price">{money(o.price)} <small>{o.where}</small></p>
          <p>{o.about}</p>
          <p className="w-marketplace-who"><Face name={`${o.who} ${o.shop}`} size={40} /><span><b>{o.who}</b> at {o.shop}</span></p>
          <Btn onClick={() => write(o)}>Contact the seller</Btn>
          <p className="w-marketplace-note">{NOTE}</p>
        </div>}
        {o && view.at === 'write' && <div className="w-marketplace-page">
          <Lnk onClick={() => setView({ at: 'offer', id: o.id })}>← Back to the offer</Lnk>
          <h3>Write to {o.who}</h3>
          <p className="w-marketplace-sub">About: {o.title}, {money(o.price)}</p>
          <Field label="Your name" value={name} set={setName} autoComplete="off" />
          <Field label="Your email, so they can answer" value={email} set={setEmail} type="email" autoComplete="off" />
          <Field label="Message" value={text} set={setText} area />
          <Btn disabled={!ok} onClick={send}>Send to {o.who}</Btn>
          <p className="w-marketplace-note">{NOTE}</p>
        </div>}
        {o && view.at === 'sent' && <div className="w-marketplace-page">
          <div className="w-marketplace-ok" aria-hidden>✓</div>
          <Said>Sent to {o.who} at {o.shop}. {o.she} will answer you directly.</Said>
          <p className="w-marketplace-note">{NOTE}</p>
          <div className="w-marketplace-acts">
            <Btn quiet onClick={() => setView({ at: 'list' })}>See more offers</Btn>
            <Btn quiet className="two-only" onClick={() => { setPing(null); setSide(1); }}>See {o.who}'s email</Btn>
          </div>
        </div>}
      </div>
    </Browser>
  );
  const seller = (
    <Phone label="The seller's phone" dark>
      <div className="w-marketplace-mail">
        {ping && <Toast onTap={() => { setPing(null); setSide(1); }}><b>Market Square</b><br />{ping.name} wrote about your {ping.offer.title.toLowerCase()}</Toast>}
        <p className="w-marketplace-brand">Email</p>
        <h3>Inbox</h3>
        {msgs.length ? <ul className="w-marketplace-inbox">{msgs.map((m, i) => (
          <li key={i}><p><b>{m.name}</b> via Market Square</p><p className="w-marketplace-subj">To {m.offer.who}: {m.offer.title}</p><p>{m.text}</p><p className="w-marketplace-reply">Reply goes straight to {m.name}.</p></li>
        ))}</ul> : <p className="w-marketplace-empty">A buyer's message lands here, in the seller's own email. They answer from there.</p>}
      </div>
    </Phone>
  );
  return <div className="w-marketplace"><Two a={buyer} b={seller} labels={['A buyer looks', 'The seller gets the message']} at={side} set={setSide} /></div>;
}
