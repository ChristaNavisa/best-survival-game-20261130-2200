// crafting.js — the farmer's inventory, the build menu and the campfire kitchen.
// Gathering fills the pouch; building spends it to answer the night.
// Every choice spends one resource to save another: wood for light, fish for
// food, water for tea, meat for a cooked meal.

export const ITEMS = {
  wood: { icon: '🪵', name: 'Wood' },
  stone: { icon: '🪨', name: 'Stone' },
  berry: { icon: '🫐', name: 'Berry' },
  fish: { icon: '🐟', name: 'Fish' },
  water: { icon: '💧', name: 'Water' },
  meat: { icon: '🍖', name: 'Meat' },
  cooked: { icon: '🍲', name: 'Meal' },
};

export const RECIPES = {
  campfire: { name: 'Campfire', icon: '🔥', cost: { wood: 5, stone: 3 }, light: 260, desc: 'Light, warmth, wolves keep away' },
  shelter: { name: 'Shelter', icon: '🏠', cost: { wood: 8 }, desc: 'Sleep the night away, heal 30' },
  fence: { name: 'Fence', icon: '🪵', cost: { wood: 3 }, hp: 40, desc: 'Blocks wolves' },
  barrel: { name: 'Rain Barrel', icon: '🛢', cost: { wood: 4, stone: 2 }, desc: 'Catches rainwater' },
};

export function emptyInventory() {
  return { wood: 0, stone: 0, berry: 0, fish: 0, water: 0, meat: 0, cooked: 0 };
}

export function canAfford(inventory, cost) {
  return Object.entries(cost).every(([item, n]) => (inventory[item] || 0) >= n);
}

export function payCost(inventory, cost) {
  for (const [item, n] of Object.entries(cost)) inventory[item] -= n;
}

export function makeStructures() {
  return [];
}

export function structureAt(structures, x, y, radius) {
  return structures.find((s) => Math.hypot(s.x - x, s.y - y) < (radius || 46));
}

export function canPlace(structures, kind, x, y, isOnLandFn) {
  if (!isOnLandFn(x, y)) return { ok: false, why: 'Too close to the water!' };
  if (structureAt(structures, x, y, 64)) return { ok: false, why: 'Too close to another building!' };
  return { ok: true };
}

export function placeStructure(structures, inventory, kind, x, y) {
  const recipe = RECIPES[kind];
  if (!recipe) return null;
  if (!canAfford(inventory, recipe.cost)) return null;
  payCost(inventory, recipe.cost);
  const structure = { kind, x, y, hp: recipe.hp || 0, water: 0, builtAt: Date.now() };
  structures.push(structure);
  return structure;
}

// Free placement: only the maker's staging hooks use this, never gameplay.
export function placeStructureFree(structures, kind, x, y) {
  const recipe = RECIPES[kind];
  if (!recipe) return null;
  const structure = { kind, x, y, hp: recipe.hp || 0, water: 0, builtAt: Date.now() };
  structures.push(structure);
  return structure;
}

export function nearestCampfire(structures, x, y, maxDist) {
  let best = null;
  let bestD = maxDist || 320;
  for (const s of structures) {
    if (s.kind !== 'campfire') continue;
    const d = Math.hypot(s.x - x, s.y - y);
    if (d < bestD) { best = s; bestD = d; }
  }
  return best;
}

export function campfireLightRadius(structures) {
  return structures.some((s) => s.kind === 'campfire') ? RECIPES.campfire.light : 0;
}

// Rain fills every barrel a little; a full barrel holds 5 water.
export function tickBarrels(structures, rainLevel, dt) {
  if (rainLevel <= 0.05) return;
  for (const s of structures) {
    if (s.kind === 'barrel' && s.water < 5) {
      s.water = Math.min(5, s.water + rainLevel * dt * 0.12);
    }
  }
}

export function collectBarrelWater(structures, x, y, inventory) {
  const barrel = structures.find((s) => s.kind === 'barrel' && Math.hypot(s.x - x, s.y - y) < 70 && s.water >= 1);
  if (!barrel) return 0;
  const amount = Math.floor(barrel.water);
  barrel.water -= amount;
  inventory.water += amount;
  return amount;
}

// Campfire kitchen: raw food becomes a real meal. Cooking costs a little wood.
export function cookAtFire(inventory, nearFire) {
  if (!nearFire) return { ok: false, why: 'Need to stand by a campfire!' };
  if (inventory.fish > 0 && inventory.wood >= 1) {
    inventory.fish -= 1;
    inventory.wood -= 1;
    inventory.cooked += 1;
    return { ok: true, what: 'Grilled Fish' };
  }
  if (inventory.meat > 0 && inventory.wood >= 1) {
    inventory.meat -= 1;
    inventory.wood -= 1;
    inventory.cooked += 1;
    return { ok: true, what: 'Roast Meat' };
  }
  if (inventory.berry >= 2 && inventory.water >= 1) {
    inventory.berry -= 2;
    inventory.water -= 1;
    inventory.cooked += 1;
    return { ok: true, what: 'Berry Tea' };
  }
  return { ok: false, why: 'Need fish+wood, meat+wood, or 2 berries+water!' };
}

export function eatFood(inventory, kind) {
  if (kind === 'berry' && inventory.berry > 0) { inventory.berry -= 1; return 18; }
  if (kind === 'cooked' && inventory.cooked > 0) { inventory.cooked -= 1; return 55; }
  if (kind === 'fish' && inventory.fish > 0) { inventory.fish -= 1; return 12; }
  if (kind === 'meat' && inventory.meat > 0) { inventory.meat -= 1; return 10; }
  return 0;
}
