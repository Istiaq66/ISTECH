import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { cachedContext, phaseFromClock } from '../playground/assets/world-core.js';

const NOW = Date.parse('2026-12-14T20:00:00Z');
const MIN = 60e3;

test('cachedContext returns the last /context while it is fresh (3 hours)', () => {
  const ctx = { country: 'BD', city: 'Dhaka', lat: 23.8, lon: 90.4, weather: { condition: 'fog' } };
  assert.deepEqual(cachedContext(JSON.stringify({ at: NOW - 30 * MIN, ctx }), NOW), ctx);
  assert.equal(cachedContext(JSON.stringify({ at: NOW - 181 * MIN, ctx }), NOW), null);
  assert.equal(cachedContext(JSON.stringify({ at: NOW + 10 * MIN, ctx }), NOW), null, 'from the future: clock changed');
  assert.equal(cachedContext('not json', NOW), null);
  assert.equal(cachedContext(null, NOW), null);
  assert.equal(cachedContext(JSON.stringify({ at: NOW, ctx: 'x' }), NOW), null);
});

// Runs the classic <head> script with a fake page.
function boot({ state, now = NOW, hour = 21, minute = 0 } = {}) {
  const store = new Map(state ? [['pg-state', JSON.stringify(state)]] : []);
  const html = { dataset: { phase: 'day', weather: 'clear', season: 'spring' }, classList: new Set() };
  html.classList.add = html.classList.add.bind(html.classList);
  class FakeDate extends Date {
    constructor(...a) { super(...(a.length ? a : [now])); }
    static now() { return now; }
    getHours() { return hour; }
    getMinutes() { return minute; }
  }
  const sandbox = {
    document: { documentElement: html },
    localStorage: { getItem: (k) => store.get(k) ?? null },
    Date: FakeDate,
  };
  vm.runInNewContext(readFileSync(new URL('../playground/assets/early.js', import.meta.url), 'utf8'), sandbox);
  return html;
}

test('early.js paints the last known sky before the page shows', () => {
  const html = boot({ state: { at: NOW - 5 * MIN, phase: 'night', season: 'hemonto', weather: 'fog', wx: 'fog' } });
  assert.deepEqual({ ...html.dataset }, { phase: 'night', season: 'hemonto', weather: 'fog', wx: 'fog' });
  assert.ok(html.classList.has('pg-boot'), 'no fades while starting');
});

test('early.js: an old phase is replaced by the clock, recent weather is kept', () => {
  const html = boot({ state: { at: NOW - 90 * MIN, phase: 'day', season: 'hemonto', weather: 'rain', wx: 'showers' }, hour: 22 });
  assert.equal(html.dataset.phase, 'night');
  assert.equal(html.dataset.weather, 'rain');
  assert.equal(html.dataset.wx, 'showers');
});

test('early.js: first visit uses the clock; stale weather is dropped; junk is ignored', () => {
  assert.equal(boot({ hour: 23 }).dataset.phase, 'night');
  assert.equal(boot({ hour: 10 }).dataset.phase, 'day');
  const old = boot({ state: { at: NOW - 5 * 60 * MIN, phase: 'day', weather: 'snow', wx: 'snow' }, hour: 12 });
  assert.equal(old.dataset.weather, 'clear');
  const junk = boot({ state: { at: NOW, phase: '<x>', weather: 'lava', season: 1 }, hour: 12 });
  assert.equal(junk.dataset.phase, 'day');
  assert.equal(junk.dataset.weather, 'clear');
  assert.equal(junk.dataset.season, 'spring');
});

test('early.js clock phase matches world-core for every minute of the day', () => {
  for (let m = 0; m < 1440; m += 5) {
    const h = Math.floor(m / 60);
    assert.equal(boot({ hour: h, minute: m % 60 }).dataset.phase, phaseFromClock(h, m % 60), `${h}:${m % 60}`);
  }
});
