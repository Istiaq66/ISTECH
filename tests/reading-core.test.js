import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  FONT_STEPS, THEMES, readSettings, readPlace, pageFor, fractionFor, step, shelfLayout, SHELF, fitSpine, labelStyle, luminance, shelfTap,
} from '../playground/assets/reading-core.js';

test('font steps and themes', () => {
  assert.deepEqual(FONT_STEPS, [0.9, 1, 1.12, 1.25, 1.4]);
  assert.deepEqual(THEMES, ['light', 'sepia', 'dark']);
});

test('readSettings falls back to sepia, normal size', () => {
  assert.deepEqual(readSettings(null), { font: 1, theme: 'sepia', lamp: 'warm' });
  assert.deepEqual(readSettings('not json'), { font: 1, theme: 'sepia', lamp: 'warm' });
  assert.deepEqual(readSettings('{"font":9}'), { font: 1, theme: 'sepia', lamp: 'warm' });
  assert.deepEqual(readSettings('{"font":3,"theme":"dark","lamp":"cool"}'), { font: 3, theme: 'dark', lamp: 'cool' });
  assert.deepEqual(readSettings('{"font":2,"theme":"neon","lamp":"x"}'), { font: 2, theme: 'sepia', lamp: 'warm' });
});

test('readPlace clamps to the book', () => {
  assert.deepEqual(readPlace(null, 12), { chapter: 1, fraction: 0 });
  assert.deepEqual(readPlace('{"chapter":5,"fraction":0.4}', 12), { chapter: 5, fraction: 0.4 });
  assert.deepEqual(readPlace('{"chapter":50,"fraction":0.4}', 12), { chapter: 1, fraction: 0 });
  assert.deepEqual(readPlace('{"chapter":2,"fraction":7}', 12), { chapter: 1, fraction: 0 });
});

test('a place survives repagination (text size change)', () => {
  assert.equal(fractionFor(7, 20), 0.35);
  assert.equal(pageFor(fractionFor(7, 20), 13), 4);
  assert.equal(pageFor(1, 13), 12);
  assert.equal(pageFor(0, 1), 0);
});

test('step turns pages, then chapters, then stops', () => {
  assert.deepEqual(step({ chapter: 2 }, 1, 3, 10, 5), { action: 'page', page: 4 });
  assert.deepEqual(step({ chapter: 2 }, 1, 9, 10, 5), { action: 'chapter', chapter: 3, atEnd: false });
  assert.deepEqual(step({ chapter: 5 }, 1, 9, 10, 5), { action: 'none' });
  assert.deepEqual(step({ chapter: 3 }, -1, 0, 10, 5), { action: 'chapter', chapter: 2, atEnd: true });
  assert.deepEqual(step({ chapter: 1 }, -1, 0, 10, 5), { action: 'none' });
  assert.deepEqual(step({ chapter: 1 }, -1, 4, 10, 5), { action: 'page', page: 3 });
});

test('shelfLayout puts 15 books on three shelves, inside the case, without overlap', () => {
  const slots = shelfLayout(15);
  assert.equal(slots.length, 15);
  assert.deepEqual([...new Set(slots.map((s) => s.base))], SHELF.bases);
  for (const s of slots) {
    assert.ok(s.x >= SHELF.left && s.x + s.w <= SHELF.right, `spine x ${s.x}..${s.x + s.w}`);
    assert.ok(s.hit.x >= SHELF.left && s.hit.x + s.hit.w <= SHELF.right);
    assert.ok(s.h <= 96 && s.h >= 70);
  }
  for (const base of SHELF.bases) {
    const row = slots.filter((s) => s.base === base).sort((a, b) => a.x - b.x);
    for (let i = 1; i < row.length; i++) assert.ok(row[i].hit.x >= row[i - 1].hit.x + row[i - 1].hit.w, 'tap areas do not overlap');
  }
});

test('shelfLayout tap areas are wide enough for a finger on a phone', () => {
  // the room is about 340px wide on a phone: 800 units -> 0.42px per unit; 60 units ~ 25px, plus the tall slot
  for (const n of [3, 7, 15]) for (const s of shelfLayout(n)) {
    assert.ok(s.hit.w >= 60, `hit width ${s.hit.w} for ${n} books`);
    assert.ok(s.hit.h >= 100);
  }
});

test('shelfLayout fills shelves evenly and uses fewer shelves for fewer books', () => {
  assert.deepEqual(shelfLayout(7).map((s) => s.base).filter((b, i, a) => a.indexOf(b) === i).length, 2);
  assert.equal(new Set(shelfLayout(4).map((s) => s.base)).size, 1);
  const per = SHELF.bases.map((b) => shelfLayout(14).filter((s) => s.base === b).length);
  assert.ok(Math.max(...per) - Math.min(...per) <= 1, `per shelf ${per}`);
});

test('shelfLayout spines fit their slots with a gap between books', () => {
  for (const base of SHELF.bases) {
    const row = shelfLayout(15).filter((s) => s.base === base).sort((a, b) => a.x - b.x);
    for (const s of row) assert.ok(s.w <= s.hit.w && s.x >= s.hit.x);
    for (let i = 1; i < row.length; i++) assert.ok(row[i].x - (row[i - 1].x + row[i - 1].w) >= 2);
  }
  // fuller books than before (they were 50-60 units wide)
  assert.ok(Math.min(...shelfLayout(15).map((s) => s.w)) >= 60);
});

const half = (s) => s.length * 0.5;
test('fitSpine splits long names onto two lines and keeps short ones big', () => {
  assert.deepEqual(fitSpine('As a Man Thinketh', half, { room: 62, across: 48 }).lines, ['As a Man', 'Thinketh']);
  assert.deepEqual(fitSpine('Al-Ghazali', half, { room: 62, across: 48 }).lines, ['Al-', 'Ghazali']);
  const alice = fitSpine('Alice', half, { room: 62, across: 48 });
  assert.deepEqual(alice.lines, ['Alice']);
  assert.equal(alice.size, 22);
  const med = fitSpine('Meditations', half, { room: 62, across: 48 });
  assert.deepEqual(med.lines, ['Meditations']);
  assert.equal(med.size, 14);
  assert.ok(med.squeeze[0] < 1);
  assert.equal(fitSpine('হ য ব র ল', half, { room: 62, across: 48, split: false }).lines.length, 1);
});

test('fitSpine stays within min..max and two lines fit across the spine', () => {
  for (const name of ['As a Man Thinketh', '24 Hours a Day', 'Acres of Diamonds', 'Sherlock Holmes', 'Aesop', 'Self-Help']) {
    for (const across of [44, 50, 54]) {
      const f = fitSpine(name, half, { room: 58, across });
      assert.ok(f.size >= 14 && f.size <= 22);
      if (f.lines.length === 2) assert.ok(2.05 * f.size <= across + 1e-9);
      f.squeeze.forEach((q) => assert.ok(q > 0 && q <= 1));
    }
  }
});

test('labelStyle: gilt on dark cloth, a paper label on lighter cloth', () => {
  assert.equal(labelStyle('#2b2f3a'), 'cloth');
  assert.equal(labelStyle('#2f5e4a'), 'cloth');
  assert.equal(labelStyle('#5e7f4f'), 'paper');
  assert.equal(labelStyle('#b5532f'), 'paper');
  assert.ok(Math.abs(luminance('#ffffff') - 1) < 1e-9 && luminance('#000000') === 0);
});

test('shelfTap: a mouse opens, a finger takes the book down first', () => {
  assert.equal(shelfTap('mouse', null, 'a'), 'open');
  assert.equal(shelfTap('touch', null, 'a'), 'pick');
  assert.equal(shelfTap('touch', 'b', 'a'), 'pick');
  assert.equal(shelfTap('touch', 'a', 'a'), 'open');
  assert.equal(shelfTap('pen', 'a', 'a'), 'open');
});
