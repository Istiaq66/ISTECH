import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHall } from '../playground/arcade/hall-api.js';

const reply = (status, body) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));

function setup(answer, over = {}) {
  const calls = [];
  let gone = 0;
  const hall = createHall({
    base: 'https://w.example',
    fetch: (url, init) => { calls.push({ url, init }); return answer(url, init); },
    timeout: 20,
    getAuth: () => ({ id: 'abc', secret: 'xyz' }),
    onGone: () => { gone += 1; },
    ...over,
  });
  return { hall, calls, gone: () => gone };
}

test('a 2xx answer is passed through, with the player token on signed-in calls', async () => {
  const { hall, calls } = setup(() => reply(200, { wallet: { tickets: 5, prizes: [] } }));
  assert.deepEqual(await hall.me(), { wallet: { tickets: 5, prizes: [] } });
  assert.equal(calls[0].url, 'https://w.example/arcade/me');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer abc.xyz');
});

test('a request that never answers is offline after the timeout', async () => {
  const { hall } = setup((url, init) => new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(new Error('aborted')))));
  assert.deepEqual(await hall.round('bug'), { offline: true });
});

test('a network error or a plain 5xx is offline; a 5xx with a reason is that error', async () => {
  assert.deepEqual(await setup(() => Promise.reject(new TypeError('net'))).hall.board('kite'), { offline: true });
  assert.deepEqual(await setup(() => reply(500, null)).hall.board('kite'), { offline: true });
  assert.deepEqual(await setup(() => reply(503, { reason: 'setup' })).hall.join({ nickname: 'A1' }), { error: 'setup', status: 503 });
});

test('a 4xx is an error with its reason', async () => {
  assert.deepEqual(await setup(() => reply(400, { reason: 'taken' })).hall.join({ nickname: 'Ali' }), { error: 'taken', status: 400 });
  assert.deepEqual(await setup(() => reply(429, { reason: 'rate' })).hall.event({ kind: 'claw' }), { error: 'rate', status: 429 });
});

test('401 on a signed-in call means the player is gone: onGone once, then { gone: true }', async () => {
  const s = setup(() => reply(401, { reason: 'auth' }));
  assert.deepEqual(await s.hall.me(), { gone: true });
  assert.equal(s.gone(), 1);
});

test('join sends no token and never reports gone', async () => {
  const s = setup(() => reply(401, { reason: 'auth' }));
  const r = await s.hall.join({ nickname: 'Ali', turnstile: 't' });
  assert.deepEqual(r, { error: 'auth', status: 401 });
  assert.equal(s.gone(), 0);
  assert.equal(s.calls[0].init.headers.Authorization, undefined);
  assert.equal(s.calls[0].init.method, 'POST');
  assert.deepEqual(JSON.parse(s.calls[0].init.body), { nickname: 'Ali', turnstile: 't' });
});

test('the board asks for "me" only when signed in, and leave is a DELETE', async () => {
  const s = setup(() => reply(200, { top: [] }));
  await s.hall.board('tickets', true);
  await s.hall.board('tickets', false);
  await s.hall.leave();
  assert.equal(s.calls[0].url, 'https://w.example/arcade/board?tab=tickets&me=1');
  assert.equal(s.calls[0].init.headers.Authorization, 'Bearer abc.xyz');
  assert.equal(s.calls[1].url, 'https://w.example/arcade/board?tab=tickets');
  assert.equal(s.calls[1].init.headers.Authorization, undefined);
  assert.deepEqual([s.calls[2].url, s.calls[2].init.method], ['https://w.example/arcade/me', 'DELETE']);
});

test('signed-in calls without a login are gone without touching the network', async () => {
  const s = setup(() => reply(200, {}), { getAuth: () => null });
  assert.deepEqual(await s.hall.me(), { gone: true });
  assert.equal(s.calls.length, 0);
});
