// Quran panel: surah picker, Arabic + translation, ayah-by-ayah recitation.
// Nothing plays until the visitor taps Play (or an ayah).
import { icon } from './icons.js';
import { getStrings } from '../assets/i18n.js';
import { ayahAudioUrl, mergeEditions, surahMatches, RECITERS, TRANSLATIONS } from '../assets/prayer-core.js';

const KEY = 'pg-quran';
const CACHE = 'pg-quran-v1';
const API = 'https://api.alquran.cloud/v1/surah';
const BISMILLAH = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';

const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v);
  }
  n.append(...kids);
  return n;
};

function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
}

// Surah text is cached in the browser (Cache API) so a surah loads once.
async function fetchCached(url) {
  let cache = null;
  try {
    cache = await caches.open(CACHE);
    const hit = await cache.match(url);
    if (hit) return hit.json();
  } catch { cache = null; /* no Cache API (private mode, old browser) */ }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  if (cache) cache.put(url, res.clone()).catch(() => {});
  return res.json();
}

export async function initQuran(root, world) {
  const surahs = await (await fetch(new URL('./surahs.json', import.meta.url))).json();
  const saved = load();
  const state = {
    lang: world?.lang ?? 'en',
    surah: Number.isInteger(saved.surah) && saved.surah >= 1 && saved.surah <= 114 ? saved.surah : 1,
    reciter: RECITERS.some((r) => r.id === saved.reciter) ? saved.reciter : RECITERS[0].id,
    translation: saved.translation,
    ayah: Number.isInteger(saved.ayah) ? saved.ayah : 0,
    ayahs: [],
    playing: false,
    repeat: false,
    failures: 0,
  };
  let t = await getStrings(state.lang);
  const tr = () => TRANSLATIONS[state.lang] ?? TRANSLATIONS.en;
  if (!tr().some((x) => x.id === state.translation)) state.translation = tr()[0].id;

  const save = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ surah: state.surah, reciter: state.reciter,
        translation: state.translation, ayah: state.ayah }));
    } catch { /* private mode */ }
  };

  // ---------- DOM ----------
  const audio = el('audio', { preload: 'none' });
  const pickerSummary = el('summary', { class: 'surah-current' });
  const search = el('input', { type: 'search', class: 'surah-search' });
  const list = el('ul', { class: 'surah-list' });
  const picker = el('details', { class: 'surah-picker' }, pickerSummary, search, list);
  const playBtn = el('button', { type: 'button', class: 'btn primary play' });
  const prevBtn = el('button', { type: 'button', class: 'btn icon' });
  prevBtn.innerHTML = icon('prev');
  const nextBtn = el('button', { type: 'button', class: 'btn icon' });
  nextBtn.innerHTML = icon('next');
  const repeatBtn = el('button', { type: 'button', class: 'btn icon', 'aria-pressed': 'false' });
  repeatBtn.innerHTML = icon('repeat');
  const reciterSel = el('select');
  const transSel = el('select');
  const reciterLabel = el('label', {}, el('span'), reciterSel);
  const transLabel = el('label', {}, el('span'), transSel);
  const status = el('p', { class: 'status', role: 'status', 'aria-live': 'polite' });
  const retry = el('button', { type: 'button', class: 'btn', hidden: '' });
  const bism = el('p', { class: 'bismillah', lang: 'ar', dir: 'rtl', hidden: '' }, BISMILLAH);
  const ayahList = el('ol', { class: 'ayahs' });
  const credits = el('p', { class: 'muted credits' });

  root.append(
    picker,
    el('div', { class: 'row controls' }, prevBtn, playBtn, nextBtn, repeatBtn),
    el('div', { class: 'row selects' }, reciterLabel, transLabel),
    el('div', { class: 'row' }, status, retry),
    bism, ayahList, credits, audio,
  );

  // ---------- Labels (both languages) ----------
  function surahName(s) {
    return state.lang === 'bn' ? s.bn : `${s.en} · ${s.meaning}`;
  }

  function renderLabels() {
    const s = surahs[state.surah - 1];
    pickerSummary.textContent = `${s.n}. ${surahName(s)}  ${s.ar}`;
    search.placeholder = t['prayer.search'];
    search.setAttribute('aria-label', t['prayer.search']);
    renderPlay();
    prevBtn.setAttribute('aria-label', t['prayer.prev']);
    nextBtn.setAttribute('aria-label', t['prayer.next']);
    repeatBtn.setAttribute('aria-label', t['prayer.repeat']);
    repeatBtn.title = t['prayer.repeat'];
    reciterLabel.firstChild.textContent = t['prayer.reciter'];
    transLabel.firstChild.textContent = t['prayer.translation'];
    retry.textContent = t['prayer.retry'];
    reciterSel.replaceChildren(...RECITERS.map((r) => el('option', { value: r.id }, r.name)));
    reciterSel.value = state.reciter;
    transSel.replaceChildren(...tr().map((x) => el('option', { value: x.id }, x.name)));
    transSel.value = state.translation;
    const reciter = RECITERS.find((r) => r.id === state.reciter).name;
    const translator = tr().find((x) => x.id === state.translation).name;
    credits.textContent = `${t['prayer.credits']}: ${t['prayer.reciter']} ${reciter} · ${t['prayer.translation']} ${translator} · Text: AlQuran Cloud / Tanzil`;
    renderList();
  }

  function renderList() {
    const rows = surahs.filter((s) => surahMatches(s, search.value));
    list.replaceChildren(...rows.map((s) => el('li', {},
      el('button', { type: 'button', class: s.n === state.surah ? 'on' : '',
        onclick: () => { picker.open = false; openSurah(s.n, 0); } },
      el('span', { class: 'num' }, String(s.n)),
      el('span', { class: 'names' }, el('b', {}, surahName(s)),
        el('small', {}, `${s.ayahs} ${t['prayer.ayahs_count']}`)),
      el('span', { class: 'ar', lang: 'ar', dir: 'rtl' }, s.ar)))));
  }

  // ---------- Text ----------
  let loadToken = 0;
  async function openSurah(n, ayah) {
    stop();
    state.surah = n;
    state.ayah = ayah;
    save();
    renderLabels();
    const token = ++loadToken;
    status.textContent = t['prayer.loading'];
    retry.hidden = true;
    ayahList.replaceChildren();
    bism.hidden = true;
    try {
      const data = await fetchCached(`${API}/${n}/editions/quran-uthmani,${state.translation}`);
      if (token !== loadToken) return;
      const { ayahs, bismillah } = mergeEditions(data, n);
      state.ayahs = ayahs;
      if (state.ayah >= ayahs.length) state.ayah = 0;
      bism.hidden = !bismillah;
      const trLang = state.translation.startsWith('bn') ? 'bn' : 'en';
      ayahList.replaceChildren(...ayahs.map((a, i) => el('li', { class: 'ayah', 'data-i': String(i) },
        el('button', { type: 'button', class: 'ayah-num', 'aria-label': `${t['prayer.play']} ${a.n}`,
          onclick: () => playFrom(i) }, String(a.n)),
        el('p', { class: 'ar', lang: 'ar', dir: 'rtl' }, a.ar),
        el('p', { class: 'tr', lang: trLang }, a.tr))));
      status.textContent = '';
      mark(state.ayah, false);
    } catch {
      if (token !== loadToken) return;
      status.textContent = t['prayer.load_failed'];
      retry.hidden = false;
    }
  }

  // ---------- Audio ----------
  function mark(i, scroll) {
    for (const li of ayahList.querySelectorAll('.ayah.current')) li.classList.remove('current');
    const li = ayahList.children[i];
    if (!li) return;
    li.classList.add('current');
    if (scroll) li.scrollIntoView({ block: 'nearest' });
  }

  function playFrom(i) {
    if (!state.ayahs.length) return;
    state.ayah = Math.max(0, Math.min(i, state.ayahs.length - 1));
    save();
    audio.src = ayahAudioUrl(state.reciter, state.ayahs[state.ayah].global);
    state.playing = true;
    renderPlay();
    mark(state.ayah, true);
    audio.play().catch(() => { /* error event handles failures */ });
    if ('mediaSession' in navigator) {
      const s = surahs[state.surah - 1];
      navigator.mediaSession.metadata = new MediaMetadata({
        title: `${surahName(s)} · ${state.ayahs[state.ayah].n}`,
        artist: RECITERS.find((r) => r.id === state.reciter).name,
        album: 'IS-TECH Prayer Room',
      });
    }
  }

  function stop() {
    audio.pause();
    state.playing = false;
    renderPlay();
  }

  function renderPlay() {
    playBtn.innerHTML = `${icon(state.playing ? 'pause' : 'play')}<span></span>`;
    playBtn.lastChild.textContent = state.playing ? t['prayer.pause'] : t['prayer.play'];
  }

  function advance() {
    const next = state.ayah + 1;
    if (next < state.ayahs.length) playFrom(next);
    else if (state.repeat) playFrom(0);
    else { stop(); state.ayah = 0; save(); }
  }

  audio.addEventListener('ended', advance);
  audio.addEventListener('playing', () => { state.failures = 0; });
  audio.addEventListener('error', () => {
    if (!state.playing) return;
    state.failures += 1;
    status.textContent = t['prayer.audio_failed'];
    if (state.failures >= 3) { stop(); return; }
    setTimeout(() => { if (state.playing) { status.textContent = ''; advance(); } }, 1000);
  });

  playBtn.addEventListener('click', () => {
    if (state.playing) stop();
    else if (audio.src && !audio.ended && audio.currentTime > 0) {
      state.playing = true; renderPlay(); audio.play().catch(() => {});
    } else playFrom(state.ayah);
  });
  prevBtn.addEventListener('click', () => playFrom(state.ayah - 1));
  nextBtn.addEventListener('click', () => playFrom(state.ayah + 1));
  repeatBtn.addEventListener('click', () => {
    state.repeat = !state.repeat;
    repeatBtn.setAttribute('aria-pressed', String(state.repeat));
  });
  reciterSel.addEventListener('change', () => {
    state.reciter = reciterSel.value;
    save();
    renderLabels();
    if (state.playing) playFrom(state.ayah);
  });
  transSel.addEventListener('change', () => {
    state.translation = transSel.value;
    openSurah(state.surah, state.ayah);
  });
  search.addEventListener('input', renderList);
  retry.addEventListener('click', () => openSurah(state.surah, state.ayah));

  document.addEventListener('world:change', async (e) => {
    if (e.detail.lang === state.lang) return;
    state.lang = e.detail.lang;
    t = await getStrings(state.lang);
    if (!tr().some((x) => x.id === state.translation)) {
      state.translation = tr()[0].id;
      openSurah(state.surah, state.ayah);
    } else renderLabels();
  });

  openSurah(state.surah, state.ayah);
}
