// Live weather, animated, inside an SVG group: clouds that drift with the wind,
// rain or snow that leans with each gust, showers that come and go, mist,
// and (outside the Prayer Room) the odd flash of lightning. The numbers come
// from weather-core.js; this file only draws them.
//
// mountWeather(g, { box: {x, y, w, h}, room }) → { set(sky, phase), resize(box) }
import { weatherScene, gustFactor, skyLabel, formatTemp } from './weather-core.js';

const NS = 'http://www.w3.org/2000/svg';
const reducedQuery = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
const reduced = () => Boolean(reducedQuery?.matches);
let uid = 0;

function el(tag, attrs = {}, style) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (style) for (const [k, v] of Object.entries(style)) n.style.setProperty(k, v);
  return n;
}
const rnd = (a, b) => a + Math.random() * (b - a);
const f = (n) => n.toFixed(2);

// Cloud colours: white by day, grey with rain, blue-grey at night.
function cloudColour(dark, phase) {
  const night = phase === 'night' ? 1 : phase === 'dusk' || phase === 'dawn' ? 0.45 : 0;
  const mix = (a, b, t) => Math.round(a + (b - a) * t);
  const day = [mix(255, 92, dark), mix(255, 100, dark), mix(255, 118, dark)];
  const nightC = [mix(70, 34, dark), mix(84, 40, dark), mix(122, 58, dark)];
  return `rgb(${day.map((c, i) => mix(c, nightC[i], night)).join(',')})`;
}

function buildClouds(layer, p, box, ids, phase) {
  const g = el('g', { class: 'wx-clouds' });
  const n = p.clouds;
  for (let i = 0; i < n; i++) {
    const scale = rnd(0.7, 1.25) * Math.max(0.55, Math.min(1.6, box.w / 900));
    const cw = 260 * scale;
    const y = box.y + rnd(0.02, 0.42) * box.h;
    // spread evenly, then drift right to left or left to right with the wind
    const travel = box.w + cw * 2;
    const dur = p.cloudSecs * rnd(0.8, 1.25);
    const [a, b] = [box.x - cw, box.x - cw + travel];
    // with the wind: drift left when it blows from the east
    const [from, to] = p.rainSlant < 0 ? [b, a] : [a, b];
    const progress = (i + Math.random() * 0.6) / Math.max(n, 1);
    const drift = el('g', { class: 'wx-drift' }, {
      '--from': `${f(from)}px`, '--to': `${f(to)}px`,
      '--t': `${dur}s`, '--d': `${f(-progress * dur)}s`,
      // its resting place, used when motion is reduced (the animation overrides it otherwise)
      transform: `translateX(${f(from + (to - from) * progress)}px)`,
    });
    const puff = el('g', { class: 'wx-puff', transform: `translate(0 ${f(y)}) scale(${f(scale)})` }, { '--b': `${f(rnd(14, 26))}s` });
    // a cloud: a flat base and four soft rounded heads
    for (const [cx, cy, r] of [[60, 40, 46], [118, 22, 60], [178, 36, 48], [214, 50, 34], [130, 56, 70]]) {
      puff.append(el('ellipse', { cx, cy, rx: r * 1.15, ry: r * 0.8, fill: `url(#${ids.cloud})` }));
    }
    drift.append(puff);
    g.append(drift);
  }
  for (const stop of ids.cloudGrad.children) stop.setAttribute('stop-color', cloudColour(p.cloudDark, phase));
  layer.append(g);
}

function buildFog(layer, p, box, ids) {
  if (!p.fog) return;
  const g = el('g', { class: 'wx-fog' }, { opacity: String(p.fog) });
  for (let i = 0; i < 4; i++) {
    const y = box.y + box.h * (0.35 + i * 0.17);
    g.append(el('ellipse', {
      class: 'wx-bank', cx: box.x + box.w / 2, cy: y, rx: box.w * rnd(0.7, 0.95), ry: box.h * rnd(0.12, 0.2), fill: `url(#${ids.fog})`,
    }, { '--t': `${f(rnd(26, 48))}s`, '--d': `${f(-rnd(0, 40))}s`, '--dx': `${f(box.w * rnd(0.06, 0.14) * (i % 2 ? 1 : -1))}px` }));
  }
  layer.append(g);
}

// Where drops start so a slanted fall still covers the box: extra room on the
// upwind side only (plus a little for gusts), and more drops to keep the density.
function fallRange(box, leanDeg, count, maxDeg) {
  const tan = (d) => Math.tan((d * Math.PI) / 180);
  // the furthest a gust can push it (weather-fx caps the skew), and a little the other way
  const most = Math.sign(leanDeg) * Math.min(maxDeg, Math.abs(leanDeg) * 1.6 + 3);
  const shift = box.h * tan(most);
  const slack = box.h * tan(10);
  const x0 = box.x - Math.max(0, shift) - slack;
  const x1 = box.x + box.w - Math.min(0, shift) + slack;
  const n = Math.min(320, Math.round(count * Math.min(3, (x1 - x0) / box.w)));
  return [x0, x1, n];
}

function buildRain(layer, p, box, scale) {
  if (!p.rain) return null;
  const tilt = el('g', { class: 'wx-tilt' }, { 'transform-origin': `${f(box.x + box.w / 2)}px ${f(box.y)}px` });
  const g = el('g', { class: 'wx-rain' }, { '--a': String(p.dropAlpha) });
  const [x0, x1, n] = fallRange(box, p.rainSlant, p.rain, 40);
  const len = p.dropLen * scale;
  for (let i = 0; i < n; i++) {
    const x = x0 + ((i + Math.random()) / n) * (x1 - x0);
    const y = box.y + Math.random() * box.h; // its place when motion is reduced
    const l = len * rnd(0.7, 1.25);
    const t = p.fallSecs * rnd(0.85, 1.2) * Math.max(0.8, Math.min(1.6, box.h / 700));
    g.append(el('path', { class: 'wx-drop', d: `M${f(x)} ${f(y)}v${f(l)}` }, {
      '--from': `${f(box.y - y - l - 10)}px`, '--to': `${f(box.y + box.h - y + 10)}px`,
      '--t': `${f(t)}s`, '--d': `${f(-Math.random() * t)}s`, '--o': f(rnd(0.55, 1)),
    }));
  }
  tilt.append(g);
  layer.append(tilt);
  return tilt;
}

function buildSnow(layer, p, box, scale) {
  if (!p.snow) return null;
  const tilt = el('g', { class: 'wx-tilt' }, { 'transform-origin': `${f(box.x + box.w / 2)}px ${f(box.y)}px` });
  // A strong skew would smear the round flakes, so the skew stays small (it carries the
  // gusts) and the rest of the lean is a sideways drift in the fall itself.
  const skew = Math.max(-20, Math.min(20, p.snowSlant));
  const tan = (d) => Math.tan((d * Math.PI) / 180);
  const drift = (box.h + 20) * (tan(p.snowSlant) - tan(skew)); // skew and drift add as tangents
  const g = el('g', { class: 'wx-snow' }, { '--dx': `${f(drift)}px` });
  // over a whole fall a flake moves by the skew plus the drift; the drift is centred on its
  // own place, so a flake that starts at x sits at x + drift/2
  const lean = (Math.atan(Math.tan((skew * Math.PI) / 180) + drift / box.h) * 180) / Math.PI;
  const [x0, x1, n] = fallRange(box, lean, p.snow, Math.min(75, Math.abs(lean) + 8));
  for (let i = 0; i < n; i++) {
    const x = x0 + ((i + Math.random()) / n) * (x1 - x0) + drift / 2;
    const y = box.y + Math.random() * box.h;
    const r = rnd(1.2, 3.4) * scale;
    const t = p.snowFallSecs * rnd(0.8, 1.35) * Math.max(0.6, Math.min(1.6, box.h / 700)) * (3.4 / (r / scale + 1.4));
    const fall = el('g', { class: 'wx-fall wx-drifting' }, {
      '--from': `${f(box.y - y - 10)}px`, '--to': `${f(box.y + box.h - y + 10)}px`, '--t': `${f(t)}s`, '--d': `${f(-Math.random() * t)}s`,
    });
    fall.append(el('circle', { class: 'wx-flake', cx: f(x), cy: f(y), r: f(r) }, {
      '--sx': `${f(rnd(6, 18) * scale)}px`, '--st': `${f(rnd(2.2, 4.5))}s`, '--o': f(rnd(0.6, 1)),
    }));
    g.append(fall);
  }
  tilt.append(g);
  layer.append(tilt);
  return tilt;
}

function buildSplashes(layer, p, box, scale) {
  if (!p.splashes) return;
  const g = el('g', { class: 'wx-splashes' });
  for (let i = 0; i < p.splashes; i++) {
    const t = rnd(0.5, 0.95);
    g.append(el('ellipse', {
      class: 'wx-splash', cx: f(box.x + Math.random() * box.w), cy: f(box.y + box.h - rnd(2, 30) * scale), rx: f(5 * scale), ry: f(1.6 * scale),
    }, { '--t': `${f(t)}s`, '--d': `${f(-Math.random() * t * 3)}s` }));
  }
  layer.append(g);
}

export function mountWeather(root, { box, room = 'house' }) {
  const id = `wx${++uid}`;
  const ids = { cloud: `${id}-cloud`, fog: `${id}-fog` };
  const defs = el('defs');
  const cloudGrad = el('radialGradient', { id: ids.cloud });
  cloudGrad.append(
    el('stop', { offset: '0.55', 'stop-color': '#fff', 'stop-opacity': '0.95' }),
    el('stop', { offset: '1', 'stop-color': '#fff', 'stop-opacity': '0' }),
  );
  const fogGrad = el('radialGradient', { id: ids.fog });
  fogGrad.append(el('stop', { offset: '0', 'stop-color': '#e9eef3', 'stop-opacity': '0.9' }), el('stop', { offset: '1', 'stop-color': '#e9eef3', 'stop-opacity': '0' }));
  defs.append(cloudGrad, fogGrad);
  ids.cloudGrad = cloudGrad; // held directly: a lookup by id fails if the page is mid-teardown
  root.append(defs);
  root.classList.add('wx');

  let current = null; // { layer, rainTilt, snowTilt, p, sky }
  let key = '';
  let sky = null;
  let phase = 'day';
  let gustTimer = 0;
  let boltTimer = 0;
  const seed = Math.random() * 100;
  const start = performance.now();

  function gust() {
    clearTimeout(gustTimer);
    if (!current || reduced()) return;
    const { p, rainTilt, snowTilt, layer } = current;
    if (!document.hidden) {
      const t = (performance.now() - start) / 1000;
      const g = gustFactor(t, p.windMs, seed);
      // even a still day sways a little
      const wobble = Math.sin(t / 2.3 + seed) * 2.5;
      // skewX(+a) moves a falling drop right as it falls: positive slant = blowing east
      const cap = (v, m) => Math.max(-m, Math.min(m, v));
      if (rainTilt) rainTilt.style.transform = `skewX(${f(cap(p.rainSlant * g + wobble, 40))}deg)`;
      if (snowTilt) snowTilt.style.transform = `skewX(${f(cap(Math.max(-20, Math.min(20, p.snowSlant)) * g + wobble * 2, 25))}deg)`;
      // density: showers swell and ease off over a minute or two; steady rain breathes with the gusts
      const drops = layer.querySelectorAll('.wx-drop');
      if (drops.length) {
        const share = p.bursts ? 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t / 19 + seed)) : 0.82 + 0.18 * (g - 0.7) / 0.6;
        const on = Math.round(drops.length * Math.min(1, Math.max(0.15, share)));
        drops.forEach((d, i) => d.classList.toggle('off', i >= on));
      }
    }
    gustTimer = setTimeout(gust, rnd(1800, 3600));
  }

  function bolt() {
    clearTimeout(boltTimer);
    if (!current?.p.lightning || reduced()) return;
    boltTimer = setTimeout(() => {
      if (!current?.p.lightning) return;
      if (!document.hidden) {
        const flash = el('rect', { class: 'wx-flash', x: box.x, y: box.y, width: box.w, height: box.h });
        let x = box.x + rnd(0.15, 0.85) * box.w;
        let y = box.y;
        let d = `M${f(x)} ${f(y)}`;
        const end = box.y + box.h * rnd(0.45, 0.75);
        const stepY = box.h / 9;
        while (y < end) { x += rnd(-0.06, 0.06) * box.w; y += stepY * rnd(0.6, 1.2); d += `L${f(x)} ${f(y)}`; }
        const path = el('path', { class: 'wx-bolt', d }, { 'stroke-width': f(Math.max(1.5, box.w / 400)) });
        current.layer.append(flash, path);
        setTimeout(() => { flash.remove(); path.remove(); }, 900);
      }
      bolt();
    }, rnd(5000, 15000));
  }

  function build() {
    const p = weatherScene(sky, { room, reduced: reduced() });
    const scale = room === 'house' ? Math.max(0.9, Math.min(1.4, box.w / 1000)) : 1.1; // windows are in scene units
    const layer = el('g', { class: 'wx-layer' });
    buildClouds(layer, p, box, ids, phase);
    buildFog(layer, p, box, ids);
    const snowTilt = buildSnow(layer, p, box, scale);
    const rainTilt = buildRain(layer, p, box, scale);
    buildSplashes(layer, p, box, scale);
    // the new sky fades in over the old
    layer.style.opacity = '0';
    root.append(layer);
    const old = current?.layer;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      layer.style.opacity = '1';
      if (old) { old.style.opacity = '0'; setTimeout(() => old.remove(), 1600); }
    }));
    current = { layer, rainTilt, snowTilt, p };
    // the lean of the wind as it is now (and all of it when motion is reduced)
    if (rainTilt) rainTilt.style.transform = `skewX(${Math.max(-40, Math.min(40, p.rainSlant))}deg)`;
    if (snowTilt) snowTilt.style.transform = `skewX(${Math.max(-20, Math.min(20, p.snowSlant))}deg)`;
    gust();
    bolt();
  }

  // Rebuild only when the picture would change, so a refresh doesn't reset the rain.
  function keyFor(s, ph) {
    if (!s) return `none|${ph}`;
    return [s.detail, s.intensity, Math.round((s.cloud ?? -10) / 20), Math.round((s.windMs ?? 0) / 3), Math.round((s.windFrom ?? 0) / 45), ph].join('|');
  }

  document.addEventListener('visibilitychange', () => root.classList.toggle('wx-paused', document.hidden));
  reducedQuery?.addEventListener?.('change', () => { key = ''; build(); });

  return {
    set(nextSky, nextPhase = 'day') {
      sky = nextSky;
      phase = nextPhase;
      const k = keyFor(sky, phase);
      if (k === key) return;
      key = k;
      build();
    },
    resize(nextBox) {
      box = nextBox;
      key = '';
      build();
    },
  };
}

// The small tag that names the weather: "Dhaka · 27° · Light rain".

export function renderWeatherTag(tag, world, t) {
  const sky = world?.sky;
  const label = skyLabel(sky);
  if (!tag || !label || !t[label.key]) { if (tag) tag.hidden = true; return; }
  const parts = [];
  if (world.city) parts.push(world.city);
  const temp = formatTemp(sky.tempC, world.lang);
  if (temp) parts.push(temp);
  parts.push(t[label.key] + (label.windy && t['wx.windy'] ? `, ${t['wx.windy']}` : ''));
  tag.querySelector('.wx-text').textContent = parts.join(' · ');
  tag.dataset.wx = sky.detail;
  tag.title = t['wx.live'] ?? '';
  tag.hidden = false;
}
