# Playground: "The House" (design)

Date: 2026-12-13 · Site: https://istech.netlify.app/ (repo `Istiaq66/ISTECH`, Netlify, plain HTML/CSS/JS, no build step)

## 1. Intent and why

IS-TECH's site is a studio brochure people read once. The owner wants a place
people **come back to and spend time in**: hang out, chat, read, play small
games, and pray. It also shows what the studio can build. Inspiration:
Plainworld's games and "Hangout" cafe (`dastranger06.github.io/plainworld/`).
We take the idea of a cosy shared space, not its design, art or code.

## 2. Goals, non-goals, anti-goals

**Goals**
- A **Playground** reachable from the main site nav: one cosy building ("the
  House"), cut open like a dollhouse, each room lit. Tap a room to walk in.
- Rooms: **Prayer Room** (top floor), **Coffee Room**, **Reading Bar**,
  **Arcade**, plus the House view itself as the lobby.
- **Everything follows the visitor's location**: language, season, day/night,
  live weather.
- Works well on phones first; fast; calm.

**Non-goals (for now)**
- Accounts / sign-in (can be added later for bans that stick).
- Saving chat history, profiles, friends lists, DMs.
- Monetisation inside the Playground (no ads, no purchases).
- Native app versions.

**Anti-goals (failure even if it "works")**
- Strangers posting abuse, slurs or spam under the IS-TECH name.
- The Prayer Room feeling like the rest of the Playground: no music, games,
  pop-ups, chat or flashing there, ever.
- Asking for location permission on arrival or storing where people are.
- Heavy pages that make the business site feel slow.
- Recreating Plainworld's (or any existing game's) specific look or games.

## 3. Constraints

- Static site on Netlify; Netlify publishes the **repo root**, so anything
  committed is public unless blocked (see §9).
- Live features need a server Netlify can't provide → **Cloudflare Worker**
  (chosen, §4). Free plan: 100k requests/day; Durable Objects (SQLite-backed
  only) 100k requests/day, incoming WebSocket messages count 20:1; use the
  **WebSocket Hibernation API**; 10 ms CPU per invocation.
- Third-party terms (checked 2026-12-13):
  - **MET Norway Locationforecast**: CC BY 4.0 / NLOD; credit "MET Norway";
    identifying `User-Agent` required (403 without); coordinates ≤4 decimals;
    don't repeat identical requests more often than the `Expires` header /
    every 30 min (Nordic) or 3 h (elsewhere); browsers must go through a
    proxy → our Worker. **Open-Meteo is not used** (free tier is
    non-commercial only).
  - **AlQuran Cloud** (`api.alquran.cloud`, audio `cdn.islamic.network`): free,
    no key, CORS `*`. Quran text may be used and shown freely (keep exact,
    credit source). **Translations and recitations stay the copyright of
    their translators/reciters**: credit by name; for commercial products
    reciters may ask for removal. The Playground is free and ad-free; if a
    reciter or translator asks, remove them. Cache audio where possible.
  - **Project Gutenberg**: no automated downloading from gutenberg.org.
    Texts not restricted by US copyright are free to use **once the PG
    license and every "Project Gutenberg" reference are stripped**. Pick books
    also out of copyright in Bangladesh (author dead 60+ years).
  - **Turnstile**: free, unlimited challenges, Cloudflare branding stays.
- Existing site: home `index.html` has a CSP `<meta>`; Netlify `_headers` sets
  `X-Frame-Options: DENY`, HSTS etc. Google Tag Manager `GTM-MQBW2Q3X` is on
  all pages. Brand: navy `#0a1f44`, blue `#1e9be6`, sky `#5bc0f0`, Inter.
  `/hex-stack-sort/`, `/last-seven-minutes/` and `/app-ads.txt` must keep
  working untouched.

## 4. Approaches (backend for live features + location)

| | Cloudflare Worker + Durable Objects | Firebase (RTDB + Functions) | Supabase Realtime |
|---|---|---|---|
| Live chat | WebSockets, one Durable Object per room | Realtime DB listeners | Broadcast + Presence |
| Guardrails on server | All, in one place | Rules for length/rate; word filter & reports need Cloud Functions → Blaze plan (card on file) | Edge Functions |
| Location | `request.cf` gives city, lat/lon, timezone, country on every request, free | Needs a second service | Needs a second service |
| Downsides | New account/dashboard for the owner | Billing account; split across services | Free projects pause after a week idle |

**Picked: Cloudflare Worker.** One free service does chat *and* location,
every guardrail runs server-side where it can't be bypassed, Turnstile is the
same vendor, it never sleeps. Decided by the owner.

## 5. What was decided

### By the owner
- Lobby style **A · "The House"**: cosy building cut open like a dollhouse;
  Prayer Room on top; tap a room to walk in.
- Rooms: Coffee Room with **typed chat**; Reading Bar ("a bar where they can
  read books from the shelf, animations and lights"); Prayer Room that is
  **private and quiet** with a **jainamaz** and **surah playback**; mini games.
- **Everything follows location**: language, season, day/night (and weather).
- Chat guardrails instead of sign-in (nickname + checks).
- Kicks are enforced across all rooms by keeping a scrambled code for 15
  minutes, rather than storing nothing (§7.4).
- Backend: Cloudflare Worker. Build order: left to Claude.

### Calls made by Claude (owner may override)
- Coffee rooms: **General**, **Bangla Adda**, **Dev Talk**.
- Reading Bar and Prayer Room are **private** (no presence, no server state).
- Drinks are coffee/tea/juice only (fits beside the Prayer Room).
- Arcade games: **Bug Squash**, **Memory Match**, **Hex Mini** (taste of
  Hex Stack Sort + Play link); **tic-tac-toe challenge** inside Coffee Room.
- Best scores stored only in the visitor's browser.
- Live weather from MET Norway via the Worker.
- Six Bangla seasons for Bangladesh visitors; four seasons elsewhere.
- Build in five stages (§10), each live before the next.

## 6. Architecture

### 6.1 Pages (static, on Netlify)

```
/playground/              The House (lobby)
/playground/prayer/       Prayer Room
/playground/reading/      Reading Bar   (+ /playground/reading/books/<slug>/…)
/playground/arcade/       Arcade        (+ one page or module per game)
/playground/coffee/       Coffee Room   (?room=general|adda|dev)
/playground/privacy.html  Playground privacy note
/playground/assets/       shared playground.css, world.js, i18n/en.json, i18n/bn.json, art
```
Every room is its own URL (deep-linkable, back button works). The House links
to each room; each room has a "back to the House" control. Plain ES modules,
no bundler. The main site nav and footer get a **Playground** link.

### 6.2 Worker (`worker/` in this repo, deployed with `wrangler`)

- `GET /context` → `{ country, city, lat, lon, timezone, weather }`.
  `lat/lon` from `request.cf`, rounded to 2 decimals before use or return.
  `weather` = `{ condition: clear|cloudy|rain|thunder|snow|fog, detail, intensity,
  tempC, symbol, windMs, windFrom, cloud, precipMm }` (`detail`: clear, fair,
  partly, cloudy, fog, drizzle, rain, showers, sleet, snow, thunder; `intensity`:
  light|moderate|heavy) for the hour we are in. The Worker caches twelve hours of
  the forecast and picks the current hour on each request.
  from MET Norway `locationforecast/2.0/compact`, fetched with
  `User-Agent: istech-playground/1.0 https://istech.netlify.app` and cached
  in the Cache API per 0.1° grid cell, honouring `Expires`. Response cached
  per visitor for 10 min.
- `GET /coffee/:room` (WebSocket upgrade) → Durable Object `CoffeeRoom`, one
  per room id. Requires a valid Turnstile token (verified server-side with
  `TURNSTILE_SECRET`) and an allowed `Origin`.
- CORS / `Origin` allow-list: `https://istech.netlify.app`, Netlify deploy
  previews for this site, `http://localhost:*` in dev.
- Durable storage holds only the `Moderation` object's kick/report rows
  (salted IP hash, 15-minute lifetime; see §7.4 and §8). Nothing else about a
  visitor is written.

### 6.3 The living world (shared by every page)

On load, `world.js`:
1. Reads saved language choice (localStorage) if any.
2. Calls `/context` (timeout 2.5 s). **Fallback if it fails**: timezone from
   `Intl.DateTimeFormat().resolvedOptions().timeZone`, country guessed from
   it (`Asia/Dhaka` → BD), hemisphere from timezone, no weather (clear).
3. Derives and exposes `{ lang, season, phase, weather }`, re-checking
   `phase` every minute and `weather` every 10 min (owner, 2026-12-14: the
   weather should keep changing on screen).

- **Language**: saved choice → else `bn` if country is BD or
  `navigator.language` starts with `bn` → else `en`. EN / বাংলা toggle always
  visible; choice saved. All UI strings in `i18n/{en,bn}.json`; Bangla font
  Hind Siliguri or Noto Sans Bengali (Google Fonts). Chat text untouched.
- **Day/night phase**: sunrise/sunset computed locally from lat/lon/date
  (NOAA solar algorithm, small function, no library) → `dawn` (±40 min of
  sunrise), `day`, `dusk` (±40 min of sunset), `night`. Sky colours, window
  glow and stars follow it.
- **Season**
  - Country **BD** → ষড়ঋতু using the revised Bangla calendar dates:
    Grishmo (গ্রীষ্ম) Apr 14–Jun 14 · Borsha (বর্ষা) Jun 15–Aug 15 · Shorot
    (শরৎ) Aug 16–Oct 15 · Hemonto (হেমন্ত) Oct 16–Dec 15 · Sheet (শীত)
    Dec 16–Feb 13 · Boshonto (বসন্ত) Feb 14–Apr 13.
  - Elsewhere → meteorological seasons by hemisphere (N: Dec–Feb winter…;
    S flipped).
  - A sign by the House door names it in the current language, e.g.
    "শীত · Winter".
- **Visual mapping** (House exterior; rooms get a lighter touch):
  rain → streaks on glass + rain sound only if the visitor turned sound on;
  thunder → occasional flash (never with reduced motion); snow → flakes;
  fog/Sheet → mist and warmer windows; Shorot → kash flowers swaying;
  Boshonto/spring → blossoms; Grishmo/summer → light heat haze;
  autumn → falling leaves.
- **Rendering**: the House is layered inline **SVG + CSS animation**
  (original art). Canvas only where needed (games, Coffee Room figures).
  `prefers-reduced-motion` → static scene, no particles. Animations pause when
  the tab is hidden.

## 7. Rooms

### 7.1 Prayer Room (private, quiet)
- Centre: an original illustrated **jainamaz**, soft lamp light; scene follows
  day/night and (owner, 2026-12-14) shows the live weather softly behind the
  window lattice: no lightning, no flashing; **no music, nothing autoplays**.
- **Surah player**: list of 114 surahs (names in Arabic/English/Bangla,
  bundled JSON). Reciter choice from AlQuran Cloud audio editions (start with
  `ar.alafasy`, `ar.husary`; builder confirms more exist). Play/pause,
  next/previous ayah, repeat surah. Plays **ayah by ayah**
  (`cdn.islamic.network/quran/audio/128/{edition}/{globalAyah}.mp3`) so the
  current ayah is highlighted.
- **Text**: Arabic `quran-uthmani` plus translation, `en.sahih` (English) or
  `bn.bengali` (Muhiuddin Khan) by current language; `bn.hoque` as an option.
  Fetched from `api.alquran.cloud` per surah, cached in the browser.
  Credits shown: reciter, translator, AlQuran Cloud / Tanzil.
- **Prayer times**: today's five times + countdown to the next. From the
  Aladhan API (as in Subh Warrior) using `/context` coordinates by default;
  a **"Use my precise location"** button asks for browser geolocation only
  on tap; or pick a city. Calculation method defaults by country (BD →
  University of Islamic Sciences, Karachi; Asr Hanafi), changeable.
- **Qibla**: bearing to the Kaaba (21.4225, 39.8262) computed locally. On
  phones with orientation sensors, a live compass after a tap (iOS needs
  the permission prompt then); otherwise an arrow relative to north.
- **Tasbih**: big tap target, counter, target 33/99 with gentle vibration
  where supported, saved locally, reset.
- No chat, no presence, no analytics events beyond the existing page tag.

### 7.2 Reading Bar (private)
- Warm lamps, bookshelf wall, window showing the live weather/day phase;
  lamp switch changes light warmth.
- About **12 books**, saved into the repo as cleaned HTML split by chapter
  (PG license and all PG references removed): family-friendly, pre-1930,
  out of copyright in the US and Bangladesh, including at least one Tagore
  work (e.g. *Gitanjali*, 1912) and Bangla titles if any qualify.
- Tap a spine → book slides out and opens with a CSS 3D page-turn. Reader:
  font size, light/sepia/dark, remembers last page per book (localStorage).
- Drinks menu is decoration only (coffee/tea/juice).

### 7.3 Arcade
- Original games, 1–3 minutes each, touch-first, best score in localStorage:
  - **Bug Squash**: bugs crawl over a code editor; tap them before the timer
    ends; faster each wave.
  - **Memory Match**: 16 cards with tech icons; time and moves. *(Claude's
    call, 2026-12-14: original drawn icons (phone, code, bug, cloud,
    database, branch, rocket, gear) rather than brand logos, which come
    with trademark rules.)*
  - **Hex Mini**: one small board of hex-tile stacking as a taste of Hex
    Stack Sort; ends with "Get the full game" → Play link. Must be a
    simplified demo, not the full game. *(2026-12-14: the game is not on the
    Play Store yet, so the link goes to https://hex-stack-sort.web.app/;
    level: radius-2 board, 5 colours, clear 60 tiles.)*
- Arcade-machine cabinets in the room; tap one to play.
- *(Owner, 2026-12-14: the first three games were not engaging enough. Added
  four: **Firewall** (brick breaker), **Rickshaw Rush**, **Carrom** against the
  computer, and **Kite Fight** in the live wind; the three first games stay. The
  room became interactive: tickets from every round, a prize counter and claw
  machine, an LED scoreboard with a daily challenge, a token machine, and
  tappable jukebox, cat, neon sign, light switch and posters. Optional synthesised
  sound, off by default. Plan:
  `docs/superpowers/plans/2026-12-14-playground-stage4b-arcade-plus.md`.)*

### 7.4 Coffee Room (live, shared)
- Three rooms: **General**, **Bangla Adda**, **Dev Talk**; up to 30 people
  each (full → offer another room).
- Join: pick a nickname (2–20 chars, filtered) and a colour; invisible
  Turnstile check; short house rules shown once ("13+, be kind, no links").
- People appear as small figures at café tables; chat panel beside/under the
  scene; reactions; **send a coffee** to someone (animated cup);
  **tic-tac-toe**: challenge someone → they accept → small shared board.
- **Guardrails (all enforced in the Durable Object)**:
  1. Turnstile token required to open the socket.
  2. Messages ≤200 chars; no URLs/domains/`www`, emails or phone numbers.
  3. Rate: 1 message / 2 s and 20 / min per connection; joins limited per
     IP; duplicate-message block.
  4. Word filter for English, Bangla and Banglish (server-side list,
     normalised for spacing/leet/diacritics); nickname uses the same filter.
  5. Report: 3 distinct reporters → message hidden for everyone and sender
     kicked for 15 min. Mute is per-viewer, client-side.
     **Kicks survive hibernation and cover all rooms (owner's decision):**
     a single shared Durable Object `Moderation` stores, in its SQLite
     storage, the salted IP hash of each kicked sender and per-message report
     tallies, each row deleted by an alarm after **15 minutes**. Every
     `CoffeeRoom` checks it on join and on each report. The salt is a Worker
     secret, so stored hashes can't be turned back into IPs. Nothing else
     about a visitor is stored.
  6. Messages are never saved: the last 50 are held in memory only and are
     gone when the room empties or the object hibernates.
  7. **Off switch**: Worker variable `CHAT_ENABLED=false` → chat input
     disabled with a notice; presence, reactions, coffee and games keep
     working.
- An AI moderation check is **not** in scope; revisit only if the simple
  checks fail in practice.

## 8. Privacy

- Location: city-level from Cloudflare per request, coordinates rounded to
  2 decimals, used to answer and never stored. Precise GPS only in the
  Prayer Room, only after a tap, used in the browser for prayer
  times/Qibla, sent only to the Aladhan API.
- Chat messages: never stored. Rate limits use in-memory salted IP hashes.
  To enforce kicks and count reports, a scrambled (salted, one-way) code
  derived from the connection is kept for up to **15 minutes**, then deleted
  automatically. The privacy page says exactly this.
- New `/playground/privacy.html` covering the above, Turnstile (Cloudflare),
  MET Norway, AlQuran Cloud/Aladhan, the existing Google Tag Manager tag, and
  localStorage use. Linked from every Playground page footer.

## 9. Security and hosting details

- Each Playground page gets its own CSP `<meta>`: `script-src 'self'
  https://*.googletagmanager.com https://challenges.cloudflare.com`;
  `connect-src 'self'` + Worker origin (`https://` and `wss://`) +
  `https://api.alquran.cloud https://api.aladhan.com` + GA domains;
  `media-src https://cdn.islamic.network`; `frame-src
  https://challenges.cloudflare.com` (Turnstile); fonts as the home page.
- Chat text is rendered with `textContent` only, never as HTML.
- Netlify serves the whole repo: add `_redirects` rules so `/worker/*` and
  `/docs/*` return 404.
- Secrets (`TURNSTILE_SECRET`, `IP_HASH_SALT`) only in Cloudflare; never in
  the repo.
- The existing `_headers` (frame blocking, HSTS…) applies, with one change
  *(Claude's call)*: the site-wide `Permissions-Policy` becomes
  `geolocation=(self)` instead of `geolocation=()`, so the Prayer Room's
  "Use my precise location" button works. Netlify merges matching rules, so
  this is changed in the `/*` rule, not added per path. Camera, microphone
  and interest-cohort stay blocked. Only Playground code calls geolocation,
  and only after a tap.

## 10. Build stages (each shipped and live before the next)

1. **House + living world + Worker `/context`**: lobby art, nav/footer link,
   language toggle and i18n, season/phase/weather, fallback path, privacy
   page, `_redirects`. Rooms shown as "opening soon".
2. **Prayer Room**.
3. **Reading Bar** (books cleaned and committed).
4. **Arcade**: Bug Squash, Memory Match, Hex Mini.
5. **Coffee Room**: `CoffeeRoom` + `Moderation` Durable Objects, Turnstile,
   guardrails, reactions, coffee, tic-tac-toe, off switch; privacy page
   updated for the 15-minute kick code.

Done for a stage = live on istech.netlify.app, works at 360 px and desktop,
light/dark not required inside the House (it has its own scene colours),
no console errors, CSP clean, reduced-motion path checked, both languages.

## 11. Owner setup needed

- A free **Cloudflare account** (the owner has one).
- *(Claude's call)* **Deploy by hand**: the owner runs `npx wrangler login`
  once and `npx wrangler deploy` from `worker/` at the end of each stage that
  changes the Worker, with the builder guiding. No CI job for now.
- The Worker is named `istech-playground` and lives at
  `https://istech-playground.<account-subdomain>.workers.dev` (the subdomain
  is shown after login). The builder writes that exact `https://` and
  `wss://` origin into each Playground page's CSP and `world.js` config
  (one constant). Local dev uses `wrangler dev` on `http://localhost:8787`.
- Stage 5: create a Turnstile widget for `istech.netlify.app`; put its
  secret in the Worker with `wrangler secret put TURNSTILE_SECRET`.

## 12. Left to the builder

Art details and animation timing; exact file layout inside `/playground/`;
game balancing; word-list source (license-compatible) and normalisation;
which extra reciters; final book list within the rules above; how the House
adapts at very narrow widths; caching details.
