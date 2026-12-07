// match-engine.js — one Kestrel Rovers match, possession by possession.
//
// The clock runs 0..90 in two-minute possessions. Each possession the
// player picks a lane and a tempo. The engine prices the attack from the
// lane-read model and the corridor's live skill, rolls the chance, and —
// on failure — rolls the counter-attack the opponent springs from the
// very lane you just milked. Scoring raises crowd momentum and gate money,
// but it also raises opponent urgency: the better you do, the harder they
// press, and the faster every lane gets read. Winning strangles itself.

import { LANES, makeLaneState, attackOdds, applyAttack, counterRisk, clamp } from './lane-read-model.js';
import { laneSkill, tireCorridor } from './squad-fatigue.js';

export const RIVALS = [
  { name: 'Gorsehaven Athletic', short: 'GOR', strength: 78, press: 82, colour: '#b8452e' },
  { name: 'Millbrook United',    short: 'MIL', strength: 74, press: 66, colour: '#2e6db8' },
  { name: 'Thistledown City',    short: 'THI', strength: 72, press: 58, colour: '#3f9e5f' },
  { name: 'Barrowmere FC',       short: 'BAR', strength: 69, press: 51, colour: '#8a6db8' },
];

export function makeMatch(rival, seed) {
  return {
    rival,
    minute: 0,
    scoreFor: 0,
    scoreAgainst: 0,
    momentum: 34,
    urgency: 18,
    crowd: 4210,
    gate: 0,
    lanes: makeLaneState(),
    possessions: 0,
    chancesFor: 0,
    chancesAgainst: 0,
    shotsFor: 0,
    shotsAgainst: 0,
    xgFor: 0,
    xgAgainst: 0,
    seed,
    over: false,
    log: [],
  };
}

// Seeded rng (mulberry32) so demo mode and replays are stable.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Play one possession. Returns a ledger entry describing exactly what the
// numbers did, so the HUD book and the pitch view never disagree.
export function playPossession(match, squad, laneName, tempo, rng) {
  if (match.over) return null;
  match.minute += 2;
  match.possessions += 1;
  const lane = match.lanes[laneName];
  const skill = laneSkill(squad, laneName);
  const odds = attackOdds(lane, match.momentum, match.urgency, tempo);
  const skillAdj = Math.round((skill - 74) * 0.55);
  const pChance = clamp(odds.pChance + skillAdj - Math.round((match.rival.strength - 72) * 0.4), 3, 90);
  const pGoal = clamp(odds.pGoal + Math.round(skillAdj * 0.5), 2, 55);
  const xg = Math.round((pChance / 100) * (pGoal / 100) * 100) / 100;
  match.xgFor = Math.round((match.xgFor + xg) * 100) / 100;

  const entry = { minute: match.minute, lane: laneName, tempo, profit: odds.profit, pChance, pGoal, xg, outcome: '', money: 0, note: '' };
  const roll = rng() * 100;

  if (roll < pGoal) {
    entry.outcome = 'GOAL';
    match.scoreFor += 1;
    match.chancesFor += 1;
    match.shotsFor += 1;
    lane.goals += 1;
    match.momentum = clamp(match.momentum + 13, 0, 99);
    match.urgency = clamp(match.urgency + 12, 0, 99); // scoring makes them press
    match.crowd = clamp(match.crowd + 260, 0, 9800);
    entry.money = 420 + Math.round(match.momentum * 3);
    match.gate += entry.money;
    entry.note = goalNote(laneName, squad, rng);
  } else if (roll < pChance) {
    entry.outcome = 'CHANCE';
    match.chancesFor += 1;
    match.shotsFor += 1;
    lane.chances += 1;
    match.momentum = clamp(match.momentum + 5, 0, 99);
    entry.money = 90;
    match.gate += entry.money;
    entry.note = chanceNote(laneName, lane, rng);
  } else {
    entry.outcome = 'LOST';
    match.momentum = clamp(match.momentum - 4, 0, 99);
    const risk = counterRisk(lane, match.urgency, tempo) + Math.round((match.rival.press - 60) * 0.18);
    const cRoll = rng() * 100;
    if (cRoll < risk * 0.42) {
      entry.outcome = 'CONCEDED';
      match.scoreAgainst += 1;
      match.chancesAgainst += 1;
      match.shotsAgainst += 1;
      match.xgAgainst = Math.round((match.xgAgainst + 0.31) * 100) / 100;
      match.momentum = clamp(match.momentum - 9, 0, 99);
      entry.money = -310;
      match.gate += entry.money;
      entry.note = `${match.rival.short} spring from the ${laneName.toLowerCase()} lane you milked — counter-attack, goal.`;
    } else if (cRoll < risk) {
      entry.outcome = 'COUNTER';
      match.chancesAgainst += 1;
      match.shotsAgainst += 1;
      match.xgAgainst = Math.round((match.xgAgainst + 0.14) * 100) / 100;
      entry.note = `Turnover in the ${laneName.toLowerCase()} lane — ${match.rival.short} break, shot dragged wide.`;
    } else {
      entry.note = lostNote(laneName, lane, rng);
    }
  }

  const applied = applyAttack(match.lanes, laneName, tempo, rng);
  entry.readAfter = applied.readAfter;
  entry.fatigueAfter = applied.fatigueAfter;
  const injuries = tireCorridor(squad, laneName, tempo, rng);
  entry.injuries = injuries;
  for (const inj of injuries) match.gate -= inj.cost;

  if (match.minute >= 90) match.over = true;
  match.log.unshift(entry);
  if (match.log.length > 14) match.log.pop();
  return entry;
}

function goalNote(laneName, squad, rng) {
  const crew = squad.filter((p) => p.lane === laneName && p.injuredDays <= 0);
  const scorer = crew.length ? crew[Math.floor(rng() * crew.length)] : null;
  if (scorer) scorer.goals += 1;
  const shapes = {
    LEFT: 'cutback from the byline, swept home first time',
    CENTRE: 'through the middle, one touch, bottom corner',
    RIGHT: 'overlap and a low cross, tapped in at the far post',
  };
  return `${scorer ? scorer.name : 'Kestrel'} — ${shapes[laneName]}.`;
}

function chanceNote(laneName, lane, rng) {
  const notes = [
    `half-space opened, shot blocked at source`,
    `cross flashed across the six-yard box, no touch`,
    `keeper spills it, scramble cleared off the line`,
    `header from the penalty spot, inches wide`,
  ];
  return `${laneName} ${notes[Math.floor(rng() * notes.length)]} (read ${lane.read}%).`;
}

function lostNote(laneName, lane, rng) {
  const notes = [
    `the fullback read the pass early and stepped in`,
    `double-team closed the corridor, recycled backwards`,
    `cross overhit — the space was already gone`,
    `heavy touch under pressure, throw-in conceded`,
  ];
  return `${laneName}: ${notes[Math.floor(rng() * notes.length)]} (read ${lane.read}%).`;
}

// Full-time settlement: points, gate bonus, and the season consequence of
// the scoreline. A win pays; a draw refunds the away end; a loss costs the
// gate and the dressing room.
export function settleMatch(match) {
  const diff = match.scoreFor - match.scoreAgainst;
  const points = diff > 0 ? 3 : diff === 0 ? 1 : 0;
  const bonus = diff > 0 ? 1800 + diff * 350 : diff === 0 ? 620 : -480;
  return { points, bonus, diff, gate: match.gate + bonus };
}
