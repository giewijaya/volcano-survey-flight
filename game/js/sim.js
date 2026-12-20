// Emberline Survey — pure simulation core.
// No DOM, no canvas, no audio: the browser shell renders this state and a
// headless bot can import the same module in Node to prove every sector is
// winnable. All randomness comes from a seeded generator, so a given seed
// always builds the same volcanic island, the same scan rings and the same
// sensor-drop targets.

export const SECTORS = [
  {
    name: 'Caldera Rim',
    brief: 'Thread the scan rings over the crater lake and drop two sensor pods on the glowing vents.',
    rings: 5, drops: 2, plumes: 3, spires: 4, thermals: 3, pickups: 2,
    length: 2600, wind: 0.0, cruise: 62,
    sky: ['#7fd4e8', '#cdeffd', '#fff3cf'], sea: '#1b7f9e', land: '#3e7d4e',
    rock: '#5b4a42', lava: '#ff7a26', sun: '#fff7d6', fog: 'rgba(205,239,253,0.55)',
  },
  {
    name: 'Ash Coast',
    brief: 'Crosswinds push you toward the ash plumes. Keep the combo alive and mind your hull.',
    rings: 6, drops: 3, plumes: 6, spires: 7, thermals: 3, pickups: 3,
    length: 3200, wind: 0.35, cruise: 66,
    sky: ['#8fa8c8', '#d8c9b8', '#ffd9a8'], sea: '#2c6e8f', land: '#6d7a52',
    rock: '#4c423e', lava: '#ff5d1f', sun: '#ffe9bd', fog: 'rgba(216,201,184,0.6)',
  },
  {
    name: 'Obsidian Dusk',
    brief: 'Last light over the black glass fields. Dense spires, strong thermals, one runway home.',
    rings: 7, drops: 3, plumes: 7, spires: 10, thermals: 5, pickups: 3,
    length: 3600, wind: 0.5, cruise: 70,
    sky: ['#3b2d63', '#a04e7a', '#ff9e5e'], sea: '#274b73', land: '#3d4a3a',
    rock: '#2e2a33', lava: '#ffb02e', sun: '#ffd27a', fog: 'rgba(160,78,122,0.45)',
  },
];

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

export function createGame(seed = 7) {
  return {
    seed,
    mode: 'menu',           // menu | flying | paused | sector-done | game-over | victory
    sectorIndex: 0,
    score: 0,
    campaignScore: 0,
    time: 0,
    message: '',
    messageT: 0,
    events: [],             // drained by the shell for sound + particles
    player: null,
    objects: [],
    pods: [],
    stats: null,
    shake: 0,
    flash: 0,
  };
}

export function startSector(game, index) {
  const sector = SECTORS[index];
  const rng = mulberry32(game.seed * 100003 + index * 7919 + 17);
  game.sectorIndex = index;
  game.mode = 'flying';
  game.time = 0;
  game.score = 0;
  game.pods = [];
  game.events = [];
  game.shake = 0;
  game.flash = 0;
  game.player = {
    x: 0, y: 0.52, vx: 0, vy: 0, bank: 0, pitch: 0,
    dist: 0, speed: sector.cruise, heading: 42 + index * 37,
    hull: 100, energy: 100, combo: 0, bestCombo: 0,
    invuln: 0, boost: false, dropCooldown: 0, windPush: 0,
  };
  game.stats = {
    ringsHit: 0, ringsTotal: sector.rings,
    dropsHit: 0, dropsTotal: sector.drops, dropsUsed: 0,
    nearMiss: 0, thermals: 0, damageTaken: 0, landing: 0,
  };

  const objects = [];
  const spread = (count, from, to) => {
    const slots = [];
    for (let i = 0; i < count; i++) {
      slots.push(lerp(from, to, count === 1 ? 0.5 : i / (count - 1)) + (rng() - 0.5) * 90);
    }
    return slots.sort((a, b) => a - b);
  };

  // Scan rings: the spine of the route, wandering left/right and up/down so
  // the pilot is always making a decision, never just holding one key.
  let lastX = 0;
  for (const z of spread(sector.rings, 420, sector.length - 620)) {
    lastX = clamp(lastX + (rng() - 0.5) * 1.15, -0.72, 0.72);
    objects.push({
      kind: 'ring', z, x: lastX, y: 0.34 + rng() * 0.42,
      radius: 0.30, done: false, hit: false, spin: rng() * Math.PI * 2,
    });
  }
  // Sensor-drop vents on the ground. The drop predictor shows exactly where
  // a pod released now would land, so success is timing, not guesswork.
  for (const z of spread(sector.drops, 760, sector.length - 480)) {
    objects.push({
      kind: 'vent', z, x: (rng() - 0.5) * 1.25, y: 0,
      radius: 0.34, done: false, hit: false, pulse: rng() * Math.PI * 2,
    });
  }
  for (const z of spread(sector.plumes, 620, sector.length - 520)) {
    objects.push({
      kind: 'plume', z, x: (rng() - 0.5) * 1.7, y: 0,
      width: 0.20 + rng() * 0.10, height: 0.55 + rng() * 0.4,
      done: false, seed: rng() * 100,
    });
  }
  for (const z of spread(sector.spires, 540, sector.length - 420)) {
    objects.push({
      kind: 'spire', z, x: (rng() - 0.5) * 1.85, y: 0,
      width: 0.13 + rng() * 0.08, height: 0.34 + rng() * 0.44,
      done: false, seed: rng() * 100,
    });
  }
  for (const z of spread(sector.thermals, 700, sector.length - 700)) {
    objects.push({
      kind: 'thermal', z, x: (rng() - 0.5) * 1.5, y: 0.45,
      width: 0.30, done: false, seed: rng() * 100,
    });
  }
  for (const z of spread(sector.pickups, 900, sector.length - 800)) {
    objects.push({
      kind: 'pickup', z, x: (rng() - 0.5) * 1.3, y: 0.30 + rng() * 0.45,
      done: false, spin: rng() * Math.PI * 2,
    });
  }
  objects.push({ kind: 'runway', z: sector.length, x: 0, y: 0, done: false });
  objects.sort((a, b) => a.z - b.z);
  game.objects = objects;
  say(game, `${sector.name} — ${sector.brief}`, 4.5);
  return game;
}

function say(game, text, seconds = 2.4) {
  game.message = text;
  game.messageT = seconds;
}

function emit(game, type, data = {}) {
  game.events.push({ type, ...data });
}

function addScore(game, points, label, x, y) {
  const p = game.player;
  const multiplied = Math.round(points * (1 + Math.min(p.combo, 8) * 0.25));
  game.score += multiplied;
  emit(game, 'score', { points: multiplied, label, x, y });
  return multiplied;
}

export function nextObjective(game) {
  const p = game.player;
  if (!p) return null;
  let best = null;
  for (const o of game.objects) {
    if (o.done || o.z < p.dist - 30) continue;
    if (o.kind !== 'ring' && o.kind !== 'vent' && o.kind !== 'runway') continue;
    if (!best || o.z < best.z) best = o;
  }
  return best;
}

// Where a pod released this instant would touch the ground. The renderer
// draws this as a reticle; the bot uses it to time its drops.
export function dropPrediction(game) {
  const p = game.player;
  // Pod keeps most of the aircraft's forward speed and falls under gravity.
  const fallTime = Math.sqrt(Math.max(0.05, p.y) / 0.16);
  return {
    x: p.x + p.vx * fallTime * 0.55,
    z: p.dist + p.speed * 0.92 * fallTime,
    fallTime,
  };
}

export function update(game, dt, input = {}) {
  if (game.mode !== 'flying') return game;
  const sector = SECTORS[game.sectorIndex];
  const p = game.player;
  dt = clamp(dt, 0, 0.05);
  game.time += dt;
  if (game.messageT > 0) game.messageT -= dt;
  game.shake = Math.max(0, game.shake - dt * 2.2);
  game.flash = Math.max(0, game.flash - dt * 2.6);
  p.invuln = Math.max(0, p.invuln - dt);
  p.dropCooldown = Math.max(0, p.dropCooldown - dt);

  // --- flight model: arcade, forgiving, but energy and hull punish greed ---
  const steer = clamp(input.steer || 0, -1, 1);
  const climb = clamp(input.climb || 0, -1, 1);
  p.boost = Boolean(input.boost) && p.energy > 1;
  const targetSpeed = sector.cruise * (p.boost ? 1.45 : input.brake ? 0.72 : 1);
  p.speed = lerp(p.speed, targetSpeed, 1 - Math.exp(-dt * 1.6));

  // Crosswind gusts arrive in slow swells; the HUD arrow warns the pilot.
  p.windPush = sector.wind * Math.sin(p.dist * 0.004 + game.sectorIndex * 2.1);
  p.vx = lerp(p.vx, steer * 1.05 + p.windPush * 0.35, 1 - Math.exp(-dt * 3.2));
  p.vy = lerp(p.vy, climb * 0.62, 1 - Math.exp(-dt * 3.0));
  p.x = clamp(p.x + p.vx * dt, -1.05, 1.05);
  p.y = clamp(p.y + p.vy * dt, 0.10, 0.98);
  p.bank = lerp(p.bank, steer * 0.85 + p.vx * 0.22, 1 - Math.exp(-dt * 5));
  p.pitch = lerp(p.pitch, climb * 0.38, 1 - Math.exp(-dt * 5));
  p.heading = (42 + game.sectorIndex * 37 + p.x * 14 + 360) % 360;

  const prevDist = p.dist;
  p.dist += p.speed * dt;
  p.energy = clamp(p.energy - dt * (p.boost ? 4.6 : 1.15), 0, 100);
  if (p.energy <= 0) {
    p.hull -= dt * 2.2;
    if (Math.floor(game.time * 2) !== Math.floor((game.time - dt) * 2)) {
      say(game, 'Energy empty — ride a thermal or grab a charge cell!', 1.6);
      emit(game, 'alarm');
    }
  }

  if (input.drop && p.dropCooldown <= 0) {
    p.dropCooldown = 0.55;
    game.stats.dropsUsed += 1;
    game.pods.push({
      x: p.x, y: p.y - 0.04, z: p.dist + 6,
      vx: p.vx * 0.55, vz: p.speed * 0.92, vy: 0, landed: false, hit: false,
    });
    emit(game, 'drop', { x: p.x, y: p.y });
  }

  updatePods(game, dt);
  checkCrossings(game, prevDist);
  if (game.mode !== 'flying') return game;

  if (p.hull <= 0) {
    p.hull = 0;
    game.mode = 'game-over';
    say(game, 'Hull breached by ash and rock. The island keeps its secrets — this time.', 6);
    emit(game, 'crash');
  }
  return game;
}

function updatePods(game, dt) {
  for (const pod of game.pods) {
    if (pod.landed) continue;
    pod.vy -= 0.32 * dt;
    pod.y += pod.vy * dt;
    pod.x += pod.vx * dt;
    pod.z += pod.vz * dt;
    if (pod.y > 0) continue;
    pod.y = 0;
    pod.landed = true;
    let best = null;
    let bestD = Infinity;
    for (const o of game.objects) {
      if (o.kind !== 'vent' || o.done) continue;
      const d = Math.hypot((o.x - pod.x) * 1.15, (o.z - pod.z) / 260);
      if (d < bestD) { bestD = d; best = o; }
    }
    if (best && bestD < 0.42) {
      best.done = true;
      best.hit = true;
      pod.hit = true;
      game.stats.dropsHit += 1;
      game.player.combo += 1;
      game.player.bestCombo = Math.max(game.player.bestCombo, game.player.combo);
      const bullseye = bestD < 0.16;
      addScore(game, bullseye ? 420 : 280, bullseye ? 'BULLSEYE DROP' : 'SENSOR PLANTED', best.x, 0.25);
      say(game, bullseye ? 'Bullseye! The vent sensor sings.' : 'Sensor planted. Telemetry flowing.', 2.2);
      emit(game, 'drop-hit', { x: best.x, bullseye });
    } else {
      game.player.combo = 0;
      say(game, 'Pod missed the vent. Watch the landing reticle.', 2.0);
      emit(game, 'drop-miss', { x: pod.x });
    }
  }
  game.pods = game.pods.filter((pod) => !pod.landed || game.player.dist - pod.z < 500);
}

function damage(game, amount, cause) {
  const p = game.player;
  if (p.invuln > 0) return;
  p.invuln = 1.1;
  p.hull = Math.max(0, p.hull - amount);
  p.combo = 0;
  game.stats.damageTaken += amount;
  game.shake = 1;
  game.flash = 1;
  say(game, cause, 2.2);
  emit(game, 'damage', { amount });
}

function checkCrossings(game, prevDist) {
  const p = game.player;
  for (const o of game.objects) {
    if (o.done || o.z < prevDist || o.z > p.dist) continue;
    if (o.kind === 'ring') {
      o.done = true;
      const d = Math.hypot(o.x - p.x, (o.y - p.y) * 1.25);
      if (d < o.radius) {
        o.hit = true;
        game.stats.ringsHit += 1;
        p.combo += 1;
        p.bestCombo = Math.max(p.bestCombo, p.combo);
        const centred = d < o.radius * 0.42;
        addScore(game, centred ? 260 : 170, centred ? 'PERFECT SCAN' : 'RING SCANNED', o.x, o.y);
        emit(game, 'ring', { x: o.x, y: o.y, centred });
        if (p.boost) addScore(game, 90, 'BOOST SCAN', o.x, o.y);
      } else {
        p.combo = 0;
        say(game, 'Scan ring missed — follow the amber guide arrow.', 2.0);
        emit(game, 'ring-miss', { x: o.x, y: o.y });
      }
    } else if (o.kind === 'vent') {
      // Flew past an unserved vent: it stays available until well behind,
      // then closes so the objective list always moves forward.
      if (p.dist > o.z + 420) { o.done = true; p.combo = 0; }
    } else if (o.kind === 'plume') {
      o.done = true;
      if (Math.abs(o.x - p.x) < o.width && p.y < o.height) {
        damage(game, 16, 'Ash plume! Hull scorched — climb or skirt the grey columns.');
      } else if (Math.abs(o.x - p.x) < o.width + 0.16 && p.y < o.height + 0.12) {
        game.stats.nearMiss += 1;
        addScore(game, 70, 'ASH SKIM', o.x, Math.min(p.y, o.height));
        emit(game, 'near-miss', { x: o.x, y: p.y });
      }
    } else if (o.kind === 'spire') {
      o.done = true;
      if (Math.abs(o.x - p.x) < o.width && p.y < o.height) {
        damage(game, 20, 'Rock spire strike! Give the black needles more room.');
      } else if (Math.abs(o.x - p.x) < o.width + 0.15 && p.y < o.height + 0.10) {
        game.stats.nearMiss += 1;
        addScore(game, 80, 'NEAR MISS', o.x, Math.min(p.y, o.height));
        emit(game, 'near-miss', { x: o.x, y: p.y });
      }
    } else if (o.kind === 'thermal') {
      o.done = true;
      if (Math.abs(o.x - p.x) < o.width) {
        game.stats.thermals += 1;
        p.energy = clamp(p.energy + 26, 0, 100);
        p.vy += 0.35;
        addScore(game, 60, 'THERMAL LIFT', o.x, 0.55);
        say(game, 'Thermal! Free lift and charge.', 1.8);
        emit(game, 'thermal', { x: o.x });
      }
    } else if (o.kind === 'pickup') {
      o.done = true;
      if (Math.hypot(o.x - p.x, (o.y - p.y) * 1.25) < 0.30) {
        p.energy = clamp(p.energy + 34, 0, 100);
        p.hull = clamp(p.hull + 6, 0, 100);
        addScore(game, 50, 'CHARGE CELL', o.x, o.y);
        emit(game, 'pickup', { x: o.x, y: o.y });
      }
    } else if (o.kind === 'runway') {
      o.done = true;
      finishSector(game);
    }
  }
  // Vents left far behind close even between crossing checks.
  for (const o of game.objects) {
    if (o.kind === 'vent' && !o.done && p.dist > o.z + 420) {
      o.done = true;
      say(game, 'A vent went unsurveyed behind you.', 2.0);
    }
  }
}

export function sectorGrade(game) {
  const s = game.stats;
  const objectives = s.ringsHit + s.dropsHit;
  const total = s.ringsTotal + s.dropsTotal;
  const ratio = total ? objectives / total : 0;
  if (ratio >= 0.92 && game.player.hull >= 70) return 'S';
  if (ratio >= 0.78) return 'A';
  if (ratio >= 0.58) return 'B';
  if (ratio >= 0.38) return 'C';
  return 'D';
}

function finishSector(game) {
  const p = game.player;
  const centred = Math.max(0, 1 - Math.abs(p.x) / 0.55);
  const gentle = Math.max(0, 1 - Math.abs(p.y - 0.30) / 0.45);
  const landing = Math.round(500 * centred * (0.45 + 0.55 * gentle));
  game.stats.landing = landing;
  game.score += landing;
  game.campaignScore += game.score;
  const last = game.sectorIndex >= SECTORS.length - 1;
  game.mode = last ? 'victory' : 'sector-done';
  say(game, last
    ? 'Touchdown at dusk. The whole island is mapped — Emberline Survey complete!'
    : `Touchdown! Landing bonus ${landing}. Next sector when you are ready.`, 6);
  emit(game, 'landing', { landing });
}

// A competent autopilot: aims at the next objective, dodges hazards that are
// close ahead, and drops pods when the predictor sits on a vent. Used by the
// headless playtest and by the menu attract mode.
export function autopilotInput(game) {
  const p = game.player;
  if (!p || game.mode !== 'flying') return {};
  const objective = nextObjective(game);
  let targetX = objective ? objective.x : 0;
  let targetY = objective && objective.kind === 'ring' ? objective.y : 0.5;
  if (objective && objective.kind === 'runway') { targetX = 0; targetY = 0.30; }
  if (objective && objective.kind === 'vent') targetY = 0.46;
  // A vent whose drop window is opening outranks a distant ring: pods can
  // only be released before the vent passes underneath.
  const ventSoon = game.objects.find((o) => o.kind === 'vent' && !o.done
    && o.z - p.dist > 120 && o.z - p.dist < 820);
  const ringImminent = objective?.kind === 'ring' && objective.z - p.dist < 330;
  if (ventSoon && !ringImminent) { targetX = ventSoon.x; targetY = 0.46; }

  // Dodge: if a hazard is near and we are inside its column, sidestep and
  // climb. Rings are worth less than a hull.
  for (const o of game.objects) {
    if (o.done || (o.kind !== 'plume' && o.kind !== 'spire')) continue;
    const ahead = o.z - p.dist;
    if (ahead < 0 || ahead > 300) continue;
    if (Math.abs(o.x - p.x) < o.width + 0.22 && p.y < o.height + 0.05) {
      targetX = clamp(o.x + (p.x >= o.x ? 1 : -1) * (o.width + 0.42), -0.95, 0.95);
      targetY = Math.max(targetY, Math.min(0.92, o.height + 0.22));
    }
  }

  const input = {
    steer: clamp((targetX - p.x) * 2.6 - p.vx * 0.55, -1, 1),
    climb: clamp((targetY - p.y) * 3.0 - p.vy * 0.5, -1, 1),
    boost: false,
    brake: objective?.kind === 'runway' && objective.z - p.dist < 500,
    drop: false,
  };

  const pred = dropPrediction(game);
  for (const o of game.objects) {
    if (o.kind !== 'vent' || o.done || o.z <= p.dist) continue;
    const err = Math.hypot((o.x - pred.x) * 1.15, (o.z - pred.z) / 260);
    if (err < 0.20) input.drop = true;
  }
  return input;
}

export function altitudeFeet(game) {
  return Math.round(420 + game.player.y * 2860);
}
export function speedKnots(game) {
  return Math.round(game.player.speed * 1.9);
}
