// Pure helpers for the Playground Worker (no Cloudflare globals, so they
// run under `node --test`).

const SITE = /^https:\/\/([a-z0-9-]+--)?istech\.netlify\.app$/;
const LOCAL = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

export function isAllowedOrigin(origin) {
  return typeof origin === 'string' && (SITE.test(origin) || LOCAL.test(origin));
}

export function round(value, decimals) {
  if (value === null || value === undefined) return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  const f = 10 ** decimals;
  return Math.round(n * f) / f;
}

// MET Norway symbol_code → one of our six scene conditions.
export function metCondition(symbol) {
  const s = typeof symbol === 'string' ? symbol : '';
  if (s.includes('thunder')) return 'thunder';
  if (s.includes('snow')) return 'snow';
  if (s.includes('rain') || s.includes('sleet')) return 'rain';
  if (s.includes('fog')) return 'fog';
  if (s.includes('cloudy')) return 'cloudy';
  return 'clear';
}

// Only these fields ever leave the Worker; nothing else from request.cf.
export function shapeContext(cf, weather) {
  const c = cf || {};
  return {
    country: c.country ?? null,
    city: c.city ?? null,
    timezone: c.timezone ?? null,
    lat: round(c.latitude, 2),
    lon: round(c.longitude, 2),
    weather: weather ?? null,
  };
}

export function parseMet(json) {
  const entry = json?.properties?.timeseries?.[0]?.data;
  if (!entry) return null;
  const symbol = entry.next_1_hours?.summary?.symbol_code
    ?? entry.next_6_hours?.summary?.symbol_code;
  const tempC = entry.instant?.details?.air_temperature;
  if (!symbol) return null;
  return { condition: metCondition(symbol), tempC: typeof tempC === 'number' ? tempC : null, symbol };
}

// Seconds to cache a MET response: until its Expires header, at least 30 min.
export function cacheSeconds(expires, now = Date.now()) {
  const t = Date.parse(expires ?? '');
  if (!Number.isFinite(t)) return 1800;
  return Math.max(1800, Math.round((t - now) / 1000));
}
