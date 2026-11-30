// render.js — everything the player sees, drawn on one canvas: the sea and
// the island, the pond, trees and rocks, the farmer and the wolves, campfire
// light against the night, rain, embers and floating pickup text. No images:
// every sprite is canvas art, so the game loads nothing over the network.

import { WORLD_W, WORLD_H, ISLAND_CX, ISLAND_CY, ISLAND_RX, ISLAND_RY, daylightFactor, isNight } from './world.js';

const VIEW_W = 1280;
const VIEW_H = 720;

// Offscreen canvas for the night overlay (see render()).
const nightCanvas = document.createElement('canvas');

export function makeParticles() {
  return { rain: [], embers: [], floats: [], leaves: [] };
}

export function spawnFloatText(particles, x, y, text, color) {
  particles.floats.push({ x, y, text, color: color || '#ffe9a8', life: 1.4 });
}

export function tickParticles(particles, dt, clock, camera, fires) {
  if (clock.rainLevel > 0.05) {
    for (let i = 0; i < Math.floor(clock.rainLevel * 5); i++) {
      particles.rain.push({
        x: camera.x + Math.random() * VIEW_W - 60,
        y: camera.y - 20,
        speed: 520 + Math.random() * 160,
      });
    }
  }
  for (const drop of particles.rain) { drop.y += drop.speed * dt; drop.x -= 60 * dt; }
  particles.rain = particles.rain.filter((d) => d.y < camera.y + VIEW_H + 30);
  for (const fire of fires) {
    if (Math.random() < dt * 22) {
      particles.embers.push({
        x: fire.x + (Math.random() - 0.5) * 26, y: fire.y - 6,
        vx: (Math.random() - 0.5) * 14, vy: -28 - Math.random() * 30, life: 0.9,
      });
    }
  }
  for (const e of particles.embers) { e.x += e.vx * dt; e.y += e.vy * dt; e.life -= dt; }
  particles.embers = particles.embers.filter((e) => e.life > 0);
  for (const f of particles.floats) { f.y -= 34 * dt; f.life -= dt; }
  particles.floats = particles.floats.filter((f) => f.life > 0);
  if (Math.random() < dt * 2) {
    particles.leaves.push({
      x: camera.x + Math.random() * VIEW_W, y: camera.y + Math.random() * VIEW_H,
      drift: Math.random() * Math.PI * 2, life: 5,
    });
  }
  for (const l of particles.leaves) { l.drift += dt; l.x += Math.sin(l.drift) * 12 * dt; l.y += 10 * dt; l.life -= dt; }
  particles.leaves = particles.leaves.filter((l) => l.life > 0);
}

function drawTree(ctx, tree, time) {
  const sway = Math.sin(time * 1.4 + tree.sway) * 2.5;
  ctx.save();
  ctx.translate(tree.x + sway, tree.y);
  ctx.fillStyle = '#6b4a2b';
  ctx.fillRect(-5, -14, 10, 26);
  if (tree.hp <= 0) {
    ctx.fillStyle = '#7a5a35';
    ctx.beginPath();
    ctx.arc(0, -12, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }
  ctx.fillStyle = '#2f7d32';
  ctx.beginPath(); ctx.arc(-12, -26, 17, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(12, -26, 17, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(0, -40, 21, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#3f9d3f';
  ctx.beginPath(); ctx.arc(-6, -44, 11, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(0, 12, 20, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawRock(ctx, rock) {
  ctx.save();
  ctx.translate(rock.x, rock.y);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(0, 8, 20, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = rock.hp <= 0 ? '#8d8d8d' : '#9a9a9a';
  ctx.beginPath();
  ctx.moveTo(-18, 8); ctx.lineTo(-12, -12); ctx.lineTo(4, -16); ctx.lineTo(18, -4); ctx.lineTo(14, 10);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#b5b5b5';
  ctx.beginPath();
  ctx.moveTo(-12, -12); ctx.lineTo(4, -16); ctx.lineTo(10, -6); ctx.lineTo(-6, -2);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawBush(ctx, bush) {
  ctx.save();
  ctx.translate(bush.x, bush.y);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(0, 8, 18, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2e6b2f';
  ctx.beginPath(); ctx.arc(-10, -6, 12, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(10, -6, 12, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(0, -14, 14, 0, Math.PI * 2); ctx.fill();
  if (bush.berries > 0) {
    ctx.fillStyle = '#5b3df0';
    for (let i = 0; i < bush.berries; i++) {
      const a = -0.5 + i * 0.55;
      ctx.beginPath(); ctx.arc(Math.cos(a) * 11, -10 + Math.sin(a) * 7, 3.4, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

function drawPlayer(ctx, player, time) {
  const bob = player.moving ? Math.sin(time * 11) * 2.5 : 0;
  ctx.save();
  ctx.translate(player.x, player.y + bob * 0.3);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(0, 14, 16, 5, 0, 0, Math.PI * 2); ctx.fill();
  // legs
  ctx.fillStyle = '#4a3220';
  const step = player.moving ? Math.sin(time * 11) * 6 : 0;
  ctx.fillRect(-8 + step * 0.4, 2, 6, 12);
  ctx.fillRect(2 - step * 0.4, 2, 6, 12);
  // body: farmer's shirt + overalls
  ctx.fillStyle = '#c0392b';
  ctx.fillRect(-11, -14, 22, 18);
  ctx.fillStyle = '#2e5aa8';
  ctx.fillRect(-11, -4, 22, 8);
  // head + straw hat
  ctx.fillStyle = '#f2c89b';
  ctx.beginPath(); ctx.arc(0, -22, 9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e8c96a';
  ctx.beginPath(); ctx.ellipse(0, -28, 15, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#d4a017';
  ctx.fillRect(-8, -36, 16, 7);
  // axe in hand, swings when working
  const swing = player.swingTimer > 0 ? Math.sin((0.22 - player.swingTimer) / 0.22 * Math.PI) * -1.2 : -0.3;
  ctx.save();
  ctx.translate(12 * player.facing, -8);
  ctx.rotate(swing * player.facing);
  ctx.fillStyle = '#6b4a2b';
  ctx.fillRect(-2, -14, 4, 22);
  ctx.fillStyle = '#b8c4cc';
  ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(12 * player.facing, -10); ctx.lineTo(0, -6); ctx.closePath(); ctx.fill();
  ctx.restore();
  // gather progress ring
  if (player.gatherTarget && player.gatherProgress > 0) {
    ctx.strokeStyle = '#ffd94d';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, -22, 18, -Math.PI / 2, -Math.PI / 2 + player.gatherProgress * Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawWolf(ctx, wolf, time) {
  const run = wolf.state === 'hunt' ? Math.sin(time * 12) * 3 : 0;
  const dir = wolf.targetX >= wolf.x ? 1 : -1;
  ctx.save();
  ctx.translate(wolf.x, wolf.y);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(0, 10, 18, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#5d5d6e';
  ctx.beginPath(); ctx.ellipse(0, -4, 22, 11, 0, 0, Math.PI * 2); ctx.fill();
  // head
  ctx.beginPath(); ctx.arc(20 * dir, -12, 10, 0, Math.PI * 2); ctx.fill();
  // ears
  ctx.beginPath(); ctx.moveTo(14 * dir, -20); ctx.lineTo(18 * dir, -30); ctx.lineTo(23 * dir, -19); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(22 * dir, -20); ctx.lineTo(27 * dir, -29); ctx.lineTo(30 * dir, -18); ctx.closePath(); ctx.fill();
  // snout + eye
  ctx.fillStyle = '#3d3d4e';
  ctx.beginPath(); ctx.ellipse(28 * dir, -10, 6, 4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = wolf.state === 'bite' ? '#ff3b30' : '#ffd94d';
  ctx.beginPath(); ctx.arc(22 * dir, -14, 2.4, 0, Math.PI * 2); ctx.fill();
  // tail
  ctx.strokeStyle = '#4a4a5c';
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(-20, -6); ctx.quadraticCurveTo(-32, -14, -28, -22 + run); ctx.stroke();
  // legs
  ctx.strokeStyle = '#4a4a5c';
  ctx.lineWidth = 4;
  for (const lx of [-12, -4, 6, 14]) {
    ctx.beginPath(); ctx.moveTo(lx, 2); ctx.lineTo(lx + run * 0.4, 10); ctx.stroke();
  }
  // hp bar
  if (wolf.hp < wolf.maxHp) {
    ctx.fillStyle = '#222';
    ctx.fillRect(-16, -38, 32, 5);
    ctx.fillStyle = '#e74c3c';
    ctx.fillRect(-16, -38, 32 * (wolf.hp / wolf.maxHp), 5);
  }
  ctx.restore();
}

function drawStructure(ctx, s, time) {
  ctx.save();
  ctx.translate(s.x, s.y);
  if (s.kind === 'campfire') {
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(0, 12, 24, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8d8d8d';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath(); ctx.arc(Math.cos(a) * 16, 6 + Math.sin(a) * 5, 5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#6b4a2b';
    ctx.fillRect(-14, 2, 28, 5);
    ctx.fillRect(-14, 2, 28, 5);
    ctx.save();
    ctx.rotate(0.6); ctx.fillRect(-14, 2, 28, 5);
    ctx.restore();
    ctx.save();
    ctx.rotate(-0.6); ctx.fillRect(-14, 2, 28, 5);
    ctx.restore();
    const flick = Math.sin(time * 9) * 4 + Math.sin(time * 23) * 2;
    ctx.fillStyle = '#ff7b00';
    ctx.beginPath();
    ctx.moveTo(0, -34 - flick);
    ctx.quadraticCurveTo(12, -14, 7, 0);
    ctx.quadraticCurveTo(0, -6, -7, 0);
    ctx.quadraticCurveTo(-12, -14, 0, -34 - flick);
    ctx.fill();
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath();
    ctx.moveTo(0, -22 - flick * 0.6);
    ctx.quadraticCurveTo(7, -10, 4, 0);
    ctx.quadraticCurveTo(0, -4, -4, 0);
    ctx.quadraticCurveTo(-7, -10, 0, -22 - flick * 0.6);
    ctx.fill();
  } else if (s.kind === 'shelter') {
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(0, 14, 34, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8a6d3b';
    ctx.fillRect(-30, -18, 60, 32);
    ctx.fillStyle = '#6b4a2b';
    ctx.beginPath(); ctx.moveTo(-36, -16); ctx.lineTo(0, -44); ctx.lineTo(36, -16); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#a67c52';
    ctx.beginPath(); ctx.moveTo(-30, -16); ctx.lineTo(0, -38); ctx.lineTo(30, -16); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#2a1a05';
    ctx.fillRect(-8, -10, 16, 24);
    ctx.fillStyle = '#ffd94d';
    ctx.fillRect(16, -10, 8, 8);
  } else if (s.kind === 'fence') {
    ctx.fillStyle = '#8a6d3b';
    ctx.fillRect(-22, -8, 44, 5);
    ctx.fillRect(-22, 4, 44, 5);
    ctx.fillRect(-20, -14, 6, 28);
    ctx.fillRect(14, -14, 6, 28);
    ctx.fillStyle = '#6b4a2b';
    ctx.fillRect(-20, -16, 6, 4);
    ctx.fillRect(14, -16, 6, 4);
  } else if (s.kind === 'barrel') {
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(0, 12, 16, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7a5a35';
    ctx.fillRect(-13, -16, 26, 28);
    ctx.fillStyle = '#5d4326';
    ctx.fillRect(-13, -8, 26, 3);
    ctx.fillRect(-13, 4, 26, 3);
    const level = s.water / 5;
    ctx.fillStyle = '#3d9bd6';
    ctx.fillRect(-11, -14 + (1 - level) * 10, 22, level * 10 + 2);
    ctx.strokeStyle = '#4a3220';
    ctx.lineWidth = 2;
    ctx.strokeRect(-13, -16, 26, 28);
  }
  ctx.restore();
}

export function render(ctx, state, time) {
  const { island, clock, player, wolves, structures, particles, camera, selectedBuild, mouseWorld } = state;
  const day = daylightFactor(clock);
  const night = isNight(clock);

  ctx.save();
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  ctx.translate(-camera.x, -camera.y);

  // Sea
  ctx.fillStyle = '#1d6f8e';
  ctx.fillRect(camera.x - 40, camera.y - 40, VIEW_W + 80, VIEW_H + 80);
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 14; i++) {
    const wx = 200 + ((i * 317 + Math.floor(time * 12)) % 2200);
    const wy = 150 + ((i * 211) % 1600);
    ctx.beginPath();
    ctx.arc(wx, wy, 26 + (i % 3) * 8, Math.PI * 0.1, Math.PI * 0.9);
    ctx.stroke();
  }

  // Island sand + grass
  ctx.fillStyle = '#e8d191';
  ctx.beginPath(); ctx.ellipse(ISLAND_CX, ISLAND_CY, ISLAND_RX, ISLAND_RY, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#57a047';
  ctx.beginPath(); ctx.ellipse(ISLAND_CX, ISLAND_CY, ISLAND_RX * 0.93, ISLAND_RY * 0.92, 0, 0, Math.PI * 2); ctx.fill();
  // grass patches
  ctx.fillStyle = '#4c9240';
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2 + 0.35;
    const r = 0.25 + ((i * 37) % 60) / 100;
    ctx.beginPath();
    ctx.ellipse(ISLAND_CX + Math.cos(a) * ISLAND_RX * r * 0.85, ISLAND_CY + Math.sin(a) * ISLAND_RY * r * 0.85, 90 + (i % 5) * 22, 46 + (i % 3) * 14, a, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#6db35c';
  for (const t of island.tufts) {
    ctx.beginPath(); ctx.arc(t.x, t.y, 3, 0, Math.PI * 2); ctx.fill();
  }
  for (const f of island.flowers) {
    ctx.fillStyle = f.hue;
    ctx.beginPath(); ctx.arc(f.x, f.y, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2e6b2f';
    ctx.fillRect(f.x - 1, f.y, 2, 5);
  }

  // Pond
  const pond = island.pond;
  ctx.fillStyle = '#2f8fc4';
  ctx.beginPath(); ctx.ellipse(pond.x, pond.y, pond.rx, pond.ry, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#57b6e8';
  ctx.beginPath(); ctx.ellipse(pond.x - 20, pond.y - 14, pond.rx * 0.7, pond.ry * 0.6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(pond.x, pond.y, pond.rx * 0.55, pond.ry * 0.5, 0, time * 0.4, time * 0.4 + 4); ctx.stroke();
  ctx.fillStyle = '#e8d191';
  ctx.font = 'bold 15px Trebuchet MS, sans-serif';
  ctx.fillText('🎣 fishing pond — click to fish', pond.x - 108, pond.y + pond.ry + 22);

  // Resources (sorted by y so nearer ones draw over farther ones)
  const drawables = [];
  for (const t of island.trees) drawables.push({ y: t.y, fn: () => drawTree(ctx, t, time) });
  for (const r of island.rocks) drawables.push({ y: r.y, fn: () => drawRock(ctx, r) });
  for (const b of island.bushes) drawables.push({ y: b.y, fn: () => drawBush(ctx, b) });
  for (const s of structures) drawables.push({ y: s.y, fn: () => drawStructure(ctx, s, time) });
  for (const w of wolves) drawables.push({ y: w.y, fn: () => drawWolf(ctx, w, time) });
  drawables.push({ y: player.y, fn: () => drawPlayer(ctx, player, time) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.fn();

  // Build ghost
  if (selectedBuild && mouseWorld) {
    const ok = mouseWorld.ok;
    ctx.save();
    ctx.globalAlpha = 0.75;
    ctx.translate(mouseWorld.x, mouseWorld.y);
    ctx.strokeStyle = ok ? '#7CFC00' : '#ff3b30';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, 34, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = ok ? 'rgba(124,252,0,0.15)' : 'rgba(255,59,48,0.15)';
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.translate(mouseWorld.x, mouseWorld.y);
    ctx.font = 'bold 15px Trebuchet MS, sans-serif';
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 3;
    const label = selectedBuild === 'campfire' ? '🔥 Campfire' : selectedBuild === 'shelter' ? '🏠 Shelter' : selectedBuild === 'fence' ? '🪵 Fence' : '🛢 Rain Barrel';
    ctx.strokeText(label, -44, -44);
    ctx.fillText(label, -44, -44);
    ctx.restore();
  }

  // Rain streaks
  if (clock.rainLevel > 0.05) {
    ctx.strokeStyle = `rgba(180,210,255,${0.35 * clock.rainLevel})`;
    ctx.lineWidth = 2;
    for (const drop of particles.rain) {
      ctx.beginPath();
      ctx.moveTo(drop.x, drop.y);
      ctx.lineTo(drop.x - 8, drop.y + 22);
      ctx.stroke();
    }
  }

  // Embers
  for (const e of particles.embers) {
    ctx.fillStyle = `rgba(255,${140 + Math.floor(e.life * 80)},40,${e.life})`;
    ctx.beginPath(); ctx.arc(e.x, e.y, 2.4, 0, Math.PI * 2); ctx.fill();
  }

  // Floating texts
  ctx.font = 'bold 17px Trebuchet MS, sans-serif';
  for (const f of particles.floats) {
    ctx.globalAlpha = Math.min(1, f.life);
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 3;
    ctx.strokeText(f.text, f.x - 30, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x - 30, f.y);
    ctx.globalAlpha = 1;
  }

  // Night overlay: paint the dark on an offscreen canvas, punch pools of
  // light out of it there, then lay it over the world. (Punching holes on
  // the main canvas would erase the world itself.)
  if (day < 1) {
    const darkness = (1 - day) * 0.82;
    nightCanvas.width = VIEW_W;
    nightCanvas.height = VIEW_H;
    const nctx = nightCanvas.getContext('2d');
    nctx.clearRect(0, 0, VIEW_W, VIEW_H);
    nctx.fillStyle = `rgba(6,10,38,${darkness})`;
    nctx.fillRect(0, 0, VIEW_W, VIEW_H);
    nctx.globalCompositeOperation = 'destination-out';
    const lights = [{ x: player.x - camera.x, y: player.y - camera.y, r: 190 }];
    for (const s of structures) {
      if (s.kind === 'campfire') lights.push({ x: s.x - camera.x, y: s.y - camera.y, r: 280 });
    }
    for (const light of lights) {
      const grad = nctx.createRadialGradient(light.x, light.y, 10, light.x, light.y, light.r);
      grad.addColorStop(0, 'rgba(0,0,0,0.95)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      nctx.fillStyle = grad;
      nctx.beginPath(); nctx.arc(light.x, light.y, light.r, 0, Math.PI * 2); nctx.fill();
    }
    nctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(nightCanvas, camera.x, camera.y);
    // Warm tint inside the firelight.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const s of structures) {
      if (s.kind !== 'campfire') continue;
      const grad = ctx.createRadialGradient(s.x, s.y, 10, s.x, s.y, 200);
      grad.addColorStop(0, 'rgba(255,150,40,0.20)');
      grad.addColorStop(1, 'rgba(255,150,40,0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(s.x, s.y, 200, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // Stars at night
  if (night) {
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < 40; i++) {
      const sx = camera.x + ((i * 173) % VIEW_W);
      const sy = camera.y + ((i * 97) % 200);
      const tw = 0.4 + 0.6 * Math.abs(Math.sin(time * 2 + i));
      ctx.globalAlpha = tw * (1 - day);
      ctx.fillRect(sx, sy, 2, 2);
    }
    ctx.globalAlpha = 1;
  }

  ctx.restore();

  // Vignette + low-health pulse (screen space)
  const vign = ctx.createRadialGradient(640, 360, 300, 640, 360, 760);
  vign.addColorStop(0, 'rgba(0,0,0,0)');
  vign.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = vign;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  if (player.health < 30) {
    ctx.fillStyle = `rgba(200,0,0,${0.10 + 0.08 * Math.sin(time * 5)})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
}
