// Kart physics: arcade grip, drift charging with three spark tiers,
// boost flames, and a spin that turns you exactly once when you are hit.
import { surfaceAt, boostPadAt, LAP_SAMPLES } from './track.js';

export const RACERS = [
  { name: 'YOU', color: '#e63b2e', accent: '#ffd23e', skill: 1.0 },
  { name: 'MIO', color: '#2e9be6', accent: '#ffffff', skill: 0.985 },
  { name: 'BO', color: '#37c978', accent: '#10331f', skill: 0.972 },
  { name: 'PIP', color: '#f2a81d', accent: '#5b2d00', skill: 0.96 },
  { name: 'SABLE', color: '#8b5cf6', accent: '#f5e9ff', skill: 0.952 },
  { name: 'JUN', color: '#ec5fa8', accent: '#ffffff', skill: 0.944 },
  { name: 'OTTO', color: '#14b8a6', accent: '#062e2a', skill: 0.936 },
  { name: 'WREN', color: '#f5f0e6', accent: '#e63b2e', skill: 0.928 },
];

export function makeKart(place, isPlayer) {
  const r = RACERS[place];
  return {
    place, isPlayer, name: r.name, color: r.color, accent: r.accent, skill: r.skill,
    x: 0, y: 0, angle: 0, vx: 0, vy: 0, speed: 0,
    sampleIndex: 0, progress: 0, lap: 1, finished: false, finishTime: 0,
    drifting: 0, driftCharge: 0, boostTime: 0, spinTime: 0, shieldTime: 0,
    item: null, itemRoll: 0, aiOffset: (place % 3 - 1) * 30, aiWobble: place * 1.7,
    surface: 'road', rank: place + 1, steerVis: 0,
  };
}

const TOP_SPEED = 430;
const BOOST_SPEED = 610;

export function stepKart(kart, input, dt, raceTime) {
  if (kart.spinTime > 0) {
    kart.spinTime -= dt;
    kart.angle += dt * Math.PI * 2 / 0.85; // exactly one full turn
    kart.vx *= Math.pow(0.12, dt); kart.vy *= Math.pow(0.12, dt);
    kart.x += kart.vx * dt; kart.y += kart.vy * dt;
    kart.speed = Math.hypot(kart.vx, kart.vy);
    updateProgress(kart);
    return;
  }

  const surf = surfaceAt(kart.x, kart.y, kart.sampleIndex);
  kart.surface = surf.kind;
  const grip = surf.kind === 'planks' ? 2.6 : surf.kind === 'road' ? 7.5 : 4.2;
  const surfaceCap = surf.kind === 'road' ? 1 : surf.kind === 'planks' ? 0.94 : surf.kind === 'shoulder' ? 0.55 : 0.34;

  const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
  let forward = kart.vx * fx + kart.vy * fy;
  let lateral = -kart.vx * fy + kart.vy * fx;

  const wantDrift = input.drift && Math.abs(input.steer) > 0.25 && forward > 190;
  if (wantDrift && kart.drifting === 0) kart.drifting = Math.sign(input.steer);
  if (!input.drift && kart.drifting !== 0) {
    if (kart.driftCharge > 1.15) kart.boostTime = Math.max(kart.boostTime, 1.15);
    else if (kart.driftCharge > 0.55) kart.boostTime = Math.max(kart.boostTime, 0.6);
    kart.drifting = 0; kart.driftCharge = 0;
  }
  if (kart.drifting !== 0) {
    kart.driftCharge += dt;
    kart.angle += kart.drifting * 1.72 * dt * Math.min(1, forward / 300);
    lateral += kart.drifting * 150 * dt;
  } else {
    const steerAuthority = 2.55 * Math.min(1, Math.abs(forward) / 240) * (forward < 0 ? -1 : 1);
    kart.angle += input.steer * steerAuthority * dt;
  }
  kart.steerVis = input.steer;

  const padAngle = boostPadAt(kart.x, kart.y);
  if (padAngle !== null && Math.abs(angleDiff(padAngle, kart.angle)) < 0.9) {
    kart.boostTime = Math.max(kart.boostTime, 0.85);
  }
  if (kart.boostTime > 0) kart.boostTime -= dt;
  if (kart.shieldTime > 0) kart.shieldTime -= dt;

  const cap = (kart.boostTime > 0 ? BOOST_SPEED : TOP_SPEED * kart.skill) * surfaceCap;
  const throttle = input.throttle;
  if (throttle > 0) forward += (kart.boostTime > 0 ? 620 : 400) * throttle * dt;
  else if (throttle < 0) forward += 520 * throttle * dt;
  forward -= forward * (kart.boostTime > 0 ? 0.55 : 0.85) * dt;
  if (forward > cap) forward = Math.max(cap, forward - 900 * dt);
  if (forward < -130) forward = -130;
  lateral -= lateral * Math.min(1, grip * dt * (kart.drifting ? 0.32 : 1));

  const nfx = Math.cos(kart.angle), nfy = Math.sin(kart.angle);
  kart.vx = nfx * forward - nfy * lateral;
  kart.vy = nfy * forward + nfx * lateral;
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.speed = forward;
  updateProgress(kart);
}

function updateProgress(kart) {
  const surf = surfaceAt(kart.x, kart.y, kart.sampleIndex);
  let delta = surf.index - kart.sampleIndex;
  if (delta > LAP_SAMPLES / 2) delta -= LAP_SAMPLES;
  if (delta < -LAP_SAMPLES / 2) delta += LAP_SAMPLES;
  // Clamp wild jumps so cutting across the basin cannot fake a lap.
  delta = Math.max(-6, Math.min(14, delta));
  kart.progress += delta;
  kart.sampleIndex = surf.index;
  kart.lap = Math.max(1, Math.min(3, Math.floor(kart.progress / LAP_SAMPLES) + 1));
}

export function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function driftTier(kart) {
  if (kart.drifting === 0) return 0;
  if (kart.driftCharge > 1.15) return 3;
  if (kart.driftCharge > 0.55) return 2;
  return 1;
}
