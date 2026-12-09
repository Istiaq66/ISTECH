# IS-TECH website

Static site (plain HTML/CSS/JS, no build step) on GitHub Pages at
**https://istiaq66.github.io/ISTECH/**.

| Path | Purpose |
|---|---|
| `/ISTECH/` | IS-TECH business site: services, process, tech stack, products, contact |
| `/ISTECH/hex-stack-sort/` | Hex Stack Sort game page (Play listing "website") |
| `/ISTECH/hex-stack-sort/privacy.html` | Privacy policy (Play Console + AdMob) |
| `/ISTECH/last-seven-minutes/` | The Last 7 Minutes game page (Play listing "website") |
| `/ISTECH/last-seven-minutes/privacy.html` | Its privacy policy (Play Console + AdMob): Crashlytics, opt-in Analytics, rewarded ads, Play Billing |
| `/ISTECH/sitemap.xml` | Sitemap. Submit it in Google Search Console. |

## Domain-root files live in a separate repo

This repo is a *project* site, so it is served under `/ISTECH/`. Files that
crawlers and AdMob only read at the domain root are in
[Istiaq66/Istiaq66.github.io](https://github.com/Istiaq66/Istiaq66.github.io):

- `https://istiaq66.github.io/app-ads.txt`: AdMob verification. The copy of
  `app-ads.txt` in this repo is a backup; **edit both** if it changes.
- `https://istiaq66.github.io/robots.txt`: points to this repo's sitemap.
- `https://istiaq66.github.io/`: redirects to `/ISTECH/`.

Use relative links (`./`, `../`) inside the site. A link to `/` goes to the
domain root, not to this site.

## Custom domain (optional)

GitHub Pages only accepts a full registered domain (e.g. `istech.dev`), not
a bare name like `istech`. To use one: buy the domain, set it under
Settings → Pages → Custom domain, add the DNS records GitHub shows, then
update the `istiaq66.github.io/ISTECH/` URLs in `index.html` (canonical,
`og:*`, JSON-LD), `sitemap.xml` and `robots.txt`.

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
- Play Console → App content → set the developer website to
  `https://istiaq66.github.io` so AdMob can find `app-ads.txt`.
