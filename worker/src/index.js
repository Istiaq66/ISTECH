// IS-TECH Playground Worker.
// GET /context → the visitor's approximate location and live weather, used to
// set the Playground's language, season, day/night and weather. Nothing about
// the visitor is stored.
// /arcade/* → the Hall of Fame (opt-in Arcade leaderboard), kept in the Hall Durable Object.
import { isAllowedOrigin, round, shapeContext, parseMet, trimMet, cacheSeconds, hallCors } from './lib.js';

export { Hall } from './hall.js';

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

// ---------- Hall of Fame ----------
const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const ADMIN_PATHS = new Set(['/arcade/player', '/arcade/ban']);
const MAX_BODY = 4096;

async function sha256hex(text) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return [...d].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function hallJson(body, status, origin, extra = {}) {
  return new Response(typeof body === 'string' ? body : JSON.stringify(body), {
    status,
    headers: {
      ...hallCors(origin), ...extra,
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

async function human(token, ip, secret) {
  if (typeof token !== 'string' || !token || token.length > 2048) return false;
  const form = new FormData();
  form.append('secret', secret);
  form.append('response', token);
  if (ip) form.append('remoteip', ip);
  try {
    const res = await fetch(SITEVERIFY, { method: 'POST', body: form, signal: AbortSignal.timeout(5000) });
    return (await res.json()).success === true;
  } catch {
    return false;
  }
}

async function hall(request, env, ctx, url, origin) {
  const path = url.pathname.slice('/arcade'.length);
  const writes = request.method === 'POST' || request.method === 'DELETE';
  if (writes && !ADMIN_PATHS.has(url.pathname) && !isAllowedOrigin(origin)) return hallJson({ reason: 'origin' }, 403, origin);

  const headers = new Headers();
  const auth = request.headers.get('Authorization');
  if (auth) headers.set('Authorization', auth);
  let body;
  if (request.method === 'POST') {
    body = await request.text();
    if (body.length > MAX_BODY) return hallJson({ reason: 'body' }, 413, origin);
    headers.set('Content-Type', 'application/json');
  }

  if (request.method === 'POST' && path === '/join') {
    if (!env.TURNSTILE_SECRET || !env.IP_HASH_SALT) return hallJson({ reason: 'setup' }, 503, origin);
    let parsed;
    try { parsed = JSON.parse(body); } catch { return hallJson({ reason: 'body' }, 400, origin); }
    const ip = request.headers.get('CF-Connecting-IP') || '';
    if (!await human(parsed?.turnstile, ip, env.TURNSTILE_SECRET)) return hallJson({ reason: 'human' }, 403, origin);
    headers.set('X-Ip-Hash', (await sha256hex(env.IP_HASH_SALT + ip)).slice(0, 32));
  }

  // the public board, without "me", is the same for everyone: keep it at the edge for 30 s
  const cacheable = request.method === 'GET' && path === '/board' && url.searchParams.get('me') !== '1';
  const cacheKey = cacheable ? new Request(`https://hall.cache/board/${encodeURIComponent(url.searchParams.get('tab') ?? '')}`) : null;
  if (cacheKey) {
    const hit = await caches.default.match(cacheKey);
    if (hit) return hallJson(await hit.text(), 200, origin, { 'Cache-Control': 'public, max-age=30' });
  }

  const stub = env.HALL.get(env.HALL.idFromName('hall'));
  const res = await stub.fetch(`https://hall${path}${url.search}`, { method: request.method, headers, body });
  const text = await res.text();
  if (cacheKey && res.ok) {
    ctx.waitUntil(caches.default.put(cacheKey, new Response(text, { headers: { 'Cache-Control': 's-maxage=30' } })));
  }
  return hallJson(text, res.status, origin, { 'Cache-Control': cacheable ? 'public, max-age=30' : 'no-store' });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin');

    if (url.pathname.startsWith('/arcade/')) {
      if (request.method === 'OPTIONS') {
        return new Response(null, { status: isAllowedOrigin(origin) ? 204 : 403, headers: hallCors(origin) });
      }
      return hall(request, env, ctx, url, origin);
    }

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
