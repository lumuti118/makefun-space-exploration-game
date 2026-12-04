// Salvage, resources, credits and the Harborlight shop.
// One job: turn wrecks into fuel, credits and upgrades.
import { CONFIG } from './config.js';
import { dist, clamp } from './random.js';
import { addLog } from './physics.js';

export function fuelMaxOf(ship) {
  return CONFIG.fuelMax + 40 * ship.upgrades.tank;
}

export function hullMaxOf(ship) {
  return CONFIG.hullMax + 30 * ship.upgrades.hull;
}

export function cargoMaxOf(ship) {
  return CONFIG.cargoMax * (1 + 0.5 * ship.upgrades.cargo);
}

// Nearest wreck close + slow enough to dock with.
export function dockableWreck(G) {
  const ship = G.ship;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > CONFIG.dockMaxSpeed) return null;
  for (const w of G.world.wrecks) {
    if (w.salvaged) continue;
    if (dist(ship.x, ship.y, w.x, w.y) < w.radius + CONFIG.dockRadius) return w;
  }
  return null;
}

export function nearStation(G) {
  const ship = G.ship;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > CONFIG.dockMaxSpeed) return false;
  return dist(ship.x, ship.y, G.world.station.x, G.world.station.y) < 70;
}

// Hold SPACE while docked: salvage ticks over ~2s, then the discovery lands.
export function updateSalvage(G, dt) {
  if (G.state !== 'play' || !G.docked || G.docked.kind !== 'wreck') {
    G.salvage = null;
    return null;
  }
  const wreck = G.docked.wreck;
  if (!G.salvageKey || wreck.salvaged) {
    G.salvage = null;
    return null;
  }
  if (!G.salvage) G.salvage = { wreck, progress: 0 };
  G.salvage.progress += dt / CONFIG.salvageSeconds;
  if (Math.random() < 0.5) {
    G.particles.push({
      kind: 'spark',
      x: wreck.x + (Math.random() - 0.5) * 30,
      y: wreck.y + (Math.random() - 0.5) * 30,
      vx: (Math.random() - 0.5) * 40,
      vy: (Math.random() - 0.5) * 40,
      life: 0.5, max: 0.5,
      size: 2,
    });
  }
  if (G.salvage.progress >= 1) {
    G.salvage = null;
    return resolveSalvage(G, wreck);
  }
  return null;
}

function resolveSalvage(G, wreck) {
  const ship = G.ship;
  wreck.salvaged = true;
  const gained = [];
  // Fuel cells go straight to the tank; overflow converts to credits.
  if (wreck.fuel > 0) {
    let fuelGained = 0;
    for (let i = 0; i < wreck.fuel; i++) {
      if (ship.fuel < fuelMaxOf(ship)) {
        const before = ship.fuel;
        ship.fuel = Math.min(fuelMaxOf(ship), ship.fuel + CONFIG.fuelCellValue);
        fuelGained += ship.fuel - before;
      } else {
        ship.credits += CONFIG.fuelCellCreditOverflow;
      }
    }
    gained.push(`+${Math.round(fuelGained)} fuel`);
  }
  // Parts go into cargo; sold at Harborlight.
  if (wreck.parts > 0) {
    const room = cargoMaxOf(ship) - ship.cargo;
    const taken = Math.min(wreck.parts, Math.max(0, room));
    ship.cargo += taken;
    ship.totalSalvage += taken;
    gained.push(`+${taken} salvage`);
    if (taken < wreck.parts) gained.push(`(cargo full, ${wreck.parts - taken} left behind)`);
  }
  if (wreck.log) {
    G.pendingLog = wreck.name;
    gained.push('crew log recovered');
  }
  if (wreck.key) {
    ship.fragments += 1;
    gained.push(`ARK KEY ${ship.fragments}/3`);
    if (ship.fragments >= CONFIG.arkFragmentsNeeded) {
      G.world.ark.open = true;
    }
  }
  const text = `DISCOVERED: ${wreck.name} — ${gained.join(', ')}`;
  addLog(G, `Salvaged ${wreck.name}: ${gained.join(', ')}`);
  return { wreck, text };
}

// Dock at Harborlight: sell cargo, refill nothing for free — fuel is bought.
export function sellCargo(G) {
  const ship = G.ship;
  if (ship.cargo <= 0) return 0;
  const value = ship.cargo;
  ship.credits += value;
  ship.cargo = 0;
  addLog(G, `Sold salvage at Harborlight: +${value} credits`);
  return value;
}

export function buyFuel(G, amount) {
  const ship = G.ship;
  const cost = amount; // 1 credit per fuel unit
  const room = fuelMaxOf(ship) - ship.fuel;
  const buy = Math.min(amount, Math.floor(room), ship.credits);
  if (buy <= 0) return 0;
  ship.credits -= buy;
  ship.fuel += buy;
  return buy;
}

export function buyUpgrade(G, id) {
  const ship = G.ship;
  const def = CONFIG.upgrades.find((u) => u.id === id);
  if (!def) return false;
  const level = ship.upgrades[id] || 0;
  if (level >= def.max) return false;
  const price = def.price * (level + 1);
  if (ship.credits < price) return false;
  ship.credits -= price;
  ship.upgrades[id] = level + 1;
  if (id === 'tank') ship.fuelMax = fuelMaxOf(ship);
  if (id === 'hull') {
    ship.hullMax = hullMaxOf(ship);
    ship.hull = Math.min(ship.hullMax, ship.hull + 30);
  }
  addLog(G, `Upgrade installed: ${def.name} Lv${level + 1}`);
  return true;
}

export function upgradePrice(ship, def) {
  const level = ship.upgrades[def.id] || 0;
  return level >= def.max ? null : def.price * (level + 1);
}

// Fuel needed to get home, with margin. The decision box reads this.
export function fuelToGoHome(G) {
  const ship = G.ship;
  const d = dist(ship.x, ship.y, G.world.station.x, G.world.station.y);
  return Math.ceil(d * CONFIG.fuelPerPixelHome + CONFIG.fuelHomeMargin);
}

export function canMakeItHome(G) {
  return G.ship.fuel - fuelToGoHome(G);
}

export function canReachArk(G) {
  const ship = G.ship;
  return (
    ship.fragments >= CONFIG.arkFragmentsNeeded &&
    ship.upgrades.tank >= 1 &&
    ship.upgrades.scanRange >= 1
  );
}

export function scoreBreakdown(G) {
  const ship = G.ship;
  const salvage = ship.totalSalvage + ship.credits;
  const kills = (ship.kills || 0) * 25;
  const fragments = ship.fragments * 500;
  let base = 0;
  let timeBonus = 0;
  if (G.state === 'win') {
    base = CONFIG.winBaseScore;
    timeBonus = Math.round((Math.max(0, CONFIG.timeBonusWindowSec - G.time) / CONFIG.timeBonusWindowSec) * CONFIG.timeBonusMax);
  }
  return { salvage, kills, fragments, base, timeBonus, total: salvage + kills + fragments + base + timeBonus };
}

export function scoreOf(G) {
  return scoreBreakdown(G).total;
}
