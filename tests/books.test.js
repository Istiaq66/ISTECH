import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('../playground/reading/', import.meta.url);
const BOOKS = new URL('books/', ROOT);
const json = (u) => JSON.parse(readFileSync(u, 'utf8'));

function walk(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

test('catalog has 12 books: 10 English, 2 Bangla, unique ids', () => {
  const cat = json(new URL('catalog.json', BOOKS));
  assert.equal(cat.length, 12);
  assert.equal(cat.filter((b) => b.lang === 'en').length, 10);
  assert.equal(cat.filter((b) => b.lang === 'bn').length, 2);
  assert.equal(new Set(cat.map((b) => b.id)).size, 12);
  for (const b of cat) {
    assert.ok(b.title && b.author && b.year, b.id);
    assert.match(b.spine, /^#[0-9a-f]{6}$/i, b.id);
  }
});

test('every book has its chapter files and they match the index', () => {
  for (const b of json(new URL('catalog.json', BOOKS))) {
    const idx = json(new URL(`${b.id}/index.json`, BOOKS));
    assert.equal(idx.chapters.length, b.chapters, b.id);
    idx.chapters.forEach((c, i) => {
      assert.equal(c.n, i + 1);
      assert.ok(c.title, `${b.id} ${c.n} title`);
      assert.ok(existsSync(new URL(`${b.id}/${c.n}.html`, BOOKS)), `${b.id}/${c.n}.html`);
    });
  }
});

test('known chapter counts', () => {
  const cat = Object.fromEntries(json(new URL('catalog.json', BOOKS)).map((b) => [b.id, b.chapters]));
  assert.deepEqual(
    { alice: cat.alice, 'wind-willows': cat['wind-willows'], 'secret-garden': cat['secret-garden'], 'treasure-island': cat['treasure-island'], 'eighty-days': cat['eighty-days'], sherlock: cat.sherlock },
    { alice: 12, 'wind-willows': 12, 'secret-garden': 27, 'treasure-island': 34, 'eighty-days': 37, sherlock: 12 },
  );
});

test('nothing in the Reading Bar names the source library', () => {
  for (const f of walk(ROOT.pathname.replace(/^\/([A-Za-z]:)/, '$1'))) {
    assert.doesNotMatch(readFileSync(f, 'utf8'), /gutenberg/i, f);
  }
});

test('chapter fragments use only plain text tags and are not empty', () => {
  for (const b of json(new URL('catalog.json', BOOKS))) {
    for (let n = 1; n <= b.chapters; n++) {
      const html = readFileSync(new URL(`${b.id}/${n}.html`, BOOKS), 'utf8');
      const tags = [...html.matchAll(/<\/?([a-z0-9]+)[^>]*>/gi)].map((m) => m[0]);
      for (const t of tags) assert.match(t, /^<\/?(p|br|em|strong|h2|h3)>$/, `${b.id}/${n}: ${t}`);
      assert.ok(html.replace(/<[^>]+>/g, '').length >= 200, `${b.id}/${n} too short`);
    }
  }
});

test('books open where they should', () => {
  const alice = json(new URL('alice/index.json', BOOKS));
  assert.match(alice.chapters[0].title, /Down the Rabbit-Hole/i);
  const gg = json(new URL('galpaguchchha/index.json', BOOKS));
  assert.ok(gg.chapters.some((c) => c.title.includes('কাবুলিওয়ালা')));
});
