// pitch-engine.js — the playable match: a real pitch, two teams, a ball.
//
// You are Kestrel Rovers (teal) attacking right. WASD/arrows move the ball
// carrier, X or click passes to the best-placed team-mate, SPACE shoots,
// SHIFT sprints (stamina drains), C switches the controlled player when
// defending. The lane-read model drives the opponent: whichever corridor
// (LEFT / CENTRE / RIGHT) you attack through most, the rival's fullback
// and winger double up there, the space closes, and tackles come faster.
// Shaping a move — switching lanes to cool the read — is how you score.
// Passes travel with a drawn lane, shots rise with a shadow and an arc,
// a goal freezes the ball in the net while the crowd erupts, and the
// clock runs to 90 and the match ends.

import { clamp } from './lane-read-model.js';

export const PITCH_W = 960;
export const PITCH_H = 560;
export const GOAL_H = 150;
export const GOAL_LINE_L = 30;
export const GOAL_LINE_R = PITCH_W - 30;

const FORMATION = [
  // x,y in 0..1 pitch space for the team attacking right
  [0.05, 0.50], // GK
  [0.17, 0.18], [0.15, 0.40], [0.15, 0.60], [0.17, 0.82], // back four
  [0.35, 0.24], [0.31, 0.50], [0.35, 0.76], // midfield three
  [0.54, 0.16], [0.58, 0.50], [0.54, 0.84], // front three
];
const NAMES_HOME = ['Ash GK', 'Tobin Ash', 'Casimir Holt', 'Bram Okafor', 'Fenn Aldous', 'Ilya Sorin', 'Odo Ferreira', 'Mira Castellan', 'Maro Venn', 'Silas Brandt', 'Wren Halloway'];
const NAMES_AWAY = ['Pell GK', 'Rurik Hale', 'Dario Voss', 'Kito Amari', 'Sanna Lindqvist', 'Juno Marek', 'Tomas Rye', 'Hana Kessler', 'Pell Duarte', 'Bram Kessler', 'Voss Hale'];

export function laneOf(y) {
  return y < PITCH_H / 3 ? 'LEFT' : y > (PITCH_H * 2) / 3 ? 'RIGHT' : 'CENTRE';
}

export function makePitchMatch(rivalStrength, rivalPress) {
  const mk = (team, names) => FORMATION.map(([fx, fy], i) => {
    const x = team === 'home' ? fx * PITCH_W : (1 - fx) * PITCH_W;
    return {
      team, idx: i, name: names[i],
      x, y: fy * PITCH_H, hx: x, hy: fy * PITCH_H,
      vx: 0, vy: 0, stamina: 92 - (i % 4) * 3, skill: 70 + ((i * 7) % 16),
      hasBall: false, tackleCd: 0, kickCd: 0, dive: 0,
    };
  });
  const home = mk('home', NAMES_HOME);
  const away = mk('away', NAMES_AWAY);
  const m = {
    home, away,
    ball: { x: PITCH_W / 2, y: PITCH_H / 2, vx: 0, vy: 0, z: 0, vz: 0, owner: null, loose: true, lastTouch: 'home', lastPlayer: null, trail: [], shotFrom: null, passLine: null },
    controlled: home[9],
    scoreFor: 0, scoreAgainst: 0,
    clock: 0, // match minutes, 0..90
    time: 0, // real seconds, for pass-line fading
    rivalStrength, rivalPress,
    crowd: 34, crowdFlash: 0,
    shotsFor: 0, shotsAgainst: 0, passesFor: 0, passesAgainst: 0,
    laneAttacks: { LEFT: 0, CENTRE: 0, RIGHT: 0 },
    laneGoals: { LEFT: 0, CENTRE: 0, RIGHT: 0 },
    lastEvent: 'Kick-off — shape a move, do not chase the ball.',
    goalBanner: 0, goalFor: true, scorer: null,
    goalPause: 0, pendingKickoff: null,
    over: false, kickoffPause: 1.2,
    demo: false,
  };
  giveBall(m, home[9]);
  return m;
}

function giveBall(m, player) {
  if (m.ball.owner) m.ball.owner.hasBall = false;
  m.ball.owner = player;
  m.ball.loose = false;
  m.ball.lastTouch = player.team;
  m.ball.lastPlayer = player;
  player.hasBall = true;
  const dir = player.team === 'home' ? 1 : -1;
  m.ball.x = player.x + dir * 17;
  m.ball.y = player.y + 4;
  m.ball.vx = 0; m.ball.vy = 0; m.ball.z = 0; m.ball.vz = 0;
  m.ball.trail = [];
  m.ball.shotFrom = null;
  if (player.team === 'home') m.controlled = player;
}

function kickoff(m, concedingTeam) {
  for (const p of [...m.home, ...m.away]) { p.x = p.hx; p.y = p.hy; p.vx = 0; p.vy = 0; p.dive = 0; }
  m.ball.x = PITCH_W / 2; m.ball.y = PITCH_H / 2;
  m.scorer = null;
  giveBall(m, concedingTeam === 'home' ? m.home[9] : m.away[9]);
  m.kickoffPause = 1.4;
}

// One simulation tick. input: {up,down,left,right,sprint,pass,shoot,switchP}
// laneRead: {LEFT,CENTRE,RIGHT} 0..99 from the lane-read model — the
// opponent's doubling-up is physical here: high read pulls extra
// defenders into that corridor and speeds their tackles.
export function tickPitch(m, input, dt, laneRead, rng) {
  if (m.over) return [];
  const events = [];
  m.time += dt;
  m.clock += dt * 0.55; // ~2.7 real minutes per match
  if (m.clock >= 90) {
    m.clock = 90;
    m.over = true;
    events.push({ type: 'FULLTIME' });
    m.lastEvent = `FULL TIME — Kestrel ${m.scoreFor}–${m.scoreAgainst}.`;
    return events;
  }
  if (m.kickoffPause > 0) { m.kickoffPause -= dt; return events; }
  if (m.goalBanner > 0) m.goalBanner -= dt;
  m.crowdFlash = Math.max(0, m.crowdFlash - dt * 0.5);

  // Goal freeze: the ball rests in the net, the scorer celebrates, the
  // crowd erupts — then kick-off. The goal moment is part of the game,
  // not skipped past.
  if (m.goalPause > 0) {
    m.goalPause -= dt;
    m.ball.vx *= (1 - dt * 6);
    m.ball.vy *= (1 - dt * 6);
    m.ball.x += m.ball.vx * dt;
    m.ball.y += m.ball.vy * dt;
    m.ball.z = Math.max(0, m.ball.z - dt * 60);
    if (m.goalPause <= 0 && m.pendingKickoff) {
      kickoff(m, m.pendingKickoff);
      m.pendingKickoff = null;
    }
    return events;
  }

  const ball = m.ball;
  const owner = ball.owner;

  // --- human control ---------------------------------------------------
  if (owner && owner.team === 'home' && !m.demo) {
    const p = owner;
    const sprinting = input.sprint && p.stamina > 12;
    const speed = (sprinting ? 200 : 142) * (0.72 + p.stamina / 320);
    let mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    let my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
    const len = Math.hypot(mx, my) || 1;
    p.vx = (mx / len) * speed; p.vy = (my / len) * speed;
    if (sprinting && (mx || my)) p.stamina = clamp(p.stamina - dt * 9, 4, 99);
    else p.stamina = clamp(p.stamina + dt * 1.6, 4, 99);
    if (input.pass && p.kickCd <= 0) { doPass(m, p, rng); events.push({ type: 'PASS' }); }
    if (input.shoot && p.kickCd <= 0) { doShoot(m, p, rng); events.push({ type: 'SHOT' }); }
  } else if (owner && owner.team === 'away') {
    aiCarrier(m, owner, dt, laneRead, rng, events);
  } else if (owner && owner.team === 'home' && m.demo) {
    demoCarrier(m, owner, dt, laneRead, rng, events);
  }

  // switch controlled defender
  if (input.switchP && (!owner || owner.team !== 'home')) {
    const sorted = [...m.home].filter((p) => p.idx !== 0).sort((a, b) => dist(a, ball) - dist(b, ball));
    m.controlled = sorted[0];
  }
  if (m.controlled && (!owner || owner.team !== 'home')) {
    const p = m.controlled;
    const sprinting = input.sprint && p.stamina > 12;
    const speed = (sprinting ? 204 : 146) * (0.72 + p.stamina / 320);
    let mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    let my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
    if (!mx && !my && m.demo) { mx = ball.x - p.x; my = ball.y - p.y; }
    const len = Math.hypot(mx, my) || 1;
    p.vx = (mx / len) * speed; p.vy = (my / len) * speed;
    if (sprinting && (mx || my)) p.stamina = clamp(p.stamina - dt * 9, 4, 99);
    // tackle: close + pressing pass key
    if (owner && owner.team === 'away' && dist(p, owner) < 28 && p.tackleCd <= 0 && (input.pass || m.demo)) {
      p.tackleCd = 1.1;
      const lane = laneOf(owner.y);
      const winP = 0.52 + (p.skill - owner.skill) / 90 - laneRead[lane] / 420;
      if (rng() < winP) {
        giveBall(m, p);
        m.lastEvent = `${p.name} wins it back in the ${lane.toLowerCase()} lane!`;
        events.push({ type: 'TACKLE', lane });
      } else {
        m.lastEvent = `${owner.name} rides the tackle — still ${m.awayName || 'away'} ball.`;
      }
    }
  }

  // --- team shape -------------------------------------------------------
  shapeTeam(m, m.home, 'home', dt, laneRead, rng);
  shapeTeam(m, m.away, 'away', dt, laneRead, rng);

  // --- integrate players -------------------------------------------------
  for (const p of [...m.home, ...m.away]) {
    p.kickCd = Math.max(0, p.kickCd - dt);
    p.tackleCd = Math.max(0, p.tackleCd - dt);
    p.x = clamp(p.x + p.vx * dt, 20, PITCH_W - 20);
    p.y = clamp(p.y + p.vy * dt, 20, PITCH_H - 20);
    p.stamina = clamp(p.stamina - Math.hypot(p.vx, p.vy) * dt * 0.006, 4, 99);
    if (p.hasBall) {
      const dir = p.team === 'home' ? 1 : -1;
      ball.x = p.x + dir * 17 + p.vx * 0.05;
      ball.y = p.y + 4 + p.vy * 0.05;
    }
  }

  // --- ball flight --------------------------------------------------------
  if (ball.loose) {
    ball.trail.push({ x: ball.x, y: ball.y, z: ball.z });
    if (ball.trail.length > 14) ball.trail.shift();
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.z = Math.max(0, ball.z + ball.vz * dt);
    ball.vz -= 520 * dt;
    if (ball.z <= 0) { ball.z = 0; ball.vz = 0; }
    ball.vx *= (1 - dt * 0.85);
    ball.vy *= (1 - dt * 0.85);
    // pickup
    let best = null, bestD = 32;
    for (const p of [...m.home, ...m.away]) {
      const d = dist(p, ball);
      if (d < bestD && ball.z < 26) { bestD = d; best = p; }
    }
    if (best) {
      giveBall(m, best);
      events.push({ type: 'PICKUP', team: best.team });
    }
  } else if (ball.trail.length) {
    ball.trail.shift();
  }

  // --- goals & boundaries --------------------------------------------------
  const inGoalMouth = Math.abs(ball.y - PITCH_H / 2) < GOAL_H / 2;
  if (ball.x >= GOAL_LINE_R && inGoalMouth) {
    m.scoreFor += 1;
    const lane = laneOf(ball.y);
    m.laneGoals[lane] += 1;
    m.crowd = clamp(m.crowd + 22, 0, 99);
    m.crowdFlash = 1; m.goalBanner = 2.8; m.goalFor = true;
    m.scorer = ball.lastPlayer && ball.lastPlayer.team === 'home' ? ball.lastPlayer : m.home[9];
    m.goalPause = 2.0; m.pendingKickoff = 'away';
    ball.x = GOAL_LINE_R + 14; ball.vx = 40; ball.vy *= 0.2; ball.z = Math.min(ball.z, 10);
    m.lastEvent = `GOAL! ${m.scorer.name} scores through the ${lane.toLowerCase()} lane — the crowd surges!`;
    events.push({ type: 'GOAL', team: 'home', lane });
  } else if (ball.x <= GOAL_LINE_L && inGoalMouth) {
    m.scoreAgainst += 1;
    const lane = laneOf(ball.y);
    m.crowd = clamp(m.crowd - 14, 0, 99);
    m.goalBanner = 2.8; m.goalFor = false;
    m.scorer = ball.lastPlayer && ball.lastPlayer.team === 'away' ? ball.lastPlayer : m.away[9];
    m.goalPause = 2.0; m.pendingKickoff = 'home';
    ball.x = GOAL_LINE_L - 14; ball.vx = -40; ball.vy *= 0.2; ball.z = Math.min(ball.z, 10);
    m.lastEvent = `Goal conceded — ${m.scorer.name} punishes the ${lane.toLowerCase()} lane.`;
    events.push({ type: 'GOAL', team: 'away', lane });
  } else {
    if (ball.x < GOAL_LINE_L + 6) { ball.x = GOAL_LINE_L + 6; ball.vx = Math.abs(ball.vx) * 0.4; }
    if (ball.x > GOAL_LINE_R - 6) { ball.x = GOAL_LINE_R - 6; ball.vx = -Math.abs(ball.vx) * 0.4; }
    if (ball.y < 36) { ball.y = 36; ball.vy = Math.abs(ball.vy) * 0.4; }
    if (ball.y > PITCH_H - 36) { ball.y = PITCH_H - 36; ball.vy = -Math.abs(ball.vy) * 0.4; }
  }

  // opponent tackles on your carrier — faster where the read is high
  if (owner && owner.team === 'home') {
    const lane = laneOf(owner.y);
    for (const d of m.away) {
      if (d.idx === 0 || d.tackleCd > 0) continue;
      if (dist(d, owner) < 26) {
        d.tackleCd = 1.2;
        const winP = 0.30 + laneRead[lane] / 260 + (m.rivalPress - 60) / 300;
        if (rng() < winP) {
          giveBall(m, d);
          m.lastEvent = `${d.name} reads the ${lane.toLowerCase()} lane and takes it — read ${Math.round(laneRead[lane])}%!`;
          events.push({ type: 'TACKLED', lane });
          break;
        }
      }
    }
  }
  return events;
}

function doPass(m, p, rng) {
  const mates = m.home.filter((q) => q !== p && q.idx !== 0);
  // pass to the mate with the most space ahead, preferring forward lanes
  let best = mates[0], bestScore = -1e9;
  for (const q of mates) {
    const nearestOpp = Math.min(...m.away.map((d) => dist(d, q)));
    const score = nearestOpp + (q.x - p.x) * 0.5 - Math.abs(q.y - p.y) * 0.12 + rng() * 18;
    if (score > bestScore) { bestScore = score; best = q; }
  }
  const d = dist(p, best);
  const speed = 340 + d * 0.9;
  m.ball.vx = ((best.x - p.x) / d) * speed;
  m.ball.vy = ((best.y - p.y) / d) * speed;
  m.ball.vz = 60;
  m.ball.loose = true;
  m.ball.lastPlayer = p;
  m.ball.passLine = { x1: p.x, y1: p.y, x2: best.x, y2: best.y, t: m.time };
  m.ball.shotFrom = null;
  p.hasBall = false;
  m.ball.owner = null;
  p.kickCd = 0.35;
  m.passesFor += 1;
  m.lastEvent = `${p.name} slides it to ${best.name} — the pass travels.`;
}

function doShoot(m, p, rng) {
  const gx = GOAL_LINE_R + 4;
  // aim for the corners, away from the keeper's set position
  const gk = m.away[0];
  const gy = PITCH_H / 2 + (gk.y < PITCH_H / 2 ? 1 : -1) * (GOAL_H / 2 - 16) * (0.55 + rng() * 0.4);
  const d = Math.hypot(gx - p.x, gy - p.y);
  const power = 540 + p.skill * 1.6;
  m.ball.vx = ((gx - p.x) / d) * power;
  m.ball.vy = ((gy - p.y) / d) * power;
  m.ball.vz = 160 + rng() * 100; // the shot rises
  m.ball.loose = true;
  m.ball.lastPlayer = p;
  m.ball.shotFrom = { x: p.x, y: p.y };
  m.ball.passLine = null;
  p.hasBall = false;
  m.ball.owner = null;
  p.kickCd = 0.5;
  m.shotsFor += 1;
  m.laneAttacks[laneOf(p.y)] += 1;
  m.lastEvent = `${p.name} lets fly from the ${laneOf(p.y).toLowerCase()} lane!`;
}

function aiCarrier(m, p, dt, laneRead, rng, events) {
  // Away carrier dribbles toward the home goal, favouring the lane Kestrel
  // defends worst, passes under pressure, shoots in range.
  const targetY = PITCH_H / 2 + Math.sin(m.clock * 0.7 + p.idx) * 120;
  const speed = (132 + m.rivalStrength * 0.3) * (0.72 + p.stamina / 320);
  const dx = 40 - p.x, dy = targetY - p.y;
  const len = Math.hypot(dx, dy) || 1;
  p.vx = (dx / len) * speed; p.vy = (dy / len) * speed;
  p.stamina = clamp(p.stamina - dt * 3.2, 4, 99);
  const nearest = Math.min(...m.home.map((h) => dist(h, p)));
  if (p.x < 230 && p.kickCd <= 0) {
    const gx = GOAL_LINE_L - 4;
    const gy = PITCH_H / 2 + (rng() - 0.5) * (GOAL_H - 30);
    const d = Math.hypot(gx - p.x, gy - p.y);
    const power = 520 + p.skill * 1.5;
    m.ball.vx = ((gx - p.x) / d) * power;
    m.ball.vy = ((gy - p.y) / d) * power;
    m.ball.vz = 150 + rng() * 90;
    m.ball.loose = true;
    m.ball.lastPlayer = p;
    m.ball.shotFrom = { x: p.x, y: p.y };
    p.hasBall = false;
    m.ball.owner = null;
    p.kickCd = 0.6;
    m.shotsAgainst += 1;
    m.lastEvent = `${p.name} shoots — Kestrel's keeper set!`;
    events.push({ type: 'SHOT_AGAINST' });
  } else if (nearest < 58 && p.kickCd <= 0 && rng() < 0.5) {
    const mates = m.away.filter((q) => q !== p && q.idx !== 0);
    const best = mates[Math.floor(rng() * mates.length)];
    const d = dist(p, best);
    m.ball.vx = ((best.x - p.x) / d) * 340;
    m.ball.vy = ((best.y - p.y) / d) * 340;
    m.ball.vz = 55;
    m.ball.loose = true;
    m.ball.lastPlayer = p;
    m.ball.passLine = { x1: p.x, y1: p.y, x2: best.x, y2: best.y, t: m.time };
    p.hasBall = false;
    m.ball.owner = null;
    p.kickCd = 0.4;
    m.passesAgainst += 1;
  }
}

function demoCarrier(m, p, dt, laneRead, rng, events) {
  // Attract mode: Kestrel AI shapes moves the way the game teaches —
  // it reads the lane-read model and rotates away from solved corridors.
  const lane = laneOf(p.y);
  const speed = 154 * (0.72 + p.stamina / 320);
  let ty = p.y;
  if (laneRead[lane] > 62) ty = lane === 'CENTRE' ? PITCH_H * 0.16 : PITCH_H / 2;
  const dx = PITCH_W - 70 - p.x, dy = ty - p.y;
  const len = Math.hypot(dx, dy) || 1;
  p.vx = (dx / len) * speed; p.vy = (dy / len) * speed;
  if (p.x > PITCH_W - 290 && p.kickCd <= 0 && rng() < 0.055) { doShoot(m, p, rng); events.push({ type: 'SHOT' }); }
  else if (p.kickCd <= 0 && rng() < 0.03) { doPass(m, p, rng); events.push({ type: 'PASS' }); }
}

function shapeTeam(m, team, side, dt, laneRead, rng) {
  const ball = m.ball;
  const attacking = ball.owner && ball.owner.team === side;
  for (const p of team) {
    if (p.hasBall) continue;
    if (side === 'home' && p === m.controlled && !m.demo && (!ball.owner || ball.owner.team !== 'home')) continue;
    let tx = p.hx, ty = p.hy;
    const shift = attacking ? (side === 'home' ? 48 : -48) : (side === 'home' ? -28 : 28);
    tx += shift * (p.idx === 0 ? 0.15 : 1);
    // ball-side squeeze
    ty += (ball.y - ty) * 0.16;
    tx += (ball.x - tx) * 0.05;
    // THE READ, MADE PHYSICAL: away defenders double up in the corridor
    // Kestrel has been milking; home defenders shade the counter lane.
    if (side === 'away' && ball.owner && ball.owner.team === 'home') {
      const lane = laneOf(ball.owner.y);
      const read = laneRead[lane];
      if (read > 45 && (p.idx === 5 || p.idx === 7 || p.idx === 2 || p.idx === 4)) {
        ty += (ball.owner.y - ty) * (read / 150);
        tx += (ball.owner.x - tx) * (read / 280);
      }
    }
    if (p.idx === 0) { // keeper tracks the ball, dives at shots
      tx = side === 'home' ? GOAL_LINE_L + 16 : GOAL_LINE_R - 16;
      ty = PITCH_H / 2 + (ball.y - PITCH_H / 2) * 0.44;
      const incoming = ball.loose && ((side === 'away' && ball.vx > 120) || (side === 'home' && ball.vx < -120));
      const near = Math.abs(ball.x - tx) < 300;
      if (incoming && near) {
        ty = ball.y + ball.vy * 0.18;
        p.dive = ball.y > p.y ? 1 : -1;
      } else {
        p.dive = 0;
      }
      ty = clamp(ty, PITCH_H / 2 - GOAL_H / 2 - 16, PITCH_H / 2 + GOAL_H / 2 + 16);
    }
    const d = Math.hypot(tx - p.x, ty - p.y);
    const speed = (p.idx === 0 ? (p.dive ? 330 : 165) : 122) * (0.7 + p.stamina / 330);
    if (d > 4) {
      p.vx = ((tx - p.x) / d) * Math.min(speed, d * 3);
      p.vy = ((ty - p.y) / d) * Math.min(speed, d * 3);
    } else { p.vx = 0; p.vy = 0; }
    // keeper save: a loose ball close to the keeper gets smothered,
    // unless it is rising over him
    if (p.idx === 0 && ball.loose && dist(p, ball) < 34 && (ball.z < 52 || dist(p, ball) < 18)) {
      giveBall(m, p);
      m.lastEvent = `${p.name} smothers it — save!`;
      const mates = team.filter((q) => q.idx >= 8);
      const t = mates[Math.floor(rng() * mates.length)];
      const dd = dist(p, t) || 1;
      ball.vx = ((t.x - p.x) / dd) * 390;
      ball.vy = ((t.y - p.y) / dd) * 390;
      ball.vz = 180;
      ball.loose = true;
      ball.lastPlayer = p;
      ball.passLine = { x1: p.x, y1: p.y, x2: t.x, y2: t.y, t: m.time };
      p.hasBall = false;
      ball.owner = null;
      p.dive = 0;
    }
  }
}

function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
