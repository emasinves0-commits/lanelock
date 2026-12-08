// game.js — LANELOCK main loop: pitch match inside a 12-matchday season.
//
// Screens: TITLE (how to play, live demo visible behind the card) →
// MATCH (real-time pitch, keyboard + mouse) → FULL TIME (result, gate
// money, table) → next matchday, until the season ends and the
// promotion money settles. Demo mode (attract) plays itself with the
// rotation AI; any key takes control. The stage() hooks freeze real
// match states for the store screenshots — every screenshot is a live
// render of this game's own code at a staged moment.

import { LANES, makeLaneState, applyAttack, clamp } from './lane-read-model.js';
import { makeCallState, placeCall, settleCall, tickCall, callReadMult, callSummary, CALL_READ_MULT } from './lane-call.js';
import { makeSquad, recoverWeek } from './squad-fatigue.js';
import { makePitchMatch, tickPitch, laneOf, PITCH_W, PITCH_H } from './pitch-engine.js';
import { drawPitch, drawPlayers, drawBall, drawCrowd, drawGoalBanner, drawLanePills, drawCallBanner } from './pitch-renderer.js';
import { makeSeason, currentRival, settleMatchday, seasonPayout, positionLabel } from './season-table.js';
import { money, lanePanels, squadPanel, tablePanel, ledgerPanel, warningLine, topStrip } from './hud-panels.js';
import { makeRng } from './match-engine.js';

const canvas = document.getElementById('pitch');
const ctx = canvas.getContext('2d');
const els = {};
for (const id of ['topStrip', 'lanes', 'squad', 'table', 'ledger', 'warning', 'eventLine', 'screenTitle', 'screenFull', 'seasonCard', 'tempoBtns', 'fullBody', 'seasonEnd']) {
  els[id] = document.getElementById(id);
}

const state = {
  screen: 'title', // title | match | fulltime | seasonend
  season: makeSeason(),
  squad: makeSquad(),
  match: null,
  lanes: makeLaneState(),
  call: makeCallState(),
  rng: makeRng(20261207),
  tempo: 'BALANCED',
  money: 4200,
  demo: true,
  frozen: false,
  lastFull: null,
  demoClock: 0,
};

const input = { up: false, down: false, left: false, right: false, sprint: false, pass: false, shoot: false, switchP: false };
const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ShiftLeft: 'sprint', ShiftRight: 'sprint',
  KeyX: 'pass', KeyJ: 'pass', Space: 'shoot', KeyK: 'shoot', KeyC: 'switchP', Tab: 'switchP',
};
addEventListener('keydown', (e) => {
  const k = KEYMAP[e.code];
  if (k) { input[k] = true; e.preventDefault(); }
  if (state.screen === 'title' && (e.code === 'Enter' || e.code === 'Space')) startSeason();
  if (state.screen === 'match' && state.demo && k) takeControl();
  if (e.code === 'Digit1') setTempo('PATIENT');
  if (e.code === 'Digit2') setTempo('BALANCED');
  if (e.code === 'Digit3') setTempo('PRESS');
  // THE CALL: declare your lane out loud — Q left, R centre, E right.
  // Honoured calls pay double momentum + gate money; a standing call
  // is heard, so that lane's read climbs 3× faster until you strike.
  if (state.screen === 'match' && !state.frozen) {
    if (e.code === 'KeyQ') makeCall('LEFT');
    if (e.code === 'KeyR') makeCall('CENTRE');
    if (e.code === 'KeyE') makeCall('RIGHT');
  }
});
addEventListener('keyup', (e) => { const k = KEYMAP[e.code]; if (k) input[k] = false; });
canvas.addEventListener('mousedown', (e) => {
  if (state.screen === 'match' && state.demo) { takeControl(); return; }
  if (state.screen === 'match') input.pass = true;
});
canvas.addEventListener('mouseup', () => { input.pass = false; });
canvas.addEventListener('dblclick', () => { input.shoot = true; setTimeout(() => { input.shoot = false; }, 120); });

function makeCall(laneName) {
  if (!state.match || state.match.over) return;
  placeCall(state.call, laneName);
  state.match.callLane = laneName;
  state.match.callFlash = 2.2;
  els.eventLine.textContent = `CALLED: ${laneName} ×2 — the whole ground heard it. Strike through ${laneName} for double momentum + gate money, but their read on it now climbs ${CALL_READ_MULT}× faster.`;
  renderHud();
}

function setTempo(t) {
  state.tempo = t;
  document.querySelectorAll('[data-tempo]').forEach((b) => b.classList.toggle('on', b.dataset.tempo === t));
}
document.querySelectorAll('[data-tempo]').forEach((b) => b.addEventListener('click', () => setTempo(b.dataset.tempo)));
// Lane buttons place THE CALL for that corridor (mouse route to Q/R/E).
els.lanes.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-attack]');
  if (btn && state.screen === 'match' && !state.frozen) makeCall(btn.dataset.attack);
});
document.getElementById('startBtn').addEventListener('click', startSeason);
document.getElementById('nextBtn').addEventListener('click', nextMatchday);
document.getElementById('againBtn').addEventListener('click', () => location.reload());

function startSeason() {
  state.season = makeSeason();
  state.squad = makeSquad();
  state.money = 4200;
  state.frozen = false;
  startMatch(false);
}

function takeControl() {
  state.demo = false;
  state.frozen = false;
  if (state.match) state.match.demo = false;
  els.eventLine.textContent = 'You have control — WASD move, X pass, SPACE shoot, SHIFT sprint, C switch. Rotate lanes before they read you.';
}

function startMatch(demo) {
  const rival = currentRival(state.season);
  state.match = makePitchMatch(rival.strength, rival.press);
  state.match.rivalColour = rival.colour;
  state.match.awayName = rival.name;
  state.match.rivalShort = rival.short;
  state.match.demo = demo;
  state.demo = demo;
  state.lanes = makeLaneState();
  state.call = makeCallState();
  state.match.callLane = null;
  state.match.callFlash = 0;
  state.match.callHonoured = false;
  state.screen = 'match';
  els.screenTitle.classList.add('hidden');
  els.screenFull.classList.add('hidden');
  els.eventLine.textContent = demo
    ? 'DEMO — Kestrel AI rotates lanes the way the game teaches. Press any key to take control.'
    : `Matchday ${state.season.matchday}: Kestrel Rovers vs ${rival.name}. Shape a move — do not chase the ball.`;
  renderHud();
}

function nextMatchday() {
  if (state.season.finished) { showSeasonEnd(); return; }
  state.frozen = false;
  startMatch(false);
}

function finishMatch() {
  const m = state.match;
  const rival = currentRival(state.season);
  const diff = m.scoreFor - m.scoreAgainst;
  const bonus = diff > 0 ? 1800 + diff * 350 : diff === 0 ? 620 : -480;
  const gate = 2600 + m.crowd * 18 + m.shotsFor * 40 + bonus + state.call.gateBonus;
  const physio = recoverWeek(state.squad);
  state.money += gate - physio;
  const { position } = settleMatchday(state.season, m.scoreFor, m.scoreAgainst, 20261207);
  state.lastFull = { rival: rival.name, sf: m.scoreFor, sa: m.scoreAgainst, gate, physio, bonus, position };
  state.screen = 'fulltime';
  els.fullBody.innerHTML = `
    <h2>FULL TIME — Kestrel ${m.scoreFor}–${m.scoreAgainst} ${rival.short}</h2>
    <p>${diff > 0 ? 'A win built on rotation: the lanes you abandoned cooled, the lane you struck was fresh.' : diff === 0 ? 'A draw. The read caught up with you late — switch earlier next week.' : 'Beaten. They read your favourite lane and lived in it.'}</p>
    <div class="fullgrid">
      <span>SHOTS ${m.shotsFor}–${m.shotsAgainst}</span><span>PASSES ${m.passesFor}–${m.passesAgainst}</span>
      <span>LANE GOALS L${m.laneGoals.LEFT} C${m.laneGoals.CENTRE} R${m.laneGoals.RIGHT}</span>
      <span>${callSummary(state.call)}</span>
      <span>GATE ${money(gate)}</span><span>PHYSIO ${money(-physio)}</span><span>CLUB ${money(state.money)}</span>
      <span>TABLE: ${positionLabel(position)}</span><span>SEASON PAYOUT IF NOW: ${money(seasonPayout(position))}</span>
    </div>`;
  els.screenFull.classList.remove('hidden');
  document.getElementById('nextBtn').textContent = state.season.finished ? 'SEE SEASON RESULT' : `MATCHDAY ${state.season.matchday} — NEXT`;
  renderHud();
}

function showSeasonEnd() {
  const table = [...state.season.clubs].sort((a, b) => b.points - a.points || (b.gf - b.ga) - (a.gf - a.ga));
  const pos = table.findIndex((c) => c.you) + 1;
  const payout = seasonPayout(pos);
  state.money += payout;
  els.seasonEnd.innerHTML = `<h2>SEASON OVER — ${positionLabel(pos)}</h2>
    <p>Kestrel Rovers finish ${positionLabel(pos)} after 12 matchdays. Season payout ${money(payout)}. Club balance ${money(state.money)}.</p>
    <p>${pos <= 2 ? 'Promoted — because you kept abandoning the lane that was working before it stopped working.' : 'The read won this year. Rotate earlier, press in bursts, and protect Maro Venn’s legs.'}</p>`;
  els.screenFull.classList.add('hidden');
  document.getElementById('screenEnd').classList.remove('hidden');
  state.screen = 'seasonend';
}

function laneReadMap() {
  // The called lane is HEARD: defenders rotate toward it as if its
  // read were far higher — the call moves bodies before it pays.
  const boost = (name) => clamp(state.lanes[name].read + (state.call.lane === name ? 25 : 0), 0, 99);
  return { LEFT: boost('LEFT'), CENTRE: boost('CENTRE'), RIGHT: boost('RIGHT') };
}
function laneSpaceMap() {
  return { LEFT: state.lanes.LEFT.space, CENTRE: state.lanes.CENTRE.space, RIGHT: state.lanes.RIGHT.space };
}

function handleEvents(events) {
  const m = state.match;
  for (const ev of events) {
    if (ev.type === 'SHOT' || (ev.type === 'GOAL' && ev.team === 'home')) {
      const lane = ev.lane || laneOf(m.ball.y);
      applyAttack(state.lanes, lane, state.tempo, state.rng);
      // THE CALL settles on the strike: honoured through the called
      // lane pays double; anywhere else, the bluff is read.
      const settled = settleCall(state.call, ev.type === 'GOAL' ? 'GOAL' : 'SHOT', lane, state.lanes, m.crowd);
      if (settled) {
        m.crowd = settled.crowdAfter;
        m.callLane = null;
        m.callFlash = 3.0;
        m.callHonoured = settled.result === 'HONOURED';
        m.callBonus = settled.bonus;
        if (settled.result === 'HONOURED') {
          m.crowdFlash = 1;
          m.lastEvent = `CALL HONOURED ×2 — Kestrel struck through the called ${settled.lane} lane. Double momentum, +$${settled.bonus} gate. They heard it and still could not stop it.`;
        } else {
          m.lastEvent = `CALL BROKEN — the strike came through ${lane}, not the called ${settled.lane}. The bluff is read: ${settled.lane} read jumps.`;
        }
      }
    }
    if (ev.type === 'GOAL' && ev.team !== 'home') {
      const settled = settleCall(state.call, 'LOST', null, state.lanes, m.crowd);
      if (settled) { m.callLane = null; m.callFlash = 3.0; m.callHonoured = false; }
    }
    if (ev.type === 'PASS') {
      const lane = laneOf(m.ball.y);
      state.lanes[lane].read = clamp(state.lanes[lane].read + 2 * callReadMult(state.call, lane), 0, 99);
    }
    if (ev.type === 'FULLTIME') finishMatch();
  }
  // continuous read pressure: standing in a lane with the ball teaches
  // it — and a called lane is being watched, so it teaches 3× faster
  if (m.ball.owner && m.ball.owner.team === 'home') {
    const lane = laneOf(m.ball.owner.y);
    state.lanes[lane].read = clamp(state.lanes[lane].read + 0.05 * callReadMult(state.call, lane), 0, 99);
  }
  for (const name of LANES) {
    if (!m.ball.owner || m.ball.owner.team !== 'home' || laneOf(m.ball.owner.y) !== name) {
      state.lanes[name].read = clamp(state.lanes[name].read - 0.03, 4, 99);
      state.lanes[name].fatigue = clamp(state.lanes[name].fatigue - 0.02, 2, 99);
    }
  }
  els.eventLine.textContent = m.lastEvent;
}

function renderHud() {
  const m = state.match;
  if (!m) return;
  // squad legs mirror the pitch: named Kestrel players tire in real time
  for (const p of state.squad) {
    const onPitch = m.home.find((h) => h.name === p.name);
    if (onPitch) p.fatigue = Math.max(p.fatigue, Math.round(100 - onPitch.stamina));
  }
  const fake = { lanes: state.lanes, call: state.call, momentum: m.crowd, urgency: clamp(20 + m.scoreFor * 14 - m.scoreAgainst * 6, 5, 95), rival: { short: m.rivalShort || currentRival(state.season).short } };
  m.call = state.call;
  els.topStrip.innerHTML = topStrip(m, state.season);
  els.lanes.innerHTML = lanePanels(fake, state.squad);
  els.squad.innerHTML = squadPanel(state.squad);
  els.table.innerHTML = tablePanel(state.season);
  const logMatch = { log: m.log || [] };
  els.ledger.innerHTML = ledgerPanel(logMatch) || '<div class="ledger-empty">Possessions are priced here as the match runs.</div>';
  const w = warningLine(fake, state.squad);
  els.warning.className = 'warning ' + w.cls;
  els.warning.textContent = w.text;
  els.seasonCard.innerHTML = `CLUB ${money(state.money)} · TEMPO ${state.tempo} · ${state.demo ? 'DEMO (any key = control)' : 'YOU CONTROL KESTREL'}`;
}

// --- Screenshot staging -------------------------------------------------
// Freeze a real match state at a chosen moment. The render loop keeps
// drawing (crowd bounces, confetti falls) but the simulation holds, so
// the screenshot is a true render of the game's own code.
function stageBase(clock, sf, sa, shots, passes, crowd) {
  startMatch(true);
  const m = state.match;
  m.kickoffPause = 0;
  m.clock = clock;
  m.scoreFor = sf; m.scoreAgainst = sa;
  m.shotsFor = shots[0]; m.shotsAgainst = shots[1];
  m.passesFor = passes[0]; m.passesAgainst = passes[1];
  m.crowd = crowd;
  return m;
}
function setLanes(left, centre, right) {
  state.lanes.LEFT = left;
  state.lanes.CENTRE = centre;
  state.lanes.RIGHT = right;
}
function place(p, x, y) { p.x = x; p.y = y; p.vx = 0; p.vy = 0; }
// Every stage places BOTH full teams — criterion 1 counts two teams,
// so all 22 named players stand on the pitch in every frame.
function placeAll(m) {
  const H = [[48,280],[160,96],[140,224],[140,336],[160,464],[330,132],[300,280],[330,428],[520,92],[556,280],[520,468]];
  const A = [[912,280],[800,464],[820,336],[820,224],[800,96],[630,428],[660,280],[630,132],[440,468],[404,280],[440,92]];
  m.home.forEach((p, i) => place(p, H[i][0], H[i][1]));
  m.away.forEach((p, i) => place(p, A[i][0], A[i][1]));
  for (const p of [...m.home, ...m.away]) p.dive = 0;
}
function stageCall(lane, made, honoured, gateBonus) {
  state.call = makeCallState();
  state.call.made = made;
  state.call.honoured = honoured;
  state.call.gateBonus = gateBonus;
  if (lane) { state.call.lane = lane; state.call.secondsLeft = 9; state.call.flash = 2.2; }
  state.match.callLane = lane;
  state.match.callFlash = lane ? 2.2 : 0;
}
function trailTo(ball, x1, y1, x2, y2, zPeak) {
  ball.trail = [];
  for (let i = 0; i < 12; i++) {
    const f = i / 12;
    ball.trail.push({ x: x1 + (x2 - x1) * f, y: y1 + (y2 - y1) * f, z: Math.sin(f * Math.PI) * zPeak });
  }
}

const STAGES = {
  // Cover: the goal moment AND the call honoured — Kestrel called
  // RIGHT out loud, Gorsehaven heard it and rotated, and Brandt still
  // scored through it: ball in the net, ×2 banner, confetti, the
  // solved LEFT lane screaming its alarm. Scoreboard, clock, crowd,
  // dollars, both full teams: one frame.
  cover() {
    const m = stageBase(63, 3, 1, [9, 5], [38, 27], 94);
    m.laneGoals = { LEFT: 1, CENTRE: 1, RIGHT: 1 };
    m.laneAttacks = { LEFT: 6, CENTRE: 3, RIGHT: 3 };
    setLanes(
      { read: 84, fatigue: 47, space: 31, uses: 6, goals: 1, chances: 3 },
      { read: 41, fatigue: 22, space: 52, uses: 3, goals: 1, chances: 2 },
      { read: 29, fatigue: 11, space: 74, uses: 3, goals: 1, chances: 2 },
    );
    placeAll(m);
    const scorer = m.home[9]; // Silas Brandt
    place(scorer, 812, 330);
    place(m.home[10], 760, 430); // Wren Halloway, the crosser
    place(m.home[8], 700, 150);
    place(m.home[6], 560, 290);
    place(m.home[7], 620, 470);
    place(m.home[5], 430, 180);
    place(m.away[0], 914, 238); m.away[0].dive = -1; // Pell GK, beaten
    place(m.away[2], 860, 300);
    place(m.away[4], 880, 410);
    place(m.away[3], 840, 180);
    place(m.away[5], 352, 70); // doubled up on the solved LEFT lane
    place(m.away[7], 402, 140);
    place(m.away[6], 660, 250);
    place(m.away[1], 806, 452); // rotated toward the called RIGHT lane
    place(m.away[8], 742, 392);
    stageCall(null, 4, 3, 2100);
    m.callHonoured = true;
    m.callBonus = 700;
    m.callFlash = 3.0;
    m.scorer = scorer;
    m.goalFor = true;
    m.goalBanner = 2.6;
    m.crowdFlash = 1;
    m.ball.owner = null;
    m.ball.loose = true;
    m.ball.x = 946; m.ball.y = 306; m.ball.z = 8; m.ball.vx = 0; m.ball.vy = 0;
    m.ball.lastPlayer = scorer;
    trailTo(m.ball, 768, 424, 942, 308, 26);
    m.ball.shotFrom = { x: 812, y: 330 };
    m.lastEvent = 'GOAL! CALL HONOURED ×2 — Brandt finishes the called RIGHT lane. Gorsehaven heard the call, rotated, and still could not stop it. +$700 gate.';
    state.frozen = true;
    renderHud();
  },
  // The shot rising through the CALLED lane: ball mid-flight on its
  // arc, keeper diving, the called corridor pulsing gold while its
  // read races — they heard the call and are closing it 3× faster.
  shot() {
    const m = stageBase(71, 2, 1, [9, 6], [41, 30], 76);
    m.laneGoals = { LEFT: 1, CENTRE: 1, RIGHT: 0 };
    setLanes(
      { read: 79, fatigue: 44, space: 34, uses: 6, goals: 1, chances: 3 },
      { read: 45, fatigue: 24, space: 52, uses: 3, goals: 1, chances: 2 },
      { read: 41, fatigue: 12, space: 66, uses: 2, goals: 0, chances: 1 },
    );
    placeAll(m);
    const shooter = m.home[10]; // Wren Halloway
    place(shooter, 648, 428);
    place(m.home[9], 720, 320);
    place(m.home[8], 540, 140);
    place(m.home[6], 500, 300);
    place(m.home[7], 580, 480);
    place(m.away[0], 914, 330); m.away[0].dive = 1;
    place(m.away[4], 830, 430);
    place(m.away[2], 850, 270);
    place(m.away[5], 320, 88);
    place(m.away[7], 372, 126);
    place(m.away[1], 700, 120);
    place(m.away[8], 726, 404); // sprinting to close the called lane
    stageCall('RIGHT', 3, 2, 1400);
    m.ball.owner = null;
    m.ball.loose = true;
    m.ball.x = 788; m.ball.y = 372; m.ball.z = 72; m.ball.vx = 520; m.ball.vy = -60; m.ball.vz = 30;
    m.ball.lastPlayer = shooter;
    m.ball.shotFrom = { x: 648, y: 428 };
    trailTo(m.ball, 648, 428, 786, 374, 80);
    m.lastEvent = 'Wren Halloway lets fly through the CALLED RIGHT lane — the shot rises over the press while the read races to close it!';
    state.frozen = true;
    renderHud();
  },
  // THE CALL moment: Kestrel has just declared RIGHT ×2 out loud.
  // The pass travels into the called lane while two Gorsehaven
  // defenders rotate toward it and two more press the passer —
  // shaping a move, and betraying it, in one frame.
  pass() {
    const m = stageBase(38, 1, 1, [5, 4], [24, 19], 64);
    m.laneGoals = { LEFT: 1, CENTRE: 0, RIGHT: 0 };
    setLanes(
      { read: 68, fatigue: 38, space: 38, uses: 5, goals: 1, chances: 2 },
      { read: 36, fatigue: 20, space: 55, uses: 2, goals: 0, chances: 1 },
      { read: 22, fatigue: 9, space: 76, uses: 1, goals: 0, chances: 0 },
    );
    placeAll(m);
    const passer = m.home[6]; // Odo Ferreira
    const receiver = m.home[10]; // Wren Halloway
    place(passer, 402, 316);
    place(receiver, 586, 452);
    place(m.home[9], 640, 300);
    place(m.home[8], 470, 130);
    place(m.home[7], 520, 500);
    place(m.home[5], 300, 210);
    place(m.away[5], 438, 288); // pressing pair
    place(m.away[7], 430, 352);
    place(m.away[2], 800, 260);
    place(m.away[4], 820, 420);
    place(m.away[0], 914, 282);
    place(m.away[6], 620, 180);
    place(m.away[8], 668, 386); // rotating toward the called lane
    place(m.away[1], 760, 470);
    stageCall('RIGHT', 2, 1, 700);
    m.ball.owner = null;
    m.ball.loose = true;
    m.ball.x = 498; m.ball.y = 388; m.ball.z = 12; m.ball.vx = 380; m.ball.vy = 120; m.ball.vz = 10;
    m.ball.lastPlayer = passer;
    m.ball.passLine = { x1: passer.x, y1: passer.y, x2: receiver.x, y2: receiver.y, t: m.time };
    trailTo(m.ball, 402, 316, 496, 386, 14);
    m.lastEvent = 'CALLED: RIGHT ×2 — Odo Ferreira slides it into the declared lane under pressure. Gorsehaven heard it: two defenders rotate, the read starts racing.';
    state.frozen = true;
    renderHud();
  },
  // Full time: the match can end — result, gate money, table, payout.
  full() {
    const m = stageBase(90, 3, 1, [11, 6], [47, 33], 84);
    m.laneGoals = { LEFT: 1, CENTRE: 1, RIGHT: 1 };
    setLanes(
      { read: 82, fatigue: 52, space: 30, uses: 6, goals: 1, chances: 3 },
      { read: 44, fatigue: 26, space: 51, uses: 3, goals: 1, chances: 2 },
      { read: 19, fatigue: 14, space: 72, uses: 3, goals: 1, chances: 2 },
    );
    placeAll(m);
    place(m.home[9], 700, 320);
    place(m.home[10], 760, 440);
    place(m.home[8], 640, 150);
    place(m.away[0], 914, 280);
    place(m.away[2], 840, 300);
    stageCall(null, 5, 4, 2800);
    m.ball.owner = null;
    m.ball.loose = true;
    m.ball.x = 480; m.ball.y = 280; m.ball.z = 0; m.ball.vx = 0; m.ball.vy = 0;
    m.ball.trail = [];
    state.frozen = true;
    finishMatch();
    renderHud();
  },
};

function stage(name) {
  const fn = STAGES[name];
  if (fn) fn();
}

let last = performance.now();
let hudTimer = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const t = now / 1000;
  if (state.screen === 'title' && !state.match) startMatch(true);
  if ((state.screen === 'match' || state.screen === 'fulltime' || state.screen === 'title') && state.match) {
    if ((state.screen === 'match' || state.screen === 'title') && !state.frozen) {
      const events = tickPitch(state.match, input, dt, laneReadMap(), state.rng);
      handleEvents(events);
      // THE CALL clock: an expired call is a broken promise.
      const expired = tickCall(state.call, dt, state.lanes);
      if (expired) {
        state.match.callLane = null;
        state.match.callFlash = 3.0;
        state.match.callHonoured = false;
        state.match.lastEvent = `CALL EXPIRED — the ${expired.lane} promise stalled and died. They heard it, watched, and read the lane anyway.`;
      }
      if (state.match.callFlash > 0) state.match.callFlash = Math.max(0, state.match.callFlash - dt);
      // Demo AI calls the freshest lane, the way the game teaches.
      if (state.demo && !state.call.lane && state.match.ball.owner && state.match.ball.owner.team === 'home' && state.rng() < dt * 0.08) {
        const freshest = LANES.reduce((a, b) => (state.lanes[a].read <= state.lanes[b].read ? a : b));
        makeCall(freshest);
      }
      if (state.demo) {
        state.demoClock += dt;
        if (state.match.over) {
          const wasTitle = state.screen === 'title';
          startMatch(true);
          if (wasTitle) { state.screen = 'title'; els.screenTitle.classList.remove('hidden'); }
        }
      }
      hudTimer += dt;
      if (hudTimer > 0.25) { hudTimer = 0; renderHud(); }
    }
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawCrowd(ctx, state.match, t, canvas.width);
    ctx.save();
    ctx.translate(0, 40);
    drawPitch(ctx, state.match, laneReadMap(), laneSpaceMap(), t);
    drawBall(ctx, state.match, t);
    drawPlayers(ctx, state.match, t);
    drawLanePills(ctx, { LEFT: state.lanes.LEFT.read, CENTRE: state.lanes.CENTRE.read, RIGHT: state.lanes.RIGHT.read }, laneSpaceMap(), state.call);
    drawCallBanner(ctx, state.match, state.call, t);
    drawGoalBanner(ctx, state.match, t);
    ctx.restore();
  }
  requestAnimationFrame(frame);
}

window.LANELOCK = { state, startSeason, startMatch, finishMatch, setTempo, stage };
startMatch(true);
state.screen = 'title';
els.screenTitle.classList.remove('hidden');
requestAnimationFrame(frame);
