import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  GAMES, readSave, ticketsFor, record, dailyFor, dailyMet, DAILY_BONUS, PRIZES, PLUSHIES, buy,
  CLAW_COST, playClaw, BONUS, claimBonus, dateKey, recordOffline, applyWallet,
} from '../playground/arcade/core/economy.js';
import { seeded } from '../playground/assets/arcade-core.js';

const fresh = () => readSave(null);

test('eight games, and a fresh save has nothing in it', () => {
  assert.deepEqual(GAMES, ['bug', 'memory', 'hex', 'firewall', 'rickshaw', 'carrom', 'kite', 'dokhol']);
  const s = fresh();
  assert.equal(s.tickets, 0);
  assert.deepEqual(s.prizes, []);
  assert.equal(s.best.memory, null);
  for (const g of GAMES.filter((x) => x !== 'memory')) assert.equal(s.best[g], 0);
  assert.deepEqual(s.daily, { date: null, done: false });
  assert.equal(s.bonus, null);
});

test('the old save (bests only) carries over', () => {
  const s = readSave('{"bug":31,"memory":{"moves":12,"ms":40500},"hex":30}');
  assert.equal(s.best.bug, 31);
  assert.deepEqual(s.best.memory, { moves: 12, ms: 40500 });
  assert.equal(s.best.hex, 30);
  assert.equal(s.tickets, 0);
});

test('broken or tampered saves are cleaned', () => {
  for (const raw of ['{', '[]', '"x"', '{"tickets":-5,"prizes":"duck","best":{"kite":"9"}}']) {
    const s = readSave(raw);
    assert.equal(s.tickets, 0);
    assert.deepEqual(s.prizes, []);
    assert.equal(s.best.kite, 0);
  }
  const s = readSave('{"tickets":12.7,"prizes":["duck","duck","nope"],"daily":{"date":"2026-12-14","done":true},"bonus":"2026-12-14"}');
  assert.equal(s.tickets, 12);
  assert.deepEqual(s.prizes, ['duck'], 'unknown and repeated prizes dropped');
  assert.deepEqual(s.daily, { date: '2026-12-14', done: true });
  assert.equal(s.bonus, '2026-12-14');
});

test('tickets grow with the score, never shrink, and are capped per round', () => {
  const samples = {
    bug: [0, 5, 20, 40, 200], hex: [0, 10, 60, 120], firewall: [0, 300, 1200, 99999],
    rickshaw: [0, 200, 900, 99999], carrom: [0, 3, 9, 20], kite: [0, 1, 6, 50], dokhol: [0, 1, 3, 12],
  };
  for (const [g, list] of Object.entries(samples)) {
    let prev = -1;
    for (const v of list) {
      const t = ticketsFor(g, v);
      assert.ok(Number.isInteger(t) && t >= prev && t <= 30, `${g} ${v} → ${t}`);
      prev = t;
    }
    assert.equal(ticketsFor(g, 0), 0);
  }
  // memory: fewer moves pays more
  assert.ok(ticketsFor('memory', { moves: 8, ms: 20000 }) > ticketsFor('memory', { moves: 20, ms: 20000 }));
  assert.ok(ticketsFor('memory', { moves: 40, ms: 1 }) >= 2, 'finishing always pays something');
});

test('record pays tickets, keeps the best and is pure', () => {
  const s = fresh();
  const before = JSON.stringify(s);
  const r = record(s, 'bug', 30, '2026-12-14');
  assert.equal(JSON.stringify(s), before);
  assert.equal(r.save.best.bug, 30);
  assert.equal(r.isBest, true);
  assert.equal(r.tickets, ticketsFor('bug', 30));
  assert.equal(r.save.tickets, r.tickets + (r.daily ? DAILY_BONUS : 0));
  const r2 = record(r.save, 'bug', 10, '2026-12-14');
  assert.equal(r2.isBest, false);
  assert.equal(r2.save.best.bug, 30);
});

test('the daily challenge is the same all day and pays its bonus once', () => {
  assert.deepEqual(dailyFor('2026-12-14'), dailyFor('2026-12-14'));
  const days = new Set(Array.from({ length: 30 }, (_, i) => JSON.stringify(dailyFor(`2027-01-${String(i + 1).padStart(2, '0')}`))));
  assert.ok(days.size >= 5, 'challenges vary across a month');
  for (let i = 1; i <= 30; i++) {
    const d = dailyFor(`2027-01-${String(i).padStart(2, '0')}`);
    assert.ok(GAMES.includes(d.game) && d.target > 0);
  }
  const day = '2026-12-14';
  const ch = dailyFor(day);
  const good = ch.game === 'memory' ? { moves: ch.target, ms: 1000 } : ch.target;
  const bad = ch.game === 'memory' ? { moves: ch.target + 1, ms: 1000 } : ch.target - 1;
  assert.equal(dailyMet(ch, ch.game, good), true);
  assert.equal(dailyMet(ch, ch.game, bad), false);
  assert.equal(dailyMet(ch, GAMES.find((g) => g !== ch.game), good), false);
  let r = record(fresh(), ch.game, good, day);
  assert.equal(r.daily, true);
  assert.equal(r.save.daily.done, true);
  r = record(r.save, ch.game, good, day);
  assert.equal(r.daily, false, 'not paid twice');
  const other = GAMES.find((g) => g !== dailyFor('2026-12-15').game && g !== 'memory');
  r = record(r.save, other, 0, '2026-12-15');
  assert.deepEqual(r.save.daily, { date: '2026-12-15', done: false }, 'a new day starts fresh');
});

test('dateKey is the visitor\'s local calendar date', () => {
  assert.equal(dateKey(new Date(2026, 11, 14, 23, 59)), '2026-12-14');
  assert.equal(dateKey(new Date(2026, 11, 15, 0, 1)), '2026-12-15');
});

test('prizes cost tickets, are bought once, and need enough tickets', () => {
  assert.ok(PRIZES.length >= 10);
  assert.equal(new Set(PRIZES.map((p) => p.id)).size, PRIZES.length);
  const cheap = PRIZES.reduce((a, b) => (a.price <= b.price ? a : b));
  let s = { ...fresh(), tickets: cheap.price - 1 };
  assert.equal(buy(s, cheap.id).ok, false);
  s = { ...s, tickets: cheap.price + 5 };
  const r = buy(s, cheap.id);
  assert.equal(r.ok, true);
  assert.equal(r.save.tickets, 5);
  assert.deepEqual(r.save.prizes, [cheap.id]);
  assert.equal(buy({ ...r.save, tickets: 999 }, cheap.id).ok, false, 'already owned');
  assert.equal(buy({ ...s, tickets: 999 }, 'nope').ok, false);
});

test('the claw costs tickets, sometimes wins a plush, never a repeat', () => {
  const rand = seeded(5);
  let s = { ...fresh(), tickets: CLAW_COST - 1 };
  assert.equal(playClaw(s, rand).ok, false);
  s = { ...s, tickets: 300 };
  let wins = 0;
  for (let i = 0; i < 60; i++) {
    const r = playClaw(s, rand);
    if (!r.ok) { assert.equal(r.reason, 'empty'); break; }
    assert.equal(r.save.tickets, s.tickets - CLAW_COST);
    if (r.won) { wins++; assert.ok(PLUSHIES.includes(r.won)); assert.ok(!s.prizes.includes(r.won)); }
    s = r.save;
  }
  assert.ok(wins >= 1);
  assert.deepEqual([...s.prizes].sort(), [...PLUSHIES].sort(), 'all plushies won in the end');
  assert.equal(playClaw(s, rand).reason, 'empty');
});

test('the token machine pays once a day', () => {
  let r = claimBonus(fresh(), '2026-12-14');
  assert.equal(r.ok, true);
  assert.equal(r.save.tickets, BONUS);
  assert.equal(claimBonus(r.save, '2026-12-14').ok, false);
  r = claimBonus(r.save, '2026-12-15');
  assert.equal(r.save.tickets, 2 * BONUS);
});

test('recordOffline keeps a new best but adds no tickets and pays no daily bonus', () => {
  const save = { ...readSave(null), tickets: 7 };
  const ch = dailyFor('2026-12-14');
  const value = ch.game === 'memory' ? { moves: ch.target, ms: 30000 } : ch.target;
  const next = recordOffline(save, ch.game, value, '2026-12-14');
  assert.deepEqual(next.best[ch.game], value);
  assert.equal(next.tickets, 7);
  assert.deepEqual(next.daily, save.daily);
});

test('applyWallet takes tickets and prizes from the server and keeps the rest', () => {
  const save = { ...readSave(null), tickets: 999, prizes: ['tea'], best: { ...readSave(null).best, bug: 12 } };
  const next = applyWallet(save, { tickets: 40, prizes: ['rocket', 'tiger', 'junk'] });
  assert.equal(next.tickets, 40);
  assert.deepEqual(next.prizes, ['rocket', 'tiger']);
  assert.equal(next.best.bug, 12);
  assert.equal(applyWallet(save, null), save);
});

test('readSave keeps a Hall of Fame login only when it is well formed', () => {
  const hall = { id: 'abc', secret: 'xyz', nick: 'Rafi' };
  assert.deepEqual(readSave(JSON.stringify({ hall })).hall, hall);
  assert.equal(readSave(JSON.stringify({ hall: { id: 3, secret: 'x', nick: 'R' } })).hall, null);
  assert.equal(readSave(JSON.stringify({ hall: 'yes' })).hall, null);
  assert.equal(readSave(null).hall, null);
});
