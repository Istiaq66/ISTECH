// Kite Fight (ঘুড়ি), the pure parts: wind from the live sky, the sagging string, strings
// crossing, the sawing tug-of-war when they tangle, and the waves of rival kites.

export const W = 360;
export const H = 560;
export const HAND = [180, 548];

// sky.windFrom is where the wind comes from (degrees, 270 = from the west, blowing east).
// Kites need air, so calm or unknown weather still gives a gentle breeze; storms are capped.
export function windFrom(sky) {
  const raw = Number(sky?.windMs);
  const ms = Number.isFinite(raw) ? Math.min(14, Math.max(2, raw)) : 3;
  const dir = Number(sky?.windFrom);
  let h = Number.isFinite(dir) ? -Math.sin((dir * Math.PI) / 180) : 1;
  if (Math.abs(h) < 0.35) h = h < 0 ? -0.35 : 0.35;
  return { ms, x: h * ms };
}

const orient = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

const within = (a, b, p) => Math.min(a[0], b[0]) <= p[0] && p[0] <= Math.max(a[0], b[0])
  && Math.min(a[1], b[1]) <= p[1] && p[1] <= Math.max(a[1], b[1]);

// Touching counts: two strings that meet at a point are tangled.
export function segmentsCross(a, b, c, d) {
  const d1 = orient(c, d, a), d2 = orient(c, d, b), d3 = orient(a, b, c), d4 = orient(a, b, d);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true;
  return (d1 === 0 && within(c, d, a)) || (d2 === 0 && within(c, d, b))
    || (d3 === 0 && within(a, b, c)) || (d4 === 0 && within(a, b, d));
}

// A quadratic curve from hand to kite: it sags under its own weight and bows downwind.
export function stringPath(hand, kite, wind, n = 12) {
  const len = Math.hypot(kite[0] - hand[0], kite[1] - hand[1]);
  const cx = (hand[0] + kite[0]) / 2 + (wind?.x ?? 0) * 0.6;
  const cy = (hand[1] + kite[1]) / 2 + len * 0.16;
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    pts.push([u * u * hand[0] + 2 * u * t * cx + t * t * kite[0], u * u * hand[1] + 2 * u * t * cy + t * t * kite[1]]);
  }
  return pts;
}

// Where two strings first meet (the midpoint of the crossing pieces), or null.
export function crossAt(a, b) {
  for (let i = 0; i < a.length - 1; i++) {
    for (let j = 0; j < b.length - 1; j++) {
      if (segmentsCross(a[i], a[i + 1], b[j], b[j + 1])) {
        return [(a[i][0] + a[i + 1][0] + b[j][0] + b[j + 1][0]) / 4, (a[i][1] + a[i + 1][1] + b[j][1] + b[j + 1][1]) / 4];
      }
    }
  }
  return null;
}

export const crosses = (a, b) => crossAt(a, b) !== null;

// The tangle: your sawing (kite speed in px/s) pushes the meter up, the rival's strength pulls
// it down. +1 cuts the rival, -1 cuts you. Full-speed sawing always beats the strongest rival.
export const SAW_FULL = 400;
export function fight(meter, saw, power, dt) {
  const gain = (Math.min(saw, SAW_FULL) / SAW_FULL) * 1.2;
  const m = Math.max(-1, Math.min(1, meter + (gain - power) * dt));
  return { meter: m, result: m >= 1 ? 'cut' : m <= -1 ? 'lost' : null };
}

export function waveSpec(n) {
  return {
    count: Math.min(5, 1 + Math.floor(n / 2)),
    speed: Math.min(150, 50 + 10 * n),
    power: Math.min(0.7, 0.31 + 0.04 * n),
  };
}
