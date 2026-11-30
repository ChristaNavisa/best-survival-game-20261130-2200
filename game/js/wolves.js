// wolves.js — the night threat. Hungry wolves slip out of the dark at dusk,
// circle the campfire light, and hunt the farmer. An axe answers them;
// a dead wolf leaves meat behind, so the danger feeds the survivor.

import { ISLAND_CX, ISLAND_CY, ISLAND_RX, ISLAND_RY, isOnLand } from './world.js';

export function makeWolves() {
  return [];
}

export function spawnWolfPack(wolves, nightNumber, playerX, playerY) {
  const count = Math.min(1 + Math.floor(nightNumber / 1), 4);
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const x = ISLAND_CX + Math.cos(angle) * ISLAND_RX * 0.9;
    const y = ISLAND_CY + Math.sin(angle) * ISLAND_RY * 0.9;
    wolves.push({
      x, y, hp: 3, maxHp: 3, speed: 88 + Math.random() * 26 + nightNumber * 4,
      state: 'stalk', attackCooldown: 0, biteCooldown: 0, growled: false,
      wanderAngle: Math.random() * Math.PI * 2, targetX: playerX, targetY: playerY,
    });
  }
  return count;
}

function wolfNearFire(structures, x, y) {
  for (const s of structures) {
    if (s.kind === 'campfire' && Math.hypot(s.x - x, s.y - y) < 240) return true;
  }
  return false;
}

export function tickWolves(wolves, dt, player, structures, onBite, onGrowl) {
  const px = player.x;
  const py = player.y;
  for (const wolf of wolves) {
    wolf.attackCooldown = Math.max(0, wolf.attackCooldown - dt);
    wolf.biteCooldown = Math.max(0, wolf.biteCooldown - dt);
    const distToPlayer = Math.hypot(px - wolf.x, py - wolf.y);
    const nearFire = wolfNearFire(structures, wolf.x, wolf.y);

    if (!wolf.growled && distToPlayer < 420) {
      wolf.growled = true;
      if (onGrowl) onGrowl();
    }

    // A wolf will not charge through campfire light: it circles at the edge.
    if (nearFire && distToPlayer > 190) {
      wolf.state = 'circle';
      wolf.wanderAngle += dt * 0.9;
      const cx = px + Math.cos(wolf.wanderAngle) * 230;
      const cy = py + Math.sin(wolf.wanderAngle) * 230;
      moveToward(wolf, cx, cy, wolf.speed * 0.7, dt);
      continue;
    }

    if (distToPlayer < 34) {
      wolf.state = 'bite';
      if (wolf.biteCooldown <= 0) {
        wolf.biteCooldown = 1.4;
        if (onBite) onBite(12);
      }
      continue;
    }

    // Fences block the direct path: slide along them instead of through.
    wolf.state = 'hunt';
    const nx = wolf.x + ((px - wolf.x) / distToPlayer) * wolf.speed * dt;
    const ny = wolf.y + ((py - wolf.y) / distToPlayer) * wolf.speed * dt;
    if (blockedByFence(structures, nx, ny)) {
      const side = Math.sin(Date.now() / 700 + wolf.x) > 0 ? 1 : -1;
      const px2 = wolf.x + (-(py - wolf.y) / distToPlayer) * side * wolf.speed * dt;
      const py2 = wolf.y + ((px - wolf.x) / distToPlayer) * side * wolf.speed * dt;
      if (!blockedByFence(structures, px2, py2) && isOnLand(px2, py2)) {
        wolf.x = px2;
        wolf.y = py2;
      }
    } else if (isOnLand(nx, ny)) {
      wolf.x = nx;
      wolf.y = ny;
    }
  }
  return wolves;
}

function moveToward(wolf, tx, ty, speed, dt) {
  const d = Math.hypot(tx - wolf.x, ty - wolf.y);
  if (d < 4) return;
  wolf.x += ((tx - wolf.x) / d) * speed * dt;
  wolf.y += ((ty - wolf.y) / d) * speed * dt;
}

export function blockedByFence(structures, x, y) {
  for (const s of structures) {
    if (s.kind === 'fence' && Math.hypot(s.x - x, s.y - y) < 30) return true;
  }
  return false;
}

// The player's axe swing: hits every wolf within reach, in front of the swing.
export function axeHitWolves(wolves, x, y, range) {
  const hit = [];
  for (const wolf of wolves) {
    if (Math.hypot(wolf.x - x, wolf.y - y) <= range) {
      wolf.hp -= 1;
      wolf.attackCooldown = 0.35;
      hit.push(wolf);
    }
  }
  return hit;
}

export function removeDeadWolves(wolves) {
  const dead = wolves.filter((w) => w.hp <= 0);
  const alive = wolves.filter((w) => w.hp > 0);
  return { alive, dead };
}
