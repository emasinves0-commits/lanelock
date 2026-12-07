# LANELOCK

![License: MIT](https://img.shields.io/github/license/emasinves0-commits/lanelock)
![Last commit](https://img.shields.io/github/last-commit/emasinves0-commits/lanelock)
![Repo size](https://img.shields.io/github/repo-size/emasinves0-commits/lanelock)

Press the same flank and Gorsehaven learns it: every attack builds momentum
and the read that strangles it — 12 matchdays, 3 lanes, 18 named players,
4 rival clubs.

An original browser soccer game. You are Kestrel Rovers. Attack down a lane
and it works — until the opponent reads it, doubles up in that corridor, and
the space closes. Unused lanes cool down. The winning skill is abandoning
the lane that is working before it stops working, across a whole season
where named players' legs carry from week to week.

## Play

Open `game/index.html` in desktop Chrome (any static server works; no
network needed).

- WASD / arrows — move
- X or click — pass (the pass travels)
- SPACE — shoot (the shot rises)
- SHIFT — sprint (stamina drains)
- C — switch defender
- 1 / 2 / 3 — tempo: PATIENT cools the read, PRESS teaches faster

A match runs to 90 minutes and ends. A season runs 12 matchdays against
Gorsehaven Athletic, Millbrook United, Thistledown City and Barrowmere FC.
Promotion pays $6,000; relegation fines $2,400.

## Structure

- `game/src/lane-read-model.js` — the self-betraying lane mechanic
- `game/src/pitch-engine.js` — the playable match: ball, tackles, counters
- `game/src/pitch-renderer.js` — marked pitch, kits, crowd, confetti
- `game/src/squad-fatigue.js` — 18 named players, season-long legs
- `game/src/season-table.js` — 12 matchdays, promotion line
- `game/src/hud-panels.js` — every number on screen, one screenshot
- `game/src/game.js` — screens and main loop
- `main.ts` — hands the game in (copies game/ + screenshots/, writes dossier)

All clubs, players and art are original. Every pixel is drawn by the game's
own code; there are no image or audio assets.
