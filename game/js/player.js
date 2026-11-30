// player.js — the farmer: walking, gathering, fishing, eating and swinging the axe.
// Gathering is hands-on: stand close, click the tree, rock, bush or pond, and
// the farmer works it until it gives up its goods — then it needs time to grow back.

import { isOnLand, clampToIsland } from './world.js';
import { blockedByFence } from './wolves.js';

export const PLAYER_SPEED = 215;
export const GATHER_RANGE = 86;
export const AXE_RANGE = 64;

export function makePlayer() {
  return {
    x: 1200, y: 900, vx: 0, vy: 0, facing: 1, moving: false,
    health: 100, hunger: 100, warmth: 100,
    gatherTarget: null, gatherProgress: 0, swingTimer: 0, fishingTimer: 0,
    stepTimer: 0,
  };
}

export function movePlayer(player, keys, dt, structures) {
  let dx = 0;
  let dy = 0;
  if (keys['KeyW'] || keys['ArrowUp']) dy -= 1;
  if (keys['KeyS'] || keys['ArrowDown']) dy += 1;
  if (keys['KeyA'] || keys['ArrowLeft']) dx -= 1;
  if (keys['KeyD'] || keys['ArrowRight']) dx += 1;
  const len = Math.hypot(dx, dy);
  player.moving = len > 0;
  if (!len) return;
  dx /= len;
  dy /= len;
  if (dx !== 0) player.facing = dx > 0 ? 1 : -1;
  const nx = player.x + dx * PLAYER_SPEED * dt;
  const ny = player.y + dy * PLAYER_SPEED * dt;
  const clamped = clampToIsland(nx, ny, 40);
  if (isOnLand(clamped.x, clamped.y) && !blockedByFence(structures, clamped.x, clamped.y)) {
    player.x = clamped.x;
    player.y = clamped.y;
  } else if (isOnLand(nx, player.y) && !blockedByFence(structures, nx, player.y)) {
    player.x = nx;
  } else if (isOnLand(player.x, ny) && !blockedByFence(structures, player.x, ny)) {
    player.y = ny;
  }
  player.stepTimer -= dt;
}

// Find the nearest thing worth working on: tree, rock, bush, pond or barrel.
export function nearestGatherable(island, structures, x, y) {
  let best = null;
  let bestD = GATHER_RANGE + 60;
  const consider = (obj, kind) => {
    const d = Math.hypot(obj.x - x, obj.y - y);
    if (d < bestD) { best = { ...obj, kind }; bestD = d; }
  };
  for (const t of island.trees) if (t.hp > 0) consider(t, 'tree');
  for (const r of island.rocks) if (r.hp > 0) consider(r, 'rock');
  for (const b of island.bushes) if (b.hp > 0 && b.berries > 0) consider(b, 'bush');
  const pond = island.pond;
  if (Math.hypot(pond.x - x, pond.y - y) < pond.rx + 90) consider({ x: pond.x, y: pond.y }, 'pond');
  for (const s of structures) {
    if (s.kind === 'barrel' && s.water >= 1) consider(s, 'barrel');
  }
  return best;
}

// One work tick against a target. Returns what the work produced, if finished.
export function workOnTarget(player, target, island, inventory, dt) {
  if (!target) return null;
  player.gatherTarget = target;
  player.swingTimer = Math.max(player.swingTimer, 0.22);
  const need = target.kind === 'pond' ? 1.6 : 0.55;
  player.gatherProgress += dt / need;
  if (player.gatherProgress < 1) return null;
  player.gatherProgress = 0;
  if (target.kind === 'tree') {
    const tree = island.trees.find((t) => t.x === target.x && t.y === target.y);
    if (!tree || tree.hp <= 0) return null;
    tree.hp -= 1;
    inventory.wood += 2;
    if (tree.hp <= 0) inventory.wood += 2;
    return { item: 'wood', amount: tree.hp <= 0 ? 4 : 2, label: tree.hp <= 0 ? 'Tree felled! +4 wood' : '+2 wood' };
  }
  if (target.kind === 'rock') {
    const rock = island.rocks.find((r) => r.x === target.x && r.y === target.y);
    if (!rock || rock.hp <= 0) return null;
    rock.hp -= 1;
    inventory.stone += 2;
    if (rock.hp <= 0) inventory.stone += 2;
    return { item: 'stone', amount: rock.hp <= 0 ? 4 : 2, label: rock.hp <= 0 ? 'Rock broken! +4 stone' : '+2 stone' };
  }
  if (target.kind === 'bush') {
    const bush = island.bushes.find((b) => b.x === target.x && b.y === target.y);
    if (!bush || bush.berries <= 0) return null;
    bush.berries -= 1;
    bush.hp -= 1;
    inventory.berry += 2;
    return { item: 'berry', amount: 2, label: '+2 berries' };
  }
  if (target.kind === 'pond') {
    inventory.fish += 1;
    return { item: 'fish', amount: 1, label: 'Caught a fish! +1 fish' };
  }
  if (target.kind === 'barrel') {
    const amount = Math.floor(target.water);
    if (amount <= 0) return null;
    return { item: 'water', amount, label: `Collected +${amount} water` };
  }
  return null;
}

// Felled trees, broken rocks and picked bushes grow back over a minute.
export function regrowResources(island, dt) {
  for (const t of island.trees) {
    if (t.hp <= 0) { t.regrow = (t.regrow || 0) + dt; if (t.regrow > 60) { t.hp = 3; t.regrow = 0; } }
  }
  for (const r of island.rocks) {
    if (r.hp <= 0) { r.regrow = (r.regrow || 0) + dt; if (r.regrow > 75) { r.hp = 3; r.regrow = 0; } }
  }
  for (const b of island.bushes) {
    if (b.berries < 3) { b.regrow = (b.regrow || 0) + dt; if (b.regrow > 25) { b.berries = 3; b.hp = 2; b.regrow = 0; } }
  }
}

// Hunger always drains; empty hunger eats health. Cold nights drain warmth,
// and a freezing farmer loses health too. Fire and shelter are the answers.
export function tickVitals(player, dt, clock, nearFire, inShelter) {
  const night = clock.t >= 100;
  player.hunger = Math.max(0, player.hunger - dt * 0.55);
  if (player.hunger <= 0) player.health = Math.max(0, player.health - dt * 2.2);
  if (night && !nearFire && !inShelter) {
    player.warmth = Math.max(0, player.warmth - dt * 2.6);
  } else if (nearFire || inShelter) {
    player.warmth = Math.min(100, player.warmth + dt * 9);
  } else {
    player.warmth = Math.min(100, player.warmth + dt * 1.5);
  }
  if (player.warmth <= 0) player.health = Math.max(0, player.health - dt * 1.6);
  if (player.hunger > 70 && player.warmth > 60) {
    player.health = Math.min(100, player.health + dt * 0.8);
  }
}
