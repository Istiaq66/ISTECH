// Reading Bar page: world (language, day phase, weather), the shelf, the lamp.
import { initWorld, getWorld } from '../assets/world.js';
import { getStrings } from '../assets/i18n.js';
import { readSettings, readPlace } from '../assets/reading-core.js';

const SVGNS = 'http://www.w3.org/2000/svg';
const SETTINGS = 'pg-reading';
// Short names that fit on a spine.
const SHORT = {
  gitanjali: 'Gitanjali', 'crescent-moon': 'Crescent Moon', galpaguchchha: 'গল্পগুচ্ছ', hajabarala: 'হ য ব র ল',
  alice: 'Alice', 'wind-willows': 'The Willows', 'secret-garden': 'Secret Garden',
  'jungle-book': 'Jungle Book', 'treasure-island': 'Treasure Island', 'eighty-days': '80 Days',
  sherlock: 'Sherlock Holmes', aesop: 'Aesop',
};

let lang = 'en';
let t = {};
let catalog = [];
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
  const widths = [44, 50, 42, 48, 46, 52];
  const heights = [88, 80, 92, 84, 90, 78];
  catalog.forEach((b, i) => {
    const row = Math.floor(i / 6);
    const col = i % 6;
    const base = row === 0 ? 150 : 260;
    let x = 46;
    for (let k = 0; k < col; k++) x += widths[k] + 4;
    const w = widths[col];
    const h = heights[(col + row * 2) % 6];
    const spine = svg('g', { class: 'spine', 'data-book': b.id });
    spine.append(
      svg('rect', { class: 'cover', x, y: base - h, width: w, height: h, rx: 2, fill: b.spine }),
      svg('rect', { class: 'band', x, y: base - h + 8, width: w, height: 3 }),
      svg('rect', { class: 'band', x, y: base - 14, width: w, height: 3 }),
    );
    const label = svg('text', {
      x: 0, y: 0, 'text-anchor': 'middle', 'dominant-baseline': 'central',
      transform: `translate(${x + w / 2} ${base - h / 2}) rotate(-90)`, lang: b.lang,
    });
    label.textContent = SHORT[b.id] ?? b.title;
    if ((SHORT[b.id] ?? b.title).length > 11) label.classList.add('long');
    spine.append(label);
    spine.addEventListener('click', () => openBook(b.id, spine));
    spine.addEventListener('pointerenter', () => document.querySelector(`.book[data-book="${b.id}"]`)?.classList.add('hover'));
    spine.addEventListener('pointerleave', () => document.querySelector(`.book[data-book="${b.id}"]`)?.classList.remove('hover'));
    g.append(spine);
  });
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
  list.replaceChildren(...catalog.map((b) => {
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

// The language button names the other language.
document.addEventListener('world:change', async (e) => {
  const other = e.detail.lang === 'bn' ? 'en' : 'bn';
  for (const b of document.querySelectorAll('[data-lang-toggle]')) {
    b.textContent = other === 'bn' ? 'বাংলা' : 'EN';
    b.lang = other;
  }
  if (e.detail.lang !== lang || !Object.keys(t).length) {
    lang = e.detail.lang;
    t = await getStrings(lang);
    renderLamp();
    if (catalog.length) renderBooks();
  }
});
document.addEventListener('reading:place', renderBooks);

catalog = await (await fetch('books/catalog.json')).json();
await initWorld();
lang = getWorld().lang;
t = await getStrings(lang);
drawSpines();
renderBooks();
renderLamp();
import('./reader.js').then((m) => m.initReader?.({ catalog, settings, saveSettings, getLang: () => lang })).catch(() => {}).finally(markReaderReady);
