import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  isAllowedOrigin, round, metCondition, shapeContext, parseMet, cacheSeconds,
} from '../src/lib.js';

test('isAllowedOrigin accepts the live site, its branch and preview deploys, and localhost', () => {
  for (const o of [
    'https://istech.netlify.app',
    'https://feature-playground--istech.netlify.app',
    'https://deploy-preview-12--istech.netlify.app',
    'http://localhost:8765',
    'http://127.0.0.1:8765',
    'http://localhost',
  ]) assert.equal(isAllowedOrigin(o), true, o);
});

test('isAllowedOrigin rejects everything else', () => {
  for (const o of [
    'https://evil.com',
    'https://istech.netlify.app.evil.com',
    'http://istech.netlify.app',
    'https://evilistech.netlify.app',
    'null',
    null,
    undefined,
  ]) assert.equal(isAllowedOrigin(o), false, String(o));
});

test('round parses strings and keeps the requested decimals', () => {
  assert.equal(round('23.81234', 2), 23.81);
  assert.equal(round(90.4199, 1), 90.4);
  assert.equal(round(null, 2), null);
  assert.equal(round('abc', 2), null);
});

test('metCondition maps MET Norway symbol codes', () => {
  const cases = {
    clearsky_day: 'clear', fair_night: 'clear', partlycloudy_day: 'cloudy', cloudy: 'cloudy',
    fog: 'fog', lightrain: 'rain', heavyrainshowers_day: 'rain', sleet: 'rain',
    rainandthunder: 'thunder', lightssleetshowersandthunder_day: 'thunder',
    snow: 'snow', heavysnowshowers_night: 'snow', something_new: 'clear',
  };
  for (const [sym, want] of Object.entries(cases)) assert.equal(metCondition(sym), want, sym);
  assert.equal(metCondition(undefined), 'clear');
});

test('shapeContext keeps only safe fields and rounds coordinates', () => {
  const cf = {
    country: 'BD', city: 'Dhaka', timezone: 'Asia/Dhaka', latitude: '23.81234', longitude: '90.41256',
    asn: 1234, clientTcpRtt: 10, regionCode: 'C', postalCode: '1207',
  };
  const weather = { condition: 'rain', tempC: 21.3, symbol: 'lightrain' };
  assert.deepEqual(shapeContext(cf, weather), {
    country: 'BD', city: 'Dhaka', timezone: 'Asia/Dhaka', lat: 23.81, lon: 90.41, weather,
  });
});

test('shapeContext tolerates a missing cf object', () => {
  assert.deepEqual(shapeContext(undefined, null), {
    country: null, city: null, timezone: null, lat: null, lon: null, weather: null,
  });
});

test('parseMet reads the first timeseries entry', () => {
  const json = { properties: { timeseries: [{
    data: {
      instant: { details: { air_temperature: 18.4 } },
      next_1_hours: { summary: { symbol_code: 'lightrain' } },
    },
  }] } };
  assert.deepEqual(parseMet(json), { condition: 'rain', tempC: 18.4, symbol: 'lightrain' });
});

test('parseMet falls back to next_6_hours and returns null on junk', () => {
  const json = { properties: { timeseries: [{
    data: { instant: { details: { air_temperature: 3 } }, next_6_hours: { summary: { symbol_code: 'snow' } } },
  }] } };
  assert.deepEqual(parseMet(json), { condition: 'snow', tempC: 3, symbol: 'snow' });
  assert.equal(parseMet({}), null);
  assert.equal(parseMet(null), null);
});

test('cacheSeconds honours Expires but never less than 30 minutes', () => {
  const now = Date.parse('2026-12-13T10:00:00Z');
  assert.equal(cacheSeconds('Sun, 13 Dec 2026 12:00:00 GMT', now), 7200);
  assert.equal(cacheSeconds('Sun, 13 Dec 2026 10:05:00 GMT', now), 1800);
  assert.equal(cacheSeconds(null, now), 1800);
  assert.equal(cacheSeconds('garbage', now), 1800);
});
