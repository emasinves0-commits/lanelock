// LANELOCK — a season of flanks that learn.
// One mechanic: every attack down a lane raises that lane's READ.
// Momentum and the read grow from the same raid, so the hot lane
// strangles itself. Rotate before the profit rots.

'use strict';

// ---------- helpers ----------
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const rnd = (v) => Math.round(v);
const money = (v) => '$' + rnd(v).toLocaleString('en-US');
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

// ---------- world ----------
const MY_CLUB = { name: 'Harrier Town', code: 'HAR', color: '#2dd4bf' };

const RIVALS = [
  { name: 'Thornwick',  code: 'THO', color: '#f87171', strength: 76, learn: 1.00, cool: 4, shape: [0, 18, 0],  note: 'a wall down the middle' },
  { name: 'Port Sable', code: 'POR', color: '#fb923c', strength: 74, learn: 1.35, cool: 4, shape: [6, 0, 6],   note: 'learns flanks frighteningly fast' },
  { name: 'Ironfield',  code: 'IRO', color: '#e879f9', strength: 79, learn: 1.10, cool: 4, shape: [4, 6, 4],   note: 'presses until your legs file a complaint' },
  { name: 'Castle Row', code: 'CAS', color: '#facc15', strength: 77, learn: 1.05, cool: 2, shape: [3, 3, 3],   note: 'never forgets a corridor' },
];

// 18 named players. lane: 0 left, 1 centre, 2 right.
const SQUAD_SEED = [
  { name: 'Tomas Vale',      pos: 'GK', skill: 74, lane: 1, x: 0.04, y: 0.50 },
  { name: 'Rurik Fenn',      pos: 'LB', skill: 73, lane: 0, x: 0.18, y: 0.18 },
  { name: 'Dain Kessler',    pos: 'CB', skill: 76, lane: 1, x: 0.16, y: 0.42 },
  { name: 'Otto Lindqvist',  pos: 'CB', skill: 75, lane: 1, x: 0.16, y: 0.58 },
  { name: 'Sef Armitage',    pos: 'RB', skill: 74, lane: 2, x: 0.18, y: 0.82 },
  { name: 'Joss Marek',      pos: 'LM', skill: 78, lane: 0, x: 0.42, y: 0.16 },
  { name: 'Petr Halden',     pos: 'CM', skill: 79, lane: 1, x: 0.40, y: 0.44 },
  { name: 'Nilo Varga',      pos: 'CM', skill: 77, lane: 1, x: 0.40, y: 0.56 },
  { name: 'Cato Merrick',    pos: 'RM', skill: 78, lane: 2, x: 0.42, y: 0.84 },
  { name: 'Elio Marchetti',  pos: 'LW', skill: 81, lane: 0, x: 0.66, y: 0.14 },
  { name: 'Hugo Sarr',       pos: 'ST', skill: 85, lane: 1, x: 0.68, y: 0.50 },
  { name: 'Tomasz Reval',    pos: 'RW', skill: 83, lane: 2, x: 0.66, y: 0.86 },
  { name: 'Joris Pahl',      pos: 'CB', skill: 72, lane: 1, x: 0.16, y: 0.50 },
  { name: 'Anouk Verhoeven', pos: 'CM', skill: 76, lane: 1, x: 0.52, y: 0.50 },
  { name: 'Felix Aldan',     pos: 'ST', skill: 80, lane: 1, x: 0.62, y: 0.38 },
  { name: 'Nils Aker',       pos: 'GK', skill: 70, lane: 1, x: 0.04, y: 0.50 },
  { name: 'Emre Yilmaz',     pos: 'LB', skill: 71, lane: 0, x: 0.24, y: 0.24 },
  { name: 'Santi Oro',       pos: 'RM', skill: 79, lane: 2, x: 0.52, y: 0.78 },
];

const LANE_NAMES = ['LEFT', 'CENTRE', 'RIGHT'];
const TEMPOS = [
  { id: 1, label: 'PATIENT',  learn: 6,  coolBonus: 3, drain: 2.2, momGain: 2, blurb: 'cools the read' },
  { id: 2, label: 'BALANCED', learn: 9,  coolBonus: 0, drain: 3.4, momGain: 4, blurb: 'the honest middle' },
  { id: 3, label: 'PRESS',    learn: 13, coolBonus: -2, drain: 5.2, momGain: 7, blurb: 'teaches faster, pays in heat' },
];

// fixtures: 12 matchdays, each rival three times
const FIXTURES = [0, 1, 2, 3, 1, 0, 3, 2, 2, 3, 0, 1];

// ---------- state ----------
const S = {
  balance: 4200,
  matchday: 1,
  table: [],            // {code,name,p,w,d,l,gf,ga,pts}
  squad: [],            // live players with legs/goals/injury
  control: false,       // false = demo AI drives
  tempo: 2,
  match: null,
  keys: {},
  banner: '',
  commentary: 'Demo running — press any key or click a lane to take control.',
  seasonOver: false,
};

function freshSquad() {
  return SQUAD_SEED.map((p) => ({ ...p, legs: 92 - Math.floor(Math.random() * 10), goals: 0, out: 0 }));
}

function freshTable() {
  const rows = [{ code: MY_CLUB.code, name: MY_CLUB.name, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 }];
  for (const r of RIVALS) rows.push({ code: r.code, name: r.name, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 });
  return rows;
}

// ---------- lane model ----------
function lanePlayers(lane) {
  return S.squad.filter((p) => p.lane === lane && p.out === 0);
}
function laneSkill(lane) {
  const ps = lanePlayers(lane);
  if (!ps.length) return 60;
  return ps.reduce((a, p) => a + p.skill, 0) / ps.length;
}
function laneLegs(lane) {
  const ps = lanePlayers(lane);
  if (!ps.length) return 40;
  return ps.reduce((a, p) => a + p.legs, 0) / ps.length;
}
function laneSpace(lane) {
  const m = S.match;
  return clamp(100 - m.read[lane] * 0.72 - m.rival.shape[lane], 4, 96);
}
// PROFIT = SPACE*.5 + SKILL*.3 + LEGS*.2 + MOMENTUM*.15 - READ*.35
function laneProfit(lane) {
  const m = S.match;
  const raw = laneSpace(lane) * 0.5 + laneSkill(lane) * 0.3 + laneLegs(lane) * 0.2
    + m.momentum * 0.15 - m.read[lane] * 0.35;
  return clamp(rnd(raw), 3, 92);
}
function gateAtRisk() {
  const m = S.match;
  let risk = 0;
  for (let l = 0; l < 3; l++) if (m.read[l] >= 75) risk += (m.read[l] - 74) * 18;
  return rnd(risk);
}

// ---------- match setup ----------
function startMatch() {
  const rival = RIVALS[FIXTURES[S.matchday - 1]];
  S.match = {
    rival,
    minute: 0,
    scoreMe: 0,
    scoreOpp: 0,
    momentum: 34,
    urgency: 20,
    crowd: 3900 + Math.floor(Math.random() * 300),
    shotsMe: 0,
    shotsOpp: 0,
    passesMe: 0,
    passesOpp: 0,
    read: [12 + rival.shape[0], 18 + rival.shape[1], 12 + rival.shape[2]],
    used: [0, 0, 0],
    chances: [0, 0, 0],
    laneGoals: [0, 0, 0],
    phase: 'build',          // build -> attack -> shot -> defend -> build
    phaseT: 0,
    attackLane: 1,
    ball: { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, flying: false, shot: false },
    carrier: 6,              // index into pitch players (mine)
    shotPower: 0,
    charging: false,
    over: false,
    fulltimeShown: false,
  };
  buildPitchPlayers();
  say(`Matchday ${S.matchday} of 12 — ${rival.name}, ${rival.note}. Rotate the lanes.`);
}

function buildPitchPlayers() {
  const m = S.match;
  m.mine = S.squad.slice(0, 11).map((p, i) => ({
    ref: p, x: p.x, y: p.y, hx: p.x, hy: p.y, team: 'me', idx: i,
  }));
  m.opp = [];
  const shape = [
    [0.96, 0.50], [0.82, 0.18], [0.84, 0.42], [0.84, 0.58], [0.82, 0.82],
    [0.62, 0.20], [0.60, 0.44], [0.60, 0.56], [0.62, 0.80], [0.40, 0.38], [0.38, 0.62],
  ];
  shape.forEach(([x, y], i) => m.opp.push({ x, y, hx: x, hy: y, team: 'opp', idx: i }));
}

// ---------- commentary ----------
function say(text) {
  S.commentary = text;
  const el = document.getElementById('commentary');
  if (el) el.textContent = text;
}

// ---------- core resolution ----------
function resolveAttack(lane) {
  const m = S.match;
  const tempo = TEMPOS[S.tempo - 1];
  const profit = laneProfit(lane);
  m.used[lane]++;
  m.passesMe += 3 + Math.floor(Math.random() * 5);

  // the twist: the raid teaches them, the idle lanes cool
  m.read[lane] = clamp(m.read[lane] + tempo.learn * m.rival.learn, 0, 97);
  for (let l = 0; l < 3; l++) {
    if (l !== lane) m.read[l] = clamp(m.read[l] - (m.rival.cool + tempo.coolBonus), 2, 97);
  }
  // legs pay for the raid
  for (const p of lanePlayers(lane)) p.legs = clamp(p.legs - tempo.drain * (0.7 + Math.random() * 0.6), 5, 100);
  m.momentum = clamp(m.momentum + tempo.momGain, 0, 100);

  const shooter = pick(lanePlayers(lane).filter((p) => ['LW', 'ST', 'RW', 'LM', 'RM', 'CM'].includes(p.pos))) || pick(lanePlayers(lane));
  const roll = Math.random() * 100;

  if (roll < profit) {
    m.chances[lane]++;
    m.shotsMe++;
    const goalChance = profit * 0.42 + (shooter.skill - 75) * 0.5;
    if (Math.random() * 100 < goalChance) {
      m.scoreMe++;
      m.laneGoals[lane]++;
      shooter.goals++;
      m.momentum = clamp(m.momentum + 9, 0, 100);
      m.crowd += 140;
      say(`GOAL — ${shooter.name} finishes the ${LANE_NAMES[lane].toLowerCase()} raid. ${m.rival.name} now read that lane at ${rnd(m.read[lane])}%.`);
      flashGoal('me');
    } else if (Math.random() < 0.55) {
      say(`${shooter.name} shoots — the ${m.rival.code} keeper smothers it. Save!`);
    } else {
      say(`${shooter.name} drags it wide. The ${LANE_NAMES[lane].toLowerCase()} lane cools only if you leave it.`);
    }
  } else {
    m.momentum = clamp(m.momentum - 3, 0, 100);
    say(`${m.rival.name} step into the ${LANE_NAMES[lane].toLowerCase()} lane — read at ${rnd(m.read[lane])}%. Attack dies.`);
  }

  // overload counterattack: a read lane bites back
  if (m.read[lane] >= 75 && Math.random() < 0.24) {
    m.shotsOpp++;
    if (Math.random() * 100 < m.rival.strength * 0.34) {
      m.scoreOpp++;
      m.momentum = clamp(m.momentum - 8, 0, 100);
      say(`COUNTER — they spring the trap on your ${LANE_NAMES[lane].toLowerCase()} overload and score. The read collected its tax.`);
      flashGoal('opp');
    } else {
      say(`Counterattack off the ${LANE_NAMES[lane].toLowerCase()} overload — your keeper holds. Barely.`);
    }
  }
}

function resolveDefence() {
  const m = S.match;
  m.passesOpp += 3 + Math.floor(Math.random() * 5);
  // they hunt your tiredest flank
  let lane = 0;
  for (let l = 1; l < 3; l++) if (laneLegs(l) < laneLegs(lane)) lane = l;
  const danger = m.rival.strength * 0.5 + (100 - laneLegs(lane)) * 0.22 - m.momentum * 0.1;
  if (Math.random() * 100 < danger) {
    m.shotsOpp++;
    if (Math.random() * 100 < 30) {
      m.scoreOpp++;
      m.momentum = clamp(m.momentum - 7, 0, 100);
      say(`${m.rival.name} score down your tired ${LANE_NAMES[lane].toLowerCase()} side. Legs are a defensive stat too.`);
      flashGoal('opp');
    } else {
      say(`${m.rival.name} work a shot down the ${LANE_NAMES[lane].toLowerCase()} — saved.`);
    }
  } else {
    say(`You squeeze them out. ${m.rival.name} recycle it backwards.`);
  }
}

// ---------- match clock ----------
function advanceClock(minutes) {
  const m = S.match;
  m.minute = clamp(m.minute + minutes, 0, 90);
  m.urgency = clamp(20 + m.minute * 0.55 + (m.scoreOpp - m.scoreMe) * 9, 5, 99);
  if (m.minute >= 90 && !m.over) fullTime();
}

function fullTime() {
  const m = S.match;
  m.over = true;
  const me = S.table[0];
  const opp = S.table.find((t) => t.code === m.rival.code);
  me.p++; opp.p++;
  me.gf += m.scoreMe; me.ga += m.scoreOpp;
  opp.gf += m.scoreOpp; opp.ga += m.scoreMe;
  let bonus = 0;
  if (m.scoreMe > m.scoreOpp) { me.w++; me.pts += 3; opp.l++; bonus = 900; }
  else if (m.scoreMe < m.scoreOpp) { me.l++; opp.w++; opp.pts += 3; }
  else { me.d++; opp.d++; me.pts++; opp.pts++; bonus = 300; }

  // the other fixture sims itself
  const others = RIVALS.filter((r) => r.code !== m.rival.code);
  const a = S.table.find((t) => t.code === others[0].code);
  const b = S.table.find((t) => t.code === others[1].code);
  const ga = Math.floor(Math.random() * 3), gb = Math.floor(Math.random() * 3);
  a.p++; b.p++; a.gf += ga; a.ga += gb; b.gf += gb; b.ga += ga;
  if (ga > gb) { a.w++; a.pts += 3; b.l++; } else if (gb > ga) { b.w++; b.pts += 3; a.l++; } else { a.d++; b.d++; a.pts++; b.pts++; }

  const gate = rnd(m.crowd * 0.82) - gateAtRisk();
  S.balance += gate + bonus;

  // legs carry across weeks; a flogged flank snaps
  let injuryNote = '';
  for (const p of S.squad) {
    if (p.out > 0) { p.out--; p.legs = clamp(p.legs + 22, 0, 100); continue; }
    p.legs = clamp(p.legs + 14, 0, 100);
    if (p.legs < 38 && Math.random() < 0.4) {
      p.out = 2;
      injuryNote = ` ${p.name}'s hamstring goes — out 2 matchdays. Milk a lane, pay in muscle.`;
    }
  }
  sortTable();
  const pos = S.table.findIndex((t) => t.code === MY_CLUB.code) + 1;
  say(`FULL TIME ${MY_CLUB.code} ${m.scoreMe}—${m.scoreOpp} ${m.rival.code}. Gate ${money(gate)}${bonus ? ` + ${money(bonus)} bonus` : ''}. You sit ${ordinal(pos)}.${injuryNote}`);
  m.fulltimeShown = true;

  if (S.matchday >= 12) {
    S.seasonOver = true;
    let prize = 0;
    if (pos === 1) prize = 6000; else if (pos === 2) prize = 2500; else if (pos === 5) prize = -2400;
    S.balance += prize;
    say(`SEASON OVER — ${ordinal(pos)} of 5. ${prize > 0 ? `Promotion pays ${money(prize)}.` : prize < 0 ? `Relegation fines you ${money(-prize)}.` : 'Mid-table. The lanes remember everything.'} Final balance ${money(S.balance)}.`);
  }
}

function ordinal(n) { return ['1st', '2nd', '3rd', '4th', '5th'][n - 1] || n + 'th'; }
function sortTable() {
  S.table.sort((x, y) => y.pts - x.pts || (y.gf - y.ga) - (x.gf - x.ga) || y.gf - x.gf);
}

// ---------- pitch animation ----------
let goalFlash = 0;
let goalSide = 'me';
function flashGoal(side) { goalFlash = 1; goalSide = side; }

function demoPickLane() {
  // the demo rotates the way the game teaches: best profit, flee overloads
  let best = 0;
  for (let l = 1; l < 3; l++) if (laneProfit(l) > laneProfit(best)) best = l;
  if (S.match.read[best] >= 75) {
    let alt = 0;
    for (let l = 1; l < 3; l++) if (l !== best && laneProfit(l) > laneProfit(alt)) alt = l;
    return alt;
  }
  return best;
}

function tick(dt) {
  const m = S.match;
  if (!m || m.over) return;
  m.phaseT += dt;

  // player movement: drift to homes, carrier drives the attack lane
  const laneY = [0.18, 0.5, 0.82][m.attackLane];
  for (const p of m.mine) {
    let tx = p.hx, ty = p.hy;
    if (m.phase === 'attack') { tx = clamp(p.hx + 0.16, 0, 0.94); ty = p.hy + (laneY - p.hy) * 0.35; }
    if (m.phase === 'defend') { tx = clamp(p.hx - 0.06, 0.03, 1); }
    p.x += (tx - p.x) * dt * 1.6;
    p.y += (ty - p.y) * dt * 1.6;
  }
  for (const p of m.opp) {
    let tx = p.hx, ty = p.hy;
    // defenders slide toward the lane they read best
    const readLane = m.read.indexOf(Math.max(...m.read));
    const readY = [0.18, 0.5, 0.82][readLane];
    ty = p.hy + (readY - p.hy) * (m.read[readLane] / 100) * 0.45;
    if (m.phase === 'defend') tx = clamp(p.hx - 0.18, 0.06, 1);
    p.x += (tx - p.x) * dt * 1.4;
    p.y += (ty - p.y) * dt * 1.4;
  }

  const carrier = m.mine[m.carrier];
  if (S.control && m.phase === 'attack') {
    const speed = (S.keys['shift'] ? 0.42 : 0.24) * dt;
    if (S.keys['a'] || S.keys['arrowleft']) carrier.x -= speed;
    if (S.keys['d'] || S.keys['arrowright']) carrier.x += speed;
    if (S.keys['w'] || S.keys['arrowup']) carrier.y -= speed;
    if (S.keys['s'] || S.keys['arrowdown']) carrier.y += speed;
    carrier.x = clamp(carrier.x, 0.03, 0.97);
    carrier.y = clamp(carrier.y, 0.04, 0.96);
    if (S.keys['shift']) carrier.ref.legs = clamp(carrier.ref.legs - dt * 1.1, 5, 100);
    if (S.keys[' '] && !m.charging) { m.charging = true; m.shotPower = 0; }
    if (m.charging) m.shotPower = clamp(m.shotPower + dt * 90, 0, 100);
  } else if (m.phase === 'attack') {
    // demo carrier drives the lane, shoots in range
    carrier.x += dt * 0.16;
    carrier.y += (laneY - carrier.y) * dt * 2;
    if (carrier.x > 0.78 && !m.ball.flying) shootBall();
  }

  if (!m.ball.flying) {
    m.ball.x = carrier.x + 0.012;
    m.ball.y = carrier.y + 0.012;
  } else {
    m.ball.x += (m.ball.tx - m.ball.x) * dt * 7;
    m.ball.y += (m.ball.ty - m.ball.y) * dt * 7;
    if (Math.abs(m.ball.x - m.ball.tx) < 0.01 && Math.abs(m.ball.y - m.ball.ty) < 0.01) {
      m.ball.flying = false;
      if (m.ball.shot) { m.ball.shot = false; endAttack(); }
    }
  }

  // phase machine: a possession every few seconds
  if (m.phase === 'build' && m.phaseT > 1.6) {
    m.phase = 'attack'; m.phaseT = 0;
    m.attackLane = S.control ? m.attackLane : demoPickLane();
    m.carrier = 6;
    const c = m.mine[m.carrier];
    c.x = 0.45; c.y = laneY;
  } else if (m.phase === 'attack' && m.phaseT > 7) {
    endAttack();
  } else if (m.phase === 'defend' && m.phaseT > 3.2) {
    resolveDefence();
    advanceClock(3 + Math.random() * 2);
    m.phase = 'build'; m.phaseT = 0;
    buildPitchPlayers();
  }
  goalFlash = Math.max(0, goalFlash - dt * 0.7);
}

function shootBall() {
  const m = S.match;
  const over = m.charging && m.shotPower > 88;
  m.ball.flying = true;
  m.ball.shot = true;
  m.ball.tx = 0.985;
  m.ball.ty = over ? 0.12 : 0.42 + Math.random() * 0.16;
  m.charging = false;
  m.shotPower = 0;
}

function endAttack() {
  const m = S.match;
  if (m.phase !== 'attack') return;
  resolveAttack(m.attackLane);
  advanceClock(3 + Math.random() * 2);
  m.phase = 'defend';
  m.phaseT = 0;
}

// ---------- rendering ----------
const canvas = document.getElementById('pitch');
const ctx = canvas.getContext('2d');

function draw() {
  const m = S.match;
  if (!m) return;
  const W = canvas.width, H = canvas.height;
  // grass stripes
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = i % 2 ? '#2f7d3a' : '#359144';
    ctx.fillRect((W / 12) * i, 0, W / 12, H);
  }
  // lane read shading (rounded labels, kept inside the pitch)
  for (let l = 0; l < 3; l++) {
    const y0 = (H / 3) * l;
    const heat = m.read[l] / 100;
    ctx.fillStyle = `rgba(239,68,68,${(heat * 0.28).toFixed(2)})`;
    ctx.fillRect(W * 0.55, y0, W * 0.45, H / 3);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText(`${LANE_NAMES[l]} READ ${rnd(m.read[l])}%`, W * 0.57, y0 + 32);
  }
  // lines
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2;
  ctx.strokeRect(14, 14, W - 28, H - 28);
  ctx.beginPath(); ctx.moveTo(W / 2, 14); ctx.lineTo(W / 2, H - 14); ctx.stroke();
  ctx.beginPath(); ctx.arc(W / 2, H / 2, 52, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeRect(14, H * 0.28, W * 0.13, H * 0.44);
  ctx.strokeRect(W - 14 - W * 0.13, H * 0.28, W * 0.13, H * 0.44);
  ctx.strokeRect(14, H * 0.4, W * 0.05, H * 0.2);
  ctx.strokeRect(W - 14 - W * 0.05, H * 0.4, W * 0.05, H * 0.2);

  // players
  const drawPlayer = (p, color, ring) => {
    const x = p.x * W, y = p.y * H;
    ctx.beginPath();
    ctx.arc(x, y, 10, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = ring ? 3 : 1.5;
    ctx.strokeStyle = ring ? '#fde047' : 'rgba(255,255,255,0.9)';
    ctx.stroke();
    ctx.fillStyle = '#0b1220';
    ctx.font = 'bold 9px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(p.idx + 1), x, y + 3);
    ctx.textAlign = 'left';
  };
  for (const p of m.opp) drawPlayer(p, m.rival.color, false);
  m.mine.forEach((p, i) => drawPlayer(p, MY_CLUB.color, i === m.carrier && m.phase === 'attack'));

  // ball
  ctx.beginPath();
  ctx.arc(m.ball.x * W, m.ball.y * H, 5, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#0b1220';
  ctx.stroke();

  // shot power meter
  if (m.charging) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(W * 0.4, H - 30, W * 0.2, 10);
    ctx.fillStyle = m.shotPower > 88 ? '#ef4444' : '#facc15';
    ctx.fillRect(W * 0.4, H - 30, (W * 0.2 * m.shotPower) / 100, 10);
  }

  // goal flash
  if (goalFlash > 0) {
    ctx.fillStyle = goalSide === 'me' ? `rgba(45,212,191,${(goalFlash * 0.25).toFixed(2)})` : `rgba(239,68,68,${(goalFlash * 0.25).toFixed(2)})`;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(goalSide === 'me' ? 'GOAL!' : 'CONCEDED', W / 2, H / 2);
    ctx.textAlign = 'left';
  }
}

// ---------- HUD ----------
function bar(pct, color) {
  return `<span class="bar"><span class="fill" style="width:${clamp(rnd(pct), 0, 100)}%;background:${color}"></span></span>`;
}

function renderHUD() {
  const m = S.match;
  if (!m) return;
  document.getElementById('club-line').textContent =
    `CLUB ${money(S.balance)} · TEMPO ${TEMPOS[S.tempo - 1].label} · ${S.control ? 'YOU HAVE CONTROL' : 'DEMO (any key = control)'}`;
  document.getElementById('score-line').textContent =
    `${MY_CLUB.code} ${m.scoreMe} — ${m.scoreOpp} ${m.rival.code}`;
  document.getElementById('clock-line').textContent = `${rnd(m.minute)}' / 90'`;
  document.getElementById('momentum-val').textContent = `${rnd(m.momentum)}%`;
  document.getElementById('momentum-bar').style.width = `${rnd(m.momentum)}%`;
  document.getElementById('urgency-val').textContent = `${rnd(m.urgency)}%`;
  document.getElementById('urgency-bar').style.width = `${rnd(m.urgency)}%`;
  document.getElementById('crowd-line').textContent =
    `CROWD ${m.crowd.toLocaleString('en-US')} · GATE ${money(m.crowd * 0.82 - gateAtRisk())}`;
  document.getElementById('shots-line').textContent =
    `SHOTS ${m.shotsMe}-${m.shotsOpp} · PASSES ${m.passesMe}-${m.passesOpp} · LANE GOALS L${m.laneGoals[0]} C${m.laneGoals[1]} R${m.laneGoals[2]}`;

  // lane cards
  const lanesEl = document.getElementById('lanes');
  lanesEl.innerHTML = [0, 1, 2].map((l) => `
    <div class="lane-card ${m.read[l] >= 75 ? 'danger' : ''} ${m.attackLane === l && m.phase === 'attack' ? 'active' : ''}">
      <div class="lane-head"><span>${LANE_NAMES[l]}</span><span class="profit">PROFIT ${laneProfit(l)}%</span></div>
      <div class="lane-row"><span>READ</span>${bar(m.read[l], '#f87171')}<span>${rnd(m.read[l])}%</span></div>
      <div class="lane-row"><span>SPACE</span>${bar(laneSpace(l), '#facc15')}<span>${rnd(laneSpace(l))}%</span></div>
      <div class="lane-row"><span>LEGS</span>${bar(laneLegs(l), '#2dd4bf')}<span>${rnd(laneLegs(l))}%</span></div>
      <div class="lane-meta">SKILL ${rnd(laneSkill(l))} · USED ${m.used[l]}× · CH ${m.chances[l]} · G ${m.laneGoals[l]}</div>
      <button class="attack-btn" data-lane="${l}">ATTACK ${LANE_NAMES[l]}</button>
    </div>`).join('');
  lanesEl.querySelectorAll('.attack-btn').forEach((b) => {
    b.addEventListener('click', () => {
      takeControl();
      S.match.attackLane = Number(b.dataset.lane);
      if (S.match.phase === 'build') { S.match.phase = 'attack'; S.match.phaseT = 0; }
      say(`You call the ${LANE_NAMES[S.match.attackLane].toLowerCase()} lane. Profit ${laneProfit(S.match.attackLane)}%, read ${rnd(S.match.read[S.match.attackLane])}%.`);
    });
  });

  // squad: tiredest first, all 18
  const squadEl = document.getElementById('squad');
  const sorted = [...S.squad].sort((a, b) => a.legs - b.legs);
  squadEl.innerHTML = sorted.map((p) => `
    <div class="squad-row ${p.out > 0 ? 'out' : ''}">
      <span class="squad-name">${p.name}${p.out > 0 ? ` (out ${p.out})` : ''}</span>
      <span>${p.pos} ${p.skill}</span>${bar(p.legs, p.legs < 45 ? '#f87171' : '#2dd4bf')}<span>${rnd(p.legs)}%</span><span>G${p.goals}</span>
    </div>`).join('');

  // table
  const pos = S.table.findIndex((t) => t.code === MY_CLUB.code) + 1;
  document.getElementById('table-head').textContent =
    `MATCHDAY ${S.matchday}/12 · ${ordinal(pos).toUpperCase()} · PROMOTION LINE PAYS $6,000`;
  document.getElementById('table').innerHTML = S.table.map((t, i) => `
    <div class="table-row ${t.code === MY_CLUB.code ? 'mine' : ''} ${i < 2 ? 'promo' : ''} ${i === 4 ? 'releg' : ''}">
      <span>${i + 1}. ${t.code} ${t.name}</span>
      <span>P${t.p} W${t.w} D${t.d} L${t.l} ${t.gf}:${t.ga} · ${t.pts} PTS</span>
    </div>`).join('');

  // banner
  const bannerEl = document.getElementById('banner');
  const worst = m.read.indexOf(Math.max(...m.read));
  if (m.read[worst] >= 75) {
    bannerEl.className = 'banner danger';
    bannerEl.textContent = `⚠ ${LANE_NAMES[worst]} OVERLOAD ${rnd(m.read[worst])}% — ${m.rival.code} HAVE READ IT. SWITCH LANES OR LOSE ${money(gateAtRisk())} GATE`;
  } else if (m.over) {
    bannerEl.className = 'banner ok';
    bannerEl.textContent = S.seasonOver ? 'SEASON COMPLETE — RESTART FOR A NEW CAMPAIGN' : `FULL TIME — PRESS NEXT MATCHDAY (MATCHDAY ${S.matchday + 1} OF 12)`;
  } else {
    bannerEl.className = 'banner ok';
    bannerEl.textContent = `ROTATE LANES: EVERY RAID TEACHES ${m.rival.code} THAT CORRIDOR. UNUSED LANES COOL −${m.rival.cool + TEMPOS[S.tempo - 1].coolBonus}% READ PER POSSESSION`;
  }

  // tempo buttons
  document.querySelectorAll('.tempo-btn').forEach((b) => {
    b.classList.toggle('selected', Number(b.dataset.tempo) === S.tempo);
  });
  document.getElementById('next-btn').style.display = m.over && !S.seasonOver ? 'inline-block' : 'none';
  document.getElementById('restart-btn').style.display = S.seasonOver ? 'inline-block' : 'none';
}

// ---------- input ----------
function takeControl() {
  if (!S.control) {
    S.control = true;
    document.getElementById('title-card').style.display = 'none';
    say('You have control. WASD move, X pass, SPACE shoot (release before the red), SHIFT sprint, C switch defender, 1-2-3 tempo.');
  }
}

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  S.keys[k] = true;
  if (k === 'shift') S.keys['shift'] = true;
  takeControl();
  const m = S.match;
  if (!m) return;
  if (k === '1' || k === '2' || k === '3') {
    S.tempo = Number(k);
    say(`Tempo ${TEMPOS[S.tempo - 1].label} — ${TEMPOS[S.tempo - 1].blurb}.`);
  }
  if (k === 'x' && m.phase === 'attack' && !m.ball.flying) {
    // pass to the nearest teammate ahead in the attack lane
    const carrier = m.mine[m.carrier];
    let best = -1, bestD = 1e9;
    m.mine.forEach((p, i) => {
      if (i === m.carrier) return;
      const d = Math.hypot(p.x - carrier.x, p.y - carrier.y);
      if (p.x >= carrier.x - 0.05 && d < bestD) { bestD = d; best = i; }
    });
    if (best >= 0) {
      m.ball.flying = true;
      m.ball.tx = m.mine[best].x; m.ball.ty = m.mine[best].y;
      m.carrier = best;
      m.passesMe++;
    }
  }
  if (k === 'c' && m.phase === 'defend') {
    say('You switch to the nearest defender and step into the passing lane.');
    m.momentum = clamp(m.momentum + 1, 0, 100);
  }
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
});

window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  S.keys[k] = false;
  if (k === 'shift') S.keys['shift'] = false;
  const m = S.match;
  if (k === ' ' && m && m.charging && m.phase === 'attack') shootBall();
});

canvas.addEventListener('click', (e) => {
  takeControl();
  const m = S.match;
  if (!m || m.over) return;
  const rect = canvas.getBoundingClientRect();
  const y = (e.clientY - rect.top) / rect.height;
  m.attackLane = y < 1 / 3 ? 0 : y < 2 / 3 ? 1 : 2;
  if (m.phase === 'build') { m.phase = 'attack'; m.phaseT = 0; }
  say(`You point them ${LANE_NAMES[m.attackLane].toLowerCase()}. Profit ${laneProfit(m.attackLane)}%.`);
});

document.querySelectorAll('.tempo-btn').forEach((b) => {
  b.addEventListener('click', () => {
    takeControl();
    S.tempo = Number(b.dataset.tempo);
    say(`Tempo ${TEMPOS[S.tempo - 1].label} — ${TEMPOS[S.tempo - 1].blurb}.`);
  });
});

document.getElementById('kickoff-btn').addEventListener('click', () => {
  takeControl();
  say(`Kick off. ${S.match.rival.name} first — ${S.match.rival.note}.`);
});

document.getElementById('next-btn').addEventListener('click', () => {
  if (S.matchday < 12) {
    S.matchday++;
    startMatch();
  }
});

document.getElementById('restart-btn').addEventListener('click', () => {
  S.balance = 4200;
  S.matchday = 1;
  S.seasonOver = false;
  S.squad = freshSquad();
  S.table = freshTable();
  startMatch();
});

// ---------- boot & loop ----------
S.squad = freshSquad();
S.table = freshTable();
startMatch();

let lastT = performance.now();
function loop(now) {
  const dt = Math.min((now - lastT) / 1000, 0.05);
  lastT = now;
  tick(dt);
  draw();
  renderHUD();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
