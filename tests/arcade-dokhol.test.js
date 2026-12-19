import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  W, H, R, ME, RIVAL, FREE, SPEED, makeLevel, send, land, step, aiMove, outcome,
} from '../playground/arcade/core/dokhol.js';

// a small seeded random, so levels are the same every run
const seeded = (s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
const roof = (owner, troops, x = 100, y = 100, cap = 30) => ({ x, y, owner, troops, cap, rate: 1 });
const state = (roofs) => ({ roofs, squads: [] });

test('landing on your own roof reinforces it', () => {
  const r = roof(ME, 10);
  land(r, ME, 6);
  assert.equal(r.owner, ME);
  assert.equal(r.troops, 16);
});

test('landing on someone else\'s roof fights; more attackers take it with what is left', () => {
  const a = roof(RIVAL, 10);
  land(a, ME, 6);
  assert.equal(a.owner, RIVAL);
  assert.equal(a.troops, 4);
  const b = roof(FREE, 5);
  land(b, ME, 8);
  assert.equal(b.owner, ME);
  assert.equal(b.troops, 3);
  const tie = roof(RIVAL, 7);
  land(tie, ME, 7);
  assert.equal(tie.owner, RIVAL, 'a tie leaves the defender holding an empty roof');
  assert.equal(tie.troops, 0);
});

test('sending moves half the roof (rounded down) out as one squad', () => {
  const s = state([roof(ME, 21, 100, 400), roof(FREE, 5, 200, 100)]);
  const sq = send(s, 0, 1, ME);
  assert.ok(sq);
  assert.equal(sq.n, 10);
  assert.equal(sq.owner, ME);
  assert.equal(s.roofs[0].troops, 11);
  assert.equal(s.squads.length, 1);
});

test('you cannot send from a roof that is not yours, to itself, or with fewer than two', () => {
  const s = state([roof(ME, 20), roof(RIVAL, 20, 200, 200), roof(ME, 1, 300, 300)]);
  assert.equal(send(s, 1, 0, ME), null);
  assert.equal(send(s, 0, 0, ME), null);
  assert.equal(send(s, 2, 0, ME), null);
  assert.equal(s.squads.length, 0);
});

test('owned roofs grow up to their cap; free roofs do not grow', () => {
  const s = state([roof(ME, 10, 100, 100, 12), roof(FREE, 5, 200, 200)]);
  step(s, 1);
  assert.equal(s.roofs[0].troops, 11);
  assert.equal(s.roofs[1].troops, 5);
  for (let i = 0; i < 10; i++) step(s, 1);
  assert.equal(s.roofs[0].troops, 12, 'stops at the cap');
});

test('a squad walks at SPEED and lands when it gets there', () => {
  const s = state([roof(ME, 20, 100, 400), roof(FREE, 4, 100, 400 - SPEED * 2)]);
  send(s, 0, 1, ME);
  step(s, 1);
  assert.equal(s.squads.length, 1, 'still on the way after one second');
  assert.ok(Math.abs(s.squads[0].y - (400 - SPEED)) < 1e-6);
  step(s, 1.01);
  assert.equal(s.squads.length, 0);
  assert.equal(s.roofs[1].owner, ME);
  assert.equal(s.roofs[1].troops, 6);
});

test('the rival attacks a roof it can beat, and waits when it can beat none', () => {
  const s = state([roof(RIVAL, 30, 100, 100), roof(FREE, 6, 100, 200), roof(ME, 40, 300, 450)]);
  assert.deepEqual(aiMove(s, RIVAL), { from: 0, to: 1 });
  const none = state([roof(RIVAL, 8, 100, 100), roof(ME, 40, 300, 450)]);
  assert.equal(aiMove(none, RIVAL), null);
});

test('the rival goes for the weakest beatable roof', () => {
  const s = state([roof(RIVAL, 40, 180, 100), roof(FREE, 12, 100, 250), roof(ME, 3, 260, 250)]);
  assert.deepEqual(aiMove(s, RIVAL), { from: 0, to: 2 });
});

test('the map is won when the rival has no roofs and no one on the road; lost the other way', () => {
  assert.equal(outcome(state([roof(ME, 5), roof(FREE, 5, 200, 200)])), 'win');
  assert.equal(outcome(state([roof(RIVAL, 5), roof(FREE, 5, 200, 200)])), 'lose');
  assert.equal(outcome(state([roof(ME, 5), roof(RIVAL, 5, 200, 200)])), null);
  const walking = { roofs: [roof(ME, 5)], squads: [{ owner: RIVAL, n: 3 }] };
  assert.equal(outcome(walking), null, 'a rival squad still on the road can take a roof back');
});

test('a level starts you and the rival on one roof each, the rest free, all on the field and apart', () => {
  for (let n = 1; n <= 12; n++) {
    const lv = makeLevel(n, seeded(n));
    const mine = lv.roofs.filter((r) => r.owner === ME);
    const theirs = lv.roofs.filter((r) => r.owner === RIVAL);
    assert.equal(mine.length, 1, `level ${n}`);
    assert.ok(theirs.length >= 1);
    for (const r of lv.roofs) {
      assert.ok(r.x >= R && r.x <= W - R && r.y >= R + 40 && r.y <= H - R, `level ${n} roof on the field`);
      assert.ok(r.troops >= 0 && r.troops <= r.cap);
    }
    for (let i = 0; i < lv.roofs.length; i++) {
      for (let j = i + 1; j < lv.roofs.length; j++) {
        const a = lv.roofs[i], b = lv.roofs[j];
        assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= R * 2.4, `level ${n}: roofs ${i},${j} overlap`);
      }
    }
    assert.ok(mine[0].y > H / 2 && theirs[0].y < H / 2, 'you start at the bottom, the rival at the top');
  }
});

test('later levels are harder: a faster rival with more on its side', () => {
  const a = makeLevel(1, seeded(7));
  const b = makeLevel(9, seeded(7));
  assert.ok(b.ai.every < a.ai.every, 'the rival thinks faster');
  const force = (lv) => lv.roofs.filter((r) => r.owner === RIVAL).reduce((t, r) => t + r.troops, 0);
  assert.ok(force(b) > force(a), 'and starts stronger');
  assert.deepEqual(makeLevel(4, seeded(3)), makeLevel(4, seeded(3)), 'the same seed gives the same map');
});
