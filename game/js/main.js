// main.js — Ember Isle bootstrap: the game loop, keyboard + mouse input,
// the camera, win/lose, and the debug hooks the maker uses to stage shots.
// The game starts on the title screen; one click starts the first day.

import { generateIsland, makeClock, tickClock, isNight, isOnLand } from './world.js';
import { makePlayer, movePlayer, nearestGatherable, workOnTarget, regrowResources, tickVitals, GATHER_RANGE, AXE_RANGE } from './player.js';
import { makeWolves, spawnWolfPack, tickWolves, axeHitWolves, removeDeadWolves } from './wolves.js';
import { emptyInventory, RECIPES, canAfford, canPlace, placeStructure, placeStructureFree, nearestCampfire, tickBarrels, collectBarrelWater, cookAtFire, eatFood, makeStructures } from './crafting.js';
import { bindHud, showHud, showTitle, showEnd, updateHud, showToast } from './hud.js';
import { render, makeParticles, tickParticles, spawnFloatText } from './render.js';
import { ensureAudio, playChop, playPickup, playEat, playDrink, playBuild, playHurt, playGrowl, playCook, playWolfDie, playWin, playLose, startFireCrackle } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const state = {
  mode: 'title', // title | playing | paused | won | lost
  island: generateIsland(20261130),
  clock: makeClock(),
  player: makePlayer(),
  wolves: makeWolves(),
  structures: makeStructures(),
  inventory: emptyInventory(),
  particles: makeParticles(),
  camera: { x: 0, y: 0 },
  selectedBuild: null,
  mouseWorld: null,
  mouseScreen: { x: 0, y: 0 },
  keys: {},
  time: 0,
  nightSpawnedForDay: 0,
  holdingMouse: false,
  gatherHeld: null,
};

function centerCamera() {
  state.camera.x = Math.max(0, Math.min(2400 - 1280, state.player.x - 640));
  state.camera.y = Math.max(0, Math.min(1800 - 720, state.player.y - 360));
}

// Building needs dry land: on the island, and out of the fishing pond.
function canBuildAt(x, y) {
  if (!isOnLand(x, y)) return false;
  const pond = state.island.pond;
  const dx = (x - pond.x) / (pond.rx + 30);
  const dy = (y - pond.y) / (pond.ry + 30);
  return dx * dx + dy * dy > 1;
}

function startGame() {
  ensureAudio();
  state.mode = 'playing';
  showHud();
  showToast('Day 1 — gather wood & stone before dark!');
}

function restartGame() {
  state.island = generateIsland(20261130);
  state.clock = makeClock();
  state.player = makePlayer();
  state.wolves = makeWolves();
  state.structures = makeStructures();
  state.inventory = emptyInventory();
  state.particles = makeParticles();
  state.selectedBuild = null;
  state.nightSpawnedForDay = 0;
  state.time = 0;
  state.mode = 'playing';
  showHud();
  showToast('Day 1 — gather wood & stone before dark!');
}

function endGame(won) {
  state.mode = won ? 'won' : 'lost';
  if (won) playWin();
  else playLose();
  const nights = state.clock.day - 1;
  showEnd(won, won
    ? `Three nights on Ember Isle, and you are still standing — fed, warm, and wiser. The wolves learned your name and stayed away. Days survived: ${state.clock.day}, wolves beaten: ${state.wolvesBeaten || 0}.`
    : `The island got you on day ${state.clock.day}, after ${nights} night${nights === 1 ? '' : 's'}. The fire went out, or the hunger won. Try again — gather faster, build sooner.`);
}

function screenToWorld(sx, sy) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  return {
    x: (sx - rect.left) * scaleX + state.camera.x,
    y: (sy - rect.top) * scaleY + state.camera.y,
  };
}

function tryGatherAt(world) {
  const { player, island, structures, inventory } = state;
  const target = nearestGatherable(island, structures, world.x, world.y);
  if (!target) {
    // No resource there — swing the axe at wolves instead.
    const hit = axeHitWolves(state.wolves, player.x, player.y, AXE_RANGE);
    player.swingTimer = 0.22;
    if (hit.length) playChop();
    return;
  }
  state.gatherHeld = target;
}

function doBuildAt(world) {
  const { inventory, structures } = state;
  const kind = state.selectedBuild;
  const recipe = RECIPES[kind];
  if (!recipe) return;
  const place = canPlace(structures, kind, world.x, world.y, canBuildAt);
  if (!place.ok) { showToast(place.why); return; }
  if (!canAfford(inventory, recipe.cost)) {
    showToast(`Need ${Object.entries(recipe.cost).map(([k, n]) => `${n} ${k}`).join(' + ')}!`);
    return;
  }
  const built = placeStructure(structures, inventory, kind, world.x, world.y);
  if (built) {
    playBuild();
    spawnFloatText(state.particles, world.x, world.y - 30, `${recipe.icon} ${recipe.name} built!`, '#7CFC00');
    showToast(`${recipe.name} built — ${recipe.desc}`);
    if (kind === 'campfire') startFireCrackle();
    state.selectedBuild = null;
  }
}

function onCanvasClick(e) {
  if (state.mode !== 'playing') return;
  ensureAudio();
  const world = screenToWorld(e.clientX, e.clientY);
  if (state.selectedBuild) { doBuildAt(world); return; }
  tryGatherAt(world);
}

function onCanvasMouseDown(e) {
  if (state.mode !== 'playing') return;
  state.holdingMouse = true;
  onCanvasClick(e);
}

function onCanvasMouseMove(e) {
  const world = screenToWorld(e.clientX, e.clientY);
  state.mouseScreen = { x: e.clientX, y: e.clientY };
  if (state.selectedBuild) {
    const place = canPlace(state.structures, state.selectedBuild, world.x, world.y, canBuildAt);
    state.mouseWorld = { x: world.x, y: world.y, ok: place.ok };
  } else {
    state.mouseWorld = null;
  }
}

function onKeyDown(e) {
  state.keys[e.code] = true;
  if (state.mode !== 'playing') return;
  if (e.code === 'KeyP') {
    state.mode = 'paused';
    showToast('Paused — press P to continue');
    return;
  }
  if (e.code === 'Digit1') selectBuild('campfire');
  if (e.code === 'Digit2') selectBuild('shelter');
  if (e.code === 'Digit3') selectBuild('fence');
  if (e.code === 'Digit4') selectBuild('barrel');
  if (e.code === 'Escape') state.selectedBuild = null;
  if (e.code === 'KeyE') {
    const gained = eatFood(state.inventory, 'cooked') || eatFood(state.inventory, 'berry')
      || eatFood(state.inventory, 'fish') || eatFood(state.inventory, 'meat');
    if (gained > 0) {
      state.player.hunger = Math.min(100, state.player.hunger + gained);
      playEat();
      spawnFloatText(state.particles, state.player.x, state.player.y - 40, `+${gained} hunger`, '#ffb347');
    } else showToast('Nothing to eat — gather berries or fish first!');
  }
  if (e.code === 'KeyQ') {
    if (state.inventory.water > 0) {
      state.inventory.water -= 1;
      state.player.hunger = Math.min(100, state.player.hunger + 8);
      state.player.health = Math.min(100, state.player.health + 4);
      playDrink();
      spawnFloatText(state.particles, state.player.x, state.player.y - 40, '+8 hunger, +4 health', '#57b6e8');
    } else showToast('No water — catch rain in a barrel!');
  }
  if (e.code === 'KeyC') {
    const fire = nearestCampfire(state.structures, state.player.x, state.player.y, 160);
    const result = cookAtFire(state.inventory, !!fire);
    if (result.ok) {
      playCook();
      spawnFloatText(state.particles, state.player.x, state.player.y - 40, `${result.what} cooked!`, '#ffd94d');
      showToast(`${result.what} ready — eat it with E!`);
    } else showToast(result.why);
  }
  if (e.code === 'KeyR') {
    const shelter = state.structures.find((s) => s.kind === 'shelter' && Math.hypot(s.x - state.player.x, s.y - state.player.y) < 90);
    if (shelter && isNight(state.clock)) {
      state.clock.t = 0;
      state.clock.day += 1;
      state.player.health = Math.min(100, state.player.health + 30);
      state.player.hunger = Math.max(0, state.player.hunger - 12);
      state.wolves = [];
      showToast('You slept through the night. +30 health!');
      checkWin();
    } else if (shelter) showToast('Sleep only works at night — the sun is still up!');
    else showToast('Need a shelter nearby to sleep (build one with 2)!');
  }
}

function onKeyUp(e) {
  state.keys[e.code] = false;
}

function selectBuild(kind) {
  const recipe = RECIPES[kind];
  if (!canAfford(state.inventory, recipe.cost)) {
    showToast(`${recipe.name} needs ${Object.entries(recipe.cost).map(([k, n]) => `${n} ${k}`).join(' + ')}!`);
    return;
  }
  state.selectedBuild = state.selectedBuild === kind ? null : kind;
  if (state.selectedBuild) showToast(`Placing ${recipe.name} — click the ground (Esc to cancel)`);
}

function checkWin() {
  if (state.clock.day >= 4 && state.mode === 'playing') endGame(true);
}

function update(dt) {
  state.time += dt;
  const { player, clock, island, structures, inventory } = state;

  tickClock(clock, dt);
  tickBarrels(structures, clock.rainLevel, dt);

  // Night falls: the wolves come out, once per night.
  if (isNight(clock) && state.nightSpawnedForDay !== clock.day) {
    state.nightSpawnedForDay = clock.day;
    const n = spawnWolfPack(state.wolves, clock.day, player.x, player.y);
    showToast(`🌙 Night ${clock.day} — ${n} ${n === 1 ? 'wolf' : 'wolves'} stalk the dark!`);
    playGrowl();
  }
  // Dawn: the pack melts back into the trees.
  if (!isNight(clock) && state.wolves.length && clock.t < 6) {
    state.wolves = [];
    showToast(`☀️ Dawn of day ${clock.day} — you made it through the night!`);
    checkWin();
  }

  movePlayer(player, state.keys, dt, structures);
  player.swingTimer = Math.max(0, player.swingTimer - dt);

  // Holding the mouse keeps working the same target.
  if (state.holdingMouse && state.gatherHeld) {
    const target = state.gatherHeld;
    const d = Math.hypot(target.x - player.x, target.y - player.y);
    if (d > GATHER_RANGE + 90) { state.gatherHeld = null; player.gatherProgress = 0; }
    else {
      const result = workOnTarget(player, target, island, inventory, dt);
      if (result) {
        playChop();
        spawnFloatText(state.particles, target.x, target.y - 30, result.label, '#ffe9a8');
        if (target.kind === 'pond') playPickup();
        if (target.kind === 'barrel') {
          const got = collectBarrelWater(structures, target.x, target.y, inventory);
          if (got > 0) { playPickup(); spawnFloatText(state.particles, target.x, target.y - 30, `+${got} water`, '#57b6e8'); }
          state.gatherHeld = null;
        }
        if (target.kind !== 'pond' && target.kind !== 'barrel' && result) {
          const alive = (target.kind === 'tree' ? island.trees : target.kind === 'rock' ? island.rocks : island.bushes)
            .find((o) => o.x === target.x && o.y === target.y);
          if (!alive || alive.hp <= 0) state.gatherHeld = null;
        }
      }
    }
  } else {
    player.gatherProgress = 0;
    player.gatherTarget = null;
  }

  // Axe swings at wolves when the player clicks near them.
  const nearWolf = state.wolves.some((w) => Math.hypot(w.x - player.x, w.y - player.y) <= AXE_RANGE + 10);
  if (nearWolf && state.holdingMouse && !state.gatherHeld) {
    player.swingTimer = 0.22;
    const hit = axeHitWolves(state.wolves, player.x, player.y, AXE_RANGE);
    if (hit.length) playChop();
    const { alive, dead } = removeDeadWolves(state.wolves);
    state.wolves = alive;
    for (const d of dead) {
      inventory.meat += 2;
      playWolfDie();
      spawnFloatText(state.particles, d.x, d.y - 30, 'Wolf down! +2 meat', '#ff6b5e');
      state.wolvesBeaten = (state.wolvesBeaten || 0) + 1;
    }
  }

  tickWolves(state.wolves, dt, player, structures, (dmg) => {
    player.health = Math.max(0, player.health - dmg);
    playHurt();
    spawnFloatText(state.particles, player.x, player.y - 40, `-${dmg} HP!`, '#ff6b5e');
  }, () => playGrowl());

  const fire = nearestCampfire(structures, player.x, player.y, 320);
  const inShelter = structures.some((s) => s.kind === 'shelter' && Math.hypot(s.x - player.x, s.y - player.y) < 70);
  tickVitals(player, dt, clock, !!fire, inShelter);
  regrowResources(island, dt);
  tickParticles(state.particles, dt, clock, state.camera, structures.filter((s) => s.kind === 'campfire'));

  centerCamera();
  updateHud(state);

  if (player.health <= 0 && state.mode === 'playing') endGame(false);
}

let lastTs = 0;
function loop(ts) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016);
  lastTs = ts;
  if (state.mode === 'playing') update(dt);
  if (state.mode === 'paused') {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(0, 0, 1280, 720);
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 42px Trebuchet MS, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('⏸ Paused — press P', 640, 360);
    ctx.textAlign = 'left';
    return;
  }
  render(ctx, state, state.time);
}

canvas.addEventListener('mousedown', onCanvasMouseDown);
canvas.addEventListener('mouseup', () => { state.holdingMouse = false; state.gatherHeld = null; });
canvas.addEventListener('mousemove', onCanvasMouseMove);
window.addEventListener('keydown', onKeyDown);
window.addEventListener('keyup', onKeyUp);
window.addEventListener('isle-select-build', (e) => selectBuild(e.detail));
bindHud(startGame, restartGame);
showTitle();
centerCamera();
requestAnimationFrame(loop);

// --- Debug hooks, used by the maker to stage screenshots. Not part of play. ---
window.__isle = {
  state,
  start: startGame,
  setTime(t) { state.clock.t = t; },
  setDay(d) { state.clock.day = d; },
  setRain(level) { state.clock.raining = level > 0; state.clock.rainLevel = level; state.clock.rainTimer = 60; },
  give(item, n) { state.inventory[item] = (state.inventory[item] || 0) + n; },
  setInv(item, n) { state.inventory[item] = n; },
  teleport(x, y) { state.player.x = x; state.player.y = y; centerCamera(); },
  build(kind, x, y) {
    const recipe = RECIPES[kind];
    if (!recipe) return null;
    return placeStructureFree(state.structures, kind, x, y);
  },
  spawnWolves(n) { for (let i = 0; i < n; i++) spawnWolfPack(state.wolves, state.clock.day, state.player.x, state.player.y); },
  spawnWolfAt(x, y) {
    state.wolves.push({
      x, y, hp: 3, maxHp: 3, speed: 95, state: 'stalk',
      attackCooldown: 0, biteCooldown: 0, growled: true,
      wanderAngle: 0, targetX: state.player.x, targetY: state.player.y,
    });
  },
  setStats(h, hu, w) { state.player.health = h; state.player.hunger = hu; state.player.warmth = w; },
};
