import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  weekKey, validDate, LIMITS, ceiling, newPlayer, rollWeek, applyRound, applyBonus, applyBuy, applyClaw,
  rateOk, collectValue, wallet, ROUND_TICKETS_PER_DAY,
} from '../src/hall-rules.js';
import { ticketsFor, dailyFor, DAILY_BONUS, BONUS, GAMES } from '../../playground/arcade/core/economy.js';

const T0 = Date.UTC(2026, 11, 14, 6);
const fresh = (over = {}) => ({ ...newPlayer({ tickets: 0, shelf: [] }, T0), ...over });
const issued = (at = T0) => ({ issuedAt: at, used: false });

test('week keys follow Bangladesh time: Sunday 23:59 and Monday 00:00 are different weeks', () => {
  const sun = Date.UTC(2026, 11, 20, 17, 59); // Sun 23:59 BD
  const mon = Date.UTC(2026, 11, 20, 18, 0); // Mon 00:00 BD
  assert.equal(weekKey(sun), '2026-12-14');
  assert.equal(weekKey(mon), '2026-12-21');
  assert.equal(weekKey(Date.UTC(2026, 11, 13, 18, 0)), '2026-12-14'); // Monday 00:00 BD itself
});

test('date keys: real dates within ±14 h of the server date only', () => {
  const now = Date.UTC(2026, 11, 14, 12);
  for (const k of ['2026-12-14', '2026-12-13', '2026-12-15']) assert.equal(validDate(k, now), true);
  for (const k of ['2026-12-12', '2026-12-16', '2026-02-30', 'x', 20261214, null]) assert.equal(validDate(k, now), false);
});

test('every game has limits, and the ceiling grows with time up to the cap', () => {
  for (const g of GAMES) assert.ok(LIMITS[g] && LIMITS[g].minMs > 0, g);
  assert.ok(ceiling('bug', 60_000) >= 100);
  assert.equal(ceiling('carrom', 3_600_000), 14);
  assert.ok(ceiling('firewall', 10_000) < ceiling('firewall', 100_000));
});

test('joining carries over at most 100 tickets and remembers the shelf', () => {
  assert.equal(newPlayer({ tickets: 250, shelf: [] }, T0).tickets, 100);
  assert.equal(newPlayer({ tickets: 40, shelf: [] }, T0).tickets, 40);
  assert.equal(newPlayer({ tickets: -5, shelf: [] }, T0).tickets, 0);
  const p = newPlayer({ tickets: 0, shelf: ['tea', 'tiger', 'nonsense'] }, T0);
  assert.deepEqual(p.shelf, ['tea', 'tiger']);
  assert.deepEqual(p.prizes, []);
  assert.equal(p.week, weekKey(T0));
});

test('a round pays tickets with the client rules, once', () => {
  const p = fresh();
  const r = applyRound(p, { game: 'bug', value: 30, date: '2026-12-14' }, issued(), T0 + 61_000);
  assert.equal(r.ok, true);
  assert.equal(r.tickets, ticketsFor('bug', 30));
  assert.equal(r.p.tickets, r.tickets);
  assert.equal(r.p.weekTickets, r.tickets);
  assert.equal(r.p.weekBest.bug, 30);
  assert.equal(r.isBest, true);
  const again = applyRound(r.p, { game: 'bug', value: 30, date: '2026-12-14' }, { issuedAt: T0, used: true }, T0 + 62_000);
  assert.deepEqual([again.ok, again.reason, again.p.tickets], [false, 'used', r.p.tickets]);
});

test('too fast, too high, unknown game or bad date is not counted', () => {
  const p = fresh();
  const at = T0 + 61_000;
  assert.equal(applyRound(p, { game: 'bug', value: 5, date: '2026-12-14' }, issued(), T0 + 1000).reason, 'fast');
  assert.equal(applyRound(p, { game: 'bug', value: 9999, date: '2026-12-14' }, issued(), at).reason, 'high');
  assert.equal(applyRound(p, { game: 'nope', value: 1, date: '2026-12-14' }, issued(), at).reason, 'game');
  assert.equal(applyRound(p, { game: 'bug', value: 5, date: '2025-01-01' }, issued(), at).reason, 'date');
  assert.equal(applyRound(p, { game: 'bug', value: -3, date: '2026-12-14' }, issued(), at).reason, 'value');
  assert.equal(applyRound(p, { game: 'memory', value: { moves: 3, ms: 9000 }, date: '2026-12-14' }, issued(), at).reason, 'value');
  assert.equal(applyRound(p, { game: 'memory', value: { moves: 12, ms: 500_000 }, date: '2026-12-14' }, issued(), at).reason, 'value');
  const ok = applyRound(p, { game: 'memory', value: { moves: 12, ms: 40_000 }, date: '2026-12-14' }, issued(), at);
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.p.weekBest.memory, { moves: 12, ms: 40_000 });
});

test('memory: a time too short for the taps is refused; the stored value is just moves and ms', () => {
  const p = fresh();
  const at = T0 + 61_000;
  const round = (value) => applyRound(p, { game: 'memory', value, date: '2026-12-14' }, issued(), at);
  assert.equal(round({ moves: 8, ms: 0 }).reason, 'value');
  assert.equal(round({ moves: 8, ms: 1000 }).reason, 'value'); // 16 taps in a second
  assert.equal(round({ moves: 8, ms: 2500.4 }).ok, true);
  assert.equal(round({ moves: 1e9, ms: 50_000 }).reason, 'value');
  const ok = round({ moves: 10, ms: 30_000.6, junk: 'x'.repeat(500) });
  assert.deepEqual(ok.value, { moves: 10, ms: 30_001 });
  assert.deepEqual(ok.p.weekBest.memory, { moves: 10, ms: 30_001 });
  assert.equal(applyRound(p, { game: 'bug', value: 30, date: '2026-12-14' }, issued(), at).value, 30);
});

test('round tickets stop at the daily limit (Bangladesh day); scores still count; a new day pays again', () => {
  assert.equal(ROUND_TICKETS_PER_DAY, 300);
  let p = fresh();
  let t = T0;
  const play = (value) => {
    const r = applyRound(p, { game: 'carrom', value, date: '2026-12-14' }, issued(t), t + 20_000);
    t += 20_000;
    p = r.p;
    return r;
  };
  for (let i = 0; i < 29; i += 1) play(10); // 290 tickets
  const edge = play(14);
  assert.deepEqual([edge.ok, edge.tickets, edge.capped], [true, 10, true]);
  const over = play(14);
  assert.deepEqual([over.ok, over.tickets, over.capped], [true, 0, true]);
  assert.equal(p.tickets, 300 + (p.daily.includes('2026-12-14') ? DAILY_BONUS : 0)); // the daily challenge sits outside the limit
  assert.equal(p.weekBest.carrom, 14);
  t = Date.UTC(2026, 11, 14, 18, 0); // midnight in Bangladesh
  const next = applyRound(p, { game: 'carrom', value: 10, date: '2026-12-15' }, issued(t), t + 20_000);
  assert.deepEqual([next.tickets, next.capped], [10, false]);
});

test('the daily bonus pays once per date key', () => {
  const key = '2026-12-14';
  const ch = dailyFor(key);
  const value = ch.game === 'memory' ? { moves: ch.target, ms: 30_000 } : ch.target;
  const at = T0 + 120_000;
  const a = applyRound(fresh(), { game: ch.game, value, date: key }, issued(), at);
  assert.equal(a.ok, true);
  assert.equal(a.daily, true);
  assert.equal(a.p.tickets, a.tickets + DAILY_BONUS);
  const b = applyRound(a.p, { game: ch.game, value, date: key }, issued(at), at + 120_000);
  assert.equal(b.daily, false);
  assert.equal(b.p.tickets, a.p.tickets + b.tickets);
});

test('a round started in one week and finished in the next counts in the new week', () => {
  const sun = Date.UTC(2026, 11, 20, 17, 58);
  const mon = sun + 120_000;
  const p = { ...newPlayer({ tickets: 0, shelf: [] }, sun), weekTickets: 40, weekBest: { bug: 50 } };
  const r = applyRound(p, { game: 'bug', value: 20, date: '2026-12-21' }, issued(sun - 60_000), mon);
  assert.equal(r.ok, true);
  assert.equal(r.p.week, '2026-12-21');
  assert.equal(r.p.weekTickets, r.tickets);
  assert.equal(r.p.weekBest.bug, 20);
  assert.equal(rollWeek(p, sun).weekTickets, 40); // same week: untouched
});

test('the token machine pays BONUS once per date key', () => {
  const a = applyBonus(fresh(), '2026-12-14', T0);
  assert.deepEqual([a.ok, a.p.tickets], [true, BONUS]);
  assert.deepEqual([applyBonus(a.p, '2026-12-14', T0).ok, applyBonus(a.p, '2026-12-14', T0).reason], [false, 'done']);
  assert.equal(applyBonus(a.p, '2026-12-15', T0 + 86_400_000).ok, true);
  assert.equal(applyBonus(fresh(), 'nope', T0).reason, 'date');
});

test('buy: paid from the server wallet; owned or unaffordable refused, wallet unchanged', () => {
  const p = { ...newPlayer({ tickets: 0, shelf: ['tea'] }, T0), tickets: 50 };
  const a = applyBuy(p, 'rocket');
  assert.equal(a.ok, true);
  assert.equal(a.p.tickets, 10);
  assert.deepEqual(a.p.prizes, ['rocket']);
  const twice = applyBuy(a.p, 'rocket');
  assert.deepEqual([twice.ok, twice.reason, twice.p.tickets], [false, 'owned', 10]);
  assert.equal(applyBuy(a.p, 'tea').reason, 'owned'); // the shelf counts as owned
  assert.equal(applyBuy(a.p, 'disco').reason, 'tickets');
  assert.equal(applyBuy(a.p, 'tiger').reason, 'item'); // plushies only from the claw
});

test('claw: server rolls, never hands out a plushie already owned or on the shelf', () => {
  const p = { ...newPlayer({ tickets: 0, shelf: ['tiger', 'bear', 'frog'] }, T0), tickets: 9 };
  const r = applyClaw(p, () => 0);
  assert.equal(r.ok, true);
  assert.equal(r.won, 'octopus');
  assert.equal(r.p.tickets, 6);
  assert.equal(applyClaw(r.p, () => 0).reason, 'empty');
  assert.equal(applyClaw({ ...p, tickets: 2 }, () => 0).reason, 'tickets');
  const miss = applyClaw(p, () => 0.9);
  assert.deepEqual([miss.ok, miss.won, miss.p.tickets], [true, null, 6]);
});

test('collectors value: prizes won after joining plus 25 per plushie; the shelf never counts', () => {
  const p = { ...newPlayer({ tickets: 0, shelf: ['disco', 'bear'] }, T0), prizes: ['rocket', 'tiger'] };
  assert.equal(collectValue(p), 40 + 25);
  assert.deepEqual(wallet(p).prizes.sort(), ['bear', 'disco', 'rocket', 'tiger']);
  assert.equal(wallet(p).tickets, p.tickets);
});

test('120 events per rolling hour', () => {
  let p = fresh();
  for (let i = 0; i < 120; i++) {
    const r = rateOk(p, T0 + i);
    assert.equal(r.ok, true, `event ${i}`);
    p = r.p;
  }
  assert.equal(rateOk(p, T0 + 200).ok, false);
  assert.equal(rateOk(p, T0 + 3_600_001).ok, true);
});
