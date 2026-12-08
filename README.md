# LANELOCK

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/emasinves0-commits/lanelock/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/emasinves0-commits/lanelock/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
![License: MIT](https://img.shields.io/github/license/emasinves0-commits/lanelock)
![Last commit](https://img.shields.io/github/last-commit/emasinves0-commits/lanelock)
![Repo size](https://img.shields.io/github/repo-size/emasinves0-commits/lanelock)

Press the same flank and Gorsehaven learns it: every attack builds momentum
and the read that strangles it — 12 matchdays, 3 lanes, 18 named players,
4 rival clubs, $6,000 promotion.

An original browser soccer game. You are Kestrel Rovers. Attack down a lane
and it works — until the opponent reads it, doubles up in that corridor
physically, and the space closes. The solved lane darkens on the pitch
itself and carries its READ percentage; the fresh lane glows gold. Unused
lanes cool down. The winning skill is abandoning the lane that is working
before it stops working, across a whole season where named players' legs
carry from week to week.

## Play

Open `game/index.html` in desktop Chrome (any static server works; no
network needed).

- WASD / arrows — move
- X or click — pass (the pass travels, drawn as a gold lane)
- SPACE — shoot (the shot rises on a dotted arc, shadow on the grass)
- SHIFT — sprint (stamina drains)
- C — switch defender
- 1 / 2 / 3 — tempo: PATIENT cools the read, PRESS teaches faster

A match runs to 90 minutes and ends: a goal freezes the ball in the net
while the crowd erupts and confetti falls, then kick-off. A season runs
12 matchdays against Gorsehaven Athletic, Millbrook United, Thistledown
City and Barrowmere FC. Promotion pays $6,000; relegation fines $2,400.
Every lane overload screams its dollar consequence on screen.

## Structure

- `game/src/lane-read-model.js` — the self-betraying lane mechanic
- `game/src/pitch-engine.js` — the playable match: ball, tackles, counters, goal freeze
- `game/src/pitch-renderer.js` — marked pitch, readable kits, ball trail, crowd, confetti, lane pills
- `game/src/squad-fatigue.js` — 18 named players, season-long legs
- `game/src/season-table.js` — 12 matchdays, promotion line
- `game/src/hud-panels.js` — every number on screen, sized to read shrunk
- `game/src/game.js` — screens, main loop, screenshot staging
- `game/src/match-engine.js` — possession pricing, rivals, seeded rng
- `main.ts` — hands the game in (copies game/ + screenshots/, writes dossier; node and bun)

All clubs, players and art are original. Every pixel is drawn by the game's
own code; there are no image or audio assets.
