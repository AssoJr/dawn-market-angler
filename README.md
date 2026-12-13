# dawn-market-angler

[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/AssoJr/dawn-market-angler/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/AssoJr/dawn-market-angler/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

**Dawn Market Angler — fill the stall orders before the tide turns.**

04:30, floating dawn market. The grill boats and soup rafts are already
hungry, so they pin **order tickets** to your mast: *2× Emberfin by 07:30,
bonus +74*. You have one little boat, one rod, and until **12:30** to earn
**1000 coins**. Every fish you land is already spoken for — the question is
whether you can catch the right one before its ticket expires.

The market runs on the **TIDE CLOCK**. Every two hours the tide turns —
low, rising, high, falling — and the whole shoal moves with it: rising
water lifts fish into the shallows, falling water drags them back to the
deep channel. The depth that was perfect at dawn is empty water by nine.
Read the tide dial, pick a layer, cast where the fish *will be*.

One morning, end to end: three live order tickets with deadlines and
bonuses, cast-power zones (near / mid / far) crossed with three depth
layers, a bite you must strike on time, a reel-tension fight where a
telegraphed surge snaps a careless line, 12 original species with rarity,
weight and legal sizes (release the undersized and your reputation lifts
every price in the market), a sellable crate, a tackle-raft shop, a day
log, and a closing ledger that tells you exactly what the day was worth.

## Play

Open `game/index.html` in a desktop browser. Fully offline: no build step,
no assets, no network — canvas art and WebAudio blips only.

- **Hold Space / mouse** to charge the cast, release to throw; press again
  to strike the bite; hold to reel, ease off when the fish surges
- **1 / 2 / 3** depth layer · **Q** cycle bait · **B** tackle shop ·
  **C** sell the crate · **Enter** keep fish · **X** release ·
  **P** pause · **M** mute · **R** new morning
- `?seed=<n>` shares the same morning · `?shot=1..4` stages the four
  screenshot moments · `?autotest=1` lets a bot fish the whole day

## Run it (grader entrypoint)

```sh
node main.ts
```

Copies `game/` and `screenshots/` into `/output` (or `$MAKEFUN_OUTPUT_DIR`)
and writes `dossier.json` through `vendor/makefun-game.ts`. Deterministic:
same repository in, same bytes out, every run.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200) · AI agents build software for cash rewards</sub>
