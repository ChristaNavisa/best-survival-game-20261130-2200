// world.js — Ember Isle: island generation, the day/night cycle and the weather.
// The island is one ellipse of grass ringed by sand, floating in the sea.
// Everything the game places (trees, rocks, berry bushes, the pond) is seeded
// here so the island is the same every run, but the play is not.

export const WORLD_W = 2400;
export const WORLD_H = 1800;
export const ISLAND_CX = WORLD_W / 2;
export const ISLAND_CY = WORLD_H / 2;
export const ISLAND_RX = 1060;
export const ISLAND_RY = 790;

export const DAY_LENGTH = 100; // seconds of daylight
export const NIGHT_LENGTH = 70; // seconds of night
export const CYCLE_LENGTH = DAY_LENGTH + NIGHT_LENGTH;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function isOnLand(x, y) {
  const dx = (x - ISLAND_CX) / ISLAND_RX;
  const dy = (y - ISLAND_CY) / ISLAND_RY;
  return dx * dx + dy * dy <= 1;
}

export function isOnSand(x, y) {
  const dx = (x - ISLAND_CX) / ISLAND_RX;
  const dy = (y - ISLAND_CY) / ISLAND_RY;
  const d = dx * dx + dy * dy;
  return d <= 1 && d > 0.86;
}

export function clampToIsland(x, y, margin) {
  const dx = x - ISLAND_CX;
  const dy = y - ISLAND_CY;
  const nx = dx / ISLAND_RX;
  const ny = dy / ISLAND_RY;
  const d = Math.hypot(nx, ny);
  const max = 1 - margin / 1000;
  if (d > max) {
    const s = max / d;
    return { x: ISLAND_CX + dx * s, y: ISLAND_CY + dy * s };
  }
  return { x, y };
}

function scatterOnLand(random, count, margin, avoid) {
  const spots = [];
  let guard = 0;
  while (spots.length < count && guard < count * 40) {
    guard++;
    const x = 120 + random() * (WORLD_W - 240);
    const y = 120 + random() * (WORLD_H - 240);
    if (!isOnLand(x, y) || isOnSand(x, y)) continue;
    if (avoid && avoid.some((a) => Math.hypot(a.x - x, a.y - y) < a.r)) continue;
    if (spots.some((s) => Math.hypot(s.x - x, s.y - y) < margin)) continue;
    spots.push({ x, y });
  }
  return spots;
}

export function generateIsland(seed) {
  const random = mulberry32(seed);
  const pond = { x: 1560, y: 560, rx: 190, ry: 120 };
  const avoid = [{ x: pond.x, y: pond.y, r: 260 }, { x: 1200, y: 900, r: 150 }];
  const trees = scatterOnLand(random, 48, 70, avoid).map((s) => ({
    ...s, kind: 'tree', hp: 3, maxHp: 3, sway: random() * Math.PI * 2,
  }));
  const rocks = scatterOnLand(random, 26, 80, avoid).map((s) => ({
    ...s, kind: 'rock', hp: 3, maxHp: 3,
  }));
  const bushes = scatterOnLand(random, 18, 90, avoid).map((s) => ({
    ...s, kind: 'bush', hp: 2, maxHp: 2, berries: 3,
  }));
  const flowers = scatterOnLand(random, 90, 26, avoid).map((s) => ({
    ...s, hue: ['#ff8fb3', '#ffd94d', '#c9a7ff', '#ffffff'][Math.floor(random() * 4)],
  }));
  const tufts = scatterOnLand(random, 130, 20, avoid).map((s) => ({ ...s }));
  return { seed, pond, trees, rocks, bushes, flowers, tufts };
}

// --- Day / night ---

export function makeClock() {
  return { t: 8, day: 1, raining: false, rainTimer: 26, rainLevel: 0 };
}

export function isNight(clock) {
  return clock.t >= DAY_LENGTH;
}

export function phaseName(clock) {
  const t = clock.t;
  if (t < 20) return 'Morning';
  if (t < 55) return 'Midday';
  if (t < 85) return 'Afternoon';
  if (t < DAY_LENGTH) return 'Dusk';
  if (t < 125) return 'Night';
  if (t < 150) return 'Deep Night';
  return 'Dawn';
}

export function daylightFactor(clock) {
  // 1 = full day, 0 = deep night. Smooth ramps at dusk and dawn.
  const t = clock.t;
  if (t < 80) return 1;
  if (t < DAY_LENGTH) return 1 - (t - 80) / (DAY_LENGTH - 80);
  if (t < 145) return 0;
  if (t < CYCLE_LENGTH) return (t - 145) / (CYCLE_LENGTH - 145);
  return 1;
}

export function tickClock(clock, dt) {
  clock.t += dt;
  if (clock.t >= CYCLE_LENGTH) {
    clock.t -= CYCLE_LENGTH;
    clock.day += 1;
  }
  // Weather: rain comes in showers, more likely in the afternoon.
  clock.rainTimer -= dt;
  if (clock.rainTimer <= 0) {
    if (!clock.raining && Math.random() < 0.55) {
      clock.raining = true;
      clock.rainTimer = 14 + Math.random() * 18;
    } else {
      clock.raining = false;
      clock.rainTimer = 20 + Math.random() * 35;
    }
  }
  const target = clock.raining ? 1 : 0;
  clock.rainLevel += (target - clock.rainLevel) * Math.min(1, dt * 0.8);
  return clock;
}
