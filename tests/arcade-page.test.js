import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LEDGE, SPOTS } from '../playground/arcade/core/cat.js';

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

const GAMES = ['bug', 'memory', 'hex', 'firewall', 'rickshaw', 'carrom', 'kite', 'dokhol'];

test('the Arcade page has its CSP, eight cabinets, a game dialog and a window', () => {
  assert.match(html, /http-equiv="Content-Security-Policy"/);
  const games = [...html.matchAll(/<button class="cabinet"[^>]*data-game="(\w+)"/g)].map((m) => m[1]);
  assert.deepEqual(games, GAMES);
  const cards = [...html.matchAll(/<li class="game-card" data-game="(\w+)"/g)].map((m) => m[1]);
  assert.deepEqual(cards, GAMES);
  assert.match(html, /<dialog class="game"/);
  assert.match(html, /id="wx-window"/);
  assert.match(html, /href="https:\/\/hex-stack-sort\.web\.app\/"/);
});

// The cabinets stand in one row on the floor between the claw machine (ends at 344) and the
// jukebox (starts at 1072), and the cat's ledge is their roof line.
test('the cabinets fit between the claw machine and the jukebox, and the cat walks on their tops', () => {
  const cabs = [...html.matchAll(/<button class="cabinet"[^>]*style="([^"]+)"/g)].map((m) => {
    const v = (k) => Number(m[1].match(new RegExp(`--${k}: ([\\d.]+)`))[1]);
    return { x: v('x'), y: v('y'), w: v('w'), h: v('h') };
  });
  assert.equal(cabs.length, GAMES.length);
  assert.ok(cabs[0].x >= 344, 'clear of the claw machine');
  assert.ok(cabs.at(-1).x + cabs.at(-1).w <= 1072, 'clear of the jukebox');
  for (let i = 1; i < cabs.length; i++) assert.ok(cabs[i].x >= cabs[i - 1].x + cabs[i - 1].w, `cabinet ${i} overlaps`);
  for (const c of cabs) {
    assert.equal(c.y + c.h, 540, 'standing on the floor');
    assert.equal(c.h, c.w * 2, 'the drawing is twice as tall as wide');
    assert.equal(Math.round(c.y + (c.h * 6) / 200), LEDGE.y, 'the ledge is the cabinet roof');
  }
  assert.ok(LEDGE.min >= cabs[0].x && LEDGE.max <= cabs.at(-1).x + cabs.at(-1).w);
  assert.equal(SPOTS.ledge.y, LEDGE.y);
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

test('a joined round past the daily ticket limit says so instead of showing nothing', () => {
  assert.match(read('arcade/arcade.js'), /r\.capped[\s\S]{0,200}arcade\.hall_capped/);
});

test('the Arcade CSP lets Turnstile load, only from Cloudflare', () => {
  const csp = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
  assert.match(csp, /script-src [^;]*https:\/\/challenges\.cloudflare\.com/);
  assert.match(csp, /frame-src https:\/\/challenges\.cloudflare\.com/);
});

test('the scoreboard has a You / Hall of Fame tab pair, the Hall panel hidden until switched on', () => {
  const board = html.slice(html.indexOf('<dialog class="sheet board"'), html.indexOf('</dialog>', html.indexOf('<dialog class="sheet board"')));
  assert.match(board, /role="tablist"/);
  assert.equal((board.match(/role="tab"/g) || []).length, 2);
  assert.match(board, /class="hall-panel"[^>]*hidden/);
  assert.match(board, /<label[^>]*for="hall-nick"/);
  assert.match(board, /<input[^>]*id="hall-nick"[^>]*maxlength="16"/);
  assert.match(html, /class="led-r"/);
  assert.match(read('arcade/arcade.js'), /TURNSTILE_SITEKEY/);
});

test('Turnstile loads only when Join is tapped, not when the Hall tab opens', () => {
  const hallJs = read('arcade/hall.js');
  assert.equal((hallJs.match(/ensureWidget\(/g) || []).length, 2); // defined once, called only by token()
  assert.match(hallJs, /async function token\(\) \{\s*try \{\s*const ts = await ensureWidget\(\)/);
});

test('a visitor shown the Turnstile checkbox gets a minute to tap it', () => {
  const m = read('arcade/hall.js').match(/resolve\(null\); \} \}, ([\d_]+)\)/);
  assert.ok(m && Number(m[1].replace(/_/g, '')) >= 60_000, m?.[1]);
});

test('visitors who have not joined see the boards too; only the board request differs', () => {
  const board = html.slice(html.indexOf('<div class="hall-panel"'), html.indexOf('</dialog>', html.indexOf('<div class="hall-panel"')));
  assert.doesNotMatch(board, /class="hall-in"/);
  assert.match(board, /<div class="hall-boards">/); // never hidden
  for (const c of ['hall-chips', 'hall-list', 'hall-last']) assert.ok(board.indexOf(c) > board.indexOf('hall-boards'), c);
  assert.match(board, /class="hall-me" hidden/);
  assert.match(board, /class="hall-bye" hidden/);
  assert.match(read('arcade/hall.js'), /call\.board\(tab, hall\.joined\(\)\)/);
  assert.match(privacy, /only downloads the public boards/);
  assert.match(privacy, /শুধু সবার বোর্ড/);
});

test('the privacy page explains the Hall of Fame, Turnstile and the 24-hour IP code, in both languages', () => {
  assert.match(privacy, /Hall of Fame/);
  assert.match(privacy, /Turnstile/);
  assert.match(privacy, /24 hours/);
  assert.match(privacy, /হল অব ফেম/);
  assert.match(privacy, /২৪ ঘণ্টা/);
  assert.match(privacy, /unless you join the Hall of Fame/);
});

test('with the lights on, night dims the room only a little; lights off is the dark mode', () => {
  const night = Number(css.match(/\[data-phase="night"\][^}]*--shade: ([\d.]+)/)[1]);
  const factor = Number(css.match(/\.shade \{[^}]*opacity: calc\(var\(--shade\) \* ([\d.]+)\)/)[1]);
  assert.ok(night * factor <= 0.3, `night shade ${night * factor}`);
  assert.ok(Number(css.match(/\.pan\.dark \.lights-off \{ opacity: ([\d.]+)/)[1]) >= 0.78);
});

test('the cat lives on its own layer above the cabinets, with every pose; the cushion stays in the room', () => {
  const layer = html.indexOf('class="scene-svg cat-layer"');
  assert.ok(layer > html.lastIndexOf('class="cabinet"'), 'drawn after the cabinets');
  assert.ok(layer < html.indexOf('data-obj="prizes"'), 'below the tap targets');
  for (const p of ['curl', 'stand', 'stretch', 'sit']) assert.match(html, new RegExp(`class="pose ${p}"`), p);
  assert.match(html, /class="cushion"/);
  assert.match(read('arcade/room.js'), /initCat\(/);
  assert.match(css, /\.pan\.dark \.cat-layer/);
});

test('lights on: a warm wash lights the wall and floor behind the machines; the switch turns it off', () => {
  const wash = html.indexOf('class="room-light"');
  assert.ok(wash > html.indexOf('<!-- carpet and the glow under the machines -->') && wash < html.indexOf('<!-- prize shelves and counter -->'));
  assert.ok(Number(css.match(/\.room-light \{[^}]*opacity: ([\d.]+)/)[1]) >= 0.3);
  assert.match(css, /\.pan\.dark \.room-light \{ opacity: 0; \}/);
  for (const phase of ['dawn', 'day', 'dusk', 'night']) {
    assert.ok(Number(css.match(new RegExp(`\\[data-phase="${phase}"\\][^}]*--spot: ([\\d.]+)`))[1]) >= 0.2, phase);
  }
});

test('the dancing cat wears a hat and shades, with a pumpkin beside it, only while it dances', () => {
  for (const c of ['hat', 'shades', 'pumpkin', 'bop']) assert.match(html, new RegExp(`class="${c}"`), c);
  assert.match(css, /\.sit :is\(\.hat, \.shades, \.pumpkin\) \{ display: none; \}/);
  assert.match(css, /\.kitty\[data-pose="dance"\] \.sit :is\(\.hat, \.shades, \.pumpkin\) \{ display: inline; \}/);
});
