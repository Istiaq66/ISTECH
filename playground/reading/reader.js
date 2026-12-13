// The paged reader: a <dialog> with CSS-column pages, a page-turn, contents,
// text size, page colour, and the reader's place saved per book.
import { getStrings } from '../assets/i18n.js';
import { FONT_STEPS, THEMES, readPlace, pageFor, fractionFor, step } from '../assets/reading-core.js';

const GAP = 48; // px between columns (and between the two pages of a spread)
const ICON = {
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r="1" fill="currentColor"/><circle cx="4" cy="12" r="1" fill="currentColor"/><circle cx="4" cy="18" r="1" fill="currentColor"/>',
  prev: '<path d="M14.5 5.5L8 12l6.5 6.5"/>',
  next: '<path d="M9.5 5.5L16 12l-6.5 6.5"/>',
};
const icon = (n) => `<svg class="ico" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n]}</svg>`;
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function initReader({ catalog, settings, saveSettings, getLang }) {
  let t = {};
  let book = null; // catalog entry
  let index = null; // books/<id>/index.json
  let chapter = 1;
  let page = 0;
  let pages = 1;
  let opener = null;
  const cache = new Map();

  const dlg = document.createElement('dialog');
  dlg.className = 'reader';
  dlg.innerHTML = `
    <div class="reader-book">
      <header class="r-head">
        <button type="button" class="r-btn r-close">${icon('close')}</button>
        <div class="r-titles"><p class="r-title"></p><p class="r-chapter"></p></div>
        <button type="button" class="r-btn r-toc-btn" aria-expanded="false">${icon('list')}</button>
      </header>
      <div class="r-tools" role="group">
        <span class="r-tool-label r-size-label"></span>
        <button type="button" class="r-btn r-smaller">A−</button>
        <button type="button" class="r-btn r-larger">A+</button>
        <span class="r-tool-label r-theme-label"></span>
        ${THEMES.map((th) => `<button type="button" class="r-swatch" data-theme="${th}" aria-pressed="false"></button>`).join('')}
      </div>
      <nav class="r-toc" hidden><ol></ol></nav>
      <div class="r-pages">
        <div class="r-flow"></div>
        <div class="r-fail" hidden><p></p><button type="button" class="r-btn r-retry"></button></div>
      </div>
      <footer class="r-foot">
        <button type="button" class="r-btn r-prev">${icon('prev')}</button>
        <p class="r-where" aria-live="polite"></p>
        <button type="button" class="r-btn r-next">${icon('next')}</button>
      </footer>
    </div>`;
  document.body.append(dlg);
  const $ = (s) => dlg.querySelector(s);
  const bookEl = $('.reader-book');
  const pagesEl = $('.r-pages');
  const flow = $('.r-flow');
  const fail = $('.r-fail');
  const toc = $('.r-toc');
  const tocBtn = $('.r-toc-btn');

  function labels() {
    $('.r-close').setAttribute('aria-label', t['reading.close']);
    tocBtn.setAttribute('aria-label', t['reading.contents']);
    $('.r-prev').setAttribute('aria-label', t['reading.prev_page']);
    $('.r-next').setAttribute('aria-label', t['reading.next_page']);
    $('.r-smaller').setAttribute('aria-label', t['reading.smaller']);
    $('.r-larger').setAttribute('aria-label', t['reading.larger']);
    $('.r-size-label').textContent = t['reading.text_size'];
    $('.r-theme-label').textContent = t['reading.theme'];
    $('.r-tools').setAttribute('aria-label', `${t['reading.text_size']} · ${t['reading.theme']}`);
    for (const b of dlg.querySelectorAll('.r-swatch')) b.setAttribute('aria-label', t[`reading.theme_${b.dataset.theme}`]);
    fail.querySelector('p').textContent = t['reading.load_failed'];
    $('.r-retry').textContent = t['reading.retry'];
  }

  function applySettings() {
    dlg.dataset.theme = settings.theme;
    dlg.style.setProperty('--fs', String(FONT_STEPS[settings.font]));
    $('.r-smaller').disabled = settings.font === 0;
    $('.r-larger').disabled = settings.font === FONT_STEPS.length - 1;
    for (const b of dlg.querySelectorAll('.r-swatch')) b.setAttribute('aria-pressed', String(b.dataset.theme === settings.theme));
  }

  // footer and chapter line are interface text, so digits follow the page language
  const num = (n) => (getLang() === 'bn' ? String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]) : String(n));

  function renderWhere() {
    const c = index.chapters[chapter - 1];
    $('.r-chapter').textContent = `${t['reading.chapter']} ${num(chapter)} · ${c.title}`;
    const atEnd = chapter === index.chapters.length && page === pages - 1;
    const where = t['reading.page_of'].replace('{x}', num(page + 1)).replace('{y}', num(pages));
    $('.r-where').textContent = atEnd ? `${where} · ${t['reading.last_page']}` : where;
    $('.r-prev').disabled = chapter === 1 && page === 0;
    $('.r-next').disabled = atEnd;
    for (const b of toc.querySelectorAll('button')) b.setAttribute('aria-current', String(Number(b.dataset.n) === chapter));
  }

  function save() {
    try {
      localStorage.setItem(`pg-book:${book.id}`, JSON.stringify({ chapter, fraction: fractionFor(page, pages) }));
    } catch { /* ignore */ }
  }

  // Lay out the current chapter in columns and count the pages.
  function paginate() {
    const w = pagesEl.clientWidth;
    const spread = w >= 760 ? 2 : 1;
    flow.style.columnWidth = `${(w - GAP * (spread - 1)) / spread}px`;
    flow.style.columnGap = `${GAP}px`;
    flow.style.transform = 'none';
    pages = Math.max(1, Math.round((flow.scrollWidth + GAP) / (w + GAP)));
  }
  function show() {
    flow.style.transform = `translateX(${-page * (pagesEl.clientWidth + GAP)}px)`;
    renderWhere();
  }

  async function loadChapter(n) {
    const key = `${book.id}/${n}`;
    if (!cache.has(key)) {
      const res = await fetch(`books/${book.id}/${n}.html`, { signal: AbortSignal.timeout(10000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      cache.set(key, await res.text());
    }
    return cache.get(key);
  }

  // Open chapter n at a fraction (0–1) or at its last page.
  // Only the newest request may draw: a slow chapter that arrives late is dropped.
  let loadId = 0;
  async function goChapter(n, { fraction = 0, atEnd = false } = {}) {
    const id = ++loadId;
    chapter = n;
    fail.hidden = true;
    let html;
    try {
      html = await loadChapter(n);
    } catch {
      if (id !== loadId) return;
      flow.replaceChildren();
      fail.hidden = false;
      pages = 1; page = 0;
      renderWhere();
      return;
    }
    if (id !== loadId) return;
    const h = document.createElement('h2');
    h.className = 'r-ch-title';
    h.textContent = index.chapters[n - 1].title;
    flow.innerHTML = html; // our own build output: p, br, em, strong, h2, h3 only
    flow.prepend(h);
    await document.fonts?.ready;
    if (id !== loadId) return;
    paginate();
    page = atEnd ? pages - 1 : pageFor(fraction, pages);
    show();
    save();
  }

  // A page turn: a copy of the leaving (or arriving) page swings over the spine.
  // The leaving page is copied onto a leaf that swings away over the new one.
  function leaf(dir) {
    if (reduced()) return;
    const l = document.createElement('div');
    l.className = `r-leaf ${dir > 0 ? 'fwd' : 'back'}`;
    l.setAttribute('aria-hidden', 'true');
    l.append(flow.cloneNode(true));
    pagesEl.append(l);
    l.addEventListener('animationend', () => l.remove(), { once: true });
    setTimeout(() => l.remove(), 900);
  }

  async function turn(dir) {
    if (!book) return;
    const s = step({ chapter }, dir, page, pages, index.chapters.length);
    if (s.action === 'none') return;
    leaf(dir);
    if (s.action === 'page') {
      page = s.page;
      show();
      save();
    } else {
      await goChapter(s.chapter, { atEnd: s.atEnd });
    }
    document.dispatchEvent(new CustomEvent('reading:place'));
  }

  function buildToc() {
    toc.querySelector('ol').replaceChildren(...index.chapters.map((c) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.n = String(c.n);
      b.textContent = c.title;
      b.addEventListener('click', () => { toggleToc(false); goChapter(c.n); });
      li.append(b);
      return li;
    }));
  }
  function toggleToc(open) {
    toc.hidden = !open;
    tocBtn.setAttribute('aria-expanded', String(open));
    if (open) (toc.querySelector('[aria-current="true"]') ?? toc.querySelector('button'))?.focus();
  }

  async function open(id, from) {
    book = catalog.find((b) => b.id === id);
    if (!book) return;
    opener = from;
    t = await getStrings(getLang());
    labels();
    applySettings();
    try {
      index = await (await fetch(`books/${id}/index.json`)).json();
    } catch {
      return;
    }
    dlg.lang = book.lang;
    $('.r-title').textContent = `${book.title} · ${book.author}`;
    buildToc();
    toggleToc(false);
    for (const s of document.querySelectorAll('.spine')) s.classList.toggle('open', s.dataset.book === id);
    dlg.showModal();
    // The book slides out from where it was taken.
    if (from && !reduced()) {
      const a = from.getBoundingClientRect();
      const b = bookEl.getBoundingClientRect();
      bookEl.animate([
        { transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width}, ${a.height / b.height})`, opacity: 0.4 },
        { transform: 'none', opacity: 1 },
      ], { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }
    let place = { chapter: 1, fraction: 0 };
    try { place = readPlace(localStorage.getItem(`pg-book:${id}`), index.chapters.length); } catch { /* ignore */ }
    await goChapter(place.chapter, { fraction: place.fraction });
    $('.r-next').focus();
  }

  dlg.addEventListener('close', () => {
    for (const s of document.querySelectorAll('.spine')) s.classList.remove('open');
    document.dispatchEvent(new CustomEvent('reading:place')); // cards and ribbons show the new place
    const card = document.querySelector(`.book[data-book="${book?.id}"]`);
    if (opener && !(opener instanceof HTMLElement)) card?.focus({ preventScroll: true }); // from the shelf: stay at the shelf
    else (opener?.tagName === 'BUTTON' ? opener : card)?.focus();
    book = null;
  });
  $('.r-close').addEventListener('click', () => dlg.close());
  $('.r-prev').addEventListener('click', () => turn(-1));
  $('.r-next').addEventListener('click', () => turn(1));
  $('.r-retry').addEventListener('click', () => goChapter(chapter));
  tocBtn.addEventListener('click', () => toggleToc(toc.hidden));

  // Keep the place when the page size changes.
  function relayout() {
    if (!book || !fail.hidden) return;
    const f = fractionFor(page, pages);
    paginate();
    page = pageFor(f, pages);
    show();
  }
  $('.r-smaller').addEventListener('click', () => { settings.font = Math.max(0, settings.font - 1); saveSettings(); applySettings(); relayout(); });
  $('.r-larger').addEventListener('click', () => { settings.font = Math.min(FONT_STEPS.length - 1, settings.font + 1); saveSettings(); applySettings(); relayout(); });
  for (const b of dlg.querySelectorAll('.r-swatch')) {
    b.addEventListener('click', () => { settings.theme = b.dataset.theme; saveSettings(); applySettings(); });
  }
  let resizeTimer;
  new ResizeObserver(() => { clearTimeout(resizeTimer); resizeTimer = setTimeout(relayout, 150); }).observe(pagesEl);

  dlg.addEventListener('keydown', (e) => {
    if (e.target.closest('.r-toc, .r-tools, select, input')) return;
    if (['ArrowRight', 'PageDown'].includes(e.key)) { e.preventDefault(); turn(1); }
    if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); turn(-1); }
  });
  let downX = null;
  pagesEl.addEventListener('pointerdown', (e) => { downX = e.clientX; });
  pagesEl.addEventListener('pointerup', (e) => {
    if (downX === null) return;
    const dx = e.clientX - downX;
    downX = null;
    if (Math.abs(dx) > 40) turn(dx < 0 ? 1 : -1);
  });

  document.addEventListener('world:change', async (e) => {
    t = await getStrings(e.detail.lang);
    labels();
    if (book && index) renderWhere();
  });
  document.addEventListener('reading:open', (e) => open(e.detail.id, e.detail.from));
}
