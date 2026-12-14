// Para Dokhol (পাড়া দখল): a night-time Dhaka neighbourhood seen from above. Every rooftop has a
// crowd that grows while someone holds it. Drag from one of your roofs to another (or tap one,
// then the other) to send half the crowd; more of you than them takes the roof. Take every roof
// the rival holds to clear the map; the next map is harder. Score: maps taken.
import { W, H, R, ME, RIVAL, FREE, makeLevel, send, step, aiMove, outcome } from '../core/dokhol.js';
import { canvasGame, particles, floaters } from './engine.js';

const INK = { [ME]: '#9dff6b', [RIVAL]: '#ff5a7a', [FREE]: '#8d93ad' };
const FONT = 'Inter, "Hind Siliguri", system-ui, sans-serif';

export function start(stage, { s, fmt, tpl, hud, rand, reduced, best, end, sfx }) {
  let mode = 'ready';     // ready · play · taken (a breather) · lost (a moment) · over
  let level = 1;
  let cleared = 0;
  let map = makeLevel(level, rand);
  let aiT = 0;
  let pauseT = 0;         // the breather between maps
  let t = 0;
  let pick = -1;          // the roof you are sending from
  let cursor = 0;         // the keyboard's roof
  let drag = null;        // { x, y, from } while a finger is down
  let keyed = false;      // the keyboard is in use: show its cursor
  const fx = particles(reduced);
  const pops = floaters();
  // the alleys between roofs never change during a map, so they are drawn once per map
  let alleys = lanes(map.roofs);
  const windows = Array.from({ length: 70 }, () => ({ x: rand() * W, y: 40 + rand() * (H - 40), on: rand() < 0.5 }));

  const showHud = () => hud([
    ['arcade.level', fmt(level)],
    ['arcade.maps', fmt(cleared)],
    ['arcade.best', fmt(best() ?? 0)],
  ]);

  function lanes(roofs) {
    // join each roof to its two nearest neighbours: the lanes squads seem to walk
    const out = [];
    roofs.forEach((a, i) => {
      roofs.map((b, j) => ({ j, d: Math.hypot(a.x - b.x, a.y - b.y) }))
        .filter((o) => o.j !== i).sort((p, q) => p.d - q.d).slice(0, 2)
        .forEach(({ j }) => { if (!out.some(([p, q]) => (p === j && q === i))) out.push([i, j]); });
    });
    return out;
  }

  const roofAt = (x, y) => map.roofs.findIndex((r) => Math.hypot(r.x - x, r.y - y) <= R + 10);
  const mine = (i) => map.roofs[i]?.owner === ME;

  function go() {
    if (mode !== 'ready') return false;
    mode = 'play';
    sfx('launch');
    pops.add(W / 2, H / 2, tpl(s('arcade.dokhol_map'), { n: fmt(level) }), '#fff');
    return true;
  }

  function order(from, to) {
    const sq = send(map, from, to, ME);
    if (!sq) return;
    sfx('hop');
  }

  function nextMap() {
    level += 1;
    map = makeLevel(level, rand);
    alleys = lanes(map.roofs);
    aiT = 0; pick = -1; cursor = 0; drag = null;
    mode = 'play';
    sfx('level');
    pops.add(W / 2, H / 2, tpl(s('arcade.dokhol_map'), { n: fmt(level) }), '#fff');
    showHud();
  }

  function update(dt) {
    t += dt;
    fx.update(dt);
    pops.update(dt);
    if (mode === 'taken' || mode === 'lost') {
      pauseT -= dt;
      if (pauseT > 0) return;
      if (mode === 'taken') { nextMap(); return; }
      mode = 'over';
      game.stop();
      end({ value: cleared, text: tpl(s('arcade.dokhol_result'), { n: fmt(cleared), level: fmt(level) }) });
      return;
    }
    if (mode !== 'play') return;

    // remember who held what, to celebrate roofs changing hands
    const before = map.roofs.map((r) => r.owner);
    step(map, dt);
    aiT += dt;
    if (aiT >= map.ai.every) {
      aiT = 0;
      const m = aiMove(map, RIVAL);
      if (m) send(map, m.from, m.to, RIVAL);
    }
    map.roofs.forEach((r, i) => {
      if (r.owner === before[i]) return;
      fx.burst(r.x, r.y, INK[r.owner], 12, 110);
      if (r.owner === ME) sfx('coin');
      else if (before[i] === ME) { sfx('snap'); if (pick === i) pick = -1; }
    });

    const end_ = outcome(map);
    if (end_ === 'win') {
      cleared += 1;
      mode = 'taken';
      pauseT = 1.8;
      pops.add(W / 2, H / 2 - 20, s('arcade.dokhol_taken'), INK[ME]);
      sfx('win');
      showHud();
    } else if (end_ === 'lose') {
      mode = 'lost';
      pauseT = 1.4;
      sfx('lose');
      pops.add(W / 2, H / 2 - 20, s('arcade.dokhol_lost'), INK[RIVAL]);
    }
  }

  // ---------- drawing ----------
  function backdrop(ctx) {
    ctx.fillStyle = '#0b0f24';
    ctx.fillRect(0, 0, W, H);
    // the streets below: lit windows of the lower buildings
    for (const w of windows) {
      ctx.fillStyle = w.on ? 'rgba(255,214,120,0.16)' : 'rgba(120,130,180,0.06)';
      ctx.fillRect(w.x, w.y, 6, 8);
    }
    ctx.strokeStyle = 'rgba(160,170,220,0.16)';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const [i, j] of alleys) { ctx.moveTo(map.roofs[i].x, map.roofs[i].y); ctx.lineTo(map.roofs[j].x, map.roofs[j].y); }
    ctx.stroke();
  }

  function roof(ctx, r, i) {
    const size = r.big ? R * 1.12 : R;
    const ink = INK[r.owner];
    // the roof slab
    ctx.fillStyle = '#1b2140';
    ctx.strokeStyle = ink;
    ctx.lineWidth = r.owner === FREE ? 1.5 : 2.5;
    ctx.beginPath();
    ctx.roundRect(r.x - size, r.y - size, size * 2, size * 2, 6);
    ctx.fill();
    ctx.stroke();
    // the parapet line and the water tank in one corner
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    ctx.strokeRect(r.x - size + 4, r.y - size + 4, size * 2 - 8, size * 2 - 8);
    ctx.fillStyle = ink;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.ellipse(r.x + size - 9, r.y - size + 9, 6, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(r.x + size - 15, r.y - size + 9, 12, 7);
    ctx.globalAlpha = 1;
    // the crowd
    ctx.fillStyle = r.owner === FREE ? '#d7dbea' : ink;
    ctx.font = `800 ${r.big ? 19 : 17}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(fmt(Math.floor(r.troops)), r.x, r.y + 2);
    // picked, or the keyboard's cursor
    if (i === pick) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(r.x, r.y, size + 9 + (reduced ? 0 : Math.sin(t * 6) * 2), 0, Math.PI * 2);
      ctx.stroke();
    }
    if (i === cursor && keyed) {
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.5;
      ctx.strokeRect(r.x - size - 6, r.y - size - 6, size * 2 + 12, size * 2 + 12);
      ctx.setLineDash([]);
    }
  }

  function arrow(ctx, x1, y1, x2, y2) {
    ctx.strokeStyle = INK[ME];
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 6]);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.setLineDash([]);
    const a = Math.atan2(y2 - y1, x2 - x1);
    ctx.fillStyle = INK[ME];
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - 12 * Math.cos(a - 0.45), y2 - 12 * Math.sin(a - 0.45));
    ctx.lineTo(x2 - 12 * Math.cos(a + 0.45), y2 - 12 * Math.sin(a + 0.45));
    ctx.closePath(); ctx.fill();
  }

  function draw(ctx) {
    backdrop(ctx);
    map.roofs.forEach((r, i) => roof(ctx, r, i));
    for (const sq of map.squads) {
      const ink = INK[sq.owner];
      const n = Math.min(5, 1 + Math.floor(sq.n / 6));
      ctx.fillStyle = ink;
      for (let k = 0; k < n; k++) {
        const a = k * 2.4 + t * (reduced ? 0 : 3);
        ctx.beginPath(); ctx.arc(sq.x + Math.cos(a) * (k ? 5 : 0), sq.y + Math.sin(a) * (k ? 5 : 0), 3, 0, Math.PI * 2); ctx.fill();
      }
      ctx.font = `700 11px ${FONT}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      ctx.fillText(fmt(sq.n), sq.x, sq.y - 8);
    }
    if (pick >= 0 && drag) {
      const p = map.roofs[pick];
      if (Math.hypot(drag.x - p.x, drag.y - p.y) > R) arrow(ctx, p.x, p.y, drag.x, drag.y);
    }
    // the top strip
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = `700 12px ${FONT}`;
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText(tpl(s('arcade.dokhol_map'), { n: fmt(level) }), 10, 12);
    const count = (who) => map.roofs.filter((r) => r.owner === who).length;
    ctx.textAlign = 'right';
    ctx.fillStyle = INK[ME];
    ctx.fillText(`${s('arcade.you')} ${fmt(count(ME))}`, W - 70, 12);
    ctx.fillStyle = INK[RIVAL];
    ctx.fillText(`${s('arcade.dokhol_rival')} ${fmt(count(RIVAL))}`, W - 10, 12);
    fx.draw(ctx);
    pops.draw(ctx);
    if (mode === 'ready') {
      ctx.fillStyle = 'rgba(10,8,30,0.7)';
      ctx.fillRect(24, H / 2 - 20, W - 48, 100);
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `800 20px ${FONT}`;
      ctx.fillText(s('arcade.tap_start'), W / 2, H / 2 + 14);
      ctx.font = `600 13px ${FONT}`;
      ctx.fillText(s('arcade.dokhol_controls'), W / 2, H / 2 + 46);
    }
  }

  // ---------- input ----------
  function choose(i) {
    if (i < 0) { pick = -1; return; }
    if (pick < 0 || pick === i) { pick = mine(i) && pick !== i ? i : -1; return; }
    order(pick, i);
    pick = -1;
  }

  // the nearest roof in an arrow's direction, for keyboard play
  function nearest(dx, dy) {
    const c = map.roofs[cursor];
    let bestI = cursor, bestD = Infinity;
    map.roofs.forEach((r, i) => {
      const vx = r.x - c.x, vy = r.y - c.y;
      if (i === cursor || vx * dx + vy * dy <= 0) return;
      const d = Math.hypot(vx, vy) * (1 + Math.abs(vx * dy - vy * dx) / (Math.hypot(vx, vy) || 1));
      if (d < bestD) { bestD = d; bestI = i; }
    });
    return bestI;
  }

  const game = canvasGame(stage, {
    width: W, height: H, label: s('arcade.dokhol'), update, draw,
    pointer(type, x, y) {
      if (type === 'down' && go()) return;
      if (mode !== 'play') return;
      keyed = false;
      const i = roofAt(x, y);
      if (type === 'down') {
        if (pick >= 0 && i >= 0 && i !== pick) { choose(i); drag = null; return; }
        pick = mine(i) ? i : -1;
        drag = pick >= 0 ? { x, y, from: i } : null;
        return;
      }
      if (type === 'move' && drag) { drag.x = x; drag.y = y; return; }
      if (type === 'up' && drag) {
        // a drag ends on a target; a tap leaves the roof picked for a second tap
        if (i >= 0 && i !== drag.from) { order(drag.from, i); pick = -1; }
        drag = null;
      }
    },
    key(type, k) {
      if (type !== 'down') return false;
      if (mode === 'ready' && (k === ' ' || k === 'Enter' || k.startsWith('Arrow'))) { go(); keyed = true; return true; }
      if (mode !== 'play') return false;
      const dirs = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      if (dirs[k]) { keyed = true; cursor = nearest(...dirs[k]); return true; }
      if (k === ' ' || k === 'Enter') { keyed = true; choose(cursor); return true; }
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
