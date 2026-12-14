# Playground stage 4: the Arcade — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A neon arcade room in the House with three short, original, touch-first games: Bug Squash, Memory Match and Hex Mini. Each game keeps a best score in the visitor's browser.

**Architecture:** The game rules live in `playground/assets/arcade-core.js` as pure functions that take an injected random source, and they are unit-tested. The room page `playground/arcade/` is built like the Reading Bar: an illustrated SVG room following the visitor's world (language, day phase, live weather in a window). It has three cabinets as real HTML buttons and a game list for keyboard and screen-reader users. A cabinet opens a `<dialog>` that lazy-loads one game module from `playground/arcade/games/`. Each module draws with SVG/DOM, not canvas, so every target is a real element.

**Tech Stack:** Static HTML/CSS, vanilla ES modules, Node 26 `node --test`, no dependencies.

**Spec:** `docs/superpowers/specs/2026-12-13-playground-house-design.md` (§7.3 Arcade, §6.3 living world, §8 privacy, §10 stage 4).

## Global Constraints

- Games are original. No other game's look, names or art. Hex Mini is a simplified taste of the owner's own Hex Stack Sort: one small board. It ends with "Get the full game" linking to `https://hex-stack-sort.web.app/` (the game is not on the Play Store yet).
- Each round lasts 1–3 minutes. Touch-first: targets ≥ 44 px. Works at 360 px and on desktop, in both languages.
- No sound, no autoplay, no flashing. Games pause when the tab is hidden or the dialog closes.
- Best scores are stored only in `localStorage` key `pg-arcade`. Nothing is sent anywhere. The privacy page says so in English and Bangla.
- Reduced motion: Bug Squash bugs appear and fade in place instead of crawling. There are no card flips or slides, only instant state changes with colour.
- Same look-and-feel rules as the other rooms: drawn SVG icons (no emoji), `[hidden]{display:none!important}`, CSP `<meta>` copied from the Reading Bar, text set via `textContent` only.
- Commit on `feature/playground`. Ask the owner before pushing to `main`.

## Review Focus

1. Memory Match: tapping a third card while two mismatched cards are still showing must not break the count. That tap closes the pair and opens the new card.
2. Hex Mini merge chain: it must terminate and leave no two neighbouring stacks with the same top colour. A clear frees its cell.
3. Closing the game dialog mid-round (Escape or ✕) stops all timers. Reopening starts a fresh round.
4. A corrupt `pg-arcade` value must not crash the page. It is read as "no best yet".
5. Bangla: digits and labels in the HUD fit at 360 px.

---

### Task 1: Game rules (`arcade-core.js`)

**Files:** Create `playground/assets/arcade-core.js`, `tests/arcade-core.test.js`

**Produces:**
- `seeded(seed: number): () => number`: mulberry32.
- `readBest(raw: string|null): {bug: number, memory: {moves, ms}|null, hex: number}`; `better(game, old, next): boolean`. Bug and hex: higher wins. Memory: fewer moves wins, then less time.
- Bug Squash: `ROUND_MS = 60000`; `waveAt(elapsedMs) = min(3, floor(elapsedMs / 15000))`; `waveSpec(n) → {spawnMs, speed, maxAlive, lifeMs}`, faster each wave; `spawnBug(rand, wave, w, h) → {x, y, vx, vy, born}` inside the field; `stepBug(b, dtMs, w, h)` moves and bounces off the walls, staying inside.
- Memory Match: `ICONS` (8 ids); `deal(rand) → {cards: [{icon, up, done}]×16, open: [], moves: 0}` (each icon twice); `flip(s, i) → {s, result: 'ignore'|'one'|'match'|'miss'|'won'}`; `settle(s)` turns a missed pair face down. Flipping while a missed pair shows settles it first.
- Hex Mini: `CLEAR_AT = 10`, `TARGET`, `COLOURS`; `cells(radius) → keys "q,r"`; `neighbours(key)`; `topRun(stack) → {colour, n}`; `makeStack(rand) → colour[]` (2–5 tiles, at most 2 runs); `resolve(board, at) → {board, steps, cleared}`. Neighbours with the same top colour move their top run onto the cell. Each touched cell is re-checked. A top run ≥ CLEAR_AT clears. The input board is never mutated. `applyStep(board, step)` replays one step for animation. `hasRoom(board)`.

- [ ] Step 1: Write failing tests:
  - `seeded` is repeatable.
  - `readBest` survives `null`, `'{'` and wrong types.
  - `better` ordering for all three games.
  - The wave spec gets strictly harder 0→3.
  - `stepBug` stays in bounds over 1,000 steps.
  - `deal` gives 8 pairs.
  - flip sequences: one → match, one → miss → third tap settles and opens, done/up card ignored, last pair → `won`, moves counted per pair.
  - `resolve` merges a neighbour's top run (not the whole stack).
  - A chain across 3 cells.
  - A run of 10 clears and empties the cell.
  - Afterwards no two neighbours share a top colour.
  - Input not mutated.
  - Replaying `steps` with `applyStep` equals the returned board.
  - A simple greedy player wins at least 30% of 40 seeded games within the board, which proves the level is fair.
- [ ] Step 2: Run `node --test tests/arcade-core.test.js`. Expected: FAIL (module missing).
- [ ] Step 3: Implement. Tune `TARGET`/`COLOURS`/radius until the fairness test passes, then record the values.
- [ ] Step 4: Run again. Expected: PASS. Commit `Arcade: game rules for Bug Squash, Memory Match and Hex Mini`.

### Task 2: The room and the House door

**Files:**
- Create `playground/arcade/index.html`, `arcade.css`, `arcade.js` and `tests/arcade-page.test.js`.
- Modify `playground/index.html`: the Arcade `<button>` becomes `<a class="room room-arcade" href="arcade/">`.
- Modify both i18n files, `tests/i18n.test.js` and `playground/privacy.html`.

- [ ] Step 1: Failing tests:
  - The House links `arcade/`, and only Coffee Room is still "opening soon".
  - The arcade page has a CSP meta, three `button.cabinet[data-game]`, a `dialog.game` and `#wx-window`.
  - The overlay rule lets taps through to the cabinets.
  - New `arcade.*` keys exist in en + bn.
  - Privacy mentions `pg-arcade`-style game scores as present tense (no "when the Arcade opens").
- [ ] Step 2: Run. Expected: FAIL.
- [ ] Step 3: Build the room:
  - Dark carpeted arcade, neon trim, a high window with live weather, a token machine, posters.
  - The day phase tints the room.
  - Three cabinets with marquees, as HTML buttons over the picture.
  - A game list under the picture showing each game's best score.
  - The dialog has a HUD (score, time/moves, best), a game area, and an end card (result, new-best mark, Play again, Close, plus "Get the full game" for Hex).
- [ ] Step 4: Run. Expected: PASS. Commit `Arcade: the room, its cabinets and the House door`.

### Task 3: The three games

**Files:** Create `playground/arcade/games/bug-squash.js`, `memory.js`, `hex-mini.js`. Each exports `start(root, {t, lang, rand, reduced, hud, end}) → {stop()}`.

- Bug Squash:
  - A code-editor field (SVG viewBox 360×480 with faint code lines).
  - Bugs are `<g>` with a 28-unit hit circle, driven by rAF; with reduced motion they only appear and fade.
  - Tapping one squashes it (+1, a short splat).
  - The timer runs for 60 s.
- Memory Match:
  - A 4×4 grid of `<button>`s with drawn icons (not brand logos).
  - Moves and a timer that starts on the first flip.
  - Arrow keys move focus.
- Hex Mini:
  - An SVG hex board with a tray of 3 stacks.
  - Tap a tray stack, then an empty cell; tapping a cell first places the selected stack.
  - Steps replay with a 160 ms pause.
  - A progress bar runs to `TARGET`.
  - Win or full board → end card with the Play link.

- [ ] Step 1: Browser-check each game at 390×844 (touch) and 1280×860 (mouse/keyboard). Check reduced motion and Bangla. Close mid-round and reopen. Confirm no console errors.
- [ ] Step 2: Full suite green. Commit `Arcade: Bug Squash, Memory Match and Hex Mini`.

### Task 4: Ship

- [ ] Update spec §7.3 (Hex link, drawn icons) and README.
- [ ] Ask the owner before pushing to `main`. Then verify live.
