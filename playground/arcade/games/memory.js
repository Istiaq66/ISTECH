// Memory Match: sixteen cards, eight pairs of things we build with. Drawn icons, not brand logos.
import { deal, flip, settle } from '../../assets/arcade-core.js';

const NS = 'http://www.w3.org/2000/svg';
// 24×24 stroke icons and a colour per icon, so pairs read at a glance.
const ICON = {
  phone: ['#1e9be6', 'M8 2.5h8a1.5 1.5 0 0 1 1.5 1.5v16a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 20V4A1.5 1.5 0 0 1 8 2.5zM10.5 18.5h3'],
  code: ['#ff4fd8', 'M8.5 7L3.5 12l5 5M15.5 7l5 5-5 5M13.5 4.5l-3 15'],
  bug: ['#2fae86', 'M9 7.5a3 3 0 0 1 6 0M8 10h8v5a4 4 0 0 1-8 0zM12 10v9M4 11.5h4M16 11.5h4M4.5 17l3.5-1.5M19.5 17L16 15.5M5 6l3 2.5M19 6l-3 2.5'],
  cloud: ['#6fa8ff', 'M7 18.5h10a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 7 9.3 4.6 4.6 0 0 0 7 18.5z'],
  data: ['#e0a100', 'M5 6c0-1.7 3.1-3 7-3s7 1.3 7 3-3.1 3-7 3-7-1.3-7-3zM5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3'],
  branch: ['#f0623a', 'M6 3.5v11M6 20.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM18 8.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM18 8.5c0 5-12 4-12 7'],
  rocket: ['#9b5cff', 'M12 2.5c3.5 2.5 5 6.5 4 11.5H8C7 9 8.5 5 12 2.5zM12 10a1.6 1.6 0 1 0 0-.1M8 14l-3 3.5h3.5M16 14l3 3.5h-3.5M10.5 18.5q1.5 3 3 0'],
  gear: ['#5a6b8c', 'M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1'],
};

function iconSvg(id) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', ICON[id][1]);
  p.setAttribute('fill', 'none');
  p.setAttribute('stroke', ICON[id][0]);
  p.setAttribute('stroke-width', '2');
  p.setAttribute('stroke-linecap', 'round');
  p.setAttribute('stroke-linejoin', 'round');
  svg.append(p);
  return svg;
}

export function start(stage, { s, fmt, fmtTime, tpl, hud, rand, best, end }) {
  let state = deal(rand);
  let startedAt = 0;
  let pausedFor = 0;
  let pausedAt = 0;
  let tick = 0;
  let settleTimer = 0;
  let over = false;

  const grid = document.createElement('div');
  grid.className = 'mm-grid';
  grid.setAttribute('role', 'group');
  const cards = state.cards.map((c, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'mm-card';
    b.style.setProperty('--c', ICON[c.icon][0]);
    const inner = document.createElement('span');
    inner.className = 'mm-in';
    const back = document.createElement('span');
    back.className = 'mm-face mm-back';
    const front = document.createElement('span');
    front.className = 'mm-face mm-front';
    front.append(iconSvg(c.icon));
    inner.append(back, front);
    b.append(inner);
    b.addEventListener('click', () => tap(i));
    grid.append(b);
    return b;
  });
  stage.append(grid);

  const elapsed = () => (startedAt ? (pausedAt || performance.now()) - startedAt - pausedFor : 0);
  const showHud = () => {
    const b = best();
    hud([
      ['arcade.moves', fmt(state.moves)],
      ['arcade.time', fmtTime(elapsed())],
      ['arcade.best', b ? `${fmt(b.moves)} · ${fmtTime(b.ms)}` : '–'],
    ]);
  };

  function render(missed = []) {
    state.cards.forEach((c, i) => {
      const b = cards[i];
      b.classList.toggle('up', c.up || c.done);
      b.classList.toggle('done', c.done);
      b.classList.toggle('miss', missed.includes(i));
      const name = c.up || c.done ? s(`arcade.icon_${c.icon}`) : s('arcade.memory_hidden');
      b.setAttribute('aria-label', `${tpl(s('arcade.memory_card'), { n: fmt(i + 1) })}: ${name}`);
    });
    grid.setAttribute('aria-label', s('arcade.memory'));
    showHud();
  }

  function tap(i) {
    if (over) return;
    clearTimeout(settleTimer);
    const { s: next, result } = flip(state, i);
    if (result === 'ignore') return;
    if (!startedAt) { startedAt = performance.now(); tick = setInterval(showHud, 250); }
    state = next;
    if (result === 'miss') {
      render(state.open);
      settleTimer = setTimeout(() => { state = settle(state); render(); }, 900);
      return;
    }
    render();
    if (result === 'won') {
      over = true;
      clearInterval(tick);
      const ms = Math.round(elapsed());
      showHud();
      end({ value: { moves: state.moves, ms }, text: tpl(s('arcade.memory_result'), { moves: fmt(state.moves), time: fmtTime(ms) }), keepStage: true });
    }
  }

  // arrow keys move around the 4×4 grid
  grid.addEventListener('keydown', (e) => {
    const i = cards.indexOf(document.activeElement);
    if (i < 0) return;
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -4, ArrowDown: 4 }[e.key];
    if (!step) return;
    const j = i + step;
    if (j < 0 || j > 15 || (Math.abs(step) === 1 && Math.floor(j / 4) !== Math.floor(i / 4))) return;
    e.preventDefault();
    cards[j].focus();
  });

  render();
  cards[0].focus({ preventScroll: true });

  return {
    stop() { over = true; clearInterval(tick); clearTimeout(settleTimer); },
    pause() { if (startedAt && !pausedAt && !over) pausedAt = performance.now(); },
    resume() { if (pausedAt) { pausedFor += performance.now() - pausedAt; pausedAt = 0; } },
    relabel() { render(); },
  };
}
