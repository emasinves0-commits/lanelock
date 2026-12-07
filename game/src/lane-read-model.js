// lane-read-model.js — the heart of LANELOCK.
//
// One deep mechanic with a self-betraying twist: every attack down a lane
// builds your momentum, but it also teaches the opponent that lane. The
// opponent's "read" on a lane rises with each use, their fullback tucks in,
// their winger doubles back, and the space that made the lane profitable
// strangles itself. Unused lanes cool down — the read decays, legs recover —
// so the winning skill is rotation under pressure: you must keep abandoning
// the lane that is working before it stops working.
//
// The model is deterministic given a seeded rng so a match can be replayed
// and the numbers on the HUD always describe the same underlying state.

export const LANES = ['LEFT', 'CENTRE', 'RIGHT'];

export function makeLaneState() {
  return {
    LEFT:   { read: 12, fatigue: 8,  space: 64, uses: 0, goals: 0, chances: 0 },
    CENTRE: { read: 18, fatigue: 10, space: 52, uses: 0, goals: 0, chances: 0 },
    RIGHT:  { read: 12, fatigue: 8,  space: 64, uses: 0, goals: 0, chances: 0 },
  };
}

// How profitable a lane is right now, 0..100. Space is the raw opening,
// read is how well the opponent has solved it, fatigue is your own legs
// in that corridor. Momentum lifts every lane a little; opponent urgency
// (which rises when you score) presses all three down.
export function laneProfit(lane, momentum, urgency) {
  const base = lane.space * 0.62 + (100 - lane.read) * 0.28 + (100 - lane.fatigue) * 0.22;
  const swing = momentum * 0.10 - urgency * 0.16;
  return clamp(Math.round(base + swing - 18), 2, 97);
}

// Chance quality for an attack: returns { pChance, pGoal } as percentages.
// A lane the opponent has read produces half-chances that die at the edge
// of the box; a fresh lane produces cutbacks.
export function attackOdds(lane, momentum, urgency, tempo) {
  const profit = laneProfit(lane, momentum, urgency);
  const tempoBoost = tempo === 'PRESS' ? 7 : tempo === 'PATIENT' ? -3 : 0;
  const pChance = clamp(Math.round(profit * 0.72 + tempoBoost), 4, 88);
  const pGoal = clamp(Math.round(pChance * (0.30 + profit / 260)), 2, 52);
  return { profit, pChance, pGoal };
}

// Apply one attack to the lane model. The used lane gets read harder and
// tires; the other lanes cool. Tempo PRESS teaches faster and tires faster
// but pays in crowd heat. Returns the event record for the ledger.
export function applyAttack(lanes, laneName, tempo, rng) {
  const lane = lanes[laneName];
  lane.uses += 1;
  const learnRate = tempo === 'PRESS' ? 11 : tempo === 'PATIENT' ? 5 : 8;
  const tireRate = tempo === 'PRESS' ? 9 : tempo === 'PATIENT' ? 4 : 6;
  lane.read = clamp(lane.read + learnRate + Math.floor(rng() * 4), 0, 99);
  lane.fatigue = clamp(lane.fatigue + tireRate + Math.floor(rng() * 3), 0, 99);
  lane.space = clamp(lane.space - Math.round(learnRate * 0.55), 14, 92);
  for (const other of LANES) {
    if (other === laneName) continue;
    const o = lanes[other];
    o.read = clamp(o.read - 4, 4, 99);
    o.fatigue = clamp(o.fatigue - 3, 2, 99);
    o.space = clamp(o.space + 3, 14, 92);
  }
  return { lane: laneName, readAfter: lane.read, fatigueAfter: lane.fatigue };
}

// The overload warning the HUD screams about: a lane read past the danger
// line is about to produce a turnover counter-attack.
export function overloadLane(lanes) {
  let worst = null;
  for (const name of LANES) {
    const l = lanes[name];
    const danger = l.read + Math.max(0, l.fatigue - 55);
    if (danger >= 78 && (!worst || danger > worst.danger)) worst = { name, danger };
  }
  return worst;
}

// Counter-attack risk after a failed attack: grows with the read on the
// lane you just used and with opponent urgency. This is the price of
// greed — the lane you milked most is the lane they spring from.
export function counterRisk(lane, urgency, tempo) {
  const tempoRisk = tempo === 'PRESS' ? 6 : tempo === 'PATIENT' ? -4 : 0;
  return clamp(Math.round(lane.read * 0.34 + urgency * 0.30 + tempoRisk - 6), 2, 74);
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}
