import { test } from 'node:test';
import assert from 'node:assert/strict';
import { worldState, cleanContext } from '../playground/assets/world-core.js';

// 13 Dec 2026, 14:00 in Dhaka (UTC+6) = 08:00 UTC.
const dhakaAfternoon = new Date(Date.UTC(2026, 11, 13, 8, 0));
const dhakaCtx = { country: 'BD', city: 'Dhaka', timezone: 'Asia/Dhaka',
  lat: 23.81, lon: 90.41, weather: { condition: 'fog', tempC: 18, symbol: 'fog' } };
// Visitor's local calendar date and clock, as the browser reports them.
const local = { year: 2026, month: 12, day: 13, hour: 14, minute: 0 };

test('Bangladesh visitor: Bangla, Bangla season, daytime, live weather', () => {
  assert.deepEqual(worldState({ ctx: dhakaCtx, now: dhakaAfternoon, local }),
    { lang: 'bn', season: 'hemonto', phase: 'day', weather: 'fog', country: 'BD', city: 'Dhaka',
      sky: { condition: 'fog', detail: 'fog', intensity: 'moderate', tempC: 18, windMs: null, windFrom: null, cloud: null } });
});

test('saved language wins over location', () => {
  assert.equal(worldState({ ctx: dhakaCtx, saved: 'en', now: dhakaAfternoon, local }).lang, 'en');
});

test('southern hemisphere season flips', () => {
  const ctx = { country: 'AU', lat: -33.9, lon: 151.2, weather: null };
  assert.equal(worldState({ ctx, now: dhakaAfternoon, local }).season, 'summer');
});

test('no coordinates: phase from the local clock, weather clear', () => {
  const s = worldState({ ctx: { country: null, lat: null, lon: null }, now: dhakaAfternoon,
    local: { ...local, hour: 23, minute: 10 }, navLang: 'en-US' });
  assert.deepEqual(s, { lang: 'en', season: 'winter', phase: 'night', weather: 'clear', country: null, city: null, sky: null });
});

test('night in Dhaka from sun position', () => {
  const night = new Date(Date.UTC(2026, 11, 13, 17, 0)); // 23:00 local
  assert.equal(worldState({ ctx: dhakaCtx, now: night, local: { ...local, hour: 23 } }).phase, 'night');
});

test('untrusted context values are dropped', () => {
  const empty = { country: null, city: null, lat: null, lon: null, weather: 'clear', sky: null };
  assert.deepEqual(cleanContext({ country: '<b>', city: '<img src=x>', lat: 'x', lon: 999, weather: { condition: 'lava' } }), empty);
  assert.deepEqual(cleanContext(null), empty);
  assert.deepEqual(cleanContext({ country: 'GB', city: 'London', lat: 51.5, lon: -0.1, weather: { condition: 'rain' } }),
    { country: 'GB', city: 'London', lat: 51.5, lon: -0.1, weather: 'rain',
      sky: { condition: 'rain', detail: 'rain', intensity: 'moderate', tempC: null, windMs: null, windFrom: null, cloud: null } });
});

test('live weather details are kept when sane, dropped when not', () => {
  const w = { condition: 'rain', detail: 'showers', intensity: 'heavy', tempC: 24.6, windMs: 9.3, windFrom: 200, cloud: 95, symbol: 'x' };
  assert.deepEqual(cleanContext({ weather: w }).sky,
    { condition: 'rain', detail: 'showers', intensity: 'heavy', tempC: 24.6, windMs: 9.3, windFrom: 200, cloud: 95 });
  const bad = { condition: 'snow', detail: 'lava', intensity: 'extreme', tempC: 400, windMs: -3, windFrom: 720, cloud: 'lots' };
  assert.deepEqual(cleanContext({ weather: bad }).sky,
    { condition: 'snow', detail: 'snow', intensity: 'moderate', tempC: null, windMs: null, windFrom: null, cloud: null });
  // a detail that does not belong to the condition is not trusted
  assert.equal(cleanContext({ weather: { condition: 'clear', detail: 'thunder' } }).sky.detail, 'clear');
  assert.equal(cleanContext({ city: 'x'.repeat(80) }).city, null);
});

