# IS-TECH website

Static site (plain HTML/CSS/JS, no build step) on Netlify at
**https://istech.netlify.app/**. Netlify deploys every push to `main`.
Netlify settings: base directory, build command and publish directory all
empty (the repo root is the site).

| Path | Purpose |
|---|---|
| `/` | IS-TECH business site: services, process, tech stack, products, contact |
| `/hex-stack-sort/*`, `/last-seven-minutes/*` | 301 redirects (in `_redirects`) to each game's own site: https://hex-stack-sort.web.app/ and https://last-seven-minutes.web.app/ |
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
JSON-LD), `sitemap.xml` and `robots.txt`.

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
