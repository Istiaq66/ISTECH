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

const GAMES = ['bug', 'memory', 'hex', 'firewall', 'rickshaw', 'carrom', 'kite'];

test('the Arcade page has its CSP, seven cabinets, a game dialog and a window', () => {
  assert.match(html, /http-equiv="Content-Security-Policy"/);
  const games = [...html.matchAll(/<button class="cabinet"[^>]*data-game="(\w+)"/g)].map((m) => m[1]);
  assert.deepEqual(games, GAMES);
  const cards = [...html.matchAll(/<li class="game-card" data-game="(\w+)"/g)].map((m) => m[1]);
  assert.deepEqual(cards, GAMES);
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

const OBJECTS = ['prizes', 'claw', 'board', 'sign', 'poster-a', 'poster-b', 'jukebox', 'tokens', 'light', 'cat'];

test('every room object is a real, labelled button', () => {
  const objs = [...html.matchAll(/<button class="obj[^"]*" type="button" data-obj="([\w-]+)" data-i18n-label="arcade\.obj_[\w]+"/g)].map((m) => m[1]);
  assert.deepEqual(objs.sort(), [...OBJECTS].sort());
});

test('the panorama pans with two labelled arrow buttons', () => {
  assert.match(html, /<button class="pan-btn pan-left" type="button" data-i18n-label="arcade\.pan_left"/);
  assert.match(html, /<button class="pan-btn pan-right" type="button" data-i18n-label="arcade\.pan_right"/);
  assert.match(html, /viewBox="0 0 1400 560"/);
});

test('the top bar shows tickets, and sound starts off', () => {
  assert.match(html, /class="tix"[^>]*role="status"/);
  assert.match(html, /<button class="snd" type="button" data-i18n-label="arcade\.sound" aria-pressed="false"/);
});

test('the prize counter and the scoreboard open their own dialogs', () => {
  assert.match(html, /<dialog class="sheet prizes"/);
  assert.match(html, /<dialog class="sheet board"/);
});

test('the page keeps its save through the economy module', () => {
  const js = read('arcade/arcade.js');
  assert.match(js, /from '\.\/core\/economy\.js'/);
  assert.match(js, /record\(/);
  assert.doesNotMatch(js, /readBest/);
});

test('the privacy note lists tickets, prizes, the daily challenge and the sound choice', () => {
  assert.match(privacy, /tickets, prizes, the daily challenge/);
  assert.match(privacy, /sound/);
  assert.match(privacy, /টিকিট, পুরস্কার, দিনের চ্যালেঞ্জ/);
  assert.match(privacy, /শব্দ/);
});

test('a poster shows its art until tapped, without trusting backface-visibility (Safari ignores it here)', () => {
  const rule = (sel) => (css.match(new RegExp(sel.replace(/[.]/g, '\\.') + '\\s*\\{([^}]*)\\}')) || [])[1] || '';
  assert.match(rule('.poster .rear'), /visibility:\s*hidden/);
  assert.match(rule('.poster.flipped .rear'), /visibility:\s*visible/);
  assert.match(rule('.poster.flipped .front'), /visibility:\s*hidden/);
});

test('the poster tip card does not share a class with the top bar back link', () => {
  assert.equal((html.match(/class="face rear"/g) || []).length, 2);
  assert.doesNotMatch(html, /class="face back"/);
});

test('joined players play on the server wallet; others exactly as before', () => {
  const arcade = read('arcade/arcade.js');
  const room = read('arcade/room.js');
  assert.match(arcade, /from '\.\/hall-api\.js'/);
  assert.match(arcade, /recordOffline\(/);
  assert.match(arcade, /applyWallet\(/);
  assert.match(arcade, /record\(save,/); // the not-joined path is unchanged
  assert.match(room, /hall\.joined\(\)/);
  assert.match(room, /playClaw\(/);
  assert.match(room, /kind: 'claw'/);
  assert.match(room, /kind: 'buy'/);
  assert.match(room, /kind: 'bonus'/);
});
