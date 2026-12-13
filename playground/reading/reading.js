// Reading Bar page: world (language, day phase, weather), the shelf, the lamp.
import { initWorld, getWorld } from '../assets/world.js';
import { getStrings } from '../assets/i18n.js';
import { readSettings, readPlace, shelfLayout } from '../assets/reading-core.js';
import { mountWeather, renderWeatherTag } from '../assets/weather-fx.js';

const SVGNS = 'http://www.w3.org/2000/svg';
const SETTINGS = 'pg-reading';
// Shelf filters: the free books by kind, and the recommended (link-only) list.
const FILTERS = ['all', 'islamic', 'self-help', 'stories', 'recommended'];
const REC_CATS = ['islamic', 'self-help', 'programming', 'mobile', 'business'];

let lang = 'en';
let t = {};
let catalog = [];
let recommended = [];
let filter = 'all';
const settings = (() => { try { return readSettings(localStorage.getItem(SETTINGS)); } catch { return readSettings(null); } })();
const saveSettings = () => { try { localStorage.setItem(SETTINGS, JSON.stringify(settings)); } catch { /* ignore */ } };

function svg(tag, attrs = {}) {
  const n = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  return n;
}

// The book list can show before the reader has loaded, so a quick first tap waits for it.
let markReaderReady;
const readerReady = new Promise((resolve) => { markReaderReady = resolve; });
export function openBook(id, from) {
  readerReady.then(() => document.dispatchEvent(new CustomEvent('reading:open', { detail: { id, from } })));
}

function drawSpines() {
  const g = document.getElementById('spines');
  g.replaceChildren();
  const slots = shelfLayout(catalog.length);
  catalog.forEach((b, i) => {
    const { x, w, h, base, hit } = slots[i];
    const spine = svg('g', { class: 'spine', 'data-book': b.id, 'data-cat': b.cat });
    spine.append(
      // the whole slot answers a tap, not only the thin spine
      svg('rect', { class: 'hit', x: hit.x, y: hit.y, width: hit.w, height: hit.h }),
      svg('rect', { class: 'cover', x, y: base - h, width: w, height: h, rx: 2, fill: b.spine }),
      svg('rect', { class: 'band', x, y: base - h + 8, width: w, height: 3 }),
      svg('rect', { class: 'band', x, y: base - 14, width: w, height: 3 }),
    );
    const name = b.short ?? b.title;
    const label = svg('text', {
      x: 0, y: 0, 'text-anchor': 'middle', 'dominant-baseline': 'central',
      transform: `translate(${x + w / 2} ${base - h / 2}) rotate(-90)`, lang: b.lang,
    });
    label.textContent = name;
    if (name.length > 11) label.classList.add('long');
    label.dataset.room = String(h - 28);
    spine.append(label);
    spine.addEventListener('click', () => openBook(b.id, spine));
    spine.addEventListener('pointerenter', () => document.querySelector(`.book[data-book="${b.id}"]`)?.classList.add('hover'));
    spine.addEventListener('pointerleave', () => document.querySelector(`.book[data-book="${b.id}"]`)?.classList.remove('hover'));
    g.append(spine);
  });
  fitSpineNames();
}

// A long name is squeezed to fit between the bands of its spine.
function fitSpineNames() {
  for (const label of document.querySelectorAll('#spines text')) {
    label.removeAttribute('textLength');
    const room = Number(label.dataset.room);
    try {
      if (label.getComputedTextLength() > room) {
        label.setAttribute('textLength', room);
        label.setAttribute('lengthAdjust', 'spacingAndGlyphs');
      }
    } catch { /* not laid out yet */ }
  }
}
document.fonts?.ready.then(fitSpineNames);

function progress(b) {
  let raw = null;
  try { raw = localStorage.getItem(`pg-book:${b.id}`); } catch { /* ignore */ }
  if (!raw) return null;
  const p = readPlace(raw, b.chapters);
  return { chapter: p.chapter, pct: Math.round(((p.chapter - 1 + p.fraction) / b.chapters) * 100) };
}

// interface numbers follow the page language
const num = (n) => (lang === 'bn' ? String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]) : String(n));

export function renderBooks() {
  const list = document.getElementById('books');
  const shown = filter === 'all' ? catalog : catalog.filter((b) => b.cat === filter);
  list.hidden = filter === 'recommended';
  list.replaceChildren(...shown.map((b) => {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'book';
    btn.dataset.book = b.id;
    const pr = progress(b);
    btn.innerHTML = `<span class="mini" aria-hidden="true"></span><span class="meta"><span class="t"></span><span class="a"></span></span>`;
    btn.querySelector('.mini').style.background = b.spine;
    const title = btn.querySelector('.t');
    title.textContent = b.title;
    title.lang = b.lang;
    const author = btn.querySelector('.a');
    author.textContent = `${b.author} · ${b.year}`;
    author.lang = b.lang;
    if (pr) {
      const p = document.createElement('span');
      p.className = 'p';
      p.textContent = `${t['reading.chapter']} ${num(pr.chapter)} · ${num(pr.pct)}%`;
      const bar = document.createElement('span');
      bar.className = 'bar';
      bar.innerHTML = '<i></i>';
      bar.firstChild.style.width = `${pr.pct}%`;
      btn.querySelector('.meta').append(p, bar);
    }
    btn.addEventListener('click', () => openBook(b.id, btn));
    btn.addEventListener('pointerenter', () => document.querySelector(`.spine[data-book="${b.id}"]`)?.classList.add('peek'));
    btn.addEventListener('pointerleave', () => document.querySelector(`.spine[data-book="${b.id}"]`)?.classList.remove('peek'));
    btn.addEventListener('focus', () => document.querySelector(`.spine[data-book="${b.id}"]`)?.classList.add('peek'));
    btn.addEventListener('blur', () => document.querySelector(`.spine[data-book="${b.id}"]`)?.classList.remove('peek'));
    li.append(btn);
    return li;
  }));
}

// Filter buttons over the list; the shelf dims the books that are not shown.
function renderFilters() {
  const bar = document.getElementById('filters');
  bar.setAttribute('aria-label', t['reading.filter_label']);
  // built once and then only updated, so a chip keeps keyboard focus when pressed
  if (!bar.children.length) {
    bar.append(...FILTERS.map((f) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip';
      btn.dataset.filter = f;
      btn.addEventListener('click', () => {
        filter = f;
        renderFilters();
        renderBooks();
        renderRecommended();
      });
      return btn;
    }));
  }
  for (const btn of bar.children) {
    btn.textContent = t[`reading.cat_${btn.dataset.filter}`];
    btn.setAttribute('aria-pressed', String(btn.dataset.filter === filter));
  }
  for (const sp of document.querySelectorAll('#spines .spine')) {
    sp.classList.toggle('dim', filter !== 'all' && filter !== 'recommended' && sp.dataset.cat !== filter);
  }
}

// Recommended: books still under copyright. A drawn cover, a line about the book, and a link out.
function renderRecommended() {
  const box = document.getElementById('rec');
  box.hidden = filter !== 'recommended';
  if (box.hidden) return;
  box.querySelector('.rec-note').textContent = t['reading.rec_note'];
  const groups = REC_CATS.map((c) => [c, recommended.filter((b) => b.cat === c)]).filter(([, l]) => l.length);
  box.querySelector('.rec-groups').replaceChildren(...groups.map(([c, list]) => {
    const sec = document.createElement('section');
    sec.className = 'rec-group';
    const h = document.createElement('h3');
    h.textContent = t[`reading.cat_${c}`];
    const ul = document.createElement('ul');
    ul.className = 'rec-list';
    ul.append(...list.map((b) => {
      const li = document.createElement('li');
      li.className = 'rec-book';
      li.dataset.cat = b.cat;
      li.lang = 'en'; // the book details are in English; the link speaks the page language
      li.innerHTML = '<span class="rec-cover" aria-hidden="true"><span class="ct"></span><span class="ca"></span></span>'
        + '<span class="rec-meta"><span class="t"></span><span class="a"></span><span class="d"></span><a class="find" target="_blank" rel="noopener noreferrer"></a></span>';
      li.querySelector('.ct').textContent = b.title;
      li.querySelector('.ca').textContent = b.author;
      li.querySelector('.t').textContent = b.title;
      li.querySelector('.a').textContent = b.author;
      li.querySelector('.d').textContent = b.desc;
      const a = li.querySelector('.find');
      a.href = b.link;
      a.lang = lang;
      a.innerHTML = '<span></span><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>';
      a.firstChild.textContent = t['reading.find_book'];
      a.setAttribute('aria-label', `${t['reading.find_book']}: ${b.title} (${t['reading.new_tab']})`);
      return li;
    }));
    sec.append(h, ul);
    return sec;
  }));
}

// Lamp: warm or cool light, remembered.
const lampBtn = document.querySelector('.lamp-switch');
function renderLamp() {
  document.documentElement.dataset.lamp = settings.lamp;
  lampBtn.setAttribute('aria-pressed', String(settings.lamp === 'cool'));
  lampBtn.querySelector('.lamp-label').textContent = settings.lamp === 'cool' ? t['reading.lamp_cool'] : t['reading.lamp_warm'];
}
lampBtn.addEventListener('click', () => {
  settings.lamp = settings.lamp === 'cool' ? 'warm' : 'cool';
  saveSettings();
  renderLamp();
});

// The window shows the visitor's own weather.
const windowSky = mountWeather(document.getElementById('wx-window'), { box: { x: 470, y: 40, w: 220, h: 270 }, room: 'reading' });

// The language button names the other language.
document.addEventListener('world:change', async (e) => {
  windowSky.set(e.detail.sky, e.detail.phase);
  const other = e.detail.lang === 'bn' ? 'en' : 'bn';
  for (const b of document.querySelectorAll('[data-lang-toggle]')) {
    b.textContent = other === 'bn' ? 'বাংলা' : 'EN';
    b.lang = other;
  }
  if (e.detail.lang !== lang || !Object.keys(t).length) {
    lang = e.detail.lang;
    t = await getStrings(lang);
    renderLamp();
    if (catalog.length) { renderFilters(); renderBooks(); renderRecommended(); }
  }
  renderWeatherTag(document.querySelector('.wx-tag'), e.detail, t);
});
document.addEventListener('reading:place', renderBooks);

catalog = await (await fetch('books/catalog.json')).json();
fetch('recommended.json').then((r) => r.json()).then((list) => { recommended = list; renderRecommended(); }).catch(() => {});
await initWorld();
lang = getWorld().lang;
t = await getStrings(lang);
drawSpines();
renderFilters();
renderBooks();
renderLamp();
import('./reader.js').then((m) => m.initReader?.({ catalog, settings, saveSettings, getLang: () => lang })).catch(() => {}).finally(markReaderReady);
