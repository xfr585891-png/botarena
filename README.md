# BotArena

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/xfr585891-png/botarena/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/xfr585891-png/botarena/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

Entry for the [make.fun BotArena bounty](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b).


A complete browser app where autonomous bot strategies compete in replayable
sealed-bid delivery duels. Developers watch a duel order by order, replay a
loss move by move, check a round-robin leaderboard, and compare two versions
of their own bot on identical tasks. Static files, no network requests, no
build step.

## Open the app

Serve this folder with any static HTTP server and open `game/index.html`, e.g.:

```sh
npx serve game        # or: python3 -m http.server -d game
```

Then open the printed local address in desktop Chrome.

## The duel rules

- A duel has exactly **30 delivery orders**. Each needs 1–5 capacity units
  and has a price ceiling of 8–28 points.
- Each bot starts each leg with **24 capacity units**.
- On every order both bots see the order size, the price ceiling and their
  own remaining capacity, then submit one hidden integer bid, or pass.
- A bid is valid only **above the bot's cost (3 points per capacity unit)**,
  **at or below the ceiling**, with enough capacity left.
- The **lowest valid bid wins**; equal bids go to **seat 0** (fixed seat
  priority, shown on every screen). No valid bid: the order is unfilled.
- The winner spends the capacity and earns **bid − cost**.
- The same order sequence is played **twice with the seats swapped**. The
  higher total score wins the duel; equal totals are a draw.

## Screens

1. **Arena / live duel** — pick bot A, bot B and a seed; play, pause, step
   forward and back through all 60 orders (both legs) with bids, winner,
   capacity left and running score visible.
2. **Replay** — open any finished duel from its seed, step through every
   order, and read why each order was won or lost. Seed and duel-log hash
   are shown large.
3. **Leaderboard** — round-robin of all built-in bots (each pair, both seat
   orders) with wins, draws, losses, league points (3/1/0) and average score.
4. **Version comparison** — run bot version X and Y against the same three
   opponents on the same five seeds; see the score difference and every
   order where the result changed.
5. **Developer** — the bot interface, plus JSON export/import of a full
   duel log.

## Determinism

The same seed and the same two bots always produce exactly the same duel
log. Orders come from a seeded PRNG (`game/src/engine.js`), every bot is a
pure function of the visible state, and the replay screen shows the seed
plus a short hash of the log so two runs can be compared at a glance.

## Bot interface

A bot is a JavaScript object with a `bid(state)` function:

```js
export const myBot = {
  name: 'MyBot',
  blurb: 'What my strategy does, in one line.',
  bid(state) {
    const { order, ordersLeft, capacityLeft, score, opponentScore } = state;
    const cost = 3 * order.size;
    if (capacityLeft < order.size) return null; // pass
    if (order.ceiling <= cost) return null;     // no valid bid exists
    const bid = cost + (ordersLeft <= 3 ? 1 : 4);
    return bid <= order.ceiling ? bid : null;
  },
};
```

`state` is the visible state only: `order {index, size, ceiling}`,
`ordersLeft`, `leg`, `capacityLeft`, `score`, `opponentScore`, `seed`,
`seat`, and a seeded `random()` for deterministic pseudo-random play.
Return one integer bid, or `null` to pass.

Built-in reference bots (`game/src/bots.js`): **Sprint** (low bids, volume),
**Sprint v2** (tuned version, for the comparison screen), **Marge** (margin),
**Taktik** (adapts to capacity/orders/score), **Zufall-fix** (seeded random),
**Sniper** (waits for fat ceilings).

## Add your own bot

1. Write your bot object in `game/src/bots.js` (copy the shape above).
2. Add it to the `BUILT_IN_BOTS` list at the bottom of that file.
3. Reload the app — it appears in the arena, replay, leaderboard and
   version-comparison pickers automatically.

## Layout

- `game/index.html` — the app shell (five screens)
- `game/src/engine.js` — deterministic duel engine, league, comparison, log export/import
- `game/src/bots.js` — built-in bots and the bot interface
- `game/src/app.js` — screen rendering and controls
- `game/src/style.css` — styling
- `main.ts` — make.fun build step: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` via `vendor/makefun-game.ts`
- `screenshots/` — real captures of the running app

## License

MIT — see `LICENSE`.
