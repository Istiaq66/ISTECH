// Arcade page: the living world, the cabinets, the game dialog and the save (bests, tickets,
// prizes, the daily challenge). The room's objects live in room.js.
import { initWorld, getWorld } from '../assets/world.js';
import { getStrings } from '../assets/i18n.js';
import { readSave, record, recordOffline, applyWallet, dateKey, DAILY_BONUS } from './core/economy.js';
import { mountWeather, renderWeatherTag } from '../assets/weather-fx.js';
import { sfx } from './sound.js';
import { initRoom } from './room.js';
import { createHall } from './hall-api.js';
import { WORKER_ORIGIN, TURNSTILE_SITEKEY } from '../assets/config.js';

const SAVE = 'pg-arcade';
const MODULES = {
  bug: './games/bug-squash.js', memory: './games/memory.js', hex: './games/hex-mini.js',
  firewall: './games/firewall.js', rickshaw: './games/rickshaw.js', carrom: './games/carrom.js', kite: './games/kite.js',
  dokhol: './games/dokhol.js',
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

// ---------- Hall of Fame (opt-in) ----------
// A joined player's tickets and prizes live on the server: every reply carries the wallet,
// which replaces the local copy. Players who never joined never talk to the server here.
let online = true;
const api = createHall({
  base: WORKER_ORIGIN,
  getAuth: () => save.hall,
  onGone: () => commit({ ...save, hall: null }),
});
const hall = {
  call: api,
  joined: () => Boolean(save.hall),
  online: () => online,
  // note whether the server answered, and take its wallet if it sent one
  ranks: null, // the player's place on each board, from /arcade/me
  apply(r) {
    const was = online;
    online = !r?.offline;
    if (r?.ranks) hall.ranks = r.ranks;
    if (r?.wallet && save.hall) commit(applyWallet(save, r.wallet));
    else if (was !== online) room?.render();
    return r;
  },
  async sync() {
    if (!save.hall) return null;
    return hall.apply(await api.me());
  },
};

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
  const key = { bug: 'arcade.bug_result', hex: 'arcade.hex_result', kite: 'arcade.best_cuts', dokhol: 'arcade.best_maps' }[game] ?? 'arcade.best_points';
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
  // joined: ask for a round ticket now, so the result can be checked when it comes back
  const ticket = hall.joined() ? api.round(playing) : null;
  run = mod.start(stage, {
    s, fmt, fmtTime, tpl, hud, sfx, rand: Math.random, sky: () => getWorld()?.sky ?? null,
    reduced: reduced.matches,
    best: () => save.best[playing],
    end: (result) => { if (id === round && game === playing) { round += 1; finish(result, ticket); } },
  });
}

function showPay(tickets, daily) {
  if (tickets > 0) sfx('ticket');
  $('.g-tix').textContent = tpl(s('arcade.earned'), { n: fmt(tickets) });
  $('.g-tix').hidden = tickets === 0;
  $('.g-daily').textContent = tpl(s('arcade.daily_bonus'), { n: fmt(DAILY_BONUS) });
  $('.g-daily').hidden = !daily;
}

// A joined player's round: the best is kept here, the tickets come from the server.
async function finishJoined(result, ticket, g) {
  const key = dateKey(new Date());
  const next = recordOffline(save, g, result.value, key);
  const isBest = next.best[g] !== save.best[g];
  commit(next);
  $('.g-newbest').hidden = !isBest;
  $('.g-tix').textContent = '…';
  $('.g-tix').hidden = false;
  $('.g-daily').hidden = true;
  const t = ticket ? await ticket : { offline: true };
  const r = t?.round
    ? hall.apply(await api.event({ kind: 'round', round: t.round, game: g, value: result.value, date: key }))
    : hall.apply(t);
  if (r?.ok) {
    if (r.daily) commit({ ...save, daily: { date: key, done: true } });
    showPay(r.tickets, r.daily);
    if (r.capped) {
      $('.g-tix').textContent = tpl(s('arcade.hall_capped'), { n: fmt(r.tickets) });
      $('.g-tix').hidden = false;
    }
    hall.sync();
    return;
  }
  $('.g-tix').textContent = s(r?.offline ? 'arcade.hall_offline_round' : 'arcade.hall_not_counted');
}

function finish(result, ticket) {
  run = null;
  $('.g-result').textContent = result.text;
  if (ticket && save.hall) finishJoined(result, ticket, game);
  else {
    const r = record(save, game, result.value, dateKey(new Date()));
    commit(r.save);
    $('.g-newbest').hidden = !r.isBest;
    showPay(r.tickets, r.daily);
  }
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
addEventListener('online', () => hall.sync());
room = initRoom({
  getSave: () => save, commit, s, fmt, tpl, fmtTime, bestText, reduced: () => reduced.matches, hall, sitekey: TURNSTILE_SITEKEY,
});
hall.sync();
// a link like /playground/arcade/#kite opens that game
const linked = location.hash.slice(1);
if (MODULES[linked]) openGame(linked, null);
