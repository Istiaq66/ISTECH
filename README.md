# IS-TECH website

Static site (plain HTML/CSS/JS, no build step) on Netlify at
**https://istech.netlify.app/**. Netlify deploys every push to `main`.
Netlify settings: base directory, build command and publish directory all
empty (the repo root is the site).

| Path | Purpose |
|---|---|
| `/` | IS-TECH business site: services, process, tech stack, products, contact |
| `/hex-stack-sort/` | Hex Stack Sort game page (Play listing "website") |
| `/hex-stack-sort/privacy.html` | Privacy policy (Play Console + AdMob) |
| `/last-seven-minutes/` | The Last 7 Minutes game page (Play listing "website") |
| `/last-seven-minutes/privacy.html` | Its privacy policy (Play Console + AdMob): Crashlytics, opt-in Analytics, rewarded ads, Play Billing |
| `/app-ads.txt` | AdMob authorized sellers. Must stay at the domain root. |
| `/sitemap.xml`, `/robots.txt` | Submit the sitemap in Google Search Console. |
| `_headers` | Netlify security headers (frame blocking, HSTS, etc.) |

The home page's Content-Security-Policy is a `<meta>` tag in `index.html`.
It allows Google Tag Manager / Analytics; add any new third-party script
domain there too, or the browser blocks it.

Use relative links (`./`, `../`) inside the site so pages also work when
opened from another host.

## Custom domain (optional)

Netlify → Domain management → Add a domain you own (e.g. `istech.dev`),
then replace `istech.netlify.app` in `index.html` (canonical, `og:*`,
JSON-LD), the game pages' canonical tags, `sitemap.xml` and `robots.txt`.

## Keep in sync with the apps

- Adding analytics (e.g. Firebase), accounts or in-app purchases changes
  what data is collected. **Update `privacy.html`** (and its effective date)
  in the same release.
- Hex Stack Sort's "Get it on Google Play" badges link to
  `https://play.google.com/store/apps/details?id=com.istech.hexstacksort`.
  That page only works once the game is in **production**. On launch day,
  delete the `<span class="store-note">Launching soon...</span>` lines in
  `index.html` and `hex-stack-sort/index.html`.
- The Last 7 Minutes links to
  `https://play.google.com/store/apps/details?id=com.istech.last_seven_minutes`;
  on launch day delete its `store-note` lines in `index.html` and
  `last-seven-minutes/index.html`. Its policy must change with the game's
  data use (`docs/RELEASE.md` in the game repo).
- FitnessPal shows "Coming soon" with no store link. When it is published,
  replace its tag and button in `index.html` with a Play badge.
- Play Console → Store settings → set the developer website to
  `https://istech.netlify.app` so AdMob can find `app-ads.txt`.
