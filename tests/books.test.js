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

test('catalog has 15 books: 14 English, 1 Bangla, unique ids, each in a known category', () => {
  const cat = json(new URL('catalog.json', BOOKS));
  assert.equal(cat.length, 15);
  assert.equal(cat.filter((b) => b.lang === 'en').length, 14);
  assert.equal(cat.filter((b) => b.lang === 'bn').length, 1);
  assert.equal(new Set(cat.map((b) => b.id)).size, 15);
  for (const b of cat) assert.ok(['islamic', 'self-help', 'stories'].includes(b.cat), `${b.id} cat ${b.cat}`);
  assert.equal(cat.filter((b) => b.cat === 'self-help').length, 7);
  assert.equal(cat.filter((b) => b.cat === 'islamic').length, 1);
  for (const b of cat) {
    assert.ok(b.title && b.author && b.year, b.id);
    assert.match(b.spine, /^#[0-9a-f]{6}$/i, b.id);
    assert.ok(b.short && b.short.length <= 18, `${b.id} spine name "${b.short}" fits a spine`);
  }
});

test('recommended shelf: link-only cards, each in a known category, linking to Open Library', () => {
  const rec = json(new URL('recommended.json', ROOT));
  assert.ok(rec.length >= 20);
  assert.equal(new Set(rec.map((b) => b.id)).size, rec.length);
  for (const b of rec) {
    assert.ok(['self-help', 'islamic', 'programming', 'mobile', 'business'].includes(b.cat), `${b.id} cat ${b.cat}`);
    assert.ok(b.title && b.author && b.desc, b.id);
    assert.match(b.link, /^https:\/\/openlibrary\.org\/works\/OL\d+W$/, b.id);
    assert.doesNotMatch(`${b.title} ${b.author}`, /tagore|ঠাকুর|রবীন্দ্র/i, b.id);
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

const EXPECTED = {
  alice: 12, 'wind-willows': 12, 'secret-garden': 27, 'treasure-island': 34, sherlock: 12,
  'confessions-ghazzali': 8, 'as-a-man-thinketh': 7, 'self-help': 13, meditations: 12,
  'twenty-four-hours': 12, franklin: 19, 'art-of-war': 13, 'acres-of-diamonds': 12,
};
test('known chapter counts', () => {
  const cat = Object.fromEntries(json(new URL('catalog.json', BOOKS)).map((b) => [b.id, b.chapters]));
  assert.deepEqual(
    Object.fromEntries(Object.keys(EXPECTED).map((k) => [k, cat[k]])),
    EXPECTED,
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
  assert.equal(json(new URL('as-a-man-thinketh/index.json', BOOKS)).chapters[0].title, 'Thought and Character');
  assert.match(json(new URL('self-help/index.json', BOOKS)).chapters[0].title, /National and Individual/);
  assert.equal(json(new URL('art-of-war/index.json', BOOKS)).chapters[0].title, 'Laying Plans');
  assert.equal(json(new URL('confessions-ghazzali/index.json', BOOKS)).chapters.at(-1).title, 'The Reality of Inspiration: Its Importance for the Human Race');
  const hb = json(new URL('hajabarala/index.json', BOOKS));
  assert.ok(hb.chapters.length >= 5);
  // chapter names line up with the text, even where a heading had nothing under it
  const acres = json(new URL('acres-of-diamonds/index.json', BOOKS)).chapters.map((c) => c.title);
  assert.equal(acres[2], 'His Life: The Story of the Sword');
  assert.equal(acres.at(-1), 'Fifty Years on the Lecture Platform');
  assert.equal(new Set(acres).size, acres.length, 'no repeated chapter names');
});

// Owner's rule: no Tagore, and no books whose stories turn on Hindu religion.
test('owner-excluded books are not on the shelf or the site', () => {
  const EXCLUDED = ['gitanjali', 'crescent-moon', 'galpaguchchha', 'jungle-book', 'eighty-days'];
  const cat = json(new URL('catalog.json', BOOKS));
  for (const id of EXCLUDED) {
    assert.ok(!cat.some((b) => b.id === id), `${id} in catalog`);
    assert.ok(!existsSync(new URL(`${id}/`, BOOKS)), `${id}/ still published`);
  }
  for (const b of cat) assert.doesNotMatch(`${b.author} ${b.title}`, /tagore|ঠাকুর|রবীন্দ্র/i, b.id);
});
