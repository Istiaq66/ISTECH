// The launch checks for the whole site: no trackers that need consent, fonts served from
// here, legal pages linked everywhere, readable colours and nothing stray published.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const PAGES = [
  'index.html', '404.html', 'privacy.html', 'terms.html',
  'playground/index.html', 'playground/arcade/index.html', 'playground/prayer/index.html',
  'playground/reading/index.html', 'playground/privacy.html',
];
// a link on a page, as a path from the site root
const resolve = (page, href) => (href.startsWith('/') ? href.slice(1) : new URL(href, new URL(page, 'https://x/')).pathname.slice(1));
const hrefs = (html, re) => [...html.matchAll(re)].map((m) => m[1]);
const csp = (html) => html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1] ?? '';
const directive = (policy, name) => policy.split(';').map((d) => d.trim()).find((d) => d.startsWith(`${name} `)) ?? '';

test('no page loads Google Analytics, Tag Manager or Google Fonts', () => {
  for (const p of PAGES) {
    const html = read(p);
    assert.doesNotMatch(html, /googletagmanager|google-analytics|gtag\(|dataLayer/, `${p} still has Google tracking`);
    assert.doesNotMatch(html, /fonts\.googleapis|fonts\.gstatic/, `${p} still loads Google Fonts`);
  }
});

test('every page loads the shared fonts and the cookieless analytics, and its CSP allows only that', () => {
  for (const p of PAGES) {
    const html = read(p);
    const css = hrefs(html, /<link rel="stylesheet" href="([^"]*fonts\.css)"/g).map((h) => resolve(p, h));
    assert.deepEqual(css, ['assets/fonts/fonts.css'], `${p} fonts`);
    const js = hrefs(html, /<script type="module" src="([^"]*analytics\.js)"/g).map((h) => resolve(p, h));
    assert.deepEqual(js, ['assets/analytics.js'], `${p} analytics`);
    const policy = csp(html);
    assert.match(directive(policy, 'script-src'), /https:\/\/static\.cloudflareinsights\.com/, `${p} script-src`);
    assert.match(directive(policy, 'connect-src'), /https:\/\/cloudflareinsights\.com/, `${p} connect-src`);
    assert.equal(directive(policy, 'font-src'), "font-src 'self'", `${p} font-src`);
  }
});

test('the font files are all here, with their licences', () => {
  const css = read('assets/fonts/fonts.css');
  for (const fam of ['Inter', 'Hind Siliguri', 'Amiri', 'Amiri Quran']) assert.match(css, new RegExp(`font-family: '${fam}'`), fam);
  const files = hrefs(css, /url\(([^)]+)\)/g);
  assert.ok(files.length >= 8);
  for (const f of files) assert.ok(existsSync(new URL(`assets/fonts/${f}`, root)), f);
  for (const l of ['OFL-Inter.txt', 'OFL-HindSiliguri.txt', 'OFL-Amiri.txt']) assert.ok(existsSync(new URL(`assets/fonts/${l}`, root)), l);
});

test('analytics stays off without a token, and with one it is only the Cloudflare beacon', async () => {
  const { beacon } = await import('../assets/analytics.js');
  assert.equal(beacon(''), null);
  const b = beacon('abc123');
  assert.equal(b.src, 'https://static.cloudflareinsights.com/beacon.min.js');
  assert.deepEqual(JSON.parse(b.config), { token: 'abc123' });
});

// Playground footers link the Playground privacy page, which links the site-wide one.
test('every page footer links a privacy policy and the terms', () => {
  for (const p of PAGES) {
    const foot = read(p).match(/<footer[\s\S]*?<\/footer>/)?.[0] ?? '';
    const links = hrefs(foot, /href="([^"#]+)"/g).map((h) => resolve(p, h));
    assert.ok(links.includes('privacy.html') || links.includes('playground/privacy.html'), `${p} footer has no privacy link`);
    assert.ok(links.includes('terms.html'), `${p} footer has no terms link`);
  }
});

test('the privacy policy covers cookies, analytics, the form, fonts and the Playground', () => {
  const html = read('privacy.html');
  assert.match(html, /no cookies/i);
  assert.match(html, /Cloudflare Web Analytics/);
  assert.doesNotMatch(html, /Google Analytics is used|uses Google Analytics/);
  assert.match(html, /WhatsApp/);
  assert.match(html, /fonts are served from this site/i);
  assert.match(html, /href="playground\/privacy\.html"/);
  const pg = read('playground/privacy.html');
  assert.doesNotMatch(pg, /Google Analytics through Google Tag Manager/);
  assert.doesNotMatch(pg, /Google Tag Manager-এর মাধ্যমে Google Analytics/);
  assert.match(pg, /Cloudflare Web Analytics/);
});

test('the terms cover the Hall of Fame rules, prize value, age, prayer times and warranty, in both languages', () => {
  const html = read('terms.html');
  assert.match(html, /no cash value/i);
  assert.match(html, /under 13/i);
  assert.match(html, /nickname/i);
  assert.match(html, /prayer times/i);
  assert.match(html, /as is/i);
  assert.match(html, /lang="bn"/);
  assert.match(html, /নগদ মূল্য নেই/);
});

// WCAG relative luminance contrast
const lum = (hex) => {
  const c = hex.replace('#', '').match(/../g).map((x) => parseInt(x, 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('link and label blue is readable on the page and on cards, in light and dark', () => {
  const css = read('assets/style.css');
  const blocks = [css.match(/:root \{[\s\S]*?\n\}/)[0], css.match(/:root\[data-theme="dark"\] \{[\s\S]*?\n\}/)[0]];
  const light = blocks[0], dark = blocks[1];
  const v = (block, name, fallback) => block.match(new RegExp(`--${name}: (#[0-9a-f]{6})`))?.[1] ?? fallback;
  for (const [block, base] of [[light, light], [dark, light]]) {
    const link = v(block, 'link', v(base, 'link'));
    for (const bg of ['bg', 'surface', 'surface-2']) {
      const c = v(block, bg, v(base, bg));
      assert.ok(ratio(link, c) >= 4.5, `--link ${link} on --${bg} ${c}: ${ratio(link, c).toFixed(2)}`);
    }
  }
  for (const sel of [/a \{ color: var\(--link\)/, /\.wordmark \.tech \{ color: var\(--link\)/, /\.section-kicker \{[^}]*color: var\(--link\)/]) assert.match(css, sel);
  const wa = css.match(/\.btn\.whatsapp \{[^}]*background: (#[0-9a-f]{6})/)[1];
  assert.ok(ratio(wa, '#ffffff') >= 4.5, `WhatsApp button ${wa}`);
});

test('the business page names its country, explains the form and only badges live apps', () => {
  const html = read('index.html');
  const foot = html.match(/<footer[\s\S]*?<\/footer>/)[0];
  assert.match(foot, /Bangladesh/);
  assert.match(foot, /Google Play and the Google Play logo are trademarks of Google LLC/);
  assert.match(html, /<p class="form-note">[^<]*WhatsApp[^<]*email[\s\S]*?href="privacy\.html"/);
  assert.equal([...html.matchAll(/class="play-badge"/g)].length, 1, 'only Subh Warrior is on Google Play');
});

test('only one banner on each Playground page, and the weather credit is shown where weather is', () => {
  for (const p of ['playground/index.html', 'playground/arcade/index.html', 'playground/prayer/index.html', 'playground/reading/index.html']) {
    assert.equal([...read(p).matchAll(/<header\b/g)].length, 1, p);
    assert.match(read(p), /<div class="isbar" role="region" aria-label="IS-TECH">/, p);
  }
  for (const p of ['playground/index.html', 'playground/arcade/index.html']) {
    const foot = read(p).match(/<footer[\s\S]*?<\/footer>/)[0];
    assert.match(foot, /data-i18n="weather_credit"/, p);
  }
});

test('nothing stray is published, and book fragments are not indexed', () => {
  const assets = readdirSync(new URL('assets/', root));
  for (const f of assets) assert.doesNotMatch(f, /Screenshot|Gemini_Generated|Poster|Facebook Cover|\.mp4$|is-tech-poster/, `assets/${f} should not be public`);
  const redirects = read('_redirects');
  assert.match(redirects, /^\/README\.md\s+\/404\.html\s+404!/m);
  assert.match(redirects, /^\/marketing\/\*\s+\/404\.html\s+404!/m);
  assert.match(read('_headers'), /\/playground\/reading\/books\/\*\s*\n\s+X-Robots-Tag: noindex/);
});
