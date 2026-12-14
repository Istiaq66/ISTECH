// Rickshaw Rush: rules for the street runner. Three lanes; the street scrolls toward the
// rickshaw. Rows of buses, cows, potholes and taka coins come one after another; every row
// leaves a clear lane you can reach from the last one.

export const W = 360;
export const H = 560;
export const LANES = 3;
export const PLAYER_Y = 470;
export const BLOCKERS = ['bus', 'cow', 'pothole'];
const HALF = { bus: 62, cow: 24, pothole: 16, coin: 14 };
const PLAYER_HALF = 26;

export const laneX = (lane) => 90 + lane * 90;
export const speedAt = (t) => Math.min(620, 260 + 7 * t);
export const scoreOf = ({ distance, coins, close }) => Math.floor(distance / 10) + coins * 25 + close * 10;

export function makeRow(rand, i, prevClear) {
  let clear = prevClear;
  if (rand() < 0.35) {
    const options = [prevClear - 1, prevClear + 1].filter((l) => l >= 0 && l < LANES);
    clear = options[Math.floor(rand() * options.length)];
  }
  const items = [];
  const p = i < 3 ? 0 : Math.min(0.85, 0.35 + i * 0.0025);
  for (let lane = 0; lane < LANES; lane++) {
    if (lane === clear) {
      if (rand() < 0.4) items.push({ lane, kind: 'coin' });
      continue;
    }
    if (rand() < p) {
      const k = rand();
      items.push({ lane, kind: k < 0.35 ? 'bus' : k < 0.65 ? 'cow' : 'pothole' });
    } else if (rand() < 0.15) {
      items.push({ lane, kind: 'coin' });
    }
  }
  return { items, clear };
}

// What happens when the rickshaw meets an item: 'crash', 'coin' or nothing.
export function collide(player, item) {
  if (item.lane !== player.lane) return null;
  if (Math.abs(item.y - player.y) >= HALF[item.kind] + PLAYER_HALF) return null;
  if (item.kind === 'coin') return 'coin';
  if (player.jumping && item.kind !== 'bus') return null;
  return 'crash';
}

export const itemHalf = (kind) => HALF[kind];
