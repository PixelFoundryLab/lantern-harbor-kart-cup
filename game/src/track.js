// Lantern Harbor circuit: a closed spline loop around the fog-harbor docks,
// with a plank-bridge shortcut across the basin that rewards a brave line.
export const TRACK_WIDTH = 150;
export const TOTAL_LAPS = 3;

const CONTROL_POINTS = [
  [0, -980], [520, -940], [900, -700], [1010, -300], [860, 60],
  [1010, 420], [820, 760], [420, 900], [40, 820], [-300, 960],
  [-720, 860], [-980, 520], [-900, 120], [-1080, -260], [-900, -640],
  [-520, -880],
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildCenterline(samplesPerSpan = 26) {
  const pts = [];
  const n = CONTROL_POINTS.length;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL_POINTS[(i - 1 + n) % n], p1 = CONTROL_POINTS[i];
    const p2 = CONTROL_POINTS[(i + 1) % n], p3 = CONTROL_POINTS[(i + 2) % n];
    for (let s = 0; s < samplesPerSpan; s++) pts.push(catmullRom(p0, p1, p2, p3, s / samplesPerSpan));
  }
  return pts.map(([x, y], i) => {
    const [nx, ny] = pts[(i + 1) % pts.length];
    const [px, py] = pts[(i - 1 + pts.length) % pts.length];
    const angle = Math.atan2(ny - py, nx - px);
    return { x, y, angle, nx: -Math.sin(angle), ny: Math.cos(angle) };
  });
}

export const CENTERLINE = buildCenterline();
export const LAP_SAMPLES = CENTERLINE.length;

// The shortcut: a narrow plank bridge cutting the south-east hairpin.
// Riding it is faster but the planks are slick and the drop is wet.
export const SHORTCUT = { from: 150, to: 196, width: 64 };
export function shortcutEndpoints() {
  const a = CENTERLINE[SHORTCUT.from], b = CENTERLINE[SHORTCUT.to];
  return { ax: a.x, ay: a.y, bx: b.x, by: b.y };
}

function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  let t = ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + dx * t, cy = ay + dy * t;
  return { dist: Math.hypot(px - cx, py - cy), t };
}

// Nearest centerline sample near a hint index (karts move continuously).
export function nearestSample(x, y, hint = 0) {
  let best = hint, bestD = Infinity;
  for (let off = -40; off <= 60; off++) {
    const i = ((hint + off) % LAP_SAMPLES + LAP_SAMPLES) % LAP_SAMPLES;
    const p = CENTERLINE[i];
    const d = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

export function surfaceAt(x, y, hint) {
  const near = nearestSample(x, y, hint);
  if (near.dist <= TRACK_WIDTH / 2) return { kind: 'road', index: near.index, dist: near.dist };
  const s = shortcutEndpoints();
  const sc = distToSegment(x, y, s.ax, s.ay, s.bx, s.by);
  if (sc.dist <= SHORTCUT.width / 2) {
    const index = Math.round(SHORTCUT.from + (SHORTCUT.to - SHORTCUT.from) * sc.t);
    return { kind: 'planks', index, dist: sc.dist };
  }
  if (near.dist <= TRACK_WIDTH / 2 + 46) return { kind: 'shoulder', index: near.index, dist: near.dist };
  return { kind: 'water-edge', index: near.index, dist: near.dist };
}

// Item-box rows sit on the racing line at three harbor landmarks.
export const ITEM_ROWS = [36, 128, 238, 330];
export function itemBoxPositions() {
  const boxes = [];
  for (const idx of ITEM_ROWS) {
    const p = CENTERLINE[idx % LAP_SAMPLES];
    for (const off of [-44, 0, 44]) {
      boxes.push({ x: p.x + p.nx * off, y: p.y + p.ny * off, taken: 0, row: idx });
    }
  }
  return boxes;
}

// Boost pads on the lighthouse straight and out of the fish-market hairpin.
export const BOOST_PADS = [8, 92, 282];
export function boostPadAt(x, y) {
  for (const idx of BOOST_PADS) {
    const p = CENTERLINE[idx % LAP_SAMPLES];
    if (Math.hypot(p.x - x, p.y - y) < 52) return p.angle;
  }
  return null;
}

export function gridSlot(place) {
  // Two columns behind the start line, staggered like a real kart grid.
  const back = 30 + Math.floor(place / 2) * 74;
  const side = place % 2 === 0 ? -38 : 38;
  const p = CENTERLINE[((LAP_SAMPLES - Math.round(back / 22)) % LAP_SAMPLES + LAP_SAMPLES) % LAP_SAMPLES];
  return { x: p.x + p.nx * side, y: p.y + p.ny * side, angle: p.angle, index: ((LAP_SAMPLES - Math.round(back / 22)) % LAP_SAMPLES + LAP_SAMPLES) % LAP_SAMPLES };
}
