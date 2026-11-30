// hud.js — the heads-up display: vitals, clock, inventory, build bar, toasts,
// and the title / victory / defeat screens. The HUD is drawn in the same
// wood-and-ember art as the world so the screenshots read as one game.

import { ITEMS, RECIPES, canAfford } from './crafting.js';
import { phaseName, isNight } from './world.js';

let toastTimer = null;

export function bindHud(onStart, onRestart) {
  document.getElementById('start-btn').addEventListener('click', onStart);
  document.getElementById('restart-btn').addEventListener('click', onRestart);
  for (const slot of document.querySelectorAll('.build-slot')) {
    slot.addEventListener('click', () => {
      window.dispatchEvent(new CustomEvent('isle-select-build', { detail: slot.dataset.build }));
    });
  }
}

export function showHud() {
  document.getElementById('hud').classList.remove('hidden');
  document.getElementById('title-screen').classList.add('hidden');
  document.getElementById('end-screen').classList.add('hidden');
}

export function showTitle() {
  document.getElementById('hud').classList.add('hidden');
  document.getElementById('title-screen').classList.remove('hidden');
  document.getElementById('end-screen').classList.add('hidden');
}

export function showEnd(won, text) {
  document.getElementById('hud').classList.add('hidden');
  document.getElementById('end-screen').classList.remove('hidden');
  document.getElementById('end-title').textContent = won ? '🏆 You survived!' : '💀 The island wins…';
  document.getElementById('end-text').textContent = text;
}

export function setBar(id, value) {
  const el = document.getElementById(id);
  if (el) el.style.width = `${Math.max(0, Math.min(100, value))}%`;
}

export function updateHud(state) {
  const { player, inventory, clock, selectedBuild, structures } = state;
  setBar('health-fill', player.health);
  setBar('hunger-fill', player.hunger);
  setBar('warmth-fill', player.warmth);
  document.getElementById('health-num').textContent = Math.round(player.health);
  document.getElementById('hunger-num').textContent = Math.round(player.hunger);
  document.getElementById('warmth-num').textContent = Math.round(player.warmth);

  document.getElementById('day-label').textContent = `Day ${clock.day}`;
  document.getElementById('phase-label').textContent = phaseName(clock);
  const dial = document.getElementById('sun-moon');
  const nightNow = isNight(clock);
  dial.textContent = nightNow ? '☾' : '☀';
  dial.style.color = nightNow ? '#f5f3ce' : '#ffd94d';
  dial.style.textShadow = nightNow ? '0 0 12px #cfd8ff' : '0 0 14px #ffdf6b';

  const inv = document.getElementById('inventory');
  const order = ['wood', 'stone', 'berry', 'fish', 'water', 'meat', 'cooked'];
  let html = '';
  for (const key of order) {
    const item = ITEMS[key];
    const n = inventory[key] || 0;
    html += `<div class="inv-slot${n === 0 ? ' empty' : ''}"><span class="icon">${item.icon}</span>`
      + `<span class="count">${n}</span><span class="name">${item.name}</span></div>`;
  }
  if (inv.dataset.html !== html) { inv.innerHTML = html; inv.dataset.html = html; }

  for (const slot of document.querySelectorAll('.build-slot')) {
    const kind = slot.dataset.build;
    const recipe = RECIPES[kind];
    slot.classList.toggle('selected', selectedBuild === kind);
    slot.classList.toggle('cant', !canAfford(inventory, recipe.cost));
  }

  const objective = document.getElementById('objective');
  objective.textContent = objectiveText(state);
}

function objectiveText(state) {
  const { clock, structures, inventory } = state;
  const hasFire = structures.some((s) => s.kind === 'campfire');
  const hasShelter = structures.some((s) => s.kind === 'shelter');
  if (clock.day >= 4) return 'You survived 3 nights — Ember Isle is yours!';
  if (isNight(clock)) {
    if (!hasFire) return '🌙 Night! Wolves hunt — stay near light, swing your axe!';
    return '🌙 Night! Stay warm by the fire — the wolves circle outside the light.';
  }
  if (!hasFire) return '☀️ Gather wood & stone before dark — build a campfire!';
  if (!hasShelter) return '☀️ Fire built! Now a shelter (8 wood) so you can sleep safe.';
  if (inventory.berry + inventory.fish + inventory.cooked < 2) return '☀️ Stock up: berries, fish, cook a meal at the fire.';
  return '☀️ Ready for the night. Gather more, or rest by the fire.';
}

export function showToast(message) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2400);
}
