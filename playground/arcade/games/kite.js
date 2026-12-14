// Kite Fight (ঘুড়ি): fly from a rooftop with today's real wind. Drag to steer. When your string
// crosses a rival's you are tangled: saw your kite fast from side to side to cut theirs before
// they cut yours. Three kites; each wave brings more, faster, stronger rivals.
import { W, H, HAND, windFrom, stringPath, crossAt, fight, waveSpec } from '../core/kite.js';
import { canvasGame, particles, floaters } from './engine.js';

const KITES = 3;
const TOP = 40;
const LOW = 380;
const PAINT = [
  ['#e8364f', '#ffd23f'], ['#2a9d8f', '#f4f1de'], ['#7b2cbf', '#ff9f1c'],
  ['#1d4ed8', '#f8fafc'], ['#16a34a', '#fde047'], ['#111827', '#f472b6'],
];
const MINE = ['#ff6b9a', '#fff3c4'];
const SKY = {
  dawn: ['#f6b38a', '#fde2c2'], day: ['#5aa9e6', '#cfe9ff'],
  dusk: ['#5b3a7a', '#f59e6b'], night: ['#0b1330', '#27305a'],
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function start(stage, { s, fmt, tpl, hud, rand, reduced, best, end, sfx, sky }) {
  const weather = sky?.() ?? null;
  const wind = windFrom(weather);
  const drift = { x: wind.x * 3 };          // how far strings bow, in px
  const wet = weather && ['rain', 'thunder', 'drizzle'].includes(weather.condition);
  const ph = document.documentElement.dataset.phase;
  const night = ph === 'night';
  const tone = wet && !night ? ['#76808f', '#c2cad4'] : SKY[ph] ?? SKY.day;

  let mode = 'ready';   // ready · fly · down · over
  let wave = 0;
  let cuts = 0;
  let kitesLeft = KITES;
  let between = 0;
  let spawnQ = [];
  let rivals = [];
  let tangle = null;    // { rival, meter }
  let downT = 0;
  let safeT = 0;
  let t = 0;
  const me = { x: HAND[0], y: 230, vx: 0, vy: 0, tx: HAND[0], ty: 230, px: HAND[0], py: 230, saw: 0, falling: false, spin: 0 };
  const clouds = Array.from({ length: 4 + Math.round((weather?.cloud ?? 30) / 25) }, () => ({
    x: rand() * (W + 120) - 60, y: 30 + rand() * 230, r: 18 + rand() * 22,
  }));
  const rain = wet ? Array.from({ length: 50 }, () => ({ x: rand() * W, y: rand() * H })) : [];
  const stars = night ? Array.from({ length: 40 }, () => ({ x: rand() * W, y: rand() * 300, a: 0.3 + rand() * 0.6 })) : [];
  const fx = particles(reduced);
  const pops = floaters();

  const showHud = () => hud([
    ['arcade.cuts', fmt(cuts)],
    ['arcade.kites', fmt(kitesLeft)],
    ['arcade.best', fmt(best() ?? 0)],
  ]);

  function nextWave() {
    wave += 1;
    const spec = waveSpec(wave);
    spawnQ = Array.from({ length: spec.count }, (_, i) => 0.4 + i * 1.3);
    pops.add(W / 2, 200, tpl(s('arcade.wave'), { n: fmt(wave) }), '#fff');
    sfx('level');
  }

  function spawnRival() {
    const left = rand() < 0.5;
    const spec = waveSpec(wave);
    rivals.push({
      hand: [left ? 16 + rand() * 50 : W - 16 - rand() * 50, 478 + rand() * 30],
      x: left ? -20 : W + 20, y: 70 + rand() * 170, vx: 0, vy: 0,
      paint: PAINT[Math.floor(rand() * PAINT.length)],
      speed: spec.speed * (0.85 + rand() * 0.3),
      power: spec.power,
      wob: rand() * 6, state: 'fly', spin: 0,
    });
  }

  function go() {
    if (mode !== 'ready') return;
    mode = 'fly';
    sfx('launch');
    nextWave();
  }

  function lose() {
    me.falling = true;
    tangle = null;
    kitesLeft -= 1;
    mode = 'down';
    downT = 0;
    sfx('snap');
    game.shake(reduced ? 0 : 6, 0.3);
    pops.add(me.x, me.y - 24, s('arcade.kite_lost'), '#ffb3b3');
    showHud();
  }

  function cut(r) {
    r.state = 'fall';
    cuts += 1;
    tangle = null;
    sfx('cut');
    fx.burst(r.x, r.y, r.paint[0], 14, 130);
    pops.add(r.x, r.y - 26, s('arcade.kite_cut'), '#fff59d');
    showHud();
  }

  function stepKite(k, tx, ty, stiff, dt) {
    const ax = (tx - k.x) * stiff - k.vx * Math.sqrt(stiff) * 1.6;
    const ay = (ty - k.y) * stiff - k.vy * Math.sqrt(stiff) * 1.6;
    k.vx += ax * dt;
    k.vy += ay * dt;
    k.x = clamp(k.x + k.vx * dt, 14, W - 14);
    k.y = clamp(k.y + k.vy * dt, TOP, LOW);
  }

  function update(dt, keys) {
    t += dt;
    fx.update(dt);
    pops.update(dt);
    for (const c of clouds) { c.x += wind.x * 2.2 * dt; if (c.x > W + 70) c.x = -70; if (c.x < -70) c.x = W + 70; }
    for (const r of rain) { r.y += 650 * dt; r.x += wind.x * 6 * dt; if (r.y > H) { r.y -= H; r.x = rand() * W; } }
    if (mode === 'ready' || mode === 'over') { me.y = 230 + Math.sin(t * 1.6) * 6; return; }

    // your kite: follow the finger (or arrows), with the wind nudging it when you let go
    if (keys.has('ArrowLeft')) me.tx -= 280 * dt;
    if (keys.has('ArrowRight')) me.tx += 280 * dt;
    if (keys.has('ArrowUp')) me.ty -= 220 * dt;
    if (keys.has('ArrowDown')) me.ty += 220 * dt;
    if (!held && !keys.size) me.tx += wind.x * 1.2 * dt;
    me.tx = clamp(me.tx, 14, W - 14);
    me.ty = clamp(me.ty, TOP, LOW);

    if (mode === 'down') {
      downT += dt;
      me.vy += 160 * dt; me.vx += (wind.x * 6 - me.vx) * dt;
      me.x += me.vx * dt; me.y += me.vy * dt; me.spin += dt * 5;
      if (downT > 1.4) {
        if (kitesLeft <= 0) {
          mode = 'over';
          game.stop();
          end({ value: cuts, text: tpl(s('arcade.kite_result'), { n: fmt(cuts), w: fmt(wave) }) });
          return;
        }
        Object.assign(me, { x: HAND[0], y: LOW, vx: 0, vy: -120, tx: HAND[0], ty: 230, px: HAND[0], py: 230, falling: false, spin: 0, saw: 0 });
        mode = 'fly';
        safeT = 1.6;
      }
    } else {
      stepKite(me, me.tx, me.ty, 380, dt);
      // sawing is the hand's speed (finger or keys), never the kite drifting or re-launching
      const hand = Math.hypot(me.tx - me.px, me.ty - me.py) / dt;
      me.px = me.tx; me.py = me.ty;
      // pointer moves arrive at ~60 Hz against 120 Hz steps, so smooth first, then cap
      me.saw = Math.min(600, me.saw + (hand - me.saw) * Math.min(1, dt * 8));
      safeT = Math.max(0, safeT - dt);
    }

    // rivals: drift in, then hunt for your string
    for (let i = spawnQ.length - 1; i >= 0; i--) { spawnQ[i] -= dt; if (spawnQ[i] <= 0) { spawnQ.splice(i, 1); spawnRival(); } }
    const mine = stringPath(HAND, [me.x, me.y], drift, 12);
    for (const r of rivals) {
      if (r.state === 'fall') {
        r.vy = Math.min(r.vy + 70 * dt, 90); r.vx += (wind.x * 5 - r.vx) * dt;
        r.x += r.vx * dt; r.y += r.vy * dt; r.spin += dt * 3;
        continue;
      }
      if (tangle?.rival === r) {
        stepKite(r, r.x + Math.sin(t * 13) * 3, r.y, 40, dt);
        continue;
      }
      // aim at a point partway down your string, away from your kite itself
      const aim = mine[7];
      const wob = Math.sin(t * 1.3 + r.wob) * 40;
      let tx = aim[0] + wob, ty = clamp(aim[1] - 30, TOP + 10, LOW - 40);
      if (Math.hypot(r.x - me.x, r.y - me.y) < 46) { tx = r.x + (r.x - me.x); ty = r.y + (r.y - me.y); }
      const dx = tx - r.x, dy = ty - r.y, d = Math.hypot(dx, dy) || 1;
      const sp = Math.min(r.speed, d * 3);
      r.vx += ((dx / d) * sp + wind.x * 2 - r.vx) * Math.min(1, dt * 2.5);
      r.vy += ((dy / d) * sp - r.vy) * Math.min(1, dt * 2.5);
      r.x = clamp(r.x + r.vx * dt, -30, W + 30);
      r.y = clamp(r.y + r.vy * dt, TOP, LOW - 20);
    }
    rivals = rivals.filter((r) => r.y < H + 40 && r.x > -80 && r.x < W + 80);

    if (mode !== 'fly') return;

    // tangles
    if (!tangle && safeT <= 0) {
      for (const r of rivals) {
        if (r.state !== 'fly' || r.x < 0 || r.x > W) continue;
        if (crossAt(mine, stringPath(r.hand, [r.x, r.y], drift, 12))) {
          tangle = { rival: r, meter: 0 };
          sfx('clack');
          break;
        }
      }
    }
    if (tangle) {
      const res = fight(tangle.meter, me.saw, tangle.rival.power, dt);
      tangle.meter = res.meter;
      if (res.result === 'cut') cut(tangle.rival);
      else if (res.result === 'lost') lose();
    }

    if (!spawnQ.length && !rivals.some((r) => r.state === 'fly')) {
      between += dt;
      if (between > 1.4) { between = 0; nextWave(); }
    }
  }

  // ---------- drawing ----------
  function drawSunMoon(ctx) {
    ctx.fillStyle = night ? '#f4f1de' : ph === 'dusk' || ph === 'dawn' ? '#ffcf8a' : '#fff3b0';
    ctx.beginPath(); ctx.arc(night ? 290 : 70, night ? 70 : 82, night ? 18 : 26, 0, Math.PI * 2); ctx.fill();
    if (night) { ctx.fillStyle = tone[0]; ctx.beginPath(); ctx.arc(298, 64, 16, 0, Math.PI * 2); ctx.fill(); }
  }

  function backdrop(ctx) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, tone[0]); g.addColorStop(1, tone[1]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    for (const st of stars) { ctx.globalAlpha = st.a; ctx.fillStyle = '#fff'; ctx.fillRect(st.x, st.y, 2, 2); }
    ctx.globalAlpha = 1;
    // sun or moon (hidden behind rain clouds)
    if (!wet || night) drawSunMoon(ctx);
    ctx.fillStyle = night ? 'rgba(180,190,230,0.18)' : wet ? 'rgba(220,225,235,0.8)' : 'rgba(255,255,255,0.75)';
    for (const c of clouds) {
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
      ctx.arc(c.x + c.r * 0.9, c.y + 4, c.r * 0.75, 0, Math.PI * 2);
      ctx.arc(c.x - c.r * 0.9, c.y + 6, c.r * 0.65, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function rooftops(ctx) {
    // a row of flat Dhaka roofs: water tanks, a dish, washing lines
    const roof = night ? '#151a2e' : '#6d5d52';
    const wall = night ? '#1d2440' : '#8c7a6b';
    const blocks = [[0, 486, 74], [70, 470, 64], [130, 500, 100], [226, 476, 70], [292, 492, 68]];
    for (const [x, y, w] of blocks) {
      ctx.fillStyle = wall; ctx.fillRect(x, y, w, H - y);
      ctx.fillStyle = roof; ctx.fillRect(x - 2, y - 6, w + 4, 8);
      ctx.fillStyle = night ? 'rgba(255,214,120,0.75)' : 'rgba(40,40,50,0.35)';
      for (let wx = x + 8; wx < x + w - 10; wx += 18) for (let wy = y + 14; wy < H; wy += 22) ctx.fillRect(wx, wy, 8, 10);
    }
    ctx.fillStyle = night ? '#232a48' : '#2f5d8a';
    ctx.fillRect(84, 446, 22, 24); ctx.fillRect(240, 452, 18, 24);
    ctx.fillStyle = night ? '#2a3152' : '#c9c2b8';
    ctx.beginPath(); ctx.ellipse(318, 480, 10, 6, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = night ? 'rgba(200,200,220,0.3)' : 'rgba(60,50,40,0.5)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(4, 468); ctx.quadraticCurveTo(36, 478, 66, 466); ctx.stroke();
    for (const [cx, col] of [[18, '#e85d75'], [34, '#3aa676'], [50, '#e0a13a']]) { ctx.fillStyle = col; ctx.fillRect(cx, 472, 8, 10); }
    // you, holding the reel (latai)
    ctx.fillStyle = night ? '#0c1020' : '#3b2a20';
    ctx.beginPath(); ctx.arc(HAND[0] - 8, 470, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(HAND[0] - 14, 477, 12, 23);
    ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(HAND[0] - 4, 482); ctx.lineTo(HAND[0], HAND[1] - 58); ctx.stroke();
    ctx.fillStyle = '#c98b3c';
    ctx.fillRect(HAND[0] - 2, 486, 10, 14);
  }

  function line(ctx, pts, colour, width) {
    ctx.strokeStyle = colour; ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (const p of pts.slice(1)) ctx.lineTo(p[0], p[1]);
    ctx.stroke();
  }

  function kite(ctx, x, y, paint, tilt, spin) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt + spin);
    // tassel
    ctx.fillStyle = paint[0];
    ctx.beginPath(); ctx.moveTo(0, 18); ctx.lineTo(-6, 30); ctx.lineTo(6, 30); ctx.closePath(); ctx.fill();
    // the square ghuri, split in two colours
    ctx.beginPath(); ctx.moveTo(0, -20); ctx.lineTo(18, 0); ctx.lineTo(0, 20); ctx.closePath();
    ctx.fillStyle = paint[0]; ctx.fill();
    ctx.beginPath(); ctx.moveTo(0, -20); ctx.lineTo(-18, 0); ctx.lineTo(0, 20); ctx.closePath();
    ctx.fillStyle = paint[1]; ctx.fill();
    // bamboo spine and bow
    ctx.strokeStyle = 'rgba(80,50,20,0.7)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(0, -20); ctx.lineTo(0, 20); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-18, 0); ctx.quadraticCurveTo(0, -9, 18, 0); ctx.stroke();
    ctx.restore();
  }

  function draw(ctx) {
    backdrop(ctx);
    const thread = night ? 'rgba(230,230,255,0.75)' : 'rgba(40,30,30,0.7)';
    for (const r of rivals) {
      if (r.state === 'fly') line(ctx, stringPath(r.hand, [r.x, r.y], drift, 12), thread, 1.1);
    }
    const mine = stringPath(HAND, [me.x, me.y], drift, 12);
    if (!me.falling) line(ctx, mine, night ? '#ffd1e3' : '#b3245a', 1.6);
    rooftops(ctx);
    for (const r of rivals) kite(ctx, r.x, r.y, r.paint, clamp(r.vx / 400, -0.5, 0.5), reduced ? 0 : r.spin);
    kite(ctx, me.x, me.y, MINE, clamp(me.vx / 500, -0.6, 0.6), reduced ? 0 : me.spin);
    if (safeT > 0 && Math.floor(t * 8) % 2 === 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(me.x, me.y, 26, 0, Math.PI * 2); ctx.stroke();
    }
    if (tangle) {
      const at = crossAt(mine, stringPath(tangle.rival.hand, [tangle.rival.x, tangle.rival.y], drift, 12));
      if (at) {
        ctx.fillStyle = '#fff59d';
        ctx.beginPath(); ctx.arc(at[0], at[1], 4 + (reduced ? 0 : Math.sin(t * 30) * 2), 0, Math.PI * 2); ctx.fill();
        if (!reduced && Math.random() < 0.5) fx.burst(at[0], at[1], '#fff59d', 1, 60);
      }
      // the tug-of-war meter
      const mx = 60, mw = W - 120, my = 18;
      ctx.fillStyle = 'rgba(10,8,30,0.6)';
      ctx.fillRect(mx - 4, my - 4, mw + 8, 20);
      ctx.fillStyle = tangle.meter >= 0 ? '#7cf7c4' : '#ff7a7a';
      const half = mw / 2;
      ctx.fillRect(mx + half + Math.min(0, tangle.meter * half), my, Math.abs(tangle.meter * half), 12);
      ctx.fillStyle = '#fff'; ctx.fillRect(mx + half - 1, my - 2, 2, 16);
      ctx.font = '800 15px Inter, "Hind Siliguri", system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText(s('arcade.saw'), W / 2, my + 20);
    }
    if (wet) {
      ctx.strokeStyle = 'rgba(210,225,255,0.4)'; ctx.lineWidth = 1.1;
      ctx.beginPath();
      for (const r of rain) { ctx.moveTo(r.x, r.y); ctx.lineTo(r.x + wind.x * 0.5, r.y + 12); }
      ctx.stroke();
    }
    // the wind sock
    ctx.fillStyle = night ? 'rgba(255,255,255,0.8)' : 'rgba(20,20,40,0.65)';
    ctx.font = '700 12px Inter, "Hind Siliguri", system-ui, sans-serif';
    ctx.textAlign = 'right'; ctx.textBaseline = 'top';
    ctx.fillText(`${wind.x >= 0 ? '→' : '←'} ${tpl(s('arcade.wind'), { n: fmt(Math.round(wind.ms)) })}`, W - 10, tangle ? 62 : 12);
    fx.draw(ctx);
    pops.draw(ctx);
    if (mode === 'ready') {
      ctx.fillStyle = 'rgba(10,8,30,0.55)';
      ctx.fillRect(30, H / 2 - 20, W - 60, 100);
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '800 20px Inter, "Hind Siliguri", system-ui, sans-serif';
      ctx.fillText(s('arcade.tap_start'), W / 2, H / 2 + 14);
      ctx.font = '600 13px Inter, "Hind Siliguri", system-ui, sans-serif';
      ctx.fillText(s('arcade.kite_controls'), W / 2, H / 2 + 46);
    }
  }

  let held = false;
  const game = canvasGame(stage, {
    width: W, height: H, label: s('arcade.kite'), update, draw,
    pointer(type, x, y) {
      if (type === 'down') { held = true; go(); }
      if (type === 'up') { held = false; return; }
      if (!held) return;
      me.tx = clamp(x, 14, W - 14);
      me.ty = clamp(y - 28, TOP, LOW);   // fly just above the finger so it stays visible
      if (type === 'down') { me.px = me.tx; me.py = me.ty; } // a new touch is a jump, not a saw
    },
    key(type, k) {
      if (type !== 'down') return false;
      if (k.startsWith('Arrow') || k === ' ' || k === 'Enter') { go(); return true; }
      return false;
    },
  });
  showHud();
  game.start();
  game.focus();

  return {
    stop() { game.stop(); },
    pause() { if (mode !== 'over') game.pause(); },
    resume() { if (mode !== 'over') game.start(); },
    relabel() { showHud(); },
  };
}
