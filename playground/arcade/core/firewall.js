// Firewall: a brick breaker. Rules and ball physics, no DOM. Units are game pixels on a
// 360×560 field; the paddle is the firewall, bricks are malware blocks.

export const W = 360;
export const H = 560;
export const PADDLE_Y = 520;
export const PADDLE_H = 12;
const COLS = 10;
const TOP = 74;
const PITCH_X = 34;
const PITCH_Y = 19;
const BRICK_W = 32;
const BRICK_H = 16;
const MAX_TILT = (60 * Math.PI) / 180;

// '.' empty · '1' one hit · '2' two hits · '#' steel (never breaks) · 'p' drops a power-up
export const LEVELS = [
  ['..........', '.11111111.', '.11111111.', '.1111p111.', '.11111111.'],
  ['1.1.1.1.1.', '.2.2.2.2.2', '1.1.p.1.1.', '.2.2.2.2.2', '1.1.1.1.1.'],
  ['2222222222', '1111p11111', '#11111111#', '11#1111#11', '1111111111'],
  ['....22....', '...2112...', '..211p12..', '.21111112.', '..211112..', '...2112...', '....22....'],
  ['#.1111.1.#', '#.1p11.1.#', '#.1111.1.#', '#.2222.2.#', '#.1111.1.#'],
  ['2222.11111', '.22..1....', '.22..11p11', '.22......1', '2222.11111', '..........', 'p11111111p'],
];

export function parseLevel(rows) {
  const bricks = [];
  rows.forEach((row, r) => {
    [...row].forEach((kind, c) => {
      if (!'12#p'.includes(kind)) return;
      bricks.push({
        x: 10 + c * PITCH_X + 1, y: TOP + r * PITCH_Y, w: BRICK_W, h: BRICK_H, kind,
        hp: kind === '#' ? Infinity : kind === '2' ? 2 : 1,
      });
    });
  });
  return bricks;
}

export function levelFor(n, rand) {
  if (n < LEVELS.length) return parseLevel(LEVELS[n]);
  const k = n - LEVELS.length;
  const rowsN = Math.min(9, 6 + Math.floor(k / 3));
  const density = Math.min(0.8, 0.55 + 0.03 * k);
  for (;;) {
    const rows = [];
    for (let r = 0; r < rowsN; r++) {
      let row = '';
      for (let c = 0; c < COLS; c++) {
        if (rand() >= density) { row += '.'; continue; }
        const x = rand();
        row += x < 0.08 ? '#' : x < 0.18 ? 'p' : x < 0.45 ? '2' : '1';
      }
      rows.push(row);
    }
    const bricks = parseLevel(rows);
    // keep steel to a few blocks
    const cap = Math.floor(bricks.length * 0.15);
    let steel = 0;
    for (const b of bricks) if (b.kind === '#' && ++steel > cap) { b.kind = '1'; b.hp = 1; }
    if (bricks.filter((b) => b.hp !== Infinity).length >= 12) return bricks;
  }
}

export const speedFor = (level) => Math.min(300 + 18 * level, 480);
export const points = (kind) => ({ 1: 50, 2: 80, p: 60 }[kind] ?? 0);

export function newBall(paddle, level) {
  const s = speedFor(level);
  const a = 0.35;
  return { x: paddle.x, y: PADDLE_Y - 7, vx: s * Math.sin(a), vy: -s * Math.cos(a), r: 6 };
}

// Move one ball for dt seconds in small sub-steps so it never skips through a brick.
export function stepBall(ball, dt, { bricks, paddle }) {
  const b = { ...ball };
  const out = bricks.map((x) => ({ ...x }));
  const hits = [];
  let lost = false;
  let paddleHit = false;
  const n = Math.max(1, Math.ceil((Math.hypot(b.vx, b.vy) * dt) / 3));
  const h = dt / n;
  for (let i = 0; i < n; i++) {
    b.x += b.vx * h;
    b.y += b.vy * h;
    if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx); }
    if (b.x > W - b.r) { b.x = W - b.r; b.vx = -Math.abs(b.vx); }
    if (b.y < b.r) { b.y = b.r; b.vy = Math.abs(b.vy); }

    const half = paddle.w / 2;
    if (b.vy > 0 && b.y + b.r >= PADDLE_Y && b.y - b.r <= PADDLE_Y + PADDLE_H
      && b.x >= paddle.x - half - b.r && b.x <= paddle.x + half + b.r) {
      const off = Math.max(-1, Math.min(1, (b.x - paddle.x) / half));
      const s = Math.hypot(b.vx, b.vy);
      b.vx = s * Math.sin(off * MAX_TILT);
      b.vy = -s * Math.cos(off * MAX_TILT);
      b.y = PADDLE_Y - b.r;
      paddleHit = true;
    }

    for (let j = 0; j < out.length; j++) {
      const k = out[j];
      if (k.hp <= 0) continue;
      const nx = Math.max(k.x, Math.min(b.x, k.x + k.w));
      const ny = Math.max(k.y, Math.min(b.y, k.y + k.h));
      const dx = b.x - nx;
      const dy = b.y - ny;
      if (dx * dx + dy * dy >= b.r * b.r) continue;
      // hit the top/bottom face, a side face, or a corner (bounce on the larger component)
      const vertical = dx === 0 || (dy !== 0 && Math.abs(dy) >= Math.abs(dx));
      if (vertical) {
        const fromBelow = b.y > k.y + k.h / 2;
        b.vy = fromBelow ? Math.abs(b.vy) : -Math.abs(b.vy);
        b.y = fromBelow ? k.y + k.h + b.r : k.y - b.r;
      } else {
        const fromRight = b.x > k.x + k.w / 2;
        b.vx = fromRight ? Math.abs(b.vx) : -Math.abs(b.vx);
        b.x = fromRight ? k.x + k.w + b.r : k.x - b.r;
      }
      if (k.hp !== Infinity) k.hp -= 1;
      hits.push(j);
      break;
    }

    if (b.y - b.r > H) { lost = true; break; }
  }
  return { ball: b, bricks: out, hits, lost, paddleHit };
}
