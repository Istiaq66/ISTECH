import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  stripGutenberg, splitChapters, chunkPieces, toParagraphs, sanitizeWikiHtml,
} from '../tools/books/clean.mjs';

const SAMPLE = [
  'The Project Gutenberg eBook of Sample',
  'Licence words here.',
  '*** START OF THE PROJECT GUTENBERG EBOOK SAMPLE ***',
  '',
  'CHAPTER I. One',
  '',
  'First text.',
  '',
  'Produced by someone for Project Gutenberg.',
  '',
  'CHAPTER II. Two',
  '',
  'Second text.',
  '',
  'CHAPTER III. Three',
  '',
  'Third text.',
  '',
  '*** END OF THE PROJECT GUTENBERG EBOOK SAMPLE ***',
  'More licence.',
].join('\r\n');

test('stripGutenberg keeps only the book text and drops every Gutenberg line', () => {
  const out = stripGutenberg(SAMPLE);
  assert.doesNotMatch(out, /gutenberg/i);
  assert.doesNotMatch(out, /licence/i);
  assert.match(out, /^CHAPTER I\. One/);
  assert.match(out, /Third text\.$/);
});

test('splitChapters makes one titled chapter per heading', () => {
  const ch = splitChapters(stripGutenberg(SAMPLE), /^CHAPTER [IVXLC]+\..*$/m);
  assert.equal(ch.length, 3);
  assert.equal(ch[0].title, 'CHAPTER I. One');
  assert.equal(ch[1].body.trim(), 'Second text.');
  assert.equal(ch[2].body.trim(), 'Third text.');
});

test('splitChapters drops text before the first heading', () => {
  const ch = splitChapters('Contents\n\nHEAD A\n\na\n\nHEAD B\n\nb', /^HEAD .$/m);
  assert.deepEqual(ch.map((c) => c.title), ['HEAD A', 'HEAD B']);
});

test('chunkPieces groups short pieces under a range label', () => {
  const pieces = Array.from({ length: 10 }, (_, i) => ({ title: String(i + 1), body: `p${i + 1}` }));
  const groups = chunkPieces(pieces, 4, (a, b) => `${a}–${b}`);
  assert.deepEqual(groups.map((g) => g.title), ['1–4', '5–8', '9–10']);
  assert.match(groups[0].body, /p1[\s\S]*p4/);
});

test('toParagraphs escapes HTML and joins wrapped lines', () => {
  assert.equal(toParagraphs('a\nb\n\nc & <d>'), '<p>a b</p><p>c &amp; &lt;d&gt;</p>');
});

test('toParagraphs turns _underscored_ words into emphasis', () => {
  assert.equal(toParagraphs('a _very_ big cat'), '<p>a <em>very</em> big cat</p>');
});

test('sanitizeWikiHtml keeps only safe text tags', () => {
  assert.equal(
    sanitizeWikiHtml('<p class="x">a<a href="y">b</a><script>z</script><img src=q></p>'),
    '<p>ab</p>',
  );
  assert.equal(sanitizeWikiHtml('<h2 id="s">T</h2><p>x<br/>y <em>e</em> <style>p{}</style></p>'),
    '<h2>T</h2><p>x<br>y <em>e</em> </p>');
});

test('extractWikiParagraphs keeps the story paragraphs only', async () => {
  const { extractWikiParagraphs } = await import('../tools/books/clean.mjs');
  const html = '<div class="mw-parser-output"><p><style>x{}</style> </p>'
    + '<div class="wikisource-header-template"><div id="headertemplate" class="ws-noexport notheme"><div><p>লেখক</p></div></div></div>'
    + '<span class="pagenum ws-pagenum"><span class="pagenum-inner ws-noexport">&#8203;</span></span>'
    + '<div class="wst-center"><p><span style="font-size:182%;"><b>কাবুলিওয়ালা</b></span></p></div>'
    + '<p><span style="width:2em;">&#160;</span>আমার <i>মেয়ে</i> মিনি। </p><p>দ্বিতীয়<br/>লাইন</p>'
    + '<div class="footertemplate ws-noexport"><p>← আগে</p></div></div>';
  assert.equal(extractWikiParagraphs(html, 'কাবুলিওয়ালা'), '<p>আমার মেয়ে মিনি।</p><p>দ্বিতীয়<br>লাইন</p>');
});
