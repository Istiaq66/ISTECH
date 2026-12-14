import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  seeded, readBest, better,
  ROUND_MS, waveAt, waveSpec, spawnBug, stepBug,
  ICONS, deal, flip, settle,
  CLEAR_AT, TARGET, RADIUS, cells, neighbours, topRun, makeStack, resolve, applyStep, hasRoom,
} from '../playground/assets/arcade-core.js';

// ---------- shared ----------
test('seeded random is repeatable and in [0, 1)', () => {
  const a = seeded(7), b = seeded(7);
  for (let i = 0; i < 50; i++) {
    const x = a();
    assert.equal(x, b());
    assert.ok(x >= 0 && x < 1);
  }
  assert.notEqual(seeded(1)(), seeded(2)());
});

test('readBest survives missing, broken and odd values', () => {
  const none = { bug: 0, memory: null, hex: 0 };
  assert.deepEqual(readBest(null), none);
  assert.deepEqual(readBest('{'), none);
  assert.deepEqual(readBest('[1,2]'), none);
  assert.deepEqual(readBest('{"bug":"9","memory":{"moves":-1},"hex":-4}'), none);
  assert.deepEqual(readBest('{"bug":31,"memory":{"moves":12,"ms":40500},"hex":30}'),
    { bug: 31, memory: { moves: 12, ms: 40500 }, hex: 30 });
});

test('better: more bugs, more hex tiles, fewer memory moves then less time', () => {
  assert.equal(better('bug', 10, 11), true);
  assert.equal(better('bug', 10, 10), false);
  assert.equal(better('hex', 0, 12), true);
  assert.equal(better('hex', 0, 0), false);
  assert.equal(better('memory', null, { moves: 30, ms: 90000 }), true);
  assert.equal(better('memory', { moves: 12, ms: 50000 }, { moves: 11, ms: 90000 }), true);
  assert.equal(better('memory', { moves: 12, ms: 50000 }, { moves: 12, ms: 49000 }), true);
  assert.equal(better('memory', { moves: 12, ms: 50000 }, { moves: 13, ms: 1000 }), false);
});

// ---------- Bug Squash ----------
test('a round is one minute in four waves that get harder', () => {
  assert.equal(ROUND_MS, 60000);
  assert.equal(waveAt(0), 0);
  assert.equal(waveAt(14999), 0);
  assert.equal(waveAt(15000), 1);
  assert.equal(waveAt(59999), 3);
  assert.equal(waveAt(90000), 3);
  for (let n = 1; n <= 3; n++) {
    const a = waveSpec(n - 1), b = waveSpec(n);
    assert.ok(b.spawnMs < a.spawnMs, 'spawns sooner');
    assert.ok(b.speed > a.speed, 'crawls faster');
    assert.ok(b.maxAlive > a.maxAlive, 'more at once');
    assert.ok(b.lifeMs < a.lifeMs, 'escapes sooner');
    assert.ok(b.lifeMs > 1000, 'still catchable');
  }
});

test('bugs spawn inside the field and never crawl out of it', () => {
  const rand = seeded(3);
  const W = 360, H = 480;
  for (let w = 0; w <= 3; w++) {
    const bug = spawnBug(rand, w, W, H);
    for (let i = 0; i < 1000; i++) {
      const p = stepBug(bug, 16, W, H);
      Object.assign(bug, p);
      assert.ok(bug.x >= 24 && bug.x <= W - 24 && bug.y >= 24 && bug.y <= H - 24, `in bounds: ${bug.x},${bug.y}`);
    }
    assert.ok(Math.hypot(bug.vx, bug.vy) > 0, 'still moving');
  }
});

// ---------- Memory Match ----------
const ids = (s) => s.cards.map((c) => c.icon);
const pairOf = (s, i) => s.cards.findIndex((c, j) => j !== i && c.icon === s.cards[i].icon);
const otherThan = (s, i) => s.cards.findIndex((c, j) => j !== i && c.icon !== s.cards[i].icon && !c.done);

test('deal lays out eight pairs face down', () => {
  assert.equal(ICONS.length, 8);
  const s = deal(seeded(1));
  assert.equal(s.cards.length, 16);
  for (const icon of ICONS) assert.equal(ids(s).filter((x) => x === icon).length, 2);
  assert.ok(s.cards.every((c) => !c.up && !c.done));
  assert.equal(s.moves, 0);
  assert.notDeepEqual(ids(deal(seeded(1))), ids(deal(seeded(2))), 'shuffled');
});

test('a matching pair stays up and counts one move', () => {
  let s = deal(seeded(4));
  let r = flip(s, 0); assert.equal(r.result, 'one'); s = r.s;
  r = flip(s, pairOf(s, 0)); assert.equal(r.result, 'match'); s = r.s;
  assert.equal(s.moves, 1);
  assert.ok(s.cards[0].done && s.cards[pairOf(s, 0)].done);
  assert.deepEqual(s.open, []);
});

test('a missed pair shows until settled; a third tap settles it and opens the new card', () => {
  let s = deal(seeded(5));
  const a = 0, b = otherThan(s, 0);
  s = flip(s, a).s;
  let r = flip(s, b); assert.equal(r.result, 'miss'); s = r.s;
  assert.ok(s.cards[a].up && s.cards[b].up, 'both still showing');
  assert.equal(s.moves, 1);
  const c = s.cards.findIndex((x, j) => j !== a && j !== b);
  r = flip(s, c); assert.equal(r.result, 'one'); s = r.s;
  assert.ok(!s.cards[a].up && !s.cards[b].up, 'missed pair turned back');
  assert.ok(s.cards[c].up);
  assert.deepEqual(s.open, [c]);
  assert.equal(s.moves, 1, 'opening the next card is not a move yet');
  const t = settle(flip(deal(seeded(5)), a).s);
  assert.ok(t.cards[a].up, 'settle leaves a single open card alone');
});

test('flipping an open or finished card is ignored', () => {
  let s = deal(seeded(6));
  s = flip(s, 0).s;
  assert.equal(flip(s, 0).result, 'ignore');
  s = flip(s, pairOf(s, 0)).s;
  assert.equal(flip(s, 0).result, 'ignore');
});

test('the last pair wins, and nothing is mutated along the way', () => {
  let s = deal(seeded(8));
  const before = JSON.stringify(s);
  flip(s, 0);
  assert.equal(JSON.stringify(s), before);
  let last;
  for (let i = 0; i < 16; i++) {
    if (s.cards[i].done) continue;
    s = flip(s, i).s;
    last = flip(s, pairOf(s, i));
    s = last.s;
  }
  assert.equal(last.result, 'won');
  assert.equal(s.moves, 8);
});

// ---------- Hex Mini ----------
const board = (entries) => Object.fromEntries(cells(RADIUS).map((k) => [k, []]).concat(entries));
const tops = (b) => Object.fromEntries(Object.entries(b).filter(([, s]) => s.length).map(([k, s]) => [k, topRun(s).colour]));

test('the board is a small hex with six neighbours inside', () => {
  const all = cells(RADIUS);
  assert.equal(all.length, 3 * RADIUS * (RADIUS + 1) + 1);
  assert.equal(neighbours('0,0').length, 6);
  for (const n of neighbours('0,0')) assert.ok(all.includes(n));
  assert.ok(neighbours(`${RADIUS},0`).length < 6, 'edge cells have fewer');
});

test('topRun reads the same-colour run on top', () => {
  assert.deepEqual(topRun(['a', 'b', 'b']), { colour: 'b', n: 2 });
  assert.deepEqual(topRun(['a']), { colour: 'a', n: 1 });
  assert.deepEqual(topRun([]), { colour: null, n: 0 });
});

test('makeStack gives 2 to 5 tiles in at most two runs', () => {
  const rand = seeded(9);
  for (let i = 0; i < 200; i++) {
    const s = makeStack(rand);
    assert.ok(s.length >= 2 && s.length <= 5);
    const runs = s.filter((c, j) => j === 0 || s[j - 1] !== c).length;
    assert.ok(runs <= 2);
  }
});

test('a neighbour gives up only its top run', () => {
  const b = board([['0,0', ['r', 'r']], ['1,0', ['g', 'r', 'r', 'r']]]);
  const before = JSON.stringify(b);
  const out = resolve(b, '0,0');
  assert.equal(JSON.stringify(b), before, 'input untouched');
  assert.deepEqual(out.board['0,0'], ['r', 'r', 'r', 'r', 'r']);
  assert.deepEqual(out.board['1,0'], ['g']);
  assert.equal(out.cleared, 0);
});

test('merges chain from cell to cell, then ten of a colour clear', () => {
  // placing blue at the centre pulls blue from 1,0; 1,0 then shows yellow and pulls yellow from 2,0
  const b = board([
    ['0,0', ['b', 'b', 'b', 'b']],
    ['1,0', ['y', 'y', 'b', 'b', 'b']],
    ['2,0', ['y', 'y', 'y']],
    ['-1,0', ['b', 'b', 'b']],
  ]);
  const out = resolve(b, '0,0');
  assert.deepEqual(out.board['0,0'], [], 'ten blue cleared');
  assert.equal(out.cleared, 10);
  assert.deepEqual(out.board['1,0'].concat(out.board['2,0']).sort(), ['y', 'y', 'y', 'y', 'y']);
  assert.ok(out.steps.some((s) => s.type === 'clear' && s.at === '0,0' && s.n === 10));
});

test('after resolving, no two neighbours share a top colour', () => {
  const rand = seeded(11);
  for (let game = 0; game < 30; game++) {
    let b = board([]);
    for (let turn = 0; turn < 12; turn++) {
      const empty = Object.keys(b).filter((k) => !b[k].length);
      if (!empty.length) break;
      const at = empty[Math.floor(rand() * empty.length)];
      b = resolve({ ...b, [at]: makeStack(rand) }, at).board;
      const t = tops(b);
      for (const k of Object.keys(t)) for (const n of neighbours(k)) {
        if (t[n]) assert.notEqual(t[n], t[k], `${k} and ${n} both ${t[k]}`);
      }
    }
  }
});

test('replaying the steps gives the resolved board', () => {
  const rand = seeded(12);
  let b = board([]);
  for (let turn = 0; turn < 15 && hasRoom(b); turn++) {
    const empty = Object.keys(b).filter((k) => !b[k].length);
    const at = empty[Math.floor(rand() * empty.length)];
    const placed = { ...b, [at]: makeStack(rand) };
    const out = resolve(placed, at);
    let replay = structuredClone(placed);
    for (const step of out.steps) replay = applyStep(replay, step);
    assert.deepEqual(replay, out.board);
    b = out.board;
  }
});

test('hasRoom is false only when every cell holds a stack', () => {
  assert.equal(hasRoom(board([])), true);
  const full = Object.fromEntries(cells(RADIUS).map((k) => [k, ['r']]));
  assert.equal(hasRoom(full), false);
});

// A plain greedy player (most tiles cleared, then most same-colour neighbours) should
// win a fair share of games: the level is a taste, not a wall.
test('the level is fair: a simple greedy player often reaches the target', () => {
  let wins = 0;
  const GAMES = 40;
  for (let seed = 1; seed <= GAMES; seed++) {
    const rand = seeded(seed * 97);
    let b = board([]);
    let cleared = 0;
    let tray = [makeStack(rand), makeStack(rand), makeStack(rand)];
    for (let turn = 0; turn < 200 && cleared < TARGET; turn++) {
      if (!tray.some(Boolean)) tray = [makeStack(rand), makeStack(rand), makeStack(rand)];
      const empty = Object.keys(b).filter((k) => !b[k].length);
      if (!empty.length) break;
      let best = null;
      tray.forEach((stack, ti) => {
        if (!stack) return;
        for (const at of empty) {
          const out = resolve({ ...b, [at]: stack }, at);
          const touch = neighbours(at).filter((n) => b[n]?.length && topRun(b[n]).colour === topRun(stack).colour).length;
          const free = Object.values(out.board).filter((s) => !s.length).length;
          const score = out.cleared * 100 + touch * 10 + free;
          if (!best || score > best.score) best = { score, ti, out };
        }
      });
      b = best.out.board;
      cleared += best.out.cleared;
      tray[best.ti] = null;
    }
    if (cleared >= TARGET) wins++;
  }
  assert.ok(wins >= GAMES * 0.3, `greedy won ${wins}/${GAMES}`);
  assert.equal(CLEAR_AT, 10);
});
