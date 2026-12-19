// Hall of Fame rules: a joined player's wallet, rounds, prizes and the weekly boards.
// Pure functions over a plain player state, so they run under `node --test`. The ticket
// rules are the Arcade's own (playground/arcade/core/economy.js): client and server agree.
import {
  GAMES, PRIZES, PLUSHIES, CLAW_COST, BONUS, DAILY_BONUS, ticketsFor, dailyFor, dailyMet,
} from '../../playground/arcade/core/economy.js';
import { better } from '../../playground/assets/arcade-core.js';

export const CARRY_MAX = 100;
export const PLUSH_VALUE = 25;
export const EVENTS_PER_HOUR = 120;
export const ROUND_TICKETS_PER_DAY = 300;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const BD = 6 * HOUR; // Bangladesh is UTC+6 all year
const KNOWN = new Set([...PRIZES.map((p) => p.id), ...PLUSHIES]);
const PRICE = Object.fromEntries(PRIZES.map((p) => [p.id, p.price]));

const ymd = (ms) => new Date(ms).toISOString().slice(0, 10);

// The Monday (Bangladesh time) that starts the week `ms` falls in.
export function weekKey(ms) {
  const local = ms + BD;
  const dow = (new Date(local).getUTCDay() + 6) % 7; // Monday = 0
  return ymd(local - dow * DAY);
}

// A client's local date key is believable if it is a real date and some time zone on Earth
// (UTC-12 … UTC+14) is on it, give or take: ±14 hours around that UTC day.
export function validDate(key, ms) {
  if (typeof key !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  const d = Date.parse(`${key}T00:00:00Z`);
  if (!Number.isFinite(d) || ymd(d) !== key) return false;
  return ms >= d - 14 * HOUR && ms < d + DAY + 14 * HOUR;
}

// How long a round must take, and the best score believable for its length.
// minMs: the shortest real round; perSec × seconds, capped, is the ceiling.
export const LIMITS = {
  bug: { minMs: 55_000, perSec: 2.5, cap: 150 }, // one fixed minute, +1 per squash
  memory: { minMs: 4_000, perSec: Infinity, cap: Infinity }, // checked by moves and time instead
  hex: { minMs: 8_000, perSec: 1.5, cap: 400 }, // tiles cleared
  firewall: { minMs: 5_000, perSec: 200, cap: 60_000 }, // bricks 50–80, level bonus 200 × level
  rickshaw: { minMs: 5_000, perSec: 160, cap: 60_000 }, // distance/10 ≤ 62 a second, plus coins and dodges
  carrom: { minMs: 15_000, perSec: Infinity, cap: 14 }, // 6 whites + queen 3 + win 5
  kite: { minMs: 8_000, perSec: 0.6, cap: 200 }, // kites cut
  dokhol: { minMs: 8_000, perSec: 0.12, cap: 99 }, // maps taken: a map takes well over 8 seconds
};

export function ceiling(game, elapsedMs) {
  const l = LIMITS[game];
  if (!l) return 0;
  return Math.min(l.cap, l.perSec * (elapsedMs / 1000));
}

export function newPlayer({ tickets, shelf }, ms) {
  const t = Number.isFinite(tickets) && tickets > 0 ? Math.floor(tickets) : 0;
  return {
    tickets: Math.min(CARRY_MAX, t),
    prizes: [],
    shelf: Array.isArray(shelf) ? [...new Set(shelf.filter((p) => KNOWN.has(p)))] : [],
    daily: [],
    bonus: [],
    week: weekKey(ms),
    weekTickets: 0,
    weekBest: {},
    events: { start: ms, n: 0 },
  };
}

export function rollWeek(p, ms) {
  const week = weekKey(ms);
  return week === p.week ? p : { ...p, week, weekTickets: 0, weekBest: {} };
}

// Remember only the last few date keys: the ±14 h window never needs more.
const keep = (list, key) => [...list.filter((k) => k !== key), key].slice(-4);

// Memory: 8 pairs, so at least 8 moves (two taps each), and no faster than MIN_TAP_MS
// between taps: the clock starts on the first tap, so 2 × moves − 1 gaps.
export const MIN_TAP_MS = 150;
function valueOk(game, value, elapsed) {
  if (game === 'memory') {
    return Boolean(value) && Number.isInteger(value.moves) && value.moves >= 8 && value.moves <= 999
      && Number.isFinite(value.ms) && value.ms >= (2 * value.moves - 1) * MIN_TAP_MS && value.ms <= elapsed + 2000;
  }
  return Number.isInteger(value) && value >= 0;
}
// What gets stored and shown: never more than the fields the board needs.
const clean = (game, value) => (game === 'memory' ? { moves: value.moves, ms: Math.round(value.ms) } : value);

export function applyRound(p, { game, value: sent, date }, round, ms) {
  const no = (reason) => ({ p, ok: false, reason, tickets: 0, daily: false, isBest: false });
  if (!GAMES.includes(game)) return no('game');
  if (!round || round.used) return no('used');
  if (!validDate(date, ms)) return no('date');
  const elapsed = ms - round.issuedAt;
  if (elapsed < LIMITS[game].minMs) return no('fast');
  if (!valueOk(game, sent, elapsed)) return no('value');
  const value = clean(game, sent);
  if (game !== 'memory' && value > ceiling(game, elapsed)) return no('high');

  const q = rollWeek(p, ms);
  // Round tickets stop at ROUND_TICKETS_PER_DAY per Bangladesh day; the score still counts.
  const day = ymd(ms + BD);
  const before = q.today?.day === day ? q.today.n : 0;
  const due = ticketsFor(game, value);
  const tickets = Math.min(due, Math.max(0, ROUND_TICKETS_PER_DAY - before));
  const paid = !q.daily.includes(date) && dailyMet(dailyFor(date), game, value);
  const isBest = better(game, q.weekBest[game], value);
  const earned = tickets + (paid ? DAILY_BONUS : 0);
  return {
    p: {
      ...q,
      tickets: q.tickets + earned,
      weekTickets: q.weekTickets + earned,
      weekBest: isBest ? { ...q.weekBest, [game]: value } : q.weekBest,
      daily: paid ? keep(q.daily, date) : q.daily,
      today: { day, n: before + tickets },
    },
    ok: true, tickets, capped: tickets < due, daily: paid, isBest, value,
  };
}

export function applyBonus(p, date, ms) {
  if (!validDate(date, ms)) return { p, ok: false, reason: 'date' };
  if (p.bonus.includes(date)) return { p, ok: false, reason: 'done' };
  const q = rollWeek(p, ms);
  return { p: { ...q, tickets: q.tickets + BONUS, weekTickets: q.weekTickets + BONUS, bonus: keep(q.bonus, date) }, ok: true };
}

const owns = (p, id) => p.prizes.includes(id) || p.shelf.includes(id);

export function applyBuy(p, id) {
  if (!(id in PRICE)) return { p, ok: false, reason: 'item' };
  if (owns(p, id)) return { p, ok: false, reason: 'owned' };
  if (p.tickets < PRICE[id]) return { p, ok: false, reason: 'tickets' };
  return { p: { ...p, tickets: p.tickets - PRICE[id], prizes: [...p.prizes, id] }, ok: true };
}

export function applyClaw(p, rand) {
  const left = PLUSHIES.filter((x) => !owns(p, x));
  if (!left.length) return { p, ok: false, reason: 'empty' };
  if (p.tickets < CLAW_COST) return { p, ok: false, reason: 'tickets' };
  const won = rand() < 0.34 ? left[Math.floor(rand() * left.length)] : null;
  return { p: { ...p, tickets: p.tickets - CLAW_COST, prizes: won ? [...p.prizes, won] : p.prizes }, ok: true, won };
}

export function rateOk(p, ms) {
  const e = p.events ?? { start: ms, n: 0 };
  if (ms - e.start >= HOUR) return { p: { ...p, events: { start: ms, n: 1 } }, ok: true };
  if (e.n >= EVENTS_PER_HOUR) return { p, ok: false };
  return { p: { ...p, events: { start: e.start, n: e.n + 1 } }, ok: true };
}

export function collectValue(p) {
  return p.prizes.reduce((sum, id) => sum + (PRICE[id] ?? (PLUSHIES.includes(id) ? PLUSH_VALUE : 0)), 0);
}

export function wallet(p) {
  return { tickets: p.tickets, prizes: [...p.shelf, ...p.prizes] };
}
