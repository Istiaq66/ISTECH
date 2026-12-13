import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  qiblaBearing, needleAngle, prayerParams, parseTimings, nextPrayer, formatCountdown,
  tasbihTap, ayahAudioUrl, splitBismillah, mergeEditions, roundCoord,
  RECITERS, TRANSLATIONS, CITIES, KAABA, surahMatches,
} from '../playground/assets/prayer-core.js';

test('qibla bearings match known values', () => {
  const near = (a, b) => assert.ok(Math.abs(a - b) < 0.5, `${a} vs ${b}`);
  near(qiblaBearing(51.5074, -0.1278), 118.99);   // London
  near(qiblaBearing(40.7128, -74.006), 58.48);    // New York
  near(qiblaBearing(23.8103, 90.4125), 277.57);   // Dhaka
  near(qiblaBearing(-6.2088, 106.8456), 295.15);  // Jakarta
});

test('needle angle is bearing relative to heading', () => {
  assert.equal(needleAngle(277.5, 0), 277.5);
  assert.equal(needleAngle(10, 350), 20);
  assert.equal(needleAngle(350, 10), 340);
});

test('method by country', () => {
  assert.deepEqual(prayerParams('BD'), { method: 1, school: 1 });
  assert.deepEqual(prayerParams('PK'), { method: 1, school: 1 });
  assert.deepEqual(prayerParams('SA'), { method: 4, school: 0 });
  assert.deepEqual(prayerParams('US'), { method: 2, school: 0 });
  assert.deepEqual(prayerParams('MY'), { method: 17, school: 0 });
  assert.deepEqual(prayerParams('TR'), { method: 13, school: 1 });
  assert.deepEqual(prayerParams(null), { method: 3, school: 0 });
});

const T = { Fajr: '2026-12-13T05:11:00+06:00', Sunrise: '2026-12-13T06:32:00+06:00',
  Dhuhr: '2026-12-13T11:52:00+06:00', Asr: '2026-12-13T15:37:00+06:00',
  Maghrib: '2026-12-13T17:13:00+06:00', Isha: '2026-12-13T18:34:00+06:00',
  Imsak: '2026-12-13T05:01:00+06:00' };

test('parseTimings keeps five prayers and sunrise in order with local clock', () => {
  const l = parseTimings(T);
  assert.deepEqual(l.map((p) => p.name), ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha']);
  assert.equal(l[0].clock, '05:11');
  assert.equal(l[0].at.toISOString(), '2026-12-12T23:11:00.000Z');
});

test('nextPrayer picks the next one today', () => {
  const n = nextPrayer(parseTimings(T), new Date('2026-12-13T07:00:00Z')); // 13:00 Dhaka
  assert.deepEqual([n.name, n.tomorrow], ['Asr', false]);
});

test("nextPrayer after Isha rolls to tomorrow's Fajr", () => {
  const n = nextPrayer(parseTimings(T), new Date('2026-12-13T14:00:00Z')); // 20:00 Dhaka
  assert.equal(n.name, 'Fajr');
  assert.equal(n.tomorrow, true);
  assert.equal(n.at.toISOString(), '2026-12-13T23:11:00.000Z');
});

test('nextPrayer skips Sunrise', () => {
  const n = nextPrayer(parseTimings(T), new Date('2026-12-13T00:00:00Z')); // 06:00 Dhaka
  assert.equal(n.name, 'Dhuhr');
});

test('countdown format', () => {
  assert.equal(formatCountdown(3_725_000), '1:02:05');
  assert.equal(formatCountdown(59_000), '0:00:59');
  assert.equal(formatCountdown(-5), '0:00:00');
});

test('tasbih completes a round at the target and keeps counting', () => {
  let r = tasbihTap({ count: 32, target: 33, total: 32 });
  assert.deepEqual(r, { state: { count: 33, target: 33, total: 33 }, completed: true });
  r = tasbihTap(r.state);
  assert.deepEqual(r, { state: { count: 34, target: 33, total: 34 }, completed: false });
});

test('audio url', () => {
  assert.equal(ayahAudioUrl('ar.alafasy', 8),
    'https://cdn.islamic.network/quran/audio/128/ar.alafasy/8.mp3');
});

const BIS = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';

test('Bismillah is split off ayah 1 except in surahs 1 and 9; BOM removed', () => {
  assert.deepEqual(splitBismillah(2, `${BIS} الٓمٓ`), { bismillah: true, text: 'الٓمٓ' });
  assert.deepEqual(splitBismillah(1, `﻿${BIS}`), { bismillah: false, text: BIS });
  assert.deepEqual(splitBismillah(9, 'بَرَآءَةٌ'), { bismillah: false, text: 'بَرَآءَةٌ' });
});

test('mergeEditions pairs Arabic and translation by ayah', () => {
  const payload = { data: [
    { ayahs: [{ number: 8, numberInSurah: 1, text: `${BIS} الٓمٓ` }] },
    { ayahs: [{ number: 8, numberInSurah: 1, text: 'Alif, Lam, Meem.' }] }] };
  assert.deepEqual(mergeEditions(payload, 2), { bismillah: true,
    ayahs: [{ n: 1, global: 8, ar: 'الٓمٓ', tr: 'Alif, Lam, Meem.' }] });
});

test('coordinates are rounded to 2 decimals', () => {
  assert.equal(roundCoord(23.81034), 23.81);
  assert.equal(roundCoord(-0.12781), -0.13);
});

test('data tables', () => {
  assert.deepEqual(KAABA, { lat: 21.4225, lon: 39.8262 });
  assert.deepEqual(RECITERS.map((r) => r.id), ['ar.alafasy', 'ar.husary', 'ar.minshawi']);
  assert.deepEqual(TRANSLATIONS.en.map((t) => t.id), ['en.sahih']);
  assert.deepEqual(TRANSLATIONS.bn.map((t) => t.id), ['bn.bengali', 'bn.hoque']);
  assert.equal(CITIES.length, 20);
  for (const c of CITIES) {
    assert.ok(c.id && c.en && c.bn && /^[A-Z]{2}$/.test(c.country), JSON.stringify(c));
    assert.ok(Math.abs(c.lat) <= 90 && Math.abs(c.lon) <= 180);
  }
});

test('surah search forgives transliteration differences', () => {
  const yaseen = { n: 36, en: 'Yaseen', meaning: 'Yaseen', bn: 'ইয়াসীন', ar: 'سورة يس' };
  const fatiha = { n: 1, en: 'Al-Faatiha', meaning: 'The Opening', bn: 'আল-ফাতিহা', ar: 'سورة الفاتحة' };
  for (const q of ['Yasin', 'ya-sin', 'YASEEN', '36', 'ইয়াসীন']) assert.ok(surahMatches(yaseen, q), q);
  for (const q of ['fatiha', 'Al Fatihah', 'opening', 'ফাতিহা']) assert.ok(surahMatches(fatiha, q), q);
  assert.equal(surahMatches(fatiha, 'kahf'), false);
  assert.equal(surahMatches(fatiha, '3'), false);
  assert.ok(surahMatches(fatiha, ''));
});

test('Bismillah split works with the API character order (shadda before fatha)', () => {
  const cp = '628 650 633 652 645 650 20 671 644 644 651 64e 647 650 20 671 644 631 651 64e 62d 652 645 64e 670 646 650 20 671 644 631 651 64e 62d 650 64a 645 650';
  const apiBis = String.fromCodePoint(...cp.split(' ').map((h) => parseInt(h, 16)));
  assert.deepEqual(splitBismillah(2, `${apiBis} الٓمٓ`), { bismillah: true, text: 'الٓمٓ' });
  assert.deepEqual(splitBismillah(1, `﻿${apiBis}`), { bismillah: false, text: apiBis });
});
