import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { HallCore } from '../src/hall-core.js';

// ctx.storage.sql look-alike over node:sqlite: exec(query, ...binds) → { toArray(), one() }.
function sqlite() {
  const db = new DatabaseSync(':memory:');
  return {
    exec(q, ...binds) {
      let rows = [];
      if (/^\s*(SELECT|WITH)\b/i.test(q)) rows = db.prepare(q).all(...binds).map((r) => ({ ...r }));
      else if (binds.length) db.prepare(q).run(...binds);
      else db.exec(q);
      return { toArray: () => rows, one: () => rows[0] };
    },
  };
}

const T0 = Date.UTC(2026, 11, 14, 6);
const DAY = '2026-12-14';

function hall() {
  const clock = { t: T0 };
  const core = new HallCore(sqlite(), { ADMIN_TOKEN: 'adm' }, { now: () => clock.t, rand: () => 0.9 });
  const call = async (method, path, { body, auth, ip = 'ip1' } = {}) => {
    const headers = { 'Content-Type': 'application/json', 'X-Ip-Hash': ip };
    if (auth) headers.Authorization = `Bearer ${auth}`;
    const res = await core.fetch(new Request(`https://hall${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }));
    return { status: res.status, body: await res.json() };
  };
  const join = async (nickname, tickets = 0, ip) => {
    const r = await call('POST', '/join', { body: { nickname, tickets, shelf: [] }, ip });
    return r.status === 200 ? { ...r.body, auth: `${r.body.id}.${r.body.secret}` } : r;
  };
  return { clock, call, join };
}

test('core: join, play a counted round, see it on the board', async () => {
  const h = hall();
  const a = await h.join('Rafi', 40);
  assert.equal(a.wallet.tickets, 40);
  const { body: { round } } = await h.call('POST', '/round', { body: { game: 'carrom' }, auth: a.auth });
  h.clock.t += 20_000;
  const e = await h.call('POST', '/event', { body: { kind: 'round', round, game: 'carrom', value: 6, date: DAY }, auth: a.auth });
  assert.equal(e.body.ok, true, JSON.stringify(e.body));
  const b = await h.call('GET', '/board?tab=carrom');
  assert.deepEqual(b.body.top, [{ nick: 'Rafi', value: 6 }]);
});

test('core: a round result and the next round sent together keep the paid tickets', async () => {
  const h = hall();
  const a = await h.join('Rafi');
  const { body: { round } } = await h.call('POST', '/round', { body: { game: 'carrom' }, auth: a.auth });
  h.clock.t += 20_000;
  const [e] = await Promise.all([
    h.call('POST', '/event', { body: { kind: 'round', round, game: 'carrom', value: 6, date: DAY }, auth: a.auth }),
    h.call('POST', '/round', { body: { game: 'carrom' }, auth: a.auth }),
  ]);
  assert.equal(e.body.ok, true, JSON.stringify(e.body));
  const me = await h.call('GET', '/me', { auth: a.auth });
  assert.equal(me.body.wallet.tickets, e.body.wallet.tickets);
  assert.ok(me.body.wallet.tickets >= 6);
});

test('core: the same result sent twice at once pays once and the payment stays', async () => {
  const h = hall();
  const a = await h.join('Rafi');
  const { body: { round } } = await h.call('POST', '/round', { body: { game: 'carrom' }, auth: a.auth });
  h.clock.t += 20_000;
  const send = () => h.call('POST', '/event', { body: { kind: 'round', round, game: 'carrom', value: 6, date: DAY }, auth: a.auth });
  const [x, y] = await Promise.all([send(), send()]);
  assert.deepEqual([x.body.ok, y.body.ok].sort(), [false, true]);
  const me = await h.call('GET', '/me', { auth: a.auth });
  assert.equal(me.body.wallet.tickets, (x.body.ok ? x : y).body.wallet.tickets);
});

test('core: a new round does not cancel the one whose result is still on its way', async () => {
  const h = hall();
  const a = await h.join('Rafi');
  const { body: { round } } = await h.call('POST', '/round', { body: { game: 'carrom' }, auth: a.auth });
  h.clock.t += 20_000;
  await h.call('POST', '/round', { body: { game: 'carrom' }, auth: a.auth });
  const e = await h.call('POST', '/event', { body: { kind: 'round', round, game: 'carrom', value: 6, date: DAY }, auth: a.auth });
  assert.equal(e.body.ok, true, JSON.stringify(e.body));
});

test('core: two joins with one name at once: one wins, the other is told it is taken', async () => {
  const h = hall();
  const [x, y] = await Promise.all([h.join('Rafi', 0, 'ip1'), h.join('rafi', 0, 'ip2')]);
  const statuses = [x.status ?? 200, y.status ?? 200].sort();
  assert.deepEqual(statuses, [200, 400]);
  assert.equal((x.status ? x : y).body.reason, 'taken');
});

test('core: a missing round body is a 400, not a crash', async () => {
  const h = hall();
  const a = await h.join('Rafi');
  const r = await h.call('POST', '/round', { body: null, auth: a.auth });
  assert.equal(r.status, 400);
});

test('core: the board serves only moves and ms for memory, never extra fields sent by a client', async () => {
  const h = hall();
  const a = await h.join('Rafi');
  const { body: { round } } = await h.call('POST', '/round', { body: { game: 'memory' }, auth: a.auth });
  h.clock.t += 40_000;
  const value = { moves: 10, ms: 30_000, junk: 'x'.repeat(500) };
  const e = await h.call('POST', '/event', { body: { kind: 'round', round, game: 'memory', value, date: DAY }, auth: a.auth });
  assert.equal(e.body.ok, true, JSON.stringify(e.body));
  const b = await h.call('GET', '/board?tab=memory');
  assert.deepEqual(b.body.top, [{ nick: 'Rafi', value: { moves: 10, ms: 30_000 } }]);
});
