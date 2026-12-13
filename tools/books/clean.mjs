// Pure text-cleaning helpers for the Reading Bar book build.

const nl = (s) => s.replace(/\r\n?/g, '\n');

// Keep only the book: the text between the START and END markers, minus any
// line that still names the source.
export function stripGutenberg(text) {
  const lines = nl(text).split('\n');
  const start = lines.findIndex((l) => /^\*\*\* ?START OF/i.test(l));
  const end = lines.findIndex((l) => /^\*\*\* ?END OF/i.test(l));
  const body = lines.slice(start + 1, end === -1 ? undefined : end);
  return body.filter((l) => !/gutenberg/i.test(l)).join('\n').trim();
}

// One chapter per heading line; text before the first heading is dropped.
export function splitChapters(text, headingRe) {
  const re = new RegExp(headingRe.source, headingRe.flags.includes('g') ? headingRe.flags : `${headingRe.flags}g`);
  const marks = [...nl(text).matchAll(re)];
  const src = nl(text);
  return marks.map((m, i) => ({
    title: m[0].trim(),
    body: src.slice(m.index + m[0].length, i + 1 < marks.length ? marks[i + 1].index : undefined).replace(/^\n+|\n+$/g, ''),
  }));
}

// Group short pieces (poems, fables) into chapters of `size`.
export function chunkPieces(pieces, size, label) {
  const out = [];
  for (let i = 0; i < pieces.length; i += size) {
    const group = pieces.slice(i, i + size);
    out.push({
      title: label(group[0].title, group[group.length - 1].title),
      body: group.map((p) => `${p.title}\n\n${p.body}`).join('\n\n'),
    });
  }
  return out;
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Blank-line separated blocks become paragraphs.
export function toParagraphs(body) {
  return nl(body).split(/\n\s*\n/).map((b) => b.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean)
    .map((b) => `<p>${esc(b).replace(/_([^_]+)_/g, '<em>$1</em>')}</p>`).join('');
}

const ALLOWED = new Set(['p', 'br', 'em', 'strong', 'h2', 'h3']);
const DROP_WITH_CONTENT = new Set(['script', 'style', 'sup', 'table', 'noscript']);

// Keep text and a few plain tags (no attributes); drop everything else.
export function sanitizeWikiHtml(html) {
  let out = '';
  let skip = 0; // depth inside a dropped-with-content element
  let skipTag = '';
  const re = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b[^>]*?(\/?)>|<!--[\s\S]*?-->|([^<]+)|</g;
  for (const m of html.matchAll(re)) {
    const [, close, rawTag, , text] = m;
    if (text !== undefined || m[0] === '<') {
      if (!skip) out += text ?? '&lt;';
      continue;
    }
    if (!rawTag) continue; // comment
    const tag = rawTag.toLowerCase();
    if (skip) {
      if (tag === skipTag) skip += close ? -1 : 1;
      continue;
    }
    if (DROP_WITH_CONTENT.has(tag) && !close) { skip = 1; skipTag = tag; continue; }
    if (!ALLOWED.has(tag)) continue;
    if (tag === 'br') { if (!close) out += '<br>'; continue; }
    out += close ? `</${tag}>` : `<${tag}>`;
  }
  return out;
}

// Remove every element whose class list contains `cls`, with its content.
function removeByClass(html, cls) {
  const open = new RegExp(`<([a-zA-Z][a-zA-Z0-9]*)\\b[^>]*\\bclass="[^"]*\\b${cls}\\b[^"]*"[^>]*>`, 'g');
  let out = html;
  for (let m = open.exec(out); m; m = open.exec(out)) {
    const tag = m[1].toLowerCase();
    const re = new RegExp(`<(/?)${tag}\\b[^>]*>`, 'gi');
    re.lastIndex = m.index + m[0].length;
    let depth = 1;
    let end = out.length;
    for (let t = re.exec(out); t; t = re.exec(out)) {
      depth += t[1] ? -1 : 1;
      if (depth === 0) { end = t.index + t[0].length; break; }
    }
    out = out.slice(0, m.index) + out.slice(end);
    open.lastIndex = m.index;
  }
  return out;
}

const decode = (s) => s.replace(/&#160;|&nbsp;/g, ' ').replace(/&#8203;|​/g, '')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));

// A Wikisource page (action=parse HTML) → clean paragraphs; the title line is dropped.
export function extractWikiParagraphs(html, title) {
  const body = removeByClass(html.replace(/<style[\s\S]*?<\/style>/gi, ''), 'ws-noexport');
  const paras = [...body.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)]
    .map((m) => sanitizeWikiHtml(decode(m[1])).replace(/\s+/g, ' ').trim())
    .filter((p) => p.replace(/<[^>]+>/g, '').trim() && p.replace(/<[^>]+>/g, '').trim() !== title);
  return paras.map((p) => `<p>${p}</p>`).join('');
}
