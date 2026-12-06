// Scanner: hold E near a wreck; the scanner answers what is inside.
// One job: resolve a scan and name the discovery.
import { CONFIG } from './config.js';
import { dist } from './random.js';
import { addLog } from './physics.js';

export function scanRangeOf(ship) {
  return CONFIG.scanRange * (1 + 0.5 * ship.upgrades.scanRange);
}

export function scanTimeOf(ship) {
  return CONFIG.scanSeconds / (1 + 0.4 * ship.upgrades.scanSpeed);
}

export function nearestWreckInRange(G) {
  const range = scanRangeOf(G.ship);
  let best = null;
  let bestD = Infinity;
  for (const w of G.world.wrecks) {
    if (w.salvaged) continue;
    const d = dist(G.ship.x, G.ship.y, w.x, w.y);
    if (d < range + w.radius && d < bestD) {
      best = w;
      bestD = d;
    }
  }
  return best;
}

// Called every frame while E is held. Returns a discovery when a scan completes.
export function updateScan(G, dt) {
  const ship = G.ship;
  if (G.state !== 'play' || (G.docked && G.docked.kind === 'station')) {
    G.scan = null;
    G.scanPulse = 0;
    return null;
  }
  const target = nearestWreckInRange(G);
  if (!G.scanKey || !target) {
    G.scan = null;
    G.scanPulse = 0;
    return null;
  }
  if (!G.scan || G.scan.wreck !== target) {
    G.scan = { wreck: target, progress: 0 };
  }
  G.scan.progress += dt / scanTimeOf(ship);
  G.scanPulse = G.scan.progress;
  // Ping particles while scanning.
  if (Math.random() < 0.35) {
    G.particles.push({
      kind: 'ping',
      x: target.x, y: target.y,
      vx: 0, vy: 0,
      life: 0.7, max: 0.7,
      size: target.radius + (1 - G.scan.progress) * 90,
    });
  }
  if (G.scan.progress >= 1) {
    const wreck = target;
    G.scan = null;
    G.scanPulse = 0;
    return resolveScan(G, wreck);
  }
  return null;
}

function resolveScan(G, wreck) {
  wreck.scanned = true;
  const parts = [];
  if (wreck.fuel > 0) parts.push(`${wreck.fuel} fuel cell${wreck.fuel > 1 ? 's' : ''}`);
  if (wreck.parts > 0) parts.push(`${wreck.parts} salvage parts`);
  if (wreck.log) parts.push('crew log');
  if (wreck.key) parts.push('ARK KEY FRAGMENT');
  const summary = parts.join(' + ');
  wreck.known = summary;
  addLog(G, `Scanned ${wreck.name}: ${summary}`);
  G.audio?.ping();
  return { wreck, summary };
}
