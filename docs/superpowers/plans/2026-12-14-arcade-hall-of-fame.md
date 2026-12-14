# Arcade Hall of Fame Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A public, opt-in Hall of Fame in the Arcade (Collectors, Ticket earners, one tab per game) backed by the Playground Worker, where a joined player's tickets live on the server.

**Architecture:** Pure rule modules (`worker/src/hall-rules.js`, `worker/src/names.js`) reuse the client's `playground/arcade/core/economy.js`, so client and server count tickets the same way. One SQLite Durable Object `Hall` stores players, rounds, bans and join hashes; the Worker routes `/arcade/*` to it after CORS, Turnstile and IP-hash work. The page talks to it through `playground/arcade/hall-api.js` (3 s timeout) and shows it in the existing Board dialog (`playground/arcade/hall.js`). The UI stays hidden until `TURNSTILE_SITEKEY` is set in `playground/assets/config.js`.

**Tech Stack:** Vanilla JS modules, Cloudflare Workers + Durable Objects (SQLite storage, free plan), Cloudflare Turnstile, `node --test`, Wrangler 4.

**Spec:** [docs/superpowers/specs/2026-12-14-arcade-hall-of-fame-design.md](../specs/2026-12-14-arcade-hall-of-fame-design.md)

## Global Constraints

- Plain HTML/CSS/vanilla JS, no build step on the site; Worker on the free plan.
- Opt-in: nothing is sent for players who never joined; their behaviour is unchanged, offline included.
- Tabs: `collectors` (all-time), `tickets` (this week), one per game in `GAMES` order (this week). Top 10 + caller's rank; last week's top 3 for weekly tabs.
- Week = Monday 00:00 to Sunday 23:59 Bangladesh time (UTC+6), server only.
- Carry-over at join: `min(localTickets, 100)`. Pre-join shelf items stay on the shelf, never count, and are excluded from claw draws.
- Plushie value on Collectors: 25. Claw odds 0.34, cost `CLAW_COST` (3).
- Daily date keys come from the client; accepted only if a real `YYYY-MM-DD` within ±14 h of the server's UTC date; each key pays at most once per player (daily challenge and token bonus separately).
- Nicknames: 2–16 chars from `A-Z a-z 0-9`, Bangla block `\u0980-\u09FF`, space, `_ - .`; no links, no runs of ≥ 7 digits, rude-word filter (English, Banglish, Bangla) after normalising case, spacing, punctuation, leetspeak, repeats; reserved names; unique by normalised key.
- Rate limits: one round in flight per player (a new round replaces the old), 120 events per player per rolling hour, 3 joins per hashed IP per 24 h; IP hashes deleted after 24 h; raw IPs never stored.
- Owner removal deletes the row and bans the player id and the nickname key until lifted.
- Joined + offline/slow (> 3 s): games play, bests save locally, no tickets added ("Offline: tickets not counted"); prize counter, claw and token machine disabled ("Back online soon").
- Turnstile runs once at join, loaded only when the join form opens. Secrets only through `wrangler secret put`: `TURNSTILE_SECRET`, `IP_HASH_SALT`, `ADMIN_TOKEN`.
- Both languages for every string (`playground/assets/i18n/en.json`, `bn.json`); reduced motion respected; nothing autoplays.
- CSP on `playground/arcade/index.html`: add `https://challenges.cloudflare.com` to `script-src` and a new `frame-src`.
- Privacy page paragraph in both languages (spec §6), including the 24-hour IP-hash rule.

## Review Focus

1. The same round result sent twice (retry, double tap): paid once; the second gets `{ ok: false, reason: 'used' }`. Pinned in Task 1.
2. A round started Sunday 23:59 BD and finished Monday: counts toward the new week, and the weekly ticket total resets. Pinned in Task 1.
3. Two tabs buying the same prize: the second is refused as owned and the wallet is unchanged. Pinned in Task 1.
4. Look-alike nicknames ("Ali", "ALI", "A l i", "@li"): one normalised key, so the second is "taken". Pinned in Task 2.
5. A joined player removed by the owner (server answers 401): the page drops its join, shows the Join screen, and plays as a non-joined player. Pinned in Task 4.

---

### Task 1: Server rules (pure)

**Files:**
- Create: `worker/src/hall-rules.js`
- Modify: `playground/arcade/core/economy.js` (add two exports)
- Test: `worker/test/hall-rules.test.js`, `tests/arcade-economy.test.js`

**Interfaces:**
- Consumes: `GAMES, PRIZES, PLUSHIES, CLAW_COST, BONUS, DAILY_BONUS, ticketsFor, dailyFor, dailyMet` from `economy.js`; `better(game, old, value)` from `playground/assets/arcade-core.js`.
- Produces (all pure; `p` is a player state object):
  - `weekKey(ms) -> 'YYYY-MM-DD'` (the Monday, BD time).
  - `validDate(key, ms) -> boolean`.
  - `LIMITS` `{ [game]: { minMs, perSec, cap } }`; `ceiling(game, elapsedMs) -> number`.
  - `newPlayer({ tickets, shelf }, ms) -> p` with `p = { tickets, prizes: [], shelf, daily: [], bonus: [], week, weekTickets: 0, weekBest: {}, events: { start, n } }`.
  - `rollWeek(p, ms) -> p` (moves to the current week, clearing `weekTickets` and `weekBest`).
  - `applyRound(p, { game, value, date }, { issuedAt, used }, ms) -> { p, ok, reason?, tickets, daily, isBest }`.
  - `applyBonus(p, date, ms)`, `applyBuy(p, id)`, `applyClaw(p, rand) -> { p, ok, reason?, won? }`.
  - `rateOk(p, ms) -> { p, ok }` (120 per rolling hour).
  - `collectValue(p) -> number`; `wallet(p) -> { tickets, prizes: [...shelf, ...prizes] }`.
  - In `economy.js`: `recordOffline(save, game, value, key) -> save` (best only; tickets and daily untouched) and `applyWallet(save, { tickets, prizes }) -> save`.

- [ ] **Step 1: Write the failing tests** (`worker/test/hall-rules.test.js`)

```js
test('week keys follow Bangladesh time: Sunday 23:59 and Monday 00:00 are different weeks', () => {
  const sun = Date.UTC(2026, 11, 20, 17, 59); // Sun 23:59 BD
  const mon = Date.UTC(2026, 11, 20, 18, 0);  // Mon 00:00 BD
  assert.equal(weekKey(sun), '2026-12-14');
  assert.equal(weekKey(mon), '2026-12-21');
});
test('date keys: real dates within ±14 h of the server date only', () => {
  const now = Date.UTC(2026, 11, 14, 12);
  for (const k of ['2026-12-14', '2026-12-13', '2026-12-15']) assert.equal(validDate(k, now), true);
  for (const k of ['2026-12-12', '2026-12-16', '2026-02-30', 'x', 20261214]) assert.equal(validDate(k, now), false);
});
test('a round pays tickets with the client rules, once', () => {
  const t0 = Date.UTC(2026, 11, 14, 6);
  let p = newPlayer({ tickets: 250, shelf: [] }, t0);
  assert.equal(p.tickets, 100); // carry-over cap
  const r = applyRound(p, { game: 'bug', value: 30, date: '2026-12-14' }, { issuedAt: t0, used: false }, t0 + 61_000);
  assert.equal(r.ok, true); assert.equal(r.tickets, ticketsFor('bug', 30)); assert.equal(r.p.weekTickets, r.tickets);
  const again = applyRound(r.p, { game: 'bug', value: 30, date: '2026-12-14' }, { issuedAt: t0, used: true }, t0 + 62_000);
  assert.deepEqual([again.ok, again.reason, again.p.tickets], [false, 'used', r.p.tickets]);
});
test('too fast or too high is not counted', () => {
  const t0 = Date.UTC(2026, 11, 14, 6); const p = newPlayer({ tickets: 0, shelf: [] }, t0);
  assert.equal(applyRound(p, { game: 'bug', value: 5, date: '2026-12-14' }, { issuedAt: t0, used: false }, t0 + 1000).reason, 'fast');
  assert.equal(applyRound(p, { game: 'bug', value: 9999, date: '2026-12-14' }, { issuedAt: t0, used: false }, t0 + 61_000).reason, 'high');
  assert.equal(applyRound(p, { game: 'nope', value: 1, date: '2026-12-14' }, { issuedAt: t0, used: false }, t0 + 61_000).reason, 'game');
});
test('the daily bonus pays once per date key', () => { /* two rounds meeting dailyFor(key) → bonus only on the first; r.daily true then false */ });
test('a round started in one week and finished in the next counts in the new week', () => {
  const sun = Date.UTC(2026, 11, 20, 17, 58); const mon = sun + 120_000;
  let p = newPlayer({ tickets: 0, shelf: [] }, sun); p = { ...p, weekTickets: 40, weekBest: { bug: 50 } };
  const r = applyRound(p, { game: 'bug', value: 20, date: '2026-12-21' }, { issuedAt: sun - 60_000, used: false }, mon);
  assert.equal(r.p.week, '2026-12-21'); assert.equal(r.p.weekTickets, r.tickets); assert.equal(r.p.weekBest.bug, 20);
});
test('buy: paid from the server wallet; owned or unaffordable refused, wallet unchanged', () => {
  let p = { ...newPlayer({ tickets: 0, shelf: ['tea'] }, 0), tickets: 50 };
  const a = applyBuy(p, 'rocket'); assert.equal(a.ok, true); assert.equal(a.p.tickets, 10);
  assert.deepEqual([applyBuy(a.p, 'rocket').ok, applyBuy(a.p, 'rocket').reason], [false, 'owned']);
  assert.equal(applyBuy(a.p, 'tea').reason, 'owned'); // shelf counts as owned
  assert.equal(applyBuy(a.p, 'disco').reason, 'tickets');
});
test('claw: server rolls, never hands out a plushie already owned or on the shelf', () => {
  const p = { ...newPlayer({ tickets: 0, shelf: ['tiger', 'bear', 'frog'] }, 0), tickets: 9 };
  const r = applyClaw(p, () => 0); assert.equal(r.won, 'octopus'); assert.equal(r.p.tickets, 6);
  assert.equal(applyClaw(r.p, () => 0).reason, 'empty');
  assert.equal(applyClaw({ ...p, tickets: 2 }, () => 0).reason, 'tickets');
});
test('collectors value: prizes won after joining plus 25 per plushie; shelf never counts', () => {
  const p = { ...newPlayer({ tickets: 0, shelf: ['disco', 'bear'] }, 0), prizes: ['rocket', 'tiger'] };
  assert.equal(collectValue(p), 40 + 25);
  assert.deepEqual(wallet(p).prizes.sort(), ['bear', 'disco', 'rocket', 'tiger']);
});
test('120 events per rolling hour', () => { /* 120 ok, 121st not; ok again after an hour */ });
```

`tests/arcade-economy.test.js` gains: `recordOffline` raises `best` but leaves `tickets` and `daily` equal to the input; `applyWallet` replaces `tickets` and `prizes` and keeps `best`.

- [ ] **Step 2: Run to verify they fail** — `node --test worker/test/hall-rules.test.js tests/arcade-economy.test.js` → FAIL (missing module / exports).

- [ ] **Step 3: Implement.** `LIMITS` (from the game rules; ceiling = `min(cap, perSec * elapsedSec)`, plus a floor so a quick legitimate round is never rejected):

| game | minMs | perSec | cap | why |
|---|---|---|---|---|
| bug | 55 000 | 2.5 | 150 | one fixed minute, +1 per squash |
| memory | 4 000 | — | — | value `{ moves ≥ 8, ms ≤ elapsed + 2000 }` |
| hex | 8 000 | 1.5 | 400 | tiles cleared |
| firewall | 5 000 | 200 | 60 000 | bricks 50–80 + level bonus 200×level |
| rickshaw | 5 000 | 160 | 60 000 | distance/10 ≤ 62/s, plus coins and dodges |
| carrom | 15 000 | — | 14 | 6 whites + queen 3 + win 5 |
| kite | 8 000 | 0.6 | 200 | cuts |

Claw draw: `rand() < 0.34` then `left[Math.floor(rand() * left.length)]` (same as `playClaw`). `weekBest` uses `better()` so memory keeps fewer moves.

- [ ] **Step 4: Run** the same command → PASS; then the full suite `node --test 'tests/**/*.test.js' 'worker/test/*.test.js'` → all pass.

- [ ] **Step 5: Commit** `Hall of Fame: server rules shared with the Arcade economy`.

### Task 2: Nicknames

**Files:** Create `worker/src/names.js`; Test `worker/test/names.test.js`.

**Interfaces:** Produces `nickKey(name) -> string` and `checkNickname(name) -> { ok: true, name } | { ok: false, reason: 'length'|'chars'|'link'|'phone'|'rude'|'reserved' }` (`name` trimmed, inner spaces collapsed).

- [ ] **Step 1: Failing tests**

```js
test('look-alikes share one key', () => {
  const k = nickKey('Ali');
  for (const n of ['ALI', 'A l i', '@li', 'a.l.i', 'Aaliii']) assert.equal(nickKey(n), k);
});
test('good names pass, in both scripts', () => {
  for (const n of ['Rafi_99', 'মেঘলা', 'Kite Queen', 'x.y-z']) assert.equal(checkNickname(n).ok, true);
});
test('bad names say why', () => {
  assert.equal(checkNickname('a').reason, 'length');
  assert.equal(checkNickname('a'.repeat(17)).reason, 'length');
  assert.equal(checkNickname('hi<b>').reason, 'chars');
  assert.equal(checkNickname('go.com').reason, 'link');
  assert.equal(checkNickname('www site').reason, 'link');
  assert.equal(checkNickname('01712345678').reason, 'phone');
  assert.equal(checkNickname('IS-TECH').reason, 'reserved');
  assert.equal(checkNickname('Admin').reason, 'reserved');
  for (const n of ['f u c k', 'Fuuuck', 'sh1t', 'chod', 'মাগি']) assert.equal(checkNickname(n).reason, 'rude');
});
```

- [ ] **Step 2: Run** `node --test worker/test/names.test.js` → FAIL.
- [ ] **Step 3: Implement.** `nickKey`: NFKC, lower case, leet map `0→o 1→i 3→e 4→a 5→s 7→t @→a $→s`, drop everything but letters, collapse repeated letters. Rude check: key contains any listed stem (English, Banglish, Bangla lists in the module). Reserved keys: `istech`, `admin`, `moderator`, `mod`, `official`, `support`.
- [ ] **Step 4: Run** → PASS; full suite green.
- [ ] **Step 5: Commit** `Hall of Fame: nickname rules`.

### Task 3: Durable Object, routes and Worker wiring

**Files:**
- Create: `worker/src/hall.js` (class `Hall`), `worker/test/smoke-hall.mjs` (manual), `worker/.dev.vars.example`
- Modify: `worker/src/index.js`, `worker/src/lib.js`, `worker/wrangler.toml`
- Test: `worker/test/lib.test.js`

**Interfaces:**
- Consumes: Task 1 and Task 2 exports.
- Produces (HTTP, JSON, all under the Worker origin; `auth` = header `Authorization: Bearer <id>.<secret>`):
  - `POST /arcade/join` `{ nickname, turnstile, tickets, shelf }` → `200 { id, secret, nick, wallet }` | `400 { reason }` (nickname reasons, `taken`, `banned`) | `403 { reason: 'human' }` | `429 { reason: 'joins' }` | `503 { reason: 'setup' }` when `TURNSTILE_SECRET` is missing.
  - `GET /arcade/me` (auth) → `{ nick, wallet, ranks: { [tab]: number|null } }`.
  - `POST /arcade/round` (auth) `{ game }` → `{ round }`.
  - `POST /arcade/event` (auth) `{ kind: 'round', round, game, value, date } | { kind: 'bonus', date } | { kind: 'buy', id } | { kind: 'claw' }` → `{ ok, reason?, wallet, tickets?, daily?, isBest?, won? }`.
  - `GET /arcade/board?tab=<tab>[&me=1 with auth]` → `{ tab, week, top: [{ nick, value }], last: [{ nick, value }], me?: { rank, value } }`.
  - `DELETE /arcade/me` (auth) → `{ ok }`.
  - Admin (`Authorization: Bearer <ADMIN_TOKEN>`): `DELETE /arcade/player?nick=<name>` (remove + ban id and key), `DELETE /arcade/ban?nick=<name>` (lift).
  - Unknown/invalid auth → `401 { reason: 'auth' }`. Over rate → `429 { reason: 'rate' }`.
- In `lib.js`: `parseAuth(header) -> { id, secret } | null`, `hallCors(origin) -> headers` (methods `GET, POST, DELETE, OPTIONS`, headers `Content-Type, Authorization`), `TABS` (`['collectors', 'tickets', ...GAMES]`).

- [ ] **Step 1: Failing tests** in `worker/test/lib.test.js`: `parseAuth('Bearer abc.def')` → `{ id: 'abc', secret: 'def' }`; `null` for missing, wrong scheme, no dot, over 200 chars. `hallCors('https://istech.netlify.app')` allows `POST` and `Authorization`; a foreign origin gets no `Access-Control-Allow-Origin`. `TABS` has 9 entries starting `collectors`, `tickets`.
- [ ] **Step 2: Run** `node --test worker/test/lib.test.js` → FAIL.
- [ ] **Step 3: Implement.**
  - `wrangler.toml`: `[[durable_objects.bindings]] name = "HALL"  class_name = "Hall"` and `[[migrations]] tag = "v1"  new_sqlite_classes = ["Hall"]`.
  - `index.js`: export `Hall`; `/arcade/*` → reject non-allowed `Origin` on `POST`/`DELETE` (403); for join, verify Turnstile (`https://challenges.cloudflare.com/turnstile/v0/siteverify`, `secret`, `response`, `remoteip`) and compute `ipHash = hex(SHA-256(IP_HASH_SALT + CF-Connecting-IP)).slice(0, 32)`; forward to `env.HALL.get(env.HALL.idFromName('hall'))` with `X-Ip-Hash`. Anonymous board responses cached 30 s at the edge (`caches.default`, key per tab).
  - `hall.js`: SQLite tables `players(id PK, secret_hash, nick, nick_key UNIQUE, state JSON, collect INT, week TEXT, week_tickets INT, created INT)`, `bests(id, week, game, value, PRIMARY KEY(id, week, game))`, `rounds(id PK, player, game, issued INT, used INT)`, `bans(key PK)`, `joins(hash, at)`. Store `SHA-256(secret)`, never the secret. Each event runs `rateOk` and then the Task 1 rule, then writes the state and denormalised columns. Rank = `COUNT(*) WHERE value better than mine` + 1 (memory ascending). Purge `joins` older than 24 h and `rounds` older than 2 h on each join and round.
  - `.dev.vars.example`: `TURNSTILE_SECRET=1x0000000000000000000000000000000AA`, `IP_HASH_SALT=dev-salt`, `ADMIN_TOKEN=dev-admin`.
- [ ] **Step 4: Run** unit tests → PASS. Then the local smoke test: copy `.dev.vars.example` to `.dev.vars`; run `npx wrangler dev --port 8787` in the background; run `node worker/test/smoke-hall.mjs http://127.0.0.1:8787`. The script, with `Origin: http://127.0.0.1:8765`: joins "Smoke1" (gets an id); rejoins "smoke 1" and gets `taken`; starts a bug round; sends the result too early and gets `fast`; checks the board's `top` contains Smoke1 in `collectors` after a buy; deletes Smoke1 via admin and then gets `401` for `/arcade/me`; joins 3 more times from the same IP and the 4th gets `429 joins`. Expected: prints `smoke ok`. Stop wrangler dev.
- [ ] **Step 5: Commit** `Hall of Fame: Durable Object and routes`.

### Task 4: Page-side API client

**Files:** Create `playground/arcade/hall-api.js`; Modify `playground/assets/config.js`; Test `tests/arcade-hall-api.test.js`.

**Interfaces:**
- Produces: `createHall({ base, fetch, timeout = 3000, getAuth, onGone }) -> { join(body), me(), round(game), event(body), board(tab, withMe), leave() }`. Each resolves to the parsed JSON on 2xx; `{ offline: true }` on network error, timeout or 5xx; `{ error: reason, status }` on other 4xx. On `401` from an authenticated call it calls `onGone()` and resolves `{ gone: true }`.
- `config.js`: `export const TURNSTILE_SITEKEY = '';` (empty = Hall of Fame hidden).

- [ ] **Step 1: Failing tests** with a fake `fetch`: a 2xx is passed through; a never-resolving fetch resolves `{ offline: true }` after `timeout` (use `timeout: 20`); a 500 resolves `{ offline: true }`; `401` on `me()` calls `onGone` once and resolves `{ gone: true }`; the auth header is `Bearer id.secret` from `getAuth()`; no auth header and no `onGone` call on `join`.
- [ ] **Step 2: Run** `node --test tests/arcade-hall-api.test.js` → FAIL.
- [ ] **Step 3: Implement** with `AbortController`.
- [ ] **Step 4: Run** → PASS; full suite green.
- [ ] **Step 5: Commit** `Hall of Fame: page API client`.

### Task 5: Joined players' wallet in the game flow and room

**Files:** Modify `playground/arcade/arcade.js`, `playground/arcade/room.js`; Test `tests/arcade-page.test.js`.

**Interfaces:**
- Consumes: `createHall` (Task 4), `recordOffline`, `applyWallet` (Task 1).
- Produces: in `arcade.js`, `save.hall = { id, secret, nick } | null`, kept by `readSave` (add to it, validating string fields), and passed to the room as `hall` `{ joined(): boolean, online(): boolean, call: createHall(...) }`.

Behaviour:
- **Page load, joined:** `me()` → `applyWallet`, so the server wallet wins over the local copy. `{ gone }` → `save.hall = null`. `{ offline }` → online is `false` until the next successful call.
- **Round start, joined:** `round(game)` in the background; keep its `round` id (or `null`).
- **Finish, joined, with a round id:** `event({ kind: 'round', ... })`. On `ok`, `applyWallet` plus `recordOffline` for the best, and the end card shows the server's `tickets`/`daily`. On `offline`, no round id, or `ok: false`, use `recordOffline` and show `arcade.hall_offline_round` ("Offline: tickets not counted") or `arcade.hall_not_counted`.
- **Room, joined:** prize Trade, claw and token machine call `event` and apply the returned wallet. The claw animation uses the server's `won`. While offline these controls are disabled with `arcade.hall_back_soon`.
- **Not joined:** every path is exactly as today.

- [ ] **Step 1: Failing tests** in `tests/arcade-page.test.js`: `arcade.js` imports `./hall-api.js` and uses `recordOffline(` and `applyWallet(`; `room.js` has no direct `playClaw(` call outside a not-joined branch (assert the text `hall.joined()` appears in `room.js`). Add `readSave` tests in `tests/arcade-economy.test.js`: a valid `hall` is kept; a `hall` with non-string fields becomes `null`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** the behaviour above.
- [ ] **Step 4: Run** the full suite → PASS.
- [ ] **Step 5: Commit** `Hall of Fame: joined players play on the server wallet`.

### Task 6: Hall of Fame UI, Turnstile, words and privacy

**Files:**
- Create: `playground/arcade/hall.js` (UI)
- Modify: `playground/arcade/index.html`, `playground/arcade/arcade.css`, `playground/arcade/room.js` (board dialog tabs, LED rank), `playground/assets/i18n/en.json`, `playground/assets/i18n/bn.json`, `playground/privacy.html`
- Test: `tests/arcade-page.test.js`, `tests/i18n.test.js`

**Interfaces:**
- Consumes: the room's `hall` object (Task 5); `TURNSTILE_SITEKEY` (Task 4).
- Produces: `initHall({ dialog, hall, s, fmt, tpl, getSave, commit, sitekey }) -> { render() }`.

Markup and behaviour:
- The Board dialog gets a tablist: `You` | `Hall of Fame`. Hidden entirely when `TURNSTILE_SITEKEY` is empty.
- **Not joined:** a short pitch, the counting line, a nickname `<input maxlength="16">` with a visible label, a hidden Turnstile container and a Join button. Opening the form loads `https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit` once, then renders the widget invisibly. Errors appear next to the field (reasons → `arcade.hall_err_<reason>`).
- **Joined:** a scrollable row of 9 chips (`collectors`, `tickets`, 7 games) and an ordered list of the top 10 (rank, nickname, value; the player's own row highlighted). Below it `You: #N`, then "Last week" top 3 for weekly tabs. Then a "Leave the Hall of Fame" button with a confirm step.
- **Offline:** `arcade.hall_resting`.
- **LED:** a fourth span `.led-r` showing `#N · <tab>` for the player's best rank, from `me()` on load.

New i18n keys (en and bn): `hall_tab_you`, `hall_tab`, `hall_title`, `hall_pitch`, `hall_counts`, `hall_nick`, `hall_join`, `hall_joining`, `hall_leave`, `hall_leave_confirm`, `hall_you_rank`, `hall_last_week`, `hall_resting`, `hall_offline_round`, `hall_not_counted`, `hall_back_soon`, `hall_tab_collectors`, `hall_tab_tickets`, `hall_err_length`, `hall_err_chars`, `hall_err_link`, `hall_err_phone`, `hall_err_rude`, `hall_err_reserved`, `hall_err_taken`, `hall_err_banned`, `hall_err_human`, `hall_err_joins`, `hall_err_setup`, `hall_empty`.

- [ ] **Step 1: Failing tests:**
  - **`tests/arcade-page.test.js`:**
    - The CSP has `https://challenges.cloudflare.com` in `script-src` and `frame-src`.
    - The board dialog has `[role="tablist"]` with two `[role="tab"]` and a `.hall-panel` that starts `hidden`.
    - The nickname input has a `<label>`.
    - `.led-r` exists.
    - The privacy page mentions the Hall of Fame, Turnstile and "24 hours" in English, and `২৪ ঘণ্টা` in Bangla.
  - **`tests/i18n.test.js`:** `REQUIRED` extended with every key above.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the full suite → PASS. Then a browser check against `wrangler dev`: set `TURNSTILE_SITEKEY` locally to the invisible test key `1x00000000000000000000BB` (temporarily, not committed) and serve with `python -m http.server 8765`. Check these:
  - At 390 px and 1440 px, English and Bangla: join as a new player, play a Bug Squash round, and see tickets come from the server.
  - Buy a prize and see it on Collectors.
  - Claw plays work.
  - Stop wrangler dev: rounds show "Offline: tickets not counted" and the counter is disabled.
  - Leave the board.
  - Remove via admin: the page returns to the Join form.
  - No console errors, and nothing is sent before Join (check network requests).
- [ ] **Step 5: Commit** `Hall of Fame: the board, joining and the privacy note`.

### Task 7: Deploy the Worker and document

**Files:** Modify `README.md` (Arcade section), spec §5 owner-setup note if anything changed.

- [ ] **Step 1:** `cd worker && openssl rand -hex 32 | npx wrangler secret put IP_HASH_SALT` and the same for `ADMIN_TOKEN`. Save the admin token, never in the repo, to `C:\Users\ahmed\.istech\admin-token.txt` for the owner. Expected: both secrets are listed by `npx wrangler secret list`.
- [ ] **Step 2:** `npx wrangler deploy`. Expected: deploy output lists the `HALL` Durable Object binding.
- [ ] **Step 3: Live check:**
  - `curl https://istech-playground.ahmedboby66.workers.dev/context` still returns weather JSON.
  - `POST /arcade/join` with an allowed Origin returns `503 {"reason":"setup"}` until `TURNSTILE_SECRET` exists.
  - `GET /arcade/board?tab=collectors` returns `{ top: [] }`.
- [ ] **Step 4:** Add a README Hall of Fame paragraph: what's stored, admin removal with `curl -X DELETE -H "Authorization: Bearer $(cat ~/.istech/admin-token.txt)" ".../arcade/player?nick=Name"`, and how to switch it on. Run the full suite, then commit `Hall of Fame: deploy notes`.
- [ ] **Step 5 (owner, once):**
  - Create a Turnstile widget (Invisible) for `istech.netlify.app` and `localhost`.
  - Run `npx wrangler secret put TURNSTILE_SECRET` with its secret.
  - Put the site key in `TURNSTILE_SITEKEY`.
  - Then a live browser check and a push to `main` with the owner's approval.
