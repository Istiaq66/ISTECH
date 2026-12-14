// Hall of Fame core: everything the Durable Object does, over an injected SQLite handle
// (`exec(query, ...binds)` returning a cursor with toArray()/one(), as ctx.storage.sql does),
// so it also runs under `node --test` with node:sqlite. hall.js wraps it as the Durable Object.
// The Worker sends it only requests that passed CORS (and, for joins, Turnstile).
import { GAMES } from '../../playground/arcade/core/economy.js';
import {
  newPlayer, rollWeek, applyRound, applyBonus, applyBuy, applyClaw, rateOk, collectValue, wallet, weekKey,
} from './hall-rules.js';
import { checkNickname, nickKey } from './names.js';
import { parseAuth, TABS } from './lib.js';

const HOUR = 3_600_000;
const WEEK = 7 * 24 * HOUR;
const JOINS_PER_DAY = 3;

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8' },
});
const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const token = (n) => b64url(crypto.getRandomValues(new Uint8Array(n)));
async function sha256(text) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return [...d].map((b) => b.toString(16).padStart(2, '0')).join('');
}
async function newLogin() {
  const secret = token(24);
  return { id: token(12), secret, hash: await sha256(secret) };
}
const randFloat = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

// Higher sort is better on every board; memory (fewer moves, then less time) is turned around.
const sortOf = (game, value) => (game === 'memory' ? -(value.moves * 1e7 + Math.min(value.ms, 1e7 - 1)) : value);

export class HallCore {
  constructor(sql, env = {}, { now = Date.now, rand = randFloat } = {}) {
    this.sql = sql;
    this.env = env;
    this.now = now;
    this.rand = rand;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS players (
        id TEXT PRIMARY KEY, secret_hash TEXT NOT NULL, nick TEXT NOT NULL, nick_key TEXT NOT NULL UNIQUE,
        state TEXT NOT NULL, collect INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS scores (
        id TEXT NOT NULL, week TEXT NOT NULL, tab TEXT NOT NULL, sort REAL NOT NULL, shown TEXT NOT NULL,
        PRIMARY KEY (id, week, tab));
      CREATE INDEX IF NOT EXISTS scores_board ON scores (week, tab, sort);
      CREATE TABLE IF NOT EXISTS rounds (
        id TEXT PRIMARY KEY, player TEXT NOT NULL, game TEXT NOT NULL, issued INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS bans (key TEXT PRIMARY KEY);
      CREATE TABLE IF NOT EXISTS joins (hash TEXT NOT NULL, at INTEGER NOT NULL);`);
  }

  // Every await happens here, before a request reads anything it will write: from then on
  // each request reads its player, applies the rule and writes in one synchronous step, so
  // two requests from one player can never interleave and undo each other.
  async fetch(request) {
    const url = new URL(request.url);
    const route = `${request.method} ${url.pathname}`;
    let body = null;
    if (request.method === 'POST') {
      try { body = JSON.parse(await request.text()); } catch { return json({ reason: 'body' }, 400); }
    }
    if (route === 'POST /join') return this.join(body, request.headers.get('X-Ip-Hash') || 'none', await newLogin());
    if (route === 'DELETE /player') return this.admin(request, url, 'remove');
    if (route === 'DELETE /ban') return this.admin(request, url, 'unban');
    const signed = route !== 'GET /board' || url.searchParams.get('me') === '1';
    const me = signed ? this.load(await this.verify(request)) : null;
    if (signed && !me) return json({ reason: 'auth' }, 401);
    if (route === 'GET /board') return this.board(url, me);
    if (route === 'GET /me') return json(this.meView(me));
    if (route === 'POST /round') return this.round(me, body);
    if (route === 'POST /event') return this.event(me, body);
    if (route === 'DELETE /me') { this.remove(me.id); return json({ ok: true }); }
    return json({ reason: 'route' }, 404);
  }

  // ---------- players ----------
  // The player id whose secret matches, or null. Reads only the hash: the state is loaded after.
  async verify(request) {
    const a = parseAuth(request.headers.get('Authorization'));
    if (!a) return null;
    const row = this.sql.exec('SELECT secret_hash FROM players WHERE id = ?', a.id).toArray()[0];
    if (!row) return null;
    return row.secret_hash === await sha256(a.secret) ? a.id : null;
  }

  load(id) {
    if (!id) return null;
    const row = this.sql.exec('SELECT id, nick, state FROM players WHERE id = ?', id).toArray()[0];
    return row ? { id: row.id, nick: row.nick, p: JSON.parse(row.state) } : null;
  }

  save(id, p) {
    this.sql.exec('UPDATE players SET state = ?, collect = ? WHERE id = ?', JSON.stringify(p), collectValue(p), id);
    this.score(id, p.week, 'tickets', p.weekTickets, p.weekTickets);
  }

  score(id, week, tab, sort, shown) {
    this.sql.exec(
      `INSERT INTO scores (id, week, tab, sort, shown) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (id, week, tab) DO UPDATE SET sort = excluded.sort, shown = excluded.shown`,
      id, week, tab, sort, JSON.stringify(shown),
    );
  }

  remove(id) {
    this.sql.exec('DELETE FROM players WHERE id = ?', id);
    this.sql.exec('DELETE FROM scores WHERE id = ?', id);
    this.sql.exec('DELETE FROM rounds WHERE player = ?', id);
  }

  join(body, hash, login) {
    const now = this.now();
    const nick = checkNickname(body?.nickname);
    if (!nick.ok) return json({ reason: nick.reason }, 400);
    const key = nickKey(nick.name);
    if (this.sql.exec('SELECT 1 FROM bans WHERE key = ?', `nick:${key}`).toArray().length) return json({ reason: 'banned' }, 400);
    this.sql.exec('DELETE FROM joins WHERE at < ?', now - 24 * HOUR);
    const n = this.sql.exec('SELECT COUNT(*) AS n FROM joins WHERE hash = ?', hash).one().n;
    if (n >= JOINS_PER_DAY) return json({ reason: 'joins' }, 429);
    if (this.sql.exec('SELECT 1 FROM players WHERE nick_key = ?', key).toArray().length) return json({ reason: 'taken' }, 400);
    const p = newPlayer({ tickets: body.tickets, shelf: body.shelf }, now);
    this.sql.exec(
      'INSERT INTO players (id, secret_hash, nick, nick_key, state, collect, created) VALUES (?, ?, ?, ?, ?, 0, ?)',
      login.id, login.hash, nick.name, key, JSON.stringify(p), now,
    );
    this.sql.exec('INSERT INTO joins (hash, at) VALUES (?, ?)', hash, now);
    return json({ id: login.id, secret: login.secret, nick: nick.name, wallet: wallet(p) });
  }

  meView(me) {
    const ranks = {};
    for (const tab of TABS) ranks[tab] = this.rankOf(me.id, tab, weekKey(this.now()))?.rank ?? null;
    return { nick: me.nick, wallet: wallet(me.p), ranks };
  }

  // ---------- rounds and events ----------
  round(me, body) {
    const game = body?.game;
    if (!GAMES.includes(game)) return json({ reason: 'game' }, 400);
    const now = this.now();
    const r = rateOk(me.p, now);
    if (!r.ok) return json({ reason: 'rate' }, 429);
    this.sql.exec('UPDATE players SET state = ? WHERE id = ?', JSON.stringify(r.p), me.id);
    // At most two unfinished rounds: the new one, and the newest before it, whose result
    // may still be on its way ("Again" tapped right after a round ends). Older ones go.
    this.sql.exec(
      `DELETE FROM rounds WHERE player = ? AND used = 0 AND id NOT IN
       (SELECT id FROM rounds WHERE player = ? AND used = 0 ORDER BY issued DESC LIMIT 1)`, me.id, me.id,
    );
    this.sql.exec('DELETE FROM rounds WHERE issued < ?', now - 2 * HOUR);
    const id = token(12);
    this.sql.exec('INSERT INTO rounds (id, player, game, issued) VALUES (?, ?, ?, ?)', id, me.id, game, now);
    return json({ round: id });
  }

  event(me, body) {
    const now = this.now();
    const rate = rateOk(me.p, now);
    if (!rate.ok) return json({ reason: 'rate' }, 429);
    let p = rate.p;
    let out;
    if (body?.kind === 'round') {
      const row = this.sql.exec('SELECT * FROM rounds WHERE id = ? AND player = ?', String(body.round ?? ''), me.id).toArray()[0];
      const same = row && row.game === body.game;
      if (same) this.sql.exec('UPDATE rounds SET used = 1 WHERE id = ?', row.id); // one try per round
      const r = applyRound(p, body, same ? { issuedAt: row.issued, used: row.used === 1 } : null, now);
      p = r.p;
      out = { ok: r.ok, reason: r.reason, tickets: r.tickets, capped: r.capped ?? false, daily: r.daily, isBest: r.isBest };
      if (r.ok && r.isBest) this.score(me.id, p.week, body.game, sortOf(body.game, r.value), r.value);
    } else if (body?.kind === 'bonus') {
      const r = applyBonus(p, body.date, now); p = r.p; out = { ok: r.ok, reason: r.reason };
    } else if (body?.kind === 'buy') {
      const r = applyBuy(p, body.id); p = r.p; out = { ok: r.ok, reason: r.reason };
    } else if (body?.kind === 'claw') {
      const r = applyClaw(p, this.rand); p = r.p; out = { ok: r.ok, reason: r.reason, won: r.won ?? null };
    } else {
      return json({ reason: 'kind' }, 400);
    }
    p = rollWeek(p, now);
    this.save(me.id, p);
    return json({ ...out, wallet: wallet(p) });
  }

  // ---------- boards ----------
  rows(tab, week, limit) {
    if (tab === 'collectors') {
      return this.sql.exec(
        'SELECT nick, collect AS value FROM players WHERE collect > 0 ORDER BY collect DESC, created LIMIT ?', limit,
      ).toArray();
    }
    return this.sql.exec(
      `SELECT p.nick AS nick, s.shown AS shown FROM scores s JOIN players p ON p.id = s.id
       WHERE s.week = ? AND s.tab = ? AND (s.tab != 'tickets' OR s.sort > 0)
       ORDER BY s.sort DESC, p.created LIMIT ?`, week, tab, limit,
    ).toArray().map((r) => ({ nick: r.nick, value: JSON.parse(r.shown) }));
  }

  rankOf(id, tab, week) {
    if (tab === 'collectors') {
      const mine = this.sql.exec('SELECT collect FROM players WHERE id = ?', id).toArray()[0];
      if (!mine || mine.collect <= 0) return null;
      const n = this.sql.exec('SELECT COUNT(*) AS n FROM players WHERE collect > ?', mine.collect).one().n;
      return { rank: n + 1, value: mine.collect };
    }
    const mine = this.sql.exec('SELECT sort, shown FROM scores WHERE id = ? AND week = ? AND tab = ?', id, week, tab).toArray()[0];
    if (!mine || (tab === 'tickets' && mine.sort <= 0)) return null;
    const n = this.sql.exec('SELECT COUNT(*) AS n FROM scores WHERE week = ? AND tab = ? AND sort > ?', week, tab, mine.sort).one().n;
    return { rank: n + 1, value: JSON.parse(mine.shown) };
  }

  board(url, me) {
    const tab = url.searchParams.get('tab');
    if (!TABS.includes(tab)) return json({ reason: 'tab' }, 400);
    const now = this.now();
    const week = weekKey(now);
    const out = {
      tab, week,
      top: this.rows(tab, week, 10),
      last: tab === 'collectors' ? [] : this.rows(tab, weekKey(now - WEEK), 3),
    };
    if (me) {
      out.me = this.rankOf(me.id, tab, week);
      out.nick = me.nick;
    }
    return json(out);
  }

  // ---------- the owner ----------
  async admin(request, url, what) {
    const want = this.env.ADMIN_TOKEN;
    if (!want || request.headers.get('Authorization') !== `Bearer ${want}`) return json({ reason: 'auth' }, 401);
    const key = nickKey(url.searchParams.get('nick') ?? '');
    if (!key) return json({ reason: 'nick' }, 400);
    if (what === 'unban') {
      this.sql.exec('DELETE FROM bans WHERE key = ?', `nick:${key}`);
      return json({ ok: true });
    }
    const row = this.sql.exec('SELECT id FROM players WHERE nick_key = ?', key).toArray()[0];
    this.sql.exec('INSERT OR IGNORE INTO bans (key) VALUES (?)', `nick:${key}`);
    if (!row) return json({ ok: true, found: false });
    this.remove(row.id);
    this.sql.exec('INSERT OR IGNORE INTO bans (key) VALUES (?)', `id:${row.id}`);
    return json({ ok: true, found: true });
  }
}
