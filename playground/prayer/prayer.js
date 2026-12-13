// Prayer Room page: world (language + day phase), tabs, and the four panels.
import { initWorld, getWorld } from '../assets/world.js';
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

// The language button names the other language.
document.addEventListener('world:change', (e) => {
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
