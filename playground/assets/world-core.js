// Pure logic for the Playground's "living world": season, day/night phase,
// language and no-network fallbacks. No DOM access, so it runs in Node tests.

const rad = Math.PI / 180;
const MIN = 6e4;
const EDGE = 40 * MIN; // dawn/dusk last 40 minutes either side of sunrise/sunset

// Six seasons of the revised Bangla calendar (Bangladesh), by Gregorian date.
export function bdRitu(month, day) {
  const md = month * 100 + day;
  if (md >= 414 && md <= 614) return 'grishmo';
  if (md >= 615 && md <= 815) return 'borsha';
  if (md >= 816 && md <= 1015) return 'shorot';
  if (md >= 1016 && md <= 1215) return 'hemonto';
  if (md >= 214 && md <= 413) return 'boshonto';
  return 'sheet';
}

const NORTH = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer',
  'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'];
const FLIP = { winter: 'summer', summer: 'winter', spring: 'autumn', autumn: 'spring' };

export function season({ country, lat, month, day }) {
  if (country === 'BD') return bdRitu(month, day);
  const north = NORTH[month - 1];
  return typeof lat === 'number' && lat < 0 ? FLIP[north] : north;
}

// Sunrise/sunset from the NOAA general solar position approximation.
// `date` is the visitor's local calendar day at 00:00 UTC.
export function sunTimes(date, lat, lon) {
  const start = Date.UTC(date.getUTCFullYear(), 0, 1);
  const n = Math.floor((date - start) / 864e5) + 1;
  const g = (2 * Math.PI / 365) * (n - 1);
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g)
    - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g)
    - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g)
    - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const cosH = Math.cos(90.833 * rad) / (Math.cos(lat * rad) * Math.cos(decl))
    - Math.tan(lat * rad) * Math.tan(decl);
  if (cosH > 1) return { polar: 'night' };
  if (cosH < -1) return { polar: 'day' };
  const h = Math.acos(cosH) / rad;
  const day0 = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  return {
    sunrise: new Date(day0 + (720 - 4 * (lon + h) - eq) * MIN),
    sunset: new Date(day0 + (720 - 4 * (lon - h) - eq) * MIN),
  };
}

export function phase(now, times) {
  if (times.polar) return times.polar;
  const t = now.getTime();
  const rise = times.sunrise.getTime();
  const set = times.sunset.getTime();
  if (Math.abs(t - rise) <= EDGE) return 'dawn';
  if (Math.abs(t - set) <= EDGE) return 'dusk';
  if (t > rise && t < set) return 'day';
  return 'night';
}

// Used when the visitor's coordinates are unknown.
export function phaseFromClock(hour, minute) {
  const m = hour * 60 + minute;
  if (m >= 330 && m < 390) return 'dawn';
  if (m >= 390 && m < 1050) return 'day';
  if (m >= 1050 && m < 1110) return 'dusk';
  return 'night';
}

export function pickLang({ saved, country, navLang }) {
  if (saved === 'en' || saved === 'bn') return saved;
  if (country === 'BD') return 'bn';
  if (typeof navLang === 'string' && navLang.toLowerCase().startsWith('bn')) return 'bn';
  return 'en';
}

// Rough location for big time zones, for when the Worker can't be reached.
const TZ = {
  'Asia/Dhaka': ['BD', 23.8, 90.4],
  'Asia/Kolkata': [null, 22.6, 88.4],
  'Asia/Calcutta': [null, 22.6, 88.4],
  'Asia/Karachi': [null, 24.9, 67.0],
  'Asia/Dubai': [null, 25.2, 55.3],
  'Asia/Riyadh': [null, 24.7, 46.7],
  'Asia/Kuala_Lumpur': [null, 3.1, 101.7],
  'Asia/Singapore': [null, 1.35, 103.8],
  'Asia/Tokyo': [null, 35.7, 139.7],
  'Asia/Jakarta': [null, -6.2, 106.8],
  'Europe/London': [null, 51.5, -0.1],
  'Europe/Istanbul': [null, 41.0, 29.0],
  'Europe/Berlin': [null, 52.5, 13.4],
  'America/New_York': [null, 40.7, -74.0],
  'America/Chicago': [null, 41.9, -87.6],
  'America/Los_Angeles': [null, 34.1, -118.2],
  'America/Toronto': [null, 43.7, -79.4],
  'America/Sao_Paulo': [null, -23.6, -46.6],
  'Africa/Cairo': [null, 30.0, 31.2],
  'Africa/Johannesburg': [null, -26.2, 28.0],
  'Australia/Sydney': [null, -33.9, 151.2],
  'Pacific/Auckland': [null, -36.8, 174.8],
};

export function tzFallback(tz) {
  const hit = TZ[tz];
  if (!hit) return { country: null, lat: null, lon: null };
  const [country, lat, lon] = hit;
  return { country, lat, lon };
}

const CONDITIONS = ['clear', 'cloudy', 'fog', 'rain', 'snow', 'thunder'];
// The finer kinds each condition may carry (the first is its default).
const DETAILS = {
  clear: ['clear', 'fair'], cloudy: ['cloudy', 'partly'], fog: ['fog'],
  rain: ['rain', 'drizzle', 'showers', 'sleet'], snow: ['snow'], thunder: ['thunder'],
};
const INTENSITIES = ['light', 'moderate', 'heavy'];
const num = (v, max, min = -max) => (typeof v === 'number' && Number.isFinite(v) && v <= max && v >= min ? v : null);

// Live weather, cleaned: what the scenes draw and the weather tag says.
function cleanSky(w) {
  if (!w || typeof w !== 'object' || !CONDITIONS.includes(w.condition)) return null;
  const kinds = DETAILS[w.condition];
  return {
    condition: w.condition,
    detail: kinds.includes(w.detail) ? w.detail : kinds[0],
    intensity: INTENSITIES.includes(w.intensity) ? w.intensity : 'moderate',
    tempC: num(w.tempC, 70),
    windMs: num(w.windMs, 80, 0),
    windFrom: num(w.windFrom, 360, 0),
    cloud: num(w.cloud, 100, 0),
  };
}

// Everything from /context is untrusted: keep only values from known shapes.
export function cleanContext(ctx) {
  const c = ctx && typeof ctx === 'object' ? ctx : {};
  const sky = cleanSky(c.weather);
  return {
    country: typeof c.country === 'string' && /^[A-Z]{2}$/.test(c.country) ? c.country : null,
    city: typeof c.city === 'string' && /^[^\u0000-\u001f<>]{1,60}$/.test(c.city) ? c.city : null,
    lat: num(c.lat, 90),
    lon: num(c.lon, 180),
    weather: sky ? sky.condition : 'clear',
    sky,
  };
}

// The whole world state for one moment. `local` is the visitor's own
// calendar date and clock ({year, month, day, hour, minute}).
export function worldState({ ctx, saved, navLang, now, local }) {
  const c = cleanContext(ctx);
  const known = c.lat !== null && c.lon !== null;
  const ph = known
    ? phase(now, sunTimes(new Date(Date.UTC(local.year, local.month - 1, local.day)), c.lat, c.lon))
    : phaseFromClock(local.hour, local.minute);
  return {
    lang: pickLang({ saved, country: c.country, navLang }),
    season: season({ country: c.country, lat: c.lat, month: local.month, day: local.day }),
    phase: ph,
    weather: c.weather,
    country: c.country,
    city: c.city,
    sky: c.sky,
  };
}

// The last /context this browser received, if it is under three hours old.
const CTX_MAX_AGE = 3 * 60 * 60e3;
export function cachedContext(raw, now) {
  let c = null;
  try { c = raw ? JSON.parse(raw) : null; } catch { return null; }
  if (!c || typeof c.at !== 'number' || !c.ctx || typeof c.ctx !== 'object') return null;
  const age = now - c.at;
  return age >= 0 && age < CTX_MAX_AGE ? c.ctx : null;
}
