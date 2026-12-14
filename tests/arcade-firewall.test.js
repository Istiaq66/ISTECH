import { test } from 'node:test';
import assert from 'node:assert/strict';
import { W, H, PADDLE_Y, LEVELS, parseLevel, levelFor, newBall, stepBall, speedFor, points } from '../playground/arcade/core/firewall.js';
import { seeded } from '../playground/assets/arcade-core.js';

const world = (bricks = [], paddle = { x: W / 2, w: 72 }) => ({ bricks, paddle });

test('levels parse into bricks of the right kinds', () => {
  assert.ok(LEVELS.length >= 6);
  const b = parseLevel(['1.2#p.....']);
  assert.deepEqual(b.map((x) => x.kind), ['1', '2', '#', 'p']);
  assert.deepEqual(b.map((x) => x.hp), [1, 2, Infinity, 1]);
  assert.ok(b[1].x > b[0].x);
  for (const rows of LEVELS) {
    const bricks = parseLevel(rows);
    assert.ok(bricks.some((x) => x.hp !== Infinity), 'every level can be cleared');
    for (const x of bricks) assert.ok(x.x >= 0 && x.x + x.w <= W && x.y + x.h < PADDLE_Y - 100);
  }
});

test('generated levels after the hand-made ones are clearable and mostly breakable', () => {
  const rand = seeded(3);
  for (let n = LEVELS.length; n < LEVELS.length + 20; n++) {
    const bricks = levelFor(n, rand);
    const breakable = bricks.filter((x) => x.hp !== Infinity).length;
    assert.ok(breakable >= 12, `level ${n}: ${breakable}`);
    assert.ok(bricks.length - breakable <= Math.ceil(bricks.length * 0.15));
  }
  assert.deepEqual(levelFor(0, rand), parseLevel(LEVELS[0]));
});

test('the ball gets faster with each level, to a limit', () => {
  assert.ok(speedFor(1) > speedFor(0));
  assert.equal(speedFor(50), speedFor(99));
});

test('walls bounce the ball back in', () => {
  const r = stepBall({ x: 8, y: 300, vx: -300, vy: -100, r: 6 }, 0.05, world());
  assert.ok(r.ball.vx > 0 && r.ball.x >= 6);
  const top = stepBall({ x: 100, y: 8, vx: 50, vy: -300, r: 6 }, 0.05, world());
  assert.ok(top.ball.vy > 0);
});

test('where the ball meets the paddle sets its angle; speed is kept', () => {
  const p = { x: 180, w: 72 };
  const left = stepBall({ x: 152, y: PADDLE_Y - 8, vx: 0, vy: 300, r: 6 }, 0.02, world([], p));
  const right = stepBall({ x: 208, y: PADDLE_Y - 8, vx: 0, vy: 300, r: 6 }, 0.02, world([], p));
  assert.equal(left.paddleHit, true);
  assert.ok(left.ball.vx < 0 && left.ball.vy < 0);
  assert.ok(right.ball.vx > 0 && right.ball.vy < 0);
  assert.ok(Math.abs(Math.hypot(left.ball.vx, left.ball.vy) - 300) < 1);
});

test('a brick is hit, loses a point of health and sends the ball back', () => {
  const bricks = parseLevel(['..........', '....2.....']);
  const b = bricks[0];
  const ball = { x: b.x + b.w / 2, y: b.y + b.h + 8, vx: 0, vy: -300, r: 6 };
  const r = stepBall(ball, 0.03, world(bricks));
  assert.deepEqual(r.hits, [0]);
  assert.equal(r.bricks[0].hp, 1);
  assert.ok(r.ball.vy > 0);
  assert.equal(bricks[0].hp, 2, 'input untouched');
});

test('even a very fast ball cannot pass through a brick', () => {
  const bricks = parseLevel(['..........', '..........', '....1.....']);
  const b = bricks[0];
  const ball = { x: b.x + b.w / 2, y: b.y + b.h + 40, vx: 0, vy: -3000, r: 6 };
  const r = stepBall(ball, 0.05, world(bricks));
  assert.deepEqual(r.hits, [0]);
  assert.ok(r.ball.y > b.y + b.h, 'stopped below the brick');
});

test('steel never breaks', () => {
  const bricks = parseLevel(['..........', '....#.....']);
  const b = bricks[0];
  const r = stepBall({ x: b.x + b.w / 2, y: b.y + b.h + 8, vx: 0, vy: -300, r: 6 }, 0.03, world(bricks));
  assert.equal(r.bricks[0].hp, Infinity);
});

test('a ball past the paddle is lost', () => {
  const r = stepBall({ x: 20, y: H - 4, vx: 0, vy: 300, r: 6 }, 0.05, world());
  assert.equal(r.lost, true);
});

test('new balls leave the paddle upward; points reward tougher bricks', () => {
  const b = newBall({ x: 180, w: 72 }, 0);
  assert.ok(b.vy < 0 && b.y < PADDLE_Y);
  assert.ok(points('2') > points('1'));
  assert.equal(points('#'), 0);
});
