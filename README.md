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
visitor. The Prayer Room is open; the other rooms open in later stages.

**Hidden for now:** not linked from the home page, not in the sitemap, and
`noindex`. To launch: add `<a href="playground/">Playground</a>` back to the
home page's main and footer navs, re-add `/playground/` to `sitemap.xml`,
and delete the `noindex` meta in `playground/index.html`.

- `playground/assets/world-core.js`: pure logic (season, sunrise/sunset,
  language, fallbacks), tested in `tests/`.
- `playground/assets/world.js`: asks the Worker for `/context`, sets
  `<html data-phase data-season data-weather lang>`. Falls back to the
  browser's time zone if the Worker can't be reached.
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
