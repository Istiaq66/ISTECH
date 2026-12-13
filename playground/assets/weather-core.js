// Weather, drawn: turns the cleaned live weather (world-core `sky`) into numbers
// the scenes animate with. No DOM here, so it runs under `node --test`.

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const DEG = Math.PI / 180;

// Rain falls about 8 m/s, snow about 1.2 m/s: the same wind leans snow much more.
const FALL_MS = { rain: 8, snow: 1.2 };
const MAX_SLANT = { rain: 35, snow: 55 };

// Degrees from vertical; positive leans right (the wind blows from the west).
export function slantFor(sky, kind = 'rain') {
  const w = sky?.windMs ?? 0;
  if (!w) return 0;
  // where it blows to is opposite where it comes from; unknown: a gentle lean right
  const x = sky.windFrom === null || sky.windFrom === undefined ? w * 0.4 : -Math.sin(sky.windFrom * DEG) * w;
  return Math.round(clamp(Math.atan2(x, FALL_MS[kind]) / DEG, -MAX_SLANT[kind], MAX_SLANT[kind]));
}

// Wind is never steady: a smooth wander around 1, wider the stronger it blows.
export function gustFactor(t, windMs = 0, seed = 0) {
  const amp = 0.12 + Math.min(windMs ?? 0, 15) / 32;
  const n = 0.55 * Math.sin(t / 3.1 + seed) + 0.3 * Math.sin(t / 1.37 + seed * 2.3) + 0.15 * Math.sin(t / 0.61 + seed * 5.1);
  return 1 + amp * n;
}

const RAIN = {
  drizzle: { light: 46, moderate: 56, heavy: 66 },
  rain: { light: 54, moderate: 96, heavy: 150 },
  showers: { light: 50, moderate: 90, heavy: 140 },
  thunder: { light: 90, moderate: 115, heavy: 150 },
  sleet: { light: 34, moderate: 48, heavy: 64 },
};
const SNOW = { snow: { light: 40, moderate: 80, heavy: 140 }, sleet: { light: 22, moderate: 32, heavy: 44 } };
const LEN = { light: 14, moderate: 20, heavy: 28 };
const FALL = { light: 0.95, moderate: 0.78, heavy: 0.58 };
const SNOW_FALL = { light: 9, moderate: 7.5, heavy: 6 };
// Typical cloud cover (%) when the forecast gives none, and how dark the clouds are.
const COVER = { clear: 0, fair: 18, partly: 45, cloudy: 90, fog: 35, drizzle: 85, rain: 90, showers: 70, sleet: 90, snow: 90, thunder: 100 };
const DARK = { clear: 0, fair: 0, partly: 0.1, cloudy: 0.3, fog: 0.15, drizzle: 0.35, rain: 0.5, showers: 0.45, sleet: 0.45, snow: 0.25, thunder: 0.75 };
const MAX_CLOUDS = 6;

export function weatherScene(sky, { room = 'house', reduced = false } = {}) {
  const d = sky?.detail ?? 'clear';
  const i = sky?.intensity ?? 'moderate';
  const share = room === 'house' ? 1 : 0.5; // a window shows a slice of the sky
  const rain = Math.round((RAIN[d]?.[i] ?? 0) * share);
  const snow = Math.round((SNOW[d]?.[i] ?? 0) * share);
  const cover = clamp(sky?.cloud ?? COVER[d] ?? 0, 0, 100);
  const wind = sky?.windMs ?? 0;
  return {
    rain,
    dropLen: d === 'drizzle' ? 8 : LEN[i],
    fallSecs: d === 'drizzle' ? 1.5 : FALL[i],
    dropAlpha: d === 'drizzle' ? 0.4 : i === 'heavy' ? 0.75 : 0.6,
    rainSlant: slantFor(sky, 'rain'),
    snow,
    snowFallSecs: SNOW_FALL[i],
    snowSlant: slantFor(sky, 'snow'),
    bursts: d === 'showers' ? 1 : 0, // showers come and go
    splashes: room === 'house' && rain && d !== 'drizzle' && i !== 'light' ? Math.round(rain / 8) : 0,
    clouds: d === 'clear' && sky?.cloud == null ? 0 : Math.round((cover / 100) * MAX_CLOUDS),
    cloudDark: DARK[d] ?? 0,
    cloudSecs: Math.round(220 / (1 + wind / 4)),
    fog: d === 'fog' ? 0.85 : d === 'drizzle' ? 0.25 : i === 'heavy' && rain ? 0.2 : 0,
    lightning: d === 'thunder' && room !== 'prayer' && !reduced,
    windMs: wind,
  };
}

// The words for the weather tag: an i18n key, and whether to add "windy".
const GRADED = ['rain', 'showers', 'sleet', 'snow'];
export function skyLabel(sky) {
  if (!sky) return null;
  const graded = GRADED.includes(sky.detail) && sky.intensity !== 'moderate';
  return { key: graded ? `wx.${sky.detail}_${sky.intensity}` : `wx.${sky.detail}`, windy: (sky.windMs ?? 0) >= 10 };
}

// "27°", "−1°"; rounds before the sign, so −0.3 is "0°", not "−0°".
const BN = '০১২৩৪৫৬৭৮৯';
export function formatTemp(c, lang = 'en') {
  if (typeof c !== 'number' || !Number.isFinite(c)) return null;
  const r = Math.round(c);
  const digits = String(Math.abs(r)).replace(/\d/g, (d) => (lang === 'bn' ? BN[d] : d));
  return `${r < 0 ? '−' : ''}${digits}°`;
}
