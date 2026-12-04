// Combat: REAPER drones, the player's cannon, waves, kills.
// One job: dogfight. Drones chase and shoot; the player shoots back;
// kills pay scrap, credits and score. Spawn order is seeded (world rng),
// so a wave always arrives the same way for the same seed.
import { CONFIG } from './config.js';
import { addLog, damageHull } from './physics.js';
import { cargoMaxOf } from './salvage.js';
import { clamp, dist } from './random.js';

export function initCombat(G) {
  G.drones = [];
  G.bolts = [];
  G.eBolts = [];
  G.combat = { nextWave: CONFIG.combat.firstWaveAt, wave: 0, fireCd: 0 };
}

function turnToward(angle, target, maxStep) {
  let d = target - angle;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return angle + clamp(d, -maxStep, maxStep);
}

export function spawnWave(G) {
  const c = CONFIG.combat;
  const ship = G.ship;
  const size = Math.min(c.waveSize[G.ring], c.waveCap - G.drones.length);
  if (size <= 0) return 0;
  let spawned = 0;
  for (let i = 0; i < size; i++) {
    const a = G.world.rng() * Math.PI * 2;
    const d = c.spawnDistMin + G.world.rng() * (c.spawnDistMax - c.spawnDistMin);
    const x = ship.x + Math.cos(a) * d;
    const y = ship.y + Math.sin(a) * d;
    G.drones.push({
      x,
      y,
      angle: Math.atan2(ship.y - y, ship.x - x),
      speed: c.droneSpeed[G.ring],
      hp: c.droneHp[G.ring],
      fireCd: 1 + G.world.rng() * 1.5,
      hitCd: 0,
    });
    spawned++;
  }
  G.combat.wave += 1;
  return spawned;
}

// Hold SPACE in free flight: fire at the nearest drone in range,
// otherwise straight ahead. Returns true when a bolt left the cannon.
export function fireGun(G, dt) {
  const c = CONFIG.combat;
  const ship = G.ship;
  G.combat.fireCd = Math.max(0, (G.combat.fireCd || 0) - dt);
  if (G.combat.fireCd > 0) return false;
  let target = null;
  let bestD = c.gunRange;
  for (const d of G.drones) {
    const dd = dist(ship.x, ship.y, d.x, d.y);
    if (dd < bestD) {
      bestD = dd;
      target = d;
    }
  }
  const ang = target ? Math.atan2(target.y - ship.y, target.x - ship.x) : ship.angle;
  G.bolts.push({
    x: ship.x + Math.cos(ang) * 16,
    y: ship.y + Math.sin(ang) * 16,
    vx: Math.cos(ang) * c.gunBoltSpeed,
    vy: Math.sin(ang) * c.gunBoltSpeed,
    life: c.gunBoltLife,
    max: c.gunBoltLife,
  });
  const guns = ship.upgrades.guns || 0;
  G.combat.fireCd = c.gunFireInterval / (1 + 0.15 * guns);
  G.audio?.laser();
  return true;
}

function killDrone(G, drone, events) {
  const c = CONFIG.combat;
  const ship = G.ship;
  ship.kills = (ship.kills || 0) + 1;
  const room = Math.max(0, cargoMaxOf(ship) - ship.cargo);
  const taken = Math.min(c.killScrap, room);
  ship.cargo += taken;
  ship.totalSalvage += taken;
  ship.credits += c.killBounty;
  addLog(G, `Downed REAPER drone — +${taken} salvage, +${c.killBounty} cr`);
  G.particles.push({ kind: 'boom', x: drone.x, y: drone.y, vx: 0, vy: 0, life: 0.6, max: 0.6, size: 26 });
  for (let i = 0; i < 6; i++) {
    G.particles.push({
      kind: 'spark',
      x: drone.x, y: drone.y,
      vx: (Math.random() - 0.5) * 120, vy: (Math.random() - 0.5) * 120,
      life: 0.5, max: 0.5, size: 2,
    });
  }
  events.push({ type: 'kill' });
}

// One combat step. Returns events: {type:'wave',count} | {type:'kill'} | {type:'hull-hit'}.
export function stepCombat(G, dt) {
  const c = CONFIG.combat;
  const ship = G.ship;
  const events = [];

  // Wave director: first wave at t=20, then every 22 seconds.
  if (G.time >= G.combat.nextWave) {
    const count = spawnWave(G);
    G.combat.nextWave = G.time + c.waveInterval;
    if (count > 0) events.push({ type: 'wave', count });
  }

  // Player cannon: SPACE in free flight (never while docked or shopping).
  if (G.salvageKey && !G.docked && !G.shopOpen) fireGun(G, dt);

  // Drones: chase, shoot, collide. No gravity — they fly under their own power.
  for (const d of G.drones) {
    const want = Math.atan2(ship.y - d.y, ship.x - d.x);
    d.angle = turnToward(d.angle, want, c.droneTurn * dt);
    d.x += Math.cos(d.angle) * d.speed * dt;
    d.y += Math.sin(d.angle) * d.speed * dt;
    d.fireCd -= dt;
    const dd = dist(d.x, d.y, ship.x, ship.y);
    if (dd < c.droneFireRange && d.fireCd <= 0) {
      d.fireCd = c.droneFireInterval;
      const a = Math.atan2(ship.y - d.y, ship.x - d.x);
      G.eBolts.push({
        x: d.x + Math.cos(a) * 14,
        y: d.y + Math.sin(a) * 14,
        vx: Math.cos(a) * c.enemyBoltSpeed,
        vy: Math.sin(a) * c.enemyBoltSpeed,
        life: c.enemyBoltLife,
        max: c.enemyBoltLife,
      });
    }
    if (d.hitCd > 0) {
      d.hitCd -= dt;
    } else if (dd < c.droneRadius + CONFIG.shipRadius) {
      damageHull(G, c.droneCollideDamage, 'REAPER collision');
      const a = Math.atan2(ship.y - d.y, ship.x - d.x);
      ship.vx += Math.cos(a) * c.droneCollideKnock;
      ship.vy += Math.sin(a) * c.droneCollideKnock;
      G.shake = Math.max(G.shake, 12);
      d.hitCd = 1.0;
      d.x -= Math.cos(a) * 24;
      d.y -= Math.sin(a) * 24;
      events.push({ type: 'hull-hit' });
    }
  }
  // Separation: drones closer than 30px push apart.
  for (let i = 0; i < G.drones.length; i++) {
    for (let j = i + 1; j < G.drones.length; j++) {
      const a = G.drones[i];
      const b = G.drones[j];
      const dd = dist(a.x, a.y, b.x, b.y);
      if (dd > 0 && dd < 30) {
        const push = (30 - dd) / 2;
        const nx = (b.x - a.x) / dd;
        const ny = (b.y - a.y) / dd;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }

  // Player bolts: fly, expire, hit drones.
  const gunDamage = 1 + (ship.upgrades.guns || 0);
  for (let i = G.bolts.length - 1; i >= 0; i--) {
    const b = G.bolts[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    if (b.life <= 0) {
      G.bolts.splice(i, 1);
      continue;
    }
    for (let j = G.drones.length - 1; j >= 0; j--) {
      const d = G.drones[j];
      if (dist(b.x, b.y, d.x, d.y) < c.droneRadius + 4) {
        G.bolts.splice(i, 1);
        d.hp -= gunDamage;
        if (d.hp <= 0) {
          G.drones.splice(j, 1);
          killDrone(G, d, events);
        }
        break;
      }
    }
  }

  // Enemy bolts: fly, expire, hit the ship.
  for (let i = G.eBolts.length - 1; i >= 0; i--) {
    const b = G.eBolts[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    if (b.life <= 0) {
      G.eBolts.splice(i, 1);
      continue;
    }
    if (dist(b.x, b.y, ship.x, ship.y) < CONFIG.shipRadius + 4) {
      G.eBolts.splice(i, 1);
      damageHull(G, c.enemyBoltDamage, 'REAPER fire');
      G.audio?.explosion();
      events.push({ type: 'hull-hit' });
    }
  }

  return events;
}
