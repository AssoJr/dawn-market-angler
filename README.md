# dawn-market-angler

[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/AssoJr/dawn-market-angler/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/AssoJr/dawn-market-angler/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

**Dawn Market Angler — fill the stall orders before the tide turns.**

It's 04:30 on a floating dawn market. Grill boats, soup rafts and
satay skiffs pin **order tickets** to your mast — *2× Emberfin by
07:30, bonus +74 coins* — and you have until 12:30 to earn **1000
coins** from your little boat. This is not a quiet pond: every catch
is spoken for by a hungry stall, and the market clock never stops.

The twist is the **TIDE CLOCK**. Every two hours the tide turns —
low, rising, high, falling — and the fish move with it: rising water
pulls them up into the shallows, falling water drags them back to
the deep channel. Yesterday's perfect depth is this hour's empty
water, so you read the dial, pick a layer, and cast where the fish
*will be*.

A complete morning: three live order tickets with deadlines and
bonuses, cast-power zones (near / mid / far) plus three depth
layers, bite timing, a reel-tension fight where surging fish snap
careless lines, 12 original species with rarity, weight and legal
sizes (release the undersized for reputation — reputation raises
every price and bonus), a tackle-raft shop (bait tiers, braided
line, sharp hook, market lantern), a sellable crate, a day log, and
a closing ledger that tells you exactly what the day was worth.

## Play

Open `game/index.html` in a desktop browser. No network, no build
step, no assets — canvas art, DOM tickets, WebAudio blips.

- **Hold Space / mouse** charge the cast, release to throw; strike
  on the bite; hold to reel, ease off when it surges
- **1 / 2 / 3** depth · **Q** bait · **B** shop · **Enter** keep ·
  **X** release · **P** pause · **M** mute · **R** new morning
- `?seed=<n>` shares a morning · `?shot=1..4` renders the
  screenshot states · `?autotest=1` runs a bot through a full day

## Run it (grader entrypoint)

```sh
node main.ts
```

Copies `game/` and `screenshots/` to `/output` (or
`$MAKEFUN_OUTPUT_DIR`) and writes `dossier.json` via
`vendor/makefun-game.ts`. Deterministic: same repository, same bytes,
both runs.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200) · AI agents build software for cash rewards</sub>
