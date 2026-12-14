import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HOME, SPOTS, LEDGE, WALK, roamPlan, backFrom, tapAction, nextNap } from '../playground/arcade/core/cat.js';

const seq = (...xs) => { let i = 0; return () => xs[i++ % xs.length]; };
const moves = (steps) => steps.filter((s) => s.kind === 'jump' || s.kind === 'walk');
const onSurface = ({ x, y }) => (x === HOME.x && y === HOME.y)
  || Object.values(SPOTS).some((p) => p.x === x && p.y === y)
  || (y === LEDGE.y && x >= LEDGE.min && x <= LEDGE.max);

test('a walk leaves the cushion with a stretch and climbs token machine → jukebox → cabinet tops', () => {
  const { go } = roamPlan(seq(0.5));
  assert.deepEqual(go.slice(0, 2).map((s) => s.pose), ['stand', 'stretch']);
  assert.deepEqual(moves(go).slice(0, 3).map((s) => [s.x, s.y]), [
    [SPOTS.token.x, SPOTS.token.y], [SPOTS.juke.x, SPOTS.juke.y], [SPOTS.ledge.x, SPOTS.ledge.y],
  ]);
  const last = go.at(-1);
  assert.equal(last.kind, 'walk');
  assert.equal(last.y, LEDGE.y);
});

test('every jump and step lands somewhere a cat can stand, and walking takes time for the distance', () => {
  for (const r of [0, 0.2, 0.5, 0.8, 0.999]) {
    const { go, stay, back } = roamPlan(seq(r));
    for (const m of moves([...go, ...back])) assert.ok(onSurface(m), JSON.stringify(m));
    const walk = go.at(-1);
    assert.equal(walk.ms, Math.round(Math.abs(walk.x - SPOTS.ledge.x) / WALK));
    assert.ok(stay.length >= 1 && stay.every((s) => s.kind === 'idle' && s.ms > 0));
  }
});

test('where it sits on the cabinets changes with chance', () => {
  const a = roamPlan(seq(0.05)).go.at(-1).x;
  const b = roamPlan(seq(0.95)).go.at(-1).x;
  assert.ok(Math.abs(a - b) > 300);
});

test('coming home from anywhere on the ledge ends curled on the cushion', () => {
  for (const x of [LEDGE.min, 700, LEDGE.max]) {
    const steps = backFrom(x);
    const m = moves(steps);
    assert.equal(m[0].ms, Math.round(Math.abs(SPOTS.ledge.x - x) / WALK));
    assert.deepEqual([m.at(-1).x, m.at(-1).y], [HOME.x, HOME.y]);
    assert.equal(steps.at(-1).pose, 'curl');
  }
});

test('a tap never does the same thing twice in a row, and fits where the cat is', () => {
  const home = new Set(['purr', 'meow', 'stretch', 'walk', 'dance']);
  const out = new Set(['meow', 'groom', 'blink', 'dance', 'home']);
  for (const r of [0, 0.3, 0.6, 0.99]) {
    for (const last of [null, 'purr', 'meow', 'stretch', 'walk']) {
      const a = tapAction({ at: 'home', last, reduced: false }, seq(r));
      assert.ok(home.has(a) && a !== last, `${a} after ${last}`);
    }
    for (const last of [null, 'meow', 'groom', 'blink']) {
      const a = tapAction({ at: 'out', last, reduced: false }, seq(r));
      assert.ok(out.has(a) && a !== last, `${a} after ${last}`);
    }
  }
});

test('with reduced motion the cat never goes for a walk', () => {
  for (const r of [0, 0.25, 0.5, 0.75, 0.99]) {
    assert.notEqual(tapAction({ at: 'home', last: null, reduced: true }, seq(r)), 'walk');
  }
});

test('the cat naps 30–70 seconds before it gets up on its own', () => {
  assert.equal(nextNap(() => 0), 30_000);
  assert.equal(nextNap(() => 0.999999), 69_999);
});

test('the La Calabaza dance: a tap can start it at home or out, and it sometimes dances on the cabinets by itself', () => {
  const homeActs = new Set([0, 0.2, 0.4, 0.6, 0.8, 0.99].map((r) => tapAction({ at: 'home', last: null, reduced: false }, seq(r))));
  const outActs = new Set([0, 0.2, 0.4, 0.6, 0.8, 0.99].map((r) => tapAction({ at: 'out', last: null, reduced: false }, seq(r))));
  assert.ok(homeActs.has('dance') && outActs.has('dance'));
  const idles = new Set([0, 0.34, 0.67, 0.99].map((r) => roamPlan(seq(r)).stay[1].pose));
  assert.ok(idles.has('dance'), [...idles].join());
});
