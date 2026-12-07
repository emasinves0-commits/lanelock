// pitch-renderer.js — draws the match: marked pitch, readable kits,
// a ball that reads at speed, and a crowd that reacts.
//
// Everything is canvas vector drawing (no image assets): mowing stripes,
// centre circle, boxes, penalty spots, corner arcs, goals with nets.
// Kestrel wear teal with cream trim; the rival wears their club colour.
// The ball grows a shadow as it rises, so a shot visibly lifts. When a
// goal goes in, the crowd band flashes and confetti falls — the crowd
// reacts to the ball crossing the line, not to a button press.

import { PITCH_W, PITCH_H, GOAL_H, laneOf } from './pitch-engine.js';

export function drawPitch(ctx, m, laneRead, t) {
  // mowing stripes
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = i % 2 ? '#2e7d43' : '#35934f';
    ctx.fillRect((PITCH_W / 12) * i, 0, PITCH_W / 12, PITCH_H);
  }
  // lane corridors tinted by opponent read — the solved lane visibly darkens
  const laneY = { LEFT: 0, CENTRE: PITCH_H / 3, RIGHT: (PITCH_H * 2) / 3 };
  for (const name of ['LEFT', 'CENTRE', 'RIGHT']) {
    const read = laneRead[name];
    ctx.fillStyle = `rgba(178,44,32,${(read / 100) * 0.20})`;
    ctx.fillRect(0, laneY[name], PITCH_W, PITCH_H / 3);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(`${name} READ ${Math.round(read)}%`, 12, laneY[name] + 20);
  }
  // markings
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  ctx.strokeRect(18, 18, PITCH_W - 36, PITCH_H - 36);
  line(ctx, PITCH_W / 2, 18, PITCH_W / 2, PITCH_H - 18);
  circle(ctx, PITCH_W / 2, PITCH_H / 2, 74);
  dot(ctx, PITCH_W / 2, PITCH_H / 2, 4);
  // boxes
  ctx.strokeRect(18, PITCH_H / 2 - 150, 150, 300);
  ctx.strokeRect(PITCH_W - 168, PITCH_H / 2 - 150, 150, 300);
  ctx.strokeRect(18, PITCH_H / 2 - 74, 60, 148);
  ctx.strokeRect(PITCH_W - 78, PITCH_H / 2 - 74, 60, 148);
  dot(ctx, 118, PITCH_H / 2, 4);
  dot(ctx, PITCH_W - 118, PITCH_H / 2, 4);
  arc(ctx, 168, PITCH_H / 2, 58, -0.9, 0.9);
  arc(ctx, PITCH_W - 168, PITCH_H / 2, 58, Math.PI - 0.9, Math.PI + 0.9);
  // corners
  arc(ctx, 18, 18, 16, 0, Math.PI / 2);
  arc(ctx, PITCH_W - 18, 18, 16, Math.PI / 2, Math.PI);
  arc(ctx, PITCH_W - 18, PITCH_H - 18, 16, Math.PI, Math.PI * 1.5);
  arc(ctx, 18, PITCH_H - 18, 16, Math.PI * 1.5, Math.PI * 2);
  drawGoal(ctx, 4, true);
  drawGoal(ctx, PITCH_W - 16, false);
}

function drawGoal(ctx, x, left) {
  const y = PITCH_H / 2 - GOAL_H / 2;
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(x, y, 12, GOAL_H);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, 12, GOAL_H);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 6; i++) line(ctx, x, y + (GOAL_H / 6) * i, x + 12, y + (GOAL_H / 6) * i);
}

export function drawPlayers(ctx, m, t) {
  for (const p of [...m.away, ...m.home]) {
    const home = p.team === 'home';
    const kit = home ? '#0f7a72' : m.rivalColour || '#b8452e';
    const trim = home ? '#f3e9c8' : '#ffffff';
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ellipse(ctx, p.x, p.y + 13, 11, 4);
    // body
    ctx.fillStyle = kit;
    circleFill(ctx, p.x, p.y, 11);
    ctx.strokeStyle = trim;
    ctx.lineWidth = 2;
    circleStroke(ctx, p.x, p.y, 11);
    // head
    ctx.fillStyle = '#e8b98a';
    circleFill(ctx, p.x, p.y - 3, 5);
    // number
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 9px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(p.idx + 1), p.x, p.y + 7);
    ctx.textAlign = 'left';
    // controlled marker
    if (p === m.controlled && !m.demo) {
      ctx.strokeStyle = '#ffd83d';
      ctx.lineWidth = 2.5;
      circleStroke(ctx, p.x, p.y, 16 + Math.sin(t * 6) * 1.5);
    }
    // stamina tick
    if (home && p.stamina < 45) {
      ctx.fillStyle = p.stamina < 28 ? '#ff5d47' : '#ffb84d';
      ctx.fillRect(p.x - 10, p.y - 20, 20 * (p.stamina / 100), 3);
    }
  }
}

export function drawBall(ctx, m) {
  const b = m.ball;
  const lift = Math.min(26, b.z * 0.16);
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ellipse(ctx, b.x, b.y + 6 + lift * 0.4, 8 + lift * 0.25, 3.5);
  const r = 7 + lift * 0.22;
  ctx.fillStyle = '#ffffff';
  circleFill(ctx, b.x, b.y - lift, r);
  ctx.fillStyle = '#1c2430';
  circleFill(ctx, b.x, b.y - lift, r * 0.42);
  ctx.strokeStyle = '#1c2430';
  ctx.lineWidth = 1.4;
  circleStroke(ctx, b.x, b.y - lift, r);
}

// Crowd band: a strip of dots that surge on goals; confetti on a Kestrel goal.
export function drawCrowd(ctx, m, t, width) {
  const h = 34;
  ctx.fillStyle = m.crowdFlash > 0.3 ? '#7a5b12' : '#22304a';
  ctx.fillRect(0, 0, width, h);
  const excitement = m.crowd / 100 + m.crowdFlash * 0.7;
  for (let i = 0; i < 110; i++) {
    const x = (i / 110) * width + Math.sin(i * 12.9898) * 3;
    const bounce = Math.abs(Math.sin(t * (2 + excitement * 6) + i * 1.7)) * (2 + excitement * 7);
    ctx.fillStyle = ['#f3e9c8', '#0f7a72', '#e8b98a', '#d96b4f'][i % 4];
    circleFill(ctx, x, h - 6 - bounce, 2.6);
  }
  if (m.goalBanner > 0) {
    ctx.fillStyle = m.goalFor ? 'rgba(15,122,114,0.92)' : 'rgba(140,40,28,0.92)';
    ctx.fillRect(width / 2 - 190, 44, 380, 54);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(m.goalFor ? 'GOAL — KESTREL!' : 'GOAL CONCEDED', width / 2, 82);
    ctx.textAlign = 'left';
    if (m.goalFor) {
      for (let i = 0; i < 46; i++) {
        const fx = ((i * 97 + t * 140) % width);
        const fy = 40 + ((i * 53 + t * 190) % 170);
        ctx.fillStyle = ['#ffd83d', '#0f7a72', '#f3e9c8', '#d96b4f'][i % 4];
        ctx.fillRect(fx, fy, 5, 8);
      }
    }
  }
}

function line(ctx, x1, y1, x2, y2) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
function circle(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke(); }
function circleStroke(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke(); }
function circleFill(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
function dot(ctx, x, y, r) { ctx.fillStyle = 'rgba(255,255,255,0.92)'; circleFill(ctx, x, y, r); }
function arc(ctx, x, y, r, a1, a2) { ctx.beginPath(); ctx.arc(x, y, r, a1, a2); ctx.stroke(); }
function ellipse(ctx, x, y, rx, ry) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); }

export { laneOf };
