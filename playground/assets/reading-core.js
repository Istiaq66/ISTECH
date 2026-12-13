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

// The bookcase in the room picture (SVG units): inside edges and the shelf lines books stand on.
export const SHELF = { left: 38, right: 382, bases: [150, 260, 370] };
const MAX_PER_ROW = 5;
const SPINE_W = [62, 66, 60, 64, 62];
const SPINE_H = [90, 84, 92, 86, 90, 82, 88];

// Where each of n books stands. hit is the whole slot, so a finger on a phone finds the book.
export function shelfLayout(n) {
  const rows = Math.min(SHELF.bases.length, Math.max(1, Math.ceil(n / MAX_PER_ROW)));
  const perRow = Math.ceil(n / rows);
  const slotW = (SHELF.right - SHELF.left) / Math.max(perRow, MAX_PER_ROW);
  const out = [];
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / perRow);
    const col = i % perRow;
    const base = SHELF.bases[row];
    const hx = SHELF.left + col * slotW;
    const w = SPINE_W[(col + row) % SPINE_W.length];
    const h = SPINE_H[(i * 3 + row) % SPINE_H.length];
    out.push({ row, base, x: hx + (slotW - w) / 2, w, h, hit: { x: hx, y: base - 100, w: slotW, h: 106 } });
  }
  return out;
}

// Relative luminance (WCAG) of a #rrggbb colour.
export function luminance(hex) {
  const lin = (i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(1) + 0.7152 * lin(3) + 0.0722 * lin(5);
}

// Dark cloth takes a gilt title; lighter cloth gets a cream paper label (gilt on it would be under 4.5:1).
export function labelStyle(hex) {
  return luminance(hex) < 0.1 ? 'cloth' : 'paper';
}

// Fit a spine title: one line, or two split at a space or after a hyphen, as large as fits.
// widthAt1(s) = width of s at font-size 1; room = length along the spine; across = its thickness for text.
export function fitSpine(name, widthAt1, { room, across, max = 22, min = 14, split = true }) {
  const cands = [[name]];
  if (split) {
    for (let i = 1; i < name.length - 1; i++) {
      if (name[i] === ' ') cands.push([name.slice(0, i).trim(), name.slice(i + 1).trim()]);
      else if (name[i - 1] === '-') cands.push([name.slice(0, i), name.slice(i)]);
    }
  }
  let best = null;
  for (const lines of cands) {
    if (lines.some((l) => !l)) continue;
    const widest = Math.max(...lines.map(widthAt1));
    const cap = lines.length === 1 ? across * 0.9 : across / 2.05;
    const size = Math.min(max, Math.max(min, Math.floor(Math.min(room / widest, cap, max) * 2) / 2));
    if (lines.length === 2 && 2.05 * size > across + 1e-9) continue; // two lines must fit across the spine
    const squeeze = lines.map((l) => Math.min(1, room / (widthAt1(l) * size)));
    const sq = Math.min(...squeeze);
    const bsq = best && Math.min(...best.squeeze);
    if (!best || size > best.size || (size === best.size && (sq > bsq || (sq === bsq && lines.length < best.lines.length)))) {
      best = { lines, size, squeeze };
    }
  }
  return best;
}

// A mouse click opens a book at once; a finger or pen first takes it down, and a second tap opens it.
export function shelfTap(pointerType, picked, id) {
  return pointerType === 'mouse' || picked === id ? 'open' : 'pick';
}
