import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  FONT_STEPS, THEMES, readSettings, readPlace, pageFor, fractionFor, step,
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
