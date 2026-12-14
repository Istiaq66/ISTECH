// Firewall: keep the malware out. Slide the firewall, bounce the packet ball, smash blocks.
// Power-ups: more balls, a wider firewall, a slower ball. Three lives, endless levels.
import { W, H, PADDLE_Y, PADDLE_H, levelFor, newBall, stepBall, points } from '../core/firewall.js';
import { canvasGame, particles, floaters } from './engine.js';

const POWERS = ['multi', 'wide', 'slow'];
const POWER_COLOUR = { multi: '#4ff0ff', wide: '#7cf7c4', slow: '#c38bff' };
const BRICK = { 1: '#ff6b6b', 2: '#c38bff', p: '#ffd24d', '#': '#5a6380' };

export function start(stage, { s, fmt, tpl, hud, rand, reduced, best, end, sfx }) {
  let level = 0;
  let lives = 3;
  let score = 0;
  let bricks = levelFor(0, rand);
  const paddle = { x: W / 2, w: 72 };
  let target = W / 2;
  let balls = [];
  let caps = [];
  let wideT = 0;
  let slowT = 0;
  let mode = 'serve'; // serve · play · between · over
  let betweenT = 0;
  const fx = particles(reduced);
  const pops = floaters();

  const showHud = () => hud([
    ['arcade.score', fmt(score)],
    ['arcade.level', fmt(level + 1)],
    ['arcade.lives', fmt(lives)],
  ]);

  function launch() {
    if (mode !== 'serve') return;
    balls = [newBall(paddle, level)];
    mode = 'play';
    sfx('launch');
  }

  function loseLife() {
    lives -= 1;
    sfx('lose');
    game.shake(reduced ? 0 : 8);
    caps = [];
    wideT = slowT = 0;
    if (lives <= 0) {
      mode = 'over';
      showHud();
      game.stop();
      end({ value: score, text: tpl(s('arcade.firewall_result'), { n: fmt(score), level: fmt(level + 1) }) });
      return;
    }
    mode = 'serve';
    showHud();
  }

  function power(type) {
    sfx('power');
    pops.add(paddle.x, PADDLE_Y - 18, s(`arcade.fw_${type}`), POWER_COLOUR[type]);
    if (type === 'wide') wideT = 12;
    if (type === 'slow') slowT = 8;
    if (type === 'multi') {
      const extra = [];
      for (const b of balls) {
        for (const a of [-0.35, 0.35]) {
          if (balls.length + extra.length >= 6) break;
          const c = Math.cos(a), sn = Math.sin(a);
          extra.push({ ...b, vx: b.vx * c - b.vy * sn, vy: b.vx * sn + b.vy * c });
        }
      }
      balls.push(...extra);
    }
  }

  function update(dt, keys) {
    if (keys.has('ArrowLeft')) target -= 420 * dt;
    if (keys.has('ArrowRight')) target += 420 * dt;
    wideT = Math.max(0, wideT - dt);
    slowT = Math.max(0, slowT - dt);
    paddle.w = wideT > 0 ? 112 : 72;
    target = Math.max(paddle.w / 2, Math.min(W - paddle.w / 2, target));
    paddle.x += (target - paddle.x) * Math.min(1, dt * 28);
    fx.update(dt);
    pops.update(dt);

    if (mode === 'between') {
      betweenT -= dt;
      if (betweenT <= 0) { mode = 'serve'; }
      return;
    }
    if (mode !== 'play') return;

    const bdt = slowT > 0 ? dt * 0.7 : dt;
    const kept = [];
    for (const ball of balls) {
      const r = stepBall(ball, bdt, { bricks, paddle });
      bricks = r.bricks;
      if (r.paddleHit) sfx('paddle');
      for (const j of r.hits) {
        const k = bricks[j];
        if (k.hp === Infinity) { sfx('steel'); continue; }
        if (k.hp > 0) { score += 10; sfx('hit'); continue; }
        const pts = points(k.kind);
        score += pts;
        sfx('break');
        fx.burst(k.x + k.w / 2, k.y + k.h / 2, BRICK[k.kind], 12);
        pops.add(k.x + k.w / 2, k.y, `+${fmt(pts)}`, '#fff');
        if (k.kind === 'p' || rand() < 0.06) caps.push({ x: k.x + k.w / 2, y: k.y + k.h, type: POWERS[Math.floor(rand() * POWERS.length)] });
      }
      if (!r.lost) kept.push(r.ball);
    }
    balls = kept;
    bricks = bricks.filter((k) => k.hp > 0);

    for (const c of caps) c.y += 130 * dt;
    caps = caps.filter((c) => {
      if (c.y > H + 20) return false;
      if (c.y >= PADDLE_Y - 6 && c.y <= PADDLE_Y + PADDLE_H + 6 && Math.abs(c.x - paddle.x) <= paddle.w / 2 + 12) { power(c.type); return false; }
      return true;
    });

    if (!bricks.some((k) => k.hp !== Infinity)) {
      score += 200 * (level + 1);
      sfx('level');
      level += 1;
      bricks = levelFor(level, rand);
      balls = [];
      caps = [];
      mode = 'between';
      betweenT = 1.4;
      showHud();
      return;
    }
    if (!balls.length) { loseLife(); return; }
    showHud();
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h);
  }

  function draw(ctx) {
    ctx.fillStyle = '#0b0f24';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(79,240,255,0.06)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 30) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
    for (let y = 0; y <= H; y += 30) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
    ctx.stroke();

    for (const k of bricks) {
      const damaged = k.kind === '2' && k.hp === 1;
      ctx.fillStyle = damaged ? '#8e5fd6' : BRICK[k.kind];
      roundRect(ctx, k.x, k.y, k.w, k.h, 3);
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(k.x, k.y + k.h - 4, k.w, 4);
      ctx.strokeStyle = 'rgba(11,15,36,0.75)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (k.kind === '#') { for (let i = -k.h; i < k.w; i += 8) { ctx.moveTo(k.x + i, k.y + k.h); ctx.lineTo(k.x + i + k.h, k.y); } }
      else if (k.kind === 'p') { ctx.moveTo(k.x + k.w / 2 - 5, k.y + 7); ctx.lineTo(k.x + k.w / 2 + 5, k.y + 7); ctx.moveTo(k.x + k.w / 2, k.y + 2); ctx.lineTo(k.x + k.w / 2, k.y + 12); }
      else { ctx.arc(k.x + k.w / 2 - 5, k.y + 7, 1.5, 0, Math.PI * 2); ctx.moveTo(k.x + k.w / 2 + 6.5, k.y + 7); ctx.arc(k.x + k.w / 2 + 5, k.y + 7, 1.5, 0, Math.PI * 2); }
      if (damaged) { ctx.moveTo(k.x + 6, k.y + 2); ctx.lineTo(k.x + 14, k.y + 10); ctx.lineTo(k.x + 10, k.y + 14); }
      ctx.stroke();
    }

    for (const c of caps) {
      ctx.fillStyle = POWER_COLOUR[c.type];
      roundRect(ctx, c.x - 14, c.y - 7, 28, 14, 7);
      ctx.fill();
      ctx.fillStyle = '#0b0f24';
      ctx.font = '800 10px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText({ multi: '•••', wide: '<>', slow: '~' }[c.type], c.x, c.y + 0.5);
    }

    // the firewall
    ctx.save();
    if (!reduced) { ctx.shadowColor = '#4ff0ff'; ctx.shadowBlur = 14; }
    ctx.fillStyle = wideT > 0 ? '#7cf7c4' : '#4ff0ff';
    roundRect(ctx, paddle.x - paddle.w / 2, PADDLE_Y, paddle.w, PADDLE_H, 6);
    ctx.fill();
    ctx.restore();

    const shown = mode === 'serve' ? [{ x: paddle.x, y: PADDLE_Y - 7, r: 6 }] : balls;
    ctx.save();
    if (!reduced) { ctx.shadowColor = '#fff'; ctx.shadowBlur = 10; }
    ctx.fillStyle = slowT > 0 ? '#e3d2ff' : '#fff';
    for (const b of shown) { ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();

    fx.draw(ctx);
    pops.draw(ctx);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (mode === 'serve') {
      ctx.fillStyle = 'rgba(243,238,254,0.85)';
      ctx.font = '700 15px Inter, "Hind Siliguri", system-ui, sans-serif';
      ctx.fillText(s('arcade.tap_launch'), W / 2, PADDLE_Y - 60);
    }
    if (mode === 'between') {
      ctx.fillStyle = '#ffd24d';
      ctx.font = '800 28px Inter, "Hind Siliguri", system-ui, sans-serif';
      ctx.fillText(`${s('arcade.level')} ${fmt(level + 1)}`, W / 2, H / 2 + 60);
    }
  }

  const game = canvasGame(stage, {
    width: W, height: H, label: s('arcade.firewall'),
    update, draw,
    pointer(type, x) {
      if (type === 'down' || type === 'move') target = x;
      if (type === 'up' && mode === 'serve') launch();
    },
    key(type, k) {
      if (type === 'down' && (k === ' ' || k === 'Enter' || k === 'ArrowUp')) { launch(); return true; }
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
