# Playground stage 4b: a livelier Arcade — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** The owner found the first three games not engaging enough. Add four new original games:
- Kite Fight (ঘুড়ি)
- Carrom
- Rickshaw Rush
- Firewall (a brick breaker)

Keep Bug Squash, Memory Match and Hex Mini. Make the whole room interactive with:
- tickets and a prize counter
- tappable objects
- a wall scoreboard with a daily challenge
- optional sound (off by default)

The owner chose all of this on 2026-12-14.

**Architecture:**
- **Rules modules.** Rules and physics are pure modules in `playground/arcade/core/` (`economy.js`, `firewall.js`, `carrom.js`, `rickshaw.js`, `kite.js`), unit-tested in `tests/arcade-*.test.js`.
- **Action games.** The four action games draw on `<canvas>` through a shared helper, `games/engine.js`. It handles DPR-aware sizing, a fixed-step rAF loop, pause/resume and pointer input in game units.
- **The room.** The room becomes a wide panorama that pans sideways on narrow screens. It has seven cabinets plus the objects below. Each one is a real button over the picture.
- **Sound.** `sound.js` synthesises every effect and the music loop with WebAudio. There are no audio files.

**Spec:** `docs/superpowers/specs/2026-12-13-playground-house-design.md` §7.3, as amended by the owner's choices above.

## Global Constraints

- **Originality.** Games are original in name, art and levels. Carrom and kite fighting are traditional games, not anyone's product. No brand logos.
- **Kite Fight wind.** Kite Fight uses the visitor's live wind (`sky.windMs`, `sky.windFrom`). It falls back to a gentle breeze.
- **Sound.** Sound is off by default. It starts only after the visitor turns it on (jukebox or speaker button), and the choice is saved in `pg-arcade-sound`. Effects play only when sound is on. Nothing plays on page load.
- **Saved data.** Everything is saved only in `localStorage` (`pg-arcade`): bests, tickets, prizes, daily challenge state and the daily token-machine bonus. A corrupt value is read as a fresh start. The privacy note lists it.
- **Motion.** Reduced motion turns off room ambience (cat tail, neon hum, sparkles) and game "juice" (screen shake, particles). The games stay playable.
- **Screens.** Touch-first, with targets of at least 44 px. Works at 360 px and on desktop, in both languages (Bangla digits via `Intl`), and with keyboard controls where it makes sense.
- **Process.** Commit on `feature/playground`. Ask the owner before pushing to `main`.

## Review Focus

1. Tickets can't be earned twice for the same round (Play again, closing mid-round).
2. Prizes can't be bought without enough tickets. A bought prize appears in the room after a reload.
3. The daily challenge changes at the visitor's local midnight, and its bonus is paid only once.
4. Carrom physics stays stable at high speed: no tunnelling through walls, and pieces never overlap after a step.
5. Rickshaw Rush always leaves at least one lane open in every obstacle row.

---

### Task 1: Economy (`core/economy.js`)
- **Functions:**
  - `GAMES` (7 ids)
  - `readSave(raw)`: migrates the old `{bug, memory, hex}` bests
  - `ticketsFor(game, value)`
  - `dailyFor(dateKey)` → `{game, target}`, deterministic per local date
  - `dailyMet(daily, game, value)`
  - `PRIZES` (12 ids with prices)
  - `buy(save, id)` → `{save, ok}`
  - `claimBonus(save, dateKey)`: the token machine, once a day
- **Tests:**
  - migration
  - corrupt input
  - ticket tables are monotonic
  - same date → same challenge; next date → may differ
  - the bonus pays once per day
  - a buy without enough tickets fails
  - a prize is never bought twice
- **Commit:** `Arcade: tickets, prizes and the daily challenge`

### Task 2: The room
- **Panorama:** an SVG scene, 1400×560, that pans sideways on narrow screens, with arrow buttons. Wide screens show it whole.
- **Seven cabinets.**
- **Prize counter:** opens a prize dialog. Bought prizes appear on its shelves and around the room.
- **Claw machine:** costs 3 tickets; a short drop animation; about 1 in 3 grabs a plush that joins the collection.
- **Jukebox:** toggles sound and music.
- **Token machine:** daily bonus of 10 tickets.
- **Sleeping cat:** wakes, stretches and purrs.
- **Neon sign:** each tap cycles its colour.
- **Light switch:** room lights off makes the neon glow brighter.
- **Posters:** flip to show a tip.
- **Wall LED scoreboard:** tickets, bests and today's challenge. Tapping it opens the details.
- **Ticket counter:** shown in the top bar.
- **Tests:** page structure (7 cabinets, objects are buttons with labels), i18n keys, privacy text.
- **Commit:** `Arcade: a room to play with`

### Tasks 3–6: The games (one commit each, core tested first)
- **Firewall:**
  - paddle and ball against brick levels: 6 hand-made layouts, then generated ones
  - power-ups: multi-ball, wide paddle, slow ball
  - 3 lives
  - core: ball/rect reflection, paddle angle by hit point, level parsing
- **Rickshaw Rush:**
  - 3 lanes; swipe or arrow keys to switch lane, tap to jump over potholes
  - buses, cows and potholes; coins; speed grows; near-miss combo
  - core: a row generator that always leaves a free lane, plus collision
- **Carrom:**
  - top-down board with 4 pockets; you play white, the computer plays black, plus the queen
  - drag the striker along the baseline, pull back to aim and set power
  - core: circle collisions (momentum conserved), friction, walls, pockets, sub-stepping
  - the computer picks the best of sampled shots
- **Kite Fight:**
  - drag to steer your kite; the string sags in the live wind
  - rival kites come in waves; crossing strings fight, and the faster-moving kite cuts
  - your string has strength; you are out when it is cut
  - core: segment intersection, cut resolution, wind vector from the sky
- **Every game:** HUD, pause on hide, ends through `end()` with tickets, and checked in the browser at 360/390 px and on desktop.

### Task 7: Ship
- README, spec note, full suite, browser checks, then ask the owner to push.
