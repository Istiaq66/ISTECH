// Prayer Room page: world (language + day phase), tabs, and the four panels.
import { initWorld, getWorld } from '../assets/world.js';
import { getStrings } from '../assets/i18n.js';
import { mountWeather, renderWeatherTag } from '../assets/weather-fx.js';
import { initQuran } from './quran.js';
import { initTimes } from './times.js';
import { initQibla } from './qibla.js';
import { initTasbih } from './tasbih.js';

const TAB_KEY = 'pg-prayer-tab';
const tabs = [...document.querySelectorAll('[role="tab"]')];

function select(tab, focus) {
  for (const t of tabs) {
    const on = t === tab;
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
    document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
  }
  if (focus) tab.focus();
  try { localStorage.setItem(TAB_KEY, tab.id); } catch { /* private mode */ }
}

for (const t of tabs) {
  t.addEventListener('click', () => select(t, false));
  t.addEventListener('keydown', (e) => {
    const i = tabs.indexOf(t);
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    select(tabs[(to + tabs.length) % tabs.length], true);
  });
}

try {
  const saved = document.getElementById(localStorage.getItem(TAB_KEY));
  if (saved && tabs.includes(saved)) select(saved, false);
} catch { /* ignore */ }

// Under the room: today's date, Gregorian and Hijri (Umm al-Qura), no network.
const today = document.getElementById('today');
let todayLang = 'en';
function renderToday() {
  const tag = todayLang === 'bn' ? 'bn' : 'en-GB';
  const now = new Date();
  const g = new Intl.DateTimeFormat(tag, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(now);
  let h = '';
  try {
    // Drop the locale's era word ("যুগ" in Bangla) and add the usual one.
    h = new Intl.DateTimeFormat(`${tag}-u-ca-islamic-umalqura`, { day: 'numeric', month: 'long', year: 'numeric' })
      .formatToParts(now).filter((x) => x.type !== 'era').map((x) => x.value).join('')
      .replace(/[\s,]+$/, '');
    h += todayLang === 'bn' ? ' হিজরি' : ' AH';
  } catch { /* calendar not supported */ }
  today.replaceChildren(Object.assign(document.createElement('span'), { textContent: g }));
  if (h) today.append(Object.assign(document.createElement('span'), { className: 'hijri', textContent: h }));
}
setInterval(renderToday, 60000);

// The window shows the visitor's own weather, softly.
const windowSky = mountWeather(document.getElementById('wx-window'), { box: { x: 300, y: 50, w: 200, h: 290 }, room: 'prayer' });
document.addEventListener('world:change', async (e) => {
  windowSky.set(e.detail.sky, e.detail.phase);
  try { renderWeatherTag(document.querySelector('.wx-tag'), e.detail, await getStrings(e.detail.lang)); } catch { /* no tag */ }
});

// The language button names the other language.
document.addEventListener('world:change', (e) => {
  if (e.detail.lang !== todayLang || !today.firstChild) { todayLang = e.detail.lang; renderToday(); }
  const other = e.detail.lang === 'bn' ? 'en' : 'bn';
  for (const b of document.querySelectorAll('[data-lang-toggle]')) {
    b.textContent = other === 'bn' ? 'বাংলা' : 'EN';
    b.lang = other;
  }
});

await initWorld();
const world = getWorld();
initQuran(document.getElementById('tab-quran'), world);
initTimes(document.getElementById('tab-times'), world);
initQibla(document.getElementById('tab-qibla'), world);
initTasbih(document.getElementById('tab-tasbih'), world);
