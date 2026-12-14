// Carrom against the computer. You play white from the bottom baseline: slide the striker
// along the line, then pull back anywhere on the board and let go to shoot. Pocket your own
// piece to shoot again; the queen is worth three; pocketing the striker gives one back.
import {
  BOARD, POCKETS, BASE, aimFromPull, rack, striker, shoot, step, moving, afterShot, aiShot, scoreFor,
} from '../core/carrom.js';
import { canvasGame, floaters } from './engine.js';

const W = 360;
const H = 450;
const SHOTS_MAX = 60;

export function start(stage, { s, fmt, tpl, hud, rand, best, end, sfx }) {
  let pieces = rack();
  let st = { turn: 'player', pocketed: { player: [], ai: [] }, queen: null };
  let mode = 'aim'; // aim · rolling · ai · over
  let strk = striker(180, 'player');
  let drag = null; // { kind: 'slide' | 'aim', x, y }
  let aim = null; // { angle, power, ok }
  let shots = 0;
  let aiTimer = 0;
  let before = null;
  let message = '';
  const pops = floaters();

  const showHud = () => hud([
    ['arcade.you', fmt(st.pocketed.player.length + (st.queen === 'player' ? 3 : 0))],
    ['arcade.computer', fmt(st.pocketed.ai.length + (st.queen === 'ai' ? 3 : 0))],
    ['arcade.best', fmt(best() ?? 0)],
  ]);

  function freeSpot() {
    for (let r = 0; r < 120; r += 6) {
      for (let a = 0; a < Math.PI * 2; a += 0.5) {
        const x = 180 + Math.cos(a) * r, y = 180 + Math.sin(a) * r;
        if (pieces.every((p) => p.in || Math.hypot(p.x - x, p.y - y) > p.r + 10)) return [x, y];
      }
    }
    return [180, 180];
  }

  function fire(shot) {
    shots += 1;
    before = pieces.map((p) => p.in);
    strk = shoot(strk, shot);
    mode = 'rolling';
    aim = null;
    sfx('strike');
  }

  function finishShot() {
    const all = [...pieces, strk];
    const kinds = [];
    all.forEach((p, i) => {
      if (p.in && !(i < before.length && before[i])) {
        kinds.push(p.kind);
        if (p.kind !== 'striker') pops.add(p.x, p.y, p.kind === 'queen' ? s('arcade.queen') : '+1', p.kind === 'white' ? '#fff' : p.kind === 'queen' ? '#ff8a7a' : '#c9b6ff');
      }
    });
    if (kinds.includes('striker')) message = s('arcade.foul');
    const who = st.turn;
    st = afterShot(st, kinds);
    if (st.returned) {
      const back = pieces.find((p) => p.in && p.kind === st.returned);
      if (back) { const [x, y] = freeSpot(); Object.assign(back, { in: false, x, y, vx: 0, vy: 0 }); }
    }
    // the queen can't come back once taken; a pocketed queen by the other side stays theirs
    const whites = st.pocketed.player.length, blacks = st.pocketed.ai.length;
    showHud();
    if (whites >= 6 || blacks >= 6 || shots >= SHOTS_MAX) {
      const won = whites >= 6 || (shots >= SHOTS_MAX && whites > blacks);
      mode = 'over';
      sfx(won ? 'win' : 'lose');
      const value = scoreFor(st, won);
      setTimeout(() => { game.stop(); end({ value, text: `${s(won ? 'arcade.carrom_won' : 'arcade.carrom_lost')} · ${tpl(s('arcade.carrom_result'), { n: fmt(value) })}`, keepStage: true }); }, 700);
      return;
    }
    if (st.turn !== who) message = s(st.turn === 'player' ? 'arcade.your_turn' : 'arcade.thinking');
    else if (!message) message = s('arcade.again_turn');
    strk = striker(st.turn === 'player' ? strk.x : 180, st.turn);
    if (st.turn === 'player') { mode = 'aim'; }
    else { mode = 'ai'; aiTimer = 0.8; }
  }

  function update(dt, keys) {
    pops.update(dt);
    if (mode === 'aim') {
      if (keys.has('ArrowLeft')) strk = striker(strk.x - 120 * dt, 'player');
      if (keys.has('ArrowRight')) strk = striker(strk.x + 120 * dt, 'player');
      if (keys.has('ArrowUp') || keys.has('ArrowDown')) {
        const a = aim?.angle ?? -Math.PI / 2;
        // turns all the way round, so you can also play back at pieces behind your baseline
        const na = a + (keys.has('ArrowUp') ? -1.4 : 1.4) * dt;
        aim = { angle: na, power: aim?.power ?? 0.6, ok: true };
      }
      if (keys.has(' ') && aim) aim = { ...aim, power: Math.min(1, aim.power + 0.9 * dt) };
    }
    if (mode === 'ai') {
      aiTimer -= dt;
      if (aiTimer <= 0 && !aim) {
        const shot = aiShot(pieces, rand);
        aim = { angle: shot.angle, power: shot.power, ok: true, x: shot.x, t: 0 };
      }
      if (aim) {
        aim.t += dt;
        strk = striker(strk.x + (aim.x - strk.x) * Math.min(1, dt * 6), 'ai');
        if (aim.t > 0.8) fire({ angle: aim.angle, power: aim.power });
      }
    }
    if (mode === 'rolling') {
      const all = step([...pieces, strk], dt);
      for (const p of all) if (p.in && !p.sounded) { p.sounded = true; sfx('pocket'); }
      strk = all.pop();
      pieces = all;
      if (!moving([...pieces, strk])) finishShot();
    }
  }

  // ---------- drawing ----------
  function boardArt(ctx) {
    ctx.fillStyle = '#4a2a17';
    ctx.fillRect(0, 0, 360, 360);
    ctx.fillStyle = '#6b3e22';
    ctx.fillRect(6, 6, 348, 348);
    ctx.fillStyle = '#f1d9a8';
    ctx.fillRect(BOARD.min, BOARD.min, BOARD.max - BOARD.min, BOARD.max - BOARD.min);
    ctx.strokeStyle = 'rgba(160,110,60,0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let y = 24; y < 340; y += 7) { ctx.moveTo(BOARD.min, y); ctx.bezierCurveTo(120, y + 3, 240, y - 3, BOARD.max, y + 1); }
    ctx.stroke();
    ctx.strokeStyle = '#7a4a2a';
    ctx.lineWidth = 1.4;
    // four baselines with red end circles
    const lines = [[BASE.player.y, 'h'], [BASE.ai.y, 'h'], [BASE.ai.y, 'v'], [BASE.player.y, 'v']];
    for (const [v, dir] of lines) {
      ctx.beginPath();
      if (dir === 'h') { ctx.moveTo(BASE.minX, v - 6); ctx.lineTo(BASE.maxX, v - 6); ctx.moveTo(BASE.minX, v + 6); ctx.lineTo(BASE.maxX, v + 6); }
      else { ctx.moveTo(v - 6, BASE.minX); ctx.lineTo(v - 6, BASE.maxX); ctx.moveTo(v + 6, BASE.minX); ctx.lineTo(v + 6, BASE.maxX); }
      ctx.stroke();
      ctx.fillStyle = '#c0392b';
      for (const e of [BASE.minX, BASE.maxX]) {
        ctx.beginPath();
        if (dir === 'h') ctx.arc(e, v, 6, 0, Math.PI * 2); else ctx.arc(v, e, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // corner arrows toward the pockets
    ctx.beginPath();
    for (const [px, py] of POCKETS) {
      const sx = px < 180 ? 1 : -1, sy = py < 180 ? 1 : -1;
      ctx.moveTo(px + sx * 34, py + sy * 34); ctx.lineTo(px + sx * 90, py + sy * 90);
      ctx.moveTo(px + sx * 34, py + sy * 34); ctx.lineTo(px + sx * 44, py + sy * 34);
      ctx.moveTo(px + sx * 34, py + sy * 34); ctx.lineTo(px + sx * 34, py + sy * 44);
    }
    ctx.stroke();
    // centre: rings and an eight-petal flower
    ctx.beginPath(); ctx.arc(180, 180, 46, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(180, 180, 12, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(192,57,43,0.18)';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath(); ctx.ellipse(180 + Math.cos(a) * 28, 180 + Math.sin(a) * 28, 13, 5, a, 0, Math.PI * 2); ctx.fill();
    }
    for (const [px, py] of POCKETS) {
      ctx.fillStyle = '#1a120c';
      ctx.beginPath(); ctx.arc(px, py, 14, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#b88a4a'; ctx.lineWidth = 2; ctx.stroke();
      ctx.strokeStyle = '#7a4a2a'; ctx.lineWidth = 1.4;
    }
  }

  function disc(ctx, p) {
    if (p.in) return;
    const fill = { white: '#fbf3df', black: '#2b2320', queen: '#c0392b', striker: '#f4f1ea' }[p.kind];
    const ring = { white: '#c9b48a', black: '#6b5a50', queen: '#7d1d13', striker: '#1e9be6' }[p.kind];
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath(); ctx.arc(p.x + 1.5, p.y + 2, p.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = fill;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = ring; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r - 3, 0, Math.PI * 2); ctx.stroke();
  }

  function draw(ctx) {
    ctx.fillStyle = '#120c2b';
    ctx.fillRect(0, 0, W, H);
    boardArt(ctx);
    for (const p of pieces) disc(ctx, p);
    if (aim && (mode === 'aim' || mode === 'ai')) {
      const len = 40 + aim.power * 160;
      ctx.strokeStyle = aim.ok ? 'rgba(30,155,230,0.9)' : 'rgba(230,60,60,0.9)';
      ctx.lineWidth = 2.5;
      ctx.save();
      // keep the guide on the playing surface, even when aiming back down past the baseline
      ctx.beginPath(); ctx.rect(BOARD.min, BOARD.min, BOARD.max - BOARD.min, BOARD.max - BOARD.min); ctx.clip();
      ctx.setLineDash([6, 6]);
      ctx.beginPath(); ctx.moveTo(strk.x, strk.y); ctx.lineTo(strk.x + Math.cos(aim.angle) * len, strk.y + Math.sin(aim.angle) * len); ctx.stroke();
      ctx.restore();
    }
    disc(ctx, strk);
    pops.draw(ctx);

    // the panel under the board: whose turn, the power bar
    ctx.fillStyle = '#f3eefe';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 15px Inter, "Hind Siliguri", system-ui, sans-serif';
    const line = mode === 'aim' ? (message || s('arcade.your_turn')) : mode === 'ai' ? s('arcade.thinking') : mode === 'rolling' ? '' : '';
    ctx.fillText(line, W / 2, 382);
    ctx.font = '500 12px Inter, "Hind Siliguri", system-ui, sans-serif';
    ctx.fillStyle = '#b7acd9';
    if (mode === 'aim') ctx.fillText(s('arcade.carrom_controls'), W / 2, 404);
    const p = aim?.power ?? 0;
    ctx.fillStyle = '#241b52';
    ctx.fillRect(60, 424, 240, 10);
    ctx.fillStyle = p > 0.8 ? '#ff6b6b' : p > 0.5 ? '#ffd24d' : '#7cf7c4';
    ctx.fillRect(60, 424, 240 * p, 10);
  }

  const game = canvasGame(stage, {
    width: W, height: H, label: s('arcade.carrom'), update, draw,
    pointer(type, x, y) {
      if (mode !== 'aim') return;
      if (type === 'down') {
        message = '';
        const onStriker = Math.hypot(x - strk.x, y - strk.y) < 26;
        drag = { kind: onStriker ? 'slide' : 'aim', x, y };
        return;
      }
      if (!drag) return;
      if (type === 'move') {
        if (drag.kind === 'slide') {
          if (Math.abs(y - BASE.player.y) > 30) { drag = { kind: 'aim', x: strk.x, y: strk.y }; }
          else { strk = striker(x, 'player'); return; }
        }
        // pull back like a slingshot: the shot goes the other way
        aim = aimFromPull(drag, { x, y });
        return;
      }
      if (type === 'up') {
        const a = aim;
        drag = null;
        if (a && a.ok) fire(a);
        else aim = null;
      }
    },
    key(type, k) {
      if (mode !== 'aim') return false;
      if (type === 'down' && !aim && (k === 'ArrowUp' || k === 'ArrowDown' || k === ' ')) aim = { angle: -Math.PI / 2, power: 0.2, ok: true };
      if (type === 'up' && k === ' ' && aim) { fire(aim); return true; }
      return ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(k);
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
