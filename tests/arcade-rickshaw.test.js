import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LANES, laneX, speedAt, makeRow, collide, scoreOf, BLOCKERS } from '../playground/arcade/core/rickshaw.js';
import { seeded } from '../playground/assets/arcade-core.js';

test('three lanes, left to right', () => {
  assert.equal(LANES, 3);
  assert.ok(laneX(0) < laneX(1) && laneX(1) < laneX(2));
});

test('the street speeds up over time, to a limit', () => {
  assert.ok(speedAt(30) > speedAt(0));
  assert.ok(speedAt(60) >= speedAt(30));
  assert.equal(speedAt(500), speedAt(1000));
});

test('every row leaves a clear lane, reachable from the last one', () => {
  const rand = seeded(42);
  let clear = 1;
  const kinds = new Set();
  for (let i = 0; i < 2000; i++) {
    const row = makeRow(rand, i, clear);
    const hazard = new Set(row.items.filter((x) => x.kind !== 'coin').map((x) => x.lane));
    assert.ok(!hazard.has(row.clear), `row ${i}: lane ${row.clear} is not clear`);
    assert.ok(Math.abs(row.clear - clear) <= 1, `row ${i}: jumped from ${clear} to ${row.clear}`);
    for (const x of row.items) { assert.ok(x.lane >= 0 && x.lane < LANES); kinds.add(x.kind); }
    const lanes = row.items.map((x) => x.lane);
    assert.equal(new Set(lanes).size, lanes.length, 'one thing per lane');
    clear = row.clear;
  }
  for (const k of ['bus', 'cow', 'pothole', 'coin']) assert.ok(kinds.has(k), `${k} appears`);
});

test('rows get busier further down the road', () => {
  const rand = seeded(7);
  const busy = (from) => {
    let n = 0;
    for (let i = from; i < from + 300; i++) n += makeRow(rand, i, 1).items.filter((x) => BLOCKERS.includes(x.kind)).length;
    return n;
  };
  assert.ok(busy(200) > busy(0));
});

test('collisions: buses always crash; jumping clears potholes and cows; coins are picked up', () => {
  const at = { lane: 1, y: 480, jumping: false };
  const item = (kind, y = 480) => ({ lane: 1, kind, y });
  assert.equal(collide(at, item('bus')), 'crash');
  assert.equal(collide(at, item('cow')), 'crash');
  assert.equal(collide(at, item('pothole')), 'crash');
  assert.equal(collide(at, item('coin')), 'coin');
  const up = { ...at, jumping: true };
  assert.equal(collide(up, item('pothole')), null);
  assert.equal(collide(up, item('cow')), null);
  assert.equal(collide(up, item('bus')), 'crash');
  assert.equal(collide(up, item('coin')), 'coin');
  assert.equal(collide(at, { lane: 0, kind: 'bus', y: 480 }), null, 'other lane');
  assert.equal(collide(at, item('bus', 200)), null, 'far ahead');
});

test('score counts distance, coins and close calls', () => {
  assert.equal(scoreOf({ distance: 0, coins: 0, close: 0 }), 0);
  assert.ok(scoreOf({ distance: 1000, coins: 0, close: 0 }) > 0);
  assert.ok(scoreOf({ distance: 1000, coins: 2, close: 0 }) > scoreOf({ distance: 1000, coins: 0, close: 0 }));
  assert.ok(scoreOf({ distance: 1000, coins: 0, close: 3 }) > scoreOf({ distance: 1000, coins: 0, close: 0 }));
});
