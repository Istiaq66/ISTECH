// Reading Bar page: world (language, day phase, weather), the shelf, the lamp.
import { initWorld, getWorld } from '../assets/world.js';
import { getStrings } from '../assets/i18n.js';
import { readSettings, readPlace, shelfLayout, fitSpine, labelStyle, shelfTap } from '../assets/reading-core.js';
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
    const style = labelStyle(b.spine);
    const paper = style === 'paper';
    const spine = svg('g', { class: `spine ${style}`, 'data-book': b.id, 'data-cat': b.cat });
    // the whole book (cover, bands, label, ribbon) lifts together
    const body = svg('g', { class: 'body' });
    body.style.transformOrigin = `${x + w / 2}px ${base}px`;
    body.append(
      svg('rect', { class: 'cover', x, y: base - h, width: w, height: h, rx: 2.5, fill: b.spine }),
      svg('rect', { class: 'sheen', x: x + 4, y: base - h + 2, width: 4, height: h - 4 }),
      svg('rect', { class: 'edge', x: x + w - 4, y: base - h + 2, width: 3, height: h - 4 }),
      svg('rect', { class: 'band', x, y: base - h + 4, width: w, height: 2.5 }),
      svg('rect', { class: 'band', x, y: base - 7, width: w, height: 2.5 }),
    );
    if (paper) body.append(svg('rect', { class: 'plate', x: x + 6, y: base - h + 10, width: w - 12, height: h - 20, rx: 2 }));
    // a bookmark ribbon over the top band while the book is being read
    body.append(svg('path', { class: 'ribbon', d: `M${x + w - 16} ${base - h - 9} h8 v15 l-4 -4 l-4 4 z` }));
    const label = svg('text', {
      class: `label on-${style}`, 'text-anchor': 'middle', lang: b.lang,
      transform: `translate(${x + w / 2} ${base - h / 2}) rotate(-90)`,
    });
    label.dataset.name = b.short ?? b.title;
    label.dataset.room = String(paper ? h - 26 : h - 20);
    label.dataset.across = String(paper ? w - 16 : w - 12);
    body.append(label);
    spine.append(svg('rect', { class: 'hit', x: hit.x, y: hit.y, width: hit.w, height: hit.h }), body);
    spine.addEventListener('pointerdown', (e) => { pointerType = e.pointerType || 'mouse'; });
    spine.addEventListener('click', () => (shelfTap(pointerType, picked, b.id) === 'open' ? takeBook(b.id) : pick(b.id)));
    spine.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse') return;
      cardEl(b.id)?.classList.add('hover');
      if (!picked) showCard(b, 'peek');
    });
    spine.addEventListener('pointerleave', (e) => {
      if (e.pointerType !== 'mouse') return;
      if (picked !== b.id) cardEl(b.id)?.classList.remove('hover');
      restoreCard();
    });
    g.append(spine);
  });
  layoutSpineLabels();
  markShelf();
}

// ---------- Taking a book from the shelf ----------
// A mouse opens at once. A finger takes the book down first (it lifts, the plaque names it);
// a second tap, or a tap on the plaque, opens it. A near miss only picks the neighbour.
const plaque = document.querySelector('.shelf-card');
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const fine = matchMedia('(hover: hover) and (pointer: fine)');
const wide = matchMedia('(min-width: 960px)');
const SHELF_USED = 'pg-reading-shelf';
let picked = null;
let pointerType = 'mouse';
let hinting = false;
let hintTimer = 0;
const byId = (id) => catalog.find((b) => b.id === id);
const spineEl = (id) => document.querySelector(`#spines .spine[data-book="${id}"]`);
const cardEl = (id) => document.querySelector(`.book[data-book="${id}"]`);

function showCard(b, mode) {
  plaque.dataset.mode = mode;
  if (mode === 'hint') {
    plaque.querySelector('.sc-hint-t').textContent = t[fine.matches ? 'reading.shelf_click' : 'reading.shelf_tap'];
  } else {
    const p = progress(b);
    plaque.style.setProperty('--c', b.spine);
    const ti = plaque.querySelector('.sc-t');
    ti.textContent = b.title;
    ti.lang = b.lang;
    const a = plaque.querySelector('.sc-a');
    if (p) { a.textContent = `${t['reading.chapter']} ${num(p.chapter)} · ${num(p.pct)}%`; a.lang = lang; } else { a.textContent = `${b.author} · ${b.year}`; a.lang = b.lang; }
    plaque.querySelector('.sc-go').textContent = t[p && p.pct < 100 ? 'reading.continue' : 'reading.read'];
  }
  plaque.classList.add('on');
}
function restoreCard() {
  if (picked) showCard(byId(picked), 'picked');
  else if (hinting) showCard(null, 'hint');
  else plaque.classList.remove('on');
}
function endHint() {
  if (!hinting) return;
  hinting = false;
  clearTimeout(hintTimer);
  restoreCard();
}
function pick(id) {
  endHint();
  if (picked) { spineEl(picked)?.classList.remove('picked'); cardEl(picked)?.classList.remove('hover'); }
  picked = id;
  spineEl(id)?.classList.add('picked');
  cardEl(id)?.classList.add('hover');
  showCard(byId(id), 'picked');
}
function unpick() {
  if (!picked) return;
  spineEl(picked)?.classList.remove('picked');
  cardEl(picked)?.classList.remove('hover');
  picked = null;
  restoreCard();
}
function takeBook(id) {
  try { localStorage.setItem(SHELF_USED, '1'); } catch { /* ignore */ }
  endHint();
  unpick();
  plaque.classList.remove('on');
  const sp = spineEl(id);
  const cover = sp?.querySelector('.cover');
  if (reduce.matches || !sp) { openBook(id, cover); return; }
  sp.classList.add('pulling');
  setTimeout(() => openBook(id, cover), 220);
  setTimeout(() => sp.classList.remove('pulling'), 700); // never stuck if the book fails to load
}
plaque.addEventListener('click', () => { if (picked) takeBook(picked); });
document.addEventListener('pointerdown', (e) => {
  if (e.target.closest('.scene')) endHint();
  if (picked && !e.target.closest('#spines .spine, .shelf-card')) unpick();
}, true);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && picked && !document.querySelector('dialog[open]')) unpick();
});

// Each title as large as its spine allows, on one line or two.
const measure = document.createElement('canvas').getContext('2d');
function layoutSpineLabels() {
  for (const label of document.querySelectorAll('#spines text.label')) {
    const bn = label.getAttribute('lang') === 'bn';
    measure.font = bn ? '600 100px "Hind Siliguri"' : '700 100px Amiri';
    const room = Number(label.dataset.room);
    const fit = fitSpine(label.dataset.name, (str) => measure.measureText(str).width / 100, { room, across: Number(label.dataset.across), split: !bn });
    label.style.fontSize = `${fit.size}px`;
    label.replaceChildren(...fit.lines.map((line, k) => {
      const y = fit.lines.length === 1 ? 0.33 : (k ? 0.83 : -0.17);
      const ts = svg('tspan', { x: 0, y: (y * fit.size).toFixed(2) });
      ts.textContent = line;
      if (fit.squeeze[k] < 1) {
        ts.setAttribute('textLength', room);
        ts.setAttribute('lengthAdjust', 'spacingAndGlyphs');
      }
      return ts;
    }));
  }
}

// Books with a saved place wear a ribbon.
function markShelf() {
  for (const sp of document.querySelectorAll('#spines .spine')) {
    const b = catalog.find((c) => c.id === sp.dataset.book);
    const p = b && progress(b);
    sp.classList.toggle('started', Boolean(p) && p.pct < 100);
  }
}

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
    if (picked === b.id) btn.classList.add('hover');
    btn.addEventListener('click', () => openBook(b.id, btn));
    const peekOn = () => { spineEl(b.id)?.classList.add('peek'); if (wide.matches && !picked) showCard(b, 'peek'); };
    const peekOff = () => { spineEl(b.id)?.classList.remove('peek'); restoreCard(); };
    btn.addEventListener('pointerenter', peekOn);
    btn.addEventListener('pointerleave', peekOff);
    btn.addEventListener('focus', peekOn);
    btn.addEventListener('blur', peekOff);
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
  if (picked && spineEl(picked)?.classList.contains('dim')) unpick();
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
    if (catalog.length) { renderFilters(); renderBooks(); renderRecommended(); restoreCard(); }
  }
  renderWeatherTag(document.querySelector('.wx-tag'), e.detail, t);
});
document.addEventListener('reading:place', () => { renderBooks(); markShelf(); });

catalog = await (await fetch('books/catalog.json')).json();
fetch('recommended.json').then((r) => r.json()).then((list) => { recommended = list; renderRecommended(); }).catch(() => {});
await initWorld();
lang = getWorld().lang;
t = await getStrings(lang);
drawSpines();
// once the fonts are in, measure again (the Bangla subset needs its own sample)
Promise.all([document.fonts.load('700 20px Amiri'), document.fonts.load('600 20px "Hind Siliguri"', 'হ')]).then(layoutSpineLabels, layoutSpineLabels);
renderFilters();
renderBooks();
renderLamp();
// first visits get a hint on the picture until a book has been taken from the shelf
let shelfUsed = false;
try { shelfUsed = localStorage.getItem(SHELF_USED) === '1'; } catch { /* ignore */ }
if (!shelfUsed) { hinting = true; showCard(null, 'hint'); hintTimer = setTimeout(endHint, 9000); }
import('./reader.js').then((m) => m.initReader?.({ catalog, settings, saveSettings, getLang: () => lang })).catch(() => {}).finally(markReaderReady);
