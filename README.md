# IS-TECH website

Static site (plain HTML/CSS/JS, no build step) on Netlify at
**https://istech.netlify.app/**. Netlify deploys every push to `main`.
Netlify settings: base directory, build command and publish directory all
empty (the repo root is the site).

| Path | Purpose |
|---|---|
| `/` | IS-TECH business site: services, process, tech stack, products, contact |
| `/playground/` | The Playground ("The House"): see below |
| `/hex-stack-sort/*`, `/last-seven-minutes/*` | 301 redirects (in `_redirects`) to each game's own site: https://hex-stack-sort.web.app/ and https://last-seven-minutes.web.app/ |
| `/app-ads.txt` | AdMob authorized sellers. Must stay at the domain root. |
| `/sitemap.xml`, `/robots.txt` | Submit the sitemap in Google Search Console. |
| `_headers` | Netlify security headers (frame blocking, HSTS, etc.) |
| `_redirects` | Game redirects; `/docs/*`, `/worker/*`, `/tests/*` return `404.html` |

Each page's Content-Security-Policy is a `<meta>` tag in that page.
It allows Google Tag Manager / Analytics; add any new third-party script
domain there too, or the browser blocks it.

Use relative links (`./`, `../`) inside the site so pages also work when
opened from another host.

## Playground

`playground/` is a small house (Prayer Room, Coffee Room, Reading Bar,
Arcade, Lobby) whose sky, season, weather and language follow the
visitor. The Prayer Room, Reading Bar and Arcade are open; the Coffee Room
opens in a later stage.

**Part of the site:** "Playground" is in the home page's main menu and
footer, and the Playground pages are in `sitemap.xml`. Every Playground page
carries the IS-TECH header and footer (`playground/assets/site-bar.css`,
`site-bar.js`) in the site's dark-mode colours, so it reads as IS-TECH after
dark; each room keeps its own mood inside that frame. Rooms not open yet say
"Opening soon".

- `playground/assets/world-core.js`: pure logic (season, sunrise/sunset,
  language, fallbacks), tested in `tests/`.
- `playground/assets/world.js`: asks the Worker for `/context`, sets
  `<html data-phase data-season data-weather data-wx lang>` and asks again
  every 10 minutes while the page is open. Falls back to the browser's
  time zone if the Worker can't be reached.
- Live weather, animated: `weather-core.js` (pure: how much rain or snow,
  how it leans with the wind, gusts, cloud cover, the tag's words; tested)
  and `weather-fx.js` + `weather.css` (draws it in an SVG group: drifting
  clouds, rain or snow leaning with each gust, showers that come and go,
  mist, lightning). The House sky, the Reading Bar window and the Prayer
  Room window all use it; the Prayer Room never gets lightning. With
  reduced motion it is a still picture. A small tag reads e.g.
  "Dhaka · 27° · Light rain".
- `playground/assets/i18n/{en,bn}.json`: all text. Both files must keep
  the same keys (a test checks this).
- `playground/privacy.html`: update it whenever the Playground starts
  collecting anything new (the Coffee Room chat needs a section first).

### Prayer Room

`playground/prayer/`: a quiet illustrated room with four panels. Nothing
autoplays; no music, games or pop-ups.

- `prayer.js`: tabs, today's Gregorian + Hijri date (no network).
- `quran.js`: surah picker (`surahs.json`, 114 surahs with Bangla names),
  Arabic + translation from [AlQuran Cloud](https://alquran.cloud/api),
  ayah-by-ayah audio from `cdn.islamic.network`.
- `times.js`: prayer times from [Aladhan](https://aladhan.com/prayer-times-api)
  (coordinates rounded to 2 decimals), countdown, city/method/Asr choice.
  Precise location only after a tap.
- `qibla.js`: compass dial; phone compass only after a tap.
- `tasbih.js`: counter saved in `localStorage`.
- `icons.js`: the panel's line icons.
- Pure logic (Qibla bearing, method by country, timings, Bismillah split,
  surah search) is in `playground/assets/prayer-core.js`, tested in `tests/`.

Reciters: Mishary Rashid Alafasy (`ar.alafasy`), Mahmoud Khalil Al-Husary
(`ar.husary`), Mohamed Siddiq El-Minshawi (`ar.minshawi`). To add one, check
that `https://cdn.islamic.network/quran/audio/128/<edition>/1.mp3` returns
200 (some editions, e.g. `ar.abdurrahmaansudais`, return 403), then add it
to `RECITERS` in `prayer-core.js`.

### Reading Bar

`playground/reading/`: a cosy illustrated library with fifteen public-domain
books (fourteen English, one Bangla) in three kinds: Islamic, self-help and
stories, read in a paged book with page turns. A "Recommended" tab lists
books the owner likes that are still under copyright: drawn covers, one
line each, and a link to Open Library. They cannot be read on the site.

- `reading.js`: the room, shelf spines (the whole slot is the tap target),
  filter chips, book list, Recommended list, lamp switch.
- `reader.js`: the book: CSS-column pages, page turns, contents, text size,
  page colour, swipe/arrow keys. Place is saved per book in `localStorage`
  (`pg-book:<id>`) as chapter + fraction, so it survives font and screen
  changes. Settings in `pg-reading`.
- Pure logic (settings, place, next/previous page across chapters) is in
  `playground/assets/reading-core.js`, tested in `tests/`.
- `books/<id>/<n>.html` (one chapter each), `books/<id>/index.json`,
  `books/catalog.json`: generated, do not edit by hand.

**Rebuilding the books:** `node tools/books/build.mjs`. It downloads the
sources once into `tools/books/.cache/` (git-ignored), strips the source
headers and footers, splits chapters and writes `playground/reading/books/`.
Then run the tests.

**Recommended list:** `playground/reading/recommended.json`, generated by
`node tools/books/recommended.mjs` from the `PICKS` list in that file (it
looks each title up on Open Library for the link). Edit `PICKS`, rerun,
run the tests.

**Owner's rule:** no Tagore, and no books whose stories turn on Hindu
religion (a test lists the removed ones).

**Adding a book:** it must be public domain in both the US and Bangladesh
(Bangladesh: the author died more than 60 years ago; US: first published
in 1930 or earlier, as of 2026). Add an entry to
`BOOKS` in `tools/books/books.mjs` (English: a plain-text source and a
chapter-heading pattern; Bangla: Bengali Wikisource page titles), a
`cat` (`islamic`, `self-help` or `stories`) and a `short` spine name, rebuild,
update the expected counts in `tests/books.test.js`, and run the tests. No
file under `playground/reading/` may mention the source site's name (a test
checks this).

### Arcade

`playground/arcade/`: a neon arcade room with seven short original games, opened
from cabinets in the picture or the list under it. The room is a wide picture that
pans sideways on phones (arrow buttons or a swipe):

- **Bug Squash** (`games/bug-squash.js`): tap bugs crawling over a code editor;
  one minute, faster every 15 seconds. With reduced motion the bugs sit still.
- **Memory Match** (`games/memory.js`): sixteen cards, eight pairs of drawn
  icons (not brand logos). Fewest moves wins, then time.
- **Hex Mini** (`games/hex-mini.js`): a small taste of Hex Stack Sort. Neighbours
  with the same top colour merge, ten of a colour clear; reach 60 before the
  board fills. Ends with a link to https://hex-stack-sort.web.app/.
- **Firewall** (`games/firewall.js`): a brick breaker; six hand-made levels, then
  generated ones; multi-ball, wide-paddle and slow-ball power-ups; three lives.
- **Rickshaw Rush** (`games/rickshaw.js`): three lanes, buses, cows, potholes and
  taka coins; every row leaves a free lane; rain and night follow the real sky.
- **Carrom** (`games/carrom.js`): white against the computer's black, plus the
  queen; pull back to shoot. The computer simulates sampled shots and picks one.
- **Kite Fight** (`games/kite.js`): fly from a Dhaka rooftop in the visitor's real
  wind; cross a rival's string and saw fast to cut it. Three kites.

The four action games draw on a canvas through `games/engine.js` (fixed-step loop,
pause while hidden). Their rules are pure modules in `playground/arcade/core/`;
the first three games' rules are in `playground/assets/arcade-core.js`. All are
tested in `tests/arcade-*.test.js`.

Every finished round pays **tickets** (`core/economy.js`). Tickets buy prizes at the
prize counter (they then sit on its shelves), or a go on the claw machine for a
plush. The LED scoreboard shows the bests and a daily challenge (bonus tickets once
a day); the token machine gives free tickets once a day. The jukebox, cat, neon
sign, light switch and posters can be tapped too (`room.js`). Everything is saved
only in the browser (`localStorage` key `pg-arcade`). Sound and music are
synthesised in `sound.js`, off until the visitor turns them on (`pg-arcade-sound`).

**Hall of Fame** (opt-in leaderboard, in the scoreboard dialog: `hall.js`,
`hall-api.js`). Nothing is sent until a visitor taps "Join the Hall of Fame" and
picks a nickname (checked by Cloudflare Turnstile once). From then on their
tickets live on the Worker, which checks every round, prize, claw play and bonus
with the same rules as `core/economy.js` (`worker/src/hall-rules.js`). Boards:
Collectors (all-time), tickets this week, and the best round in each game this
week (weeks start Monday 00:00 Bangladesh time). It stays hidden until
`TURNSTILE_SITEKEY` is set in `playground/assets/config.js`. Spec:
`docs/superpowers/specs/2026-12-14-arcade-hall-of-fame-design.md`.

### Worker (Cloudflare)

`worker/` is the Playground's backend:
https://istech-playground.ahmedboby66.workers.dev. `GET /context` returns
the visitor's approximate place and the weather from MET Norway. It
answers only `istech.netlify.app`, its deploy previews and localhost.

Deploy by hand, **from the `worker/` folder** (running it at the repo root
makes wrangler try to upload the whole repo as a static site):

```sh
cd worker
npx wrangler deploy
```

If the Worker's address changes, update `playground/assets/config.js`
and `connect-src` in `playground/index.html`'s CSP. Secrets for later
stages go in Cloudflare (`npx wrangler secret put NAME`), never in the repo.

`/arcade/*` is the Hall of Fame, kept in one SQLite Durable Object (`Hall`,
`worker/src/hall.js`). It needs three secrets: `TURNSTILE_SECRET` (from the
Turnstile widget), `IP_HASH_SALT` and `ADMIN_TOKEN` (long random strings). Until
`TURNSTILE_SECRET` exists, joining answers `503 {"reason":"setup"}`.

Remove a nickname (it also stays banned), or lift a ban:

```sh
curl -X DELETE -H "Authorization: Bearer $(cat ~/.istech/admin-token.txt)" \
  "https://istech-playground.ahmedboby66.workers.dev/arcade/player?nick=Name"
curl -X DELETE -H "Authorization: Bearer $(cat ~/.istech/admin-token.txt)" \
  "https://istech-playground.ahmedboby66.workers.dev/arcade/ban?nick=Name"
```

Local test: copy `worker/.dev.vars.example` to `worker/.dev.vars`, run
`npx wrangler dev --port 8787 --persist-to <empty folder>` in `worker/`, then
`node worker/test/smoke-hall.mjs http://127.0.0.1:8787` (prints `smoke ok`).

### Tests

```sh
node --test 'tests/**/*.test.js' 'worker/test/*.test.js'
```

## Custom domain (optional)

Netlify → Domain management → Add a domain you own (e.g. `istech.dev`),
then replace `istech.netlify.app` in `index.html` (canonical, `og:*`,
JSON-LD), `playground/*.html`, `sitemap.xml`, `robots.txt`, and the
allowed origin in `worker/src/lib.js` (then redeploy the Worker).

## Keep in sync with the apps

- Adding analytics (e.g. Firebase), accounts or in-app purchases to a game changes
  what data is collected. **Update that game's privacy policy** on its own site
  (and its effective date) in the same release.
- Game pages and privacy policies live on each game's own site
  (`hex-stack-sort.web.app`, `last-seven-minutes.web.app`); the home page
  only links to them. On launch day, delete the game's
  `<span class="store-note">Launching soon...</span>` line in `index.html`.
- FitnessPal shows "Coming soon" with no store link. When it is published,
  replace its tag and button in `index.html` with a Play badge.
- Play Console → Store settings → set the developer website to
  `https://istech.netlify.app` so AdMob can find `app-ads.txt`.
