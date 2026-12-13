# Playground stage 3: the Reading Bar — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A warm, private reading room in the House: a bookshelf of 12 public-domain books (10 English, 2 Bangla) that open into a paged reader with page turns, text size, light/sepia/dark, and a remembered place per book.

**Architecture:** A build script (`tools/books/`) downloads each book once, cleans it with tested pure functions, and commits chapter fragments as static HTML under `playground/reading/books/`. The room page (`playground/reading/`) is plain HTML/CSS/ES modules like the Prayer Room: an illustrated SVG room whose shelf spines are buttons, and a reader that paginates a chapter with CSS columns. Pure reader logic lives in `playground/assets/reading-core.js`.

**Tech Stack:** Static HTML/CSS, vanilla ES modules, Node 26 (`node --test`, build script with built-in `fetch`), no dependencies.

**Spec:** `docs/superpowers/specs/2026-12-13-playground-house-design.md` (§7.2 Reading Bar, §6.3 living world, §8 privacy, §10 stage 3).

## Global Constraints

- Books: family-friendly, pre-1930, out of copyright in the US and Bangladesh (author died ≤ 1965), at least one Tagore work, Bangla titles if any qualify.
- Project Gutenberg texts: strip the header/footer and the licence; **no file under `playground/reading/` may contain "Gutenberg"** (any case). Credit the source on the privacy page only as "public-domain texts".
- Wikisource texts: keep only `p`, `br`, `em`, `strong`, `h2`, `h3`; no links, images, scripts, styles or attributes.
- Nothing autoplays; no sound. Drinks menu is decoration only.
- Same look-and-feel rules as the Prayer Room: drawn SVG icons (no emoji as icons), Amiri display type, Hind Siliguri for Bangla, `[hidden]{display:none!important}`, reduced-motion path, 360 px and desktop, both languages, CSP clean.
- localStorage keys: `pg-reading` (settings) and `pg-book:<id>` (place). Nothing is sent anywhere.
- Commit/push only on the feature branch; ask the owner before merging to `main`.

## Review Focus

1. Changing text size mid-chapter keeps the reader on the same passage (place stored as a fraction, not a page number).
2. Next on the last page of a chapter opens the next chapter's first page; Back on the first page opens the previous chapter's **last** page; ends of the book stop cleanly.
3. A chapter file fails to load → message + Retry, reader stays usable.
4. Rotating a phone / resizing repaginates and keeps the place.
5. Bangla books render in Hind Siliguri with Bangla UI labels; long words never overflow a page.

---

### Task 1: Book cleaning functions

**Files:**
- Create: `tools/books/clean.mjs`, `tests/books-clean.test.js`

**Interfaces:**
- Produces: `stripGutenberg(text: string): string` (text between `*** START OF` and `*** END OF` lines, then every line matching `/gutenberg/i` removed); `splitChapters(text, headingRe: RegExp): {title, body}[]` (heading line → title; body is the text up to the next heading; text before the first heading is dropped); `chunkPieces(pieces: {title, body}[], size: number, label: (from, to) => string): {title, body}[]` (groups short poems/fables); `toParagraphs(body: string): string` (blank-line separated blocks → `<p>`, inner newlines → spaces, `_x_` → `<em>x</em>`, HTML-escaped); `sanitizeWikiHtml(html: string): string` (allowed tags only, attributes and everything else dropped, text kept).

- [ ] **Step 1: Write the failing tests**: `stripGutenberg` removes header, footer and a stray "Project Gutenberg" line; `splitChapters` on a 3-chapter sample gives 3 titled chapters; `chunkPieces(10 pieces, 4)` gives 3 groups titled by the label; `toParagraphs('a\nb\n\nc & <d>')` → `<p>a b</p><p>c &amp; &lt;d&gt;</p>`; `sanitizeWikiHtml('<p class="x">a<a href="y">b</a><script>z</script><img src=q></p>')` → `<p>ab</p>`.
- [ ] **Step 2: Run** `node --test tests/books-clean.test.js` — Expected: FAIL (module missing).
- [ ] **Step 3: Implement** the five functions in `tools/books/clean.mjs` (regex-based; the sanitizer tokenises tags and drops `script`/`style` content).
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `Reading Bar: book cleaning functions`.

### Task 2: Build the books

**Files:**
- Create: `tools/books/build.mjs`, `tools/books/books.mjs` (the list), `playground/reading/books/**` (generated, committed), `tests/books.test.js`

**Interfaces:**
- Consumes: Task 1 functions.
- Produces: `playground/reading/books/catalog.json` = `[{id, title, author, year, lang: 'en'|'bn', chapters: number, spine: '#hex'}]` in shelf order; per book `books/<id>/index.json` = `{id, title, author, year, lang, chapters: [{n, title}]}` and `books/<id>/<n>.html` (paragraph fragments, `n` from 1).

Books (`id` · source · how chapters are made):
| id | Title · author · year | Source | Chapters |
|---|---|---|---|
| gitanjali | Gitanjali · Rabindranath Tagore · 1912 | PG 7164 | Introduction, then poems I–CIII in groups of 10 |
| crescent-moon | The Crescent Moon · Rabindranath Tagore · 1913 | PG 6520 | poems in groups of 8 |
| galpaguchchha | গল্পগুচ্ছ (নির্বাচিত) · রবীন্দ্রনাথ ঠাকুর · ১৮৯১–৯৫ | bn.wikisource `গল্পগুচ্ছ (প্রথম খণ্ড)/` কাবুলিওয়ালা, পোস্ট্‌মাস্টার, ছুটি, সুভা, খোকাবাবুর প্রত্যাবর্তন, রামকানাইয়ের নির্বুদ্ধিতা | one story per chapter |
| hajabarala | হ য ব র ল · সুকুমার রায় · ১৯২১ | bn.wikisource `হ য ব র ল` | its sections, or whole text in ~3,000-char chapters at paragraph breaks |
| alice | Alice's Adventures in Wonderland · Lewis Carroll · 1865 | PG 11 | 12 |
| wind-willows | The Wind in the Willows · Kenneth Grahame · 1908 | PG 289 | 12 |
| secret-garden | The Secret Garden · Frances Hodgson Burnett · 1911 | PG 113 | 27 |
| jungle-book | The Jungle Book · Rudyard Kipling · 1894 | PG 236 | its stories |
| treasure-island | Treasure Island · Robert Louis Stevenson · 1883 | PG 120 | 34 |
| eighty-days | Around the World in Eighty Days · Jules Verne · 1873 | PG 103 | 37 |
| sherlock | The Adventures of Sherlock Holmes · Arthur Conan Doyle · 1892 | PG 1661 | 12 |
| aesop | The Aesop for Children · Aesop · 1919 | PG 19994 | fables in groups of 10 |

Fetch with a descriptive User-Agent, one request at a time. The heading regex per book is set in `books.mjs` after looking at each text (table of contents lines must not count as chapters).

- [ ] **Step 1: Write the failing test** `tests/books.test.js`: catalog has 12 books, 10 `en` + 2 `bn`, unique ids; every `index.json` chapter count equals the files present; chapter counts for alice 12, wind-willows 12, secret-garden 27, treasure-island 34, eighty-days 37, sherlock 12; **no file under `playground/reading/` matches `/gutenberg/i`**; every chapter fragment uses only the allowed tags and is ≥ 200 characters; first chapter of `alice` contains "Down the Rabbit-Hole"; `galpaguchchha` chapter titles include "কাবুলিওয়ালা".
- [ ] **Step 2: Run** `node --test tests/books.test.js` — Expected: FAIL (no catalog).
- [ ] **Step 3: Write `books.mjs` + `build.mjs`, run `node tools/books/build.mjs`**, read a sample of each book's first and last chapter to confirm clean starts/ends (no licence, no table of contents, no transcriber notes).
- [ ] **Step 4: Run the test** — Expected: PASS. Check total size (`du -sh playground/reading/books`), expected under 6 MB.
- [ ] **Step 5: Commit** `Reading Bar: twelve public-domain books, cleaned and split by chapter`.

### Task 3: Reader logic

**Files:**
- Create: `playground/assets/reading-core.js`, `tests/reading-core.test.js`

**Interfaces:**
- Produces: `FONT_STEPS = [0.9, 1, 1.12, 1.25, 1.4]` (rem multipliers); `THEMES = ['light', 'sepia', 'dark']`; `readSettings(raw) → {font: index 0–4, theme}` (bad/missing → `{font: 1, theme: 'sepia'}`); `readPlace(raw, chapterCount) → {chapter ≥ 1 ≤ count, fraction 0–1}` (bad → `{chapter: 1, fraction: 0}`); `pageFor(fraction, pageCount) → 0…pageCount-1`; `fractionFor(page, pageCount) → number` (page start); `step(place, dir: 1|-1, page, pageCount, chapterCount) → {action: 'page', page} | {action: 'chapter', chapter, atEnd: boolean} | {action: 'none'}`.

- [ ] **Step 1: Failing tests** for each function, including: `pageFor(fractionFor(7, 20), 13)` lands on the passage (page 4); `step` forward on the last page of the last chapter → `none`; back on page 0 of chapter 3 → `{action:'chapter', chapter: 2, atEnd: true}`; `readSettings('{"font":9}')` → defaults.
- [ ] **Step 2: Run** `node --test tests/reading-core.test.js` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `Reading Bar: reader logic`.

### Task 4: Strings, page, room art, House link

**Files:**
- Modify: `playground/assets/i18n/en.json`, `bn.json`, `tests/i18n.test.js` (add `reading.*` to REQUIRED), `playground/index.html` (Reading Bar becomes `<a class="room room-reading" href="reading/">`)
- Create: `playground/reading/index.html`, `playground/reading/reading.css`, `playground/reading/reading.js`

**Interfaces:**
- Produces: strings `reading.title, back, shelf_hint, lamp, lamp_warm, lamp_cool, menu_title, coffee, tea, juice, by, chapter, chapters, contents, close, prev_page, next_page, text_size, smaller, larger, theme, theme_light, theme_sepia, theme_dark, page_of, load_failed, retry, last_page`; DOM: each spine is `<button class="spine" data-book="<id>">` with the book title as its accessible name.

- [ ] **Step 1: Failing test**: add the keys to REQUIRED in `tests/i18n.test.js`; run — Expected: FAIL. Add both translations; run — Expected: PASS.
- [ ] **Step 2: Page**: same head pattern as the Prayer Room (GTM snippet, CSP meta with `connect-src 'self'` plus the Worker and analytics origins, `noindex`, canonical `/playground/reading/`, fonts Inter + Hind Siliguri + Amiri). Topbar (back to the House, title, language toggle).
- [ ] **Step 3: Room art** (original SVG, viewBox 800×560, phase CSS vars like the Prayer Room): wood-panelled wall, tall bookshelf with the 12 spines as real buttons (colours from `catalog.spine`, titles vertical, varied heights/tilts), arched window showing the sky by phase + rain/snow from `data-weather`, two lamps whose glow follows `--lamp` and a lamp switch button (warm ↔ cool white, saved in `pg-reading`), an armchair and side table, a chalk drinks board (coffee / tea / juice in the current language, decoration only, `aria-hidden`).
- [ ] **Step 4: House link**: Reading Bar opens `reading/`; house.css styles already cover `a.room`.
- [ ] **Step 5: Browser check**: 360 + 1280, four phases, both languages; spines reachable by Tab with visible focus; no console errors.
- [ ] **Step 6: Commit** `Reading Bar: room, shelf and strings`.

### Task 5: The reader

**Files:**
- Create: `playground/reading/reader.js`; modify `reading.js`, `reading.css`

**Interfaces:**
- Consumes: Task 3 functions, Task 2 files, Task 4 spines.

- [ ] **Step 1: Open**: tapping a spine slides the book out (CSS transform from the spine's rect) and opens a full-screen reader `<dialog>` (Esc closes, focus returns to the spine). Header: title, author, contents button (chapter list), settings (A− / A+, light/sepia/dark), close.
- [ ] **Step 2: Pages**: load `books/<id>/<n>.html` (fetch, cached in memory), paginate with CSS columns (`column-width` = page width, two pages side by side ≥ 960 px), move with `translateX`. Page turn: a CSS 3D page flip (`rotateY` on a duplicate page layer, 450 ms); reduced motion → instant. Controls: buttons, ←/→ keys, swipe. Footer: "Chapter n · page x of y". Bangla books: `lang="bn"`, Hind Siliguri, `overflow-wrap: anywhere`.
- [ ] **Step 3: Place**: save `{chapter, fraction}` to `pg-book:<id>` on every turn; reopen restores it; text size/theme change and `resize` (debounced) repaginate and keep the fraction (**Review Focus 1, 4**). Chapter ends use `step()` (**Review Focus 2**).
- [ ] **Step 4: Failure**: chapter fetch fails → message + Retry inside the page area (**Review Focus 3**).
- [ ] **Step 5: Browser check**: open Alice, turn to chapter 2 via Next at chapter end, Back returns to chapter 1's last page; change text size and stay on the passage; rotate 360×780 → 780×360 keeps the place; reload resumes; abort chapter route → Retry works; Bangla book shows Bangla text with no overflow; Esc returns focus to the spine; reduced motion has no flip.
- [ ] **Step 6: Commit** `Reading Bar: paged reader with page turns and remembered place`.

### Task 6: Privacy, docs, final checks, go live

**Files:**
- Modify: `playground/privacy.html` (en + bn), `README.md`

- [ ] **Step 1: Privacy**: "Reading Bar" section (both languages): books are public-domain texts served from this site; reading place, text size, theme and lamp choice stay in your browser; nothing is sent.
- [ ] **Step 2: README**: Reading Bar section: files, how to rebuild books (`node tools/books/build.mjs`), how to add a book (must be public domain in the US and Bangladesh; add to `books.mjs`, rebuild, run tests).
- [ ] **Step 3: Full check**: suite green; 360 + 1280, four phases, both languages, reduced motion, no console errors, CSP clean; `tools/` not reachable on the site (add `/tools/*` to the `_redirects` 404 list and check).
- [ ] **Step 4: Commit** `Playground stage 3: the Reading Bar`.
- [ ] **Step 5: Go live**: ask the owner, then fast-forward `main`, push, check `/playground/reading/` on Netlify.
