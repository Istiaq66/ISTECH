// Para Dokhol (পাড়া দখল, "take the neighbourhood"), the pure parts: rooftops with a crowd on
// each, squads walking between them, who wins a roof, the rival's next move and the maps,
// each a little harder than the last. Positions are in the 360×560 field; every random choice
// comes from `rand`, so node can test it.

export const W = 360;
export const H = 560;
export const R = 26;          // a roof's radius
export const SPEED = 70;      // a squad walks this many units a second
export const FREE = 0;
export const ME = 1;
export const RIVAL = 2;
const TOP = 40;               // the strip at the top is for the level and the hint

// A squad lands: friends join the crowd, anyone else fights it out one for one.
// More attackers than defenders take the roof with whoever is left; a tie leaves it empty.
export function land(roof, owner, n) {
  if (roof.owner === owner) { roof.troops += n; return; }
  const left = roof.troops - n;
  if (left < 0) { roof.owner = owner; roof.troops = -left; } else roof.troops = left;
}

// Half the crowd (rounded down) sets off from one of `who`'s roofs towards another roof.
export function send(state, from, to, who) {
  const a = state.roofs[from], b = state.roofs[to];
  if (!a || !b || from === to || a.owner !== who) return null;
  const n = Math.floor(a.troops / 2);
  if (n < 1) return null;
  a.troops -= n;
  const sq = { owner: who, n, x: a.x, y: a.y, to };
  state.squads.push(sq);
  return sq;
}

// Owned roofs grow (free ones never do); squads walk and land when they get there.
export function step(state, dt) {
  for (const r of state.roofs) {
    if (r.owner !== FREE && r.troops < r.cap) r.troops = Math.min(r.cap, r.troops + r.rate * dt);
  }
  const walk = SPEED * dt;
  state.squads = state.squads.filter((sq) => {
    const t = state.roofs[sq.to];
    const dx = t.x - sq.x, dy = t.y - sq.y, d = Math.hypot(dx, dy);
    if (d <= walk) { land(t, sq.owner, sq.n); return false; }
    sq.x += (dx / d) * walk;
    sq.y += (dy / d) * walk;
    return true;
  });
}

// The rival's move: from any of its roofs, half the crowd against the weakest roof that half
// can still beat when it arrives (an owned roof keeps growing while the squad walks).
export function aiMove(state, who) {
  let best = null;
  state.roofs.forEach((a, from) => {
    if (a.owner !== who) return;
    const n = Math.floor(a.troops / 2);
    if (n < 2) return;
    state.roofs.forEach((b, to) => {
      if (b.owner === who) return;
      const grow = b.owner === FREE ? 0 : (b.rate * Math.hypot(b.x - a.x, b.y - a.y)) / SPEED;
      const need = Math.min(b.cap, b.troops + grow) + 1;
      if (n < need) return;
      if (!best || need < best.need) best = { from, to, need };
    });
  });
  return best && { from: best.from, to: best.to };
}

export function outcome(state) {
  const has = (who) => state.roofs.some((r) => r.owner === who) || state.squads.some((s) => s.owner === who);
  if (!has(RIVAL)) return 'win';
  if (!has(ME)) return 'lose';
  return null;
}

// Map n: you at the bottom, the rival at the top on more roofs and bigger crowds as n grows,
// free roofs in between, and a rival that thinks faster.
export function makeLevel(n, rand) {
  const between = (lo, hi) => lo + rand() * (hi - lo);
  const roofs = [];
  const fits = (x, y) => roofs.every((r) => Math.hypot(r.x - x, r.y - y) >= R * 2.4);
  const place = (yLo, yHi) => {
    for (let i = 0; i < 400; i++) {
      const x = Math.round(between(R, W - R));
      const y = Math.round(between(yLo, yHi));
      if (fits(x, y)) return { x, y };
    }
    return null;
  };
  const add = (spot, owner, troops, big) => {
    const cap = big ? 50 : 30;
    roofs.push({ ...spot, owner, troops: Math.min(cap, troops), cap, rate: big ? 1.5 : 1, big });
  };

  add(place(H - R - 70, H - R), ME, 20, true);
  const rivals = Math.min(3, 1 + Math.floor(n / 3));
  for (let i = 0; i < rivals; i++) {
    const spot = place(TOP + R, TOP + R + 90 + i * 40);
    if (spot) add(spot, RIVAL, i === 0 ? 18 + 3 * n : 8 + n, i === 0);
  }
  const free = Math.min(8, 4 + Math.floor((n + 1) / 2));
  for (let i = 0; i < free; i++) {
    const spot = place(TOP + R, H - R);
    if (spot) add(spot, FREE, 4 + Math.floor(rand() * 6) + Math.floor(n / 2), rand() < 0.25);
  }
  return { n, roofs, squads: [], ai: { every: Math.max(0.8, 3.4 - 0.25 * (n - 1)) } };
}
