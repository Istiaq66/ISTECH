// The Playground's living world: reads the visitor's place and weather from
// the Worker, then sets <html data-phase data-season data-weather lang>
// and fires `world:change`. All decisions live in world-core.js.
import { WORKER_ORIGIN } from './config.js';
import { worldState, tzFallback, cleanContext, cachedContext } from './world-core.js';
import { loadLang } from './i18n.js';

const MINUTE = 6e4;
const REFETCH = 10 * MINUTE; // the weather moves on; the Worker caches the forecast
const LANG_KEY = 'pg-lang';
// Kept in this browser only, so the next visit starts with the right sky (early.js).
const CTX_KEY = 'pg-ctx';
const STATE_KEY = 'pg-state';

function store(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ }
}
function stored(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

let ctx = null;
let fetchedAt = 0;
let state = null;

function savedLang() {
  try { return localStorage.getItem(LANG_KEY); } catch { return null; }
}

function saveLang(lang) {
  try { localStorage.setItem(LANG_KEY, lang); } catch { /* private mode */ }
}

function browserTz() {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return ''; }
}

async function fetchContext() {
  fetchedAt = Date.now();
  if (WORKER_ORIGIN.startsWith('http')) {
    try {
      const res = await fetch(`${WORKER_ORIGIN}/context`, { signal: AbortSignal.timeout(2500) });
      if (res.ok) {
        ctx = await res.json();
        store(CTX_KEY, { at: Date.now(), ctx });
        return;
      }
    } catch { /* offline, blocked or slow: fall back below */ }
  }
  if (!ctx) ctx = { ...tzFallback(browserTz()), weather: null };
}

function localClock(now) {
  return {
    year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate(),
    hour: now.getHours(), minute: now.getMinutes(),
  };
}

async function apply() {
  const now = new Date();
  const next = worldState({ ctx, saved: savedLang(), navLang: navigator.language, now, local: localClock(now) });
  const root = document.documentElement;
  root.dataset.phase = next.phase;
  root.dataset.season = next.season;
  root.dataset.weather = next.weather;
  root.dataset.wx = next.sky?.detail ?? 'clear';
  store(STATE_KEY, { at: Date.now(), phase: next.phase, season: next.season, weather: next.weather, wx: root.dataset.wx });
  if (!state || state.lang !== next.lang) {
    try { await loadLang(next.lang); } catch { /* keep the HTML's own text */ }
  }
  state = { ...next, liveWeather: Boolean(ctx && ctx.weather) };
  document.dispatchEvent(new CustomEvent('world:change', { detail: { ...state } }));
}

async function refresh() {
  if (document.hidden) return;
  if (Date.now() - fetchedAt >= REFETCH) await fetchContext();
  await apply();
}

// The visitor's approximate place (cleaned /context or time-zone guess); lat/lon may be null.
export function getPlace() {
  const { country, lat, lon } = cleanContext(ctx);
  return { country, lat, lon };
}

export function getWorld() {
  return state ? { ...state } : null;
}

export async function initWorld() {
  // Paint the last known context (or a guess from the time zone) at once, then refine from /context.
  ctx = cachedContext(stored(CTX_KEY), Date.now()) ?? { ...tzFallback(browserTz()), weather: null };
  await apply();
  await fetchContext();
  await apply();
  // the real sky is on screen: fades are welcome again
  requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.remove('pg-boot')));

  setInterval(refresh, MINUTE);
  document.addEventListener('visibilitychange', refresh);

  for (const btn of document.querySelectorAll('[data-lang-toggle]')) {
    btn.addEventListener('click', () => {
      saveLang(state && state.lang === 'bn' ? 'en' : 'bn');
      apply();
    });
  }
}
