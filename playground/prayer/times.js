// Prayer times panel: today's times for the visitor's place, countdown to the
// next prayer, and place/method choices. Browser location is only asked for
// after a tap on "Use my precise location".
import { getStrings } from '../assets/i18n.js';
import { getPlace } from '../assets/world.js';
import {
  prayerParams, parseTimings, nextPrayer, formatCountdown, roundCoord, CITIES,
} from '../assets/prayer-core.js';
import { icon } from './icons.js';

const PLACE_KEY = 'pg-prayer-place';
const CALC_KEY = 'pg-prayer-calc';
const API = 'https://api.aladhan.com/v1/timings';

// Aladhan method ids (https://api.aladhan.com/v1/methods).
const METHODS = [
  [1, 'University of Islamic Sciences, Karachi'], [2, 'Islamic Society of North America (ISNA)'],
  [3, 'Muslim World League'], [4, 'Umm Al-Qura University, Makkah'],
  [5, 'Egyptian General Authority of Survey'], [7, 'Institute of Geophysics, University of Tehran'],
  [8, 'Gulf Region'], [9, 'Kuwait'], [10, 'Qatar'], [11, 'Majlis Ugama Islam Singapura'],
  [12, 'Union Organization Islamic de France'], [13, 'Diyanet İşleri Başkanlığı, Turkey'],
  [14, 'Spiritual Administration of Muslims of Russia'], [15, 'Moonsighting Committee Worldwide'],
  [16, 'Dubai'], [17, 'JAKIM, Malaysia'], [18, 'Tunisia'], [19, 'Algeria'],
  [20, 'Kementerian Agama, Indonesia'], [21, 'Morocco'], [23, 'Ministry of Awqaf, Jordan'],
];

const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else n.setAttribute(k, v);
  }
  n.append(...kids);
  return n;
};

const read = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
const write = (key, v) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* private mode */ } };

function validPlace(p) {
  return p && typeof p.lat === 'number' && typeof p.lon === 'number'
    && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180;
}

function today() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()}`;
}

export async function initTimes(root, world) {
  let lang = world?.lang ?? 'en';
  let t = await getStrings(lang);

  // Place: saved choice → approximate area from /context → unknown.
  let place = read(PLACE_KEY);
  if (!validPlace(place)) {
    const area = getPlace();
    place = area.lat !== null && area.lon !== null
      ? { lat: roundCoord(area.lat), lon: roundCoord(area.lon), kind: 'area', country: area.country }
      : null;
  }
  const savedCalc = read(CALC_KEY);
  let calc = savedCalc && Number.isInteger(savedCalc.method) && (savedCalc.school === 0 || savedCalc.school === 1)
    ? savedCalc : null;
  const currentCalc = () => calc ?? prayerParams(place?.country ?? world?.country ?? null);

  let list = [];
  let fetchedFor = '';

  // ---------- DOM ----------
  const placeLine = el('p', { class: 'place' });
  const note = el('p', { class: 'notice', role: 'status', hidden: '' });
  const retry = el('button', { type: 'button', class: 'btn', hidden: '' });
  const next = el('p', { class: 'next', 'aria-live': 'off' });
  const table = el('ol', { class: 'times' });
  const preciseBtn = el('button', { type: 'button', class: 'btn' });
  const citySel = el('select');
  const methodSel = el('select');
  const schoolSel = el('select');
  const cityLabel = el('label', {}, el('span'), citySel);
  const methodLabel = el('label', {}, el('span'), methodSel);
  const schoolLabel = el('label', {}, el('span'), schoolSel);
  root.append(placeLine, note, retry, next, table,
    el('div', { class: 'row place-actions' }, preciseBtn),
    el('div', { class: 'row selects' }, cityLabel, methodLabel, schoolLabel),
    el('p', { class: 'muted credits' }, 'Times: Aladhan (aladhan.com)'));

  function placeName() {
    if (!place) return '';
    if (place.kind === 'city') {
      const c = CITIES.find((x) => x.id === place.city);
      if (c) return c[lang];
    }
    return t['prayer.your_area'];
  }

  function renderControls() {
    placeLine.innerHTML = icon('pin');
    placeLine.append(placeName());
    preciseBtn.textContent = t['prayer.use_precise'];
    retry.textContent = t['prayer.retry'];
    cityLabel.firstChild.textContent = t['prayer.pick_city'];
    methodLabel.firstChild.textContent = t['prayer.method'];
    schoolLabel.firstChild.textContent = t['prayer.asr_school'];
    citySel.replaceChildren(el('option', { value: '' }, `— ${t['prayer.pick_city']} —`),
      ...CITIES.map((c) => el('option', { value: c.id }, c[lang])));
    citySel.value = place?.kind === 'city' ? place.city : '';
    methodSel.replaceChildren(...METHODS.map(([id, name]) => el('option', { value: String(id) }, name)));
    methodSel.value = String(currentCalc().method);
    schoolSel.replaceChildren(el('option', { value: '0' }, t['prayer.school_standard']),
      el('option', { value: '1' }, t['prayer.school_hanafi']));
    schoolSel.value = String(currentCalc().school);
  }

  function showNote(text, withRetry) {
    note.textContent = text;
    note.hidden = !text;
    retry.hidden = !withRetry;
  }

  function renderTimes() {
    if (!list.length) { table.replaceChildren(); next.textContent = ''; return; }
    const now = new Date();
    const n = nextPrayer(list, now);
    table.replaceChildren(...list.map((p) => el('li', {
      class: `${p.name === 'Sunrise' ? 'sunrise' : ''} ${!n.tomorrow && p.name === n.name ? 'is-next' : ''}`.trim(),
    }, el('span', {}, t[`prayer.${p.name}`]), el('time', {}, p.clock))));
    const when = n.tomorrow ? ` (${t['prayer.tomorrow']})` : '';
    next.textContent = `${t['prayer.next_prayer']}: ${t[`prayer.${n.name}`]}${when} · ${t['prayer.in']} ${formatCountdown(n.at - now)}`;
  }

  async function load() {
    renderControls();
    if (!place) {
      list = [];
      renderTimes();
      showNote(t['prayer.place_unknown'], false);
      return;
    }
    const { method, school } = currentCalc();
    const date = today();
    const key = `${place.lat},${place.lon},${method},${school},${date}`;
    fetchedFor = date;
    try {
      let timings = null;
      try { timings = JSON.parse(sessionStorage.getItem(`pg-times:${key}`)); } catch { /* ignore */ }
      if (!timings) {
        const url = `${API}/${date}?latitude=${place.lat}&longitude=${place.lon}&method=${method}&school=${school}&iso8601=true`;
        const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        timings = (await res.json()).data.timings;
        try { sessionStorage.setItem(`pg-times:${key}`, JSON.stringify(timings)); } catch { /* ignore */ }
      }
      list = parseTimings(timings);
      showNote('', false);
    } catch {
      list = [];
      showNote(t['prayer.times_failed'], true);
    }
    renderTimes();
  }

  function setPlace(p) {
    place = p;
    write(PLACE_KEY, p);
    document.dispatchEvent(new CustomEvent('prayer:place', { detail: { lat: p.lat, lon: p.lon } }));
    load();
  }

  preciseBtn.addEventListener('click', () => {
    if (!('geolocation' in navigator)) { citySel.focus(); return; }
    preciseBtn.disabled = true;
    navigator.geolocation.getCurrentPosition((pos) => {
      preciseBtn.disabled = false;
      setPlace({ lat: roundCoord(pos.coords.latitude), lon: roundCoord(pos.coords.longitude),
        kind: 'gps', country: place?.country ?? null });
    }, () => {
      preciseBtn.disabled = false;
      if (!place) showNote(t['prayer.place_unknown'], false);
      citySel.focus();
    }, { timeout: 10000, maximumAge: 600000 });
  });
  citySel.addEventListener('change', () => {
    const c = CITIES.find((x) => x.id === citySel.value);
    if (c) setPlace({ lat: c.lat, lon: c.lon, kind: 'city', city: c.id, country: c.country });
  });
  methodSel.addEventListener('change', () => {
    calc = { ...currentCalc(), method: Number(methodSel.value) };
    write(CALC_KEY, calc);
    load();
  });
  schoolSel.addEventListener('change', () => {
    calc = { ...currentCalc(), school: Number(schoolSel.value) };
    write(CALC_KEY, calc);
    load();
  });
  retry.addEventListener('click', load);

  document.addEventListener('world:change', async (e) => {
    if (e.detail.lang === lang) return;
    lang = e.detail.lang;
    t = await getStrings(lang);
    renderControls();
    renderTimes();
    if (!note.hidden) showNote(list.length ? '' : (place ? t['prayer.times_failed'] : t['prayer.place_unknown']), !retry.hidden);
  });

  // Countdown: once a second, only while the page is visible.
  setInterval(() => {
    if (document.hidden) return;
    if (place && today() !== fetchedFor) { load(); return; }
    renderTimes();
  }, 1000);

  if (place) document.dispatchEvent(new CustomEvent('prayer:place', { detail: { lat: place.lat, lon: place.lon } }));
  load();
}
