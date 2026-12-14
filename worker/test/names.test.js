import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nickKey, checkNickname } from '../src/names.js';

test('look-alikes share one key', () => {
  const k = nickKey('Ali');
  for (const n of ['ALI', 'A l i', '@li', 'a.l.i', 'Aaliii', 'a_l-i']) assert.equal(nickKey(n), k, n);
  assert.notEqual(nickKey('Alif'), k);
});

test('Bangla names keep their own letters in the key', () => {
  assert.equal(nickKey('মেঘলা'), nickKey(' মেঘলা '));
  assert.notEqual(nickKey('মেঘলা'), nickKey('মেঘ'));
});

test('good names pass, in both scripts, trimmed with inner spaces collapsed', () => {
  for (const n of ['Rafi_99', 'মেঘলা', 'Kite Queen', 'x.y-z', 'Zed']) assert.equal(checkNickname(n).ok, true, n);
  assert.equal(checkNickname('  Kite   Queen ').name, 'Kite Queen');
});

test('bad names say why', () => {
  assert.equal(checkNickname('a').reason, 'length');
  assert.equal(checkNickname('a'.repeat(17)).reason, 'length');
  assert.equal(checkNickname(42).reason, 'length');
  assert.equal(checkNickname('hi<b>').reason, 'chars');
  assert.equal(checkNickname('emoji😀').reason, 'chars');
  assert.equal(checkNickname('go.com').reason, 'link');
  assert.equal(checkNickname('www site').reason, 'link');
  assert.equal(checkNickname('http x').reason, 'link');
  assert.equal(checkNickname('01712345678').reason, 'phone');
  assert.equal(checkNickname('0171 234 5678').reason, 'phone');
  assert.equal(checkNickname('IS-TECH').reason, 'reserved');
  assert.equal(checkNickname('Admin').reason, 'reserved');
  assert.equal(checkNickname('m0derat0r').reason, 'reserved');
  for (const n of ['f u c k', 'Fuuuck', 'sh1t', 'chod', 'magi', 'মাগি', 'বাল', 'b1tch']) assert.equal(checkNickname(n).reason, 'rude', n);
});

test('ordinary words that only look close are fine', () => {
  for (const n of ['Scunthorpe', 'Classic', 'Shital', 'Bashir']) assert.equal(checkNickname(n).ok, true, n);
  for (const n of ['Nigar', 'Nigar Sultana', 'Badminton', 'Bal Raj', 'Iqbal']) assert.equal(checkNickname(n).ok, true, n);
  for (const n of ['n1gga', 'Niggas', 'Admin99', 'Rafi Admin', 'istech fan']) assert.equal(checkNickname(n).ok, false, n);
});
