// Reading Bar logic with no DOM: settings, saved place, page maths.

export const FONT_STEPS = [0.9, 1, 1.12, 1.25, 1.4];
export const THEMES = ['light', 'sepia', 'dark'];
const LAMPS = ['warm', 'cool'];
const DEFAULTS = { font: 1, theme: 'sepia', lamp: 'warm' };

function parse(raw) {
  try { return raw ? JSON.parse(raw) : null; } catch { return null; }
}

export function readSettings(raw) {
  const s = parse(raw);
  if (!s || !Number.isInteger(s.font) || s.font < 0 || s.font >= FONT_STEPS.length) return { ...DEFAULTS };
  return {
    font: s.font,
    theme: THEMES.includes(s.theme) ? s.theme : DEFAULTS.theme,
    lamp: LAMPS.includes(s.lamp) ? s.lamp : DEFAULTS.lamp,
  };
}

// Where the reader was: chapter and how far through it (0–1).
export function readPlace(raw, chapterCount) {
  const p = parse(raw);
  if (!p || !Number.isInteger(p.chapter) || p.chapter < 1 || p.chapter > chapterCount
    || typeof p.fraction !== 'number' || p.fraction < 0 || p.fraction > 1) {
    return { chapter: 1, fraction: 0 };
  }
  return { chapter: p.chapter, fraction: p.fraction };
}

export function fractionFor(page, pageCount) {
  return pageCount > 0 ? page / pageCount : 0;
}

export function pageFor(fraction, pageCount) {
  return Math.min(pageCount - 1, Math.max(0, Math.floor(fraction * pageCount + 1e-9)));
}

// One turn forward (dir 1) or back (dir -1).
export function step(place, dir, page, pageCount, chapterCount) {
  if (dir > 0) {
    if (page < pageCount - 1) return { action: 'page', page: page + 1 };
    if (place.chapter < chapterCount) return { action: 'chapter', chapter: place.chapter + 1, atEnd: false };
    return { action: 'none' };
  }
  if (page > 0) return { action: 'page', page: page - 1 };
  if (place.chapter > 1) return { action: 'chapter', chapter: place.chapter - 1, atEnd: true };
  return { action: 'none' };
}
