import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weatherScene, gustFactor, skyLabel, slantFor, formatTemp } from '../playground/assets/weather-core.js';

const sky = (detail, intensity = 'moderate', more = {}) => {
  const condition = { clear: 'clear', fair: 'clear', partly: 'cloudy', cloudy: 'cloudy', fog: 'fog', drizzle: 'rain',
    rain: 'rain', showers: 'rain', sleet: 'rain', snow: 'snow', thunder: 'thunder' }[detail];
  return { condition, detail, intensity, tempC: 20, windMs: null, windFrom: null, cloud: null, ...more };
};

test('no live weather: a calm clear sky', () => {
  const s = weatherScene(null, { room: 'house' });
  assert.equal(s.rain, 0);
  assert.equal(s.snow, 0);
  assert.equal(s.lightning, false);
  assert.equal(s.fog, 0);
});

test('heavier rain means more, longer, faster drops', () => {
  const [l, m, h] = ['light', 'moderate', 'heavy'].map((i) => weatherScene(sky('rain', i), { room: 'house' }));
  assert.ok(l.rain < m.rain && m.rain < h.rain);
  assert.ok(l.dropLen < m.dropLen && m.dropLen < h.dropLen);
  assert.ok(l.fallSecs > m.fallSecs && m.fallSecs > h.fallSecs);
  assert.equal(h.snow, 0);
});

test('drizzle is fine and slow; sleet mixes rain and snow', () => {
  const d = weatherScene(sky('drizzle', 'light'), { room: 'house' });
  const r = weatherScene(sky('rain', 'light'), { room: 'house' });
  assert.ok(d.dropLen < r.dropLen && d.fallSecs > r.fallSecs);
  const s = weatherScene(sky('sleet'), { room: 'house' });
  assert.ok(s.rain > 0 && s.snow > 0);
});

test('showers come and go; steady rain does not', () => {
  assert.ok(weatherScene(sky('showers'), { room: 'house' }).bursts > 0);
  assert.equal(weatherScene(sky('rain'), { room: 'house' }).bursts, 0);
});

test('snow by intensity, no rain', () => {
  const [l, h] = ['light', 'heavy'].map((i) => weatherScene(sky('snow', i), { room: 'house' }));
  assert.ok(l.snow < h.snow);
  assert.equal(h.rain, 0);
});

test('cloud cover follows the measured cloud fraction when there is one', () => {
  assert.equal(weatherScene(sky('clear'), { room: 'house' }).clouds, 0);
  assert.ok(weatherScene(sky('partly'), { room: 'house' }).clouds > 0);
  const few = weatherScene(sky('partly', 'moderate', { cloud: 20 }), { room: 'house' }).clouds;
  const many = weatherScene(sky('partly', 'moderate', { cloud: 90 }), { room: 'house' }).clouds;
  assert.ok(few < many);
  assert.ok(weatherScene(sky('thunder'), { room: 'house' }).cloudDark > weatherScene(sky('partly'), { room: 'house' }).cloudDark);
});

test('fog shows as mist', () => {
  assert.ok(weatherScene(sky('fog'), { room: 'house' }).fog >= 0.8);
  assert.equal(weatherScene(sky('rain'), { room: 'house' }).fog < 0.5, true);
});

test('lightning in the House and Reading Bar, never in the Prayer Room or with reduced motion', () => {
  assert.equal(weatherScene(sky('thunder'), { room: 'house' }).lightning, true);
  assert.equal(weatherScene(sky('thunder'), { room: 'reading' }).lightning, true);
  assert.equal(weatherScene(sky('thunder'), { room: 'prayer' }).lightning, false);
  assert.equal(weatherScene(sky('thunder'), { room: 'house', reduced: true }).lightning, false);
});

test('a window shows fewer drops than the whole House sky', () => {
  const house = weatherScene(sky('rain', 'heavy'), { room: 'house' });
  const win = weatherScene(sky('rain', 'heavy'), { room: 'reading' });
  assert.ok(win.rain < house.rain && win.rain > 0);
});

test('wind slants the rain the way it blows, more for snow, within limits', () => {
  // wind from the west blows east: drops lean right (positive)
  assert.ok(slantFor({ windMs: 8, windFrom: 270 }, 'rain') > 10);
  assert.ok(slantFor({ windMs: 8, windFrom: 90 }, 'rain') < -10);
  assert.equal(slantFor({ windMs: 0, windFrom: 90 }, 'rain'), 0);
  assert.ok(slantFor({ windMs: 3, windFrom: 270 }, 'snow') > slantFor({ windMs: 3, windFrom: 270 }, 'rain'));
  assert.ok(Math.abs(slantFor({ windMs: 60, windFrom: 270 }, 'rain')) <= 35);
  assert.ok(Math.abs(slantFor({ windMs: 60, windFrom: 270 }, 'snow')) <= 55);
  // unknown direction: a little lean, never zero-wind stiff
  assert.ok(slantFor({ windMs: 6, windFrom: null }, 'rain') > 0);
});

test('gusts wander around 1 and stay in bounds; stronger wind gusts more', () => {
  const calm = []; const windy = [];
  for (let t = 0; t < 600; t += 0.7) { calm.push(gustFactor(t, 1, 1)); windy.push(gustFactor(t, 14, 1)); }
  const spread = (a) => Math.max(...a) - Math.min(...a);
  assert.ok(spread(windy) > spread(calm));
  for (const g of [...calm, ...windy]) assert.ok(g > 0.3 && g < 1.8, `gust ${g}`);
  assert.notEqual(gustFactor(10, 8, 1), gustFactor(40, 8, 1), 'it changes over time');
});

test('skyLabel names the weather for the tag, with intensity where it matters', () => {
  assert.deepEqual(skyLabel(sky('rain', 'heavy')), { key: 'wx.rain_heavy', windy: false });
  assert.deepEqual(skyLabel(sky('rain')), { key: 'wx.rain', windy: false });
  assert.deepEqual(skyLabel(sky('showers', 'light')), { key: 'wx.showers_light', windy: false });
  assert.deepEqual(skyLabel(sky('snow', 'light')), { key: 'wx.snow_light', windy: false });
  assert.deepEqual(skyLabel(sky('partly', 'light')), { key: 'wx.partly', windy: false });
  assert.deepEqual(skyLabel(sky('clear', 'moderate', { windMs: 12 })), { key: 'wx.clear', windy: true });
  assert.equal(skyLabel(null), null);
});

test('formatTemp rounds first, so a hair below zero is 0°, and uses Bangla digits in Bangla', () => {
  assert.equal(formatTemp(-0.3, 'en'), '0°');
  assert.equal(formatTemp(-0.6, 'en'), '−1°');
  assert.equal(formatTemp(26.5, 'en'), '27°');
  assert.equal(formatTemp(-12, 'bn'), '−১২°');
  assert.equal(formatTemp(null, 'en'), null);
});
