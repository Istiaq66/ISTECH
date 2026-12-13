// Builds playground/reading/books/ from the list in books.mjs.
// Run: node tools/books/build.mjs   (downloads are cached in tools/books/.cache/)
import { mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import {
  stripGutenberg, splitChapters, chunkPieces, toParagraphs, extractWikiParagraphs,
} from './clean.mjs';
import { BOOKS } from './books.mjs';

const OUT = new URL('../../playground/reading/books/', import.meta.url);
const CACHE = new URL('.cache/', import.meta.url);
const UA = 'istech-reading-bar-build/1.0 (static site; one-time download)';

async function cached(name, url) {
  const file = new URL(name, CACHE);
  if (existsSync(file)) return readFile(file, 'utf8');
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  const text = await res.text();
  await mkdir(CACHE, { recursive: true });
  await writeFile(file, text);
  return text;
}

const SMALL = new Set(['a', 'an', 'and', 'as', 'at', 'by', 'for', 'in', 'of', 'on', 'or', 'the', 'to', 'with', 'from']);
function niceTitle(raw) {
  let t = raw.replace(/\s+/g, ' ').trim()
    .replace(/^CHAPTER [IVXLC]+\.?\s*/i, '')
    .replace(/^[IVXLC]+\.?\s+/, '')
    .replace(/^[IVXLC]+\.?$/, '')
    .replace(/\.$/, '');
  if (t === t.toUpperCase()) {
    t = t.toLowerCase().split(' ').map((w, i) => {
      if (i > 0 && SMALL.has(w)) return w;
      return w.replace(/^([“"‘'(]*)(\p{L})/u, (_, p, c) => p + c.toUpperCase());
    }).join(' ').replace(/\b(Ii|Iii|Iv|Vi|Vii|Viii|Ix|Xi|Xii)\b/g, (r) => r.toUpperCase());
  }
  return t;
}

function tidy(body) {
  return body
    .replace(/\[(?:Illustration|Frontispiece)[\s\S]*?\]/g, '')
    .replace(/^PART [A-Z]+--.*$/gm, '')
    .replace(/^\s*THE END\.?\s*$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function gitanjali(text) {
  const intro = text.slice(text.indexOf('INTRODUCTION'), text.lastIndexOf('GITANJALI'));
  const poems = splitChapters(text.slice(text.lastIndexOf('GITANJALI')), /^\d+\.$/m)
    .map((p) => ({ title: p.title.replace('.', ''), body: tidy(p.body) }));
  return [
    { title: 'Introduction by W. B. Yeats', body: tidy(intro.replace(/^INTRODUCTION\s*/, '')) },
    ...chunkPieces(poems, 10, (a, b) => `Poems ${a}–${b}`),
  ];
}

// Split a long run of paragraphs into chapters of about `size` characters.
function splitHtml(html, size) {
  const paras = html.match(/<p>[\s\S]*?<\/p>/g) ?? [];
  const parts = [];
  let cur = '';
  for (const p of paras) {
    cur += p;
    if (cur.replace(/<[^>]+>/g, '').length >= size) { parts.push(cur); cur = ''; }
  }
  if (cur) {
    if (parts.length && cur.replace(/<[^>]+>/g, '').length < size / 3) parts[parts.length - 1] += cur;
    else parts.push(cur);
  }
  return parts;
}

const BN_DIGITS = '০১২৩৪৫৬৭৮৯';
const bnNum = (n) => String(n).replace(/\d/g, (d) => BN_DIGITS[d]);

async function buildBook(b) {
  let chapters; // [{title, html}]
  if (b.pg) {
    const raw = await cached(`pg${b.pg}.txt`, `https://www.gutenberg.org/cache/epub/${b.pg}/pg${b.pg}.txt`);
    let text = stripGutenberg(raw);
    if (b.startAfter) text = text.slice(text.search(b.startAfter)).replace(b.startAfter, '');
    let pieces = b.custom === 'gitanjali' ? gitanjali(text)
      : splitChapters(text, b.heading)
        .filter((c) => !(b.skip ?? []).includes(c.title.trim()))
        .map((c) => ({ title: niceTitle(c.title), body: tidy(c.body) }))
        .filter((c) => c.body.length >= 40);
    if (b.chunk) pieces = chunkPieces(pieces, b.chunk, (x, y) => `${x} – ${y}`);
    chapters = pieces.map((c) => ({ title: c.title, html: toParagraphs(c.body) }));
  } else {
    chapters = [];
    for (const w of b.ws) {
      const url = `https://bn.wikisource.org/w/api.php?action=parse&format=json&formatversion=2&prop=text&page=${encodeURIComponent(w.page)}`;
      const json = JSON.parse(await cached(`ws-${b.id}-${chapters.length}.json`, url));
      if (json.error) throw new Error(`${w.page}: ${json.error.info}`);
      let html = extractWikiParagraphs(json.parse.text, w.match ?? w.title);
      if (w.startAt) html = html.slice(html.lastIndexOf('<p>', html.indexOf(w.startAt)));
      if (b.splitLong) {
        splitHtml(html, b.splitLong).forEach((h, i) => chapters.push({ title: `${w.title} · ${bnNum(i + 1)}`, html: h }));
      } else {
        chapters.push({ title: w.title, html });
      }
    }
  }

  const dir = new URL(`${b.id}/`, OUT);
  await mkdir(dir, { recursive: true });
  await Promise.all(chapters.map((c, i) => writeFile(new URL(`${i + 1}.html`, dir), `${c.html}\n`)));
  const meta = { id: b.id, title: b.title, author: b.author, year: b.year, lang: b.lang };
  await writeFile(new URL('index.json', dir), `${JSON.stringify({ ...meta, chapters: chapters.map((c, i) => ({ n: i + 1, title: c.title })) }, null, 1)}\n`);
  console.log(`${b.id}: ${chapters.length} chapters`);
  return { ...meta, chapters: chapters.length, spine: b.spine };
}

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
const catalog = [];
for (const b of BOOKS) catalog.push(await buildBook(b)); // one at a time, politely
await writeFile(new URL('catalog.json', OUT), `${JSON.stringify(catalog, null, 1)}\n`);
