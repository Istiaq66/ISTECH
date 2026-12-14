// Arcade page: the living world, the cabinets, the game dialog and the save (bests, tickets,
// prizes, the daily challenge). The room's objects live in room.js.
import { initWorld, getWorld } from '../assets/world.js';
import { getStrings } from '../assets/i18n.js';
import { readSave, record, dateKey, DAILY_BONUS } from './core/economy.js';
import { mountWeather, renderWeatherTag } from '../assets/weather-fx.js';
import { sfx } from './sound.js';
import { initRoom } from './room.js';

const SAVE = 'pg-arcade';
const MODULES = {
  bug: './games/bug-squash.js', memory: './games/memory.js', hex: './games/hex-mini.js',
  firewall: './games/firewall.js', rickshaw: './games/rickshaw.js', carrom: './games/carrom.js', kite: './games/kite.js',
};
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

let lang = 'en';
let t = {};
let save = (() => { try { return readSave(localStorage.getItem(SAVE)); } catch { return readSave(null); } })();
let room = null;
// every change to the save goes through here: stored first, then drawn
function commit(next, draw = true) {
  save = next;
  try { localStorage.setItem(SAVE, JSON.stringify(save)); } catch { /* private mode: this visit only */ }
  if (draw) { renderList(); room?.render(); }
}

const $ = (s, root = document) => root.querySelector(s);
const dialog = $('dialog.game');
const stage = $('.g-stage');
const hudEl = $('.hud');
const endEl = $('.g-end');

// ---------- text helpers ----------
const s = (key) => t[key] ?? key;
const fmt = (n) => new Intl.NumberFormat(lang === 'bn' ? 'bn-BD' : 'en-US').format(n);
function fmtTime(ms) {
  const sec = Math.max(0, Math.floor(ms / 1000));
  return `${fmt(Math.floor(sec / 60))}:${fmt(sec % 60).padStart(2, fmt(0))}`;
}
const tpl = (str, vars) => str.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');

function bestText(game) {
  const v = save.best[game];
  if (game === 'memory') {
    return v ? tpl(s('arcade.memory_result'), { moves: fmt(v.moves), time: fmtTime(v.ms) }) : s('arcade.no_best');
  }
  if (!v) return s('arcade.no_best');
  const key = { bug: 'arcade.bug_result', hex: 'arcade.hex_result', kite: 'arcade.best_cuts' }[game] ?? 'arcade.best_points';
  return tpl(s(key), { n: fmt(v) });
}

function renderList() {
  for (const card of document.querySelectorAll('.game-card')) {
    $('.gc-best-v', card).textContent = bestText(card.dataset.game);
  }
}

// ---------- HUD: label/value pairs, only touched when something changed ----------
let hudCache = '';
function hud(items) {
  const key = JSON.stringify(items);
  if (key === hudCache) return;
  hudCache = key;
  const rows = items.map(([label, value]) => {
    const div = document.createElement('div');
    const dt = document.createElement('dt');
    const dd = document.createElement('dd');
    dt.textContent = s(label);
    dd.textContent = value;
    div.append(dt, dd);
    return div;
  });
  hudEl.replaceChildren(...rows);
}

// ---------- game dialog ----------
let game = null; // which game is open
let run = null; // the running round: { stop, pause?, resume? }
let round = 0; // each round may pay out once; a stale end() is ignored
let opener = null;

function showHeader() {
  if (!game) return;
  $('.g-title').textContent = s(`arcade.${game}`);
  $('.g-how').textContent = s(`arcade.${game}_how`);
}

async function startRound() {
  run?.stop();
  run = null;
  hudCache = '';
  endEl.hidden = true;
  stage.hidden = false;
  $('.g-how').hidden = false;
  stage.replaceChildren();
  const id = ++round;
  const mod = await import(MODULES[game]);
  if (!dialog.open || id !== round) return;
  const playing = game;
  run = mod.start(stage, {
    s, fmt, fmtTime, tpl, hud, sfx, rand: Math.random, sky: () => getWorld()?.sky ?? null,
    reduced: reduced.matches,
    best: () => save.best[playing],
    end: (result) => { if (id === round && game === playing) { round += 1; finish(result); } },
  });
}

function finish(result) {
  run = null;
  const r = record(save, game, result.value, dateKey(new Date()));
  commit(r.save);
  if (r.tickets > 0) sfx('ticket');
  $('.g-result').textContent = result.text;
  $('.g-newbest').hidden = !r.isBest;
  $('.g-tix').textContent = tpl(s('arcade.earned'), { n: fmt(r.tickets) });
  $('.g-tix').hidden = r.tickets === 0;
  $('.g-daily').textContent = tpl(s('arcade.daily_bonus'), { n: fmt(DAILY_BONUS) });
  $('.g-daily').hidden = !r.daily;
  $('.g-full').hidden = game !== 'hex';
  $('.g-how').hidden = true;
  stage.hidden = !result.keepStage;
  endEl.hidden = false;
  $('.g-again').focus();
}

function openGame(name, from) {
  game = name;
  opener = from;
  dialog.dataset.game = name;
  showHeader();
  dialog.showModal();
  startRound();
}

dialog.addEventListener('close', () => {
  run?.stop();
  run = null;
  round += 1;
  stage.replaceChildren();
  hudEl.replaceChildren();
  hudCache = '';
  game = null;
  opener?.focus({ preventScroll: true });
});
$('.g-close').addEventListener('click', () => dialog.close());
$('.g-done').addEventListener('click', () => dialog.close());
$('.g-again').addEventListener('click', () => startRound());
// a tap on the dimmed backdrop closes too
dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });

for (const b of document.querySelectorAll('[data-game]:is(.cabinet, .gc-play)')) {
  b.addEventListener('click', () => openGame(b.dataset.game, b));
}

// rounds pause while the tab is hidden
document.addEventListener('visibilitychange', () => {
  if (document.hidden) run?.pause?.(); else run?.resume?.();
});

// ---------- the world ----------
const windowSky = mountWeather(document.getElementById('wx-window'), { box: { x: 1088, y: 48, w: 124, h: 134 }, room: 'reading' });

document.addEventListener('world:change', async (e) => {
  windowSky.set(e.detail.sky, e.detail.phase);
  const other = e.detail.lang === 'bn' ? 'en' : 'bn';
  for (const b of document.querySelectorAll('[data-lang-toggle]')) {
    b.textContent = other === 'bn' ? 'বাংলা' : 'EN';
    b.lang = other;
  }
  if (e.detail.lang !== lang || !Object.keys(t).length) {
    lang = e.detail.lang;
    try { t = await getStrings(lang); } catch { /* keep what we have */ }
    renderList();
    room?.render();
    showHeader();
    hudCache = '';
    run?.relabel?.();
  }
  renderWeatherTag(document.querySelector('.wx-tag'), e.detail, t);
});

await initWorld();
lang = getWorld().lang;
try { t = await getStrings(lang); } catch { /* HTML defaults stay */ }
renderList();
room = initRoom({ getSave: () => save, commit, s, fmt, tpl, bestText, reduced: () => reduced.matches });
// a link like /playground/arcade/#kite opens that game
const linked = location.hash.slice(1);
if (MODULES[linked]) openGame(linked, null);
