# Plan: Playground stage 1, "The House" + living world

Spec: `docs/superpowers/specs/2026-12-13-playground-house-design.md` (§6, §8, §9, §10 stage 1, §11).
Branch: `feature/playground`. Merge to `main` (= live on Netlify) only after Task 9 passes.

**Goal:** `/playground/` shows the House (dollhouse building, rooms marked
"opening soon"), in English or Bangla, with sky, season and weather that
follow the visitor's location, backed by a Cloudflare Worker `GET /context`.
Main site links to it. No room pages yet.

**Tooling:** Node 26 (`node --test`, native ES modules, no npm deps for site
code). Worker uses `npx wrangler` (owner already logged in). Local site:
`python -m http.server 8765`. Browser checks: Playwright MCP.

## File map

```
playground/
  index.html                 House page (CSP meta, GTM tag, markup)
  privacy.html               Playground privacy note
  assets/
    config.js                WORKER_ORIGIN by hostname
    world-core.js            PURE logic: season, sun phase, language, fallbacks, weather mapping
    world.js                 Browser glue: /context fetch, fallback, apply to <html>, timers, toggle
    i18n.js                  Loads i18n/{lang}.json, fills [data-i18n] elements
    i18n/en.json, i18n/bn.json
    house.css                House scene, sky/season/weather layers, reduced motion
    house.js                 Room taps ("opening soon" toast), keyboard
tests/
  world-core.test.js         node --test
worker/
  wrangler.toml
  src/index.js               fetch handler: CORS, /context
  src/lib.js                 PURE: origin check, rounding, MET symbol → condition, context shaping
  test/lib.test.js           node --test
_redirects                   hide /docs/* and /worker/* and /tests/*
404.html                     small branded not-found page
_headers                     geolocation=(self)
index.html                   nav + footer "Playground" link
sitemap.xml                  add /playground/
```

---

## Task 1: Pure world logic (TDD)

**Files:** `tests/world-core.test.js`, `playground/assets/world-core.js`

1. Write failing tests first (`node --test tests/`):
   - `bdRitu(month, day)`: Apr 14 → `grishmo`, Jun 14 → `grishmo`, Jun 15 → `borsha`,
     Aug 16 → `shorot`, Oct 16 → `hemonto`, Dec 16 → `sheet`, Jan 1 → `sheet`,
     Feb 13 → `sheet`, Feb 14 → `boshonto`, Apr 13 → `boshonto`.
   - `season({country, lat, month, day})`: BD → ritu ids; north (lat ≥ 0)
     Jan → `winter`, Apr → `spring`, Jul → `summer`, Oct → `autumn`; south
     (lat < 0) Jan → `summer`, Jul → `winter`. Unknown lat → north.
   - `sunTimes(dateUTC, lat, lon)`: Dhaka (23.81, 90.41) on 2026-06-21 →
     sunrise 23:10–23:14 UTC previous day / i.e. 05:10–05:14 local (+6),
     sunset 18:47–18:52 local; London (51.5, -0.13) 2026-12-21 sunrise
     08:02–08:07 local; Tromsø (69.65, 18.96) 2026-12-21 → `{ polar: 'night' }`;
     2026-06-21 → `{ polar: 'day' }`.
   - `phase(now, times)`: within ±40 min of sunrise → `dawn`; of sunset → `dusk`;
     between → `day`; else `night`; polar passes through.
   - `phaseFromClock(localHour, localMinute)` fallback: 05:30–06:29 dawn,
     06:30–17:29 day, 17:30–18:29 dusk, else night.
   - `pickLang({saved, country, navLang})`: saved wins (`en`/`bn` only); BD → bn;
     navLang `bn-BD` → bn; else en.
   - `tzFallback(tz)`: `Asia/Dhaka` → `{country:'BD', lat:23.8, lon:90.4}`;
     `Australia/Sydney` → `{country:null, lat:-33.9, lon:151.2}`; unknown →
     `{country:null, lat:null, lon:null}`. Keep a small table (≈20 big
     zones incl. Asia/Kolkata, Asia/Karachi, Asia/Dubai, Asia/Riyadh,
     Europe/London, America/New_York, America/Los_Angeles,
     America/Sao_Paulo, Africa/Johannesburg, Australia/Sydney,
     Pacific/Auckland, Asia/Tokyo, Asia/Singapore, Asia/Kuala_Lumpur).
2. Implement. Sun times: NOAA "general solar position" approximation:
   ```js
   const rad = Math.PI / 180;
   export function sunTimes(date, lat, lon) {
     const start = Date.UTC(date.getUTCFullYear(), 0, 1);
     const n = Math.floor((date - start) / 864e5) + 1;
     const g = (2 * Math.PI / 365) * (n - 1);
     const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g)
       - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
     const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g)
       - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g)
       - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
     const cosH = Math.cos(90.833 * rad) / (Math.cos(lat * rad) * Math.cos(decl))
       - Math.tan(lat * rad) * Math.tan(decl);
     if (cosH > 1) return { polar: 'night' };
     if (cosH < -1) return { polar: 'day' };
     const h = Math.acos(cosH) / rad;
     const day0 = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
     return {
       sunrise: new Date(day0 + (720 - 4 * (lon + h) - eq) * 6e4),
       sunset: new Date(day0 + (720 - 4 * (lon - h) - eq) * 6e4),
     };
   }
   ```
   Note: for far-east longitudes sunrise UTC can fall on the previous UTC
   day; tests compare local clock times (`toLocaleTimeString` with the
   zone, or offset arithmetic), and `phase()` must call `sunTimes` with the
   visitor's **local** date at UTC midnight and also check yesterday/today
   windows if needed. Keep the module free of DOM access.
3. `node --test tests/` green. Commit: `Playground: pure world logic with tests`.

## Task 2: Worker `/context` (TDD for lib)

**Files:** `worker/wrangler.toml`, `worker/src/lib.js`, `worker/src/index.js`, `worker/test/lib.test.js`

1. Tests (`node --test worker/test/`):
   - `isAllowedOrigin`: `https://istech.netlify.app` ✓;
     `https://feature-playground--istech.netlify.app` ✓;
     `https://deploy-preview-12--istech.netlify.app` ✓;
     `http://localhost:8765` ✓, `http://127.0.0.1:8765` ✓;
     `https://evil.com` ✗, `https://istech.netlify.app.evil.com` ✗, `null` ✗.
     Regex: `^https://([a-z0-9-]+--)?istech\.netlify\.app$` or
     `^http://(localhost|127\.0\.0\.1)(:\d+)?$`.
   - `round(v, d)`: `"23.81234"` → 23.81 (2 dp); null → null.
   - `metCondition(symbol)`: `clearsky_day`→clear, `fair_night`→clear,
     `partlycloudy_day`→cloudy, `cloudy`→cloudy, `fog`→fog,
     `lightrain`→rain, `heavyrainshowers_day`→rain, `sleet`→rain,
     `rainandthunder`→thunder, `lightssleetshowersandthunder_day`→thunder,
     `snow`→snow, `heavysnowshowers_night`→snow, unknown→clear.
     Order: thunder > snow > rain/sleet > fog > cloudy > clear.
   - `shapeContext(cf, weather)`: picks `country, city, timezone`, rounds
     lat/lon to 2 dp, passes `weather` or null; never includes IP or
     anything else from `cf`.
2. `src/index.js`:
   - `OPTIONS` → 204 with CORS headers if origin allowed, else 403.
   - `GET /context` → JSON from `shapeContext(request.cf, weather)`;
     `Access-Control-Allow-Origin: <origin>` only if allowed (else no CORS
     header), `Vary: Origin`, `Cache-Control: private, max-age=600`.
   - Weather: if lat/lon present, grid = round to 1 dp; cache key
     `https://met.cache/${lat}/${lon}`; `caches.default.match`; on miss fetch
     `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=…&lon=…`
     with `User-Agent: istech-playground/1.0 https://istech.netlify.app`;
     take `properties.timeseries[0]`: `data.next_1_hours.summary.symbol_code`
     (fallback `next_6_hours`), `data.instant.details.air_temperature`;
     store `{condition, tempC, symbol}` in cache with
     `Cache-Control: s-maxage=<seconds until Expires, min 1800>`.
     Any MET failure → `weather: null` (never fail the whole response).
     Timeout MET fetch at 2 s (`AbortSignal.timeout(2000)`).
   - Any other path → 404.
3. `wrangler.toml`:
   ```toml
   name = "istech-playground"
   main = "src/index.js"
   compatibility_date = "2026-12-01"
   workers_dev = true
   ```
4. `cd worker && npx wrangler dev` → `curl -H "Origin: http://localhost:8765" http://localhost:8787/context`
   returns JSON (in dev `cf` geo may be stubbed; check shape). Commit:
   `Playground: Cloudflare Worker /context with weather`.

## Task 3: i18n

**Files:** `playground/assets/i18n/en.json`, `bn.json`, `i18n.js`

- Keys (both files, same set): `title`, `tagline`, `back_to_site`,
  `lang_toggle_label`, `room.prayer`, `room.coffee`, `room.reading`,
  `room.arcade`, `room.lobby`, `room.prayer_sub` (quiet), `room.coffee_sub`,
  `room.reading_sub`, `room.arcade_sub`, `opening_soon`, `season.<id>` for
  `grishmo borsha shorot hemonto sheet boshonto spring summer autumn winter`
  (bn values: গ্রীষ্ম বর্ষা শরৎ হেমন্ত শীত বসন্ত বসন্ত গ্রীষ্ম শরৎ শীত; en values:
  "Summer (Grishmo)", "Monsoon (Borsha)", "Early autumn (Shorot)",
  "Late autumn (Hemonto)", "Winter (Sheet)", "Spring (Boshonto)", "Spring"…),
  `weather.<condition>`, `phase.<id>`, `privacy`, `credit_met`
  ("Weather: MET Norway").
- Door sign shows `season.<id>` in current language plus the other
  language's name in smaller text, e.g. "শীত · Winter".
- `i18n.js`: `loadLang(lang)` fetches JSON (cache in a Map), sets
  `document.documentElement.lang`, replaces `textContent` of
  `[data-i18n]` and `aria-label` of `[data-i18n-label]`. Never innerHTML.
- Bangla font: add `Hind Siliguri` 400/600/700 to the Google Fonts link;
  `:lang(bn) body { font-family: "Hind Siliguri", Inter, sans-serif; }`.

## Task 4: `world.js` glue

**Files:** `playground/assets/config.js`, `playground/assets/world.js`

- `config.js`: `export const WORKER_ORIGIN = location.hostname === 'localhost' || location.hostname === '127.0.0.1' ? 'http://localhost:8787' : '__SET_AFTER_DEPLOY__';`
  (Task 8 replaces the placeholder with the real workers.dev origin.)
- `world.js` `initWorld()`:
  1. `saved = localStorage['pg-lang']` (try/catch).
  2. `fetch(WORKER_ORIGIN + '/context', { signal: AbortSignal.timeout(2500) })`;
     on failure use `tzFallback(Intl…timeZone)`.
  3. Compute `lang`, `season`, `phase` (sunTimes when lat/lon known, else
     `phaseFromClock`), `weather` (`ctx.weather?.condition ?? 'clear'`).
  4. Apply: `<html data-phase data-season data-weather lang>`; dispatch
     `world:change` event with the state.
  5. Timers: phase every 60 s; refetch `/context` every 30 min; pause when
     `document.hidden`.
  6. Lang toggle button: switches `en`/`bn`, saves `pg-lang`, calls `loadLang`.
- Treat everything from `/context` as untrusted text (only used via
  `textContent`/attributes from fixed enums; unknown values → defaults).

## Task 5: House page and art

**Files:** `playground/index.html`, `playground/assets/house.css`, `playground/assets/house.js`

- `index.html` head: GTM snippet copied from `/index.html` (lines 5–11,
  before the CSP), then CSP meta:
  `default-src 'self'; script-src 'self' https://*.googletagmanager.com;
  style-src 'self' 'unsafe-inline' https://fonts.googleapis.com;
  font-src https://fonts.gstatic.com; img-src 'self' data:
  https://*.google-analytics.com https://*.googletagmanager.com;
  connect-src 'self' <WORKER_ORIGIN> http://localhost:8787
  https://*.google-analytics.com https://*.analytics.google.com
  https://*.googletagmanager.com; object-src 'none'; base-uri 'self';
  form-action 'self'` (drop the localhost entry when filling the real
  origin in Task 8). Title, description, canonical
  `https://istech.netlify.app/playground/`, OG tags reuse `/assets/og-image.png`.
- Layout (original art, HTML + CSS grid, inline SVG details, no images
  required): full-viewport scene. Layers back→front: sky (gradient by
  `data-phase`), stars + moon (night) / sun (day) / warm horizon (dawn,
  dusk), weather layer (CSS particles by `data-weather`), the House,
  ground with season decorations (`data-season`), UI bar.
- The House: roof with neon sign "IS-TECH HOUSE"; floors:
  top = Prayer Room (full width, calm green/cream, jainamaz silhouette,
  no effects inside); middle = Coffee Room | Reading Bar (bookshelf
  stripes); ground = Arcade (neon cabinet glow) | Lobby with door and
  the **season sign**. Windows glow brighter at dusk/night; lights on in
  rooms at night, softer by day.
- Each room is a `<button>` (or `<a>` once rooms exist) with
  `data-i18n` name + sub-label; stage 1: tap/Enter shows an
  `aria-live` toast "{room} · opening soon" for 2.5 s.
- Top bar: back link "← IS-TECH" (to `../`), title, EN/বাংলা toggle,
  small credit "Weather: MET Norway" (link `https://www.met.no/`) when
  weather is from MET.
- Effects (CSS only, `pointer-events:none`): rain streaks, thunder flash
  (skip under reduced motion), snow, fog/mist, Shorot kash flowers sway,
  Boshonto/spring blossoms, autumn leaves, Grishmo/summer haze.
  ≤ 40 particles; `animation-play-state: paused` when
  `html.is-hidden` (set from `visibilitychange`).
- `@media (prefers-reduced-motion: reduce)`: no particle animation, no
  flash; static decorations remain.
- Responsive: building scales to fit 360 px width without horizontal
  scroll; on wide screens it's centred with sky filling the sides.

## Task 6: Site integration and hosting files

**Files:** `index.html`, `_headers`, `_redirects`, `404.html`, `sitemap.xml`

- `index.html`: add `<a href="playground/">Playground</a>` to the main nav
  (after Products) and to the footer nav.
- `_headers`: change `geolocation=()` → `geolocation=(self)` in the `/*`
  rule (spec §9).
- `_redirects`:
  ```
  /docs/*    /404.html  404!
  /worker/*  /404.html  404!
  /tests/*   /404.html  404!
  ```
- `404.html`: small branded page using `assets/style.css`, links home and
  to the Playground.
- `sitemap.xml`: add `https://istech.netlify.app/playground/` (priority 0.6).

## Task 7: Privacy page

**File:** `playground/privacy.html` (+ link in House top bar/footer)

Plain-language sections (en; bn version on the same page under a
"বাংলা" heading): what location is used (city-level from Cloudflare,
coordinates rounded, used to answer, not stored), weather from MET Norway,
language choice and scores kept in your browser (localStorage), the
existing Google Analytics tag, no chat yet (a note that the Coffee Room
section will be added before it opens), contact email. Effective date.

## Task 8: Deploy the Worker (owner + builder)

1. Owner: `cd worker && npx wrangler deploy` → note the printed URL
   `https://istech-playground.<sub>.workers.dev`.
2. Builder: put that origin in `config.js` and the House CSP
   (`connect-src`), remove the dev localhost CSP entry from the production
   string only if `config.js` no longer needs it in prod.
3. `curl -s -H "Origin: https://istech.netlify.app" <origin>/context` →
   JSON with real city/country/timezone and weather (or `weather:null`);
   `curl -s -H "Origin: https://evil.com" -I <origin>/context` → no
   `Access-Control-Allow-Origin`.

## Task 9: Verify, then go live

Local (`python -m http.server 8765` + `wrangler dev` or deployed Worker):
- `node --test tests/ worker/test/` green.
- Playwright at 360×800 and 1280×900: no horizontal scroll; no console
  errors; no CSP violations; every room button announces "opening soon";
  EN↔বাংলা toggle swaps all labels and persists on reload.
- Force states via `document.documentElement.dataset` to eyeball each
  phase (dawn/day/dusk/night), each season (all 10 ids) and each weather
  (6 conditions) — screenshots, nothing broken or unreadable.
- Block the Worker (offline) → page still renders from the timezone
  fallback within 3 s.
- `prefers-reduced-motion` emulated → no moving particles.
- Main site nav/footer link works; `/hex-stack-sort/`, `/last-seven-minutes/`,
  `/app-ads.txt` unchanged.

Go live: merge `feature/playground` → `main`, push. On Netlify verify
`/playground/` 200, `/docs/…`, `/worker/…` 404, response headers include
`geolocation=(self)`, live `/context` call succeeds from the page.
Update README (Playground section, Worker deploy steps). Commit:
`Playground stage 1: the House`.
