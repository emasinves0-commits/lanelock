# LANELOCK — Every flank you milk teaches them to strangle it

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/emasinves0-commits/lanelock/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/emasinves0-commits/lanelock/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)


[![make.fun bounty](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/emasinves0-commits/best-soccer-game-20261207-1600/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/emasinves0-commits/best-soccer-game-20261207-1600/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

**LANELOCK — every flank you milk teaches them to strangle it: each raid builds momentum *and* the read that kills it — 12 matchdays, 3 lanes, 18 named players, 4 rival clubs, $6,000 promotion.**

You manage Harrier Town across a 12-matchday season against Thornwick, Port Sable, Ironfield and Castle Row. The pitch is split into three lanes — LEFT, CENTRE, RIGHT — and every lane carries three numbers:

- **READ** — how well the other bench has learned that corridor. Every raid down a lane raises its read; idle lanes cool every possession.
- **SPACE** — the room actually available, squeezed by the read and the rival's shape.
- **LEGS** — the freshness of the named players who work that flank. Legs carry across weeks; milk one lane and someone's hamstring goes by matchday 6.

The decision panel prices every lane before you commit:

```
PROFIT = SPACE·0.5 + SKILL·0.3 + LEGS·0.2 + MOMENTUM·0.15 − READ·0.35
```

That is the whole game, and it betrays you by design: the raid that scores also teaches. Push a lane past 75% read and it overloads — counterattacks spring the trap and the gate money starts leaking. The winning skill is abandoning the lane that is working *before* it stops working, while the tempo lever (PATIENT cools the read, PRESS pays in heat) sets how fast the lesson lands.

## Play

Open `index.html` (or run the entrypoint: `node main.ts` writes the game to `MAKEFUN_OUTPUT_DIR`). A demo match plays itself behind the title card; any key or click takes control.

- **WASD / arrows** — move the ball carrier
- **X** — pass (the ball travels to a teammate)
- **SPACE** — shoot; power rises while held, release before the red or it sails over
- **SHIFT** — sprint, stamina drains
- **C** — switch defender while they attack
- **1 · 2 · 3** — tempo: PATIENT / BALANCED / PRESS
- **Click a pitch third** or a lane card's ATTACK button — call the lane

## The season

12 matchdays, each rival three times. Wins pay a $900 bonus, draws $300, and the gate follows the crowd minus whatever your overloads cost you. Finish 1st and promotion pays **$6,000** (2nd: $2,500); finish 5th and relegation fines you **$2,400**. All 18 squad members are named, rated, and tracked for legs and goals — the table, the gate, the read, and the hamstrings are all on one screen.

## Files

- `main.ts` — entrypoint; emits the game into `MAKEFUN_OUTPUT_DIR` (node:fs only, chmod 0644)
- `game/index.html`, `game/styles.css`, `game/game.js` — the game itself, no dependencies
- `screenshots/` — four frames of the game as played

MIT licensed. Built for the make.fun "Make the best soccer game" bounty.
