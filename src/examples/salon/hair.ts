/**
 * The hair that frames the page. Two curtains of flat ribbons fall from a parting at the top, and the page is the face between them.
 * The hair type decides what it is made of and how it moves, and runs through it from the roots to the tips. Every service then works on that hair, a finger or the mouse combs through it, and color runs down the same way.
 * Drawn on one canvas, which lives between the top bar and the footer and can't be seen anywhere else. It stands still, and costs nothing, when nobody touches it.
 */
export type Style = 'long' | 'cut' | 'fringe' | 'color' | 'curls' | 'blow' | 'braids' | 'tied';
export type Shade = 'ginger' | 'ink' | 'candy' | 'straw';
export const SHADES: Record<Shade, string[]> = {
  ginger: ['#8f1d14', '#d93a1e', '#f0642b', '#f9a03f', '#c42a1c', '#ffc765'],
  ink: ['#101333', '#1f2c6b', '#2f55b8', '#5f9be0', '#171d4d', '#a9d3f2'],
  candy: ['#7a1450', '#d62f7f', '#f2699f', '#f9a6c0', '#a81f6b', '#c9a3ef'],
  straw: ['#8a5410', '#c98a22', '#eab646', '#f7d77f', '#a96d18', '#fff0b8'],
};

export type Kind = 'straight' | 'wavy' | 'curly' | 'coily';

/**
 * What a piece of hair looks like and how it moves. Sizes are for a lock 60 px wide.
 * `wave` is how far it swings to the side, `turns` how often in 100 px. With `helix` that becomes a spiral with a front and a back, with `coil` a cloud of little coils, `full` wide.
 * `curl`, `radius` and `inward` roll the tip, `blunt` cuts all of them off on one line, `apart` is how much neighbors differ.
 * `hold` and `drag` are the spring, with `sheet` the locks swing as one, with `bob` they stretch and bounce, with `flow` the waves wander.
 */
interface Look { len: number; wave: number; turns: number; apart: number; helix: number; coil: number; full: number; curl: number; inward: number; fringe: number; braid: number; radius: number; spread: number; blunt: number; hold: number; drag: number; sheet: number; bob: number; flow: number }
const LONG: Look = { len: 0.84, wave: 10, turns: 0.18, apart: 1.1, helix: 0, coil: 0, full: 1, curl: 3.6, inward: 0, fringe: 0, braid: 0, radius: 1, spread: 1, blunt: 0, hold: 46, drag: 5.2, sheet: 0, bob: 0, flow: 0 };
const PLAIT: Partial<Look> = { len: 0.9, wave: 0, curl: 0.4, braid: 1, spread: 1 };
/** The hair of somebody who hasn't said what theirs is like. */
const ANY: Record<Style, Partial<Look>> = {
  long: {},
  cut: { len: 0.5, wave: 0, curl: 1.5, inward: 1, radius: 1.5, spread: 1.04 },
  fringe: { len: 0.74, wave: 4, curl: 2, inward: 1, fringe: 1 },
  color: { len: 0.86, wave: 12, curl: 3.2 },
  curls: { len: 0.78, wave: 30, turns: 0.47, curl: 6.2, radius: 1.15, spread: 1.1 },
  blow: { len: 0.7, wave: 16, curl: 2.6, radius: 2, spread: 1.16 },
  braids: PLAIT,
  tied: { len: 1.2, wave: 0, curl: 0 },
};
/** Every type, and what each service makes of it. */
const KINDS: Record<Kind, Partial<Look> & { on: Partial<Record<Style, Partial<Look>>> }> = {
  straight: { len: 0.9, wave: 0, apart: 0.2, curl: 0.2, blunt: 1, hold: 26, drag: 3, sheet: 1, on: {
    cut: { len: 0.54, curl: 0.7, inward: 1, radius: 1.5 }, fringe: { len: 0.82, fringe: 1 }, curls: { len: 0.8, wave: 12, turns: 0.3, curl: 3.4, blunt: 0, radius: 1.2 }, blow: { len: 0.74, wave: 7, curl: 1.9, blunt: 0.2, radius: 2.1, spread: 1.16 }, braids: { ...PLAIT, blunt: 0 } } },
  wavy: { len: 0.86, wave: 21, turns: 0.42, apart: 0.3, curl: 2.6, radius: 0.9, hold: 28, drag: 3.2, sheet: 0.3, flow: 1, on: {
    cut: { len: 0.56, curl: 1.8 }, fringe: { len: 0.76, fringe: 1 }, curls: { len: 0.76, wave: 27, turns: 0.56, curl: 5.4 }, blow: { len: 0.74, wave: 30, turns: 0.34, curl: 3, radius: 1.8, spread: 1.16 }, braids: { ...PLAIT, wave: 21, curl: 2 } } },
  curly: { len: 0.8, wave: 31, turns: 1.55, apart: 2.3, helix: 1, curl: 1, radius: 0.5, hold: 62, drag: 2.3, bob: 1, on: {
    cut: { len: 0.54 }, fringe: { len: 0.72, fringe: 1 }, curls: { len: 0.7, wave: 36, turns: 1.75, spread: 1.12 }, blow: { len: 0.74, wave: 40, turns: 1.05, spread: 1.2 }, braids: { ...PLAIT, wave: 31, curl: 4.6 } } },
  coily: { len: 0.78, wave: 0, turns: 1.2, apart: 0.4, coil: 1, curl: 0.4, hold: 150, drag: 3.2, bob: 0.4, on: {
    cut: { len: 0.5, full: 0.62 }, fringe: { len: 0.66, fringe: 1 }, curls: { len: 0.66, full: 1.1, coil: 1.14 }, blow: { len: 0.82, full: 1.4, coil: 1.3, spread: 1.16 }, braids: { ...PLAIT, full: 0.5 } } },
};
const lookOf = (s: Style, k: Kind | null): Look => k ? { ...LONG, ...KINDS[k], ...KINDS[k].on[s] } : { ...LONG, ...ANY[s] }, KEYS = Object.keys(LONG) as (keyof Look)[];
export interface Frame { /** Half the width of the face, where it starts, how far below that it is widest, and where long hair ends. */ half: number; top: number; arch: number; end: number }

const NODES = 12, STEPS = 64, MOST = 190, TURN = 16, ALL = MOST + TURN + 1, RIBBONS = 6, PATTERN = [0, 2, 1, 3, 4, 5, 1, 2, 0, 4, 3, 2], PUFFS = 10, TAU = Math.PI * 2;
const mix = (a: number, b: number, t: number) => a + (b - a) * t, clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), smooth = (t: number) => { const c = clamp(t); return c * c * (3 - 2 * c); };
const noise = (n: number) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
const blend = (a: Frame, b: Frame, t: number): Frame => ({ half: mix(a.half, b.half, t), top: mix(a.top, b.top, t), arch: mix(a.arch, b.arch, t), end: mix(a.end, b.end, t) });

/** `d` and `v` push it to the side, `b` and `u` stretch it. The rest is its shape right now: the middle line, the way across it, how wide it is, and whether one sees its front (1), its back (2) or nothing (0). */
interface Lock { side: 1 | -1; j: number; at: number; w: number; len: number; dir: 1 | -1; d: Float32Array; v: Float32Array; b: number; u: number; x: Float32Array; y: Float32Array; ax: Float32Array; ay: Float32Array; thin: Float32Array; mx: Float32Array; my: Float32Array; sees: Uint8Array; steps: number; total: number }

export function hair(canvas: HTMLCanvasElement, still: boolean) {
  const g = canvas.getContext('2d')!;
  let W = 0, H = 0, dpr = 1, page = 0, locks: Lock[] = [], raf = 0, last = 0, awake = 0, scroll = 0, gone = false;
  // Every stretch of the hair, from the roots to the tips, has a look of its own and one it is becoming. A new type runs down from `run` 0 to 1.
  let to = lookOf('long', null), kind: Kind | null = null, run = 1, flow = 0, boing = false;
  const look = Array.from({ length: NODES }, () => ({ ...to })), aim: Look[] = look.map(() => to), root = look[0], mid = look[5], tip = look[NODES - 1];
  let rest: Frame = { half: 300, top: 120, arch: 300, end: 700 }, goal = rest, band: Frame | null = null, frame = rest, open = 1;
  let shade: string[] = SHADES.ginger, old = shade, dye = 1, gust = 0, first = true;
  const hand = { x: -999, y: -999, vx: 0, vy: 0, t: 0 };

  /** On a phone's home page the hair stays at the top of the page. While booking it draws back to a band that stays, everywhere else it frames all of the page. */
  const stays = () => W >= 700, wide = () => clamp(W / 1100, 0.3), ROLL = 150;
  const size = () => {
    W = innerWidth; H = canvas.clientHeight || innerHeight; dpr = Math.min(devicePixelRatio || 1, W > 1000 ? 1.5 : 2);
    // Setting the size clears the canvas, so only when it really changed.
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0); }
    const w = W < 700 ? 46 : clamp(W * 0.042, 46, 84), room = W < 700 ? 5 : Math.ceil(Math.max(W / 2 - goal.half, 260) / w) + 1;
    const n = Math.min(room, 11), list = (n: number) => new Float32Array(n);
    if (locks.length !== n * 2 || locks[0]?.w !== w) { puffs.clear(); locks = ([1, -1] as const).flatMap((side) => Array.from({ length: n }, (_, j) => ({ side, j, at: (j + 0.5) * w, w, len: 1 - 0.09 * j + 0.13 * noise(j * 3.3 + side), dir: (j % 2 ? -1 : 1) as 1 | -1, d: list(NODES), v: list(NODES), b: 0, u: 0, x: list(ALL), y: list(ALL), ax: list(ALL), ay: list(ALL), thin: list(ALL), mx: list(ALL), my: list(ALL), sees: new Uint8Array(ALL), steps: STEPS, total: 0 }))); }
    wake();
  };

  /** The edge of the face: from the parting, over the forehead and straight down. Gives the place and the way outwards. */
  const C = { x: 0, y: 0, nx: 0, ny: 0 }, around = () => Math.hypot(frame.half, frame.arch) * 1.12, /** Where a braid begins. On a phone higher up and in smaller steps, so there is something to see of it. */ knot = () => around() * (stays() ? 1 : 0.86);
  const edge = (s: number, top: number) => {
    const { half: f, arch: a } = frame, along = around();
    if (s >= along) { C.x = f; C.y = top + a + (s - along); C.nx = 1; C.ny = 0; return; }
    const t = Math.max(0, s) / along, u = 1 - t, x1 = f * 0.5, y1 = a * 0.06, y2 = a * 0.42;
    C.x = 3 * u * u * t * x1 + 3 * u * t * t * f + t * t * t * f; C.y = top + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * a;
    const dx = 3 * u * u * x1 + 6 * u * t * (f - x1), dy = 3 * u * u * y1 + 6 * u * t * (y2 - y1) + 3 * t * t * (a - y2), l = Math.hypot(dx, dy) || 1;
    C.nx = (dy / l) * smooth(t * 5); C.ny = -dx / l;
  };

  /** A soft line through the pushed points, so a lock bends and never breaks. */
  const curve = (d: Float32Array, i: number, f: number) => { const n = NODES - 1, a = d[Math.max(0, i - 1)], b = d[i], c = d[Math.min(n, i + 1)], e = d[Math.min(n, i + 2)]; return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - e + f * (3 * (b - c) + e - a))); };
  /** Three locks that swing from side to side, each a third later than the one before: a braid. */
  const braidAt = (l: Lock, s: number, from: number) => { const t = (s - from) / (l.w * (stays() ? 0.78 : 0.5)) + (l.j * TAU) / 3; return { x: Math.sin(t), z: Math.sin(t * 2) }; };
  /** How wide the cloud is. Coils further out are not there. */
  const cloud = () => mid.full * (W < 700 ? 190 : clamp(W * 0.2, 150, 460));

  /** Works out one lock: its middle line, and at every step the way to its sides. All its ribbons lie next to each other along that way. */
  function trace(l: Lock) {
    const top = frame.top - scroll, along = around(), k = l.w / 60, braid = l.j < 3 ? mid.braid : 0, hide = l.j > 2 ? mid.braid : 0;
    const own = mix(mix(l.len, 1, braid), 1 - 0.012 * l.j, tip.blunt), bottom = frame.end * tip.len * own * (1 - hide * 0.25) - (stays() ? 0 : braid * 26);
    const full = Math.max(along * 0.7, along + bottom - top - frame.arch), total = l.total = full * (1 + l.b);
    const n = l.steps = Math.round(clamp(Math.max(mid.helix, root.helix, tip.helix) * (1 - braid) * full * Math.max(mid.turns, tip.turns) / k * 0.095, STEPS, MOST)), cx = W / 2, bar = l.w * mid.spread, phase = l.j * mid.apart + (l.side > 0 ? 0 : 0.8) + flow;
    let hx = 0, hy = 0, a = phase;
    for (let i = 0; i <= n; i++) {
      const t = i / n, s = t * total, q = t * (NODES - 1), m = Math.min(NODES - 2, Math.floor(q)), f = q - m, A = look[m], B = look[m + 1];
      const turns = mix(A.turns, B.turns, f) / k, free = 1 - braid, spiral = mix(A.helix, B.helix, f), helix = spiral * free * smooth(s / along * 4 - 0.15), coil = Math.min(1, mix(A.coil, B.coil, f)) * free;
      const swing = mix(A.wave, B.wave, f) * k * mix(smooth(s / along - 0.25), smooth(s / along * 4 - 0.15), Math.max(spiral, A.flow)) * (1 - l.b * 0.5) * (1 - helix * smooth(t * 5 - 4) * 0.7) * free;
      a += (TAU * turns * full) / n / 100; const sin = Math.sin(a), cos = Math.cos(a);
      edge(s, top);
      let at = l.at * mid.spread * (1 + coil * 0.42 * Math.sin(Math.PI * t * 0.94)), room = 1;
      if (braid > 0.001) { const p = braidAt(l, s, knot()), m = braid * smooth((s - knot() * 0.75) / (knot() * 0.5)); at = mix(at, l.w * 0.62 + p.x * l.w * 0.56, m); room = mix(1, 0.8, m); }
      // Waves lean outwards, away from the words.
      const x = at + swing * sin + (1 - helix) * Math.max(0, swing - 10 * k) * 0.6, down = swing * helix * 0.5 * cos, nx = l.side * C.nx, ny = C.ny, tx = -l.side * C.ny, ty = C.nx;
      const push = cx + l.side * C.x + curve(l.d, m, f);
      l.mx[i] = push + nx * at; l.my[i] = C.y + ny * at; l.x[i] = push + nx * x + tx * down; l.y[i] = C.y + ny * x + ty * down;
      // Flat hair is wide across, a spiral is wide along itself.
      const across = bar * room * (1 - helix), length = Math.min(88 / turns, l.w * 1.6) * helix * (1 + l.b) * mix(0.5, 1, Math.abs(cos)) * (1 - smooth(t * 10 - 9) * 0.85);
      l.ax[i] = nx * across + tx * length; l.ay[i] = ny * across + ty * length; l.thin[i] = 1 - coil * 0.4;
      l.sees[i] = coil > 0.8 ? 0 : cos < mix(-1.01, 0, smooth(helix * 2.2 - 1.2)) ? 2 : 1;
      if (!i) l.x[0] -= l.side * 1.5; // Both sides overlap a little, so the parting has no seam.
      if (i === n) { hx = l.x[n] - l.x[n - 1]; hy = l.y[n] - l.y[n - 1]; }
    }
    // The tip rolls up. All ribbons of a lock turn around the same point, so the roll stays a neat one.
    const dir = tip.inward > 0.5 ? -l.side : l.side * l.dir, R = l.w * 0.72 * tip.radius * (stays() ? 1 : 0.85 - tip.inward * 0.35) * (0.85 + 0.4 * noise(l.j * 5.1)), turn = tip.curl * (1 - braid * 0.6 * (tip.curl < 1 ? 1 : 0)), h0 = mix(Math.atan2(hx, hy || 1), 0, tip.helix * (1 - braid));
    let x = l.x[n], y = l.y[n], h = h0; const ax = l.ax[n], ay = l.ay[n], see = tip.helix * (1 - braid) > 0.6 ? 0 : l.sees[n], wide = Math.hypot(ax, ay) * l.side;
    for (let i = 1; i <= TURN; i++) {
      const t = i / TURN, step = (R * (1 - 0.5 * t) * turn) / TURN + 1.6 * mix(1, 0.25, tip.blunt), m = smooth(t * 3), small = wide * (1 - 0.5 * t);
      h += (dir * turn) / TURN; x += Math.sin(h) * step; y += Math.cos(h) * step;
      l.x[n + i] = x; l.y[n + i] = y; l.ax[n + i] = mix(ax, Math.cos(h) * small, m); l.ay[n + i] = mix(ay, -Math.sin(h) * small, m); l.thin[n + i] = l.thin[n] * Math.pow(1 - t, mix(0.7, 0.04, tip.blunt)); l.sees[n + i] = see;
    }
    // What lies outside the canvas isn't drawn.
    const far = l.w * 1.6;
    for (let i = 0; i <= n + TURN; i++) if (l.x[i] < -far || l.x[i] > W + far || l.y[i] < -far || l.y[i] > H + far) l.sees[i] = 0;
  }
  /** Adds the side of a ribbon to the path, rounded through the middle of every two points. */
  function side(l: Lock, from: number, upto: number, o: number, half: number, start: boolean) {
    const n = Math.abs(upto - from), by = upto > from ? 1 : -1; let x = 0, y = 0;
    for (let m = 0; m <= n; m++) {
      const i = from + m * by, e = o + half * l.thin[i], X = l.x[i] + l.ax[i] * e, Y = l.y[i] + l.ay[i] * e;
      if (!m) { if (start) g.moveTo(X, Y); else g.lineTo(X, Y); } else if (m === 1) g.lineTo((x + X) / 2, (y + Y) / 2); else g.quadraticCurveTo(x, y, (x + X) / 2, (y + Y) / 2);
      if (m === n) g.lineTo(X, Y);
      x = X; y = Y;
    }
  }
  /** Fills every stretch of a ribbon that shows this face. */
  function fill(l: Lock, from: number, upto: number, o: number, half: number, see: number, color: string) {
    let any = false;
    for (let a = from; a < upto;) {
      if (l.sees[a] !== see) { a++; continue; }
      let b = a; while (b < upto && l.sees[b] === see) b++;
      // The back reaches a step further on both ends, so nothing shows between it and the front.
      const c = see > 1 ? Math.max(from, a - 1) : a, d = see < 2 && l.sees[b] === 2 ? b - 1 : b;
      if (d > c) { if (!any) { any = true; g.beginPath(); } side(l, c, d, o, -half, true); side(l, d, c, o, half, false); g.closePath(); }
      a = b;
    }
    if (any) { g.fillStyle = color; g.fill(); }
  }
  /** Spirals and coils are full of holes. The dark hair behind them closes those, down to where they hang freely. */
  function behind(l: Lock) {
    const free = l.j < 3 ? 1 - mid.braid : 1, full = Math.min(1, Math.max(root.helix, mid.helix, root.coil, mid.coil)) * free, out = l.at / cloud(), n = Math.round(l.steps * mix(0.72, 0.94 - 0.3 * out * out, Math.min(1, mid.coil)));
    if (full < 0.02 || out > 1.1 && mid.coil > 0.5) return;
    g.beginPath(); for (let i = 0; i <= n; i += 2) g.lineTo(l.mx[i], l.my[i]);
    g.lineWidth = l.w * mid.spread * mix(1.06, l.j ? out > 0.75 ? 0.9 : 1.55 : 0.75, Math.min(1, mid.coil)) * full; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = (dye > 0.5 ? shade : old)[mid.coil > mid.helix ? 0 : 4]; g.stroke();
  }
  /** All ribbons of a lock between two steps, the back of a spiral first. */
  function paint(l: Lock, a: number, b: number) {
    const mark = Math.round(dye * (l.steps + TURN + 1));
    const both = (o: number, half: number, see: number, c: number) => { if (dye < 1) { fill(l, Math.max(a, mark - 1), b, o, half, see, old[c]); fill(l, a, Math.min(b, mark), o, half, see, shade[c]); } else fill(l, a, b, o, half, see, shade[c]); };
    if (root.helix + mid.helix + tip.helix > 0.01) both(0, 0.47, 2, 0);
    for (let r = 0; r < RIBBONS; r++) both((r + 0.5) / RIBBONS - 0.5, 0.62 / RIBBONS, 1, PATTERN[(r + l.j * 5) % PATTERN.length]);
  }

  /** The little coils are drawn once for every color and size, as a row of small pictures. Put down pixel by pixel they cost next to nothing. */
  const puffs = new Map<string, HTMLCanvasElement>();
  const coils = (s: string[], r: number) => {
    const id = s[0] + r; let c = puffs.get(id); if (c) return c;
    if (puffs.size > 80) puffs.clear();
    c = document.createElement('canvas'); c.width = r * 2 * PUFFS; c.height = r * 2; puffs.set(id, c);
    const q = c.getContext('2d')!; q.lineCap = 'round'; q.lineJoin = 'round';
    for (let v = 0; v < PUFFS; v++) {
      q.save(); q.translate(r * (2 * v + 1), r); q.scale(v % 2 ? -1 : 1, 1); q.rotate(v * 2.1);
      q.fillStyle = s[0]; q.beginPath(); q.arc(0, 0, r * 0.95, 0, TAU); q.fill();
      const strands = [[1, 2, 1], [2, 3, 2], [3, 5, 2], [4, 1, 4], [2, 1, 3]][v % 5], rounds = 1.5, w = (r * 0.9) / rounds / (strands.length + 0.9);
      strands.forEach((color, k) => {
        q.beginPath();
        for (let i = 0; i <= 44; i++) { const t = i / 44, a = t * rounds * TAU + (k * TAU) / (strands.length + 0.9), d = Math.max(0, r * 0.9 * t - w * 0.2); q.lineTo(Math.cos(a) * d, Math.sin(a) * d); }
        q.lineWidth = w * 1.06; q.strokeStyle = s[color]; q.stroke();
      });
      q.restore();
    }
    return c;
  };
  /** One coil. While it is small and still rolling itself up it turns. */
  const puff = (x: number, y: number, r: number, grow: number, v: number, s: string[]) => {
    if (grow < 0.02 || x < -r || x > W + r || y < -r || y > H + r) return;
    const big = grow > 0.7, z = Math.max(1, Math.round((r * dpr * (big ? grow : 1)) / 3)) * 3, c = coils(s, z), from = z * 2 * (v % PUFFS);
    if (big) { g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(c, from, 0, z * 2, z * 2, Math.round(x * dpr) - z, Math.round(y * dpr) - z, z * 2, z * 2); return; }
    const a = (0.7 - grow) * 7, cos = Math.cos(a) * grow, sin = Math.sin(a) * grow;
    g.setTransform(cos, sin, -sin, cos, x * dpr, y * dpr); g.drawImage(c, from, 0, z * 2, z * 2, -z, -z, z * 2, z * 2);
  };
  /** The coils along one lock. Each rolls itself up when its turn comes. */
  function roll(l: Lock) {
    const free = l.j < 3 ? 1 - mid.braid : 1, thick = cloud(), out = l.at / thick;
    if (free < 0.01 || root.coil + mid.coil + tip.coil < 0.01 || out > 1.1) return;
    const gap = l.w * 0.35, end = l.total * (1 - 0.26 * out * out);
    for (let p = 0, s = l.j % 2 ? gap * 0.5 : 0; s < end; p++, s += gap) {
      const t = s / l.total, q = t * (NODES - 1), m = Math.min(NODES - 2, Math.floor(q)), c = mix(look[m].coil, look[m + 1].coil, q - m) * free, one = Math.min(1, c), grow = one < 1 ? one * (1 + 0.5 * one * (1 - one)) : 1;
      if (c < 0.02) continue;
      const id = l.j * 31 + p * 7 + (l.side > 0 ? 0 : 3), n1 = noise(id), n2 = noise(id + 0.5), i = Math.min(l.steps, Math.round(t * l.steps)), soft = Math.sin(flow * 3 + id) * l.w * 0.03, r = l.w * (0.4 + 0.2 * n1) * Math.max(1, c) * (1 + 0.26 * Math.sin(Math.PI * t)) * mix(0.55, 1, smooth((end - s) / gap / 3)) * smooth((1.12 - out) * 12);
      const k = Math.max(1e-3, Math.hypot(l.ax[i], l.ay[i])), aside = ((p % 2 ? 0.2 : -0.2) + (n2 - (W < 700 ? 0.15 : 0.42)) * 0.3) * l.w;
      puff(l.x[i] + (l.ax[i] / k) * aside + soft, l.y[i] + (l.ay[i] / k) * aside + l.d[m] * 0.12 * (n2 - 0.5), r, grow, Math.floor(n1 * 97), t < dye ? shade : old);
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /** The shadow around a lock of a braid. */
  function under(l: Lock, a: number, b: number) {
    const half = 0.52 + (W < 700 ? 2.5 : 4) / l.w;
    g.beginPath(); side(l, a, b, 0, -half, true); side(l, b, a, 0, half, false); g.closePath(); g.fillStyle = shade[0]; g.fill();
  }
  function bow(x: number, y: number, k: number) {
    g.save(); g.translate(x, y); g.scale(k, k); g.fillStyle = '#4a0f2c';
    for (const m of [1, -1]) { g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(m * 16, -26, m * 40, -22, m * 36, 0); g.bezierCurveTo(m * 40, 20, m * 16, 22, 0, 0); g.moveTo(0, 0); g.lineTo(m * 24, 42); g.lineTo(m * 13, 40); g.lineTo(m * 8, 48); g.closePath(); g.fill(); }
    g.fillStyle = '#8a2350'; g.beginPath(); g.ellipse(0, 0, 8, 10, 0, 0, 7); g.fill(); g.restore();
  }
  /** Bangs start at the hairline and all end on one soft line: blunt ones, wavy ones, or a row of coils. */
  function bangs() {
    const top = frame.top - scroll, wide = frame.half * 0.72, w = W < 700 ? 8.5 : 13, n = Math.ceil(wide / w), drop = Math.min(frame.arch * 0.36, 84), l = locks[0], m = locks[locks.length / 2], coil = Math.min(1, root.coil), bend = Math.min(1, root.helix + root.flow * 0.4);
    g.lineCap = 'round';
    if (coil < 0.9) for (let i = n; i >= 0; i--) for (const side of [1, -1]) {
      const x = (i + 0.5) * w, q = x / wide;
      let s = 0; while (s < 2000) { edge(s, top); if (C.x >= x) break; s += 6; }
      const L = Math.max(0, top + drop * (1 + 0.5 * q * q) + 7 * noise(i * 4.1 + side) - C.y) * root.fringe * open * (1 - coil), p = ((side > 0 ? l : m)?.d[5] ?? 0) * 0.35;
      if (L < 4) continue;
      const X = (t: number) => W / 2 + side * (x + 5 * q * t) + p * t * t + Math.sin(t * 7 + i * 0.5) * bend * w * 0.9 * t, Y = (t: number) => C.y - 10 + (L + 10 - w / 2) * t;
      g.beginPath(); g.moveTo(X(0), Y(0)); if (bend > 0.02) for (let t = 1; t <= 8; t++) g.lineTo(X(t / 8), Y(t / 8)); else g.quadraticCurveTo(W / 2 + side * (x + 2), C.y + L * 0.5, X(1), Y(1));
      g.lineWidth = w * 1.12; g.strokeStyle = (dye > 0.3 ? shade : old)[PATTERN[(i * 5 + (side > 0 ? 0 : 3)) % PATTERN.length]]; g.stroke();
    }
    if (coil > 0.02) {
      const r = l.w * 0.42, along = around();
      for (let row = 2; row--;) for (let s = along * 0.6; s > -r; s -= r * 1.15) for (const side of [1, -1]) { edge(s, top); const id = Math.round(s) + row * 5 + side, o = -r * (0.4 + row * (W < 700 ? 0.5 : 1)) * smooth((along * 0.62 - s) / (along * 0.2)); puff(W / 2 + side * (C.x + C.nx * o), C.y + C.ny * o, r * (0.85 + 0.35 * noise(id)), Math.min(1, root.fringe * open * coil), Math.floor(noise(id) * 97), dye > 0.3 ? shade : old); }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  function draw() {
    g.clearRect(0, 0, W, H);
    const braiding = mid.braid > 0.02;
    for (const l of locks) trace(l);
    if (root.fringe * open > 0.01) bangs();
    for (const l of locks) behind(l);
    for (let i = locks.length - 1; i >= 0; i--) { const l = locks[i]; if (!braiding || l.j > 2) { paint(l, 0, l.steps + TURN); roll(l); } }
    if (!braiding) return;
    const along = knot();
    for (const side of [1, -1]) {
      const three = locks.filter((l) => l.side === side && l.j < 3), n = STEPS + TURN, total = three[0].total, start = Math.min(STEPS, Math.round((STEPS * along * 1.02) / total));
      if (three.some((l) => l.steps !== STEPS)) { for (const l of [...three].reverse()) { paint(l, 0, l.steps + TURN); roll(l); } continue; }
      for (let k = 2; k >= 0; k--) { paint(three[k], 0, start + 1); roll(three[k]); }
      // Where a lock passes behind the others it is drawn first, where it passes in front it comes last, on a dark edge of its own.
      const over = three.map((l) => Array.from({ length: n + 1 }, (_, a) => braidAt(l, (Math.min(a, STEPS) / STEPS) * total, along).z > 0));
      for (const front of [false, true]) three.forEach((l, k) => {
        for (let a = start; a < n;) { if (over[k][a] !== front) { a++; continue; } let b = a; while (b < n && over[k][b] === front) b++; if (front && a > start + 3) under(l, Math.max(start, a - 1), Math.min(n, b + 1)); paint(l, Math.max(start, a - 1), Math.min(n, b + 1)); a = b; }
      });
      const x = three.reduce((t, l) => t + l.x[STEPS] / 3, 0), y = three.reduce((t, l) => t + l.y[STEPS] / 3, 0), k = W < 700 ? 0.66 : 1.3, done = smooth(mid.braid * 2 - 1);
      // Tight coils end in a pompom.
      if (tip.coil > 0.02) { for (const [a, b, r] of [[-0.42, 0.5, 0.5], [0.42, 0.5, 0.5], [0, 0.95, 0.56], [0, 0.4, 0.55]]) puff(x + a * three[0].w, y + b * three[0].w, r * three[0].w, Math.min(1, tip.coil) * done, Math.round(9 + a * 5 + b * 3), dye > 0.95 ? shade : old); g.setTransform(dpr, 0, 0, dpr, 0, 0); }
      bow(x, y, done * k);
    }
  }

  function tick(now: number) {
    raf = 0;
    const dt = Math.min(0.034, (now - last) / 1000 || 0.016), ease = 1 - Math.exp(-dt * 5.5);
    last = now; const here = Math.max(0, scrollY), moved = here - page; page = here; scroll = stays() ? page : 0;
    let busy = 0;
    const near = (a: number, b: number, e: number, by = ease) => { if (Math.abs(b - a) < e) return b; busy = 1; return a + (b - a) * (still ? 1 : by); };
    if (run < 1) { run = still ? 1 : Math.min(1, run + dt * 1.7); busy = 1; }
    const quick = 1 - Math.exp(-dt * 8.5);
    look.forEach((l, i) => { if (aim[i] !== to && run >= i / NODES) { aim[i] = to; if (i === NODES - 1 && boing) { boing = false; if (!still) for (const l of locks) l.u += 2.4 + noise(l.j) * 1.2; } } for (const k of KEYS) l[k] = near(l[k], aim[i][k], k === 'wave' || k === 'hold' ? 0.1 : 0.003, quick); });
    rest = { half: near(rest.half, goal.half, 0.4), top: near(rest.top, goal.top, 0.4), arch: near(rest.arch, goal.arch, 0.4), end: near(rest.end, goal.end, 0.4) };
    open = band ? 1 - clamp(page / ROLL) : 1; frame = open < 1 ? blend(band!, rest, open) : rest;
    if (dye < 1) { dye = still ? 1 : Math.min(1, dye + dt * 0.9); busy = 1; }
    gust *= Math.exp(-dt * 1.5); if (Math.abs(gust) > 4) busy = 1;
    const calm = still ? 0 : clamp((awake - now) / 3000), pull = clamp(moved * 0.9, -40, 40), { hold, drag, sheet, bob } = mid, half = locks.length / 2, limit = stays() ? 110 : 46;
    flow -= dt * calm * 1.5 * Math.max(mid.flow, mid.coil * 0.7);
    hand.vx *= 0.86; hand.vy *= 0.86;
    if (!still) locks.forEach((l, i) => {
      const total = frame.end * tip.len * l.len, one = 1 - sheet, next = l.j + 1 < half ? locks[i + 1] : l, prev = l.j ? locks[i - 1] : l; let tug = 0;
      for (let k = 1; k < NODES; k++) {
        const t = k / (NODES - 1), y = mix(frame.top, total, t), x = W / 2 + l.side * (frame.half * smooth(t * 2.2) + l.at) + l.d[k], far = Math.hypot(x - hand.x, y - hand.y), reach = W < 700 ? 80 : 120;
        const idle = Math.sin(now / 900 + k * 0.42 * (1 - sheet * 0.6) + l.j * 0.7 * one) * 5 * t * calm, wind = gust * t * t * (0.75 + 0.35 * one * Math.sin(now / 170 + k * 0.3 + l.j * 0.6 * one));
        let f = (idle + wind - l.d[k]) * hold + (l.d[k - 1] - l.d[k]) * 190 + ((l.d[k + 1] ?? l.d[k]) - l.d[k]) * 150 + pull * l.side * t * 22 + (next.d[k] + prev.d[k] - 2 * l.d[k]) * sheet * 110;
        if (far < reach && now - hand.t < 400) { const q = 1 - far / reach; f += q * (hand.vx * 44 + Math.sign(x - hand.x) * 380 * Math.min(1, Math.hypot(hand.vx, hand.vy) / 4)); tug = Math.max(tug, q * hand.vy * 0.9 + q * Math.abs(hand.vx) * 0.25); }
        l.v[k] = (l.v[k] + f * dt) * Math.exp(-dt * drag);
        if (Math.abs(l.v[k]) > 2) busy = 1;
      }
      // A spring is pulled long, lets go, and bounces until it has had enough.
      l.u = (l.u + (tug * bob - l.b * 170 - pull * 0.12 * bob) * dt) * Math.exp(-dt * 3.4); l.b = clamp(l.b + l.u * dt, -0.2, 0.36) * (bob > 0.01 ? 1 : ease);
      if (Math.abs(l.u) > 0.02 || Math.abs(l.b) > 0.004) busy = 1;
    });
    // Moved only once every push is known. One by one they would feed each other, and slow frames would never come to rest.
    if (!still) for (const l of locks) for (let k = 1; k < NODES; k++) l.d[k] = clamp(l.d[k] + l.v[k] * dt, -limit, limit);
    draw();
    if (first) { first = false; canvas.dataset.on = ''; }
    if (!gone && !document.hidden && (busy || awake > now || page !== Math.max(0, scrollY))) raf = requestAnimationFrame(tick);
  }
  function wake(ms = 0) { awake = Math.max(awake, performance.now() + (still ? 0 : ms)); if (!raf && !gone) { last = performance.now(); raf = requestAnimationFrame(tick); } }

  const comb = (e: PointerEvent) => { const t = performance.now(), top = canvas.getBoundingClientRect().top, y = e.clientY - top; if (t - hand.t < 120) { hand.vx = mix(hand.vx, clamp(e.clientX - hand.x, -60, 60), 0.6); hand.vy = mix(hand.vy, clamp(y - hand.y, -60, 60), 0.6); } hand.x = e.clientX; hand.y = y; hand.t = t; if (!still) wake(2500); };
  const rolled = () => { if (stays() || Math.min(page, scrollY) < (band ? ROLL : H)) wake(400); }, back = () => { if (!document.hidden) wake(500); };
  addEventListener('resize', size); addEventListener('pointermove', comb, { passive: true }); addEventListener('scroll', rolled, { passive: true }); document.addEventListener('visibilitychange', back);
  return {
    size,
    /** Where the face is, and on a phone what stays of the hair when the page is scrolled. The first time it is simply there. */
    face(f: Frame, b: Frame | null = null) { goal = f; band = b; if (first) rest = f; size(); },
    /** The service, and the type of hair it is done to. A new type runs from the roots to the tips, and another one can follow at once. */
    style(s: Style, k: Kind | null) {
      const other = k !== kind; to = lookOf(s, k); kind = k;
      if (first) look.forEach((l, i) => { Object.assign(l, to); aim[i] = to; });
      else if (other) { run = 0; boing = k === 'curly' || k === 'coily'; gust = k === 'straight' ? 70 * wide() : k === 'wavy' ? 50 * wide() : 0; } else aim.forEach((_, i) => { if (run >= i / NODES) aim[i] = to; });
      if (s === 'blow' && !other) gust = 130 * wide();
      wake(3500);
    },
    shade(s: Shade) { if (SHADES[s] === shade) return; old = shade; shade = SHADES[s]; dye = first ? 1 : 0; wake(2500); },
    /** One happy toss of the head. */
    toss() { gust = 150 * wide(); if (!still) for (const l of locks) l.u += 2.5 * mid.bob; wake(4000); },
    stop() { gone = true; cancelAnimationFrame(raf); removeEventListener('resize', size); removeEventListener('pointermove', comb); removeEventListener('scroll', rolled); document.removeEventListener('visibilitychange', back); },
  };
}
export type Hair = ReturnType<typeof hair>;
