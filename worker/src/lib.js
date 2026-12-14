// Pure helpers for the Playground Worker (no Cloudflare globals, so they
// run under `node --test`).

import { GAMES } from '../../playground/arcade/core/economy.js';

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

// The finer kind of weather, for drawing it: clear, fair, partly, cloudy, fog,
// rain, showers, sleet, snow, thunder (drizzle is decided by the rain amount).
export function metDetail(symbol) {
  const s = typeof symbol === 'string' ? symbol : '';
  if (s.includes('thunder')) return 'thunder';
  if (s.includes('sleet')) return 'sleet';
  if (s.includes('snow')) return 'snow';
  if (s.includes('rainshowers')) return 'showers';
  if (s.includes('rain')) return 'rain';
  if (s.includes('fog')) return 'fog';
  if (s.startsWith('partlycloudy')) return 'partly';
  if (s.startsWith('cloudy')) return 'cloudy';
  if (s.startsWith('fair')) return 'fair';
  return 'clear';
}

export function metIntensity(symbol) {
  const s = typeof symbol === 'string' ? symbol : '';
  if (s.startsWith('light')) return 'light';
  if (s.startsWith('heavy')) return 'heavy';
  return 'moderate';
}

const numOr = (v, d = null) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

// The entry for the hour we are in: the last one that has started, else the first.
function entryNow(series, now) {
  let pick = series[0];
  for (const e of series) {
    const t = Date.parse(e?.time ?? '');
    if (Number.isFinite(t) && t <= now) pick = e;
  }
  return pick?.data;
}

export function parseMet(json, now = Date.now()) {
  const series = json?.properties?.timeseries;
  if (!Array.isArray(series) || !series.length) return null;
  const entry = entryNow(series, now);
  if (!entry) return null;
  const symbol = entry.next_1_hours?.summary?.symbol_code
    ?? entry.next_6_hours?.summary?.symbol_code;
  if (!symbol) return null;
  const d = entry.instant?.details ?? {};
  const precipMm = numOr(entry.next_1_hours?.details?.precipitation_amount);
  let detail = metDetail(symbol);
  if (symbol.startsWith('lightrain') && !symbol.includes('showers') && precipMm !== null && precipMm < 0.2) detail = 'drizzle';
  const windFrom = numOr(d.wind_from_direction);
  const cloud = numOr(d.cloud_area_fraction);
  return {
    condition: metCondition(symbol),
    detail,
    intensity: metIntensity(symbol),
    tempC: numOr(d.air_temperature),
    symbol,
    windMs: numOr(d.wind_speed),
    windFrom: windFrom === null ? null : Math.round(windFrom),
    cloud: cloud === null ? null : Math.round(cloud),
    precipMm,
  };
}

// What the Worker keeps in its cache: twelve hours, only the fields parseMet reads,
// so the right hour can be picked on each request while the forecast is cached.
export function trimMet(json) {
  const series = json?.properties?.timeseries;
  if (!Array.isArray(series)) return null;
  return {
    properties: {
      timeseries: series.slice(0, 12).map((e) => {
        const d = e?.data ?? {};
        const i = d.instant?.details ?? {};
        return {
          time: e?.time,
          data: {
            instant: { details: {
              air_temperature: i.air_temperature, wind_speed: i.wind_speed,
              wind_from_direction: i.wind_from_direction, cloud_area_fraction: i.cloud_area_fraction,
            } },
            ...(d.next_1_hours ? { next_1_hours: { summary: d.next_1_hours.summary, details: { precipitation_amount: d.next_1_hours.details?.precipitation_amount } } } : {}),
            ...(d.next_6_hours ? { next_6_hours: { summary: d.next_6_hours.summary } } : {}),
          },
        };
      }),
    },
  };
}

// Seconds to cache a MET response: until its Expires header, at least 30 min.
export function cacheSeconds(expires, now = Date.now()) {
  const t = Date.parse(expires ?? '');
  if (!Number.isFinite(t)) return 1800;
  return Math.max(1800, Math.round((t - now) / 1000));
}

// ---------- Hall of Fame ----------
export const TABS = ['collectors', 'tickets', ...GAMES];

// "Authorization: Bearer <id>.<secret>" → { id, secret }, or null.
export function parseAuth(header) {
  if (typeof header !== 'string' || header.length > 200) return null;
  const m = /^Bearer ([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(header);
  return m ? { id: m[1], secret: m[2] } : null;
}

export function hallCors(origin) {
  const h = { Vary: 'Origin' };
  if (isAllowedOrigin(origin)) {
    h['Access-Control-Allow-Origin'] = origin;
    h['Access-Control-Allow-Methods'] = 'GET, POST, DELETE, OPTIONS';
    h['Access-Control-Allow-Headers'] = 'Content-Type, Authorization';
    h['Access-Control-Max-Age'] = '86400';
  }
  return h;
}
