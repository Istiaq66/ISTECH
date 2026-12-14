import { test } from 'node:test';
import assert from 'node:assert/strict';
import { windFrom, segmentsCross, stringPath, crosses, crossAt, fight, waveSpec } from '../playground/arcade/core/kite.js';

test('wind blows the way the sky says, with a gentle breeze when it is calm or unknown', () => {
  const west = windFrom({ windMs: 6, windFrom: 270 });
  assert.ok(west.x > 0, 'a west wind blows east');
  const east = windFrom({ windMs: 6, windFrom: 90 });
  assert.ok(east.x < 0);
  assert.equal(west.ms, 6);
  const calm = windFrom({ windMs: 0, windFrom: 0 });
  assert.ok(calm.ms >= 2 && Math.abs(calm.x) > 0, 'never dead calm: kites need air');
  const none = windFrom(null);
  assert.ok(none.ms >= 2 && Math.abs(none.x) > 0);
  assert.ok(Math.abs(windFrom({ windMs: 40, windFrom: 270 }).x) <= Math.abs(windFrom({ windMs: 14, windFrom: 270 }).x) + 1e-9, 'storms are capped');
});

test('segments that cross are found; ones that do not, are not', () => {
  assert.equal(segmentsCross([0, 0], [10, 10], [0, 10], [10, 0]), true);
  assert.equal(segmentsCross([0, 0], [10, 0], [0, 5], [10, 5]), false);
  assert.equal(segmentsCross([0, 0], [4, 4], [6, 6], [10, 0]), false);
});

test('a string runs from the hand to the kite and sags below the straight line', () => {
  const pts = stringPath([60, 520], [200, 150], { x: 30 }, 10);
  assert.equal(pts.length, 11);
  assert.deepEqual(pts[0], [60, 520]);
  assert.deepEqual(pts[10], [200, 150]);
  const mid = pts[5];
  assert.ok(mid[1] > (520 + 150) / 2, 'sags');
});

test('two strings that cross are tangled', () => {
  const a = stringPath([60, 520], [300, 150], { x: 0 }, 10);
  const b = stringPath([300, 520], [60, 150], { x: 0 }, 10);
  assert.equal(crosses(a, b), true);
  const c = stringPath([320, 520], [330, 150], { x: 0 }, 10);
  assert.equal(crosses(a.slice(0, 3), c), false);
  const at = crossAt(a, b);
  assert.ok(Math.abs(at[0] - 180) < 1, 'mirror strings meet in the middle');
  assert.equal(crossAt(a.slice(0, 3), c), null);
});

test('in a tangle, sawing fast cuts the rival; holding still loses manja', () => {
  let m = 0, result = null, t = 0;
  while (!result && t < 5) { ({ meter: m, result } = fight(m, 320, waveSpec(1).power, 1 / 60)); t += 1 / 60; }
  assert.equal(result, 'cut');
  assert.ok(t < 2.5, `took ${t.toFixed(2)}s`);
  m = 0; result = null; t = 0;
  while (!result && t < 10) { ({ meter: m, result } = fight(m, 0, waveSpec(1).power, 1 / 60)); t += 1 / 60; }
  assert.equal(result, 'lost');
  assert.ok(t > 1.2, 'there is time to react');
});

test('each wave brings more, faster and stronger rivals', () => {
  for (let n = 2; n <= 8; n++) {
    const a = waveSpec(n - 1), b = waveSpec(n);
    assert.ok(b.count >= a.count && b.speed >= a.speed && b.power >= a.power);
    assert.ok(b.count > a.count || b.speed > a.speed || b.power > a.power);
  }
  assert.ok(waveSpec(20).power < 0.8, 'a fast enough player can always win');
});
