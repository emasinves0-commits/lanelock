// pitch-renderer.js — everything painted on the canvas, organised
// so the match reads in a single shrunk frame.
//
// Three layers, back to front. First the ground itself: mowing
// stripes, speckle, the worn centre, and the three lane corridors
// tinted by what the opponent has learned — a solved corridor
// darkens red, a fresh one glows, and a CALLED corridor pulses gold
// because the whole ground heard the promise. Then the markings,
// goals and corner flags that make it unmistakably a football pitch.
// Last, the actors: twenty-two kits big enough to tell apart, the
// ball with its trail and shot arc, and the crowd band overhead.
//
// Two overlays sit above the actors so no sprite can hide a number:
// the lane pills that state each corridor's read and space, and the
// call banner that shouts the declaration and its settlement. The
// goal banner closes the loop when the ball crosses the line.

import { PITCH_W, PITCH_H, GOAL_H, GOAL_LINE_L, GOAL_LINE_R, laneOf } from './pitch-engine.js';

// ---------------------------------------------------------------------
// Shared geometry and palette
// ---------------------------------------------------------------------

const LANE_NAMES = ['LEFT', 'CENTRE', 'RIGHT'];
const LANE_TOP = { LEFT: 0, CENTRE: PITCH_H / 3, RIGHT: (PITCH_H * 2) / 3 };
const LANE_MID = (name) => LANE_TOP[name] + PITCH_H / 6;

const SKIN_TONES = ['#e8b98a', '#c98d5f', '#8a5a3b', '#f0c8a0', '#6e452a', '#d9a066'];
const CROWD_COLOURS = ['#f3e9c8', '#0f7a72', '#e8b98a', '#d96b4f', '#ffd83d'];
const CONFETTI_COLOURS = ['#ffd83d', '#0f7a72', '#f3e9c8', '#d96b4f', '#7be0c3'];

const GOLD = '#ffd83d';
const INK = '#1c2430';
const PAPER = '#ffffff';

// ---------------------------------------------------------------------
// Canvas primitives
// ---------------------------------------------------------------------

function strokePath(ctx, draw) {
  ctx.beginPath();
  draw();
  ctx.stroke();
}

function fillPath(ctx, draw) {
  ctx.beginPath();
  draw();
  ctx.fill();
}

function segment(ctx, x1, y1, x2, y2) {
  strokePath(ctx, () => {
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
  });
}

function ring(ctx, x, y, r) {
  strokePath(ctx, () => ctx.arc(x, y, r, 0, Math.PI * 2));
}

function disc(ctx, x, y, r) {
  fillPath(ctx, () => ctx.arc(x, y, r, 0, Math.PI * 2));
}

function arcStroke(ctx, x, y, r, from, to) {
  strokePath(ctx, () => ctx.arc(x, y, r, from, to));
}

function whiteDot(ctx, x, y, r) {
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  disc(ctx, x, y, r);
}

function shadowEllipse(ctx, x, y, rx, ry) {
  fillPath(ctx, () => ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2));
}

function roundedBox(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function centredText(ctx, text, x, y) {
  ctx.textAlign = 'center';
  ctx.fillText(text, x, y);
  ctx.textAlign = 'left';
}

// ---------------------------------------------------------------------
// The ground: stripes, speckle, worn centre
// ---------------------------------------------------------------------

function paintGrass(ctx) {
  const stripeW = PITCH_W / 12;
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = i % 2 ? '#2f8446' : '#379a52';
    ctx.fillRect(stripeW * i, 0, stripeW, PITCH_H);
  }
  // Deterministic speckle: same worn flecks every frame, no flicker.
  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  for (let i = 0; i < 260; i++) {
    ctx.fillRect((i * 173.3) % PITCH_W, (i * 97.7) % PITCH_H, 3, 2);
  }
  const wear = ctx.createRadialGradient(PITCH_W / 2, PITCH_H / 2, 20, PITCH_W / 2, PITCH_H / 2, 150);
  wear.addColorStop(0, 'rgba(214,196,140,0.16)');
  wear.addColorStop(1, 'rgba(214,196,140,0)');
  ctx.fillStyle = wear;
  ctx.fillRect(PITCH_W / 2 - 160, PITCH_H / 2 - 160, 320, 320);
}

// ---------------------------------------------------------------------
// Lane corridors: what the opponent has learned, drawn on the grass
// ---------------------------------------------------------------------

function paintCorridors(ctx, m, laneRead, laneSpace, t) {
  for (const name of LANE_NAMES) {
    const read = laneRead[name];
    const space = laneSpace ? laneSpace[name] : 50;
    const top = LANE_TOP[name];
    if (m.callLane === name) {
      // The called corridor pulses: the declaration is public, the
      // gold frame is the whole ground watching it.
      const pulse = 0.16 + Math.abs(Math.sin(t * 3.2)) * 0.12;
      ctx.fillStyle = `rgba(255,216,61,${pulse})`;
      ctx.fillRect(0, top, PITCH_W, PITCH_H / 3);
      ctx.strokeStyle = 'rgba(255,216,61,0.85)';
      ctx.lineWidth = 3;
      ctx.strokeRect(4, top + 4, PITCH_W - 8, PITCH_H / 3 - 8);
    } else if (read >= 60) {
      ctx.fillStyle = `rgba(178,44,32,${0.10 + (read / 100) * 0.16})`;
      ctx.fillRect(0, top, PITCH_W, PITCH_H / 3);
    } else if (space >= 62 && read <= 30) {
      ctx.fillStyle = 'rgba(255,216,61,0.10)';
      ctx.fillRect(0, top, PITCH_W, PITCH_H / 3);
    }
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 8]);
  segment(ctx, 30, PITCH_H / 3, PITCH_W - 30, PITCH_H / 3);
  segment(ctx, 30, (PITCH_H * 2) / 3, PITCH_W - 30, (PITCH_H * 2) / 3);
  ctx.setLineDash([]);
}

// ---------------------------------------------------------------------
// Markings, boxes, corners, goals
// ---------------------------------------------------------------------

function paintMarkings(ctx) {
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = 3.5;
  ctx.strokeRect(GOAL_LINE_L, 30, GOAL_LINE_R - GOAL_LINE_L, PITCH_H - 60);
  segment(ctx, PITCH_W / 2, 30, PITCH_W / 2, PITCH_H - 30);
  ring(ctx, PITCH_W / 2, PITCH_H / 2, 82);
  whiteDot(ctx, PITCH_W / 2, PITCH_H / 2, 5);

  // Penalty and six-yard boxes, penalty spots, and the D arcs.
  const midY = PITCH_H / 2;
  ctx.strokeRect(GOAL_LINE_L, midY - 162, 158, 324);
  ctx.strokeRect(GOAL_LINE_R - 158, midY - 162, 158, 324);
  ctx.strokeRect(GOAL_LINE_L, midY - 78, 62, 156);
  ctx.strokeRect(GOAL_LINE_R - 62, midY - 78, 62, 156);
  whiteDot(ctx, GOAL_LINE_L + 104, midY, 5);
  whiteDot(ctx, GOAL_LINE_R - 104, midY, 5);
  arcStroke(ctx, GOAL_LINE_L + 158, midY, 62, -0.93, 0.93);
  arcStroke(ctx, GOAL_LINE_R - 158, midY, 62, Math.PI - 0.93, Math.PI + 0.93);

  // Corner arcs and flags: gold at the top, red at the bottom.
  const corners = [
    { x: GOAL_LINE_L, y: 30, from: 0, flag: GOLD },
    { x: GOAL_LINE_R, y: 30, from: Math.PI / 2, flag: GOLD },
    { x: GOAL_LINE_R, y: PITCH_H - 30, from: Math.PI, flag: '#ff5d47' },
    { x: GOAL_LINE_L, y: PITCH_H - 30, from: Math.PI * 1.5, flag: '#ff5d47' },
  ];
  for (const corner of corners) {
    arcStroke(ctx, corner.x, corner.y, 16, corner.from, corner.from + Math.PI / 2);
  }
  for (const corner of corners) {
    paintCornerFlag(ctx, corner.x, corner.y, corner.flag);
  }
}

function paintCornerFlag(ctx, x, y, colour) {
  ctx.strokeStyle = PAPER;
  ctx.lineWidth = 2;
  segment(ctx, x, y, x, y - 14);
  ctx.fillStyle = colour;
  fillPath(ctx, () => {
    ctx.moveTo(x, y - 14);
    ctx.lineTo(x + 11, y - 10);
    ctx.lineTo(x, y - 6);
    ctx.closePath();
  });
}

function paintGoal(ctx, left) {
  const top = PITCH_H / 2 - GOAL_H / 2;
  const lineX = left ? GOAL_LINE_L : GOAL_LINE_R;
  const boxX = left ? lineX - 26 : lineX;
  // Net: translucent box with a mesh the ball visibly settles into.
  ctx.fillStyle = 'rgba(255,255,255,0.20)';
  ctx.fillRect(boxX, top, 26, GOAL_H);
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) segment(ctx, boxX + (26 / 4) * i, top, boxX + (26 / 4) * i, top + GOAL_H);
  for (let i = 1; i < 8; i++) segment(ctx, boxX, top + (GOAL_H / 8) * i, boxX + 26, top + (GOAL_H / 8) * i);
  // Posts and frame, thick enough to read at speed.
  ctx.strokeStyle = PAPER;
  ctx.lineWidth = 5;
  segment(ctx, lineX, top, lineX, top + GOAL_H);
  ctx.lineWidth = 3.5;
  ctx.strokeRect(boxX, top, 26, GOAL_H);
}

export function drawPitch(ctx, m, laneRead, laneSpace, t) {
  paintGrass(ctx);
  paintCorridors(ctx, m, laneRead, laneSpace, t);
  paintMarkings(ctx);
  paintGoal(ctx, true);
  paintGoal(ctx, false);
}

// ---------------------------------------------------------------------
// Lane pills: the decision, readable in one frame
// ---------------------------------------------------------------------

function pillWording(name, read, space, call) {
  if (call && call.lane === name) {
    return {
      label: `${name} CALLED ×2 · READ ${read}%`,
      sub: 'THEY HEARD IT — READ RACING 3×',
      bg: 'rgba(122,84,4,0.92)',
    };
  }
  if (read >= 65) {
    return { label: `${name} READ ${read}%`, sub: 'DOUBLED UP — ABANDON IT', bg: 'rgba(124,29,18,0.88)' };
  }
  if (space >= 62 && read <= 30) {
    return { label: `${name} SPACE ${space}%`, sub: 'FRESH — STRIKE HERE', bg: 'rgba(20,53,47,0.88)' };
  }
  return { label: `${name} READ ${read}%`, sub: `SPACE ${space}%`, bg: 'rgba(11,18,32,0.78)' };
}

function paintPill(ctx, x, y, label, sub, bg) {
  ctx.font = 'bold 18px system-ui, sans-serif';
  const w = Math.max(ctx.measureText(label).width, ctx.measureText(sub).width) + 30;
  ctx.fillStyle = bg;
  roundedBox(ctx, x - w / 2, y - 27, w, 54, 9);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.5;
  roundedBox(ctx, x - w / 2, y - 27, w, 54, 9);
  ctx.stroke();
  ctx.fillStyle = PAPER;
  ctx.textAlign = 'center';
  ctx.fillText(label, x, y - 3);
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillStyle = GOLD;
  ctx.fillText(sub, x, y + 17);
  ctx.textAlign = 'left';
}

export function drawLanePills(ctx, laneRead, laneSpace, call) {
  for (const name of LANE_NAMES) {
    const read = Math.round(laneRead[name]);
    const space = laneSpace ? Math.round(laneSpace[name]) : 0;
    const words = pillWording(name, read, space, call);
    paintPill(ctx, 168, LANE_MID(name), words.label, words.sub, words.bg);
  }
}

// ---------------------------------------------------------------------
// The call banner: declaration and settlement, shouted
// ---------------------------------------------------------------------

export function drawCallBanner(ctx, m, call, t) {
  if (!m.callFlash || m.callFlash <= 0) return;
  const standing = Boolean(call && call.lane);
  const honoured = !standing && m.callHonoured;
  const laneName = standing ? call.lane : (call && call.lastLane) || m.callLane;
  if (!laneName && !honoured) return;

  const text = standing
    ? `CALLED: ${laneName} ×2 — THEY HEARD IT`
    : honoured
      ? `CALL HONOURED ×2 — +$${m.callBonus || 700} GATE`
      : 'CALL BROKEN — THE BLUFF IS READ';

  ctx.font = '900 27px system-ui, sans-serif';
  const w = ctx.measureText(text).width + 52;
  const x = PITCH_W / 2 - w / 2;
  const y = 20;
  ctx.fillStyle = honoured ? 'rgba(10,84,78,0.94)' : standing ? 'rgba(122,84,4,0.94)' : 'rgba(124,29,18,0.94)';
  roundedBox(ctx, x, y, w, 52, 12);
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 3;
  roundedBox(ctx, x, y, w, 52, 12);
  ctx.stroke();
  ctx.fillStyle = PAPER;
  centredText(ctx, text, PITCH_W / 2, y + 36);
}

// ---------------------------------------------------------------------
// Players: kits, numbers, rings that explain the moment
// ---------------------------------------------------------------------

function kitColours(p, m) {
  const home = p.team === 'home';
  const keeper = p.idx === 0;
  const shirt = keeper ? (home ? '#e8b90f' : '#e8762e') : home ? '#0f7a72' : m.rivalColour || '#b8452e';
  return { home, keeper, shirt, trim: home ? '#f3e9c8' : PAPER, shorts: home ? '#0a3d39' : '#2a2f3a' };
}

function paintPlayerBody(ctx, p, m, t, py) {
  const { home, keeper, shirt, trim, shorts } = kitColours(p, m);
  const moving = Math.hypot(p.vx, p.vy) > 12;
  const stride = moving ? Math.sin(t * 11 + p.idx * 1.7) * 5 : 0;
  const skin = SKIN_TONES[p.idx % SKIN_TONES.length];

  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  shadowEllipse(ctx, p.x, p.y + 22, 20, 6);

  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  segment(ctx, p.x - 8, py + 13, p.x - 8 + stride, py + 24);
  segment(ctx, p.x + 8, py + 13, p.x + 8 - stride, py + 24);

  ctx.strokeStyle = shirt;
  ctx.lineWidth = 5;
  segment(ctx, p.x - 16, py - 2, p.x - 22, py + 8 - stride * 0.6);
  segment(ctx, p.x + 16, py - 2, p.x + 22, py + 8 + stride * 0.6);

  ctx.fillStyle = shirt;
  disc(ctx, p.x, py, 21);
  ctx.fillStyle = trim;
  ctx.fillRect(p.x - 17, py - 4, 34, 6);
  ctx.fillStyle = shorts;
  fillPath(ctx, () => ctx.arc(p.x, py + 5, 17, 0.25 * Math.PI, 0.75 * Math.PI));
  ctx.strokeStyle = 'rgba(10,16,28,0.55)';
  ctx.lineWidth = 2.5;
  ring(ctx, p.x, py, 21);

  ctx.fillStyle = skin;
  disc(ctx, p.x, py - 9, 8.5);
  ctx.fillStyle = '#2a2019';
  fillPath(ctx, () => ctx.arc(p.x, py - 11, 8.5, Math.PI, Math.PI * 2));

  ctx.fillStyle = PAPER;
  ctx.font = 'bold 16px system-ui, sans-serif';
  centredText(ctx, String(p.idx + 1), p.x, py + 12);

  if (keeper) paintKeeper(ctx, p, home, py);
  if (m.goalBanner > 0 && m.scorer === p) {
    ctx.strokeStyle = skin;
    ctx.lineWidth = 4;
    segment(ctx, p.x - 12, py - 4, p.x - 20, py - 18);
    segment(ctx, p.x + 12, py - 4, p.x + 20, py - 18);
  }
}

function paintKeeper(ctx, p, home, py) {
  const dive = p.dive || 0;
  ctx.fillStyle = PAPER;
  disc(ctx, p.x - 15, py + dive * 10, 4);
  disc(ctx, p.x + 15, py + dive * 10, 4);
  if (dive !== 0) {
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 3;
    segment(ctx, p.x, py, p.x + (home ? 20 : -20), py + dive * 14);
  }
}

function paintCarrierTag(ctx, p, py, t) {
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 3.5;
  ring(ctx, p.x, py, 27 + Math.sin(t * 6) * 1.8);
  ctx.font = 'bold 14px system-ui, sans-serif';
  const w = ctx.measureText(p.name).width + 16;
  ctx.fillStyle = 'rgba(11,18,32,0.88)';
  roundedBox(ctx, p.x - w / 2, py - 52, w, 21, 6);
  ctx.fill();
  ctx.fillStyle = GOLD;
  centredText(ctx, p.name, p.x, py - 37);
}

function paintPlayerMarks(ctx, p, m, py, t) {
  const carrier = m.ball.owner;
  if (p === carrier) {
    paintCarrierTag(ctx, p, py, t);
  } else if (p === m.controlled && !m.demo) {
    ctx.strokeStyle = PAPER;
    ctx.lineWidth = 2.5;
    ring(ctx, p.x, py, 26);
  }
  // A pressing defender near our carrier gets a dashed red ring:
  // the pressure that makes a read lane expensive, made visible.
  if (carrier && carrier.team === 'home' && p.team === 'away' && p.idx !== 0) {
    if (Math.hypot(p.x - carrier.x, p.y - carrier.y) < 88) {
      ctx.strokeStyle = 'rgba(255,93,71,0.85)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 4]);
      ring(ctx, p.x, py, 26);
      ctx.setLineDash([]);
    }
  }
  if (p.team === 'home' && p.stamina < 45) {
    ctx.fillStyle = 'rgba(11,18,32,0.7)';
    ctx.fillRect(p.x - 16, py - 33, 32, 5);
    ctx.fillStyle = p.stamina < 28 ? '#ff5d47' : '#ffb84d';
    ctx.fillRect(p.x - 16, py - 33, 32 * (p.stamina / 100), 5);
  }
}

export function drawPlayers(ctx, m, t) {
  const byDepth = [...m.away, ...m.home].sort((a, b) => a.y - b.y);
  for (const p of byDepth) {
    const celebrating = m.goalBanner > 0 && m.scorer === p;
    const bounce = celebrating ? Math.abs(Math.sin(t * 7)) * 7 : 0;
    const py = p.y - bounce;
    paintPlayerBody(ctx, p, m, t, py);
    paintPlayerMarks(ctx, p, m, py, t);
  }
}

// ---------------------------------------------------------------------
// The ball: pass lane, shot arc, trail, pentagon
// ---------------------------------------------------------------------

function paintPassLine(ctx, m) {
  const b = m.ball;
  if (!b.passLine || m.time - b.passLine.t >= 1.1) return;
  ctx.strokeStyle = 'rgba(255,216,61,0.75)';
  ctx.lineWidth = 3;
  ctx.setLineDash([8, 6]);
  segment(ctx, b.passLine.x1, b.passLine.y1, b.passLine.x2, b.passLine.y2);
  ctx.setLineDash([]);
}

function paintShotArc(ctx, m) {
  const b = m.ball;
  if (!b.loose || !b.shotFrom || b.z <= 6) return;
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([3, 7]);
  strokePath(ctx, () => {
    ctx.moveTo(b.shotFrom.x, b.shotFrom.y);
    ctx.quadraticCurveTo(
      (b.shotFrom.x + b.x) / 2,
      Math.min(b.shotFrom.y, b.y) - 60 - b.z * 0.5,
      b.x,
      b.y - Math.min(30, b.z * 0.2),
    );
  });
  ctx.setLineDash([]);
}

function paintPentagon(ctx, x, y, r, rot) {
  fillPath(ctx, () => {
    for (let i = 0; i < 5; i++) {
      const a = rot + (i / 5) * Math.PI * 2 - Math.PI / 2;
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  });
}

export function drawBall(ctx, m, t) {
  const b = m.ball;
  paintPassLine(ctx, m);
  paintShotArc(ctx, m);
  if (b.trail && b.trail.length > 1) {
    b.trail.forEach((tr, i) => {
      const f = i / b.trail.length;
      ctx.fillStyle = `rgba(255,255,255,${0.10 + f * 0.30})`;
      disc(ctx, tr.x, tr.y - Math.min(30, tr.z * 0.2), 3 + f * 6);
    });
  }
  const lift = Math.min(34, b.z * 0.22);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  shadowEllipse(ctx, b.x, b.y + 8, 12 + lift * 0.24, 5);
  const r = 12.5 + lift * 0.24;
  const cy = b.y - lift;
  ctx.fillStyle = PAPER;
  disc(ctx, b.x, cy, r);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ring(ctx, b.x, cy, r);
  ctx.fillStyle = INK;
  const spin = (b.x + b.y) * 0.05;
  paintPentagon(ctx, b.x, cy, r * 0.38, spin);
  for (let i = 0; i < 5; i++) {
    const a = spin + (i / 5) * Math.PI * 2;
    disc(ctx, b.x + Math.cos(a) * r * 0.78, cy + Math.sin(a) * r * 0.78, r * 0.16);
  }
}

// ---------------------------------------------------------------------
// Crowd band and the goal moment
// ---------------------------------------------------------------------

export function drawCrowd(ctx, m, t, width) {
  const h = 40;
  ctx.fillStyle = m.crowdFlash > 0.3 ? '#8a6a16' : '#1d2a44';
  ctx.fillRect(0, 0, width, h);
  const excitement = m.crowd / 100 + m.crowdFlash * 0.8;
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 90; i++) {
      const x = (i / 90) * width + Math.sin(i * 12.9898 + row * 4) * 3 + row * 5;
      const bounce = Math.abs(Math.sin(t * (2.2 + excitement * 6) + i * 1.7 + row)) * (2 + excitement * 8);
      const y = h - 8 - row * 13 - bounce * (row ? 0.6 : 1);
      ctx.fillStyle = CROWD_COLOURS[i % CROWD_COLOURS.length];
      disc(ctx, x, y, 3.4);
      ctx.fillRect(x - 3, y + 3, 6, 5);
    }
  }
}

function paintConfetti(ctx, t) {
  for (let i = 0; i < 90; i++) {
    const fx = (i * 97 + t * 150) % PITCH_W;
    const fy = ((i * 61 + t * 220) % (PITCH_H - 60)) + 20;
    ctx.fillStyle = CONFETTI_COLOURS[i % CONFETTI_COLOURS.length];
    ctx.save();
    ctx.translate(fx, fy);
    ctx.rotate(t * 3 + i);
    ctx.fillRect(-3, -5, 6, 10);
    ctx.restore();
  }
}

export function drawGoalBanner(ctx, m, t) {
  if (m.goalBanner <= 0) return;
  const w = 520;
  const h = 104;
  const x = PITCH_W / 2 - w / 2;
  const y = 118;
  ctx.fillStyle = m.goalFor ? 'rgba(10,84,78,0.94)' : 'rgba(124,29,18,0.94)';
  roundedBox(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 3;
  roundedBox(ctx, x, y, w, h, 14);
  ctx.stroke();

  ctx.fillStyle = PAPER;
  ctx.textAlign = 'center';
  ctx.font = '900 52px system-ui, sans-serif';
  ctx.fillText(m.goalFor ? (m.callHonoured ? 'GOAL! ×2' : 'GOAL!') : 'GOAL CONCEDED', PITCH_W / 2, y + 56);

  ctx.font = 'bold 21px system-ui, sans-serif';
  ctx.fillStyle = GOLD;
  const sub = m.scorer
    ? `${m.scorer.name} — ${m.scoreFor}–${m.scoreAgainst} at ${Math.floor(m.clock)}'${m.callHonoured ? ' · CALL HONOURED' : ''}`
    : `${m.scoreFor}–${m.scoreAgainst}`;
  ctx.fillText(sub, PITCH_W / 2, y + 86);
  ctx.textAlign = 'left';

  if (m.goalFor) paintConfetti(ctx, t);
}

export { laneOf };
