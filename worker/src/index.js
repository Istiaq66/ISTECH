// IS-TECH Playground Worker.
// GET /context → the visitor's approximate location and live weather, used to
// set the Playground's language, season, day/night and weather. Nothing about
// the visitor is stored.
import { isAllowedOrigin, round, shapeContext, parseMet, trimMet, cacheSeconds } from './lib.js';

const MET_URL = 'https://api.met.no/weatherapi/locationforecast/2.0/compact';
const USER_AGENT = 'istech-playground/1.0 https://istech.netlify.app';

function corsHeaders(origin) {
  const h = { Vary: 'Origin' };
  if (isAllowedOrigin(origin)) {
    h['Access-Control-Allow-Origin'] = origin;
    h['Access-Control-Allow-Methods'] = 'GET, OPTIONS';
    h['Access-Control-Max-Age'] = '86400';
  }
  return h;
}

// The forecast is cached per 0.1° square until MET says it expires; the hour
// we are in is picked from it on every request, so the weather moves on.
async function weatherFor(lat, lon, ctx) {
  if (lat === null || lon === null) return null;
  const gLat = round(lat, 1);
  const gLon = round(lon, 1);
  const key = new Request(`https://met.cache/v2/${gLat}/${gLon}`);
  const cache = caches.default;
  const hit = await cache.match(key);
  if (hit) return parseMet(await hit.json());
  try {
    const res = await fetch(`${MET_URL}?lat=${gLat}&lon=${gLon}`, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
      signal: AbortSignal.timeout(2000),
    });
    if (!res.ok) return null;
    const small = trimMet(await res.json());
    const weather = parseMet(small);
    if (!weather) return null;
    const stored = new Response(JSON.stringify(small), {
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': `s-maxage=${cacheSeconds(res.headers.get('Expires'))}`,
      },
    });
    ctx.waitUntil(cache.put(key, stored));
    return weather;
  } catch {
    return null;
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin');

    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: isAllowedOrigin(origin) ? 204 : 403,
        headers: corsHeaders(origin),
      });
    }

    if (request.method === 'GET' && url.pathname === '/context') {
      const base = shapeContext(request.cf, null);
      const weather = await weatherFor(base.lat, base.lon, ctx);
      return new Response(JSON.stringify({ ...base, weather }), {
        headers: {
          ...corsHeaders(origin),
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'private, max-age=600',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }

    return new Response('Not found', { status: 404 });
  },
};
