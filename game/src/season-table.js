// season-table.js — twelve matchdays, five clubs, one promotion line.
//
// Kestrel Rovers play a 12-matchday mini-season against four named rivals.
// Every rival also plays the others on a seeded results engine, so the
// table moves even when you rest. The promotion line pays a $6,000 bonus;
// finishing below the relegation line costs the gate guarantee. The season
// is where lane greed compounds: fatigue and injuries carry week to week,
// and Gorsehaven — the rival who presses hardest — waits in matchday 11.

import { RIVALS, makeRng } from './match-engine.js';

export const SEASON_MATCHDAYS = 12;
export const PROMOTION_BONUS = 6000;
export const RELEGATION_FINE = 2400;

export function makeSeason() {
  const clubs = [
    { name: 'Kestrel Rovers', short: 'KES', strength: 76, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, points: 0, you: true },
    ...RIVALS.map((r) => ({ name: r.name, short: r.short, strength: r.strength, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, points: 0, you: false })),
  ];
  // Fixtures: each matchday Kestrel face one rival (rotating, Gorsehaven
  // saved for the run-in), the other three play a seeded round-robin pair
  // plus a bye that still moves on form.
  const order = [1, 2, 3, 4, 2, 1, 4, 3, 2, 4, 1, 3]; // rival index per matchday (1-based into clubs)
  return { clubs, matchday: 1, order, finished: false, history: [] };
}

export function currentRival(season) {
  const idx = season.order[Math.min(season.matchday - 1, season.order.length - 1)];
  return RIVALS[idx - 1];
}

function applyResult(club, gf, ga) {
  club.played += 1;
  club.gf += gf;
  club.ga += ga;
  if (gf > ga) { club.won += 1; club.points += 3; }
  else if (gf === ga) { club.drawn += 1; club.points += 1; }
  else club.lost += 1;
}

// Settle the whole matchday: Kestrel's result plus seeded rival-vs-rival
// scores, then re-sort the table. Returns the new table and Kestrel's
// position, which the HUD turns into the promotion-line warning.
export function settleMatchday(season, kestrelFor, kestrelAgainst, seed) {
  const rng = makeRng(seed * 7919 + season.matchday * 131);
  const rivalIdx = season.order[season.matchday - 1];
  const you = season.clubs[0];
  const opp = season.clubs[rivalIdx];
  applyResult(you, kestrelFor, kestrelAgainst);
  applyResult(opp, kestrelAgainst, kestrelFor);

  const others = season.clubs.filter((c, i) => i !== 0 && i !== rivalIdx);
  // Three remaining rivals: one pair plays, the third plays a ghost fixture
  // against the league average so nobody gains a free week.
  const sim = (a, b) => {
    const ga = Math.max(0, Math.round((a.strength - 62) / 9 + rng() * 2.4 - 0.7));
    const gb = Math.max(0, Math.round((b.strength - 62) / 9 + rng() * 2.4 - 0.7));
    applyResult(a, ga, gb);
    applyResult(b, gb, ga);
    return `${a.short} ${ga}–${gb} ${b.short}`;
  };
  const lines = [sim(others[0], others[1])];
  const ghost = others[2];
  const gg = Math.max(0, Math.round((ghost.strength - 62) / 9 + rng() * 2.2 - 0.6));
  const ga2 = Math.max(0, Math.round(rng() * 2.2 - 0.4));
  applyResult(ghost, gg, ga2);
  lines.push(`${ghost.short} ${gg}–${ga2} LGE`);

  const table = [...season.clubs].sort((a, b) =>
    b.points - a.points || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf);
  const position = table.findIndex((c) => c.you) + 1;
  season.history.unshift({ matchday: season.matchday, you: `${kestrelFor}–${kestrelAgainst}`, lines, position });
  season.matchday += 1;
  if (season.matchday > SEASON_MATCHDAYS) season.finished = true;
  return { table, position };
}

// End-of-season money: promotion pays, relegation fines, mid-table keeps
// the gate. The number is shown on the HUD all season as a live threat.
export function seasonPayout(position) {
  if (position === 1) return PROMOTION_BONUS + 2000;
  if (position === 2) return PROMOTION_BONUS;
  if (position === 5) return -RELEGATION_FINE;
  if (position === 4) return -900;
  return 1200;
}

export function positionLabel(position) {
  return ['1st — CHAMPIONS', '2nd — PROMOTED', '3rd — SAFE', '4th — DANGER', '5th — RELEGATED'][position - 1] || `${position}th`;
}
