// Physics: thrust, drift, gravity, slingshot, trajectory prediction, collisions.
// One job: move the ship and answer "where will it go?"
import { CONFIG } from './config.js';
import { clamp, dist } from './random.js';
import { planetPos, debrisPos } from './world.js';

export function gravityAt(world, time, x, y) {
  let ax = 0;
  let ay = 0;
  const dx = world.star.x - x;
  const dy = world.star.y - y;
  const d2 = Math.max(dx * dx + dy * dy, CONFIG.starSoftening);
  const s = CONFIG.starGM / (d2 * Math.sqrt(d2));
  ax += dx * s;
  ay += dy * s;
  for (const p of world.planets) {
    const pp = planetPos(p, time);
    const pdx = pp.x - x;
    const pdy = pp.y - y;
    const pd2 = Math.max(pdx * pdx + pdy * pdy, CONFIG.planetSoftening);
    const ps = p.gm / (pd2 * Math.sqrt(pd2));
    ax += pdx * ps;
    ay += pdy * ps;
  }
  return { ax, ay };
}

// Simulate the ship with gravity only (no thrust): the dotted route the HUD draws.
export function predictTrajectory(world, time, ship, steps, dt) {
  const pts = [];
  let { x, y, vx, vy } = ship;
  let t = time;
  for (let i = 0; i < steps; i++) {
    const g = gravityAt(world, t, x, y);
    vx += g.ax * dt;
    vy += g.ay * dt;
    x += vx * dt;
    y += vy * dt;
    t += dt;
    if (i % 3 === 0) pts.push({ x, y });
    // Stop the line when it would hit the star.
    if (dist(x, y, world.star.x, world.star.y) < world.star.radius + 6) break;
  }
  return pts;
}

// One physics step. `thrust` is {x, y} unit vector or null; returns events.
export function stepShip(G, dt) {
  const ship = G.ship;
  const world = G.world;
  const events = [];
  // Thrust
  const thrustLevel = ship.upgrades.thrusters;
  const accel = CONFIG.thrustAccel * (1 + 0.25 * thrustLevel);
  let thrusting = false;
  if (G.thrust && ship.fuel > 0 && G.state === 'play') {
    const mag = Math.hypot(G.thrust.x, G.thrust.y);
    if (mag > 0.01) {
      const nx = G.thrust.x / mag;
      const ny = G.thrust.y / mag;
      ship.vx += nx * accel * dt;
      ship.vy += ny * accel * dt;
      ship.fuel = Math.max(0, ship.fuel - CONFIG.thrustFuelPerSec * dt);
      ship.angle = Math.atan2(G.thrust.y, G.thrust.x);
      thrusting = true;
      spawnThrust(G, nx, ny);
    }
  }
  // Gravity
  const g = gravityAt(world, G.time, ship.x, ship.y);
  ship.vx += g.ax * dt;
  ship.vy += g.ay * dt;
  // Soft speed cap
  const sp = Math.hypot(ship.vx, ship.vy);
  if (sp > CONFIG.maxSpeed) {
    ship.vx = (ship.vx / sp) * CONFIG.maxSpeed;
    ship.vy = (ship.vy / sp) * CONFIG.maxSpeed;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  // Star / planet collision: heavy damage + bounce away.
  const dStar = dist(ship.x, ship.y, world.star.x, world.star.y);
  if (dStar < world.star.radius + CONFIG.shipRadius) {
    damageHull(G, CONFIG.collisionDamage, 'Ember\'s corona');
    bounceOff(G, world.star.x, world.star.y, world.star.radius);
    events.push('star-hit');
  }
  for (const p of world.planets) {
    const pp = planetPos(p, G.time);
    if (dist(ship.x, ship.y, pp.x, pp.y) < p.radius + CONFIG.shipRadius) {
      damageHull(G, CONFIG.collisionDamage, p.name);
      bounceOff(G, pp.x, pp.y, p.radius);
      events.push('planet-hit');
    }
  }
  // Debris collision (mid ring hazard).
  for (const d of world.debris) {
    const dp = debrisPos(d, G.time);
    if (dist(ship.x, ship.y, dp.x, dp.y) < d.radius + CONFIG.shipRadius) {
      if (G.time - (G.lastDebrisHit || -99) > 0.8) {
        G.lastDebrisHit = G.time;
        damageHull(G, CONFIG.debrisDamage, 'debris');
        const a = Math.atan2(ship.y - dp.y, ship.x - dp.x);
        ship.vx += Math.cos(a) * CONFIG.debrisKnock;
        ship.vy += Math.sin(a) * CONFIG.debrisKnock;
        G.shake = 14;
        events.push('debris-hit');
      }
    }
  }
  // Radiation storm (outer ring): hull drains.
  const r = Math.hypot(ship.x, ship.y);
  if (r > CONFIG.outerRing) {
    ship.hull = Math.max(0, ship.hull - CONFIG.radiationDrainPerSec * dt);
    if (ship.hull <= 0) events.push('hull-zero');
  }
  // Out of fuel while adrift and not docked: stranded.
  if (ship.fuel <= 0 && !G.docked && G.state === 'play') {
    const spd = Math.hypot(ship.vx, ship.vy);
    if (spd < 12) events.push('stranded');
  }
  if (ship.hull <= 0 && G.state === 'play') events.push('hull-zero');
  G.thrusting = thrusting;
  return events;
}

function bounceOff(G, cx, cy, radius) {
  const ship = G.ship;
  const a = Math.atan2(ship.y - cy, ship.x - cx);
  ship.x = cx + Math.cos(a) * (radius + CONFIG.shipRadius + 2);
  ship.y = cy + Math.sin(a) * (radius + CONFIG.shipRadius + 2);
  const dot = ship.vx * Math.cos(a) + ship.vy * Math.sin(a);
  if (dot < 0) {
    ship.vx -= 1.8 * dot * Math.cos(a);
    ship.vy -= 1.8 * dot * Math.sin(a);
  }
  G.shake = 16;
}

export function damageHull(G, amount, cause) {
  if (G.state !== 'play') return;
  G.ship.hull = Math.max(0, G.ship.hull - amount);
  G.shake = Math.max(G.shake, 10);
  addLog(G, `HULL -${amount} — ${cause}`);
}

function spawnThrust(G, nx, ny) {
  const ship = G.ship;
  for (let i = 0; i < 2; i++) {
    G.particles.push({
      kind: 'thrust',
      x: ship.x - nx * 12 + (Math.random() - 0.5) * 6,
      y: ship.y - ny * 12 + (Math.random() - 0.5) * 6,
      vx: -nx * 60 + (Math.random() - 0.5) * 30,
      vy: -ny * 60 + (Math.random() - 0.5) * 30,
      life: 0.35,
      max: 0.35,
      size: 2 + Math.random() * 2,
    });
  }
  if (G.particles.length > 400) G.particles.splice(0, G.particles.length - 400);
}

export function addLog(G, text) {
  G.log.unshift({ t: G.time, text });
  if (G.log.length > 8) G.log.length = 8;
}
