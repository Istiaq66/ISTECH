import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const s = JSON.parse(readFileSync(new URL('../playground/prayer/surahs.json', import.meta.url), 'utf8'));

test('114 surahs, 6236 ayahs, numbered in order', () => {
  assert.equal(s.length, 114);
  assert.equal(s.reduce((a, x) => a + x.ayahs, 0), 6236);
  s.forEach((x, i) => assert.equal(x.n, i + 1));
});

test('known entries', () => {
  assert.deepEqual([s[0].ayahs, s[1].ayahs, s[35].ayahs, s[113].ayahs], [7, 286, 83, 6]);
  assert.equal(s[0].bn, 'আল-ফাতিহা');
  assert.equal(s[1].bn, 'আল-বাকারা');
  assert.equal(s[35].bn, 'ইয়াসীন');
  assert.equal(s[111].bn, 'আল-ইখলাস');
  assert.equal(s[113].bn, 'আন-নাস');
});

test('every surah has all names', () => {
  for (const x of s) for (const k of ['ar', 'en', 'meaning', 'bn']) assert.ok(x[k]?.trim(), `${x.n}.${k}`);
});

test('Bangla names are unique', () => {
  assert.equal(new Set(s.map((x) => x.bn)).size, 114);
});
