// Bug Squash: bugs crawl over a code editor; tap them before they get away.
// One minute, a little faster every 15 seconds. With reduced motion, bugs sit still and fade.
import { ROUND_MS, waveAt, waveSpec, spawnBug, stepBug } from '../../assets/arcade-core.js';

const NS = 'http://www.w3.org/2000/svg';
const W = 360, H = 480;
const TOKENS = ['#ff79c6', '#8be9fd', '#ffd24d', '#c9b6ff', '#7cf7c4', '#6b6f9e'];

function el(tag, attrs = {}) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  return n;
}

// Faint code to crawl over: a gutter of line numbers and coloured token bars.
function editor(rand) {
  const g = el('g', { 'aria-hidden': 'true' });
  g.append(el('rect', { width: W, height: H, rx: 12, fill: '#0f1530' }), el('rect', { width: 30, height: H, fill: '#0b1026' }));
  for (let i = 0; i < 24; i++) {
    const y = 18 + i * 19.5;
    g.append(el('rect', { x: 10, y: y - 3, width: i > 8 ? 12 : 6, height: 5, rx: 2, fill: '#2a3157' }));
    let x = 42 + (i % 5 === 0 ? 0 : 16 * (1 + Math.floor(rand() * 2)));
    const parts = i % 6 === 5 ? 0 : 1 + Math.floor(rand() * 4);
    for (let p = 0; p < parts && x < W - 30; p++) {
      const w = 14 + Math.floor(rand() * 50);
      g.append(el('rect', { x, y: y - 3, width: Math.min(w, W - 20 - x), height: 6, rx: 3, fill: TOKENS[Math.floor(rand() * TOKENS.length)], opacity: 0.38 }));
      x += w + 7;
    }
  }
  return g;
}

function drawBug() {
  const g = el('g', { class: 'bs-bug in' });
  const legs = el('path', { class: 'legs', d: 'M-8 -5 L-17 -11 M-9 2 L-18 2 M-8 8 L-16 15 M8 -5 L17 -11 M9 2 L18 2 M8 8 L16 15 M-3 -15 L-7 -22 M3 -15 L7 -22' });
  g.append(
    el('circle', { class: 'hit', r: 28 }),
    legs,
    el('ellipse', { class: 'shell', rx: 10, ry: 13, cy: 2 }),
    el('path', { d: 'M0 -10 V15', stroke: '#0f1530', 'stroke-width': 1.6 }),
    el('circle', { class: 'spot', cx: -4, cy: 0, r: 2 }),
    el('circle', { class: 'spot', cx: 4, cy: 7, r: 2 }),
    el('circle', { class: 'head', cy: -13, r: 6 }),
  );
  return g;
}

export function start(stage, { s, fmt, fmtTime, tpl, hud, rand, reduced, best, end }) {
  const svg = el('svg', { class: 'bs-field', viewBox: `0 0 ${W} ${H}`, role: 'img' });
  svg.setAttribute('aria-label', s('arcade.bug'));
  svg.append(editor(rand));
  const layer = el('g');
  svg.append(layer);
  stage.append(svg);

  let score = 0;
  let elapsed = 0;
  let sinceSpawn = 1e9; // the first bug shows at once
  let last = 0;
  let raf = 0;
  let paused = false;
  let over = false;
  const bugs = new Set();

  const showHud = () => hud([
    ['arcade.score', fmt(score)],
    ['arcade.time', fmtTime(ROUND_MS - elapsed)],
    ['arcade.best', fmt(best() ?? 0)],
  ]);

  function remove(bug, cls) {
    bugs.delete(bug);
    bug.node.classList.add(cls);
    setTimeout(() => bug.node.remove(), reduced ? 0 : 360);
  }

  function squash(bug) {
    if (over || paused || !bugs.has(bug)) return;
    score += 1;
    bugs.delete(bug);
    bug.node.remove();
    if (!reduced) {
      const splat = el('g', { transform: `translate(${bug.x} ${bug.y})` });
      const ring = el('path', { class: 'bs-splat', d: 'M-14 0 h-6 M14 0 h6 M0 -14 v-6 M0 14 v6 M-10 -10 l-4 -4 M10 10 l4 4 M10 -10 l4 -4 M-10 10 l-4 4' });
      splat.append(ring);
      layer.append(splat);
      setTimeout(() => splat.remove(), 420);
    }
    showHud();
  }

  // pointerdown, not click: a quick tap on a moving bug should count
  svg.addEventListener('pointerdown', (e) => {
    const node = e.target.closest?.('.bs-bug');
    if (!node) return;
    e.preventDefault();
    for (const bug of bugs) if (bug.node === node) { squash(bug); break; }
  });

  function frame(now) {
    const dt = Math.min(50, last ? now - last : 16);
    last = now;
    elapsed += dt;
    const spec = waveSpec(waveAt(elapsed));
    sinceSpawn += dt;
    if (sinceSpawn >= spec.spawnMs && bugs.size < spec.maxAlive) {
      sinceSpawn = 0;
      const b = { ...spawnBug(rand, waveAt(elapsed), W, H), age: 0, node: drawBug() };
      layer.append(b.node);
      bugs.add(b);
    }
    for (const b of [...bugs]) {
      b.age += dt;
      if (b.age > spec.lifeMs) { remove(b, 'out'); continue; }
      if (!reduced) Object.assign(b, stepBug(b, dt, W, H));
      const angle = (Math.atan2(b.vy, b.vx) * 180) / Math.PI + 90;
      b.node.setAttribute('transform', `translate(${b.x.toFixed(1)} ${b.y.toFixed(1)}) rotate(${reduced ? 0 : angle.toFixed(0)})`);
    }
    showHud();
    if (elapsed >= ROUND_MS) {
      over = true;
      for (const b of [...bugs]) remove(b, 'out');
      end({ value: score, text: `${s('arcade.time_up')} ${tpl(s('arcade.bug_result'), { n: fmt(score) })}` });
      return;
    }
    raf = requestAnimationFrame(frame);
  }

  showHud();
  raf = requestAnimationFrame(frame);

  return {
    stop() { over = true; cancelAnimationFrame(raf); },
    pause() { if (over) return; paused = true; cancelAnimationFrame(raf); },
    resume() { if (over || !paused) return; paused = false; last = 0; raf = requestAnimationFrame(frame); },
    relabel() { svg.setAttribute('aria-label', s('arcade.bug')); showHud(); },
  };
}
