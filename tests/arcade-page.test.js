import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../playground/${p}`, import.meta.url), 'utf8');
const house = read('index.html');
const html = read('arcade/index.html');
const css = read('arcade/arcade.css');
const privacy = read('privacy.html');

test('the House door opens the Arcade; only the Coffee Room is still to come', () => {
  assert.match(house, /<a class="room room-arcade" href="arcade\/">/);
  assert.doesNotMatch(house, /data-room="arcade"/);
  assert.match(house, /<button class="room room-coffee" type="button" data-room="coffee">/);
});

test('the Arcade page has its CSP, three cabinets, a game dialog and a window', () => {
  assert.match(html, /http-equiv="Content-Security-Policy"/);
  const games = [...html.matchAll(/<button class="cabinet"[^>]*data-game="(\w+)"/g)].map((m) => m[1]);
  assert.deepEqual(games, ['bug', 'memory', 'hex']);
  assert.match(html, /<dialog class="game"/);
  assert.match(html, /id="wx-window"/);
  assert.match(html, /href="https:\/\/hex-stack-sort\.web\.app\/"/);
});

// The night shade is drawn over the room; the cabinets sit above the picture as buttons.
test('the room picture never takes taps meant for the cabinets', () => {
  assert.match(css, /\.scene-svg \{[^}]*pointer-events: none;/);
});

test('the privacy note says Arcade scores stay in the browser, in both languages', () => {
  assert.doesNotMatch(privacy, /when the Arcade opens/);
  assert.doesNotMatch(privacy, /খেলাঘর চালু হলে/);
  assert.match(privacy, /best Arcade scores/);
  assert.match(privacy, /খেলাঘরে আপনার সেরা স্কোর/);
});
