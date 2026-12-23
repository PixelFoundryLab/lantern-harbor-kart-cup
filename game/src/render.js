// Rendering: fog-harbor night circuit, lantern-lit docks, distinct karts,
// and a HUD that reads at a glance — position, lap, item, minimap, drift.
import { CENTERLINE, LAP_SAMPLES, TRACK_WIDTH, shortcutEndpoints, SHORTCUT, BOOST_PADS } from './track.js';
import { ITEMS } from './items.js';
import { driftTier } from './karts.js';

export const VIEW_W = 1280, VIEW_H = 800;

// Deterministic harbor dressing placed once, kept off the racing surface.
function seededRandom(seed) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}
export function buildScenery() {
  const rng = seededRandom(20261222);
  const items = [];
  const kinds = ['warehouse', 'crates', 'lantern', 'boat', 'barrels', 'stall'];
  for (let i = 0; i < 340; i++) {
    const x = -1500 + rng() * 3000, y = -1400 + rng() * 2800;
    let clear = true;
    for (let j = 0; j < LAP_SAMPLES; j += 4) {
      const p = CENTERLINE[j];
      if ((p.x - x) ** 2 + (p.y - y) ** 2 < 150 ** 2) { clear = false; break; }
    }
    if (clear) items.push({ kind: kinds[i % kinds.length], x, y, rot: rng() * Math.PI, hue: rng() });
  }
  return items;
}

function drawWater(ctx, cam) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#0d2b45'); grad.addColorStop(1, '#081a2e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.strokeStyle = 'rgba(120,200,255,0.10)';
  ctx.lineWidth = 2;
  const t = performance.now() / 1400;
  for (let i = 0; i < 46; i++) {
    const x = ((i * 173 + Math.sin(t + i) * 22 - cam.x * 0.92) % (VIEW_W + 160) + VIEW_W + 160) % (VIEW_W + 160) - 80;
    const y = ((i * 97 - cam.y * 0.92) % (VIEW_H + 80) + VIEW_H + 80) % (VIEW_H + 80) - 40;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 44, y); ctx.stroke();
  }
}

function pathCenterline(ctx, cam, width, style) {
  ctx.strokeStyle = style;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i <= LAP_SAMPLES; i++) {
    const p = CENTERLINE[i % LAP_SAMPLES];
    const x = p.x - cam.x + VIEW_W / 2, y = p.y - cam.y + VIEW_H / 2;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

function drawTrack(ctx, cam) {
  // Dock apron, red-white kerbs, asphalt, then the painted center dashes.
  pathCenterline(ctx, cam, TRACK_WIDTH + 92, '#5a4632');
  pathCenterline(ctx, cam, TRACK_WIDTH + 26, '#c73e33');
  pathCenterline(ctx, cam, TRACK_WIDTH + 8, '#f3ead8');
  pathCenterline(ctx, cam, TRACK_WIDTH, '#333a45');
  ctx.setLineDash([26, 34]);
  pathCenterline(ctx, cam, 5, 'rgba(255,230,160,0.75)');
  ctx.setLineDash([]);

  // Plank-bridge shortcut with rails and a SHORTCUT sign.
  const s = shortcutEndpoints();
  const ax = s.ax - cam.x + VIEW_W / 2, ay = s.ay - cam.y + VIEW_H / 2;
  const bx = s.bx - cam.x + VIEW_W / 2, by = s.by - cam.y + VIEW_H / 2;
  ctx.strokeStyle = '#8a6a44'; ctx.lineWidth = SHORTCUT.width; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
  ctx.strokeStyle = 'rgba(60,40,20,0.55)'; ctx.lineWidth = 3;
  const steps = 26;
  for (let i = 0; i <= steps; i++) {
    const x = ax + (bx - ax) * i / steps, y = ay + (by - ay) * i / steps;
    const ang = Math.atan2(by - ay, bx - ax) + Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(ang) * SHORTCUT.width / 2, y + Math.sin(ang) * SHORTCUT.width / 2);
    ctx.lineTo(x - Math.cos(ang) * SHORTCUT.width / 2, y - Math.sin(ang) * SHORTCUT.width / 2);
    ctx.stroke();
  }

  // Start/finish checker band.
  const p = CENTERLINE[0];
  ctx.save();
  ctx.translate(p.x - cam.x + VIEW_W / 2, p.y - cam.y + VIEW_H / 2);
  ctx.rotate(p.angle);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 10; c++) {
    ctx.fillStyle = (r + c) % 2 ? '#111' : '#fff';
    ctx.fillRect(-14 + r * 10, -TRACK_WIDTH / 2 + c * TRACK_WIDTH / 10, 10, TRACK_WIDTH / 10);
  }
  ctx.restore();

  // Boost pads: glowing chevrons.
  for (const idx of BOOST_PADS) {
    const b = CENTERLINE[idx % LAP_SAMPLES];
    ctx.save();
    ctx.translate(b.x - cam.x + VIEW_W / 2, b.y - cam.y + VIEW_H / 2);
    ctx.rotate(b.angle);
    ctx.fillStyle = 'rgba(255,176,46,0.9)';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 26 - 12, -34); ctx.lineTo(i * 26 + 14, 0); ctx.lineTo(i * 26 - 12, 34);
      ctx.lineTo(i * 26 - 24, 0); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
}

function drawScenery(ctx, cam, scenery, time) {
  for (const it of scenery) {
    const x = it.x - cam.x + VIEW_W / 2, y = it.y - cam.y + VIEW_H / 2;
    if (x < -160 || x > VIEW_W + 160 || y < -160 || y > VIEW_H + 160) continue;
    ctx.save(); ctx.translate(x, y); ctx.rotate(it.rot);
    if (it.kind === 'warehouse') {
      ctx.fillStyle = it.hue > 0.5 ? '#6b4a35' : '#54606e';
      ctx.fillRect(-56, -38, 112, 76);
      ctx.fillStyle = '#3d2c20'; ctx.fillRect(-56, -38, 112, 16);
      ctx.fillStyle = 'rgba(255,205,110,0.95)';
      for (let i = 0; i < 4; i++) ctx.fillRect(-44 + i * 26, -6, 14, 18);
    } else if (it.kind === 'crates') {
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = ['#a97c4f', '#8a6238', '#c09a68'][i];
        ctx.fillRect(-30 + i * 24, -18 + (i % 2) * 20, 30, 30);
        ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.strokeRect(-30 + i * 24, -18 + (i % 2) * 20, 30, 30);
      }
    } else if (it.kind === 'lantern') {
      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 52);
      glow.addColorStop(0, 'rgba(255,190,90,0.85)'); glow.addColorStop(1, 'rgba(255,150,50,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, 52, 0, 7); ctx.fill();
      ctx.fillStyle = '#ff7847'; ctx.beginPath(); ctx.ellipse(0, 0, 13, 17, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffd23e'; ctx.fillRect(-13, -3, 26, 6);
    } else if (it.kind === 'boat') {
      ctx.fillStyle = '#7a4a2b';
      ctx.beginPath(); ctx.moveTo(-58, 0); ctx.lineTo(58, 0); ctx.lineTo(36, 24); ctx.lineTo(-36, 24); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e8ddc8'; ctx.fillRect(-6, -44, 5, 44);
      ctx.beginPath(); ctx.moveTo(0, -44); ctx.lineTo(34, -4); ctx.lineTo(0, -4); ctx.closePath();
      ctx.fillStyle = 'rgba(245,240,230,0.92)'; ctx.fill();
    } else if (it.kind === 'stall') {
      ctx.fillStyle = '#8a4a3a'; ctx.fillRect(-42, -24, 84, 48);
      for (let i = 0; i < 6; i++) { ctx.fillStyle = i % 2 ? '#f3ead8' : '#c73e33'; ctx.fillRect(-42 + i * 14, -34, 14, 16); }
      ctx.fillStyle = '#ffd23e';
      for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(-30 + i * 15, 4 + Math.sin(time * 2 + i) * 2, 6, 0, 7); ctx.fill(); }
    } else {
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = '#6e5136'; ctx.beginPath(); ctx.arc(-22 + i * 22, (i % 2) * 14 - 7, 13, 0, 7); ctx.fill();
        ctx.strokeStyle = '#3d2c20'; ctx.stroke();
      }
    }
    ctx.restore();
  }
}

export function drawKart(ctx, kart, cam, time) {
  const x = kart.x - cam.x + VIEW_W / 2, y = kart.y - cam.y + VIEW_H / 2;
  ctx.save(); ctx.translate(x, y);
  // Shadow and boost flames under the body.
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(4, 8, 30, 17, kart.angle, 0, 7); ctx.fill();
  ctx.rotate(kart.angle);
  if (kart.boostTime > 0) {
    const flick = 26 + Math.sin(time * 40 + kart.place) * 9;
    const flame = ctx.createLinearGradient(-24, 0, -24 - flick - 22, 0);
    flame.addColorStop(0, '#fff3b0'); flame.addColorStop(0.45, '#ff9f2e'); flame.addColorStop(1, 'rgba(230,59,46,0)');
    ctx.fillStyle = flame;
    ctx.beginPath(); ctx.moveTo(-22, -9); ctx.lineTo(-24 - flick - 24, 0); ctx.lineTo(-22, 9); ctx.closePath(); ctx.fill();
  }
  const tier = driftTier(kart);
  if (tier > 0) {
    ctx.fillStyle = ['#fff', '#7dd7ff', '#ffb02e', '#ff5fa8'][tier];
    for (let i = 0; i < 7; i++) {
      const sx = -20 - Math.random() * 22, sy = (Math.random() - 0.5) * 34;
      ctx.beginPath(); ctx.arc(sx, sy, 2.6, 0, 7); ctx.fill();
    }
  }
  // Wheels, body, nose, seat, driver helmet — each kart its own colour.
  ctx.fillStyle = '#15181d';
  for (const [wx, wy] of [[16, -17], [16, 17], [-16, -18], [-16, 18]]) {
    ctx.save(); ctx.translate(wx, wy); ctx.rotate(wx > 0 ? kart.steerVis * 0.4 : 0);
    ctx.fillRect(-8, -5, 16, 10); ctx.restore();
  }
  ctx.fillStyle = kart.color;
  ctx.beginPath();
  ctx.moveTo(30, 0); ctx.lineTo(16, -15); ctx.lineTo(-20, -15); ctx.lineTo(-27, -7);
  ctx.lineTo(-27, 7); ctx.lineTo(-20, 15); ctx.lineTo(16, 15); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = kart.accent;
  ctx.fillRect(-4, -15, 9, 30);
  ctx.fillRect(-29, -19, 7, 38); // rear wing
  ctx.fillStyle = '#22262e'; ctx.beginPath(); ctx.ellipse(-8, 0, 11, 10, 0, 0, 7); ctx.fill();
  ctx.fillStyle = kart.accent; ctx.beginPath(); ctx.arc(-6, 0, 8.5, 0, 7); ctx.fill();
  ctx.fillStyle = '#1b2a3a'; ctx.fillRect(0, -6, 5, 12); // visor
  ctx.restore();

  if (kart.shieldTime > 0) {
    ctx.strokeStyle = 'rgba(87,215,255,0.9)'; ctx.lineWidth = 4;
    ctx.fillStyle = 'rgba(87,215,255,0.16)';
    ctx.beginPath(); ctx.arc(x, y, 42 + Math.sin(time * 6) * 3, 0, 7); ctx.fill(); ctx.stroke();
  }
  // Name plate so the pack reads at a glance.
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  const label = kart.isPlayer ? 'YOU' : kart.name;
  ctx.fillRect(x - 26, y - 52, 52, 20);
  ctx.fillStyle = kart.isPlayer ? '#ffd23e' : '#fff';
  ctx.fillText(label, x, y - 37);
}

function drawItems(ctx, cam, world, time) {
  for (const box of world.boxes) {
    if (box.taken > 0) continue;
    const x = box.x - cam.x + VIEW_W / 2, y = box.y - cam.y + VIEW_H / 2;
    if (x < -60 || x > VIEW_W + 60 || y < -60 || y > VIEW_H + 60) continue;
    const bob = Math.sin(time * 3 + box.x * 0.01) * 4;
    ctx.save(); ctx.translate(x, y + bob); ctx.rotate(Math.sin(time * 2) * 0.14);
    ctx.fillStyle = 'rgba(255,190,90,0.35)';
    ctx.beginPath(); ctx.arc(0, 0, 30, 0, 7); ctx.fill();
    ctx.fillStyle = '#ff7847'; ctx.fillRect(-17, -17, 34, 34);
    ctx.strokeStyle = '#ffd23e'; ctx.lineWidth = 4; ctx.strokeRect(-17, -17, 34, 34);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 24px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('?', 0, 9);
    ctx.restore();
  }
  for (const s of world.slicks) {
    const x = s.x - cam.x + VIEW_W / 2, y = s.y - cam.y + VIEW_H / 2;
    ctx.fillStyle = 'rgba(24,26,70,0.88)';
    ctx.beginPath(); ctx.ellipse(x, y, 30, 20, 0.4, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(140,160,255,0.5)';
    ctx.beginPath(); ctx.ellipse(x - 8, y - 5, 12, 6, 0.4, 0, 7); ctx.fill();
  }
  for (const g of world.gulls) {
    const x = g.x - cam.x + VIEW_W / 2, y = g.y - cam.y + VIEW_H / 2;
    ctx.save(); ctx.translate(x, y); ctx.rotate(g.angle);
    const flap = Math.sin(time * 18) * 12;
    ctx.fillStyle = '#f5f0e6';
    ctx.beginPath(); ctx.ellipse(0, 0, 17, 8, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-2, 0); ctx.lineTo(-16, -20 - flap); ctx.lineTo(6, -4); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-2, 0); ctx.lineTo(-16, 20 + flap); ctx.lineTo(6, 4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffb02e';
    ctx.beginPath(); ctx.moveTo(16, -3); ctx.lineTo(27, 0); ctx.lineTo(16, 3); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,90,90,0.65)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x, y, 30 + Math.sin(time * 10) * 5, 0, 7); ctx.stroke();
  }
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(8,20,36,0.78)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,210,62,0.55)'; ctx.lineWidth = 2; ctx.stroke();
}

function drawHud(ctx, world) {
  const player = world.karts[0];
  // Title ribbon.
  panel(ctx, 22, 18, 430, 64);
  ctx.fillStyle = '#ffd23e'; ctx.font = '900 27px system-ui'; ctx.textAlign = 'left';
  ctx.fillText('LANTERN HARBOR KART CUP', 40, 52);
  ctx.fillStyle = '#cfe6ff'; ctx.font = '600 16px system-ui';
  ctx.fillText('Fog Harbor Grand Prix · 8 karts · plank-bridge shortcut', 40, 74);

  // Position + lap, big.
  panel(ctx, 22, 96, 196, 118);
  ctx.fillStyle = '#fff'; ctx.font = '900 64px system-ui';
  ctx.fillText(`${player.rank}${['st', 'nd', 'rd'][player.rank - 1] || 'th'}`, 40, 162);
  ctx.fillStyle = '#ffd23e'; ctx.font = '800 25px system-ui';
  ctx.fillText(`LAP ${player.lap}/3`, 40, 198);

  // Item slot.
  panel(ctx, 1052, 18, 206, 118);
  ctx.fillStyle = '#cfe6ff'; ctx.font = '700 16px system-ui'; ctx.textAlign = 'center';
  ctx.fillText('ITEM  [Space]', 1155, 44);
  if (player.itemRoll > 0) {
    const names = Object.values(ITEMS);
    const it = names[Math.floor(world.time * 14) % names.length];
    ctx.fillStyle = it.color; ctx.font = '900 30px system-ui';
    ctx.fillText(it.glyph, 1155, 92);
  } else if (player.item) {
    const it = ITEMS[player.item];
    ctx.fillStyle = it.color; ctx.font = '900 32px system-ui';
    ctx.fillText(it.glyph, 1155, 88);
    ctx.fillStyle = '#fff'; ctx.font = '600 15px system-ui';
    ctx.fillText(it.name, 1155, 114);
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.font = '900 34px system-ui';
    ctx.fillText('—', 1155, 94);
  }

  // Standings tower.
  panel(ctx, 1052, 150, 206, 252);
  ctx.textAlign = 'left'; ctx.fillStyle = '#ffd23e'; ctx.font = '800 17px system-ui';
  ctx.fillText('STANDINGS', 1070, 178);
  world.sorted.forEach((k, i) => {
    const y = 206 + i * 24;
    ctx.fillStyle = k.color; ctx.fillRect(1070, y - 13, 16, 16);
    ctx.fillStyle = k.isPlayer ? '#ffd23e' : '#eaf3ff';
    ctx.font = `${k.isPlayer ? '900' : '600'} 17px system-ui`;
    ctx.fillText(`${i + 1}. ${k.name}${k.finished ? '  FIN' : ''}`, 1094, y);
  });

  // Minimap.
  panel(ctx, 22, 560, 232, 222);
  ctx.save();
  ctx.translate(138, 671); ctx.scale(0.088, 0.088);
  ctx.strokeStyle = '#8fb8d8'; ctx.lineWidth = 26; ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i <= LAP_SAMPLES; i++) {
    const p = CENTERLINE[i % LAP_SAMPLES];
    if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();
  for (const k of world.karts) {
    ctx.fillStyle = k.color;
    ctx.beginPath(); ctx.arc(k.x, k.y, k.isPlayer ? 62 : 46, 0, 7); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 14; ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = '#cfe6ff'; ctx.font = '700 15px system-ui'; ctx.textAlign = 'left';
  ctx.fillText('HARBOR MAP', 40, 588);

  // Speed + drift meter + race clock.
  panel(ctx, 972, 664, 286, 118);
  ctx.fillStyle = '#fff'; ctx.font = '900 40px system-ui'; ctx.textAlign = 'right';
  ctx.fillText(`${Math.max(0, Math.round(player.speed * 0.36))}`, 1170, 716);
  ctx.fillStyle = '#cfe6ff'; ctx.font = '700 16px system-ui';
  ctx.fillText('km/h', 1236, 716);
  ctx.textAlign = 'left'; ctx.fillStyle = '#ffd23e'; ctx.font = '800 19px system-ui';
  ctx.fillText(formatTime(world.raceTime), 992, 700);
  const tier = driftTier(player);
  ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(992, 728, 246, 16);
  ctx.fillStyle = ['#7dd7ff', '#7dd7ff', '#ffb02e', '#ff5fa8'][tier];
  ctx.fillRect(992, 728, 246 * Math.min(1, player.driftCharge / 1.3), 16);
  ctx.fillStyle = '#fff'; ctx.font = '700 14px system-ui';
  ctx.fillText(tier ? `DRIFT x${tier} — release for boost!` : 'Hold SHIFT in corners to drift', 992, 766);

  if (world.phase === 'countdown') {
    ctx.fillStyle = 'rgba(4,12,24,0.35)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23e'; ctx.font = '900 130px system-ui';
    ctx.fillText(world.countdown > 0.4 ? String(Math.ceil(world.countdown)) : 'GO!', VIEW_W / 2, 430);
    ctx.fillStyle = '#fff'; ctx.font = '700 26px system-ui';
    ctx.fillText('Arrows / WASD drive · SHIFT drift · SPACE item', VIEW_W / 2, 486);
  }
  if (world.banner) {
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(8,20,36,0.82)';
    ctx.beginPath(); ctx.roundRect(VIEW_W / 2 - 330, 108, 660, 76, 18); ctx.fill();
    ctx.strokeStyle = '#ffd23e'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#ffd23e'; ctx.font = '900 42px system-ui';
    ctx.fillText(world.banner, VIEW_W / 2, 158);
  }
  if (world.phase === 'finished') {
    ctx.fillStyle = 'rgba(4,12,24,0.55)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    panel(ctx, 390, 170, 500, 430);
    ctx.textAlign = 'center'; ctx.fillStyle = '#ffd23e'; ctx.font = '900 46px system-ui';
    ctx.fillText(player.rank === 1 ? 'HARBOR CHAMPION!' : `FINISHED ${player.rank}${['st', 'nd', 'rd'][player.rank - 1] || 'th'}`, VIEW_W / 2, 238);
    ctx.fillStyle = '#fff'; ctx.font = '600 21px system-ui';
    ctx.fillText(`Your time ${formatTime(player.finishTime)}`, VIEW_W / 2, 276);
    world.sorted.forEach((k, i) => {
      ctx.fillStyle = k.isPlayer ? '#ffd23e' : '#eaf3ff';
      ctx.font = `${k.isPlayer ? '900' : '600'} 23px system-ui`;
      ctx.fillText(`${i + 1}.  ${k.name}   ${k.finished ? formatTime(k.finishTime) : 'racing…'}`, VIEW_W / 2, 326 + i * 32);
    });
    ctx.fillStyle = '#cfe6ff'; ctx.font = '700 19px system-ui';
    ctx.fillText('Press R to race again', VIEW_W / 2, 580);
  }
}

export function formatTime(sec) {
  const m = Math.floor(sec / 60), s = sec - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

export function render(ctx, world) {
  const player = world.karts[0];
  const cam = world.camera || { x: player.x, y: player.y };
  drawWater(ctx, cam);
  drawScenery(ctx, cam, world.scenery, world.time);
  drawTrack(ctx, cam);
  drawItems(ctx, cam, world, world.time);
  const byY = [...world.karts].sort((a, b) => a.y - b.y);
  for (const k of byY) drawKart(ctx, k, cam, world.time);
  // Fog vignette for the harbor mood, kept light so the race stays readable.
  const fog = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, 340, VIEW_W / 2, VIEW_H / 2, 820);
  fog.addColorStop(0, 'rgba(180,210,235,0)');
  fog.addColorStop(1, 'rgba(160,195,225,0.20)');
  ctx.fillStyle = fog; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawHud(ctx, world);
}
