/**
 * The hair that frames the page. Two curtains of flat ribbons fall from a parting at the top, and the page is the face between them.
 * Every service changes the hairdo, a finger or the mouse combs through it, and color runs from the roots to the tips.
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

interface Look { len: number; wave: number; curl: number; inward: number; fringe: number; braid: number; radius: number; spread: number }
const LOOKS: Record<Style, Look> = {
  long: { len: 0.84, wave: 10, curl: 3.6, inward: 0, fringe: 0, braid: 0, radius: 1, spread: 1 },
  cut: { len: 0.5, wave: 0, curl: 1.5, inward: 1, fringe: 0, braid: 0, radius: 1.5, spread: 1.04 },
  fringe: { len: 0.74, wave: 4, curl: 2, inward: 1, fringe: 1, braid: 0, radius: 1, spread: 1 },
  color: { len: 0.86, wave: 12, curl: 3.2, inward: 0, fringe: 0, braid: 0, radius: 1, spread: 1 },
  curls: { len: 0.78, wave: 30, curl: 6.2, inward: 0, fringe: 0, braid: 0, radius: 1.15, spread: 1.1 },
  blow: { len: 0.7, wave: 16, curl: 2.6, inward: 0, fringe: 0, braid: 0, radius: 2, spread: 1.16 },
  braids: { len: 0.9, wave: 0, curl: 0.4, inward: 0, fringe: 0, braid: 1, radius: 1, spread: 1 },
  tied: { len: 1.2, wave: 0, curl: 0, inward: 0, fringe: 0, braid: 0, radius: 1, spread: 1 },
};
export interface Frame { /** Half the width of the face, where it starts, how far below that it is widest, and where long hair ends. */ half: number; top: number; arch: number; end: number }

const NODES = 12, STEPS = 64, TURN = 16, RIBBONS = 6, PATTERN = [0, 2, 1, 3, 4, 5, 1, 2, 0, 4, 3, 2];
const mix = (a: number, b: number, t: number) => a + (b - a) * t, clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), smooth = (t: number) => { const c = clamp(t); return c * c * (3 - 2 * c); };
const noise = (n: number) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

interface Lock { side: 1 | -1; j: number; at: number; w: number; len: number; dir: 1 | -1; d: Float32Array; v: Float32Array }

export function hair(canvas: HTMLCanvasElement, still: boolean) {
  const g = canvas.getContext('2d')!;
  let W = 0, H = 0, page = 0, locks: Lock[] = [], raf = 0, last = 0, awake = 0, scroll = 0, gone = false;
  let look: Look = { ...LOOKS.long }, to: Look = look, frame: Frame = { half: 300, top: 120, arch: 300, end: 700 }, goal = frame;
  let shade: string[] = SHADES.ginger, old = shade, dye = 1, gust = 0, first = true;
  const hand = { x: -999, y: -999, vx: 0, vy: 0, t: 0 };

  /** On a phone the hair stays at the top of the page. Everywhere else it frames all of it. */
  const stays = () => W >= 700, wide = () => clamp(W / 1100, 0.3);
  const size = () => {
    W = innerWidth; H = canvas.clientHeight || innerHeight;
    const dpr = Math.min(devicePixelRatio || 1, W > 1000 ? 1.5 : 2);
    // Setting the size clears the canvas, so only when it really changed.
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0); }
    const w = W < 700 ? 46 : clamp(W * 0.042, 46, 84), room = W < 700 ? 5 : Math.ceil(Math.max(W / 2 - goal.half, 260) / w) + 1;
    const n = Math.min(room, 11);
    if (locks.length !== n * 2 || locks[0]?.w !== w) locks = ([1, -1] as const).flatMap((side) => Array.from({ length: n }, (_, j) => ({ side, j, at: (j + 0.5) * w, w, len: 1 - 0.09 * j + 0.13 * noise(j * 3.3 + side), dir: (j % 2 ? -1 : 1) as 1 | -1, d: new Float32Array(NODES), v: new Float32Array(NODES) })));
    wake();
  };

  /** The edge of the face: from the parting, over the forehead and straight down. Gives the place and the way outwards. */
  const C = { x: 0, y: 0, nx: 0, ny: 0 };
  const edge = (s: number, top: number) => {
    const { half: f, arch: a } = frame, along = Math.hypot(f, a) * 1.12;
    if (s >= along) { C.x = f; C.y = top + a + (s - along); C.nx = 1; C.ny = 0; return; }
    const t = s / along, u = 1 - t, x1 = f * 0.5, y1 = a * 0.06, y2 = a * 0.42;
    C.x = 3 * u * u * t * x1 + 3 * u * t * t * f + t * t * t * f; C.y = top + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * a;
    const dx = 3 * u * u * x1 + 6 * u * t * (f - x1), dy = 3 * u * u * y1 + 6 * u * t * (y2 - y1) + 3 * t * t * (a - y2), l = Math.hypot(dx, dy) || 1;
    C.nx = (dy / l) * smooth(t * 5); C.ny = -dx / l;
  };

  /** A soft line through the pushed points, so a lock bends and never breaks. */
  const curve = (d: Float32Array, i: number, f: number) => { const n = NODES - 1, a = d[Math.max(0, i - 1)], b = d[i], c = d[Math.min(n, i + 1)], e = d[Math.min(n, i + 2)]; return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - e + f * (3 * (b - c) + e - a))); };
  const px = new Float32Array(STEPS + TURN + 1), py = new Float32Array(STEPS + TURN + 1), pw = new Float32Array(STEPS + TURN + 1);
  /** Three locks that swing from side to side, each a third later than the one before: a braid. */
  const braidAt = (l: Lock, s: number, from: number) => { const t = (s - from) / (l.w * 0.78) + (l.j * Math.PI * 2) / 3; return { x: Math.sin(t), z: Math.sin(t * 2) }; };
  /** Works out one ribbon: its middle line and its width at every step. */
  function trace(l: Lock, r: number) {
    const top = frame.top - scroll, along = Math.hypot(frame.half, frame.arch) * 1.12, n = RIBBONS, w = l.w * look.spread, o = ((r + 0.5) / n - 0.5) * w;
    const braid = l.j < 3 ? look.braid : 0, hide = l.j > 2 ? look.braid : 0;
    const bottom = frame.end * look.len * mix(l.len, 1, braid) * (1 - hide * 0.25), total = Math.max(along * 0.7, along + bottom - top - frame.arch) * (1 + 0.03 * (noise(l.j * 9 + r) - 0.5)), cx = W / 2;
    let hx = 0, hy = 0;
    for (let i = 0; i <= STEPS; i++) {
      const t = i / STEPS, s = t * total, down = smooth((s - along * 0.75) / (along * 0.5)), k = t * (NODES - 1), a = Math.floor(k), f = k - a;
      const push = curve(l.d, a, f), wave = look.wave * Math.sin(s / (look.wave > 20 ? 34 : 88) + l.j * 1.1 + (l.side > 0 ? 0 : 0.8)) * smooth(s / along - 0.25);
      let at = l.at * look.spread + o;
      edge(s, top);
      if (braid > 0.001) { const b = braidAt(l, s, along), m = braid * down; at = mix(at, l.w * 0.62 + b.x * l.w * 0.56 + o * 0.8, m); }
      px[i] = cx + l.side * (C.x + C.nx * at) + (wave * l.side) + push; py[i] = C.y + C.ny * at;
      pw[i] = (w / n) * 0.62 * mix(1, 0.86, braid * down);
      if (!i) px[0] -= l.side * 1.5; // Both sides overlap a little, so the parting has no seam.
      if (i) { hx = px[i] - px[i - 1]; hy = py[i] - py[i - 1]; }
    }
    // The tip rolls up. All ribbons of a lock turn around the same point, so the roll stays a neat one.
    const dir = (look.inward > 0.5 ? -l.side : l.side * l.dir) as 1 | -1, R = l.w * 0.72 * look.radius * (stays() ? 1 : 1 - look.inward * 0.45) * (0.85 + 0.4 * noise(l.j * 5.1)), turn = look.curl * (1 - 0.1 * noise(r * 7.7 + l.j)) * (1 - braid * 0.6), r0 = Math.max(3, R - dir * l.side * o), h0 = Math.atan2(hx, hy || 1);
    let x = px[STEPS], y = py[STEPS], h = h0;
    for (let i = 1; i <= TURN; i++) {
      const t = i / TURN, step = (r0 * (1 - 0.5 * t) * turn) / TURN + 1.6;
      h += (dir * turn) / TURN; x += Math.sin(h) * step; y += Math.cos(h) * step;
      px[STEPS + i] = x; py[STEPS + i] = y; pw[STEPS + i] = pw[STEPS] * Math.pow(1 - t, 0.7);
    }
  }
  /** Fills the ribbon between two steps: down one side and back up the other, rounded through the middle of every two points. */
  function fill(from: number, upto: number, color: string) {
    const n = upto - from;
    if (n <= 0) return;
    g.beginPath();
    for (let k = 0; k < 2; k++) for (let m = 0, x = 0, y = 0; m <= n; m++) {
      const i = k ? upto - m : from + m, a = Math.max(0, i - 1), b = Math.min(STEPS + TURN, i + 1), dx = px[b] - px[a], dy = py[b] - py[a], q = ((k ? -1 : 1) * pw[i]) / (Math.hypot(dx, dy) || 1);
      const X = px[i] - dy * q, Y = py[i] + dx * q;
      if (!m) { if (k) g.lineTo(X, Y); else g.moveTo(X, Y); } else if (m === 1) g.lineTo((x + X) / 2, (y + Y) / 2); else g.quadraticCurveTo(x, y, (x + X) / 2, (y + Y) / 2);
      if (m === n) g.lineTo(X, Y);
      x = X; y = Y;
    }
    g.closePath(); g.fillStyle = color; g.fill();
  }
  const paint = (l: Lock, r: number, a: number, b: number) => {
    const c = PATTERN[(r + l.j * 5) % PATTERN.length], mark = Math.round(dye * (STEPS + TURN + 1));
    if (dye < 1) { fill(Math.max(a, mark - 1), b, old[c]); fill(a, Math.min(b, mark), shade[c]); } else fill(a, b, shade[c]);
  };
  /** The shadow around a lock of a braid. */
  function under(lines: (readonly [Float32Array, Float32Array, Float32Array])[], a: number, b: number) {
    g.beginPath();
    for (const [x, y] of lines) { g.moveTo(x[a], y[a]); for (let i = a + 1; i <= b; i++) g.lineTo(x[i], y[i]); }
    g.lineWidth = lines[0][2][a] * 2 + (W < 700 ? 4 : 6); g.lineCap = 'butt'; g.lineJoin = 'round'; g.strokeStyle = shade[0]; g.stroke();
  }
  function bow(x: number, y: number, k: number) {
    g.save(); g.translate(x, y); g.scale(k, k); g.fillStyle = '#4a0f2c';
    for (const m of [1, -1]) { g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(m * 16, -26, m * 40, -22, m * 36, 0); g.bezierCurveTo(m * 40, 20, m * 16, 22, 0, 0); g.moveTo(0, 0); g.lineTo(m * 24, 42); g.lineTo(m * 13, 40); g.lineTo(m * 8, 48); g.closePath(); g.fill(); }
    g.fillStyle = '#8a2350'; g.beginPath(); g.ellipse(0, 0, 8, 10, 0, 0, 7); g.fill(); g.restore();
  }
  /** Blunt bangs: they start at the hairline and all end on one soft line. */
  function bangs() {
    const top = frame.top - scroll, wide = frame.half * 0.72, w = W < 700 ? 8.5 : 13, n = Math.ceil(wide / w), drop = frame.arch * 0.36, l = locks[0], m = locks[locks.length / 2];
    g.lineCap = 'round';
    for (let i = n; i >= 0; i--) for (const side of [1, -1]) {
      const x = (i + 0.5) * w, q = x / wide;
      let s = 0; while (s < 2000) { edge(s, top); if (C.x >= x) break; s += 6; }
      const L = Math.max(0, top + drop * (1 + 0.5 * q * q) + 7 * noise(i * 4.1 + side) - C.y) * look.fringe, p = ((side > 0 ? l : m)?.d[5] ?? 0) * 0.35;
      if (L < 4) continue;
      g.beginPath(); g.moveTo(W / 2 + side * x, C.y - 10); g.quadraticCurveTo(W / 2 + side * (x + 2), C.y + L * 0.5, W / 2 + side * (x + 5 * q) + p, C.y + L - w / 2);
      g.lineWidth = w * 1.12; g.strokeStyle = (dye > 0.3 ? shade : old)[PATTERN[(i * 5 + (side > 0 ? 0 : 3)) % PATTERN.length]]; g.stroke();
    }
  }

  function draw() {
    g.clearRect(0, 0, W, H);
    const n = STEPS + TURN, braiding = look.braid > 0.02;
    if (look.fringe > 0.01) bangs();
    for (let i = locks.length - 1; i >= 0; i--) { const l = locks[i]; if (!braiding || l.j > 2) for (let r = 0; r < RIBBONS; r++) { trace(l, r); paint(l, r, 0, n); } }
    if (!braiding) return;
    const along = Math.hypot(frame.half, frame.arch) * 1.12, total = Math.max(along * 0.7, along + frame.end * look.len - frame.top - frame.arch), root = Math.round((STEPS * along * 1.02) / total);
    for (const side of [1, -1]) {
      const three = locks.filter((l) => l.side === side && l.j < 3), lines = three.map((l) => Array.from({ length: RIBBONS }, (_, r) => { trace(l, r); return [px.slice(), py.slice(), pw.slice()] as const; }));
      const part = (k: number, a: number, b: number) => lines[k].forEach((t, r) => { px.set(t[0]); py.set(t[1]); pw.set(t[2]); paint(three[k], r, a, b); });
      for (let k = three.length - 1; k >= 0; k--) part(k, 0, root + 1);
      // Where a lock passes behind the others it is drawn first, where it passes in front it comes last, on a dark edge of its own.
      const over = three.map((l) => Array.from({ length: n + 1 }, (_, a) => braidAt(l, (Math.min(a, STEPS) / STEPS) * total, along).z > 0));
      for (const front of [false, true]) three.forEach((_, k) => {
        for (let a = root; a < n;) { if (over[k][a] !== front) { a++; continue; } let b = a; while (b < n && over[k][b] === front) b++; if (front && a > root + 3) under(lines[k], Math.max(root, a - 1), Math.min(n, b + 1)); part(k, Math.max(root, a - 1), Math.min(n, b + 1)); a = b; }
      });
      const mid = (i: 0 | 1) => lines.reduce((t, l) => t + l.reduce((u, r) => u + r[i][STEPS], 0), 0) / (lines.length * RIBBONS);
      bow(mid(0), mid(1), smooth(look.braid * 2 - 1) * (W < 700 ? 0.8 : 1.3));
    }
  }

  function tick(now: number) {
    raf = 0;
    const dt = Math.min(0.034, (now - last) / 1000 || 0.016), ease = 1 - Math.exp(-dt * 5.5);
    last = now; const here = Math.max(0, scrollY), moved = here - page; page = here; scroll = stays() ? page : 0;
    let busy = 0;
    const near = (a: number, b: number, e: number) => { if (Math.abs(b - a) < e) return b; busy = 1; return a + (b - a) * (still ? 1 : ease); };
    look = Object.fromEntries((Object.keys(to) as (keyof Look)[]).map((k) => [k, near(look[k], to[k], k === 'wave' ? 0.1 : 0.003)])) as unknown as Look;
    frame = { half: near(frame.half, goal.half, 0.4), top: near(frame.top, goal.top, 0.4), arch: near(frame.arch, goal.arch, 0.4), end: near(frame.end, goal.end, 0.4) };
    if (dye < 1) { dye = still ? 1 : Math.min(1, dye + dt * 0.9); busy = 1; }
    gust *= Math.exp(-dt * 1.5); if (Math.abs(gust) > 4) busy = 1;
    const calm = clamp((awake - now) / 3000), pull = clamp(moved * 0.9, -40, 40);
    hand.vx *= 0.86; hand.vy *= 0.86;
    if (!still) for (const l of locks) {
      const total = frame.end * look.len * l.len;
      for (let k = 1; k < NODES; k++) {
        const t = k / (NODES - 1), y = mix(frame.top - scroll * 0, total, t), x = W / 2 + l.side * (frame.half * smooth(t * 2.2) + l.at) + l.d[k], far = Math.hypot(x - hand.x, y - hand.y), reach = W < 700 ? 80 : 120;
        const idle = Math.sin(now / 900 + k * 0.42 + l.j * 0.7) * 5 * t * calm, wind = gust * t * t * (0.75 + 0.35 * Math.sin(now / 170 + k * 0.3 + l.j * 0.6));
        let f = (idle + wind - l.d[k]) * 46 + (l.d[k - 1] - l.d[k]) * 190 + ((l.d[k + 1] ?? l.d[k]) - l.d[k]) * 150 + pull * l.side * t * 22;
        if (far < reach && now - hand.t < 400) { const q = 1 - far / reach; f += q * (hand.vx * 44 + Math.sign(x - hand.x) * 380 * Math.min(1, Math.hypot(hand.vx, hand.vy) / 4)); }
        l.v[k] = (l.v[k] + f * dt) * Math.exp(-dt * 5.2); l.d[k] = clamp(l.d[k] + l.v[k] * dt, -110, 110);
        if (Math.abs(l.v[k]) > 2) busy = 1;
      }
    }
    draw();
    if (first) { first = false; canvas.dataset.on = ''; }
    if (!gone && !document.hidden && (busy || awake > now || page !== Math.max(0, scrollY))) raf = requestAnimationFrame(tick);
  }
  function wake(ms = 0) { awake = Math.max(awake, performance.now() + ms); if (!raf && !gone) { last = performance.now(); raf = requestAnimationFrame(tick); } }

  const comb = (e: PointerEvent) => { const t = performance.now(), top = canvas.getBoundingClientRect().top, y = e.clientY - top; if (t - hand.t < 120) { hand.vx = mix(hand.vx, clamp(e.clientX - hand.x, -60, 60), 0.6); hand.vy = mix(hand.vy, clamp(y - hand.y, -60, 60), 0.6); } hand.x = e.clientX; hand.y = y; hand.t = t; if (!still) wake(2500); };
  const rolled = () => { if (stays() || scrollY < H) wake(400); }, back = () => { if (!document.hidden) wake(500); };
  addEventListener('resize', size); addEventListener('pointermove', comb, { passive: true }); addEventListener('scroll', rolled, { passive: true }); document.addEventListener('visibilitychange', back);
  return {
    size,
    /** Where the face is. The first time it is simply there. */
    face(f: Frame) { goal = f; if (first) frame = f; size(); },
    style(s: Style) { to = LOOKS[s]; if (first) look = { ...to }; if (s === 'blow') gust = 130 * wide(); wake(3500); },
    shade(s: Shade) { if (SHADES[s] === shade) return; old = shade; shade = SHADES[s]; dye = first ? 1 : 0; wake(2500); },
    /** One happy toss of the head. */
    toss() { gust = 150 * wide(); wake(4000); },
    stop() { gone = true; cancelAnimationFrame(raf); removeEventListener('resize', size); removeEventListener('pointermove', comb); removeEventListener('scroll', rolled); document.removeEventListener('visibilitychange', back); },
  };
}
export type Hair = ReturnType<typeof hair>;
