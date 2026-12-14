// Carrom: board physics, turn rules and a computer player. No DOM. Game units: the board's
// playing surface runs from BOARD.min to BOARD.max on both axes; pockets sit in the corners.
// You (white) shoot from the bottom baseline, the computer (black) from the top.

export const BOARD = { min: 20, max: 340 };
export const POCKETS = [[30, 30], [330, 30], [30, 330], [330, 330]];
export const POCKET_R = 15;
export const BASE = { player: { y: 286 }, ai: { y: 74 }, minX: 90, maxX: 270 };
const MAXV = 1100;
const REST = 0.9; // piece on piece
const WALL = 0.75; // piece on cushion
const DECEL = 170;
const DRAG = 0.7;
const STOP = 4;

const C = (BOARD.min + BOARD.max) / 2;
const piece = (x, y, kind) => ({ x, y, vx: 0, vy: 0, r: 9, m: 1, kind, in: false });

export function rack() {
  const out = [piece(C, C, 'queen')];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    out.push(piece(C + Math.cos(a) * 18.5, C + Math.sin(a) * 18.5, i % 2 ? 'black' : 'white'));
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    out.push(piece(C + Math.cos(a) * 37, C + Math.sin(a) * 37, i % 2 ? 'white' : 'black'));
  }
  return out;
}

export function striker(x, side) {
  return { x: Math.max(BASE.minX, Math.min(BASE.maxX, x)), y: BASE[side].y, vx: 0, vy: 0, r: 12, m: 1.6, kind: 'striker', in: false };
}

export const PULL = 140; // drag length for full power

// Slingshot aim: drag from `from` to `to` and the striker goes the other way. Any direction is
// fair, including back down at pieces behind your own baseline; only a tiny nudge is no shot.
export function aimFromPull(from, to) {
  const dx = from.x - to.x, dy = from.y - to.y;
  const power = Math.min(1, Math.hypot(dx, dy) / PULL);
  return { angle: Math.atan2(dy, dx), power, ok: power > 0.08 };
}

export function shoot(s, { angle, power }) {
  const p = Math.max(0.05, Math.min(1, power)) * MAXV;
  return { ...s, vx: Math.cos(angle) * p, vy: Math.sin(angle) * p };
}

function walls(b) {
  const lo = BOARD.min + b.r, hi = BOARD.max - b.r;
  if (b.x < lo) { b.x = lo; b.vx = Math.abs(b.vx) * WALL; }
  if (b.x > hi) { b.x = hi; b.vx = -Math.abs(b.vx) * WALL; }
  if (b.y < lo) { b.y = lo; b.vy = Math.abs(b.vy) * WALL; }
  if (b.y > hi) { b.y = hi; b.vy = -Math.abs(b.vy) * WALL; }
}

function pockets(b) {
  for (const [px, py] of POCKETS) {
    if (Math.hypot(b.x - px, b.y - py) < POCKET_R) { b.in = true; b.vx = 0; b.vy = 0; b.x = px; b.y = py; return; }
  }
}

function collide(a, b) {
  let dx = b.x - a.x, dy = b.y - a.y;
  let d = Math.hypot(dx, dy);
  const min = a.r + b.r;
  if (d >= min) return false;
  if (d === 0) { dx = 1; dy = 0; d = 1; }
  const nx = dx / d, ny = dy / d;
  const over = min - d;
  const ia = 1 / a.m, ib = 1 / b.m;
  a.x -= nx * over * (ia / (ia + ib)); a.y -= ny * over * (ia / (ia + ib));
  b.x += nx * over * (ib / (ia + ib)); b.y += ny * over * (ib / (ia + ib));
  const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (rel < 0) {
    const j = (-(1 + REST) * rel) / (ia + ib);
    a.vx -= j * ia * nx; a.vy -= j * ia * ny;
    b.vx += j * ib * nx; b.vy += j * ib * ny;
  }
  return true;
}

// Advance the table by dt seconds, in sub-steps of at most a few game units.
export function step(bodies, dt) {
  const bs = bodies.map((b) => ({ ...b }));
  const live = bs.filter((b) => !b.in);
  const fastest = live.reduce((m, b) => Math.max(m, Math.hypot(b.vx, b.vy)), 0);
  const n = Math.max(1, Math.ceil((fastest * dt) / 3));
  const h = dt / n;
  for (let s = 0; s < n; s++) {
    for (const b of live) {
      if (b.in) continue;
      b.x += b.vx * h;
      b.y += b.vy * h;
      walls(b);
      pockets(b);
    }
    for (let pass = 0; pass < 3; pass++) {
      let any = false;
      for (let i = 0; i < live.length; i++) {
        if (live[i].in) continue;
        for (let j = i + 1; j < live.length; j++) {
          if (!live[j].in && collide(live[i], live[j])) any = true;
        }
      }
      for (const b of live) if (!b.in) walls(b);
      if (!any) break;
    }
  }
  for (const b of live) {
    if (b.in) continue;
    const sp = Math.hypot(b.vx, b.vy);
    if (!sp) continue;
    const next = Math.max(0, sp - DECEL * dt) * Math.exp(-DRAG * dt);
    const k = next < STOP ? 0 : next / sp;
    b.vx *= k;
    b.vy *= k;
  }
  return bs;
}

export const moving = (bodies) => bodies.some((b) => !b.in && (b.vx || b.vy));

export function settle(bodies, maxSteps = 120 * 15) {
  let bs = bodies;
  for (let i = 0; i < maxSteps && moving(bs); i++) bs = step(bs, 1 / 120);
  return bs;
}

// ---------- rules ----------
const OWN = { player: 'white', ai: 'black' };
const other = (side) => (side === 'player' ? 'ai' : 'player');

export function afterShot(state, kinds) {
  const me = state.turn, them = other(me);
  const pocketed = { player: [...state.pocketed.player], ai: [...state.pocketed.ai] };
  let queen = state.queen;
  let returned = null;
  const own = kinds.filter((k) => k === OWN[me]);
  pocketed[me].push(...own);
  pocketed[them].push(...kinds.filter((k) => k === OWN[them]));
  const gotQueen = kinds.includes('queen') && !queen;
  if (gotQueen) queen = me;
  let turn;
  if (kinds.includes('striker')) {
    if (pocketed[me].length) returned = pocketed[me].pop();
    turn = them;
  } else {
    turn = own.length || gotQueen ? me : them;
  }
  return { turn, pocketed, queen, returned };
}

export const scoreFor = (state, won) => state.pocketed.player.length + (state.queen === 'player' ? 3 : 0) + (won ? 5 : 0);

// ---------- the computer ----------
// Aim the striker at the "ghost" spot behind a black piece so it rolls toward a pocket; try the
// straightest few, simulate each and keep the one that does best.
export function aiShot(bodies, rand) {
  const live = bodies.filter((b) => !b.in);
  const targets = live.filter((b) => b.kind === 'black' || b.kind === 'queen');
  const cands = [];
  for (const t of targets) {
    for (const [px, py] of POCKETS) {
      const toP = Math.hypot(px - t.x, py - t.y);
      const ux = (px - t.x) / toP, uy = (py - t.y) / toP;
      const gx = t.x - ux * (t.r + 12), gy = t.y - uy * (t.r + 12);
      for (let i = 0; i <= 8; i++) {
        const x = BASE.minX + ((BASE.maxX - BASE.minX) * i) / 8;
        const y = BASE.ai.y;
        if (gy <= y + 4) continue; // no shooting backwards
        const angle = Math.atan2(gy - y, gx - x);
        const dx = Math.cos(angle), dy = Math.sin(angle);
        const cut = 1 - (dx * ux + dy * uy); // 0 = straight
        if (cut > 1.2) continue;
        cands.push({ x, angle, cut: cut + rand() * 0.05 });
      }
    }
  }
  cands.sort((a, b) => a.cut - b.cut);
  let best = null;
  for (const c of cands.slice(0, 12)) {
    for (const power of [0.4, 0.6, 0.85]) {
      const shot = { x: c.x, angle: c.angle, power };
      const after = settle([...live, shoot(striker(c.x, 'ai'), shot)]);
      let score = -c.cut * 2;
      after.forEach((b, i) => {
        if (!b.in || live[i]?.in) return;
        score += b.kind === 'black' ? 10 : b.kind === 'queen' ? 6 : b.kind === 'white' ? -10 : 0;
      });
      if (after[after.length - 1].in) score -= 15;
      if (!best || score > best.score) best = { ...shot, score };
    }
  }
  if (best) return { x: best.x, angle: best.angle, power: best.power };
  // nothing lines up: a firm shot straight down the middle
  return { x: BASE.minX + rand() * (BASE.maxX - BASE.minX), angle: Math.PI / 2 + (rand() - 0.5) * 0.4, power: 0.8 };
}
