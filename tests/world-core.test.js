import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  bdRitu, season, sunTimes, phase, phaseFromClock, pickLang, tzFallback,
} from '../playground/assets/world-core.js';

// Minutes past local midnight for a UTC instant at a fixed UTC offset.
const localMinutes = (d, offsetH) => {
  const m = Math.round(d.getTime() / 6e4 + offsetH * 60);
  return ((m % 1440) + 1440) % 1440;
};
const hm = (h, m) => h * 60 + m;

test('bdRitu follows the revised Bangla calendar boundaries', () => {
  const cases = [
    [4, 14, 'grishmo'], [6, 14, 'grishmo'], [6, 15, 'borsha'], [8, 15, 'borsha'],
    [8, 16, 'shorot'], [10, 15, 'shorot'], [10, 16, 'hemonto'], [12, 15, 'hemonto'],
    [12, 16, 'sheet'], [1, 1, 'sheet'], [2, 13, 'sheet'], [2, 14, 'boshonto'], [4, 13, 'boshonto'],
  ];
  for (const [m, d, want] of cases) assert.equal(bdRitu(m, d), want, `${m}/${d}`);
});

test('season uses ritu for Bangladesh', () => {
  assert.equal(season({ country: 'BD', lat: 23.8, month: 7, day: 1 }), 'borsha');
});

test('season uses meteorological seasons in the northern hemisphere', () => {
  assert.equal(season({ country: 'GB', lat: 51.5, month: 1, day: 10 }), 'winter');
  assert.equal(season({ country: 'GB', lat: 51.5, month: 4, day: 10 }), 'spring');
  assert.equal(season({ country: 'GB', lat: 51.5, month: 7, day: 10 }), 'summer');
  assert.equal(season({ country: 'GB', lat: 51.5, month: 10, day: 10 }), 'autumn');
});

test('season flips in the southern hemisphere', () => {
  assert.equal(season({ country: 'AU', lat: -33.9, month: 1, day: 10 }), 'summer');
  assert.equal(season({ country: 'AU', lat: -33.9, month: 7, day: 10 }), 'winter');
});

test('season treats unknown latitude as northern', () => {
  assert.equal(season({ country: null, lat: null, month: 1, day: 10 }), 'winter');
});

test('sunTimes for Dhaka on the June solstice', () => {
  const t = sunTimes(new Date(Date.UTC(2026, 5, 21)), 23.81, 90.41);
  const rise = localMinutes(t.sunrise, 6);
  const set = localMinutes(t.sunset, 6);
  assert.ok(rise >= hm(5, 8) && rise <= hm(5, 14), `sunrise ${rise}`);
  assert.ok(set >= hm(18, 47) && set <= hm(18, 52), `sunset ${set}`);
});

test('sunTimes for London on the December solstice', () => {
  const t = sunTimes(new Date(Date.UTC(2026, 11, 21)), 51.5, -0.13);
  const rise = localMinutes(t.sunrise, 0);
  assert.ok(rise >= hm(8, 2) && rise <= hm(8, 7), `sunrise ${rise}`);
});

test('sunTimes reports polar night and polar day', () => {
  assert.deepEqual(sunTimes(new Date(Date.UTC(2026, 11, 21)), 69.65, 18.96), { polar: 'night' });
  assert.deepEqual(sunTimes(new Date(Date.UTC(2026, 5, 21)), 69.65, 18.96), { polar: 'day' });
});

test('phase is dawn, day, dusk or night around sunrise and sunset', () => {
  const sunrise = new Date(Date.UTC(2026, 0, 1, 6, 0));
  const sunset = new Date(Date.UTC(2026, 0, 1, 18, 0));
  const at = (h, m) => new Date(Date.UTC(2026, 0, 1, h, m));
  assert.equal(phase(at(5, 25), { sunrise, sunset }), 'dawn');
  assert.equal(phase(at(6, 40), { sunrise, sunset }), 'dawn');
  assert.equal(phase(at(6, 41), { sunrise, sunset }), 'day');
  assert.equal(phase(at(17, 20), { sunrise, sunset }), 'dusk');
  assert.equal(phase(at(18, 40), { sunrise, sunset }), 'dusk');
  assert.equal(phase(at(18, 41), { sunrise, sunset }), 'night');
  assert.equal(phase(at(2, 0), { sunrise, sunset }), 'night');
});

test('phase passes polar states through', () => {
  assert.equal(phase(new Date(), { polar: 'night' }), 'night');
  assert.equal(phase(new Date(), { polar: 'day' }), 'day');
});

test('phaseFromClock is the no-location fallback', () => {
  assert.equal(phaseFromClock(5, 29), 'night');
  assert.equal(phaseFromClock(5, 30), 'dawn');
  assert.equal(phaseFromClock(6, 30), 'day');
  assert.equal(phaseFromClock(17, 30), 'dusk');
  assert.equal(phaseFromClock(18, 30), 'night');
});

test('pickLang prefers a saved choice', () => {
  assert.equal(pickLang({ saved: 'en', country: 'BD', navLang: 'bn' }), 'en');
  assert.equal(pickLang({ saved: 'bn', country: 'US', navLang: 'en-US' }), 'bn');
});

test('pickLang ignores invalid saved values', () => {
  assert.equal(pickLang({ saved: 'fr', country: 'US', navLang: 'en-US' }), 'en');
});

test('pickLang picks Bangla for Bangladesh or a Bangla browser', () => {
  assert.equal(pickLang({ saved: null, country: 'BD', navLang: 'en-US' }), 'bn');
  assert.equal(pickLang({ saved: null, country: 'IN', navLang: 'bn-BD' }), 'bn');
  assert.equal(pickLang({ saved: null, country: 'GB', navLang: 'en-GB' }), 'en');
});

test('tzFallback maps known zones and leaves others empty', () => {
  assert.deepEqual(tzFallback('Asia/Dhaka'), { country: 'BD', lat: 23.8, lon: 90.4 });
  assert.deepEqual(tzFallback('Australia/Sydney'), { country: null, lat: -33.9, lon: 151.2 });
  assert.deepEqual(tzFallback('Mars/Olympus'), { country: null, lat: null, lon: null });
  assert.deepEqual(tzFallback(undefined), { country: null, lat: null, lon: null });
});
