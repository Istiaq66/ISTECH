// Qibla panel: a compass dial with the Kaaba marker on the great-circle bearing.
// The phone compass is only used after a tap; otherwise the dial stays still
// with north at the top.
import { getStrings } from '../assets/i18n.js';
import { getPlace } from '../assets/world.js';
import { qiblaBearing, needleAngle } from '../assets/prayer-core.js';

const SVGNS = 'http://www.w3.org/2000/svg';
const C = 120; // dial centre

function svg(tag, attrs = {}) {
  const n = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  return n;
}

function savedPlace() {
  try {
    const p = JSON.parse(localStorage.getItem('pg-prayer-place'));
    if (p && typeof p.lat === 'number' && typeof p.lon === 'number') return p;
  } catch { /* ignore */ }
  const a = getPlace();
  return a.lat !== null && a.lon !== null ? { lat: a.lat, lon: a.lon } : null;
}

function buildDial() {
  const root = svg('svg', { viewBox: '0 0 240 240', class: 'dial', 'aria-hidden': 'true' });
  const face = svg('g', { class: 'dial-face' });
  face.append(svg('circle', { cx: C, cy: C, r: 112, class: 'dial-rim' }),
    svg('circle', { cx: C, cy: C, r: 100, class: 'dial-bg' }));
  for (let d = 0; d < 360; d += 10) {
    const major = d % 90 === 0;
    const r1 = major ? 84 : d % 30 === 0 ? 89 : 93;
    const a = (d - 90) * Math.PI / 180;
    face.append(svg('line', {
      x1: C + r1 * Math.cos(a), y1: C + r1 * Math.sin(a),
      x2: C + 99 * Math.cos(a), y2: C + 99 * Math.sin(a),
      class: major ? 'tick major' : 'tick',
    }));
  }
  for (const [label, d] of [['N', 0], ['E', 90], ['S', 180], ['W', 270]]) {
    const a = (d - 90) * Math.PI / 180;
    const t = svg('text', { x: C + 70 * Math.cos(a), y: C + 70 * Math.sin(a) + 6, class: d === 0 ? 'cardinal north' : 'cardinal' });
    t.textContent = label;
    face.append(t);
  }
  // Qibla needle + Kaaba marker; rotated to the bearing.
  const needle = svg('g', { class: 'qibla-needle' });
  needle.append(
    svg('line', { x1: C, y1: C, x2: C, y2: 34, class: 'needle-line' }),
    svg('rect', { x: C - 9, y: 14, width: 18, height: 18, rx: 2, class: 'kaaba' }),
    svg('rect', { x: C - 9, y: 19, width: 18, height: 3, class: 'kaaba-band' }),
  );
  face.append(needle);
  root.append(face, svg('circle', { cx: C, cy: C, r: 6, class: 'hub' }),
    svg('path', { d: `M${C} 2 l-7 10 h14 z`, class: 'heading-mark' }));
  return { root, face, needle };
}

export async function initQibla(root, world) {
  let place = savedPlace();
  let ready = false;
  // Listen before the first await so an early place from times.js isn't missed.
  document.addEventListener('prayer:place', (e) => { place = e.detail; if (ready) render(); });

  let lang = world?.lang ?? 'en';
  let t = await getStrings(lang);
  let heading = null;

  const { root: dial, face, needle } = buildDial();
  const readout = document.createElement('p');
  readout.className = 'bearing';
  const note = document.createElement('p');
  note.className = 'notice';
  note.hidden = true;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn';
  // Phones and tablets only: desktop browsers expose the event but have no sensor.
  const canTry = 'DeviceOrientationEvent' in window && matchMedia('(pointer: coarse)').matches;
  btn.hidden = !canTry;
  root.append(dial, readout, btn, note);

  function render() {
    btn.textContent = t['prayer.use_compass'];
    if (!place) {
      readout.textContent = t['prayer.place_unknown'];
      needle.style.display = 'none';
      return;
    }
    const bearing = qiblaBearing(place.lat, place.lon);
    needle.style.display = '';
    needle.setAttribute('transform', `rotate(${bearing.toFixed(1)} ${C} ${C})`);
    readout.textContent = `${Math.round(bearing)}° ${t['prayer.qibla_from_north']}`;
    if (heading !== null) {
      face.setAttribute('transform', `rotate(${(-heading).toFixed(1)} ${C} ${C})`);
      const off = needleAngle(bearing, heading);
      dial.classList.toggle('aligned', off < 5 || off > 355);
    }
    if (!canTry || note.dataset.failed) {
      note.textContent = t['prayer.compass_unavailable'];
      note.hidden = false;
    }
  }

  function unavailable() {
    note.dataset.failed = '1';
    btn.hidden = true;
    render();
  }

  btn.addEventListener('click', async () => {
    try {
      const perm = await DeviceOrientationEvent.requestPermission?.();
      if (perm && perm !== 'granted') { unavailable(); return; }
    } catch { unavailable(); return; }
    let got = false;
    const onTurn = (e) => {
      const h = e.webkitCompassHeading ?? (e.alpha === null ? null : 360 - e.alpha);
      if (h === null || Number.isNaN(h)) return;
      got = true;
      heading = h;
      btn.hidden = true;
      requestAnimationFrame(render);
    };
    const type = 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation';
    window.addEventListener(type, onTurn);
    setTimeout(() => { if (!got) { window.removeEventListener(type, onTurn); unavailable(); } }, 2000);
  });

  document.addEventListener('world:change', async (e) => {
    if (e.detail.lang === lang) return;
    lang = e.detail.lang;
    t = await getStrings(lang);
    render();
  });

  ready = true;
  render();
}
