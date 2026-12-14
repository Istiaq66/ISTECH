// Arcade rules: pure functions, no DOM. Randomness is passed in so games can be replayed in tests.

// mulberry32: small, fast, good enough for shuffles and spawn points.
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- best scores (localStorage 'pg-arcade') ----------
const count = (v) => (Number.isInteger(v) && v >= 0 ? v : 0);
export function readBest(raw) {
  let v = null;
  try { v = JSON.parse(raw); } catch { /* broken: start over */ }
  if (!v || typeof v !== 'object' || Array.isArray(v)) v = {};
  const m = v.memory;
  const memory = m && Number.isInteger(m.moves) && m.moves > 0 && Number.isFinite(m.ms) && m.ms >= 0
    ? { moves: m.moves, ms: m.ms } : null;
  return { bug: count(v.bug), memory, hex: count(v.hex) };
}

export function better(game, old, next) {
  if (game === 'memory') {
    if (!next) return false;
    if (!old) return true;
    return next.moves < old.moves || (next.moves === old.moves && next.ms < old.ms);
  }
  return next > (old ?? 0);
}

// ---------- Bug Squash ----------
export const ROUND_MS = 60000;
const WAVE_MS = 15000;
const EDGE = 24; // bugs keep this far from the field's edge so they stay tappable

export const waveAt = (elapsedMs) => Math.min(3, Math.floor(Math.max(0, elapsedMs) / WAVE_MS));

export function waveSpec(n) {
  const w = Math.max(0, Math.min(3, n));
  return { spawnMs: 900 - 160 * w, speed: 45 + 25 * w, maxAlive: 3 + 2 * w, lifeMs: 4000 - 700 * w };
}

export function spawnBug(rand, wave, w, h) {
  const { speed } = waveSpec(wave);
  const angle = rand() * Math.PI * 2;
  return {
    x: EDGE + rand() * (w - 2 * EDGE),
    y: EDGE + rand() * (h - 2 * EDGE),
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
  };
}

// Move for dtMs, bouncing off the edges.
export function stepBug(b, dtMs, w, h) {
  let { x, y, vx, vy } = b;
  x += (vx * dtMs) / 1000;
  y += (vy * dtMs) / 1000;
  if (x < EDGE) { x = Math.min(w - EDGE, 2 * EDGE - x); vx = Math.abs(vx); }
  if (x > w - EDGE) { x = Math.max(EDGE, 2 * (w - EDGE) - x); vx = -Math.abs(vx); }
  if (y < EDGE) { y = Math.min(h - EDGE, 2 * EDGE - y); vy = Math.abs(vy); }
  if (y > h - EDGE) { y = Math.max(EDGE, 2 * (h - EDGE) - y); vy = -Math.abs(vy); }
  return { x, y, vx, vy };
}

// ---------- Memory Match ----------
export const ICONS = ['phone', 'code', 'bug', 'cloud', 'data', 'branch', 'rocket', 'gear'];

function shuffle(list, rand) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function deal(rand) {
  return { cards: shuffle([...ICONS, ...ICONS], rand).map((icon) => ({ icon, up: false, done: false })), open: [], moves: 0 };
}

const copy = (s) => ({ cards: s.cards.map((c) => ({ ...c })), open: s.open.slice(), moves: s.moves });

// A missed pair stays face up until the next tap (or a short timer) turns it back.
export function settle(s) {
  if (s.open.length !== 2) return s;
  const n = copy(s);
  for (const i of n.open) n.cards[i].up = false;
  n.open = [];
  return n;
}

export function flip(s, i) {
  const n = copy(settle(s));
  const card = n.cards[i];
  if (!card || card.up || card.done) return { s, result: 'ignore' };
  card.up = true;
  n.open.push(i);
  if (n.open.length === 1) return { s: n, result: 'one' };
  n.moves += 1;
  const [a, b] = n.open;
  if (n.cards[a].icon !== n.cards[b].icon) return { s: n, result: 'miss' };
  n.cards[a].done = n.cards[b].done = true;
  n.open = [];
  return { s: n, result: n.cards.every((c) => c.done) ? 'won' : 'match' };
}

// ---------- Hex Mini ----------
// A small taste of Hex Stack Sort: neighbours with the same top colour merge, ten clear.
export const RADIUS = 2;
export const CLEAR_AT = 10;
export const TARGET = 60;
export const COLOURS = ['coral', 'mint', 'sky', 'sun', 'plum'];
const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];

const inside = (q, r) => Math.max(Math.abs(q), Math.abs(r), Math.abs(-q - r)) <= RADIUS;

export function cells(radius = RADIUS) {
  const out = [];
  for (let r = -radius; r <= radius; r++) {
    for (let q = -radius; q <= radius; q++) {
      if (Math.max(Math.abs(q), Math.abs(r), Math.abs(-q - r)) <= radius) out.push(`${q},${r}`);
    }
  }
  return out;
}

export function neighbours(key) {
  const [q, r] = key.split(',').map(Number);
  return DIRS.map(([dq, dr]) => [q + dq, r + dr]).filter(([a, b]) => inside(a, b)).map(([a, b]) => `${a},${b}`);
}

export function topRun(stack) {
  if (!stack.length) return { colour: null, n: 0 };
  const colour = stack[stack.length - 1];
  let n = 0;
  while (n < stack.length && stack[stack.length - 1 - n] === colour) n++;
  return { colour, n };
}

export function makeStack(rand, colours = COLOURS) {
  const size = 2 + Math.floor(rand() * 4);
  const a = colours[Math.floor(rand() * colours.length)];
  if (rand() < 0.55) return Array(size).fill(a);
  let b = colours[Math.floor(rand() * (colours.length - 1))];
  if (b === a) b = colours[colours.length - 1];
  const cut = 1 + Math.floor(rand() * (size - 1));
  return [...Array(cut).fill(a), ...Array(size - cut).fill(b)];
}

export function applyStep(board, step) {
  const b = { ...board };
  if (step.type === 'move') {
    b[step.from] = b[step.from].slice(0, -step.n);
    b[step.to] = [...b[step.to], ...Array(step.n).fill(step.colour)];
  } else if (step.type === 'clear') {
    b[step.at] = b[step.at].slice(0, -step.n);
  }
  return b;
}

// Settle the board after a stack lands on `at`. Every cell whose top changed is looked at
// again, so the chain ends with no two neighbours showing the same colour. Each move joins
// two runs into one, so the loop always ends.
export function resolve(board, at) {
  let b = { ...board };
  const steps = [];
  let cleared = 0;
  const queue = [at];
  const push = (k) => { if (!queue.includes(k)) queue.push(k); };
  while (queue.length) {
    const k = queue.shift();
    if (!b[k]?.length) continue;
    const { colour } = topRun(b[k]);
    for (const n of neighbours(k)) {
      if (!b[n]?.length || topRun(b[n]).colour !== colour) continue;
      const step = { type: 'move', from: n, to: k, colour, n: topRun(b[n]).n };
      b = applyStep(b, step);
      steps.push(step);
      push(n);
    }
    const run = topRun(b[k]);
    if (run.n >= CLEAR_AT) {
      const step = { type: 'clear', at: k, colour: run.colour, n: run.n };
      b = applyStep(b, step);
      steps.push(step);
      cleared += run.n;
      push(k);
    }
  }
  return { board: b, steps, cleared };
}

export const hasRoom = (board) => Object.values(board).some((s) => !s.length);
