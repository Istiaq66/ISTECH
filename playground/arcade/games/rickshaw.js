// Rickshaw Rush: pedal down a busy street. Swipe or tap the sides to change lane, swipe up
// or tap the middle to hop. Buses always block; potholes and cows can be hopped. Taka coins
// and close dodges add up; the street keeps speeding up.
import { W, H, LANES, PLAYER_Y, laneX, speedAt, makeRow, collide, scoreOf, BLOCKERS } from '../core/rickshaw.js';
import { canvasGame, particles, floaters } from './engine.js';

const ROW_GAP = 230;
const JUMP = 0.6;
const HOODS = ['#ff4fa3', '#2fbf71', '#ffb020', '#4f8cff'];

export function start(stage, { s, fmt, tpl, hud, rand, reduced, best, end, sfx, sky }) {
  const weather = sky?.() ?? null;
  const wet = weather && ['rain', 'thunder'].includes(weather.condition);
  const night = document.documentElement.dataset.phase === 'night';
  let mode = 'ready'; // ready · run · crashed · over
  let t = 0;
  let distance = 0;
  let coins = 0;
  let close = 0;
  let rowIndex = 0;
  let clearLane = 1;
  let sinceRow = ROW_GAP;
  let items = [];
  const player = { lane: 1, x: laneX(1), y: PLAYER_Y, jumping: false, jumpT: 0, switchedT: 9 };
  let crashT = 0;
  let scroll = 0;
  const rain = wet ? Array.from({ length: 60 }, () => ({ x: rand() * W, y: rand() * H })) : [];
  const fx = particles(reduced);
  const pops = floaters();

  const score = () => scoreOf({ distance, coins, close });
  const showHud = () => hud([
    ['arcade.score', fmt(score())],
    ['arcade.coins', fmt(coins)],
    ['arcade.best', fmt(best() ?? 0)],
  ]);

  function go() { if (mode === 'ready') { mode = 'run'; sfx('launch'); } }
  function move(d) {
    if (mode === 'ready') go();
    if (mode !== 'run') return;
    const lane = Math.max(0, Math.min(LANES - 1, player.lane + d));
    if (lane !== player.lane) { player.lane = lane; player.switchedT = 0; sfx('lane'); }
  }
  function hop() {
    if (mode === 'ready') { go(); return; }
    if (mode !== 'run' || player.jumping) return;
    player.jumping = true;
    player.jumpT = 0;
    sfx('jump');
  }

  function update(dt) {
    fx.update(dt);
    pops.update(dt);
    player.x += (laneX(player.lane) - player.x) * Math.min(1, dt * 18);
    for (const r of rain) { r.y += 700 * dt; r.x -= 120 * dt; if (r.y > H) { r.y -= H; r.x = rand() * W + 60; } }
    if (mode === 'crashed') {
      crashT += dt;
      if (crashT > 0.9) {
        mode = 'over';
        game.stop();
        end({ value: score(), text: tpl(s('arcade.rickshaw_result'), { n: fmt(score()), m: fmt(Math.floor(distance / 20)) }) });
      }
      return;
    }
    if (mode !== 'run') return;
    t += dt;
    const v = speedAt(t);
    const dy = v * dt;
    distance += dy;
    scroll = (scroll + dy) % 60;
    player.switchedT += dt;
    if (player.jumping) { player.jumpT += dt; if (player.jumpT >= JUMP) player.jumping = false; }

    sinceRow += dy;
    if (sinceRow >= ROW_GAP) {
      sinceRow -= ROW_GAP;
      const row = makeRow(rand, rowIndex++, clearLane);
      clearLane = row.clear;
      for (const it of row.items) items.push({ ...it, y: -80, skin: Math.floor(rand() * 4) });
    }
    for (const it of items) {
      const before = it.y;
      it.y += dy;
      // a dodge: a blocker slides past in the lane you just left
      if (BLOCKERS.includes(it.kind) && before < PLAYER_Y && it.y >= PLAYER_Y
        && Math.abs(it.lane - player.lane) === 1 && player.switchedT < 0.6) {
        close += 1;
        sfx('near');
        pops.add(player.x, PLAYER_Y - 50, s('arcade.close_call'), '#7cf7c4');
      }
      const hit = collide(player, it);
      if (hit === 'coin' && !it.taken) {
        it.taken = true;
        coins += 1;
        sfx('coin');
        fx.burst(it.x ?? laneX(it.lane), it.y, '#ffd24d', 8, 90);
        pops.add(laneX(it.lane), it.y - 20, '+৳', '#ffd24d');
      } else if (hit === 'crash') {
        mode = 'crashed';
        crashT = 0;
        sfx('crash');
        game.shake(reduced ? 0 : 10, 0.35);
        fx.burst(player.x, PLAYER_Y, '#ff6b6b', 18, 160);
        break;
      }
    }
    items = items.filter((it) => it.y < H + 140 && !it.taken);
    showHud();
  }

  // ---------- drawing ----------
  function street(ctx) {
    ctx.fillStyle = '#c7b498';
    ctx.fillRect(0, 0, W, H);
    // shopfronts with awnings sliding past on both sides
    for (let y = -60 + (scroll * 2) % 120 - 60; y < H + 60; y += 120) {
      for (const [x, flip] of [[0, false], [W - 34, true]]) {
        const hue = Math.abs(Math.floor((y - scroll * 2) / 120)) % 4;
        ctx.fillStyle = ['#e85d75', '#3aa676', '#e0a13a', '#5b7be0'][hue];
        ctx.fillRect(x, y, 34, 70);
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        for (let i = 0; i < 4; i++) ctx.fillRect(flip ? x + 4 : x + 24, y + 4 + i * 17, 6, 10);
      }
    }
    ctx.fillStyle = '#9c8a70';
    ctx.fillRect(34, 0, 6, H);
    ctx.fillRect(W - 40, 0, 6, H);
    ctx.fillStyle = '#3a3d46';
    ctx.fillRect(40, 0, W - 80, H);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    for (const x of [135, 225]) for (let y = -60 + scroll; y < H; y += 60) ctx.fillRect(x - 2, y, 4, 30);
    if (wet) {
      ctx.fillStyle = 'rgba(160,190,230,0.16)';
      for (let y = (scroll * 2) % 180 - 180; y < H; y += 180) {
        ctx.beginPath(); ctx.ellipse(58, y, 14, 30, 0, 0, Math.PI * 2); ctx.ellipse(W - 58, y + 90, 14, 30, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  function bus(ctx, x, y, skin) {
    const c = ['#d64541', '#2f8f5b', '#1f6fb2', '#c9772b'][skin];
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(x - 24, y - 58, 52, 124);
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - 28, y - 62, 56, 124, 8) : ctx.rect(x - 28, y - 62, 56, 124); ctx.fill();
    ctx.fillStyle = '#f2e6c9';
    ctx.fillRect(x - 28, y - 10, 56, 8);
    ctx.fillStyle = '#1b2433';
    for (let i = 0; i < 5; i++) { ctx.fillRect(x - 25, y - 52 + i * 20, 6, 14); ctx.fillRect(x + 19, y - 52 + i * 20, 6, 14); }
    ctx.fillRect(x - 20, y + 48, 40, 10);
    ctx.fillStyle = '#ffe08a';
    ctx.fillRect(x - 22, y + 58, 8, 4); ctx.fillRect(x + 14, y + 58, 8, 4);
  }

  function cow(ctx, x, y) {
    ctx.fillStyle = '#f4efe6';
    ctx.beginPath(); ctx.ellipse(x, y, 16, 24, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7a4a2a';
    ctx.beginPath(); ctx.ellipse(x - 6, y - 6, 6, 8, 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x + 7, y + 9, 5, 6, -0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e9dccb';
    ctx.beginPath(); ctx.ellipse(x, y + 28, 9, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#d9c9a8'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x - 7, y + 22); ctx.lineTo(x - 13, y + 16); ctx.moveTo(x + 7, y + 22); ctx.lineTo(x + 13, y + 16); ctx.stroke();
    ctx.fillStyle = '#c58f8f';
    ctx.beginPath(); ctx.ellipse(x, y + 34, 5, 3, 0, 0, Math.PI * 2); ctx.fill();
  }

  function pothole(ctx, x, y) {
    ctx.fillStyle = '#23252c';
    ctx.beginPath(); ctx.ellipse(x, y, 26, 15, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#55585f'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = wet ? 'rgba(140,180,230,0.5)' : 'rgba(90,100,120,0.35)';
    ctx.beginPath(); ctx.ellipse(x - 5, y - 3, 12, 5, 0, 0, Math.PI * 2); ctx.fill();
  }

  function coin(ctx, x, y) {
    ctx.fillStyle = '#ffd24d';
    ctx.beginPath(); ctx.arc(x, y, 12, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#c99a1a'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#8a6410';
    ctx.font = '800 14px "Hind Siliguri", Inter, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('৳', x, y + 1);
  }

  function rickshaw(ctx, x, y, lift) {
    const sc = 1 + lift * 0.28;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(x + lift * 10, y + 6 + lift * 10, 24, 34, 0, 0, Math.PI * 2); ctx.fill();
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sc, sc);
    ctx.fillStyle = '#1d1d22';
    ctx.fillRect(-3, -44, 6, 16);
    ctx.fillRect(-26, 8, 7, 20); ctx.fillRect(19, 8, 7, 20);
    ctx.fillStyle = '#7a7f8a';
    ctx.fillRect(-2, -30, 4, 26);
    ctx.fillStyle = '#5a3a24';
    ctx.beginPath(); ctx.arc(0, -24, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f2f2f2';
    ctx.fillRect(-9, -20, 18, 6);
    // the painted hood
    ctx.fillStyle = HOODS[0];
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-20, -4, 40, 40, 10) : ctx.rect(-20, -4, 40, 40); ctx.fill();
    for (let i = 0; i < 4; i++) { ctx.fillStyle = HOODS[(i + 1) % 4]; ctx.fillRect(-20, 2 + i * 8, 40, 3); }
    ctx.fillStyle = '#ffd24d';
    ctx.beginPath(); ctx.arc(0, 16, 4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function draw(ctx) {
    street(ctx);
    for (const it of items) {
      const x = laneX(it.lane);
      if (it.kind === 'bus') bus(ctx, x, it.y, it.skin);
      else if (it.kind === 'cow') cow(ctx, x, it.y);
      else if (it.kind === 'pothole') pothole(ctx, x, it.y);
      else coin(ctx, x, it.y);
    }
    const lift = player.jumping ? Math.sin((player.jumpT / JUMP) * Math.PI) : 0;
    if (night) {
      ctx.fillStyle = 'rgba(6,10,30,0.42)';
      ctx.fillRect(0, 0, W, H);
      const g = ctx.createRadialGradient(player.x, PLAYER_Y - 120, 10, player.x, PLAYER_Y - 120, 160);
      g.addColorStop(0, 'rgba(255,240,190,0.32)'); g.addColorStop(1, 'rgba(255,240,190,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
    rickshaw(ctx, player.x, PLAYER_Y, lift);
    if (wet) {
      ctx.strokeStyle = 'rgba(200,220,255,0.35)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (const r of rain) { ctx.moveTo(r.x, r.y); ctx.lineTo(r.x - 4, r.y + 14); }
      ctx.stroke();
    }
    fx.draw(ctx);
    pops.draw(ctx);
    if (mode === 'ready') {
      ctx.fillStyle = 'rgba(10,8,30,0.55)';
      ctx.fillRect(40, H / 2 - 60, W - 80, 100);
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '800 20px Inter, "Hind Siliguri", system-ui, sans-serif';
      ctx.fillText(s('arcade.tap_start'), W / 2, H / 2 - 24);
      ctx.font = '600 13px Inter, "Hind Siliguri", system-ui, sans-serif';
      ctx.fillText(s('arcade.rickshaw_controls'), W / 2, H / 2 + 8);
    }
  }

  let down = null;
  const game = canvasGame(stage, {
    width: W, height: H, label: s('arcade.rickshaw'), update, draw,
    pointer(type, x, y) {
      if (type === 'down') { down = { x, y }; return; }
      if (type !== 'up' || !down) return;
      const dx = x - down.x, dy = y - down.y;
      down = null;
      if (Math.abs(dx) > 28 && Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 1 : -1);
      else if (dy < -28) hop();
      else if (x < W / 3) move(-1);
      else if (x > (2 * W) / 3) move(1);
      else hop();
    },
    key(type, k) {
      if (type !== 'down') return false;
      if (k === 'ArrowLeft') move(-1);
      else if (k === 'ArrowRight') move(1);
      else if (k === 'ArrowUp' || k === ' ' || k === 'Enter') hop();
      else return false;
      return true;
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
