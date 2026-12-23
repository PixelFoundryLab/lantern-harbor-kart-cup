// Harbor items: comeback-weighted rolls, readable before they hit.
export const ITEMS = {
  comet: { name: 'Comet Boost', glyph: 'COMET', color: '#ffb02e' },
  ink: { name: 'Ink Slick', glyph: 'INK', color: '#3b3f8f' },
  gull: { name: 'Seagull Dive', glyph: 'GULL', color: '#f5f0e6' },
  bubble: { name: 'Bubble Shield', glyph: 'BUBBLE', color: '#57d7ff' },
  triple: { name: 'Triple Lanterns', glyph: 'x3', color: '#ff7847' },
};

// Trailing karts draw stronger comeback items; the leader mostly defends.
export function rollItem(rank, rng) {
  const r = rng();
  if (rank <= 2) return r < 0.45 ? 'ink' : r < 0.8 ? 'bubble' : 'comet';
  if (rank <= 5) return r < 0.35 ? 'comet' : r < 0.6 ? 'gull' : r < 0.82 ? 'bubble' : 'ink';
  return r < 0.34 ? 'triple' : r < 0.62 ? 'comet' : r < 0.86 ? 'gull' : 'bubble';
}

export function useItem(kart, world) {
  const item = kart.item;
  if (!item) return null;
  kart.item = null;
  if (item === 'comet') { kart.boostTime = Math.max(kart.boostTime, 1.5); return 'boost'; }
  if (item === 'triple') { kart.boostTime = Math.max(kart.boostTime, 2.6); return 'boost'; }
  if (item === 'bubble') { kart.shieldTime = 7; return 'shield'; }
  if (item === 'ink') {
    world.slicks.push({ x: kart.x - Math.cos(kart.angle) * 46, y: kart.y - Math.sin(kart.angle) * 46, life: 14, owner: kart });
    return 'ink';
  }
  if (item === 'gull') {
    world.gulls.push({
      x: kart.x + Math.cos(kart.angle) * 40, y: kart.y + Math.sin(kart.angle) * 40,
      angle: kart.angle, speed: 640, life: 3.2, owner: kart,
    });
    return 'gull';
  }
  return null;
}

export function stepProjectiles(world, dt) {
  for (const g of world.gulls) {
    // A gull hunts the nearest kart ahead of its owner, telegraphed by its cry ring.
    let target = null, best = 520;
    for (const k of world.karts) {
      if (k === g.owner || k.finished) continue;
      const d = Math.hypot(k.x - g.x, k.y - g.y);
      if (d < best) { best = d; target = k; }
    }
    if (target) {
      const want = Math.atan2(target.y - g.y, target.x - g.x);
      let diff = want - g.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      g.angle += Math.max(-2.6 * dt, Math.min(2.6 * dt, diff));
    }
    g.x += Math.cos(g.angle) * g.speed * dt;
    g.y += Math.sin(g.angle) * g.speed * dt;
    g.life -= dt;
    for (const k of world.karts) {
      if (k === g.owner || k.spinTime > 0) continue;
      if (Math.hypot(k.x - g.x, k.y - g.y) < 34) {
        hitKart(k, world);
        g.life = 0;
        break;
      }
    }
  }
  world.gulls = world.gulls.filter(g => g.life > 0);

  for (const s of world.slicks) {
    s.life -= dt;
    for (const k of world.karts) {
      if (k === s.owner || k.spinTime > 0 || s.life < 13.4 && k === s.owner) continue;
      if (Math.hypot(k.x - s.x, k.y - s.y) < 30) { hitKart(k, world); s.life = Math.min(s.life, 0.01); }
    }
  }
  world.slicks = world.slicks.filter(s => s.life > 0);
}

export function hitKart(kart, world) {
  if (kart.shieldTime > 0) {
    kart.shieldTime = 0;
    world.events.push({ type: 'shield-pop', x: kart.x, y: kart.y, t: 0 });
    return false;
  }
  kart.spinTime = 0.85;
  kart.boostTime = 0;
  kart.drifting = 0;
  kart.driftCharge = 0;
  world.events.push({ type: 'spin', x: kart.x, y: kart.y, t: 0, name: kart.name });
  return true;
}
