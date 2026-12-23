// Rival drivers: racing-line followers with per-kart offsets, drift habits,
// item timing, and mild rubber-banding so the pack stays a pack.
import { CENTERLINE, LAP_SAMPLES } from './track.js';
import { angleDiff } from './karts.js';
import { useItem } from './items.js';

export function aiInput(kart, world, dt) {
  const lookAhead = 16 + Math.round(Math.abs(kart.speed) / 28);
  const targetIndex = ((kart.sampleIndex + lookAhead) % LAP_SAMPLES + LAP_SAMPLES) % LAP_SAMPLES;
  const p = CENTERLINE[targetIndex];
  const wobble = Math.sin(world.time * 0.7 + kart.aiWobble) * 16;
  const tx = p.x + p.nx * (kart.aiOffset + wobble);
  const ty = p.y + p.ny * (kart.aiOffset + wobble);
  const want = Math.atan2(ty - kart.y, tx - kart.x);
  const diff = angleDiff(want, kart.angle);
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  // Brake only for the sharpest harbor hairpins; drift the medium ones.
  const sharp = Math.abs(diff) > 0.95 && kart.speed > 300;
  const drift = Math.abs(diff) > 0.42 && kart.speed > 260 && kart.driftCharge < 1.3;

  // Rubber-band: far behind gets a tailwind, far ahead eases off.
  const leader = world.karts.reduce((m, k) => Math.max(m, k.progress), -Infinity);
  const gap = leader - kart.progress;
  kart.skillBoost = gap > 90 ? 1.045 : gap < 18 && kart.rank === 1 ? 0.985 : 1;

  // Item timing: boosts on straights, gulls when someone is in range ahead.
  if (kart.item && world.phase === 'race') {
    const ahead = world.karts.some(k => k !== kart && k.progress > kart.progress && k.progress - kart.progress < 60);
    if ((kart.item === 'comet' || kart.item === 'triple') && Math.abs(diff) < 0.3) useItem(kart, world);
    else if (kart.item === 'gull' && ahead) useItem(kart, world);
    else if (kart.item === 'ink' && kart.rank <= 3) useItem(kart, world);
    else if (kart.item === 'bubble' && kart.shieldTime <= 0) useItem(kart, world);
  }

  return { steer, throttle: sharp ? 0.25 : 1, drift };
}

export function updateRanks(world) {
  const sorted = [...world.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  sorted.forEach((k, i) => { k.rank = i + 1; });
  return sorted;
}
