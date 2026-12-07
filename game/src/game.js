// game.js — LANELOCK main loop: pitch match inside a 12-matchday season.
//
// Screens: TITLE (how to play + season card) → MATCH (real-time pitch,
// keyboard + mouse) → FULL TIME (result, gate money, table) → next
// matchday, until the season ends and the promotion money settles.
// Demo mode (attract) plays itself with the rotation AI so the game is
// alive on the title screen and in screenshots; any key takes control.

import { LANES, makeLaneState, applyAttack, clamp } from './lane-read-model.js';
import { makeSquad, recoverWeek } from './squad-fatigue.js';
import { makePitchMatch, tickPitch, laneOf } from './pitch-engine.js';
import { drawPitch, drawPlayers, drawBall, drawCrowd } from './pitch-renderer.js';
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
  rng: makeRng(20261207),
  tempo: 'BALANCED',
  money: 4200,
  demo: true,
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
});
addEventListener('keyup', (e) => { const k = KEYMAP[e.code]; if (k) input[k] = false; });
canvas.addEventListener('mousedown', (e) => {
  if (state.screen === 'match' && state.demo) { takeControl(); return; }
  if (state.screen === 'match') input.pass = true;
});
canvas.addEventListener('mouseup', () => { input.pass = false; });
canvas.addEventListener('dblclick', () => { input.shoot = true; setTimeout(() => { input.shoot = false; }, 120); });

function setTempo(t) {
  state.tempo = t;
  document.querySelectorAll('[data-tempo]').forEach((b) => b.classList.toggle('on', b.dataset.tempo === t));
}
document.querySelectorAll('[data-tempo]').forEach((b) => b.addEventListener('click', () => setTempo(b.dataset.tempo)));
document.getElementById('startBtn').addEventListener('click', startSeason);
document.getElementById('nextBtn').addEventListener('click', nextMatchday);
document.getElementById('againBtn').addEventListener('click', () => location.reload());

function startSeason() {
  state.season = makeSeason();
  state.squad = makeSquad();
  state.money = 4200;
  startMatch(false);
}

function takeControl() {
  state.demo = false;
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
  startMatch(false);
}

function finishMatch() {
  const m = state.match;
  const rival = currentRival(state.season);
  const diff = m.scoreFor - m.scoreAgainst;
  const bonus = diff > 0 ? 1800 + diff * 350 : diff === 0 ? 620 : -480;
  const gate = 2600 + m.crowd * 18 + m.shotsFor * 40 + bonus;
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
    <p>${pos <= 2 ? 'Promoted — because you kept abandoning the lane that was working before it stopped working.' : 'The read won this year. Rotate earlier, press in bursts, and protect Maro Venn\u2019s legs.'}</p>`;
  els.screenFull.classList.add('hidden');
  document.getElementById('screenEnd').classList.remove('hidden');
  state.screen = 'seasonend';
}

function laneReadMap() {
  return { LEFT: state.lanes.LEFT.read, CENTRE: state.lanes.CENTRE.read, RIGHT: state.lanes.RIGHT.read };
}

function handleEvents(events) {
  const m = state.match;
  for (const ev of events) {
    if (ev.type === 'SHOT' || ev.type === 'GOAL' && ev.team === 'home') {
      const lane = ev.lane || laneOf(m.ball.y);
      applyAttack(state.lanes, lane, state.tempo, state.rng);
      state.lanes[lane].uses += 0;
    }
    if (ev.type === 'PASS') {
      const lane = laneOf(m.ball.y);
      state.lanes[lane].read = clamp(state.lanes[lane].read + 2, 0, 99);
    }
    if (ev.type === 'FULLTIME') finishMatch();
  }
  // continuous read pressure: standing in a lane with the ball teaches it
  if (m.ball.owner && m.ball.owner.team === 'home') {
    const lane = laneOf(m.ball.owner.y);
    state.lanes[lane].read = clamp(state.lanes[lane].read + 0.05, 0, 99);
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
  const fake = { lanes: state.lanes, momentum: m.crowd, urgency: clamp(20 + m.scoreFor * 14 - m.scoreAgainst * 6, 5, 95), rival: { short: currentRival(state.season).short } };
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

let last = performance.now();
let hudTimer = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const t = now / 1000;
  if (state.screen === 'title' && !state.match) startMatch(true);
  if (state.screen === 'match' && state.match) {
    const events = tickPitch(state.match, input, dt, laneReadMap(), state.rng);
    handleEvents(events);
    if (state.demo) {
      state.demoClock += dt;
      if (state.match.over) { startMatch(true); }
    }
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawCrowd(ctx, state.match, t, canvas.width);
    ctx.save();
    ctx.translate(0, 36);
    drawPitch(ctx, state.match, laneReadMap(), t);
    drawPlayers(ctx, state.match, t);
    drawBall(ctx, state.match);
    ctx.restore();
    hudTimer += dt;
    if (hudTimer > 0.25) { hudTimer = 0; renderHud(); }
  }
  requestAnimationFrame(frame);
}

window.LANELOCK = { state, startSeason, startMatch, finishMatch, setTempo };
startMatch(true);
state.screen = 'title';
els.screenTitle.classList.remove('hidden');
requestAnimationFrame(frame);
