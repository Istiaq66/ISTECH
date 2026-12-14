import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BOARD, POCKETS, rack, striker, step, moving, settle, shoot, BASE, afterShot, aiShot, scoreFor, aimFromPull, PULL,
} from '../playground/arcade/core/carrom.js';
import { seeded } from '../playground/assets/arcade-core.js';

const coin = (x, y, vx = 0, vy = 0, kind = 'white') => ({ x, y, vx, vy, r: 9, m: 1, kind, in: false });
const overlaps = (bodies) => {
  const live = bodies.filter((b) => !b.in);
  for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
    const a = live[i], b = live[j];
    if (Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r - 0.5) return true;
  }
  return false;
};

test('the rack: six white, six black and the queen, none overlapping, all on the board', () => {
  const r = rack();
  assert.equal(r.filter((b) => b.kind === 'white').length, 6);
  assert.equal(r.filter((b) => b.kind === 'black').length, 6);
  assert.equal(r.filter((b) => b.kind === 'queen').length, 1);
  assert.equal(overlaps(r), false);
  for (const b of r) assert.ok(b.x > BOARD.min && b.x < BOARD.max && b.y > BOARD.min && b.y < BOARD.max);
});

test('a head-on hit between equal pieces passes the motion on, keeping momentum', () => {
  let bodies = [coin(150, 180, 300, 0), coin(190, 180)];
  for (let i = 0; i < 20; i++) bodies = step(bodies, 1 / 120);
  const p = bodies.reduce((s, b) => s + b.m * b.vx, 0);
  assert.ok(bodies[1].vx > bodies[0].vx, 'the struck piece moves on faster');
  assert.ok(bodies[1].vx > 150);
  assert.ok(p > 0 && p <= 300 + 1e-6, 'momentum is not created');
});

test('walls bounce; even a very fast piece stays on the board', () => {
  let bodies = [coin(180, 180, 5000, 1700)];
  for (let i = 0; i < 240; i++) {
    bodies = step(bodies, 1 / 120);
    const b = bodies[0];
    if (b.in) break;
    assert.ok(b.x >= BOARD.min + b.r - 0.01 && b.x <= BOARD.max - b.r + 0.01, `x ${b.x}`);
    assert.ok(b.y >= BOARD.min + b.r - 0.01 && b.y <= BOARD.max - b.r + 0.01, `y ${b.y}`);
  }
});

test('a piece rolling into a corner drops in', () => {
  const [px, py] = POCKETS[0];
  let bodies = [coin(px + 40, py + 40, -300, -300)];
  for (let i = 0; i < 120; i++) bodies = step(bodies, 1 / 120);
  assert.equal(bodies[0].in, true);
});

test('pieces never end a step overlapping, even in a crowd', () => {
  const rand = seeded(2);
  let bodies = rack();
  bodies.push({ ...striker(180, 'player'), vx: 40, vy: -1100 });
  for (let i = 0; i < 600; i++) {
    bodies = step(bodies, 1 / 120);
    assert.equal(overlaps(bodies), false, `step ${i}`);
  }
  void rand;
});

test('friction brings everything to rest', () => {
  let bodies = [...rack(), { ...striker(180, 'player'), vx: 0, vy: -900 }];
  bodies = settle(bodies);
  assert.equal(moving(bodies), false);
});

test('a shot starts the striker from its baseline, aimed and with power', () => {
  const s = shoot(striker(150, 'player'), { angle: -Math.PI / 2, power: 1 });
  assert.equal(s.y, BASE.player.y);
  assert.ok(s.vy < -500 && Math.abs(s.vx) < 1e-6);
  const weak = shoot(striker(150, 'player'), { angle: -Math.PI / 2, power: 0.2 });
  assert.ok(Math.abs(weak.vy) < Math.abs(s.vy));
  assert.equal(striker(-50, 'player').x, BASE.minX, 'kept on the baseline');
});

test('turn rules: your own piece in shoots again; the striker in is a foul; otherwise the turn passes', () => {
  const start = { turn: 'player', pocketed: { player: [], ai: [] }, queen: null };
  let r = afterShot(start, ['white']);
  assert.equal(r.turn, 'player');
  assert.deepEqual(r.pocketed.player, ['white']);
  r = afterShot(start, []);
  assert.equal(r.turn, 'ai');
  r = afterShot({ ...start, pocketed: { player: ['white', 'white'], ai: [] } }, ['striker']);
  assert.equal(r.turn, 'ai');
  assert.equal(r.pocketed.player.length, 1, 'a foul returns one of your pieces');
  assert.equal(r.returned, 'white');
  r = afterShot(start, ['black']);
  assert.equal(r.turn, 'ai', "the other side's piece counts for them");
  assert.deepEqual(r.pocketed.ai, ['black']);
  r = afterShot(start, ['queen']);
  assert.equal(r.queen, 'player');
  assert.equal(r.turn, 'player');
});

test('score: your pieces, the queen and a win bonus', () => {
  assert.equal(scoreFor({ pocketed: { player: ['white', 'white'], ai: [] }, queen: null }, false), 2);
  assert.equal(scoreFor({ pocketed: { player: ['white'], ai: [] }, queen: 'player' }, false), 4);
  assert.equal(scoreFor({ pocketed: { player: Array(6).fill('white'), ai: [] }, queen: null }, true), 11);
});

test('the computer picks a legal shot and often pockets something on an easy table', () => {
  const rand = seeded(9);
  const [px, py] = POCKETS[2];
  // a black piece sitting just off a pocket on the far side, nothing in the way
  const bodies = [coin(px + 22, py - 22, 0, 0, 'black')];
  const shot = aiShot(bodies, rand);
  assert.ok(shot.x >= BASE.minX && shot.x <= BASE.maxX);
  assert.ok(shot.power > 0 && shot.power <= 1);
  const after = settle([...bodies, shoot(striker(shot.x, 'ai'), shot)]);
  assert.equal(after[0].in, true, 'it sinks the easy one');
  assert.equal(after[1].in, false, 'without sinking its striker');
});

test('aim: pulling back shoots the other way, in any direction, even down behind your baseline', () => {
  const at = { x: 150, y: BASE.player.y };
  const up = aimFromPull(at, { x: 150, y: at.y + PULL / 2 });
  assert.ok(Math.abs(up.angle + Math.PI / 2) < 1e-9);
  assert.equal(up.power, 0.5);
  assert.equal(up.ok, true);
  const down = aimFromPull(at, { x: 150, y: at.y - PULL / 2 });
  assert.ok(Math.abs(down.angle - Math.PI / 2) < 1e-9);
  assert.equal(down.ok, true);
  const backCut = aimFromPull(at, { x: at.x + 40, y: at.y - 40 });
  assert.ok(Math.sin(backCut.angle) > 0 && Math.cos(backCut.angle) < 0);
  assert.equal(backCut.ok, true);
  assert.equal(aimFromPull(at, { x: 150, y: at.y + PULL * 3 }).power, 1);
  assert.equal(aimFromPull(at, { x: 151, y: at.y + 2 }).ok, false); // a nudge is not a shot
});

test('a downward shot from the baseline stays on the board and comes to rest', () => {
  let bodies = [shoot(striker(150, 'player'), { angle: Math.PI / 2, power: 1 })];
  for (let i = 0; i < 2000 && moving(bodies); i++) bodies = step(bodies, 1 / 120);
  const s = bodies[0];
  assert.equal(moving(bodies), false);
  assert.ok(s.in || (s.y >= BOARD.min && s.y <= BOARD.max));
});
