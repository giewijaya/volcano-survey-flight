// Emberline Survey — canvas renderer.
// A chase view over a volcanic island: perspective terrain bands, a smoking
// caldera on the horizon, glowing scan rings, sensor vents, ash plumes and
// a twin-float survey plane with lit instruments. Everything is drawn with
// paths and gradients — no image assets — so screenshots are real renders of
// this code and the game loads with zero network requests.

import { SECTORS, nextObjective, dropPrediction, altitudeFeet, speedKnots } from './sim.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;
const HORIZON = 312;

function hash(n) {
  let x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

// Project a world point (x: -1..1 across the route, y: 0 ground..1 high,
// z: absolute distance along the sector) into screen space.
export function project(game, x, y, z) {
  const p = game.player;
  const rel = z - p.dist;
  if (rel < -60) return null;
  const scale = 540 / (Math.max(rel, -40) + 540);
  return {
    x: VIEW_W / 2 + (x - p.x * 0.60) * scale * 590,
    y: HORIZON + (p.y - y) * scale * 455 + (1 - scale) * 26 + Math.pow(scale, 3) * 175,
    scale,
    rel,
  };
}

export function drawScene(ctx, game, fx) {
  const sector = SECTORS[game.sectorIndex];
  const p = game.player;
  ctx.save();
  if (game.shake > 0) {
    const s = game.shake * 9;
    ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }
  drawSky(ctx, game, sector, fx.time);
  drawVolcano(ctx, game, sector, fx.time);
  drawTerrain(ctx, game, sector);
  drawClouds(ctx, game, sector, fx.time);

  // Far-to-near so nearer objects paint over distant ones.
  const visible = game.objects
    .filter((o) => o.z - p.dist > -80 && o.z - p.dist < 2600)
    .sort((a, b) => b.z - a.z);
  for (const o of visible) drawObject(ctx, game, sector, o, fx.time);
  drawPods(ctx, game);
  drawDropReticle(ctx, game, fx.time);
  drawPlaneShadow(ctx, game);
  drawPlane(ctx, game, fx.time);
  drawParticles(ctx, fx.particles);
  ctx.restore();

  if (game.flash > 0) {
    ctx.fillStyle = `rgba(255,64,32,${(game.flash * 0.22).toFixed(3)})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  if (fx.showHud) drawHud(ctx, game, sector, fx);
  drawFloaters(ctx, fx.floaters);
}

function drawSky(ctx, game, sector, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, HORIZON + 60);
  grad.addColorStop(0, sector.sky[0]);
  grad.addColorStop(0.62, sector.sky[1]);
  grad.addColorStop(1, sector.sky[2]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Sun with a soft halo, drifting slowly against the player's bank.
  const sunX = VIEW_W * 0.78 - game.player.x * 46;
  const sunY = game.sectorIndex === 2 ? HORIZON - 64 : 104;
  const halo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 190);
  halo.addColorStop(0, 'rgba(255,246,200,0.95)');
  halo.addColorStop(0.25, 'rgba(255,224,150,0.45)');
  halo.addColorStop(1, 'rgba(255,224,150,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
  ctx.fillStyle = sector.sun;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 34, 0, Math.PI * 2);
  ctx.fill();

  // Distant island silhouettes on the sea line.
  ctx.fillStyle = 'rgba(38,64,84,0.35)';
  for (let i = 0; i < 5; i++) {
    const baseX = ((i * 331 + 90 - game.player.dist * 0.012) % 1500 + 1500) % 1500 - 110;
    const w = 190 + hash(i * 7 + game.sectorIndex) * 180;
    const h = 26 + hash(i * 13) * 40;
    ctx.beginPath();
    ctx.moveTo(baseX - w / 2, HORIZON + 4);
    ctx.quadraticCurveTo(baseX, HORIZON - h, baseX + w / 2, HORIZON + 4);
    ctx.closePath();
    ctx.fill();
  }
  void time;
}

function drawVolcano(ctx, game, sector, time) {
  const p = game.player;
  const cx = VIEW_W * 0.30 - p.x * 70;
  const baseY = HORIZON + 8;
  const peakY = HORIZON - 196;
  const halfW = 330;

  // Main cone with shaded faces.
  ctx.beginPath();
  ctx.moveTo(cx - halfW, baseY);
  ctx.lineTo(cx - 44, peakY + 16);
  ctx.lineTo(cx + 44, peakY + 16);
  ctx.lineTo(cx + halfW, baseY);
  ctx.closePath();
  const cone = ctx.createLinearGradient(cx - halfW, 0, cx + halfW, 0);
  cone.addColorStop(0, sector.rock);
  cone.addColorStop(0.52, '#7a5c4c');
  cone.addColorStop(1, '#3d3330');
  ctx.fillStyle = cone;
  ctx.fill();

  // Ash gullies running down the flanks.
  ctx.strokeStyle = 'rgba(30,24,22,0.35)';
  ctx.lineWidth = 5;
  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue;
    ctx.beginPath();
    ctx.moveTo(cx + i * 13, peakY + 26);
    ctx.quadraticCurveTo(cx + i * 52, peakY + 96, cx + i * 88, baseY - 4);
    ctx.stroke();
  }

  // Lava lake in the crater and a glowing river down the near face.
  const lavaPulse = 0.75 + Math.sin(time * 2.2) * 0.25;
  ctx.fillStyle = sector.lava;
  ctx.globalAlpha = lavaPulse;
  ctx.beginPath();
  ctx.ellipse(cx, peakY + 17, 46, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = sector.lava;
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx + 8, peakY + 24);
  ctx.quadraticCurveTo(cx + 34, peakY + 92, cx + 18, peakY + 150);
  ctx.quadraticCurveTo(cx + 6, peakY + 182, cx + 30, baseY - 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,214,120,0.9)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(cx + 8, peakY + 24);
  ctx.quadraticCurveTo(cx + 34, peakY + 92, cx + 18, peakY + 150);
  ctx.stroke();

  // Smoke column: stacked soft puffs leaning with the wind.
  for (let i = 0; i < 9; i++) {
    const t = (time * 0.14 + i / 9) % 1;
    const px = cx + t * 150 + Math.sin(time + i) * 9;
    const py = peakY - 8 - t * 128;
    const r = 20 + t * 52;
    ctx.fillStyle = `rgba(88,80,86,${(0.34 * (1 - t)).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTerrain(ctx, game, sector) {
  const p = game.player;
  // Sea base, then perspective land bands scrolling toward the camera.
  const seaGrad = ctx.createLinearGradient(0, HORIZON, 0, VIEW_H);
  seaGrad.addColorStop(0, sector.sea);
  seaGrad.addColorStop(1, '#123f57');
  ctx.fillStyle = seaGrad;
  ctx.fillRect(0, HORIZON, VIEW_W, VIEW_H - HORIZON);

  const band = 130;
  const first = Math.floor(p.dist / band) - 1;
  for (let i = 26; i >= 0; i--) {
    const idx = first + i;
    const z0 = idx * band;
    const z1 = z0 + band;
    const a = project(game, 0, 0, z0);
    const b = project(game, 0, 0, z1);
    if (!a || !b) continue;
    // Island width swells and narrows along the route.
    const width = 1.55 + Math.sin(idx * 0.42 + game.sectorIndex * 2) * 0.55;
    const corners = [
      project(game, -width, 0, z0), project(game, width, 0, z0),
      project(game, width, 0, z1), project(game, -width, 0, z1),
    ];
    if (corners.some((c) => !c)) continue;
    const shade = idx % 2 === 0;
    ctx.fillStyle = shade ? sector.land : shadeColor(sector.land, -14);
    ctx.beginPath();
    ctx.moveTo(corners[0].x, corners[0].y);
    ctx.lineTo(corners[1].x, corners[1].y);
    ctx.lineTo(corners[2].x, corners[2].y);
    ctx.lineTo(corners[3].x, corners[3].y);
    ctx.closePath();
    ctx.fill();

    // Beach rim and a lava stream wandering across some bands.
    ctx.strokeStyle = 'rgba(244,222,168,0.5)';
    ctx.lineWidth = Math.max(1, a.scale * 4);
    ctx.beginPath();
    ctx.moveTo(corners[0].x, corners[0].y);
    ctx.lineTo(corners[3].x, corners[3].y);
    ctx.moveTo(corners[1].x, corners[1].y);
    ctx.lineTo(corners[2].x, corners[2].y);
    ctx.stroke();
    if (hash(idx * 3.7) > 0.55) {
      const lx = Math.sin(idx * 0.9) * 0.9;
      const p0 = project(game, lx, 0, z0);
      const p1 = project(game, lx + 0.24, 0, z1);
      if (p0 && p1) {
        ctx.strokeStyle = sector.lava;
        ctx.globalAlpha = 0.8;
        ctx.lineWidth = Math.max(1.5, a.scale * 7);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
    // Palm / scrub dots for scale and speed sensation.
    ctx.fillStyle = 'rgba(24,58,34,0.75)';
    for (let d = 0; d < 4; d++) {
      const dx = (hash(idx * 17 + d * 5) - 0.5) * width * 1.7;
      const dz = z0 + hash(idx * 23 + d) * band;
      const pt = project(game, dx, 0, dz);
      if (pt) {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, Math.max(1.2, pt.scale * 7), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Route centreline dashes so the pilot can judge drift.
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  for (let i = 0; i < 22; i++) {
    const z = Math.floor(p.dist / 90) * 90 + i * 90;
    const pt = project(game, 0, 0, z);
    if (pt) ctx.fillRect(pt.x - pt.scale * 3, pt.y, pt.scale * 6, Math.max(1, pt.scale * 16));
  }
}

function shadeColor(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 0xff) + amt));
  const b = Math.max(0, Math.min(255, (n & 0xff) + amt));
  return `rgb(${r},${g},${b})`;
}

function drawClouds(ctx, game, sector, time) {
  const p = game.player;
  for (let i = 0; i < 14; i++) {
    const cycle = 3400;
    const z = ((i * 479 + 300 - p.dist) % cycle + cycle) % cycle;
    const x = (hash(i * 31 + game.sectorIndex) - 0.5) * 3.4;
    const y = 0.82 + hash(i * 7) * 0.35;
    const pt = project(game, x, y, p.dist + z);
    if (!pt || pt.rel < 120) continue;
    const r = pt.scale * (52 + hash(i * 3) * 52);
    ctx.fillStyle = game.sectorIndex === 2 ? 'rgba(255,190,170,0.42)' : 'rgba(255,255,255,0.66)';
    for (const [ox, oy, s] of [[0, 0, 1], [-0.8, 0.16, 0.7], [0.85, 0.14, 0.75], [0.2, -0.28, 0.65]]) {
      ctx.beginPath();
      ctx.ellipse(pt.x + ox * r, pt.y + oy * r * 0.5 + Math.sin(time * 0.5 + i) * 2, r * s, r * 0.34 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  void sector;
}

function drawObject(ctx, game, sector, o, time) {
  switch (o.kind) {
    case 'ring': return drawRing(ctx, game, o, time);
    case 'vent': return drawVent(ctx, game, sector, o, time);
    case 'plume': return drawPlume(ctx, game, o, time);
    case 'spire': return drawSpire(ctx, game, sector, o);
    case 'thermal': return drawThermal(ctx, game, o, time);
    case 'pickup': return drawPickup(ctx, game, o, time);
    case 'runway': return drawRunway(ctx, game, o, time);
    default: return undefined;
  }
}

function drawRing(ctx, game, o, time) {
  const pt = project(game, o.x, o.y, o.z);
  if (!pt) return;
  const r = o.radius * pt.scale * 590;
  if (r < 4) return;
  const objective = nextObjective(game) === o;
  const colour = o.done ? (o.hit ? '#39e6a3' : 'rgba(160,170,180,0.5)') : objective ? '#ffb02e' : '#37d5e8';

  // Beacon pillar to the ground so rings read at a distance.
  const ground = project(game, o.x, 0, o.z);
  if (ground && !o.done) {
    ctx.strokeStyle = 'rgba(255,240,190,0.28)';
    ctx.lineWidth = Math.max(1, pt.scale * 5);
    ctx.setLineDash([8, 10]);
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y + r * 0.7);
    ctx.lineTo(ground.x, ground.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.save();
  ctx.translate(pt.x, pt.y);
  ctx.shadowColor = colour;
  ctx.shadowBlur = objective ? 26 : 14;
  ctx.strokeStyle = colour;
  ctx.lineWidth = Math.max(3, r * 0.085);
  ctx.beginPath();
  ctx.ellipse(0, 0, r, r * 0.92, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.shadowBlur = 0;
  // Rotating scan dashes inside the rim.
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = Math.max(2, r * 0.04);
  for (let i = 0; i < 8; i++) {
    const a = time * 1.6 + o.spin + (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.82, Math.sin(a) * r * 0.76);
    ctx.lineTo(Math.cos(a) * r * 0.94, Math.sin(a) * r * 0.87);
    ctx.stroke();
  }
  // Corner brackets + label on the active ring.
  if (objective && r > 26) {
    ctx.fillStyle = '#fff7e0';
    ctx.font = `700 ${Math.max(13, r * 0.20)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('SCAN', 0, -r - 12);
    ctx.font = `600 ${Math.max(11, r * 0.15)}px system-ui, sans-serif`;
    ctx.fillText(`${Math.max(0, Math.round(pt.rel))} m`, 0, r + 24);
  }
  ctx.restore();
}

function drawVent(ctx, game, sector, o, time) {
  const pt = project(game, o.x, 0, o.z);
  if (!pt) return;
  const r = o.radius * pt.scale * 590;
  if (r < 3) return;
  const objective = nextObjective(game) === o;
  const pulse = 0.72 + Math.sin(time * 4 + o.pulse) * 0.28;

  // Glowing vent crater.
  ctx.save();
  ctx.translate(pt.x, pt.y);
  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 1.7);
  glow.addColorStop(0, o.hit ? 'rgba(57,230,163,0.75)' : 'rgba(255,122,38,0.8)');
  glow.addColorStop(1, 'rgba(255,122,38,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 1.7, r * 0.62, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = sector.rock;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.82, r * 0.30, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = o.hit ? '#39e6a3' : sector.lava;
  ctx.globalAlpha = pulse;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.52, r * 0.18, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  // Target rings the pod must land inside.
  if (!o.done) {
    for (const [rr, alpha] of [[1, 0.95], [0.62, 0.7]]) {
      ctx.strokeStyle = objective ? `rgba(255,214,90,${alpha})` : `rgba(255,255,255,${alpha * 0.8})`;
      ctx.lineWidth = Math.max(2, r * 0.055);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * rr, r * rr * 0.36, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Rising heat shimmer column.
    ctx.strokeStyle = 'rgba(255,190,110,0.5)';
    ctx.lineWidth = Math.max(2, r * 0.09);
    ctx.setLineDash([6, 9]);
    ctx.lineDashOffset = -time * 46;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.1);
    ctx.lineTo(0, -r * 2.5);
    ctx.stroke();
    ctx.setLineDash([]);
    if (r > 24) {
      ctx.fillStyle = '#fff7e0';
      ctx.font = `700 ${Math.min(20, Math.max(13, r * 0.22))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('DROP SENSOR', 0, -r * 2.65);
    }
  } else if (o.hit) {
    // Planted sensor mast blinking green.
    ctx.strokeStyle = '#e8fff4';
    ctx.lineWidth = Math.max(2, r * 0.06);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -r * 0.85);
    ctx.stroke();
    ctx.fillStyle = Math.sin(time * 6) > 0 ? '#39e6a3' : '#0d7a55';
    ctx.beginPath();
    ctx.arc(0, -r * 0.92, Math.max(3, r * 0.11), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPlume(ctx, game, o, time) {
  const base = project(game, o.x, 0, o.z);
  const top = project(game, o.x, o.height, o.z);
  if (!base || !top) return;
  const w = o.width * base.scale * 590;
  if (w < 3) return;
  // Stacked ash puffs, darker at the core, drifting as they rise.
  for (let i = 0; i < 8; i++) {
    const t = i / 7;
    const y = base.y + (top.y - base.y) * t;
    const drift = Math.sin(time * 0.9 + o.seed + t * 4) * w * 0.35 + t * w * 0.8;
    const r = w * (0.48 + t * 0.52);
    ctx.fillStyle = i % 2 ? 'rgba(84,76,80,0.52)' : 'rgba(58,52,58,0.60)';
    ctx.beginPath();
    ctx.ellipse(base.x + drift, y, r, r * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,110,40,0.85)';
  ctx.beginPath();
  ctx.ellipse(base.x, base.y, w * 0.55, w * 0.18, 0, 0, Math.PI * 2);
  ctx.fill();
  if (w > 30 && !o.done) {
    ctx.fillStyle = 'rgba(255,220,190,0.95)';
    ctx.font = `700 ${Math.min(19, Math.max(12, w * 0.3))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('ASH', base.x + w * 0.8, top.y - 12);
  }
}

function drawSpire(ctx, game, sector, o) {
  const base = project(game, o.x, 0, o.z);
  const top = project(game, o.x, o.height, o.z);
  if (!base || !top) return;
  const w = o.width * base.scale * 590;
  if (w < 2) return;
  const grad = ctx.createLinearGradient(base.x - w, 0, base.x + w, 0);
  grad.addColorStop(0, '#17141c');
  grad.addColorStop(0.55, sector.rock);
  grad.addColorStop(1, '#0f0d13');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(base.x - w, base.y);
  ctx.lineTo(base.x - w * 0.18, top.y + (base.y - top.y) * 0.25);
  ctx.lineTo(base.x + w * 0.10, top.y);
  ctx.lineTo(base.x + w * 0.42, top.y + (base.y - top.y) * 0.38);
  ctx.lineTo(base.x + w, base.y);
  ctx.closePath();
  ctx.fill();
  // Glassy obsidian highlight.
  ctx.strokeStyle = 'rgba(190,220,255,0.55)';
  ctx.lineWidth = Math.max(1, w * 0.07);
  ctx.beginPath();
  ctx.moveTo(base.x + w * 0.10, top.y);
  ctx.lineTo(base.x + w * 0.30, base.y);
  ctx.stroke();
}

function drawThermal(ctx, game, o, time) {
  const base = project(game, o.x, 0, o.z);
  const top = project(game, o.x, 0.95, o.z);
  if (!base || !top || o.done) return;
  const w = Math.min(64, o.width * base.scale * 590);
  if (w < 4 || base.rel < 90) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(140,255,225,0.65)';
  ctx.lineWidth = Math.max(2, w * 0.06);
  // Spiral of rising air.
  ctx.beginPath();
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const y = base.y + (top.y - base.y) * t;
    const x = base.x + Math.sin(t * Math.PI * 5 + time * 3 + o.seed) * w * (0.35 + t * 0.4);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.fillStyle = 'rgba(190,255,240,0.9)';
  for (let i = 0; i < 3; i++) {
    const t = (time * 0.55 + i / 3 + o.seed * 0.01) % 1;
    const y = base.y + (top.y - base.y) * t;
    ctx.beginPath();
    ctx.moveTo(base.x, y - w * 0.22);
    ctx.lineTo(base.x - w * 0.22, y + w * 0.10);
    ctx.lineTo(base.x + w * 0.22, y + w * 0.10);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawPickup(ctx, game, o, time) {
  const pt = project(game, o.x, o.y + Math.sin(time * 2.4 + o.spin) * 0.02, o.z);
  if (!pt || o.done) return;
  const r = pt.scale * 46;
  if (r < 3) return;
  ctx.save();
  ctx.translate(pt.x, pt.y);
  ctx.rotate(Math.sin(time * 2 + o.spin) * 0.25);
  ctx.shadowColor = '#7dffb0';
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#123d2a';
  roundRect(ctx, -r * 0.62, -r * 0.8, r * 1.24, r * 1.6, r * 0.22);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#7dffb0';
  ctx.lineWidth = Math.max(2, r * 0.09);
  roundRect(ctx, -r * 0.62, -r * 0.8, r * 1.24, r * 1.6, r * 0.22);
  ctx.stroke();
  // Lightning bolt.
  ctx.fillStyle = '#ffe95e';
  ctx.beginPath();
  ctx.moveTo(r * 0.16, -r * 0.55);
  ctx.lineTo(-r * 0.28, r * 0.08);
  ctx.lineTo(r * 0.02, r * 0.08);
  ctx.lineTo(-r * 0.16, r * 0.58);
  ctx.lineTo(r * 0.30, -r * 0.08);
  ctx.lineTo(r * 0.0, -r * 0.08);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawRunway(ctx, game, o, time) {
  const near = project(game, 0, 0, o.z);
  const far = project(game, 0, 0, o.z + 620);
  if (!near || !far) return;
  const halfNear = 0.34 * near.scale * 590;
  const halfFar = 0.34 * far.scale * 590;
  // Asphalt strip in perspective.
  ctx.fillStyle = '#2c3038';
  ctx.beginPath();
  ctx.moveTo(near.x - halfNear, near.y);
  ctx.lineTo(near.x + halfNear, near.y);
  ctx.lineTo(far.x + halfFar, far.y);
  ctx.lineTo(far.x - halfFar, far.y);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = Math.max(2, near.scale * 5);
  ctx.beginPath();
  ctx.moveTo(near.x - halfNear, near.y);
  ctx.lineTo(far.x - halfFar, far.y);
  ctx.moveTo(near.x + halfNear, near.y);
  ctx.lineTo(far.x + halfFar, far.y);
  ctx.stroke();
  // Threshold bars and centreline.
  ctx.fillStyle = '#ffffff';
  for (let i = -2; i <= 2; i++) {
    ctx.fillRect(near.x + i * halfNear * 0.34 - halfNear * 0.09, near.y - near.scale * 26,
      halfNear * 0.18, near.scale * 26);
  }
  for (let i = 0; i < 7; i++) {
    const a = project(game, 0, 0, o.z + 60 + i * 84);
    const b = project(game, 0, 0, o.z + 104 + i * 84);
    if (a && b) {
      ctx.fillRect(a.x - a.scale * 4, b.y, a.scale * 8, Math.max(1, a.y - b.y));
    }
  }
  // Edge lights chasing toward the threshold.
  for (let i = 0; i < 9; i++) {
    const pt = project(game, 0, 0, o.z + i * 76);
    if (!pt) continue;
    const half = 0.38 * pt.scale * 590;
    const on = Math.sin(time * 7 - i * 0.9) > -0.2;
    ctx.fillStyle = on ? '#ffd95e' : '#8a6d2a';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(pt.x + side * half, pt.y, Math.max(2, pt.scale * 7), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (near.rel < 950 && near.rel > 0) {
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 30px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 8;
    ctx.fillText(`RUNWAY ${Math.round(near.rel)} m — centre up, ease down`, near.x, Math.max(150, far.y - 46));
    ctx.shadowBlur = 0;
  }
}

function drawPods(ctx, game) {
  for (const pod of game.pods) {
    const pt = project(game, pod.x, pod.y, pod.z);
    if (!pt) continue;
    const r = Math.max(3, pt.scale * 26);
    ctx.save();
    ctx.translate(pt.x, pt.y);
    ctx.rotate(0.5);
    ctx.fillStyle = pod.hit ? '#39e6a3' : '#ffb02e';
    roundRect(ctx, -r * 0.55, -r, r * 1.1, r * 2, r * 0.4);
    ctx.fill();
    ctx.fillStyle = '#26313d';
    ctx.fillRect(-r * 0.55, -r * 0.25, r * 1.1, r * 0.4);
    ctx.restore();
    if (!pod.landed) {
      // Dotted fall line to the ground.
      const ground = project(game, pod.x, 0, pod.z + 40);
      if (ground) {
        ctx.strokeStyle = 'rgba(255,214,90,0.55)';
        ctx.setLineDash([4, 7]);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y);
        ctx.lineTo(ground.x, ground.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  }
}

function drawDropReticle(ctx, game, time) {
  if (game.mode !== 'flying') return;
  const pred = dropPrediction(game);
  const pt = project(game, pred.x, 0, pred.z);
  if (!pt) return;
  const r = Math.max(12, pt.scale * 58) * (1 + Math.sin(time * 6) * 0.06);
  ctx.save();
  ctx.translate(pt.x, pt.y);
  ctx.strokeStyle = '#ffe95e';
  ctx.lineWidth = 3;
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 5;
  ctx.beginPath();
  ctx.ellipse(0, 0, r, r * 0.38, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-r * 1.35, 0); ctx.lineTo(-r * 0.55, 0);
  ctx.moveTo(r * 0.55, 0); ctx.lineTo(r * 1.35, 0);
  ctx.moveTo(0, -r * 0.62); ctx.lineTo(0, -r * 0.22);
  ctx.moveTo(0, r * 0.22); ctx.lineTo(0, r * 0.62);
  ctx.stroke();
  ctx.restore();
}

function planeScreenPos(game) {
  const p = game.player;
  return { x: VIEW_W / 2 + p.x * 118, y: 486 - p.vy * 42 };
}

function drawPlaneShadow(ctx, game) {
  const p = game.player;
  const ground = project(game, p.x, 0, p.dist + 130);
  if (!ground) return;
  ctx.fillStyle = 'rgba(10,24,30,0.34)';
  ctx.beginPath();
  ctx.ellipse(ground.x, ground.y, 118, 20, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawPlane(ctx, game, time) {
  const p = game.player;
  const pos = planeScreenPos(game);
  const blink = p.invuln > 0 && Math.sin(time * 26) > 0;
  ctx.save();
  ctx.translate(pos.x, pos.y + Math.sin(time * 2.1) * 3);
  ctx.rotate(p.bank * 0.52);
  ctx.globalAlpha = blink ? 0.45 : 1;

  // Boost flame trails from the twin engines.
  if (p.boost) {
    for (const side of [-1, 1]) {
      const flame = ctx.createLinearGradient(side * 118, 6, side * 118, 92);
      flame.addColorStop(0, 'rgba(140,230,255,0.95)');
      flame.addColorStop(0.5, 'rgba(255,170,60,0.75)');
      flame.addColorStop(1, 'rgba(255,90,30,0)');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(side * 104, 8);
      ctx.lineTo(side * 132, 8);
      ctx.lineTo(side * 118, 88 + Math.sin(time * 40 + side) * 14);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Main wing (high wing, slight dihedral) with orange tips.
  ctx.fillStyle = '#f4f1e8';
  ctx.beginPath();
  ctx.moveTo(-252, -34);
  ctx.lineTo(-58, -58);
  ctx.lineTo(58, -58);
  ctx.lineTo(252, -34);
  ctx.lineTo(246, -12);
  ctx.lineTo(58, -30);
  ctx.lineTo(-58, -30);
  ctx.lineTo(-246, -12);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ff7a26';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 252, -34);
    ctx.lineTo(side * 196, -41);
    ctx.lineTo(side * 192, -18);
    ctx.lineTo(side * 246, -12);
    ctx.closePath();
    ctx.fill();
    // Navigation lights: red left, green right.
    ctx.fillStyle = side < 0 ? '#ff4040' : '#38ff8a';
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(side * 248, -24, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ff7a26';
  }

  // Engine nacelles + spinning prop discs facing the camera.
  for (const side of [-1, 1]) {
    const ex = side * 118;
    ctx.fillStyle = '#2c3e50';
    ctx.beginPath();
    ctx.ellipse(ex, -26, 27, 34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(210,230,245,0.30)';
    ctx.beginPath();
    ctx.arc(ex, -26, 47, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(240,248,255,0.75)';
    ctx.lineWidth = 5;
    for (let b = 0; b < 3; b++) {
      const a = time * 34 + (b * Math.PI * 2) / 3 + side;
      ctx.beginPath();
      ctx.moveTo(ex, -26);
      ctx.lineTo(ex + Math.cos(a) * 45, -26 + Math.sin(a) * 45);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffb02e';
    ctx.beginPath();
    ctx.arc(ex, -26, 9, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fuselage: rounded body tapering to the tail cone toward the camera.
  const body = ctx.createLinearGradient(-52, 0, 52, 0);
  body.addColorStop(0, '#cfd6dd');
  body.addColorStop(0.5, '#ffffff');
  body.addColorStop(1, '#b9c2cb');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -96);
  ctx.quadraticCurveTo(52, -78, 50, -18);
  ctx.quadraticCurveTo(48, 44, 22, 86);
  ctx.quadraticCurveTo(0, 104, -22, 86);
  ctx.quadraticCurveTo(-48, 44, -50, -18);
  ctx.quadraticCurveTo(-52, -78, 0, -96);
  ctx.fill();
  // Survey stripe.
  ctx.fillStyle = '#ff7a26';
  ctx.beginPath();
  ctx.moveTo(-50, 8);
  ctx.quadraticCurveTo(0, 26, 50, 8);
  ctx.lineTo(47, 34);
  ctx.quadraticCurveTo(0, 52, -47, 34);
  ctx.closePath();
  ctx.fill();

  // Cockpit glass with instrument glow and pilot silhouette.
  const glass = ctx.createLinearGradient(0, -92, 0, -34);
  glass.addColorStop(0, '#bfeaff');
  glass.addColorStop(1, '#1d4e6b');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.ellipse(0, -62, 34, 30, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(20,34,48,0.85)';
  ctx.beginPath();
  ctx.arc(0, -66, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(-13, -58, 26, 16);
  ctx.fillStyle = 'rgba(120,255,190,0.95)';
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.arc(i * 15, -40, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(0, -62, 34, 30, 0, Math.PI * 1.15, Math.PI * 1.55);
  ctx.stroke();

  // Tailplane + fin with the Emberline mark.
  ctx.fillStyle = '#e9e4d8';
  ctx.beginPath();
  ctx.moveTo(-96, 74);
  ctx.lineTo(96, 74);
  ctx.lineTo(84, 92);
  ctx.lineTo(-84, 92);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ff7a26';
  ctx.beginPath();
  ctx.moveTo(-7, 40);
  ctx.lineTo(10, 34);
  ctx.lineTo(16, 92);
  ctx.lineTo(-12, 92);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 19px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('E', 2, 78);
  // Anti-collision beacon.
  if (Math.sin(time * 7) > 0.25) {
    ctx.fillStyle = '#ff3040';
    ctx.shadowColor = '#ff3040';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(2, 36, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  // Twin floats on struts — she lands on the crater lake as happily as tarmac.
  for (const side of [-1, 1]) {
    ctx.strokeStyle = '#5a6a78';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(side * 30, 52);
    ctx.lineTo(side * 72, 104);
    ctx.moveTo(side * 38, 22);
    ctx.lineTo(side * 72, 104);
    ctx.stroke();
    const floatGrad = ctx.createLinearGradient(side * 40, 0, side * 104, 0);
    floatGrad.addColorStop(0, '#ff9a3d');
    floatGrad.addColorStop(1, '#d95d14');
    ctx.fillStyle = floatGrad;
    ctx.beginPath();
    ctx.ellipse(side * 74, 116, 30, 15, side * 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.ellipse(side * 74, 108, 24, 6, side * 0.08, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawParticles(ctx, particles) {
  for (const pt of particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, pt.life));
    ctx.fillStyle = pt.colour;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawFloaters(ctx, floaters) {
  ctx.textAlign = 'center';
  for (const f of floaters) {
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
    ctx.font = '800 25px system-ui, sans-serif';
    ctx.shadowColor = 'rgba(0,0,0,0.65)';
    ctx.shadowBlur = 7;
    ctx.fillStyle = f.colour;
    ctx.fillText(f.text, f.x, f.y);
    ctx.shadowBlur = 0;
  }
  ctx.globalAlpha = 1;
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ---------------------------------------------------------------------------
// HUD: lit instruments the brief asks for — altitude, speed and heading —
// plus objective tracking, hull/energy, score/combo and a route strip.
// ---------------------------------------------------------------------------

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(10,22,34,0.66)';
  ctx.strokeStyle = 'rgba(150,220,255,0.45)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.stroke();
}

function gauge(ctx, cx, cy, r, value01, label, text, colour) {
  ctx.save();
  ctx.fillStyle = 'rgba(8,18,28,0.78)';
  ctx.strokeStyle = 'rgba(160,225,255,0.7)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Tick ring.
  ctx.strokeStyle = 'rgba(220,245,255,0.75)';
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.lineWidth = i % 5 === 0 ? 3 : 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r * 0.78, cy + Math.sin(a) * r * 0.78);
    ctx.lineTo(cx + Math.cos(a) * r * 0.92, cy + Math.sin(a) * r * 0.92);
    ctx.stroke();
  }
  // Needle.
  const a = Math.PI * 0.75 + Math.max(0, Math.min(1, value01)) * Math.PI * 1.5;
  ctx.strokeStyle = colour;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(a) * r * 0.74, cy + Math.sin(a) * r * 0.74);
  ctx.stroke();
  ctx.fillStyle = '#eaf7ff';
  ctx.beginPath();
  ctx.arc(cx, cy, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(190,230,255,0.95)';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText(label, cx, cy + r * 0.52);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 21px system-ui, sans-serif';
  ctx.fillText(text, cx, cy + r * 0.52 + 23);
  ctx.restore();
}

function bar(ctx, x, y, w, label, value01, colour) {
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(205,238,255,0.95)';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText(label, x, y - 5);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  roundRect(ctx, x, y, w, 13, 6);
  ctx.fill();
  ctx.fillStyle = colour;
  if (value01 > 0.01) {
    roundRect(ctx, x, y, Math.max(12, w * Math.max(0, Math.min(1, value01))), 13, 6);
    ctx.fill();
  }
}

function drawHud(ctx, game, sector, fx) {
  const p = game.player;
  const s = game.stats;
  const objective = nextObjective(game);

  // Compass tape across the top with the live heading.
  panel(ctx, VIEW_W / 2 - 250, 14, 500, 52);
  ctx.save();
  ctx.beginPath();
  roundRect(ctx, VIEW_W / 2 - 250, 14, 500, 52, 14);
  ctx.clip();
  ctx.textAlign = 'center';
  for (let d = -70; d <= 70; d += 5) {
    const heading = ((Math.round(p.heading / 5) * 5 + d) % 360 + 360) % 360;
    const x = VIEW_W / 2 + (d - (p.heading % 5)) * 3.4;
    const major = heading % 30 === 0;
    ctx.strokeStyle = 'rgba(220,245,255,0.85)';
    ctx.lineWidth = major ? 2.5 : 1.2;
    ctx.beginPath();
    ctx.moveTo(x, 18);
    ctx.lineTo(x, major ? 34 : 27);
    ctx.stroke();
    if (major) {
      const label = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[heading] || String(heading / 10).padStart(2, '0');
      ctx.fillStyle = heading % 90 === 0 ? '#ffd95e' : '#eaf7ff';
      ctx.font = '800 15px system-ui, sans-serif';
      ctx.fillText(label, x, 55);
    }
  }
  ctx.restore();
  ctx.fillStyle = '#ffb02e';
  ctx.beginPath();
  ctx.moveTo(VIEW_W / 2 - 9, 66);
  ctx.lineTo(VIEW_W / 2 + 9, 66);
  ctx.lineTo(VIEW_W / 2, 78);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 6;
  ctx.fillText(`HDG ${String(Math.round(p.heading)).padStart(3, '0')}°`, VIEW_W / 2, 98);
  ctx.shadowBlur = 0;

  // Objective banner under the compass.
  let objectiveText = 'Survey complete — bring her home';
  if (objective) {
    const dist = Math.max(0, Math.round(objective.z - p.dist));
    if (objective.kind === 'ring') objectiveText = `◎ Thread the SCAN ring · ${dist} m`;
    if (objective.kind === 'vent') objectiveText = `⬢ Drop a sensor on the vent (SPACE) · ${dist} m`;
    if (objective.kind === 'runway') objectiveText = `✈ Land on the runway · ${dist} m`;
  }
  ctx.font = '800 24px system-ui, sans-serif';
  const tw = ctx.measureText(objectiveText).width + 44;
  panel(ctx, VIEW_W / 2 - tw / 2, 108, tw, 42);
  ctx.fillStyle = '#fff3cf';
  ctx.fillText(objectiveText, VIEW_W / 2, 137);

  // Sector + score block, top-left.
  panel(ctx, 18, 14, 300, 118);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd95e';
  ctx.font = '900 21px system-ui, sans-serif';
  ctx.fillText(`EMBERLINE SURVEY`, 36, 44);
  ctx.fillStyle = '#eaf7ff';
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillText(`Sector ${game.sectorIndex + 1}/3 · ${sector.name}`, 36, 70);
  ctx.font = '800 24px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`Score ${game.score.toLocaleString('en-US')}`, 36, 102);
  if (p.combo >= 2) {
    ctx.fillStyle = '#7dffb0';
    ctx.font = '900 20px system-ui, sans-serif';
    ctx.fillText(`COMBO ×${p.combo}`, 205, 102);
  }
  ctx.fillStyle = 'rgba(205,238,255,0.9)';
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillText(`Seed ${game.seed} · ${fx.muted ? 'muted (M)' : 'sound on (M)'}`, 36, 124);

  // Hull / energy / objectives, top-right.
  panel(ctx, VIEW_W - 318, 14, 300, 154);
  bar(ctx, VIEW_W - 296, 48, 256, `HULL ${Math.round(p.hull)}%`, p.hull / 100,
    p.hull > 45 ? '#39e6a3' : p.hull > 22 ? '#ffb02e' : '#ff5040');
  bar(ctx, VIEW_W - 296, 92, 256, `ENERGY ${Math.round(p.energy)}%`, p.energy / 100,
    p.energy > 30 ? '#37d5e8' : '#ff5040');
  ctx.fillStyle = '#eaf7ff';
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.fillText(`◎ Rings ${s.ringsHit}/${s.ringsTotal}    ⬢ Sensors ${s.dropsHit}/${s.dropsTotal}`, VIEW_W - 296, 126);
  if (sector.wind > 0) {
    const arrow = p.windPush > 0.04 ? '→→' : p.windPush < -0.04 ? '←←' : '·';
    ctx.fillStyle = '#ffd9a8';
    ctx.font = '700 14px system-ui, sans-serif';
    ctx.fillText(`Crosswind ${arrow} ${Math.abs(Math.round(p.windPush * 38))} kt`, VIEW_W - 296, 150);
  }

  // Instruments, bottom-left: altitude and speed with lit needles.
  gauge(ctx, 92, VIEW_H - 92, 74, p.y, 'ALT ft', altitudeFeet(game).toLocaleString('en-US'), '#7dffb0');
  gauge(ctx, 238, VIEW_H - 92, 74, p.speed / 115, 'SPD kt', String(speedKnots(game)), '#ffb02e');
  if (p.boost) {
    ctx.fillStyle = '#8ce6ff';
    ctx.font = '900 19px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BOOST', 238, VIEW_H - 182);
  }

  // Artificial horizon chip, bottom-right, mirroring bank and pitch.
  const hx = VIEW_W - 104;
  const hy = VIEW_H - 92;
  ctx.save();
  ctx.beginPath();
  ctx.arc(hx, hy, 66, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(hx, hy + p.pitch * 34);
  ctx.rotate(-p.bank * 0.8);
  ctx.fillStyle = '#3d8fc4';
  ctx.fillRect(-90, -90, 180, 90);
  ctx.fillStyle = '#8a5a33';
  ctx.fillRect(-90, 0, 180, 90);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-90, 0);
  ctx.lineTo(90, 0);
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = 'rgba(160,225,255,0.8)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(hx, hy, 66, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#ffd95e';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(hx - 34, hy);
  ctx.lineTo(hx - 10, hy);
  ctx.lineTo(hx, hy + 9);
  ctx.lineTo(hx + 10, hy);
  ctx.lineTo(hx + 34, hy);
  ctx.stroke();
  ctx.fillStyle = 'rgba(205,238,255,0.95)';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ATTITUDE', hx, hy + 84);

  // Route strip along the bottom: progress + every objective as a pip.
  const stripX = 370;
  const stripW = VIEW_W - 740;
  panel(ctx, stripX, VIEW_H - 54, stripW, 40);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(stripX + 18, VIEW_H - 34);
  ctx.lineTo(stripX + stripW - 18, VIEW_H - 34);
  ctx.stroke();
  for (const o of game.objects) {
    if (o.kind !== 'ring' && o.kind !== 'vent' && o.kind !== 'runway') continue;
    const t = Math.max(0, Math.min(1, o.z / sector.length));
    const x = stripX + 18 + t * (stripW - 36);
    ctx.fillStyle = o.done ? (o.hit || o.kind === 'runway' ? '#39e6a3' : '#7a8894')
      : o.kind === 'ring' ? '#ffb02e' : o.kind === 'vent' ? '#ff7a26' : '#ffffff';
    ctx.beginPath();
    ctx.arc(x, VIEW_H - 34, o.kind === 'runway' ? 7 : 5.5, 0, Math.PI * 2);
    ctx.fill();
  }
  const planeT = Math.max(0, Math.min(1, p.dist / sector.length));
  const planeX = stripX + 18 + planeT * (stripW - 36);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(planeX, VIEW_H - 48);
  ctx.lineTo(planeX - 7, VIEW_H - 32);
  ctx.lineTo(planeX + 7, VIEW_H - 32);
  ctx.closePath();
  ctx.fill();

  // Guide arrow toward the next objective when it is off-centre.
  if (objective) {
    const pt = project(game, objective.x, objective.kind === 'ring' ? objective.y : 0.2, objective.z);
    if (pt) {
      const dx = pt.x - VIEW_W / 2;
      const dy = pt.y - 360;
      if (Math.abs(dx) > 90 || Math.abs(dy) > 120) {
        const angle = Math.atan2(dy, dx);
        const ax = VIEW_W / 2 + Math.cos(angle) * 210;
        const ay = 360 + Math.sin(angle) * 150;
        ctx.save();
        ctx.translate(ax, ay);
        ctx.rotate(angle);
        ctx.fillStyle = 'rgba(255,176,46,0.95)';
        ctx.shadowColor = 'rgba(0,0,0,0.5)';
        ctx.shadowBlur = 6;
        ctx.beginPath();
        ctx.moveTo(24, 0);
        ctx.lineTo(-14, -13);
        ctx.lineTo(-6, 0);
        ctx.lineTo(-14, 13);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
  }

  // Centre message toast.
  if (game.messageT > 0 && game.message) {
    ctx.font = '700 23px system-ui, sans-serif';
    const mw = Math.min(VIEW_W - 160, ctx.measureText(game.message).width + 48);
    panel(ctx, VIEW_W / 2 - mw / 2, VIEW_H - 132, mw, 46);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(game.message, VIEW_W / 2, VIEW_H - 102, mw - 32);
  }

  // Low-hull / low-energy warning vignette pulse.
  if (p.hull < 30 || p.energy < 18) {
    const pulse = 0.10 + Math.sin(fx.time * 6) * 0.06;
    ctx.strokeStyle = `rgba(255,64,40,${pulse.toFixed(3)})`;
    ctx.lineWidth = 26;
    ctx.strokeRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#ff8a70';
    ctx.font = '900 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(p.hull < 30 ? '⚠ HULL CRITICAL' : '⚠ ENERGY LOW — FIND A THERMAL', VIEW_W / 2, 178);
  }
}
