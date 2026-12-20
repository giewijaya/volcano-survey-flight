// Emberline Survey — browser shell.
// Owns input (keyboard, mouse, touch), the frame loop, particles, floating
// score text, menu/end cards and sound triggers. All rules live in sim.js;
// all drawing lives in render.js. Screenshot modes (?shot=cover|drop|ash|dusk)
// pose real sim states so the dossier screenshots are honest renders.

import {
  SECTORS, createGame, startSector, update, autopilotInput, sectorGrade,
} from './sim.js';
import { drawScene, project, VIEW_W, VIEW_H } from './render.js';
import { SurveyAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const menuEl = document.getElementById('menu');
const endEl = document.getElementById('endcard');
const pausedEl = document.getElementById('paused');
const touchEl = document.getElementById('touch');
const audio = new SurveyAudio();

const params = new URLSearchParams(location.search);
const seed = Number.parseInt(params.get('seed') || '7', 10) || 7;
const shot = params.get('shot');

let game = createGame(seed);
let attract = createGame(seed);
startSector(attract, 0);
let particles = [];
let floaters = [];
let lastMode = game.mode;
let elapsed = 0;

const keys = new Set();
let pointer = null;       // {x, y} in canvas coordinates while steering
let pointerSteerUntil = 0;
let queuedDrop = false;
let touchBoost = false;

// ---------------------------------------------------------------- shots ---
function flyUntil(g, dist) {
  // Pose screenshots from real flown states: the autopilot flies the sector
  // and we freeze the frame at the chosen distance.
  let guard = 0;
  while (g.mode === 'flying' && g.player.dist < dist && guard < 60 * 120) {
    update(g, 1 / 60, autopilotInput(g));
    g.events.length = 0;
    guard += 1;
  }
}

function poseShot(name) {
  const g = createGame(seed);
  if (name === 'cover') {
    startSector(g, 0);
    flyUntil(g, 850); // scan ring 330 m ahead, caldera behind it
    g.message = 'Thread the ring centred for a PERFECT SCAN';
  } else if (name === 'drop') {
    startSector(g, 0);
    flyUntil(g, 500); // first vent 252 m ahead, pod already away
    const vent = g.objects.find((o) => o.kind === 'vent' && !o.done);
    if (vent) {
      g.pods.push({
        x: vent.x - 0.03, y: 0.30, z: vent.z - 150,
        vx: 0, vz: 57, vy: -0.2, landed: false, hit: false,
      });
    }
    g.message = 'Pod away — the yellow reticle marks the landing spot';
  } else if (name === 'ash') {
    startSector(g, 1);
    flyUntil(g, 1000); // ash plume 443 m ahead on the Ash Coast
    g.message = 'Skirt the ash column — near misses pay, hits cost hull';
  } else if (name === 'dusk') {
    startSector(g, 2);
    flyUntil(g, 3380); // runway threshold 220 m ahead at last light
    g.message = 'Obsidian Dusk surveyed — centre up for the landing bonus';
  } else {
    return false;
  }
  g.messageT = 99;
  g.player.bank *= 0.35; // settle the wings for the still frame
  game = g;
  menuEl.classList.add('hidden');
  return true;
}
const frozenShot = shot ? poseShot(shot) : false;

// ---------------------------------------------------------------- input ---
function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * VIEW_W,
    y: ((event.clientY - rect.top) / rect.height) * VIEW_H,
  };
}

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) event.preventDefault();
  if (event.repeat) return;
  keys.add(key);
  audio.ensure();
  if (key === ' ' || key === 'enter') {
    if (!menuEl.classList.contains('hidden')) startCampaign();
    else if (!endEl.classList.contains('hidden')) advance();
    else queuedDrop = true;
  }
  if (key === 'p') togglePause();
  if (key === 'm') audio.setMuted(!audio.muted);
  if (key === 'r' && game.mode !== 'menu') restartSector();
});
window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));

canvas.addEventListener('pointermove', (event) => {
  pointer = canvasPos(event);
  pointerSteerUntil = elapsed + 2.5;
});
canvas.addEventListener('pointerdown', (event) => {
  audio.ensure();
  pointer = canvasPos(event);
  pointerSteerUntil = elapsed + 2.5;
  if (game.mode === 'flying' && event.pointerType === 'mouse') queuedDrop = true;
});
canvas.addEventListener('pointerup', () => { pointerSteerUntil = elapsed + 0.4; });

if ('ontouchstart' in window) touchEl.classList.remove('hidden');
document.getElementById('dropBtn').addEventListener('pointerdown', (e) => {
  e.preventDefault(); audio.ensure(); queuedDrop = true;
});
const boostBtn = document.getElementById('boostBtn');
boostBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); touchBoost = true; });
boostBtn.addEventListener('pointerup', () => { touchBoost = false; });
boostBtn.addEventListener('pointerleave', () => { touchBoost = false; });

function readInput() {
  const p = game.player;
  let steer = 0;
  let climb = 0;
  if (keys.has('a') || keys.has('arrowleft')) steer -= 1;
  if (keys.has('d') || keys.has('arrowright')) steer += 1;
  if (keys.has('w') || keys.has('arrowup')) climb += 1;
  if (keys.has('s') || keys.has('arrowdown')) climb -= 1;
  if (steer === 0 && climb === 0 && pointer && elapsed < pointerSteerUntil && p) {
    const targetX = (pointer.x / VIEW_W - 0.5) * 2.1;
    const targetY = 1 - pointer.y / VIEW_H;
    steer = Math.max(-1, Math.min(1, (targetX - p.x) * 2.4));
    climb = Math.max(-1, Math.min(1, (targetY - p.y) * 2.6));
  }
  const input = {
    steer,
    climb,
    boost: keys.has('shift') || touchBoost,
    brake: keys.has('control') || keys.has('c'),
    drop: queuedDrop,
  };
  queuedDrop = false;
  return input;
}

// ----------------------------------------------------------------- flow ---
function startCampaign() {
  audio.ensure();
  game = createGame(seed);
  startSector(game, 0);
  particles = [];
  floaters = [];
  menuEl.classList.add('hidden');
  endEl.classList.add('hidden');
  lastMode = game.mode;
}

function restartSector() {
  const index = game.sectorIndex;
  startSector(game, index);
  endEl.classList.add('hidden');
  pausedEl.classList.add('hidden');
  lastMode = game.mode;
}

function advance() {
  if (game.mode === 'sector-done') {
    startSector(game, game.sectorIndex + 1);
    endEl.classList.add('hidden');
    lastMode = game.mode;
  } else if (game.mode === 'victory' || game.mode === 'game-over') {
    startCampaign();
  }
}

function togglePause() {
  if (game.mode === 'flying') {
    game.mode = 'paused';
    pausedEl.classList.remove('hidden');
  } else if (game.mode === 'paused') {
    game.mode = 'flying';
    pausedEl.classList.add('hidden');
  }
}

document.getElementById('startBtn').addEventListener('click', startCampaign);
document.getElementById('nextBtn').addEventListener('click', advance);
document.getElementById('retryBtn').addEventListener('click', restartSector);

function showEndCard() {
  const s = game.stats;
  const sector = SECTORS[game.sectorIndex];
  const title = document.getElementById('endTitle');
  const eyebrow = document.getElementById('endEyebrow');
  const nextBtn = document.getElementById('nextBtn');
  if (game.mode === 'victory') {
    eyebrow.textContent = 'Campaign complete';
    title.textContent = 'Island Mapped!';
    nextBtn.textContent = '▶ Fly the survey again';
  } else if (game.mode === 'game-over') {
    eyebrow.textContent = `${sector.name} — aircraft down`;
    title.textContent = 'Survey Lost';
    nextBtn.textContent = '▶ Restart campaign';
  } else {
    eyebrow.textContent = `Sector ${game.sectorIndex + 1} complete`;
    title.textContent = 'Touchdown!';
    nextBtn.textContent = `▶ Next: ${SECTORS[game.sectorIndex + 1].name}`;
  }
  document.getElementById('endStats').innerHTML = `
    <span class="grade">Survey grade <b>${sectorGrade(game)}</b></span>
    <span>Scan rings</span><b>${s.ringsHit} / ${s.ringsTotal}</b>
    <span>Sensor pods planted</span><b>${s.dropsHit} / ${s.dropsTotal}</b>
    <span>Best combo</span><b>×${game.player.bestCombo}</b>
    <span>Near misses</span><b>${s.nearMiss}</b>
    <span>Thermals ridden</span><b>${s.thermals}</b>
    <span>Landing bonus</span><b>${s.landing}</b>
    <span>Sector score</span><b>${game.score.toLocaleString('en-US')}</b>
    <span>Campaign score</span><b>${game.campaignScore.toLocaleString('en-US')}</b>`;
  endEl.classList.remove('hidden');
}

// ------------------------------------------------------------------- fx ---
function burst(x, y, colour, count, speed = 130) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.9);
    particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40,
      r: 2 + Math.random() * 4.5, life: 0.7 + Math.random() * 0.6, colour,
    });
  }
}

function drainEvents() {
  for (const event of game.events) {
    audio.event(event.type, event);
    if (event.type === 'score') {
      const pt = project(game, event.x ?? game.player.x, event.y ?? 0.5, game.player.dist + 240);
      if (pt) {
        floaters.push({
          x: pt.x, y: pt.y - 30, life: 1.25,
          text: `+${event.points} ${event.label}`,
          colour: event.label.includes('BULLSEYE') || event.label.includes('PERFECT') ? '#7dffb0' : '#ffe95e',
        });
      }
    }
    const colours = {
      ring: '#ffb02e', 'drop-hit': '#39e6a3', 'drop-miss': '#c8a888',
      damage: '#ff6a4a', thermal: '#8cffe1', pickup: '#7dffb0', landing: '#ffd95e',
    };
    if (colours[event.type]) {
      const pt = project(game, event.x ?? game.player.x, event.y ?? 0.45, game.player.dist + 200);
      if (pt) burst(pt.x, pt.y, colours[event.type], event.type === 'landing' ? 70 : 30);
    }
  }
  game.events.length = 0;
}

function stepFx(dt) {
  for (const pt of particles) {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 190 * dt;
    pt.life -= dt;
  }
  particles = particles.filter((pt) => pt.life > 0);
  for (const f of floaters) {
    f.y -= 44 * dt;
    f.life -= dt * 0.8;
  }
  floaters = floaters.filter((f) => f.life > 0);

  // Engine exhaust puffs while flying.
  if (game.mode === 'flying' && Math.random() < 0.75) {
    particles.push({
      x: VIEW_W / 2 + game.player.x * 118 + (Math.random() - 0.5) * 150,
      y: 520 + Math.random() * 26,
      vx: (Math.random() - 0.5) * 24, vy: 90 + Math.random() * 60,
      r: 3 + Math.random() * 6, life: 0.55,
      colour: game.player.boost ? 'rgba(140,230,255,0.8)' : 'rgba(235,242,248,0.55)',
    });
  }
}

// ----------------------------------------------------------------- loop ---
let previous = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - previous) / 1000);
  previous = now;
  elapsed += dt;

  if (!frozenShot) {
    if (game.mode === 'menu') {
      // Attract mode: the autopilot flies the island behind the menu card.
      update(attract, dt, autopilotInput(attract));
      attract.events.length = 0;
      if (attract.mode !== 'flying') startSector(attract, (attract.sectorIndex + 1) % SECTORS.length);
    } else {
      update(game, dt, readInput());
      drainEvents();
    }
  }
  stepFx(dt);
  audio.update(game.mode === 'menu' ? attract : game, dt);

  if (game.mode !== lastMode) {
    if (['sector-done', 'victory', 'game-over'].includes(game.mode)) showEndCard();
    lastMode = game.mode;
  }

  const shown = game.mode === 'menu' && !frozenShot ? attract : game;
  drawScene(ctx, shown, {
    time: elapsed,
    particles,
    floaters,
    showHud: shown.mode !== 'menu',
    muted: audio.muted,
  });
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Verification handle: the same sim the bot playtest imports, reachable from
// the browser console for manual checks.
window.Emberline = {
  get game() { return game; },
  startCampaign,
  SECTORS,
};
