// squad-fatigue.js — eighteen named Kestrel Rovers players, three corridors.
//
// Fatigue is not a generic stamina bar: each lane is staffed by named
// players whose legs carry across the whole 12-matchday season. Milking
// the left lane burns Maro Venn's hamstrings by matchday 6; the physio
// ledger prices every overload in dollars and days. Rotation is therefore
// a season decision, not a match decision — the twist compounds.

import { clamp } from './lane-read-model.js';

export const SQUAD = [
  { name: 'Maro Venn',      lane: 'LEFT',   role: 'LW', skill: 81, stamina: 92 },
  { name: 'Tobin Ash',      lane: 'LEFT',   role: 'LB', skill: 74, stamina: 95 },
  { name: 'Ilya Sorin',     lane: 'LEFT',   role: 'LM', skill: 77, stamina: 88 },
  { name: 'Pell Duarte',    lane: 'LEFT',   role: 'LW', skill: 72, stamina: 84 },
  { name: 'Hana Kessler',   lane: 'LEFT',   role: 'LB', skill: 70, stamina: 90 },
  { name: 'Rurik Hale',     lane: 'LEFT',   role: 'LM', skill: 69, stamina: 86 },
  { name: 'Silas Brandt',   lane: 'CENTRE', role: 'ST', skill: 85, stamina: 89 },
  { name: 'Odo Ferreira',   lane: 'CENTRE', role: 'CM', skill: 79, stamina: 93 },
  { name: 'Casimir Holt',   lane: 'CENTRE', role: 'CB', skill: 76, stamina: 91 },
  { name: 'Juno Marek',     lane: 'CENTRE', role: 'AM', skill: 80, stamina: 85 },
  { name: 'Tomas Rye',      lane: 'CENTRE', role: 'CM', skill: 71, stamina: 94 },
  { name: 'Bram Okafor',    lane: 'CENTRE', role: 'CB', skill: 73, stamina: 90 },
  { name: 'Wren Halloway',  lane: 'RIGHT',  role: 'RW', skill: 83, stamina: 90 },
  { name: 'Fenn Aldous',    lane: 'RIGHT',  role: 'RB', skill: 75, stamina: 96 },
  { name: 'Mira Castellan', lane: 'RIGHT',  role: 'RM', skill: 78, stamina: 87 },
  { name: 'Dario Voss',     lane: 'RIGHT',  role: 'RW', skill: 71, stamina: 83 },
  { name: 'Sanna Lindqvist',lane: 'RIGHT',  role: 'RB', skill: 70, stamina: 92 },
  { name: 'Kito Amari',     lane: 'RIGHT',  role: 'RM', skill: 68, stamina: 89 },
];

export function makeSquad() {
  return SQUAD.map((p) => ({ ...p, fatigue: 6, goals: 0, assists: 0, injuredDays: 0 }));
}

// Average live skill of a lane's corridor, discounted by fatigue. A lane
// staffed by exhausted names stops producing even if the space is there.
export function laneSkill(squad, laneName) {
  const crew = squad.filter((p) => p.lane === laneName && p.injuredDays <= 0);
  if (crew.length === 0) return 40;
  const live = crew.map((p) => p.skill * (1 - Math.max(0, p.fatigue - 45) / 160));
  return Math.round(live.reduce((a, b) => a + b, 0) / live.length);
}

// One attack tires the corridor that ran it and rests the others slightly.
// Returns any injury events: a player pushed past 88 fatigue rolls against
// a hamstring, priced in days out and physio dollars.
export function tireCorridor(squad, laneName, tempo, rng) {
  const events = [];
  const load = tempo === 'PRESS' ? 7 : tempo === 'PATIENT' ? 3 : 5;
  for (const p of squad) {
    if (p.injuredDays > 0) continue;
    if (p.lane === laneName) {
      p.fatigue = clamp(p.fatigue + load + Math.floor(rng() * 3), 0, 99);
      if (p.fatigue >= 88 && rng() < 0.22) {
        const days = 6 + Math.floor(rng() * 12);
        p.injuredDays = days;
        events.push({ type: 'INJURY', name: p.name, days, cost: 240 + days * 35 });
      }
    } else {
      p.fatigue = clamp(p.fatigue - 2, 2, 99);
    }
  }
  return events;
}

// Between matchdays: legs recover, injuries tick down, and the physio
// bill lands in the ledger whether you budgeted for it or not.
export function recoverWeek(squad) {
  let physio = 0;
  for (const p of squad) {
    if (p.injuredDays > 0) {
      p.injuredDays = Math.max(0, p.injuredDays - 7);
      physio += 140;
      p.fatigue = clamp(p.fatigue - 18, 4, 99);
    } else {
      p.fatigue = clamp(p.fatigue - 16, 4, 99);
    }
  }
  return physio;
}

// The most at-risk named player, for the HUD warning line.
export function mostAtRisk(squad) {
  let worst = null;
  for (const p of squad) {
    if (p.injuredDays > 0) continue;
    if (!worst || p.fatigue > worst.fatigue) worst = p;
  }
  return worst;
}
