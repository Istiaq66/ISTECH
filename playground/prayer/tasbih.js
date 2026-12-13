// Tasbih counter: one big tap target, a 33/99 round, a lifetime total.
// Saved on every tap. Reset needs a second tap within 3 seconds.
import { getStrings } from '../assets/i18n.js';
import { tasbihTap } from '../assets/prayer-core.js';

const KEY = 'pg-tasbih';
const RING = 2 * Math.PI * 92;

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && [s.count, s.total].every((n) => Number.isInteger(n) && n >= 0) && [33, 99].includes(s.target)) return s;
  } catch { /* ignore */ }
  return { count: 0, target: 33, total: 0 };
}

export async function initTasbih(root, world) {
  let lang = world?.lang ?? 'en';
  let t = await getStrings(lang);
  let state = load();
  let armed = null;

  root.innerHTML = `
    <div class="tasbih">
      <button type="button" class="tasbih-tap">
        <svg viewBox="0 0 200 200" aria-hidden="true">
          <circle cx="100" cy="100" r="92" class="ring-bg"/>
          <circle cx="100" cy="100" r="92" class="ring" transform="rotate(-90 100 100)"
            stroke-dasharray="${RING}" stroke-dashoffset="${RING}"/>
        </svg>
        <span class="tasbih-count" aria-live="polite"></span>
        <span class="tasbih-label"></span>
      </button>
      <div class="row tasbih-meta">
        <label><span data-k="prayer.tasbih_target"></span>
          <select class="tasbih-target"><option>33</option><option>99</option></select></label>
        <p class="tasbih-total"></p>
        <button type="button" class="btn tasbih-reset"></button>
      </div>
    </div>`;
  const tap = root.querySelector('.tasbih-tap');
  const ring = root.querySelector('.ring');
  const countEl = root.querySelector('.tasbih-count');
  const label = root.querySelector('.tasbih-label');
  const targetSel = root.querySelector('.tasbih-target');
  const totalEl = root.querySelector('.tasbih-total');
  const reset = root.querySelector('.tasbih-reset');

  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* ignore */ } };

  function render() {
    countEl.textContent = String(state.count);
    label.textContent = t['prayer.tasbih_tap'];
    tap.setAttribute('aria-label', `${t['prayer.tasbih_tap']}: ${state.count}`);
    root.querySelector('[data-k]').textContent = t['prayer.tasbih_target'];
    targetSel.value = String(state.target);
    totalEl.textContent = `${t['prayer.tasbih_total']}: ${state.total}`;
    reset.textContent = armed ? t['prayer.reset_confirm'] : t['prayer.tasbih_reset'];
    reset.classList.toggle('armed', Boolean(armed));
    const inRound = state.count % state.target;
    const frac = state.count > 0 && inRound === 0 ? 1 : inRound / state.target;
    ring.setAttribute('stroke-dashoffset', String(RING * (1 - frac)));
  }

  tap.addEventListener('click', () => {
    const { state: next, completed } = tasbihTap(state);
    state = next;
    save();
    if (completed) {
      navigator.vibrate?.(40);
      tap.classList.remove('done');
      void tap.offsetWidth; // restart the glow
      tap.classList.add('done');
    }
    render();
  });
  // Holding a key down must not count over and over.
  tap.addEventListener('keydown', (e) => { if (e.repeat) e.preventDefault(); });

  targetSel.addEventListener('change', () => {
    state = { ...state, target: Number(targetSel.value) };
    save();
    render();
  });

  reset.addEventListener('click', () => {
    if (armed) {
      clearTimeout(armed);
      armed = null;
      state = { ...state, count: 0 };
      save();
    } else {
      armed = setTimeout(() => { armed = null; render(); }, 3000);
    }
    render();
  });

  document.addEventListener('world:change', async (e) => {
    if (e.detail.lang === lang) return;
    lang = e.detail.lang;
    t = await getStrings(lang);
    render();
  });

  render();
}
