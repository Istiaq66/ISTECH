// Hex Mini: a small taste of Hex Stack Sort. Pick a stack, set it on an empty cell; neighbours
// with the same top colour slide together, and ten of one colour clear. Reach the target
// before the board fills up.
import { RADIUS, TARGET, cells, makeStack, resolve, applyStep, hasRoom, topRun } from '../../assets/arcade-core.js';

const NS = 'http://www.w3.org/2000/svg';
const SIZE = 36;
const SQ3 = Math.sqrt(3);
// a small mark per colour, so colours are not the only clue
const MARK = {
  coral: 'M0 -4.5a4.5 4.5 0 1 0 0.01 0z',
  mint: 'M0 -5.5L5 4H-5z',
  sky: 'M-4.2 -4.2h8.4v8.4h-8.4z',
  sun: 'M0 -5.5L1.6 -1.7L5.5 -1.5L2.5 1.2L3.4 5L0 3L-3.4 5L-2.5 1.2L-5.5 -1.5L-1.6 -1.7z',
  plum: 'M0 -5.5L5.5 0L0 5.5L-5.5 0z',
};

function el(tag, attrs = {}) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  return n;
}
function hexPoints(r, cx = 0, cy = 0) {
  return Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 180) * (60 * i - 90);
    return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`;
  }).join(' ');
}
const centre = (key) => {
  const [q, r] = key.split(',').map(Number);
  return [SIZE * SQ3 * (q + r / 2), SIZE * 1.5 * r];
};

// A stack seen from the side and above: tiles piled upward, count and mark on the top tile.
function drawStack(g, stack, cx, cy, r) {
  const step = Math.min(4, 26 / Math.max(1, stack.length));
  stack.forEach((c, i) => g.append(el('polygon', { class: `hx-tile c-${c}`, points: hexPoints(r, cx, cy - i * step) })));
  if (!stack.length) return;
  const topY = cy - (stack.length - 1) * step;
  const { colour, n } = topRun(stack);
  g.append(el('path', { class: 'hx-mark', d: MARK[colour], transform: `translate(${cx} ${topY - 9})` }));
  const txt = el('text', { class: 'hx-count', x: cx, y: topY + 6 });
  txt.textContent = String(n);
  g.append(txt);
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export function start(stage, { s, fmt, tpl, hud, rand, reduced, best, end }) {
  const keys = cells(RADIUS);
  let board = Object.fromEntries(keys.map((k) => [k, []]));
  let tray = [makeStack(rand), makeStack(rand), makeStack(rand)];
  let sel = 0;
  let cleared = 0;
  let placed = 0;
  let busy = false;
  let over = false;

  const wrap = document.createElement('div');
  wrap.className = 'hx';
  const bar = document.createElement('div');
  bar.className = 'hx-progress';
  bar.setAttribute('role', 'progressbar');
  bar.setAttribute('aria-valuemin', '0');
  bar.setAttribute('aria-valuemax', String(TARGET));
  const fill = document.createElement('span');
  bar.append(fill);

  const span = SIZE * SQ3 * (RADIUS + 0.5);
  const svg = el('svg', { class: 'hx-board', viewBox: `${-span - 4} ${-SIZE * 1.5 * RADIUS - SIZE - 30} ${2 * span + 8} ${SIZE * 3 * RADIUS + 2 * SIZE + 36}` });
  const cellNodes = new Map();
  for (const k of keys) {
    const g = el('g', { class: 'hx-cell', tabindex: 0, role: 'button' });
    g.dataset.key = k;
    g.addEventListener('click', () => place(k));
    g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); place(k); } });
    svg.append(g);
    cellNodes.set(k, g);
  }

  const trayRow = document.createElement('div');
  trayRow.className = 'hx-tray';
  const trayLabel = document.createElement('span');
  trayLabel.className = 'hx-tray-l';
  trayRow.append(trayLabel);
  const picks = [0, 1, 2].map((i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'hx-pick';
    b.addEventListener('click', () => { if (!busy && tray[i]) { sel = i; renderTray(); } });
    trayRow.append(b);
    return b;
  });

  wrap.append(bar, svg, trayRow);
  stage.append(wrap);

  const stackLabel = (stack) => (stack.length
    ? tpl(s('arcade.hex_stack'), { n: fmt(stack.length), colour: s(`arcade.c_${topRun(stack).colour}`) })
    : s('arcade.hex_empty'));

  function renderBoard(flash) {
    keys.forEach((k, i) => {
      const g = cellNodes.get(k);
      const [cx, cy] = centre(k);
      g.replaceChildren(el('polygon', { class: 'slot', points: hexPoints(SIZE * 0.94, cx, cy) }));
      drawStack(g, board[k], cx, cy, SIZE * 0.8);
      g.classList.toggle('cleared', flash === k);
      g.setAttribute('aria-label', `${tpl(s('arcade.hex_cell'), { n: fmt(i + 1) })}: ${stackLabel(board[k])}`);
      g.setAttribute('aria-disabled', board[k].length ? 'true' : 'false');
    });
  }

  function renderTray() {
    trayLabel.textContent = s('arcade.hex_tray');
    picks.forEach((b, i) => {
      const stack = tray[i];
      b.disabled = !stack;
      b.setAttribute('aria-pressed', String(i === sel && Boolean(stack)));
      b.setAttribute('aria-label', stack ? stackLabel(stack) : s('arcade.hex_empty'));
      const mini = el('svg', { viewBox: '-30 -44 60 72', 'aria-hidden': 'true' });
      if (stack) drawStack(mini, stack, 0, 8, 22);
      b.replaceChildren(mini);
    });
  }

  function renderHud() {
    fill.style.width = `${Math.min(100, (cleared / TARGET) * 100)}%`;
    bar.setAttribute('aria-valuenow', String(Math.min(cleared, TARGET)));
    bar.setAttribute('aria-label', s('arcade.cleared'));
    hud([
      ['arcade.cleared', `${fmt(Math.min(cleared, TARGET))} / ${fmt(TARGET)}`],
      ['arcade.moves', fmt(placed)],
      ['arcade.best', fmt(best() ?? 0)],
    ]);
  }

  async function place(key) {
    if (busy || over || board[key].length) return;
    if (!tray[sel]) sel = tray.findIndex(Boolean);
    if (sel < 0) return;
    busy = true;
    const stack = tray[sel];
    tray[sel] = null;
    sel = tray.findIndex(Boolean);
    placed += 1;
    board = { ...board, [key]: stack };
    renderBoard();
    renderTray();
    renderHud();
    const out = resolve(board, key);
    for (const step of out.steps) {
      if (!reduced) await wait(170);
      if (over) return;
      board = applyStep(board, step);
      if (step.type === 'clear') cleared += step.n;
      renderBoard(step.type === 'clear' ? step.at : null);
      renderHud();
    }
    board = out.board;
    if (!tray.some(Boolean)) { tray = [makeStack(rand), makeStack(rand), makeStack(rand)]; sel = 0; }
    busy = false;
    renderBoard();
    renderTray();
    renderHud();
    if (cleared >= TARGET) finish('arcade.hex_won');
    else if (!hasRoom(board)) finish('arcade.hex_full');
  }

  function finish(key) {
    over = true;
    trayRow.hidden = true;
    end({ value: cleared, text: `${s(key)} · ${tpl(s('arcade.hex_result'), { n: fmt(cleared) })}`, keepStage: true });
  }

  renderBoard();
  renderTray();
  renderHud();

  return {
    stop() { over = true; },
    relabel() { renderBoard(); renderTray(); renderHud(); },
  };
}
