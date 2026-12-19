// Arcade economy: bests, tickets, prizes, the daily challenge and the token machine.
// Pure functions over a plain save object kept in localStorage ('pg-arcade').
import { readBest, better } from '../../assets/arcade-core.js';

export const GAMES = ['bug', 'memory', 'hex', 'firewall', 'rickshaw', 'carrom', 'kite', 'dokhol'];

// Prizes on the counter (bought with tickets) and plushies (only from the claw machine).
export const PRIZES = [
  { id: 'tea', price: 10 }, { id: 'duck', price: 15 }, { id: 'cactus', price: 20 },
  { id: 'phone', price: 25 }, { id: 'lava', price: 30 }, { id: 'hilsa', price: 30 },
  { id: 'poster', price: 35 }, { id: 'rocket', price: 40 }, { id: 'rickshaw', price: 45 },
  { id: 'robot', price: 50 }, { id: 'trophy', price: 60 }, { id: 'disco', price: 80 },
];
export const PLUSHIES = ['tiger', 'bear', 'frog', 'octopus'];
export const CLAW_COST = 3;
export const BONUS = 10;
export const DAILY_BONUS = 15;
const MAX_ROUND = 30;
const KNOWN = new Set([...PRIZES.map((p) => p.id), ...PLUSHIES]);

const count = (v) => (Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
const day = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
const str = (v, max) => typeof v === 'string' && v.length > 0 && v.length <= max;
// the Hall of Fame login: { id, secret, nick } from the server, or null if never joined
const login = (h) => (h && str(h.id, 64) && str(h.secret, 64) && str(h.nick, 32) ? { id: h.id, secret: h.secret, nick: h.nick } : null);

export function readSave(raw) {
  let v = null;
  try { v = JSON.parse(raw); } catch { /* broken: start over */ }
  if (!v || typeof v !== 'object' || Array.isArray(v)) v = {};
  // version 1 kept only {bug, memory, hex} at the top level
  const old = readBest(JSON.stringify(v.best && typeof v.best === 'object' ? v.best : v));
  const b = v.best && typeof v.best === 'object' ? v.best : {};
  const best = { bug: old.bug, memory: old.memory, hex: old.hex };
  for (const g of GAMES.slice(3)) best[g] = Number.isInteger(b[g]) && b[g] >= 0 ? b[g] : 0;
  const prizes = Array.isArray(v.prizes) ? [...new Set(v.prizes.filter((p) => KNOWN.has(p)))] : [];
  const d = v.daily && typeof v.daily === 'object' ? v.daily : {};
  return {
    best,
    tickets: count(v.tickets),
    prizes,
    daily: { date: day(d.date), done: day(d.date) ? d.done === true : false },
    bonus: day(v.bonus),
    hall: login(v.hall),
  };
}

export function ticketsFor(game, value) {
  let t = 0;
  if (game === 'memory') t = value && Number.isInteger(value.moves) && value.moves > 0 ? Math.max(2, 22 - value.moves) : 0;
  else {
    const v = Number.isFinite(value) && value > 0 ? value : 0;
    const per = { bug: 3, hex: 6, firewall: 100, rickshaw: 60, carrom: 1, kite: 0.5, dokhol: 0.25 }[game] ?? Infinity;
    t = Math.floor(v / per);
  }
  return Math.min(MAX_ROUND, t);
}

// ---------- daily challenge ----------
const CHALLENGES = [
  ['bug', 25], ['bug', 35], ['memory', 14], ['memory', 11], ['hex', 60],
  ['firewall', 800], ['firewall', 1500], ['rickshaw', 600], ['rickshaw', 1200],
  ['carrom', 6], ['carrom', 10], ['kite', 4], ['kite', 8], ['dokhol', 2], ['dokhol', 4],
];

export const dateKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function dailyFor(key) {
  let h = 2166136261;
  for (const ch of key) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  const [game, target] = CHALLENGES[h % CHALLENGES.length];
  return { game, target };
}

export function dailyMet(ch, game, value) {
  if (game !== ch.game) return false;
  if (game === 'memory') return Boolean(value) && value.moves <= ch.target;
  return value >= ch.target;
}

// A finished round: best, tickets and (once a day) the daily bonus.
export function record(save, game, value, key) {
  const best = { ...save.best };
  const isBest = better(game, best[game], value);
  if (isBest) best[game] = value;
  const tickets = ticketsFor(game, value);
  let daily = save.daily.date === key ? { ...save.daily } : { date: key, done: false };
  let paid = false;
  if (!daily.done && dailyMet(dailyFor(key), game, value)) { daily = { date: key, done: true }; paid = true; }
  return {
    save: { ...save, best, daily, prizes: [...save.prizes], tickets: save.tickets + tickets + (paid ? DAILY_BONUS : 0) },
    tickets, isBest, daily: paid,
  };
}

// A joined player who is offline: the best still counts here, but no tickets and no daily bonus.
export function recordOffline(save, game, value) {
  const best = { ...save.best };
  if (better(game, best[game], value)) best[game] = value;
  return { ...save, best, prizes: [...save.prizes] };
}

// A joined player's tickets and prizes come from the Hall of Fame server.
export function applyWallet(save, w) {
  if (!w || !Number.isFinite(w.tickets) || !Array.isArray(w.prizes)) return save;
  return { ...save, tickets: count(w.tickets), prizes: [...new Set(w.prizes.filter((p) => KNOWN.has(p)))] };
}

export function buy(save, id) {
  const p = PRIZES.find((x) => x.id === id);
  if (!p || save.prizes.includes(id) || save.tickets < p.price) return { save, ok: false };
  return { save: { ...save, tickets: save.tickets - p.price, prizes: [...save.prizes, id] }, ok: true };
}

export function playClaw(save, rand) {
  const left = PLUSHIES.filter((p) => !save.prizes.includes(p));
  if (!left.length) return { save, ok: false, reason: 'empty' };
  if (save.tickets < CLAW_COST) return { save, ok: false, reason: 'tickets' };
  const won = rand() < 0.34 ? left[Math.floor(rand() * left.length)] : null;
  return { save: { ...save, tickets: save.tickets - CLAW_COST, prizes: won ? [...save.prizes, won] : [...save.prizes] }, ok: true, won };
}

export function claimBonus(save, key) {
  if (save.bonus === key) return { save, ok: false };
  return { save: { ...save, bonus: key, tickets: save.tickets + BONUS }, ok: true };
}
