// Lantern Harbor Kart Cup — race director: countdown, laps, item boxes,
// kart-to-kart bumps, finish order, and staged scenes for screenshots.
import { CENTERLINE, LAP_SAMPLES, TOTAL_LAPS, gridSlot, itemBoxPositions } from './track.js';
import { makeKart, stepKart } from './karts.js';
import { rollItem, useItem, stepProjectiles } from './items.js';
import { aiInput, updateRanks } from './ai.js';
import { render, buildScenery, VIEW_W, VIEW_H } from './render.js';
import { initAudio, engineSound, sfx } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
let seed = Number(params.get('seed') || 7);
function rng() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }

const keys = {};
addEventListener('keydown', e => {
  keys[e.key.toLowerCase()] = true;
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(e.key.toLowerCase())) e.preventDefault();
  initAudio();
  if (e.key.toLowerCase() === 'r' && world.phase === 'finished') resetRace();
});
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
addEventListener('pointerdown', initAudio);

function playerInput() {
  const steer = (keys['arrowleft'] || keys['a'] ? -1 : 0) + (keys['arrowright'] || keys['d'] ? 1 : 0);
  const throttle = (keys['arrowup'] || keys['w'] ? 1 : 0) + (keys['arrowdown'] || keys['s'] ? -0.7 : 0);
  return { steer, throttle: throttle || 0.55, drift: !!(keys['shift'] || keys['x']) };
}

const world = {
  karts: [], boxes: [], slicks: [], gulls: [], events: [], sorted: [],
  scenery: buildScenery(), time: 0, raceTime: 0, phase: 'countdown',
  countdown: 3.4, banner: null, bannerTime: 0, camera: { x: 0, y: 0 },
};

function resetRace() {
  world.karts = [];
  for (let i = 0; i < 8; i++) {
    const kart = makeKart(i, i === 0);
    const slot = gridSlot(i);
    kart.x = slot.x; kart.y = slot.y; kart.angle = slot.angle;
    kart.sampleIndex = slot.index;
    kart.progress = slot.index - LAP_SAMPLES;
    world.karts.push(kart);
  }
  world.boxes = itemBoxPositions();
  world.slicks = []; world.gulls = []; world.events = [];
  world.raceTime = 0; world.phase = 'countdown'; world.countdown = 3.4;
  world.banner = null;
  world.sorted = updateRanks(world);
  world.camera = { x: world.karts[0].x, y: world.karts[0].y };
}

let lastCountdownInt = 4;
function step(dt) {
  world.time += dt;
  if (world.bannerTime > 0) { world.bannerTime -= dt; if (world.bannerTime <= 0) world.banner = null; }

  if (world.phase === 'countdown') {
    world.countdown -= dt;
    const n = Math.ceil(world.countdown);
    if (n !== lastCountdownInt && n >= 1) { lastCountdownInt = n; sfx.countdown(); }
    if (world.countdown <= 0) { world.phase = 'race'; world.banner = 'GO!'; world.bannerTime = 1.1; sfx.go(); }
    world.camera.x += (world.karts[0].x - world.camera.x) * 0.08;
    world.camera.y += (world.karts[0].y - world.camera.y) * 0.08;
    return;
  }
  if (world.phase === 'race') world.raceTime += dt;

  const player = world.karts[0];
  if ((keys[' '] || keys['enter']) && player.item && player.itemRoll <= 0) {
    const used = useItem(player, world);
    keys[' '] = false; keys['enter'] = false;
    if (used === 'boost') sfx.boost();
    if (used === 'gull') sfx.gull();
  }

  for (const kart of world.karts) {
    if (kart.finished) {
      stepKart(kart, aiInput(kart, world, dt), dt, world.raceTime);
      continue;
    }
    const input = kart.isPlayer ? playerInput() : aiInput(kart, world, dt);
    const prevLap = kart.lap;
    stepKart(kart, input, dt, world.raceTime);
    if (kart.lap > prevLap && kart.isPlayer) {
      world.banner = kart.lap === TOTAL_LAPS ? 'FINAL LAP!' : `LAP ${kart.lap}`;
      world.bannerTime = 1.6;
      sfx.lap();
    }
    if (kart.progress >= LAP_SAMPLES * TOTAL_LAPS && !kart.finished) {
      kart.finished = true;
      kart.finishTime = world.raceTime;
      if (kart.isPlayer) { world.phase = 'finished'; sfx.finish(); }
    }
    if (kart.itemRoll > 0) kart.itemRoll -= dt;
  }

  // Kart-to-kart bumps: soft shove, faster kart keeps its line.
  for (let i = 0; i < world.karts.length; i++) {
    for (let j = i + 1; j < world.karts.length; j++) {
      const a = world.karts[i], b = world.karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.01 && d < 46) {
        const push = (46 - d) / 2;
        const ux = dx / d, uy = dy / d;
        a.x -= ux * push; a.y -= uy * push;
        b.x += ux * push; b.y += uy * push;
        const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
        if (rel < 0) {
          a.vx += ux * rel * 0.42; a.vy += uy * rel * 0.42;
          b.vx -= ux * rel * 0.42; b.vy -= uy * rel * 0.42;
        }
      }
    }
  }

  // Item boxes: drive through, roulette, then the item is yours.
  for (const box of world.boxes) {
    if (box.taken > 0) { box.taken -= dt; continue; }
    for (const kart of world.karts) {
      if (!kart.item && kart.itemRoll <= 0 && Math.hypot(kart.x - box.x, kart.y - box.y) < 40) {
        box.taken = 6;
        kart.itemRoll = 0.85;
        kart.pendingItem = rollItem(kart.rank, rng);
        if (kart.isPlayer) sfx.item();
        break;
      }
    }
  }
  for (const kart of world.karts) {
    if (kart.itemRoll <= 0 && kart.pendingItem) {
      kart.item = kart.pendingItem;
      kart.pendingItem = null;
    }
  }

  stepProjectiles(world, dt);
  world.sorted = updateRanks(world);

  const lead = 90;
  const tx = player.x + Math.cos(player.angle) * lead;
  const ty = player.y + Math.sin(player.angle) * lead;
  world.camera.x += (tx - world.camera.x) * Math.min(1, dt * 4.2);
  world.camera.y += (ty - world.camera.y) * Math.min(1, dt * 4.2);
  engineSound(Math.min(1, Math.abs(player.speed) / 560), player.drifting !== 0);
}

// --- Staged screenshot scenes: real game state, posed mid-action. ---
function placeKart(kart, sample, offset, progressLaps) {
  const p = CENTERLINE[((sample % LAP_SAMPLES) + LAP_SAMPLES) % LAP_SAMPLES];
  kart.x = p.x + p.nx * offset;
  kart.y = p.y + p.ny * offset;
  kart.angle = p.angle;
  kart.sampleIndex = ((sample % LAP_SAMPLES) + LAP_SAMPLES) % LAP_SAMPLES;
  kart.progress = progressLaps * LAP_SAMPLES + kart.sampleIndex;
  kart.lap = Math.min(3, progressLaps + 1);
  kart.speed = 392;
  kart.vx = Math.cos(p.angle) * 392;
  kart.vy = Math.sin(p.angle) * 392;
}

function stageShot(name) {
  resetRace();
  world.phase = 'race';
  const K = world.karts;
  if (name === 'cover') {
    // Pack battle on the lighthouse straight: player drifting with boost
    // flames, item in hand, rivals either side, boxes ahead.
    world.raceTime = 74.32;
    placeKart(K[0], 44, -18, 1); K[0].drifting = 1; K[0].driftCharge = 1.25; K[0].boostTime = 0.9;
    K[0].item = 'gull'; K[0].angle += 0.34;
    placeKart(K[1], 50, 34, 1); K[1].shieldTime = 5;
    placeKart(K[2], 39, 40, 1);
    placeKart(K[3], 36, -52, 1); K[3].boostTime = 0.7;
    placeKart(K[4], 31, 8, 1);
    placeKart(K[5], 27, -38, 1);
    placeKart(K[6], 23, 44, 1);
    placeKart(K[7], 19, -6, 1);
    world.banner = 'LAP 2';
  } else if (name === 'grid') {
    world.phase = 'countdown'; world.countdown = 2.2; world.raceTime = 0;
    world.banner = null;
  } else if (name === 'items') {
    // Item chaos at the fish-market hairpin: gull diving, ink down, shield up.
    world.raceTime = 118.7;
    placeKart(K[0], 132, 6, 1); K[0].item = 'comet'; K[0].shieldTime = 4;
    placeKart(K[1], 141, -30, 1);
    placeKart(K[2], 137, 42, 1); K[2].spinTime = 0.4; K[2].angle += 2.4;
    placeKart(K[3], 126, -46, 1); K[3].boostTime = 1.1;
    placeKart(K[4], 121, 30, 1);
    placeKart(K[5], 116, -12, 1);
    placeKart(K[6], 111, 48, 1);
    placeKart(K[7], 106, -40, 1);
    const gp = CENTERLINE[148];
    world.gulls.push({ x: gp.x, y: gp.y, angle: gp.angle, speed: 640, life: 2, owner: K[0] });
    const sp = CENTERLINE[124];
    world.slicks.push({ x: sp.x + sp.nx * 20, y: sp.y + sp.ny * 20, life: 10, owner: K[3] });
    world.banner = 'SEAGULL DIVE!';
  } else if (name === 'finish') {
    // Final-lap run to the checker band, player leading under the lanterns.
    world.raceTime = 176.45;
    placeKart(K[0], LAP_SAMPLES - 26, -10, 2); K[0].boostTime = 1.2; K[0].item = 'bubble';
    placeKart(K[1], LAP_SAMPLES - 38, 36, 2); K[1].boostTime = 0.8;
    placeKart(K[2], LAP_SAMPLES - 47, -44, 2);
    placeKart(K[3], LAP_SAMPLES - 58, 12, 2);
    placeKart(K[4], LAP_SAMPLES - 70, -30, 2);
    placeKart(K[5], LAP_SAMPLES - 82, 42, 2);
    placeKart(K[6], LAP_SAMPLES - 94, -8, 2);
    placeKart(K[7], LAP_SAMPLES - 106, 28, 2);
    world.banner = 'FINAL LAP!';
  }
  world.sorted = updateRanks(world);
  world.camera = { x: K[0].x + Math.cos(K[0].angle) * 60, y: K[0].y + Math.sin(K[0].angle) * 60 };
  world.time = 12.5;
}

resetRace();
if (shot) {
  stageShot(shot);
  render(ctx, world);
  document.title = 'shot-ready';
} else {
  let last = performance.now();
  function frame(now) {
    let dt = Math.min(0.033, (now - last) / 1000);
    last = now;
    step(dt);
    render(ctx, world);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
