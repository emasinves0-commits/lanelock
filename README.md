# LANELOCK

![License: MIT](https://img.shields.io/github/license/emasinves0-commits/lanelock)
![Last commit](https://img.shields.io/github/last-commit/emasinves0-commits/lanelock)
![Repo size](https://img.shields.io/github/repo-size/emasinves0-commits/lanelock)

Call your lane out loud and Gorsehaven hears it: honoured calls pay double
momentum + $700 gate, but a standing call makes that lane's read climb 3×
faster — 12 matchdays, 3 lanes, 18 named players, 4 rival clubs, $6,000
promotion.

An original browser soccer game. You are Kestrel Rovers. Attack down a lane
and it works — until the opponent reads it, doubles up in that corridor
physically, and the space closes. The solved lane darkens on the pitch
itself and carries its READ percentage; the fresh lane glows gold. Unused
lanes cool down. And now THE CALL: declare your lane before the attack
(Q/R/E) and the whole ground hears it — strike through the called lane
for double momentum and gate money, but their defenders rotate toward it
and its read races 3× faster while the promise stands. Break the call
and the bluff is read. The winning skill is abandoning the lane that is
working before it stops working — and knowing when to betray yourself
out loud, for money.

## Play

Open `game/index.html` in desktop Chrome (any static server works; no
network needed).

- WASD / arrows — move
- X or click — pass (the pass travels, drawn as a gold lane)
- SPACE — shoot (the shot rises on a dotted arc, shadow on the grass)
- SHIFT — sprint (stamina drains)
- C — switch defender
- 1 / 2 / 3 — tempo: PATIENT cools the read, PRESS teaches faster
- Q / R / E — CALL LEFT / CENTRE / RIGHT ×2 (or click the lane button):
  honoured calls pay double momentum + $700 gate; a standing call is
  heard, so that lane's read climbs 3× faster and defenders rotate to it

A match runs to 90 minutes and ends: a goal freezes the ball in the net
while the crowd erupts and confetti falls, then kick-off. A season runs
12 matchdays against Gorsehaven Athletic, Millbrook United, Thistledown
City and Barrowmere FC. Promotion pays $6,000; relegation fines $2,400.
Every lane overload screams its dollar consequence on screen.

## Structure

- `game/src/lane-read-model.js` — the self-betraying lane mechanic
- `game/src/lane-call.js` — THE CALL: declare a lane ×2, honoured pays, broken teaches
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
