// A small canvas helper for the action games: a fixed game-unit field scaled to fit (sharp on
// high-DPR screens), a fixed-step loop, pointer input in game units, keys, pause/resume and
// an optional screen shake.

const STEP = 1 / 120;

export function canvasGame(stage, { width, height, label, update, draw, pointer, key }) {
  const canvas = document.createElement('canvas');
  canvas.className = 'cv-field';
  canvas.style.aspectRatio = `${width} / ${height}`;
  canvas.style.width = `min(100%, 440px, calc((100dvh - 230px) * ${(width / height).toFixed(4)}))`;
  canvas.setAttribute('role', 'img');
  if (label) canvas.setAttribute('aria-label', label);
  canvas.tabIndex = 0;
  stage.append(canvas);
  const ctx = canvas.getContext('2d');

  let scale = 1;
  function fit() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const w = canvas.clientWidth || width;
    scale = w / width;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round((w * height / width) * dpr);
    ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  }
  const ro = new ResizeObserver(fit);
  ro.observe(canvas);
  fit();

  // pointer → game units
  const toGame = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * width, y: ((e.clientY - r.top) / r.height) * height };
  };
  const onPointer = (type) => (e) => {
    if (!pointer || !running) return;
    if (type === 'down') { canvas.setPointerCapture?.(e.pointerId); canvas.focus({ preventScroll: true }); }
    const p = toGame(e);
    if (pointer(type, p.x, p.y, e) !== false) e.preventDefault();
  };
  const down = onPointer('down'), move = onPointer('move'), up = onPointer('up');
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  const keys = new Set();
  const kd = (e) => { if (!running) return; keys.add(e.key); if (key?.('down', e.key, e) !== false && e.key.startsWith('Arrow')) e.preventDefault(); };
  const ku = (e) => { keys.delete(e.key); key?.('up', e.key, e); };
  canvas.addEventListener('keydown', kd);
  canvas.addEventListener('keyup', ku);

  let running = false;
  let raf = 0;
  let last = 0;
  let acc = 0;
  let shakeT = 0;
  let shakeA = 0;

  function frame(now) {
    const dt = Math.min(0.1, last ? (now - last) / 1000 : STEP);
    last = now;
    acc += dt;
    while (acc >= STEP && running) { update(STEP, keys); acc -= STEP; }
    if (!running) return;
    ctx.save();
    if (shakeT > 0) {
      shakeT -= dt;
      ctx.translate((Math.random() - 0.5) * shakeA, (Math.random() - 0.5) * shakeA);
    }
    draw(ctx);
    ctx.restore();
    raf = requestAnimationFrame(frame);
  }

  return {
    canvas,
    ctx,
    get scale() { return scale; },
    start() { if (running) return; running = true; last = 0; acc = 0; raf = requestAnimationFrame(frame); },
    stop() {
      running = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      keys.clear();
    },
    pause() { running = false; cancelAnimationFrame(raf); },
    redraw() { draw(ctx); },
    shake(amount = 6, seconds = 0.25) { shakeA = amount; shakeT = seconds; },
    focus() { canvas.focus({ preventScroll: true }); },
  };
}

// Tiny particle bursts for "juice"; skipped entirely with reduced motion.
export function particles(reduced) {
  const list = [];
  return {
    burst(x, y, colour, n = 10, speed = 120) {
      if (reduced) return;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = speed * (0.4 + Math.random() * 0.8);
        list.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.5 + Math.random() * 0.3, t: 0, colour });
      }
    },
    update(dt) {
      for (const p of list) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt; }
      for (let i = list.length - 1; i >= 0; i--) if (list[i].t >= list[i].life) list.splice(i, 1);
    },
    draw(ctx) {
      for (const p of list) {
        ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
        ctx.fillStyle = p.colour;
        ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
      }
      ctx.globalAlpha = 1;
    },
  };
}

// Floating "+50" style labels.
export function floaters() {
  const list = [];
  return {
    add(x, y, text, colour = '#fff') { list.push({ x, y, text, colour, t: 0 }); },
    update(dt) { for (const f of list) { f.t += dt; f.y -= 40 * dt; } while (list.length && list[0].t > 0.9) list.shift(); },
    draw(ctx) {
      ctx.font = '800 16px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      for (const f of list) { ctx.globalAlpha = Math.max(0, 1 - f.t / 0.9); ctx.fillStyle = f.colour; ctx.fillText(f.text, f.x, f.y); }
      ctx.globalAlpha = 1;
    },
  };
}
