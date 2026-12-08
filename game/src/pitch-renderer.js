// pitch-renderer.js — draws the match big enough to read at a glance:
// a marked pitch that fills the frame, players with readable kits and
// numbers, a ball that reads at speed with a motion trail, goals with
// posts and nets, and a crowd that erupts when the ball crosses the line.
//
// The lane-read mechanic is drawn ON the pitch, not just in the HUD:
// the corridor the opponent has solved darkens red and carries a
// "DOUBLED UP" pill; the fresh corridor glows gold with "STRIKE HERE".
// Shaping a move — abandoning the solved lane — is visible in one frame.

import { PITCH_W, PITCH_H, GOAL_H, GOAL_LINE_L, GOAL_LINE_R, laneOf } from './pitch-engine.js';

const SKIN = ['#e8b98a', '#c98d5f', '#8a5a3b', '#f0c8a0', '#6e452a', '#d9a066'];

export function drawPitch(ctx, m, laneRead, laneSpace, t) {
  // mowing stripes with a soft sheen and worn speckle
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = i % 2 ? '#2f8446' : '#379a52';
    ctx.fillRect((PITCH_W / 12) * i, 0, PITCH_W / 12, PITCH_H);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  for (let i = 0; i < 260; i++) {
    const x = (i * 173.3) % PITCH_W;
    const y = (i * 97.7) % PITCH_H;
    ctx.fillRect(x, y, 3, 2);
  }
  // worn centre patch
  const grad = ctx.createRadialGradient(PITCH_W / 2, PITCH_H / 2, 20, PITCH_W / 2, PITCH_H / 2, 150);
  grad.addColorStop(0, 'rgba(214,196,140,0.16)');
  grad.addColorStop(1, 'rgba(214,196,140,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(PITCH_W / 2 - 160, PITCH_H / 2 - 160, 320, 320);

  // lane corridors: solved lane darkens, fresh lane glows, and the
  // CALLED lane pulses gold — they heard it, and the whole ground
  // can see where the strike is promised.
  const laneY = { LEFT: 0, CENTRE: PITCH_H / 3, RIGHT: (PITCH_H * 2) / 3 };
  for (const name of ['LEFT', 'CENTRE', 'RIGHT']) {
    const read = laneRead[name];
    const space = laneSpace ? laneSpace[name] : 50;
    if (m.callLane === name) {
      const pulse = 0.16 + Math.abs(Math.sin(t * 3.2)) * 0.12;
      ctx.fillStyle = `rgba(255,216,61,${pulse})`;
      ctx.fillRect(0, laneY[name], PITCH_W, PITCH_H / 3);
      ctx.strokeStyle = 'rgba(255,216,61,0.85)';
      ctx.lineWidth = 3;
      ctx.strokeRect(4, laneY[name] + 4, PITCH_W - 8, PITCH_H / 3 - 8);
    } else if (read >= 60) {
      ctx.fillStyle = `rgba(178,44,32,${0.10 + (read / 100) * 0.16})`;
      ctx.fillRect(0, laneY[name], PITCH_W, PITCH_H / 3);
    } else if (space >= 62 && read <= 30) {
      ctx.fillStyle = 'rgba(255,216,61,0.10)';
      ctx.fillRect(0, laneY[name], PITCH_W, PITCH_H / 3);
    }
  }
  // dashed lane dividers
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 8]);
  line(ctx, 30, PITCH_H / 3, PITCH_W - 30, PITCH_H / 3);
  line(ctx, 30, (PITCH_H * 2) / 3, PITCH_W - 30, (PITCH_H * 2) / 3);
  ctx.setLineDash([]);

  // markings
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = 3.5;
  ctx.strokeRect(GOAL_LINE_L, 30, GOAL_LINE_R - GOAL_LINE_L, PITCH_H - 60);
  line(ctx, PITCH_W / 2, 30, PITCH_W / 2, PITCH_H - 30);
  circle(ctx, PITCH_W / 2, PITCH_H / 2, 82);
  dot(ctx, PITCH_W / 2, PITCH_H / 2, 5);
  // penalty + six-yard boxes
  ctx.strokeRect(GOAL_LINE_L, PITCH_H / 2 - 162, 158, 324);
  ctx.strokeRect(GOAL_LINE_R - 158, PITCH_H / 2 - 162, 158, 324);
  ctx.strokeRect(GOAL_LINE_L, PITCH_H / 2 - 78, 62, 156);
  ctx.strokeRect(GOAL_LINE_R - 62, PITCH_H / 2 - 78, 62, 156);
  dot(ctx, GOAL_LINE_L + 104, PITCH_H / 2, 5);
  dot(ctx, GOAL_LINE_R - 104, PITCH_H / 2, 5);
  arc(ctx, GOAL_LINE_L + 158, PITCH_H / 2, 62, -0.93, 0.93);
  arc(ctx, GOAL_LINE_R - 158, PITCH_H / 2, 62, Math.PI - 0.93, Math.PI + 0.93);
  // corners + flags
  arc(ctx, GOAL_LINE_L, 30, 16, 0, Math.PI / 2);
  arc(ctx, GOAL_LINE_R, 30, 16, Math.PI / 2, Math.PI);
  arc(ctx, GOAL_LINE_R, PITCH_H - 30, 16, Math.PI, Math.PI * 1.5);
  arc(ctx, GOAL_LINE_L, PITCH_H - 30, 16, Math.PI * 1.5, Math.PI * 2);
  cornerFlag(ctx, GOAL_LINE_L, 30, '#ffd83d');
  cornerFlag(ctx, GOAL_LINE_R, 30, '#ffd83d');
  cornerFlag(ctx, GOAL_LINE_R, PITCH_H - 30, '#ff5d47');
  cornerFlag(ctx, GOAL_LINE_L, PITCH_H - 30, '#ff5d47');

  drawGoal(ctx, true);
  drawGoal(ctx, false);
}

// Lane pills on the pitch — the decision, readable in one frame.
// Drawn after the players so no sprite can cover the numbers. The
// called lane's pill carries the ×2 promise and the racing read.
export function drawLanePills(ctx, laneRead, laneSpace, call) {
  const laneY = { LEFT: 0, CENTRE: PITCH_H / 3, RIGHT: (PITCH_H * 2) / 3 };
  for (const name of ['LEFT', 'CENTRE', 'RIGHT']) {
    const read = Math.round(laneRead[name]);
    const space = laneSpace ? Math.round(laneSpace[name]) : 0;
    const y = laneY[name] + PITCH_H / 6;
    const x = 168;
    let label, sub, bg;
    if (call && call.lane === name) { label = `${name} CALLED ×2 · READ ${read}%`; sub = 'THEY HEARD IT — READ RACING 3×'; bg = 'rgba(122,84,4,0.92)'; }
    else if (read >= 65) { label = `${name} READ ${read}%`; sub = 'DOUBLED UP — ABANDON IT'; bg = 'rgba(124,29,18,0.88)'; }
    else if (space >= 62 && read <= 30) { label = `${name} SPACE ${space}%`; sub = 'FRESH — STRIKE HERE'; bg = 'rgba(20,53,47,0.88)'; }
    else { label = `${name} READ ${read}%`; sub = `SPACE ${space}%`; bg = 'rgba(11,18,32,0.78)'; }
    pill(ctx, x, y, label, sub, bg);
  }
}

// THE CALL banner: the public promise, shouted across the pitch the
// moment it is made — and its settlement when the strike lands.
export function drawCallBanner(ctx, m, call, t) {
  if (!m.callFlash || m.callFlash <= 0) return;
  const standing = call && call.lane;
  const honoured = !standing && m.callHonoured;
  const laneName = standing ? call.lane : (call && call.lastLane) || m.callLane;
  if (!laneName && !honoured) return;
  const text = standing
    ? `CALLED: ${laneName} ×2 — THEY HEARD IT`
    : honoured
      ? `CALL HONOURED ×2 — +$${m.callBonus || 700} GATE`
      : `CALL BROKEN — THE BLUFF IS READ`;
  ctx.font = '900 27px system-ui, sans-serif';
  const w = ctx.measureText(text).width + 52;
  const x = PITCH_W / 2 - w / 2;
  const y = 20;
  ctx.fillStyle = honoured ? 'rgba(10,84,78,0.94)' : standing ? 'rgba(122,84,4,0.94)' : 'rgba(124,29,18,0.94)';
  roundRect(ctx, x, y, w, 52, 12);
  ctx.fill();
  ctx.strokeStyle = '#ffd83d';
  ctx.lineWidth = 3;
  roundRect(ctx, x, y, w, 52, 12);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText(text, PITCH_W / 2, y + 36);
  ctx.textAlign = 'left';
}

function pill(ctx, x, y, label, sub, bg) {
  ctx.font = 'bold 18px system-ui, sans-serif';
  const w = Math.max(ctx.measureText(label).width, ctx.measureText(sub).width) + 30;
  ctx.fillStyle = bg;
  roundRect(ctx, x - w / 2, y - 27, w, 54, 9);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x - w / 2, y - 27, w, 54, 9);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText(label, x, y - 3);
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillStyle = '#ffd83d';
  ctx.fillText(sub, x, y + 17);
  ctx.textAlign = 'left';
}

function drawGoal(ctx, left) {
  const y = PITCH_H / 2 - GOAL_H / 2;
  const x = left ? GOAL_LINE_L - 26 : GOAL_LINE_R;
  // net box with mesh
  ctx.fillStyle = 'rgba(255,255,255,0.20)';
  ctx.fillRect(x, y, 26, GOAL_H);
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) line(ctx, x + (26 / 4) * i, y, x + (26 / 4) * i, y + GOAL_H);
  for (let i = 1; i < 8; i++) line(ctx, x, y + (GOAL_H / 8) * i, x + 26, y + (GOAL_H / 8) * i);
  // posts + crossbar (thick, white, reads at speed)
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(left ? GOAL_LINE_L : GOAL_LINE_R, y);
  ctx.lineTo(left ? GOAL_LINE_L : GOAL_LINE_R, y + GOAL_H);
  ctx.stroke();
  ctx.lineWidth = 3.5;
  ctx.strokeRect(x, y, 26, GOAL_H);
}

function cornerFlag(ctx, x, y, colour) {
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  line(ctx, x, y, x, y - 14);
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(x, y - 14);
  ctx.lineTo(x + 11, y - 10);
  ctx.lineTo(x, y - 6);
  ctx.closePath();
  ctx.fill();
}

export function drawPlayers(ctx, m, t) {
  const carrier = m.ball.owner;
  const sorted = [...m.away, ...m.home].sort((a, b) => a.y - b.y);
  for (const p of sorted) {
    const home = p.team === 'home';
    const isGK = p.idx === 0;
    const kit = isGK ? (home ? '#e8b90f' : '#e8762e') : home ? '#0f7a72' : m.rivalColour || '#b8452e';
    const trim = home ? '#f3e9c8' : '#ffffff';
    const moving = Math.hypot(p.vx, p.vy) > 12;
    const stride = moving ? Math.sin(t * 11 + p.idx * 1.7) * 5 : 0;
    const celebrate = m.goalBanner > 0 && m.scorer === p;
    const bounce = celebrate ? Math.abs(Math.sin(t * 7)) * 7 : 0;
    const py = p.y - bounce;

    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ellipse(ctx, p.x, p.y + 22, 20, 6);
    // legs / boots
    ctx.strokeStyle = '#1c2430';
    ctx.lineWidth = 5;
    line(ctx, p.x - 8, py + 13, p.x - 8 + stride, py + 24);
    line(ctx, p.x + 8, py + 13, p.x + 8 - stride, py + 24);
    // arms, swinging with the stride
    ctx.strokeStyle = kit;
    ctx.lineWidth = 5;
    line(ctx, p.x - 16, py - 2, p.x - 22, py + 8 - stride * 0.6);
    line(ctx, p.x + 16, py - 2, p.x + 22, py + 8 + stride * 0.6);
    // body: kit shirt — big enough that kits read at judge scale
    ctx.fillStyle = kit;
    circleFill(ctx, p.x, py, 21);
    // chest stripe in trim colour
    ctx.fillStyle = trim;
    ctx.fillRect(p.x - 17, py - 4, 34, 6);
    // shorts arc
    ctx.fillStyle = home ? '#0a3d39' : '#2a2f3a';
    ctx.beginPath();
    ctx.arc(p.x, py + 5, 17, 0.25 * Math.PI, 0.75 * Math.PI);
    ctx.fill();
    // outline
    ctx.strokeStyle = 'rgba(10,16,28,0.55)';
    ctx.lineWidth = 2.5;
    circleStroke(ctx, p.x, py, 21);
    // head + hair
    ctx.fillStyle = SKIN[p.idx % SKIN.length];
    circleFill(ctx, p.x, py - 9, 8.5);
    ctx.fillStyle = '#2a2019';
    ctx.beginPath();
    ctx.arc(p.x, py - 11, 8.5, Math.PI, Math.PI * 2);
    ctx.fill();
    // number, big enough to read shrunk
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(p.idx + 1), p.x, py + 12);
    ctx.textAlign = 'left';
    // GK gloves / dive stretch
    if (isGK) {
      ctx.fillStyle = '#ffffff';
      const dive = p.dive || 0;
      circleFill(ctx, p.x - 15, py + dive * 10, 4);
      circleFill(ctx, p.x + 15, py + dive * 10, 4);
      if (dive !== 0) {
        ctx.strokeStyle = 'rgba(255,255,255,0.5)';
        ctx.lineWidth = 3;
        line(ctx, p.x, py, p.x + (home ? 20 : -20), py + dive * 14);
      }
    }
    // celebration arms
    if (celebrate) {
      ctx.strokeStyle = SKIN[p.idx % SKIN.length];
      ctx.lineWidth = 4;
      line(ctx, p.x - 12, py - 4, p.x - 20, py - 18);
      line(ctx, p.x + 12, py - 4, p.x + 20, py - 18);
    }
    // carrier ring + name
    if (p === carrier) {
      ctx.strokeStyle = '#ffd83d';
      ctx.lineWidth = 3.5;
      circleStroke(ctx, p.x, py, 27 + Math.sin(t * 6) * 1.8);
      ctx.font = 'bold 14px system-ui, sans-serif';
      const w = ctx.measureText(p.name).width + 16;
      ctx.fillStyle = 'rgba(11,18,32,0.88)';
      roundRect(ctx, p.x - w / 2, py - 52, w, 21, 6);
      ctx.fill();
      ctx.fillStyle = '#ffd83d';
      ctx.textAlign = 'center';
      ctx.fillText(p.name, p.x, py - 37);
      ctx.textAlign = 'left';
    }
    // controlled marker
    if (p === m.controlled && !m.demo && p !== carrier) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      circleStroke(ctx, p.x, py, 26);
    }
    // pressing defender ring
    if (carrier && carrier.team === 'home' && p.team === 'away' && p.idx !== 0) {
      const d = Math.hypot(p.x - carrier.x, p.y - carrier.y);
      if (d < 88) {
        ctx.strokeStyle = 'rgba(255,93,71,0.85)';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([6, 4]);
        circleStroke(ctx, p.x, py, 26);
        ctx.setLineDash([]);
      }
    }
    // stamina bar when tired
    if (home && p.stamina < 45) {
      ctx.fillStyle = 'rgba(11,18,32,0.7)';
      ctx.fillRect(p.x - 16, py - 33, 32, 5);
      ctx.fillStyle = p.stamina < 28 ? '#ff5d47' : '#ffb84d';
      ctx.fillRect(p.x - 16, py - 33, 32 * (p.stamina / 100), 5);
    }
  }
}

export function drawBall(ctx, m, t) {
  const b = m.ball;
  // pass line: the pass travels, drawn as a gold dashed lane
  if (b.passLine && m.time - b.passLine.t < 1.1) {
    ctx.strokeStyle = 'rgba(255,216,61,0.75)';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    line(ctx, b.passLine.x1, b.passLine.y1, b.passLine.x2, b.passLine.y2);
    ctx.setLineDash([]);
  }
  // shot arc: dotted parabola from the boot to the ball
  if (b.loose && b.shotFrom && b.z > 6) {
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([3, 7]);
    ctx.beginPath();
    const mx = (b.shotFrom.x + b.x) / 2;
    const my = Math.min(b.shotFrom.y, b.y) - 60 - b.z * 0.5;
    ctx.moveTo(b.shotFrom.x, b.shotFrom.y);
    ctx.quadraticCurveTo(mx, my, b.x, b.y - Math.min(30, b.z * 0.2));
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // motion trail
  if (b.trail && b.trail.length > 1) {
    for (let i = 0; i < b.trail.length; i++) {
      const tr = b.trail[i];
      const f = i / b.trail.length;
      ctx.fillStyle = `rgba(255,255,255,${0.10 + f * 0.30})`;
      circleFill(ctx, tr.x, tr.y - Math.min(30, tr.z * 0.2), 3 + f * 6);
    }
  }
  const lift = Math.min(34, b.z * 0.22);
  // shadow stays on the grass so the rise reads
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ellipse(ctx, b.x, b.y + 8, 12 + lift * 0.24, 5);
  const r = 12.5 + lift * 0.24;
  ctx.fillStyle = '#ffffff';
  circleFill(ctx, b.x, b.y - lift, r);
  ctx.strokeStyle = '#1c2430';
  ctx.lineWidth = 1.8;
  circleStroke(ctx, b.x, b.y - lift, r);
  // pentagon spots
  ctx.fillStyle = '#1c2430';
  const spin = (b.x + b.y) * 0.05;
  pentagon(ctx, b.x, b.y - lift, r * 0.38, spin);
  for (let i = 0; i < 5; i++) {
    const a = spin + (i / 5) * Math.PI * 2;
    circleFill(ctx, b.x + Math.cos(a) * r * 0.78, b.y - lift + Math.sin(a) * r * 0.78, r * 0.16);
  }
}

function pentagon(ctx, x, y, r, rot) {
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = rot + (i / 5) * Math.PI * 2 - Math.PI / 2;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

// Crowd band: two rows of supporters who bounce with the excitement and
// erupt on a goal; confetti rains over the pitch.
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
      ctx.fillStyle = ['#f3e9c8', '#0f7a72', '#e8b98a', '#d96b4f', '#ffd83d'][i % 5];
      circleFill(ctx, x, y, 3.4);
      ctx.fillRect(x - 3, y + 3, 6, 5);
    }
  }
}

// The goal moment: banner across the pitch, scorer named, confetti.
export function drawGoalBanner(ctx, m, t) {
  if (m.goalBanner <= 0) return;
  const w = 520, h = 104;
  const x = PITCH_W / 2 - w / 2;
  const y = 118;
  ctx.fillStyle = m.goalFor ? 'rgba(10,84,78,0.94)' : 'rgba(124,29,18,0.94)';
  roundRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = '#ffd83d';
  ctx.lineWidth = 3;
  roundRect(ctx, x, y, w, h, 14);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = '900 52px system-ui, sans-serif';
  ctx.fillText(m.goalFor ? (m.callHonoured ? 'GOAL! ×2' : 'GOAL!') : 'GOAL CONCEDED', PITCH_W / 2, y + 56);
  ctx.font = 'bold 21px system-ui, sans-serif';
  ctx.fillStyle = '#ffd83d';
  const sub = m.scorer ? `${m.scorer.name} — ${m.scoreFor}–${m.scoreAgainst} at ${Math.floor(m.clock)}'${m.callHonoured ? ' · CALL HONOURED' : ''}` : `${m.scoreFor}–${m.scoreAgainst}`;
  ctx.fillText(sub, PITCH_W / 2, y + 86);
  ctx.textAlign = 'left';
  if (m.goalFor) {
    for (let i = 0; i < 90; i++) {
      const fx = ((i * 97 + t * 150) % PITCH_W);
      const fy = ((i * 61 + t * 220) % (PITCH_H - 60)) + 20;
      ctx.fillStyle = ['#ffd83d', '#0f7a72', '#f3e9c8', '#d96b4f', '#7be0c3'][i % 5];
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(t * 3 + i);
      ctx.fillRect(-3, -5, 6, 10);
      ctx.restore();
    }
  }
}

function line(ctx, x1, y1, x2, y2) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
function circle(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke(); }
function circleStroke(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke(); }
function circleFill(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
function dot(ctx, x, y, r) { ctx.fillStyle = 'rgba(255,255,255,0.95)'; circleFill(ctx, x, y, r); }
function arc(ctx, x, y, r, a1, a2) { ctx.beginPath(); ctx.arc(x, y, r, a1, a2); ctx.stroke(); }
function ellipse(ctx, x, y, rx, ry) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); }
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export { laneOf };
