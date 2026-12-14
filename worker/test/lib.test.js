import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  isAllowedOrigin, round, metCondition, metDetail, metIntensity, shapeContext, parseMet, trimMet, cacheSeconds,
  parseAuth, hallCors, TABS,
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

test('metDetail keeps the finer kind of weather', () => {
  const cases = {
    clearsky_day: 'clear', fair_night: 'fair', partlycloudy_day: 'partly', cloudy: 'cloudy', fog: 'fog',
    lightrain: 'rain', rain: 'rain', heavyrainshowers_day: 'showers', sleet: 'sleet', lightssleetshowers_day: 'sleet',
    rainandthunder: 'thunder', heavysnowandthunder: 'thunder', snow: 'snow', heavysnowshowers_night: 'snow',
    something_new: 'clear',
  };
  for (const [sym, want] of Object.entries(cases)) assert.equal(metDetail(sym), want, sym);
  assert.equal(metDetail(undefined), 'clear');
});

test('metIntensity reads light and heavy from the symbol', () => {
  assert.equal(metIntensity('lightrain'), 'light');
  assert.equal(metIntensity('lightssleetshowers_day'), 'light');
  assert.equal(metIntensity('heavysnow'), 'heavy');
  assert.equal(metIntensity('rainshowers_night'), 'moderate');
  assert.equal(metIntensity(null), 'moderate');
});

const entry = (time, symbol, details = {}, precip = 0.4) => ({
  time,
  data: {
    instant: { details: { air_temperature: 18.4, wind_speed: 6.2, wind_from_direction: 250.3, cloud_area_fraction: 88.1, ...details } },
    next_1_hours: { summary: { symbol_code: symbol }, details: { precipitation_amount: precip } },
  },
});

test('parseMet reads the hour we are in, with wind, cloud and rain amount', () => {
  const json = { properties: { timeseries: [
    entry('2026-12-14T09:00:00Z', 'cloudy'),
    entry('2026-12-14T10:00:00Z', 'heavyrain', { air_temperature: 17.2 }, 4.1),
    entry('2026-12-14T11:00:00Z', 'clearsky_day'),
  ] } };
  assert.deepEqual(parseMet(json, Date.parse('2026-12-14T10:40:00Z')), {
    condition: 'rain', detail: 'rain', intensity: 'heavy', tempC: 17.2, symbol: 'heavyrain',
    windMs: 6.2, windFrom: 250, cloud: 88, precipMm: 4.1,
  });
  // before the first entry: use the first
  assert.equal(parseMet(json, Date.parse('2026-12-14T08:00:00Z')).symbol, 'cloudy');
});

test('parseMet calls a light rain of a trace amount drizzle', () => {
  const json = { properties: { timeseries: [entry('2026-12-14T10:00:00Z', 'lightrain', {}, 0.1)] } };
  const w = parseMet(json, Date.parse('2026-12-14T10:10:00Z'));
  assert.equal(w.detail, 'drizzle');
  assert.equal(w.condition, 'rain');
});

test('parseMet falls back to next_6_hours, tolerates missing details, returns null on junk', () => {
  const json = { properties: { timeseries: [{
    time: '2026-12-14T10:00:00Z',
    data: { instant: { details: { air_temperature: 3 } }, next_6_hours: { summary: { symbol_code: 'snow' } } },
  }] } };
  assert.deepEqual(parseMet(json, Date.parse('2026-12-14T10:00:00Z')), {
    condition: 'snow', detail: 'snow', intensity: 'moderate', tempC: 3, symbol: 'snow',
    windMs: null, windFrom: null, cloud: null, precipMm: null,
  });
  assert.equal(parseMet({}), null);
  assert.equal(parseMet(null), null);
});

test('trimMet keeps twelve hours of only the fields parseMet reads', () => {
  const series = Array.from({ length: 30 }, (_, i) => {
    const e = entry(new Date(Date.UTC(2026, 11, 14, i)).toISOString(), i % 2 ? 'rain' : 'fair_day');
    e.data.instant.details.dew_point_temperature = 9;
    e.data.next_12_hours = { summary: { symbol_code: 'x' } };
    return e;
  });
  const json = { type: 'Feature', geometry: {}, properties: { meta: { units: {} }, timeseries: series } };
  const small = trimMet(json);
  assert.equal(small.properties.timeseries.length, 12);
  assert.equal(JSON.stringify(small).includes('dew_point'), false);
  const at = Date.parse('2026-12-14T05:30:00Z');
  assert.deepEqual(parseMet(small, at), parseMet(json, at));
  assert.equal(trimMet(null), null);
});

test('cacheSeconds honours Expires but never less than 30 minutes', () => {
  const now = Date.parse('2026-12-13T10:00:00Z');
  assert.equal(cacheSeconds('Sun, 13 Dec 2026 12:00:00 GMT', now), 7200);
  assert.equal(cacheSeconds('Sun, 13 Dec 2026 10:05:00 GMT', now), 1800);
  assert.equal(cacheSeconds(null, now), 1800);
  assert.equal(cacheSeconds('garbage', now), 1800);
});

test('parseAuth reads "Bearer id.secret" and nothing else', () => {
  assert.deepEqual(parseAuth('Bearer abc.def'), { id: 'abc', secret: 'def' });
  for (const h of [null, undefined, '', 'Basic abc.def', 'Bearer abcdef', 'Bearer .def', 'Bearer abc.', `Bearer ${'a'.repeat(120)}.${'b'.repeat(120)}`]) {
    assert.equal(parseAuth(h), null, String(h));
  }
});

test('hallCors allows the site to POST and DELETE with a token; others get nothing', () => {
  const h = hallCors('https://istech.netlify.app');
  assert.equal(h['Access-Control-Allow-Origin'], 'https://istech.netlify.app');
  assert.match(h['Access-Control-Allow-Methods'], /POST/);
  assert.match(h['Access-Control-Allow-Methods'], /DELETE/);
  assert.match(h['Access-Control-Allow-Headers'], /Authorization/);
  assert.equal(hallCors('https://evil.example')['Access-Control-Allow-Origin'], undefined);
});

test('the Hall of Fame has ten tabs: collectors, tickets, then the eight games', () => {
  assert.equal(TABS.length, 10);
  assert.deepEqual(TABS.slice(0, 2), ['collectors', 'tickets']);
  assert.ok(TABS.includes('kite') && TABS.includes('memory') && TABS.includes('dokhol'));
});
