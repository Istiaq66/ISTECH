# Arcade Hall of Fame — design

Date: 2026-12-14 · Status: draft for owner review · Parent spec:
[2026-12-13-playground-house-design.md](2026-12-13-playground-house-design.md) (§7.3 Arcade)

## 1. Intent

The owner wants a public leaderboard in the Arcade that shows **the best
players among all visitors**, so people can show off what they have won and
have a reason to come back. Today everything in the Arcade (bests, tickets,
prizes, plushies) lives only in the visitor's own browser (`localStorage`
`pg-arcade`); nobody can see anybody else.

## 2. What the owner decided

- **A ranked list of other visitors**, under nicknames, not a private share card.
- **One wallet after joining**: the server's ticket count becomes the
  player's count (§5).
- **A combination of everything**: prize collection, tickets earned, and best
  score in each game.
- **Approach A**: the existing Cloudflare Worker plus one Durable Object with
  SQLite storage, protected by Cloudflare Turnstile (§5).

## 3. Calls I made (owner may overrule)

- **Tabs, not one blended score.** One board, three kinds of tabs:
  - **Collectors**: total ticket value of the prizes and plushies a player
    has won. **All-time.**
  - **Ticket earners**: tickets earned this week. **Weekly.**
  - **One tab per game** (7): best single round this week. **Weekly.**
  A blended score would hide why someone ranks above you.
- **Week** = Monday 00:00 to Sunday 23:59 **Bangladesh time (UTC+6)**.
  Last week's top 3 per weekly tab stay visible as "Last week" until the
  next reset.
- **Opt-in.** Nothing leaves the browser until the visitor taps
  **"Join the Hall of Fame"** and picks a nickname. Players who never join
  keep today's exact behaviour and privacy.
- **Counts start at joining.** Prizes and plushies won before joining
  cannot be checked by the server, so they are not on the board; up to 100
  old tickets carry over (§5, one wallet). The join screen says so in one
  line.
- **Shown:** top 10 per tab, plus "You: #N" if the player is outside it.
- **Where:** the wall LED scoreboard already opens a "Board" dialog (your
  bests + today's challenge). It gains two tabs at the top:
  **"You"** (today's content) and **"Hall of Fame"**. The LED itself adds a
  third line with the player's best current rank once they have joined.
- **Removal:** a player can leave (deletes their row) from the Hall of Fame
  tab. The owner can remove any nickname through an admin call guarded by
  an `ADMIN_TOKEN` secret. No public report button in v1.

## 4. Goals, non-goals, anti-goals

**Goals**
- Visitors see who is best, in both languages, on phone and desktop.
- Joining takes one screen: nickname, done.
- Cheating takes real effort, and impossible numbers never appear.

**Non-goals**
- Accounts, passwords, email, sign-in with Google, cross-device sync.
- Prizes from before joining.
- Live updates (the board refreshes when opened and after each round).
- Chat, profiles, avatars, friend lists.

**Anti-goals (a failure even if it works)**
- Rude or hateful nicknames visible on the board.
- A board topped by obvious fakes (999,999 tickets).
- Sending anything about players who did not join.
- Anything that slows the Arcade down or breaks it when the Worker is down:
  every game must stay playable offline (joined players just earn no
  tickets until they are back online).

## 5. How it is built (Approach A)

### Considered

| | Approach | Trade-off | Verdict |
|---|---|---|---|
| A | Worker + one Durable Object (SQLite) + Turnstile | One-time owner setup (Turnstile widget + secret); strongest | **Chosen** |
| B | A without Turnstile | Ships without owner setup; scripts can flood junk names | Rejected |
| C | Workers KV | Lost updates on races; ~1,000 writes/day on free plan | Rejected |

### Server keeps its own count

The client never sends totals. It sends **events**, and the server applies
the same rules as `playground/arcade/core/economy.js` to keep a **mirror
wallet** per player:

- `round`: `{ game, value }` (value as `end({ value })` gives it today;
  memory sends `{ moves }`). Server computes tickets with `ticketsFor`, the
  weekly best, and the daily-challenge bonus (`dailyFor`, `DAILY_BONUS`).
- `bonus`: the token machine's daily 10 (once per Bangladesh date).
- `buy`: `{ id }`. Accepted only if the mirror wallet can pay the price.
- `claw`: one play (3 tickets from the mirror wallet). The **server rolls
  the claw** for joined players (same 0.34 odds) and returns the result; the
  client shows that result instead of rolling itself.

Collectors value = sum of prize prices + **25 per plushie** (my call: about
what the claw costs on average to win one).

### One wallet after joining (owner's decision)

- **Joining**: the client sends its current local ticket balance and the
  list of prizes and plushies already on its shelf. The server starts the
  mirror wallet at `min(balance, 100)` (the cap stops someone editing their
  browser to a million and then joining). Shelf items from before joining
  stay on the shelf but are **not** on the board; the server records the
  plushies so the claw never hands out one the player already has.
- **From then on the server's wallet is the player's wallet.** Every server
  reply carries the wallet (`tickets`, `prizes`), and the client writes it
  into `pg-arcade`. The top-bar count, the LED, the prize counter's buy
  buttons and the claw all read that one number; there is no second count.
- **Buy and claw for joined players go through the server**: the button
  waits for the reply (with a short "…" state); a refusal shows the same
  "Not enough tickets" message as today.
- **Joined and offline (or Worker > 3 s)**: games still play and show their
  score and best, but the end card says "Offline: tickets not counted", no
  tickets are added, and the prize counter and claw show "Back online soon"
  and stay disabled. The token machine works the same way.
- **Players who never joined** keep today's behaviour exactly, offline
  included.

The economy rules should live in one module both sides import (the Worker
bundles from the repo), so the two can never drift.

### Plausibility checks (all server-side)

- **Round tickets.** Before a round starts, the client asks for a round
  ticket (`POST /arcade/round`, returns an id and server time). The result
  must quote it, only once, and arrive no sooner than that game's
  **minimum round time** after it was issued.
- **Score ceilings.** Each game has a **maximum believable score** for the
  elapsed time; above it the round is rejected (not counted, no error shown
  to the player beyond "not counted").
- **Rate limits**: at most 1 round in flight per player, 120 events per
  hour per player, and joins limited per IP (hashed with `IP_HASH_SALT`;
  raw IPs never stored).
- The builder derives each game's minimum time and score ceiling from the
  game's own rules (round length, points per action) and pins them in tests.

### Dates (my call)

- The **daily challenge and token bonus keep using the visitor's own local
  date**, for everyone, exactly as today. The client sends its date key with
  `round` and `bonus` events; the server accepts it only if it is a real date
  within ±14 hours of the server's UTC date (every time zone on Earth) and
  pays each date key at most once per player. The worst a cheater gets is
  one extra day's bonus around midnight.
- **Weeks** for the board use Bangladesh time (UTC+6) only on the server.

### Removal, leaving and IP hashes (my calls)

- **Leaving** deletes the player's row; rejoining starts from zero (the join
  screen says so).
- **Owner removal** deletes the row and **bans** the player id and the
  nickname (normalised, so near-copies are blocked too). Bans are kept until
  the owner lifts them.
- **IP hashes** are used only to limit joins (3 per hashed IP per 24 hours).
  They are kept **24 hours**, then deleted; the privacy paragraph says
  exactly this.

### Identity

On join the server returns a random **player id** and **secret** (stored in
`pg-arcade`). Every later call sends both. Clearing site data loses the
place on the board; the join screen says so.

### Turnstile

- Invisible widget, run **once at join** (not per round). The Worker checks
  the token with `TURNSTILE_SECRET` before creating the player.
- **Owner setup (one time, shared with the future Coffee Room):** create a
  Turnstile widget for `istech.netlify.app` (and `localhost` for testing),
  give me the **site key** (public, goes in the page), and put the secret
  in Cloudflare yourself:
  `wrangler secret put TURNSTILE_SECRET`. Same for `IP_HASH_SALT` and
  `ADMIN_TOKEN` (any long random strings).

### Nicknames

- 2–16 characters, letters/digits/spaces/`_-.`, Bangla letters allowed.
- A word filter normalised for spacing, leetspeak and look-alike letters,
  English and Bangla/Banglish lists, in `worker/src/` so the Coffee Room
  reuses it. Unique (case-insensitive). Reserved: "IS-TECH", "admin",
  "moderator" and similar.
- No links, no emails, no phone-number-like strings.

### Endpoints (all on the existing Worker, CORS as today)

- `POST /arcade/join` `{ nickname, turnstile }` → `{ id, secret }`
- `POST /arcade/round` (auth) → `{ round, t }`
- `POST /arcade/event` (auth) `{ kind, ... }` → `{ ok, wallet, claw? }`
- `GET /arcade/board?tab=collectors|tickets|<game>` → top 10 + last week's
  top 3; `&me=<id>` adds the caller's rank. Cached 30 s at the edge.
- `DELETE /arcade/me` (auth) → leaves the board.
- `DELETE /arcade/player/:id` (`ADMIN_TOKEN`) → owner removal.

### Failure behaviour

Worker down, slow (> 3 s) or offline: the Hall of Fame tab says "The Hall
of Fame is resting." Players who never joined play and save locally as
today; joined players follow the offline rules in "One wallet after
joining". Events made while offline are **not** queued (simpler, and
queued events are an easy cheat).

## 6. Constraints carried from the parent spec

- Plain HTML/CSS/vanilla JS, no build step; Worker on the free plan.
- Original look; both languages via `playground/assets/i18n/*.json`.
- Reduced motion respected; nothing autoplays; sound stays off by default.
- Secrets only through `wrangler secret put`; never in the repo.
- CSP on `playground/arcade/index.html` gains
  `https://challenges.cloudflare.com` in `script-src` and `frame-src`.
- **Privacy page** (`playground/privacy.html`, both languages) gains a
  paragraph: if you join, your nickname, your Arcade rounds, prizes and
  claw plays are sent to and stored on our Cloudflare server; Turnstile
  (Cloudflare) checks you are a person; your IP address is turned into a
  one-way code to limit sign-ups and that code is deleted after 24 hours;
  how to leave. The existing sentence
  "None of this is sent to us" becomes true only for players who have not
  joined, and must say so.
- Tests: `node --test` as today; Worker logic in pure functions under
  `worker/src/` tested like `worker/test/lib.test.js`.

## 7. Left to the builder

- Table layout inside the Durable Object.
- Exact score ceilings and minimum round times (from the game rules).
- Visual design of the tabs and rows, inside the Arcade's existing style.
- The word lists, as long as both languages are covered.
- How the Worker imports the shared economy module.
