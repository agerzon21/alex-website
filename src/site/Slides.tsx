import { useEffect, useRef, useState, type CSSProperties, type FC, type ReactNode } from 'react';
import { reducedMotion } from './loop';
import { screen } from './pic';

/**
 * Small living scenes, one per feature in the price section. Each fills its frame, plays once when it comes up
 * (the motion is in slides.css) and leans with the pointer through --mx and --my.
 */
const v = (o: Record<string, string | number>) => o as CSSProperties;
const pic = (n: string) => `/packs/${n}.webp`;
/** Types a text out, one letter at a time. */
const Typed = ({ text, wait = 500, speed = 70 }: { text: string; wait?: number; speed?: number }) => {
  const [n, setN] = useState(reducedMotion() ? text.length : 0);
  useEffect(() => {
    if (reducedMotion()) return;
    let t = window.setTimeout(function step() { setN((k) => { if (k < text.length) t = window.setTimeout(step, speed); return Math.min(text.length, k + 1); }); }, wait);
    return () => clearTimeout(t);
  }, [text, wait, speed]);
  return <>{text.slice(0, n)}<i className="caret" /></>;
};
const Count = ({ to, places = 0 }: { to: number; places?: number }) => {
  const [n, setN] = useState(reducedMotion() ? to : 0);
  useEffect(() => {
    if (reducedMotion()) return;
    const start = performance.now(); let raf = 0;
    const f = (now: number) => { const k = Math.min(1, Math.max(0, (now - start - 350) / 1500)); setN(to * (1 - (1 - k) ** 4)); if (k < 1) raf = requestAnimationFrame(f); };
    raf = requestAnimationFrame(f);
    return () => cancelAnimationFrame(raf);
  }, [to]);
  return <>{n.toLocaleString('en-US', { minimumFractionDigits: places, maximumFractionDigits: places })}</>;
};
const Handset = ({ children, className = '' }: { children: ReactNode; className?: string }) => <div className={`hs ${className}`}><div>{children}</div></div>;

/* ---------- A website: Vero Photography ---------- */
const First: FC = () => <div className="s s-first"><img className="bg" src={pic('v0')} srcSet="/packs/v0-1100.webp 1100w, /packs/v0.webp 1400w" sizes="(max-width: 900px) 145vw, 1100px" alt="" /><div className="vnav"><img src="/packs/vero-dark.svg" alt="" /><span>Gallery</span><span>Weddings</span><span>Journal</span><span>About</span><span>Contact</span></div><h4><span>Wedding &amp; Portrait</span><span>Photographer</span></h4><div className="corners"><i /><i /><i /><i /></div></div>;
/** Her galleries open on covers like a magazine's (vero.photography/gallery, December 18, 2026): the four on her home page, with the numbers on their covers. */
const Pages: FC = () => <div className="s s-pages">{([['v1', 'Weddings', 129], ['v5', 'Portraits', 84], ['v10', 'Maternity', 19], ['v11', 'Family', 48]] as [string, string, number][]).map(([p, t, n], i) => <div key={p} style={v({ '--i': i })}><img src={pic(p)} alt="" /><b>{t}<small>No. 0{i + 1} · {n} photographs</small></b></div>)}</div>;
const Wall: FC = () => <div className="s s-wall"><div>{[[1, 6, 4, 2, 7, 3], [5, 8, 3, 9, 1, 4], [2, 7, 5, 6, 8, 9]].map((c, i) => <div key={i} style={v({ '--i': i })}>{[...c, ...c].map((n, k) => <img key={k} src={pic(`v${n}`)} alt="" />)}</div>)}</div></div>;
const Inbox: FC = () => <div className="s s-form"><div className="paperform"><h4>Book a session</h4><label>Your name</label><p><Typed text="Emma & Daniel" wait={350} speed={42} /></p><label>What are you planning?</label><p><Typed text="A wedding by the sea" wait={1050} speed={38} /></p><b>Send</b></div><div className="envelope"><svg viewBox="0 0 60 42"><path d="M2 2h56v38H2z" fill="#fff" /><path d="m2 2 28 23L58 2" fill="none" stroke="#b08d57" strokeWidth="2.500" /></svg></div><div className="ping"><i>1</i><div><b>New booking request</b><span>Emma &amp; Daniel, just now</span></div></div></div>;
const Pocket: FC = () => <div className="s s-pocket"><img className="bg" src={pic('v6')} alt="" /><Handset><div className="scroll"><img src="/worlds/s-vero.webp" alt="" /><img src={pic('v1')} alt="" /><img src={pic('v4')} alt="" /><img src={pic('v2')} alt="" /></div></Handset></div>;
const Address: FC = () => <div className="s s-address"><img className="bg" src={pic('v7')} alt="" /><div className="urlbar"><svg viewBox="0 0 20 20"><rect x="4" y="9" width="12" height="9" rx="2" /><path d="M7 9V6a3 3 0 0 1 6 0v3" /></svg><span><Typed text="vero.photography" wait={450} speed={85} /></span></div><h4>Your name. Your address.</h4></div>;

/* ---------- A website with a brain: Well Inhaled ---------- */
const Find: FC = () => <div className="s s-find"><div className="shelf">{Array.from({ length: 30 }, (_, i) => <img key={i} className={[7, 12, 16].includes(i) ? 'match' : ''} src={pic(`d${(i * 5 + (i >> 2)) % 6}`)} style={v({ '--i': i })} alt="" />)}</div><div className="finder"><svg viewBox="0 0 24 24"><circle cx="10.500" cy="10.500" r="6.500" /><path d="m15.500 15.500 5 5" /></svg><Typed text="mint, no nicotine" wait={700} /></div><p className="tally"><b><Count to={6327} /></b> flavors searched</p></div>;
const Rate: FC = () => <div className="s s-rate"><div className="score"><img src="/worlds/heart.svg" alt="" /><b><Count to={7.5} places={1} /></b><span>out of 10</span></div><ul>{([['Flavor', 80], ['Smoothness', 75], ['Battery', 75], ['Build quality', 70], ['Value for money', 60]] as [string, number][]).map(([t, n], i) => <li key={t} style={v({ '--i': i, '--n': `${n}%` })}><span>{t}</span><i><b /></i><em>{(n / 10).toFixed(1)}</em></li>)}</ul></div>;
const Simple: FC = () => <div className="s s-simple"><div className="label"><small>On the box</small><b>Nicotine, flavors, VG, PG</b></div><ol>{[['Nicotine', 'Not great', '#e0662f'], ['Flavors', 'Not named', '#8a8f9c'], ['Vegetable glycerin', 'Low concern', '#5f59cc'], ['Propylene glycol', 'Low concern', '#5f59cc']].map(([t, l, c], i) => <li key={t} style={v({ '--i': i, '--c': c })}><i /><b>{t}</b><span>{l}</span></li>)}</ol><div className="meter">{Array.from({ length: 10 }, (_, i) => <i key={i} className={i < 5 ? 'on' : ''} style={v({ '--i': i })} />)}</div></div>;
const STATES = 'AK0,0 ME11,0 VT10,1 NH11,1 WA0,2 ID1,2 MT2,2 ND3,2 MN4,2 IL5,2 WI6,2 MI7,2 NY8,2 RI10,2 MA11,2 OR0,3 NV1,3 WY2,3 SD3,3 IA4,3 IN5,3 OH6,3 PA7,3 NJ8,3 CT9,3 CA0,4 UT1,4 CO2,4 NE3,4 MO4,4 KY5,4 WV6,4 VA7,4 MD8,4 DE9,4 AZ1,5 NM2,5 KS3,5 AR4,5 TN5,5 NC6,5 SC7,5 DC8,5 OK3,6 LA4,6 MS5,6 AL6,6 GA7,6 HI0,7 TX3,7 FL8,7'.split(' ').map((s) => { const m = s.match(/([A-Z]+)(\d+),(\d)/)!; return [m[1], +m[2], +m[3]] as [string, number, number]; });
const Map: FC = () => <div className="s s-map"><div>{STATES.map(([n, x, y]) => <i key={n} className={'ME VT OH UT CT LA GA'.includes(n) ? 'no' : 'RI MA IA PA NJ CA TX'.includes(n) ? 'some' : 'OR MN WI IN OK HI'.includes(n) ? 'un' : ''} style={v({ gridColumn: x + 1, gridRow: y + 1, '--i': x + y })}>{n}</i>)}</div><p>What each state allows</p></div>;
const Tongues: FC = () => <div className="s s-tongues"><div className="half day">{[0, 1, 2, 3].map((k) => <p key={k}>{['Hello', 'Привет', 'Hola', 'Bonjour', 'Olá', 'Halo', '你好', 'नमस्ते', 'হ্যালো'].map((_, i, a) => a[(i + k * 2) % a.length]).flatMap((w) => [w, w + ' ']).sort((x, y) => Number(x.endsWith(' ')) - Number(y.endsWith(' '))).map((w) => <span key={w}>{w}</span>)}</p>)}</div><div className="half night">{[0, 1, 2, 3].map((k) => <p key={k}>{['Hello', 'Привет', 'Hola', 'Bonjour', 'Olá', 'Halo', '你好', 'नमस्ते', 'হ্যালো'].map((_, i, a) => a[(i + k * 2) % a.length]).flatMap((w) => [w, w + ' ']).sort((x, y) => Number(x.endsWith(' ')) - Number(y.endsWith(' '))).map((w) => <span key={w}>{w}</span>)}</p>)}</div><i className="orb" /></div>;
const Pay: FC = () => <div className="s s-pay"><div className="cal"><b>Your calendar</b>{Array.from({ length: 31 }, (_, i) => <i key={i} className={i === 17 ? 'that' : ''}>{i + 1}</i>)}</div><div className="plastic"><i /><span>•••• •••• •••• 4242</span></div><div className="paid"><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="19" /><path d="m11 20.500 6.500 6.500L30 14" /></svg><div><b>Booked and paid</b><span>Friday, 11:00</span></div></div></div>;

/* ---------- A website that runs your business: Vero's private side ---------- */
const Remind: FC = () => <div className="s s-remind"><i className="moon" /><div className="note-up"><small>6:00 pm, the evening before</small><b>See you tomorrow at 11</b><p>Still good? One tap is enough.</p><span>I'll be there</span></div><div className="paid"><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="19" /><path d="m11 20.500 6.500 6.500L30 14" /></svg><div><b>Confirmed</b><span>And nobody had to write it</span></div></div></div>;
const Screen = ({ img, film }: { img?: string; film?: string }) => <div className="s s-screen"><div><p><i /><i /><i /></p>{film && !reducedMotion() ? <video src={`/play/${film}.mp4`} poster={`/play/${film}-p.webp`} autoPlay muted playsInline /> : <img {...screen(img ?? `${film}-e`, '(max-width: 900px) 92vw, 1000px')} alt="" />}</div></div>;
const Sign: FC = () => <Screen film="sign" />;
const Portal: FC = () => <Screen img="vw-portal" />;
const Messages: FC = () => <Screen img="vw-inbox" />;
const Clients: FC = () => <Screen img="vw-clients" />;
const Visits: FC = () => <Screen img="vw-visits" />;

/* ---------- An app and everything around it: SpySocial ---------- */
const Rays = () => <div className="rays" />;
const Phones: FC = () => <div className="s s-phones"><Rays /><Handset className="a"><img src={pic('p3')} alt="" /></Handset><Handset className="c"><img src={pic('p2')} alt="" /></Handset><Handset className="b"><img src={pic('p1')} alt="" /></Handset></div>;
/** Tenths of a second one round at the table takes. Prices.tsx keeps the scene up that long. */
export const ROUND = 110;
/** One round: people talk while five seconds run out, everyone votes, and the table learns whether it caught the spy. Every second round it doesn't. */
const SEATS = [['cyan', 'Do you go there often?'], ['lilac', 'Only with family.'], ['lime', 'Hmm. Suspicious.'], ['orange', 'Wait, go where?']];
const ROUNDS = [{ picks: [3, 3, 3, 1], out: 3, spy: 3 }, { picks: [1, 2, 1, 1], out: 1, spy: 0 }];
const Table: FC = () => {
  const [t, setT] = useState(reducedMotion() ? 99 : 0), root = useRef<HTMLDivElement>(null);
  useEffect(() => { if (reducedMotion()) return; const id = setInterval(() => { if (!root.current?.closest('.rest')) setT((n) => n + 1); }, 100); return () => clearInterval(id); }, []);
  const r = ROUNDS[Math.floor(t / ROUND) % 2], s = t % ROUND / 10, left = Math.min(5, Math.max(0, 5 - Math.floor(s - 0.6))), stage = s < 5.8 ? 'talk' : s < 8 ? 'vote' : 'end', won = r.out === r.spy;
  return <div ref={root} className={`s s-table at-${stage}`}><div className="lamp" />{SEATS.map(([a, text], i) => <div key={a} className={`seat${stage === 'end' && i === r.out ? ' out' : ''}${stage === 'end' && i === r.spy ? ' spy-was' : ''}`} style={v({ '--i': i })}>
    <img className={stage === 'end' && i === r.spy ? 'gone' : ''} src={`/worlds/agent-${a}.svg`} alt="" />{stage === 'end' && i === r.spy && <img className="sp flip" src="/worlds/agent-spy.svg" alt="" />}
    {stage === 'talk' && s > 0.7 + i * 1.05 && <span className="say">{text}</span>}
    {stage === 'vote' && <span className="vote"><i style={{ backgroundImage: `url(/worlds/agent-${SEATS[r.picks[i]][0]}.svg)` }} /></span>}
  </div>)}<div className="desk" /><p className={`clock${stage === 'talk' && left < 4 ? ' hurry' : ''}${stage === 'end' ? won ? ' won' : ' lost' : ''}`}>{stage === 'talk' ? <>0:0<b key={left}>{left}</b></> : stage === 'vote' ? 'Vote!' : won ? 'Spy caught!' : 'Wrong one!'}</p></div>;
};
const Site: FC = () => <div className="s s-site"><div className="tabs"><b>Home</b><b>News</b><b>Guides</b><b>Archive</b></div><div className="page one"><h4>Trust<br />no one<i>.</i></h4><img src="/worlds/agent-spy.svg" alt="" /></div><div className="page two"><h4>News</h4><ul><li><i style={v({ '--c': '#f39a1d' })} />Everything new in 2.2</li><li><i style={v({ '--c': '#d7263d' })} />SpySocial is out everywhere</li><li><i style={v({ '--c': '#3768d4' })} />How to play Spy Sketch</li></ul></div></div>;
const cloth = { hoodie: 'M70 34c8-16 52-16 60 0l34 14 30 92-27 9-15-44v95H48v-95l-15 44-27-9 30-92z', tee: 'M66 30c10 13 58 13 68 0l44 20 20 50-31 13-13-24v111H46V89l-13 24-31-13 20-50z' };
const Shop: FC = () => <div className="s s-shop"><div className="rail" />{([['hoodie', '#14161c', 'hoodie-back'], ['tee', '#f39a1d', 'tee-back'], ['hoodie', '#2d4f86', 'hoodie-back'], ['tee', '#14161c', 'tee-back']] as ['hoodie' | 'tee', string, string][]).map(([k, c, art], i) => <div key={i} className="hang" style={v({ '--i': i })}><svg viewBox="0 0 200 216"><path d="M100 6v10M100 16 60 36h80z" fill="none" stroke="#c9cfdb" strokeWidth="3.500" strokeLinejoin="round" /><path d={cloth[k]} fill={c} />{k === 'hoodie' && <path d="M72 34c4 26 52 26 56 0-8 34-48 34-56 0Z" fill="#000" opacity=".28" />}<path d="M152 105v95H140V84z" fill="#000" opacity=".16" /></svg><img src={`/packs/${art}.svg`} alt="" /></div>)}<p>The shop is open</p></div>;
const Prize: FC = () => <div className="s s-prize"><div className="burst" /><div className="envl"><i /></div><img src={pic('item')} alt="" /><div className="sparks">{Array.from({ length: 18 }, (_, i) => <i key={i} style={v({ '--i': i })} />)}</div></div>;
const Stores: FC = () => <div className="s s-stores"><Rays /><img src={pic('icon')} alt="" /><ol>{['Screens and texts ready', 'Sent for review', 'Approved'].map((t, i) => <li key={t} style={v({ '--i': i })}><svg viewBox="0 0 20 20"><path d="m4 10.500 4 4 8-9" /></svg>{t}</li>)}</ol><p><span className="store"><svg viewBox="0 0 384 512" fill="#fff"><path d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z" /></svg><span><small>Download on the</small><b>App Store</b></span></span><span className="store"><svg viewBox="0 0 512 512"><path fill="#00A0FF" d="M47 0C34 6.8 25.3 19.2 25.3 35.3v441.3c0 16.1 8.7 28.5 21.7 35.3l256.6-256L47 0z" /><path fill="#00E676" d="M325.3 234.3L104.6 13l280.8 161.2-60.1 60.1z" /><path fill="#FFC400" d="M472.2 225.6l-58.9-34.1-65.7 64.5 65.7 64.5 60.1-34.1c18-14.3 18-46.5-1.2-60.8z" /><path fill="#FF3A44" d="M104.6 499l280.8-161.2-60.1-60.1L104.6 499z" /></svg><span><small>GET IT ON</small><b>Google Play</b></span></span></p></div>;

export const SLIDES: Record<string, FC> = { first: First, pages: Pages, wall: Wall, inbox: Inbox, pocket: Pocket, address: Address, find: Find, rate: Rate, simple: Simple, map: Map, tongues: Tongues, pay: Pay, remind: Remind, sign: Sign, portal: Portal, messages: Messages, clients: Clients, visits: Visits, phones: Phones, table: Table, site: Site, shop: Shop, prize: Prize, stores: Stores };
