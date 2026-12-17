import { memo, type ReactNode } from 'react';
import { Status } from './Phone';
import { PARTS, type AnyKind } from './wish';

/* The small project on the phone's screen: a picture at its top that is always there, and six places that are only dashed lines until their part is ticked. */
const INK = '#14171f', PALE = '#e3e7ef', GREY = '#b9c0ce';
const t = (x: number, y: number, size: number, text: string, fill = INK, anchor: 'start' | 'middle' | 'end' = 'start') => <text x={x} y={y} fontSize={size} fontWeight={720} fill={fill} textAnchor={anchor}>{text}</text>;
const bar = (x: number, y: number, w: number, fill = PALE, h = 6) => <rect x={x} y={y} width={w} height={h} rx={h / 2} fill={fill} />;
const box = (x: number, y: number, w: number, h: number, fill = PALE, r = 6) => <rect x={x} y={y} width={w} height={h} rx={r} fill={fill} />;
const line = (d: string, stroke = INK, w = 3) => <path d={d} fill="none" stroke={stroke} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />;
const tick = (x: number, y: number, fill = '#1c854a') => <><circle cx={x} cy={y} r={8} fill={fill} />{line(`m${x - 3.6} ${y}l2.700 2.700 4.700-5`, '#fff', 2.2)}</>;
const star = (x: number, y: number, r = 6, fill = '#f5a300') => <path key={x} d={Array.from({ length: 10 }, (_, i) => { const a = Math.PI * (i / 5 - 0.5), k = i % 2 ? r * 0.45 : r; return `${i ? 'L' : 'M'}${(x + Math.cos(a) * k).toFixed(1)} ${(y + Math.sin(a) * k).toFixed(1)}`; }).join('') + 'z'} fill={fill} />;
const person = (x: number, y: number, r: number, c: string, skin = '#f0c9a4') => <><circle cx={x} cy={y} r={r} fill={c} /><circle cx={x} cy={y - r * 0.18} r={r * 0.36} fill={skin} /><path d={`M${x - r * 0.62} ${y + r * 0.78}a${r * 0.62} ${r * 0.56} 0 0 1 ${r * 1.24} 0 ${r} ${r} 0 0 1-${r * 1.24} 0z`} fill={skin} /></>;
const cookie = (x: number, y: number, r: number, i: number) => <g transform={`translate(${x} ${y}) scale(${r / 19})`}><circle r={19} fill={['#c98a4b', '#d9b06a', '#f0d774'][i]} />{[[-8, -7], [5, -10], [9, 3], [-3, 7], [0, -2]].map(([a, b]) => <circle key={a} cx={a} cy={b} r={2.8} fill={['#4d2a14', '#8a5a22', '#fff'][i]} />)}</g>;
const dog = (x: number, y: number, k: number, i: number, hi = false) => { const [a, b] = [['#d99a4e', '#8a5426'], ['#6d7386', '#33363f'], ['#f1e3cc', '#b98a56']][i]; return <g transform={`translate(${x} ${y}) scale(${k})`}><path d="M26 22q-18 4-16 34 2 16 14 12l8-26zM94 22q18 4 16 34-2 16-14 12l-8-26z" fill={b} /><path d="M60 12c24 0 36 16 36 40S80 94 60 94 24 76 24 52s12-40 36-40Z" fill={a} /><ellipse cx="60" cy="70" rx="18" ry="15" fill="#fff" opacity=".85" /><ellipse cx="60" cy="62" rx="8" ry="6" fill="#1b1c22" /><circle cx="44" cy="46" r="5" fill="#1b1c22" /><circle cx="76" cy="46" r="5" fill="#1b1c22" /><path d="M50 74q10 9 20 0" stroke="#1b1c22" strokeWidth="3" fill="none" strokeLinecap="round" />{hi && <path d="M54 77h12v8a6 6 0 0 1-12 0z" fill="#f2738c" />}</g>; };
const house = (x: number, y: number, k: number) => <g transform={`translate(${x} ${y}) scale(${k})`}><path d="M14 40h104v48H14z" fill="#fff" /><path d="M0 44 66 0l66 44z" fill="#b9460f" /><path d="M56 58h22v30H56z" fill="#5a2a12" /><path d="M26 54h18v16H26zM90 54h18v16H90z" fill="#9cc3dd" /></g>;
const globe = <>{box(0, 0, 74, 24, '#fff', 12)}<rect x="3" y="3" width="33" height="18" rx="9" fill={INK} />{t(19.500, 16, 11, 'EN', '#fff', 'middle')}{t(53, 16, 11, 'ES', '#555d6c', 'middle')}</>;
const bell = (x: number, y: number) => <>{line(`M${x - 7} ${y + 4}h14c-2-2-2-4-2-7a5 5 0 0 0-10 0c0 3 0 5-2 7zM${x - 1.500} ${y + 7.500}h3`, INK, 2)}</>;

/* Parts that more than one project has. Wide ones are 136 by 64, small ones 88 by 66, the one in the picture 74 by 24. */
const STARS = <>{[0, 1, 2, 3, 4].map((i) => star(16 + i * 14, 18))}{bar(10, 33, 68)}{bar(10, 45, 46)}</>;
const FIND = (w: number) => <>{box(8, 21, w - 16, 24, '#eef0f5', 12)}<circle cx={22} cy={32} r={5} fill="none" stroke={INK} strokeWidth={2.4} />{line('m26 36 3 3', INK, 2.4)}{bar(37, 30, w - 62, GREY)}</>;
const MAP = <><path d="M0 10A10 10 0 0 1 10 0h68a10 10 0 0 1 10 10v46a10 10 0 0 1-10 10H10A10 10 0 0 1 0 56z" fill="#cfe6c8" /><svg width="88" height="66"><path d="M-4 48 34 30l22 8 36-25M34-4v74" fill="none" stroke="#fff" strokeWidth="6" /></svg><path d="M60 12a11 11 0 0 1 11 11c0 8-11 19-11 19S49 31 49 23a11 11 0 0 1 11-11z" fill="#d7263d" /><circle cx="60" cy="23" r="4" fill="#fff" /></>;
const CARD = <><rect x="10" y="10" width="62" height="40" rx="6" fill="#2b4fd8" /><path d="M10 18h62v8H10z" fill="#14235f" />{bar(16, 38, 22, '#9db1f5', 5)}{tick(72, 48)}</>;
const BADGES = <>{['#f5a300', '#8a5cf6', '#1b84dd'].map((c, i) => <g key={c} transform={`translate(${18 + i * 26} ${i === 1 ? 28 : 34})`}><path d="m-6 6-3 18 9-5 9 5-3-18z" fill={c} opacity=".55" /><circle r={11} fill={c} />{star(0, 0, 6, '#fff')}</g>)}</>;
const PHOTOS = (w: number) => <>{['#f6c177', '#8fc7e8', '#d6b3f0'].slice(0, w > 100 ? 3 : 2).map((c, i) => <g key={c} transform={`translate(${8 + i * (w > 100 ? 41 : 37)} 9)`}><rect width={w > 100 ? 38 : 34} height={w > 100 ? 46 : 48} rx={6} fill={c} /><circle cx={25} cy={13} r={4.500} fill="#fff" /><path d={`M0 ${w > 100 ? 36 : 38}l11-13 9 9 6-5 ${w > 100 ? 12 : 8} 10v3a6 6 0 0 1-6 6H6a6 6 0 0 1-6-6z`} fill={['#b9460f', '#2d6f97', '#7a4fe0'][i]} /></g>)}</>;
const TIMES = <>{['9:00', '10:30', '1:00', '2:30', '4:00', '5:30'].map((x, i) => <g key={x}>{box(8 + (i % 3) * 41, 8 + Math.floor(i / 3) * 25, 38, 22, i === 1 ? '#5c7d35' : '#eef0f5')}{t(27 + (i % 3) * 41, 23 + Math.floor(i / 3) * 25, 11.5, x, i === 1 ? '#fff' : i === 4 ? '#8d95a5' : INK, 'middle')}</g>)}</>;
const DAY = (c: string) => <>{box(16, 10, 56, 46, '#eef0f5')}<path d="M16 16a6 6 0 0 1 6-6h44a6 6 0 0 1 6 6v7H16z" fill={c} />{line('M29 6v8M59 6v8', INK, 3)}{[0, 1, 2, 3].map((i) => <circle key={i} cx={25 + i * 12.500} cy={32} r={3} fill={GREY} />)}<circle cx={25} cy={45} r={3} fill={GREY} />{tick(56, 46)}</>;
const SIGN = <>{person(44, 24, 14, '#2b4fd8')}{box(18, 44, 52, 14, INK, 7)}{t(44, 54.500, 10, 'Sign in', '#fff', 'middle')}</>;
const CHAT = <>{box(8, 8, 76, 20, '#eef0f5', 10)}{t(17, 22, 11, 'Park at 5?')}{box(62, 34, 66, 20, '#7a4fe0', 10)}{t(95, 48, 11, "We're in!", '#fff', 'middle')}</>;
const NEWS = <>{box(0, 0, 74, 24, '#fff', 12)}{bell(16, 11)}{t(30, 16, 11, '2 new')}</>;
const HELLO = <><path d="M0 0h300v94H0z" fill="#2b4fd8" /><path d="M0 70q70-40 150-10t150-20v54H0z" fill="#3f66f2" />{t(22, 62, 42, 'Hello', '#fff')}<g transform="translate(138 24)">{[['#f39a1d', 10], ['#6f9a3e', 10], ['#5a50d0', 7], ['#12909d', 6], ['#8a5cf6', 4], ['#58b82c', 4], ['#1b84dd', 4]].reduce<{ y: number; out: ReactNode[] }>((a, [c, h]) => ({ y: a.y + +h, out: [...a.out, <path key={c} d={`M0 ${a.y}h7v${h}H0z`} fill={`${c}`} />] }), { y: 0, out: [] }).out}</g></>;

/** For each kind: the picture at the top, drawn with what is ticked, and the six parts. `low` has the two wide ones at the bottom. */
const DRAW: Record<AnyKind, { low?: boolean; top: (on: boolean[]) => ReactNode; parts: ReactNode[] }> = {
  any: {
    top: () => HELLO,
    parts: [PHOTOS(136), TIMES, CARD, SIGN, MAP, <>{box(0, 0, 74, 24, '#fff', 12)}<circle cx="14" cy="11" r="4.500" fill="none" stroke={INK} strokeWidth="2.200" />{line('m17.500 14.500 3 3', INK, 2.2)}{bar(27, 9, 36, GREY)}</>],
  },
  app: { top: () => HELLO, parts: [PHOTOS(136), CHAT, CARD, SIGN, MAP, NEWS] },
  site: {
    top: () => <><path d="M0 0h300v94H0z" fill="#cfe3f2" /><circle cx="34" cy="30" r="13" fill="#ffd27a" /><path d="M0 94V80q80-20 160-6t140-8v28z" fill="#8fae6b" />{house(84, 14, 0.78)}{line('M214 78V62M236 76V58', '#6b4a2a', 4)}<circle cx="214" cy="56" r="11" fill="#5f8a45" /><circle cx="236" cy="53" r="13" fill="#6f9a3e" /></>,
    parts: [PHOTOS(136), <>{[['Small job', '$40'], ['Big job', '$95'], ['Full day', '$320']].map(([a, b], i) => <g key={a}>{t(10, 19 + i * 18, 12, a, '#434a5b')}{t(126, 19 + i * 18, 12, b, '#b9460f', 'end')}{i < 2 && <path d={`M10 ${24.500 + i * 18}h116`} stroke={PALE} />}</g>)}</>, STARS, DAY('#b9460f'), <>{box(8, 8, 72, 12, '#eef0f5', 4)}{box(8, 24, 72, 12, '#eef0f5', 4)}{bar(12, 12, 28, GREY, 4)}{bar(12, 28, 40, GREY, 4)}{box(8, 42, 72, 16, '#ffb938', 5)}{t(44, 53.500, 10, 'Send', INK, 'middle')}</>, globe],
  },
  booking: {
    low: true,
    top: () => <><path d="M0 0h300v94H0z" fill="#dfe8cc" /><path d="M0 78h300v16H0z" fill="#b9c99a" /><circle cx="76" cy="38" r="28" fill="#f9fcf3" stroke="#5c7d35" strokeWidth="5" />{line('M62 46 84 24M74 52l16-16', '#d5e3c0', 4)}<path d="M128 30h26a7 7 0 0 1 7 7v19h-40V37a7 7 0 0 1 7-7z" fill="#c96a4a" /><path d="M114 54h54v12h-54z" fill="#a9502f" /><path d="M138 66h6v14h-6zM126 80h30v5h-30z" fill="#4a4036" /><g transform="translate(85 18) scale(.75)"><path d="M208 60h22l-3 24h-16z" fill="#c98a4b" />{line('M219 60V38M219 52l-12-12M219 48l13-14', '#5c7d35', 5)}<circle cx="205" cy="38" r="6" fill="#6f9a3e" /><circle cx="219" cy="33" r="7" fill="#5c7d35" /><circle cx="234" cy="33" r="6" fill="#6f9a3e" /></g></>,
    parts: [TIMES, <>{['M', 'T', 'W', 'T', 'F'].map((d, i) => <g key={i}>{t(20 + i * 24, 16, 10, d, '#6a7180', 'middle')}{box(10 + i * 24, 22, 20, 34, '#eef0f5', 4)}</g>)}{box(10, 26, 20, 12, '#5c7d35', 4)}{box(34, 36, 20, 16, '#e0a33a', 4)}{box(58, 24, 20, 10, '#5c7d35', 4)}{box(82, 30, 20, 20, '#c96a4a', 4)}{box(106, 40, 20, 12, '#5c7d35', 4)}</>, CARD, <><path d="M14 20h52v34H14z" fill="#eef0f5" />{line('m14 20 26 19 26-19M14 20h52v34H14z', INK, 2.400)}<circle cx="67" cy="19" r="9" fill="#d7263d" />{t(67, 23, 11, '1', '#fff', 'middle')}</>, <>{bar(10, 11, 68)}{bar(10, 22, 52)}{line('M14 46c6-14 12-12 9-2s8 2 12-4 4 8 10 3 8-5 13-1', '#2b4fd8', 2.600)}<path d="M10 55h68" stroke={GREY} strokeWidth="1.500" /></>, <>{box(0, 0, 74, 24, '#fff', 12)}{person(13, 12, 9, '#5c7d35')}{t(27, 16, 11, 'Hi, Mia')}</>],
  },
  shop: {
    top: () => <><path d="M0 0h300v94H0z" fill="#ffe9d6" /><path d="M0 76h300v18H0z" fill="#e9b98a" />{cookie(54, 56, 25, 0)}{cookie(112, 56, 25, 1)}{cookie(170, 56, 25, 2)}<path d="M214 46h56v38h-56z" fill="#fff" /><path d="M210 40h64v10h-64z" fill="#d7263d" /><path d="M238 40h8v44h-8z" fill="#d7263d" />{Array.from({ length: 10 }, (_, i) => <path key={i} d={`M${i * 30} 0h30v12a15 9 0 0 1-30 0z`} fill={i % 2 ? '#fff' : '#d7263d'} />)}</>,
    parts: [<>{cookie(33, 32, 22, 0)}{t(64, 23, 12, 'Choco')}{t(64, 38, 12, '$4', '#d7263d')}{box(64, 44, 62, 14, '#ffb938', 5)}{t(95, 54.500, 10, 'Add', INK, 'middle')}</>, <>{line('M10 14h8l7 26h24l6-19H21', INK, 3.200)}<circle cx="28" cy="50" r="4" fill={INK} /><circle cx="46" cy="50" r="4" fill={INK} /><circle cx="54" cy="15" r="9" fill="#d7263d" />{t(54, 19, 11, '3', '#fff', 'middle')}{t(126, 25, 15, '$13', INK, 'end')}{box(74, 34, 52, 20, INK, 6)}{t(100, 48, 11, 'Pay', '#fff', 'middle')}</>, FIND(88), <><path d="M8 20h40v28H8z" fill="#d7263d" /><path d="M48 28h16l12 11v9H48z" fill="#f08a6a" /><path d="M53 32h9l7 7H53z" fill="#fff" /><circle cx="22" cy="50" r="6" fill={INK} /><circle cx="61" cy="50" r="6" fill={INK} /></>, STARS, <>{box(0, 0, 74, 24, '#2b1c4d', 7)}{line('M56 0v24', '#ffb938', 3)}{t(8, 16, 11, '$25 gift', '#fff')}</>],
  },
  community: {
    low: true,
    top: (on) => <><path d="M0 0h300v94H0z" fill="#e0d6fb" /><path d="M0 66q90-24 170-6t130-10v44H0z" fill="#b9a2f2" />{dog(6, 32, 0.68, 1)}{dog(152, 32, 0.68, 2)}{dog(64, 8, 0.96, 0, on[1])}</>,
    parts: [<>{box(0, 0, 54, 64, '#e9e1fd', 10)}{dog(1, 11, 0.44, 0)}{t(62, 22, 13, 'Biscuit')}{bar(62, 30, 62)}{bar(62, 41, 42)}</>, CHAT, MAP, PHOTOS(88), BADGES, NEWS],
  },
  tracker: {
    top: (on) => { const n = 2 + on.filter(Boolean).length, dark = on[5], ink = dark ? '#fff' : '#0b3f47'; return <><path d="M0 0h300v94H0z" fill={dark ? '#0f2a3d' : '#cdeef0'} />{dark ? <path d="M250 50a13 13 0 1 0 13 17 11 11 0 0 1-13-17z" fill="#ffe08a" /> : <circle cx="253" cy="64" r="13" fill="#ffc861" />}<path d="M24 14h48l-6 66a5 5 0 0 1-5 4H35a5 5 0 0 1-5-4z" fill="#fff" opacity={dark ? 0.2 : 0.85} /><g className="water" style={{ transform: `scaleY(${n / 8})` }}><path d="M25.500 20h45l-5.500 59a4 4 0 0 1-4 4H35a4 4 0 0 1-4-4z" fill="#19a7b8" /></g>{t(92, 60, 46, `${n}`, ink)}{t(122, 60, 13, 'of 8 glasses', ink)}{t(92, 78, 12, n > 7 ? 'All done today' : 'Drink up', dark ? '#8fd6df' : '#0b6672')}</>; },
    parts: [<>{[0, 1, 2, 3, 4].map((i) => <g key={i} transform={`translate(${11 + i * 24} 10)`}><path d="M0 0h17l-2 24H2z" fill={i < 4 ? '#19a7b8' : '#dfe6ec'} /></g>)}{t(11, 53, 12, '+ Add a glass', '#0b7f8c')}</>, <>{[20, 31, 16, 36, 27, 33, 44].map((h, i) => box(10 + i * 17, 56 - h, 13, h, i === 6 ? '#0b7f8c' : '#a9dbe0', 4))}</>, <><circle cx="44" cy="32" r="21" fill="#eef0f5" /><circle cx="44" cy="32" r="21" fill="none" stroke="#0b7f8c" strokeWidth="4" />{line('M44 20v12l8 5', INK, 3)}</>, BADGES, <>{line('M20 30a34 34 0 0 1 48 0M28 39a22 22 0 0 1 32 0', GREY, 4)}<circle cx="44" cy="49" r="4" fill={GREY} />{line('M26 14 62 54', '#d7263d', 3.600)}{tick(72, 52)}</>, <>{box(0, 0, 74, 24, '#0b1620', 12)}{t(11, 16, 11, 'Dark', '#fff')}{box(44, 4, 26, 16, '#19a7b8', 8)}<circle cx="62" cy="12" r="6" fill="#fff" /></>],
  },
  game: {
    low: true,
    top: () => <><path d="M0 0h300v94H0z" fill="#271a52" />{[[18, 16], [60, 70], [112, 14], [160, 72], [196, 22], [276, 78], [204, 84], [94, 84]].map(([x, y], i) => <circle key={x} cx={x} cy={y} r={i % 2 ? 1.5 : 2.2} fill="#fff" />)}<circle cx="46" cy="42" r="19" fill="#e0a33a" /><path d="M29 34q17 8 34 0M28 48q18 8 35-2" fill="none" stroke="#f6cf85" strokeWidth="4" /><circle cx="148" cy="46" r="26" fill="#f08a12" /><ellipse cx="148" cy="46" rx="42" ry="10" fill="none" stroke="#ffd56b" strokeWidth="5" transform="rotate(-16 148 46)" /><path d="M122 46a26 26 0 0 1 52 0z" fill="#f08a12" transform="rotate(-16 148 46)" /><circle cx="232" cy="62" r="13" fill="#d7563d" /><circle cx="228" cy="58" r="3" fill="#a93a26" /><circle cx="237" cy="66" r="2" fill="#a93a26" /></>,
    parts: [<>{t(10, 19, 11.5, 'Hottest planet?')}{box(8, 26, 58, 14)}{box(70, 26, 58, 14, '#1c854a')}{box(8, 43, 58, 14)}{box(70, 43, 58, 14)}{t(37, 36.500, 10, 'Mars', INK, 'middle')}{t(99, 36.500, 10, 'Venus', '#fff', 'middle')}{t(37, 53.500, 10, 'Earth', INK, 'middle')}{t(99, 53.500, 10, 'Saturn', INK, 'middle')}</>, <>{person(24, 32, 15, '#7a4fe0')}{person(53, 32, 15, '#1b84dd', '#8d5a3a')}{person(82, 32, 15, '#58b82c', '#d9a066')}<circle cx="111" cy="32" r="14" fill="none" stroke={GREY} strokeWidth="2.500" strokeDasharray="4 4" />{line('M111 26v12M105 32h12', '#6a7180', 2.600)}</>, <>{box(10, 34, 21, 24, '#b9c0ce', 3)}{box(33.500, 22, 21, 36, '#f5a300', 3)}{box(57, 41, 21, 17, '#c98a4b', 3)}{star(44, 12, 7)}{t(44, 44, 13, '1', '#fff', 'middle')}</>, BADGES, <>{box(16, 8, 46, 34, '#f08a12', 6)}{box(22, 14, 46, 34, '#271a52', 6)}{t(45, 36, 14, '+10', '#fff', 'middle')}{box(44, 43, 36, 16, '#ffb938', 8)}{t(62, 54.500, 10.5, '$2', INK, 'middle')}</>, <>{box(0, 0, 74, 24, '#fff', 12)}<circle cx="15" cy="12" r="6.500" fill="none" stroke="#d7263d" strokeWidth="2.400" />{line('M15 8.500V12l2.500 1.500', '#d7263d', 2)}{t(30, 16, 11.5, '0:12')}</>],
  },
};
const HIGH = [[10, 104, 136, 64], [154, 104, 136, 64], [10, 176, 88, 66], [106, 176, 88, 66], [202, 176, 88, 66], [216, 10, 74, 24]], LOW = [[10, 178, 136, 64], [154, 178, 136, 64], [10, 104, 88, 66], [106, 104, 88, 66], [202, 104, 88, 66], [216, 10, 74, 24]];

/** A phone on which a project of this kind comes together, part by part. The button on its screen takes the parts to the form. */
export default memo(function Build({ kind, title, on, toggle, go }: { kind: AnyKind; title: string; on: boolean[]; toggle: (i: number) => void; go: () => void }) {
  const d = DRAW[kind], n = on.filter(Boolean).length;
  return <>
    <i className="key k1" /><i className="key k2" /><i className="key k3" /><i className="key k4" />
    <div className="mock-glass"><div className="mock-screen">
      <svg className="mock-bar" viewBox="0 0 402 56" aria-hidden><Status c="#fff" /></svg><i className="island" />
      <strong>{title}</strong>
      {/* A tap on the picture ticks a part too. The buttons below are the same for the keyboard and for screen readers. */}
      <svg key={kind} className={`made${n === 6 ? ' whole' : ''}`} viewBox="0 0 300 252" aria-hidden>
        {d.top(on)}
        {(d.low ? LOW : HIGH).map(([x, y, w, h], i) => <g key={i} className="part" transform={`translate(${x} ${y})`} onClick={() => toggle(i)}>{on[i] ? <g className="in">{i < 5 && <rect width={w} height={h} rx={10} fill="#fff" />}{d.parts[i]}</g> : <g className="out"><rect x={0.75} y={0.75} width={w - 1.5} height={h - 1.5} rx={i < 5 ? 10 : 12} /><path d={`M${w / 2 - 5} ${h / 2}h10M${w / 2} ${h / 2 - 5}v10`} /></g>}</g>)}
      </svg>
      <div className="todos" role="group" aria-label="Pick what you need">{PARTS[kind].parts.map(([label], i) => <button type="button" key={label} className="todo" role="checkbox" aria-checked={on[i]} onClick={() => toggle(i)}><i />{label}</button>)}</div>
      <button type="button" className="cta" onClick={go}><span>{n ? `${n} of 6 selected` : 'Pick parts, or just write'}</span><svg viewBox="0 0 24 24" aria-hidden><path d="M4 12h15M13 6l6 6-6 6" /></svg></button>
    </div></div>
  </>;
});
