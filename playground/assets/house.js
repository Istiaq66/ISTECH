// The House page: particles, season sign, room taps and the toast.
// World state comes from world.js via the `world:change` event.
import { initWorld } from './world.js';
import { getStrings, seasonSign } from './i18n.js';
import { mountWeather, renderWeatherTag } from './weather-fx.js';

const $ = (sel) => document.querySelector(sel);
const root = document.documentElement;

// Particles: 12 season + 8 ground decorations. Weather is drawn by weather-fx.js.
function sprinkle(container, tag, count, fall) {
  for (let i = 0; i < count; i += 1) {
    const el = document.createElement(tag);
    const x = ((i + Math.random() * 0.8) / count) * 100;
    el.style.setProperty('--x', `${x.toFixed(1)}%`);
    el.style.setProperty('--d', `${(-Math.random() * 10).toFixed(2)}s`);
    if (fall) {
      el.style.setProperty('--t', `${(6 + Math.random() * 6).toFixed(2)}s`);
      el.style.setProperty('--s', `${(3 + Math.random() * 4).toFixed(1)}px`);
    }
    container.append(el);
  }
}
sprinkle($('.fx-season'), 'i', 12, true);
sprinkle($('.deco'), 'b', 8, false);

document.addEventListener('visibilitychange', () => {
  root.classList.toggle('is-hidden', document.hidden);
});

let world = null;

// The live sky over the whole House, sized to the screen.
const wxSvg = $('.wx-sky');
const skyBox = () => ({ x: 0, y: 0, w: Math.max(320, innerWidth), h: Math.max(320, innerHeight) });
let box = skyBox();
const fit = (b) => wxSvg.setAttribute('viewBox', `0 0 ${b.w} ${b.h}`);
fit(box);
const sky = mountWeather(wxSvg, { box, room: 'house' });
let resizeTimer = 0;
addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    const next = skyBox();
    // a phone's address bar coming and going is not worth a redraw
    if (Math.abs(next.w - box.w) < 40 && Math.abs(next.h - box.h) < 120) return;
    box = next;
    fit(box);
    sky.resize(box);
  }, 300);
});

document.addEventListener('world:change', async (e) => {
  world = e.detail;
  sky.set(world.sky, world.phase);
  const other = world.lang === 'bn' ? 'en' : 'bn';
  const toggle = $('.lang');
  toggle.textContent = other === 'bn' ? 'বাংলা' : 'EN';
  toggle.lang = other;
  try {
    const [cur, alt] = await Promise.all([getStrings(world.lang), getStrings(other)]);
    const sign = seasonSign(world.season, cur, alt);
    $('.sign-main').textContent = sign.main;
    $('.sign-other').textContent = sign.other;
    renderWeatherTag($('.wx-tag'), world, cur);
  } catch { /* strings unavailable: keep the HTML defaults */ }
});

let toastTimer = 0;
async function toast(room) {
  let text = 'Opening soon';
  try {
    const dict = await getStrings(world ? world.lang : 'en');
    text = `${dict[`room.${room}`]} · ${dict.opening_soon}`;
  } catch { /* keep English fallback */ }
  const el = $('.toast');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2500);
}

for (const btn of document.querySelectorAll('button.room[data-room]')) {
  btn.addEventListener('click', () => toast(btn.dataset.room));
}

initWorld();
