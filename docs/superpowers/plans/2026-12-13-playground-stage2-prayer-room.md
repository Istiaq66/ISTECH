# Playground Stage 2: Prayer Room Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A fully working, richly illustrated Prayer Room at `/playground/prayer/`: surah player with ayah-by-ayah audio and text, today's prayer times with countdown, Qibla, and a tasbih counter.

**Architecture:** Static page + plain ES modules, no build step. All decisions that can be pure (Qibla maths, next prayer, method by country, Bismillah split, tasbih) live in `playground/assets/prayer-core.js` and are tested with `node --test`. Browser modules (`quran.js`, `times.js`, `qibla.js`, `tasbih.js`) only wire those to the DOM and to three public APIs called straight from the browser. No Worker change.

**Tech Stack:** HTML, CSS, inline SVG art, vanilla JS modules, Node 26 `node:test`. APIs: AlQuran Cloud (text), cdn.islamic.network (audio), Aladhan (times).

**Spec:** `docs/superpowers/specs/2026-12-13-playground-house-design.md` (§7.1 Prayer Room, §2 anti-goals, §8 privacy, §10 "done for a stage").

## Global Constraints

- Prayer Room: "no music, games, pop-ups, chat or flashing there, ever"; "no weather effects, no music, nothing autoplays". Audio starts only on a tap of Play.
- "Asking for location permission on arrival or storing where people are" is an anti-goal: browser geolocation only after a tap on "Use my precise location". A chosen place may be saved in the visitor's own `localStorage` only.
- Coordinates sent to Aladhan are rounded to 2 decimals (~1 km).
- Text: Arabic `quran-uthmani` + translation `en.sahih` (English) or `bn.bengali` (Bangla), `bn.hoque` as an option. Credits shown: reciter, translator, AlQuran Cloud / Tanzil.
- Audio URL: `https://cdn.islamic.network/quran/audio/128/{edition}/{globalAyah}.mp3`. Reciters: `ar.alafasy` (default), `ar.husary`, `ar.minshawi` (all return 200; `ar.abdurrahmaansudais` returns 403, do not use).
- Text URL: `https://api.alquran.cloud/v1/surah/{n}/editions/quran-uthmani,{translation}` → `data[0].ayahs[]` (Arabic), `data[1].ayahs[]` (translation); each ayah `{number (global), numberInSurah, text}`.
- Times URL: `https://api.aladhan.com/v1/timings/{DD-MM-YYYY}?latitude={lat}&longitude={lon}&method={m}&school={s}&iso8601=true` → `data.timings.{Fajr,Sunrise,Dhuhr,Asr,Maghrib,Isha}` as ISO strings with offset, e.g. `2026-12-13T05:11:00+06:00`.
- Default method: BD → 1 (University of Islamic Sciences, Karachi), Asr school 1 (Hanafi). Changeable.
- Kaaba: `21.4225, 39.8262`.
- Both languages for every visible string (`playground/assets/i18n/{en,bn}.json`, same key set; the existing test enforces parity).
- Art is original (no copied images); must look rich: layered SVG with depth, light and pattern. Stage 1 was judged "very simple".
- Done = works at 360 px and desktop, no console errors, CSP clean, reduced-motion checked, both languages. Playground stays hidden (noindex, unlinked from the home page) until the owner says launch.
- Tests: `node --test 'tests/**/*.test.js' 'worker/test/*.test.js'`.

## Review Focus

1. After Isha, the next prayer is tomorrow's Fajr, not "none" or a negative countdown. → Task 1 test `nextPrayer after Isha rolls to tomorrow's Fajr`.
2. One ayah's audio fails (404/offline): the player moves on or stops cleanly with a message; it must not hang or loop. → Task 5 browser step with that mp3 routed to 404.
3. Surah text request fails: a readable message with a Retry button, never an endless spinner. → Task 5 browser step with the API aborted.
4. No location at all (Worker unreachable, unknown time zone, geolocation denied): times still show for a chosen city, and the page asks the visitor to pick one; never a blank panel. → Task 6 browser step.
5. No orientation sensor, or iOS permission denied: Qibla still shows a static dial with the bearing in degrees from north. → Task 7 browser step.

---

### Task 1: Prayer logic (pure)

**Files:**
- Create: `playground/assets/prayer-core.js`
- Test: `tests/prayer-core.test.js`

**Interfaces:**
- Produces (all named exports):
  - `KAABA = { lat: 21.4225, lon: 39.8262 }`
  - `qiblaBearing(lat: number, lon: number) → number` degrees clockwise from true north, `[0, 360)`.
  - `needleAngle(bearing: number, heading: number) → number` `(bearing - heading + 360) % 360`.
  - `prayerParams(country: string|null) → { method: number, school: 0|1 }`
  - `PRAYERS = ['Fajr','Dhuhr','Asr','Maghrib','Isha']`
  - `parseTimings(timings: object) → Array<{ name, at: Date, clock: 'HH:MM' }>` for the five PRAYERS plus `Sunrise`, in day order; `clock` is the HH:MM text from the ISO string (location's local time).
  - `nextPrayer(list, now: Date) → { name, at: Date, tomorrow: boolean }` (ignores Sunrise).
  - `formatCountdown(ms: number) → 'H:MM:SS'` (negative → `'0:00:00'`).
  - `tasbihTap(state: {count, target, total}) → { state, completed: boolean }`
  - `ayahAudioUrl(edition: string, globalAyah: number) → string`
  - `splitBismillah(surah: number, text: string) → { bismillah: boolean, text: string }`
  - `mergeEditions(payload: object, surah: number) → { ayahs: Array<{ n, global, ar, tr }>, bismillah: boolean }` (Bismillah split on ayah 1 via `splitBismillah`)
  - `roundCoord(x: number) → number` (2 decimals)
  - `RECITERS`, `TRANSLATIONS`, `CITIES` (data, below)

- [ ] **Step 1: Write the failing tests** in `tests/prayer-core.test.js`:

```js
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
```

(Import every name from `../playground/assets/prayer-core.js`.)

- [ ] **Step 2: Run and confirm it fails**
Run: `node --test tests/prayer-core.test.js` → Expected: FAIL, `ERR_MODULE_NOT_FOUND`.

- [ ] **Step 3: Implement `prayer-core.js`**
- `qiblaBearing`: great-circle initial bearing: `atan2(sin Δλ, cos φ·tan φk − sin φ·cos Δλ)`, normalised to `[0,360)`.
- `prayerParams` table: BD/PK/IN/AF → `{1,1}`; TR → `{13,1}`; SA → 4; AE/OM/BH → 8; KW → 9; QA → 10; SG → 11; FR → 12; RU → 14; GB → 15; MY → 17; TN → 18; DZ → 19; ID → 20; MA → 21; JO → 23; EG → 5; IR → 7; US/CA → 2; anything else → `{3,0}`. School 0 unless listed.
- `parseTimings`: `clock` = characters 11–15 of the ISO string; `at = new Date(iso)`.
- `nextPrayer`: first of PRAYERS with `at > now`; else Fajr `at + 24 h`, `tomorrow: true`.
- `splitBismillah`: strip a leading `﻿`; for surah ∉ {1, 9}, if text starts with `BIS + ' '`, return the rest with `bismillah: true`.
- Data:
  - `RECITERS = [{ id: 'ar.alafasy', name: 'Mishary Rashid Alafasy' }, { id: 'ar.husary', name: 'Mahmoud Khalil Al-Husary' }, { id: 'ar.minshawi', name: 'Mohamed Siddiq Al-Minshawi' }]`
  - `TRANSLATIONS = { en: [{ id: 'en.sahih', name: 'Saheeh International' }], bn: [{ id: 'bn.bengali', name: 'Muhiuddin Khan' }, { id: 'bn.hoque', name: 'Zohurul Hoque' }] }`
  - `CITIES`: 20 entries `{ id, en, bn, lat, lon, country }`: Dhaka, Chattogram, Sylhet, Rajshahi, Khulna, Makkah, Madinah, Riyadh, Dubai, Kuala Lumpur, Jakarta, Istanbul, Cairo, Karachi, Kolkata, Singapore, London, New York, Toronto, Sydney.

- [ ] **Step 4: Run and confirm pass**
Run: `node --test 'tests/**/*.test.js' 'worker/test/*.test.js'` → Expected: all pass, 0 fail.

- [ ] **Step 5: Commit** `Prayer Room: prayer logic (Qibla, times, tasbih, Quran helpers)`

---

### Task 2: Surah index

**Files:**
- Create: `playground/prayer/surahs.json`, `tests/surahs.test.js`

**Interfaces:**
- Produces: `surahs.json` = array of 114 `{ n, ar, en, meaning, bn, ayahs }` (`ar` = Arabic name, `en` = English transliteration, `meaning` = English meaning, `bn` = Bangla name, `ayahs` = ayah count).

- [ ] **Step 1: Write the failing test**

```js
const s = JSON.parse(readFileSync(new URL('../playground/prayer/surahs.json', import.meta.url), 'utf8'));
test('114 surahs, 6236 ayahs, numbered in order', () => {
  assert.equal(s.length, 114);
  assert.equal(s.reduce((a, x) => a + x.ayahs, 0), 6236);
  s.forEach((x, i) => assert.equal(x.n, i + 1));
});
test('known entries', () => {
  assert.deepEqual([s[0].ayahs, s[1].ayahs, s[35].ayahs, s[113].ayahs], [7, 286, 83, 6]);
  assert.equal(s[0].bn, 'আল-ফাতিহা');
  assert.equal(s[1].bn, 'আল-বাকারা');
  assert.equal(s[35].bn, 'ইয়াসীন');
  assert.equal(s[111].bn, 'আল-ইখলাস');
  assert.equal(s[113].bn, 'আন-নাস');
});
test('every surah has all names', () => {
  for (const x of s) for (const k of ['ar', 'en', 'meaning', 'bn']) assert.ok(x[k]?.trim(), `${x.n}.${k}`);
});
```

- [ ] **Step 2: Run** `node --test tests/surahs.test.js` → FAIL (file missing).
- [ ] **Step 3: Build the file**: fetch `https://api.alquran.cloud/v1/surah` once (curl + a throwaway node one-liner, not committed) for `n, ar (name), en (englishName), meaning (englishNameTranslation), ayahs (numberOfAyahs)`; add the 114 Bangla names by hand in standard Bangla transliteration.
- [ ] **Step 4: Run** suite → all pass.
- [ ] **Step 5: Commit** `Prayer Room: surah index (Arabic, English, Bangla names)`

---

### Task 3: Place from the world + strings

**Files:**
- Modify: `playground/assets/world.js` (add export), `playground/assets/i18n/en.json`, `bn.json`, `tests/i18n.test.js`

**Interfaces:**
- Consumes: `cleanContext` from `world-core.js`.
- Produces: `getPlace() → { country, lat, lon }` exported from `world.js` (cleaned `/context` or time-zone fallback; `lat/lon` may be null). Keys below, used by Tasks 4–7 through `data-i18n` and `getStrings(lang)`.

- [ ] **Step 1: Extend `REQUIRED` in `tests/i18n.test.js`** with: `prayer.title`, `prayer.back`, `prayer.tab_quran`, `prayer.tab_times`, `prayer.tab_qibla`, `prayer.tab_tasbih`, `prayer.pick_surah`, `prayer.reciter`, `prayer.translation`, `prayer.play`, `prayer.pause`, `prayer.prev`, `prayer.next`, `prayer.repeat`, `prayer.loading`, `prayer.load_failed`, `prayer.retry`, `prayer.audio_failed`, `prayer.credits`, `prayer.next_prayer`, `prayer.in`, `prayer.tomorrow`, `prayer.use_precise`, `prayer.pick_city`, `prayer.method`, `prayer.asr_school`, `prayer.school_standard`, `prayer.school_hanafi`, `prayer.place_unknown`, `prayer.times_failed`, `prayer.qibla_from_north`, `prayer.use_compass`, `prayer.compass_unavailable`, `prayer.tasbih_tap`, `prayer.tasbih_reset`, `prayer.tasbih_target`, `prayer.tasbih_total`, `prayer.Fajr`, `prayer.Sunrise`, `prayer.Dhuhr`, `prayer.Asr`, `prayer.Maghrib`, `prayer.Isha`.
- [ ] **Step 2: Run** `node --test tests/i18n.test.js` → FAIL on the first missing key.
- [ ] **Step 3: Add the keys to both JSON files** (natural Bangla, e.g. `prayer.Fajr` = "ফজর", `prayer.Isha` = "এশা", `prayer.next_prayer` = "পরের নামাজ"); add `getPlace()` to `world.js`.
- [ ] **Step 4: Run** suite → all pass.
- [ ] **Step 5: Commit** `Prayer Room: strings and getPlace()`

---

### Task 4: Prayer Room page and art

**Files:**
- Create: `playground/prayer/index.html`, `playground/prayer/prayer.css`, `playground/prayer/prayer.js`
- Modify: `playground/index.html` (Prayer Room `<button>` → `<a href="prayer/">` with the same classes/content), `playground/assets/house.js` (toast only for `button.room`, already so; check), `playground/assets/house.css` (`a.room` gets the button styles: no underline, cursor)

**Interfaces:**
- Consumes: `initWorld`, `getPlace` (world.js), `loadLang`/`getStrings` (i18n.js).
- Produces: DOM hooks for Tasks 5–7: `#tab-quran`, `#tab-times`, `#tab-qibla`, `#tab-tasbih` panels (`role="tabpanel"`), tab buttons `[role="tab"][aria-controls]`; `prayer.js` imports `initQuran`, `initTimes`, `initQibla`, `initTasbih` from `./quran.js`, `./times.js`, `./qibla.js`, `./tasbih.js`, each `(root: HTMLElement, world: {lang, country}) → void`; until those tasks land, stub modules export no-op functions.

- [ ] **Step 1: Head** — same GTM snippet and CSP pattern as `playground/index.html`, `noindex`, canonical `https://istech.netlify.app/playground/prayer/`, plus in CSP: `connect-src` adds `https://api.alquran.cloud https://api.aladhan.com`; add `media-src https://cdn.islamic.network`. Fonts: Inter, Hind Siliguri, **Amiri Quran** (Arabic text).
- [ ] **Step 2: Art** (inline SVG + CSS, all original). Scene fills the top of the page (≈ 42vh on phones, left 55% on ≥ 960 px). Layers back → front:
  1. Wall: warm cream with an 8-point-star geometric tile pattern (SVG `<pattern>`, low contrast, teal/gold lines).
  2. Tall pointed-arch window, centre, with a jali lattice overlay; behind it the sky by `data-phase` (dawn/day/dusk/night gradients, moon + stars at night, sun glow by day). No weather layer.
  3. Light: a soft shaft from the window onto the floor (warm gold by day/dawn/dusk, pale blue moonlight at night), done with a blurred gradient polygon.
  4. Two hanging brass lanterns (pierced pattern, chain) with radial warm glow; glow stronger at dusk/night.
  5. Wooden floor in perspective (planks, gradient).
  6. The **jainamaz** in perspective: deep green field, gold border band with repeating motif, a mihrab arch with a hanging-lamp motif at the head, small geometric medallions, tassel fringe at both ends, soft shadow.
  7. A wooden rehal (X-stand) with an open mushaf beside the mat.
  Nothing animates; phase changes cross-fade with `transition` (≤ 2 s), off under reduced motion.
- [ ] **Step 3: Layout** — top bar (back link `← The House` to `../`, title, EN/বাংলা toggle as in the House); scene; tab bar (Quran · Prayer times · Qibla · Tasbih, `role="tablist"`, arrow-key navigation, last tab remembered in `localStorage['pg-prayer-tab']`); panel cards in room tones (cream on deep green, gold accents), readable at 360 px.
- [ ] **Step 4: Browser check** (`python -m http.server 8765` from repo root): screenshots at 360×800 and 1280×900 for each phase (force `document.documentElement.dataset.phase`); no horizontal scroll; no console errors; House "Prayer Room" opens `prayer/`; back link returns. Compare against the stage 1 House: the room must clearly look more detailed.
- [ ] **Step 5: Commit** `Prayer Room: page, illustrated room and tabs`

---

### Task 5: Quran player

**Files:**
- Create: `playground/prayer/quran.js` (replace stub)

**Interfaces:**
- Consumes: `surahs.json`; `ayahAudioUrl`, `mergeEditions`, `RECITERS`, `TRANSLATIONS` (prayer-core); strings `prayer.*`.
- Produces: `initQuran(root, world)`.

- [ ] **Step 1: Behaviour**
- Surah picker: searchable list (number, Arabic, English/Bangla name by language, ayah count). Default: last surah opened (`localStorage['pg-quran']` = `{ surah, reciter, translation, ayah }`), else 1.
- Load text with the Text URL; cache responses with `caches.open('pg-quran-v1')` keyed by URL (fall back to plain fetch if `caches` is missing). While loading: `prayer.loading`. On failure: `prayer.load_failed` + Retry button.
- Render: Bismillah header when `bismillah` is true (Arabic, centred); each ayah = Arabic (Amiri Quran, `dir="rtl"`, `lang="ar"`) + translation (`lang` of the translation) + ayah number in an ornament.
- Player: one `<audio preload="none">`; Play/Pause, Prev/Next ayah, Repeat surah toggle; `ended` → next ayah (or first if repeat, else stop); current ayah highlighted and scrolled into view (`scrollIntoView({block:'nearest'})`, no smooth scroll under reduced motion); tapping an ayah starts from it. On `error`: show `prayer.audio_failed` for that ayah and move to the next after 1 s; stop if three ayahs fail in a row.
- Reciter select (RECITERS); translation select (TRANSLATIONS for the current language; switching language reloads text).
- Credits line: reciter name, translator name, "Text: AlQuran Cloud / Tanzil".
- [ ] **Step 2: Browser check**: Al-Fatiha plays ayah 1 → 2 automatically and highlights; Al-Baqarah (286 ayahs) renders and scrolls smoothly at 360 px; language switch swaps translation; reload resumes the last surah. **Review Focus 2**: route `**/quran/audio/128/ar.alafasy/2.mp3` to 404 → message shown, ayah 3 plays. **Review Focus 3**: abort `api.alquran.cloud` → message + Retry; un-abort + Retry → text loads.
- [ ] **Step 3: Commit** `Prayer Room: Quran player`

---

### Task 6: Prayer times and place

**Files:**
- Create: `playground/prayer/times.js` (replace stub)

**Interfaces:**
- Consumes: `getPlace` (world.js); `prayerParams`, `parseTimings`, `nextPrayer`, `formatCountdown`, `roundCoord`, `CITIES` (prayer-core).
- Produces: `initTimes(root, world)`; `localStorage['pg-prayer-place']` = `{ lat, lon, label }`, `localStorage['pg-prayer-calc']` = `{ method, school }`.

- [ ] **Step 1: Behaviour**
- Place order: saved place → `getPlace()` lat/lon (label = "Your area" / "আপনার এলাকা") → none (`prayer.place_unknown` + city picker open).
- Fetch with the Times URL (rounded coords, today's date in the visitor's clock as DD-MM-YYYY); cache the day's answer in `sessionStorage` keyed by `lat,lon,method,school,date`. Failure → `prayer.times_failed` + Retry.
- Show the five prayers + Sunrise (smaller) with `clock`; highlight the next; countdown line `prayer.next_prayer: {name} · prayer.in {H:MM:SS}` (+ `prayer.tomorrow` when rolled), ticking each second only while the tab is visible; refetch when the date changes.
- "Use my precise location" → `navigator.geolocation.getCurrentPosition` (only on tap; timeout 10 s); success → round, save, refetch; denial/error → keep current place and show the city picker.
- City picker: `<select>` of CITIES (names by language), saves the place.
- Method + Asr school selects (defaults from `prayerParams(world.country)`), saved.
- [ ] **Step 2: Browser check**: Dhaka context shows times matching Aladhan for 23.81, 90.41 / method 1 / school 1; precise-location flow with Playwright geolocation granted (e.g. London) changes times; **Review Focus 4**: block `*.workers.dev`, set browser timezone to `UTC`, deny geolocation → `prayer.place_unknown` with city picker, picking Makkah shows times.
- [ ] **Step 3: Commit** `Prayer Room: prayer times with countdown and place choice`

---

### Task 7: Qibla and Tasbih

**Files:**
- Create: `playground/prayer/qibla.js`, `playground/prayer/tasbih.js` (replace stubs)

**Interfaces:**
- Consumes: `qiblaBearing`, `needleAngle`, `tasbihTap` (prayer-core); the place chosen in Task 6 (read `localStorage['pg-prayer-place']`, else `getPlace()`), listening to a `prayer:place` CustomEvent that `times.js` dispatches on change (add that dispatch in this task).
- Produces: `initQibla(root, world)`, `initTasbih(root, world)`; `localStorage['pg-tasbih']` = `{ count, target, total }`.

- [ ] **Step 1: Qibla**: SVG compass dial (N/E/S/W, degree ticks, a Kaaba marker on the bearing) + text `{bearing}° prayer.qibla_from_north`. "Use compass" button shown when `DeviceOrientationEvent` exists; on tap call `DeviceOrientationEvent.requestPermission?.()` (iOS), then listen to `deviceorientationabsolute` (fallback `deviceorientation`); heading = `e.webkitCompassHeading ?? (360 - e.alpha)`; rotate the dial by `needleAngle`. Unavailable/denied → `prayer.compass_unavailable`, static dial stays (**Review Focus 5**).
- [ ] **Step 2: Tasbih**: large round tap target (min 160 px), count, target select 33/99, total, reset (confirm-free, but needs a second tap within 3 s: "Tap again to reset"); `navigator.vibrate?.(40)` on each completed round; state saved on every tap; works with Space/Enter.
- [ ] **Step 3: Browser check**: London bearing shows 119°; desktop shows static dial + unavailable note; 33 taps → round completes, count continues to 34; reload keeps count; reset needs two taps.
- [ ] **Step 4: Commit** `Prayer Room: Qibla compass and tasbih`

---

### Task 8: Privacy, docs, final checks, go live

**Files:**
- Modify: `playground/privacy.html` (en + bn), `README.md`

- [ ] **Step 1: Privacy** — new section "Prayer Room" (both languages): Quran text from AlQuran Cloud and audio from islamic.network are loaded by your browser (they see your IP, as any website would); prayer times from Aladhan with coordinates rounded to ~1 km; precise location only after you tap, rounded, saved only in your browser if you choose it; tasbih count, chosen surah/reciter/place stay in your browser. Credits: reciters, translators, AlQuran Cloud / Tanzil, Aladhan.
- [ ] **Step 2: README** — Prayer Room section: files, APIs, the three reciters, how to add a reciter (must return 200 at the audio URL).
- [ ] **Step 3: Full check** — suite green; 360 + 1280 in all four phases; both languages; reduced motion; no console errors; CSP clean (watch for `media-src`/`connect-src` violations); Prayer Room has no autoplay, no animation, no weather.
- [ ] **Step 4: Commit** `Playground stage 2: the Prayer Room`
- [ ] **Step 5: Go live** — ask the owner, then fast-forward `main`, push, and check `/playground/prayer/` on Netlify (200, player works, times load). The Playground stays hidden until the owner says launch.
