// The arcade cat's day: naps on its cushion, now and then gets up, climbs the token machine
// and the jukebox onto the cabinet tops, sits a while, and comes home. Pure: positions are in
// the scene's 1400×560 units and every random choice comes from `rand`, so node can test it.

export const HOME = { x: 1338, y: 522 }; // on the cushion
export const SPOTS = {
  token: { x: 1230, y: 328 }, // top of the token machine
  juke: { x: 1126, y: 328 }, // top of the jukebox arch
  ledge: { x: 1044, y: 362 }, // the east end of the cabinet tops
};
export const LEDGE = { min: 380, max: 1044, y: 362 }; // the cabinet tops, end to end
export const WALK = 0.08; // scene units a millisecond (an unhurried cat)

const pick = (list, rand) => list[Math.min(list.length - 1, Math.floor(rand() * list.length))];
const between = (lo, hi, rand) => Math.floor(lo + rand() * (hi - lo));
const walkTo = (x, from) => ({ kind: 'walk', x, y: LEDGE.y, ms: Math.round(Math.abs(x - from) / WALK) });
const jump = (p, ms) => ({ kind: 'jump', x: p.x, y: p.y, ms });

// A walk: `go` takes it from the cushion to a spot on the cabinets, `stay` is what it does
// there, and `back` brings it home (backFrom also serves an early call home).
export function roamPlan(rand) {
  const x = between(LEDGE.min, LEDGE.max - 40, rand);
  const go = [
    { kind: 'pose', pose: 'stand', ms: 300 },
    { kind: 'pose', pose: 'stretch', ms: 900 },
    { kind: 'pose', pose: 'stand', ms: 200 },
    jump(SPOTS.token, 560),
    jump(SPOTS.juke, 420),
    jump(SPOTS.ledge, 400),
    walkTo(x, SPOTS.ledge.x),
  ];
  const stay = [
    { kind: 'idle', pose: 'sit', ms: between(2500, 4500, rand) },
    { kind: 'idle', pose: pick(['groom', 'look', 'dance'], rand), ms: between(2200, 3200, rand) },
    { kind: 'idle', pose: 'sit', ms: between(1500, 3000, rand) },
  ];
  return { go, stay, back: backFrom(x) };
}

export function backFrom(x) {
  return [
    { kind: 'pose', pose: 'stand', ms: 200 },
    walkTo(SPOTS.ledge.x, x),
    jump(SPOTS.juke, 420),
    jump(SPOTS.token, 420),
    jump(HOME, 600),
    { kind: 'pose', pose: 'curl', ms: 0 },
  ];
}

// 'dance': the La Calabaza dance (hat, shades, a pumpkin, and a bop)
const AT_HOME = ['purr', 'meow', 'stretch', 'dance', 'walk'];
const OUT = ['meow', 'groom', 'blink', 'dance', 'home'];

// What a tap does: something new each time, suited to where the cat is.
export function tapAction({ at, last, reduced }, rand) {
  const list = (at === 'out' ? OUT : AT_HOME).filter((a) => a !== last && !(reduced && a === 'walk'));
  return pick(list, rand);
}

export const nextNap = (rand) => between(30_000, 70_000, rand);
