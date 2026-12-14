// Hall of Fame smoke test against a running Worker (not part of `node --test`).
//   cd worker && cp .dev.vars.example .dev.vars
//   npx wrangler dev --port 8787 --persist-to <fresh empty folder>
//   node test/smoke-hall.mjs http://127.0.0.1:8787
// Uses Turnstile's always-pass test secret, so any token string is accepted.
import assert from 'node:assert/strict';

const base = process.argv[2] ?? 'http://127.0.0.1:8787';
const ORIGIN = 'http://127.0.0.1:8765';
const ADMIN = process.env.ADMIN_TOKEN ?? 'dev-admin';

async function call(method, path, { body, auth, origin = ORIGIN } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (origin) headers.Origin = origin;
  if (auth) headers.Authorization = `Bearer ${auth}`;
  const res = await fetch(base + path, { method, headers, body: body && JSON.stringify(body) });
  return { status: res.status, body: await res.json().catch(() => null) };
}
const join = (nickname, extra = {}) => call('POST', '/arcade/join', { body: { nickname, turnstile: 'test', tickets: 100, shelf: [], ...extra } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const today = new Date().toISOString().slice(0, 10);

const a = await join('Smoke1');
assert.equal(a.status, 200, JSON.stringify(a.body));
assert.equal(a.body.wallet.tickets, 100);
const auth = `${a.body.id}.${a.body.secret}`;

assert.equal((await join('smoke 1')).body.reason, 'taken');
assert.equal((await join('f u c k')).body.reason, 'rude');
assert.equal((await call('POST', '/arcade/join', { body: { nickname: 'Evil1', turnstile: 'x' }, origin: 'https://evil.example' })).status, 403);

// a round sent too early is not counted, and the round cannot be retried
const r1 = await call('POST', '/arcade/round', { body: { game: 'bug' }, auth });
assert.ok(r1.body.round);
const early = await call('POST', '/arcade/event', { body: { kind: 'round', round: r1.body.round, game: 'bug', value: 10, date: today }, auth });
assert.deepEqual([early.body.ok, early.body.reason, early.body.wallet.tickets], [false, 'fast', 100]);

// a real carrom round (15 s minimum) pays the server's tickets
const r2 = await call('POST', '/arcade/round', { body: { game: 'carrom' }, auth });
await sleep(15_500);
const won = await call('POST', '/arcade/event', { body: { kind: 'round', round: r2.body.round, game: 'carrom', value: 3, date: today }, auth });
assert.equal(won.body.ok, true, JSON.stringify(won.body));
assert.ok(won.body.wallet.tickets >= 103);
const again = await call('POST', '/arcade/event', { body: { kind: 'round', round: r2.body.round, game: 'carrom', value: 3, date: today }, auth });
assert.equal(again.body.reason, 'used');

// buying puts the player on the Collectors board
const bought = await call('POST', '/arcade/event', { body: { kind: 'buy', id: 'rocket' }, auth });
assert.equal(bought.body.ok, true);
const board = await call('GET', '/arcade/board?tab=collectors&me=1', { auth });
assert.deepEqual(board.body.top[0], { nick: 'Smoke1', value: 40 });
assert.equal(board.body.me.rank, 1);
const carrom = await call('GET', '/arcade/board?tab=carrom&me=1', { auth });
assert.deepEqual(carrom.body.top[0], { nick: 'Smoke1', value: 3 });
const me = await call('GET', '/arcade/me', { auth });
assert.equal(me.body.ranks.collectors, 1);

// the owner removes the player: the old login stops working and the name stays banned
const gone = await call('DELETE', '/arcade/player?nick=Smoke1', { auth: undefined, origin: null, body: undefined });
assert.equal(gone.status, 401); // no admin token
const removed = await fetch(`${base}/arcade/player?nick=Smoke1`, { method: 'DELETE', headers: { Authorization: `Bearer ${ADMIN}` } });
assert.equal((await removed.json()).found, true);
assert.equal((await call('GET', '/arcade/me', { auth })).status, 401);
assert.equal((await join('SMOKE1')).body.reason, 'banned');

// three joins per address a day: Smoke1 was the first
assert.equal((await join('Smoke2')).status, 200);
assert.equal((await join('Smoke3')).status, 200);
const fourth = await join('Smoke4');
assert.deepEqual([fourth.status, fourth.body.reason], [429, 'joins']);

console.log('smoke ok');
