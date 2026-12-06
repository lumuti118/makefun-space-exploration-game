// Deterministic screenshot scenes (?shot=). One job: stage the four judging shots.
// Each scene sets ship, camera, log, radio and banners to a fixed, seeded state so
// screenshots are real renders of the game's own code — never edited or composited.
import { CONFIG } from './config.js';
import { addLog } from './physics.js';
import { fuelMaxOf } from './salvage.js';
import { ringOf } from './world.js';

function setShip(G, x, y, vx, vy, angle) {
  G.ship.x = x;
  G.ship.y = y;
  G.ship.vx = vx;
  G.ship.vy = vy;
  G.ship.angle = angle;
  G.camera.x = x;
  G.camera.y = y;
}

// entries are newest-first: entries[0] is the latest event, stamped at
// G.time; each older entry is 47 seconds earlier, so the HUD clock always
// matches the newest log stamp.
function setLog(G, entries) {
  G.log = [];
  entries.forEach((text, i) => {
    G.log.push({ t: G.time - i * 47, text });
  });
}

export function applyShot(G, name) {
  const W = G.world;
  G.state = 'play';
  G.time = 420; // fixed mission time for every shot
  G.particles = [];
  G.shake = 0;
  G.banner = null;
  G.crewCard = null;
  G.radio = null;
  G.prompt = null;
  G.shopOpen = false;
  G.docked = null;
  G.scan = null;
  G.salvage = null;
  G.navTarget = null;
  // Combat: staged per scene below; default is a clean sky.
  G.drones = [];
  G.bolts = [];
  G.eBolts = [];
  G.combat = { nextWave: 20, wave: 0, fireCd: 0 };
  G.ship.kills = 0;

  if (name === 'cover') {
    // Slingshot around Ember: ship close to the star, moving fast, trajectory bending.
    setShip(G, -190, 150, 120, -150, -0.9);
    G.ship.fuel = 62;
    G.ship.hull = 88;
    G.ship.credits = 85;
    G.ship.cargo = 40;
    G.ship.fragments = 1;
    G.ship.totalSalvage = 125;
    setLog(G, [
      'Salvaged KESTREL-9: +54 fuel, crew log recovered',
      'Scanned KESTREL-9: 3 fuel cells + crew log',
      'Scanned TUMBLEWEED: 3 fuel cells + 30 salvage parts',
    ]);
    G.radio = { text: "Mara: 'Slingshot looks clean, MOTH. Ember will do the rest — save your fuel.'", until: 9999 };
    // Staged log says KESTREL-9 was salvaged and TUMBLEWEED scanned — stage
    // the wrecks to match, so the OBJECTIVES block agrees with the log (and
    // the salvaged wreck drops its label, unstacking it from the REAPER tag).
    const kestrel = W.wrecks.find((w) => w.name === 'KESTREL-9');
    kestrel.scanned = true;
    kestrel.salvaged = true;
    const tumble = W.wrecks.find((w) => w.name === 'TUMBLEWEED');
    tumble.scanned = true;
    // A wreck ahead with its beacon on, and a nav target beyond it.
    const wreck = W.wrecks.find((w) => w.name === 'TUMBLEWEED');
    G.navTarget = { x: wreck.x, y: wreck.y };
    G.thrusting = true;
    // Combat staging (frozen constants — shot mode runs no update loop):
    // two REAPER drones closing in, one player bolt mid-flight, one fresh
    // explosion. KILLS 2 matches the two drones + the blast on screen.
    G.ship.kills = 2;
    const sx = G.ship.x;
    const sy = G.ship.y;
    G.drones = [
      { x: sx + 300, y: sy - 130, angle: Math.PI * 0.85, speed: 120, hp: 2, fireCd: 1, hitCd: 0 },
      { x: sx + 340, y: sy + 110, angle: Math.PI * 0.95, speed: 120, hp: 2, fireCd: 1, hitCd: 0 },
    ];
    G.bolts = [
      { x: sx + 150, y: sy - 60, vx: 480, vy: -240, life: 0.8, max: 1.2 },
    ];
    G.particles = [
      // Double boom, thick rings: the cover explosion reads at a glance.
      { kind: 'boom', x: sx + 210, y: sy - 95, vx: 0, vy: 0, life: 0.5, max: 0.6, size: 46 },
      { kind: 'boom', x: sx + 225, y: sy - 80, vx: 0, vy: 0, life: 0.45, max: 0.6, size: 30 },
      // 8 sparks radiating from the main blast (fixed, deterministic).
      { kind: 'spark', x: sx + 210, y: sy - 95, vx: 90, vy: -70, life: 0.4, max: 0.5, size: 3 },
      { kind: 'spark', x: sx + 210, y: sy - 95, vx: -80, vy: -60, life: 0.4, max: 0.5, size: 3 },
      { kind: 'spark', x: sx + 210, y: sy - 95, vx: 70, vy: 80, life: 0.4, max: 0.5, size: 2 },
      { kind: 'spark', x: sx + 210, y: sy - 95, vx: -60, vy: 90, life: 0.4, max: 0.5, size: 2 },
      { kind: 'spark', x: sx + 210, y: sy - 95, vx: 110, vy: 10, life: 0.35, max: 0.5, size: 2 },
      { kind: 'spark', x: sx + 210, y: sy - 95, vx: -110, vy: -10, life: 0.35, max: 0.5, size: 2 },
      { kind: 'spark', x: sx + 210, y: sy - 95, vx: 10, vy: -110, life: 0.35, max: 0.5, size: 3 },
      { kind: 'spark', x: sx + 210, y: sy - 95, vx: -10, vy: 110, life: 0.35, max: 0.5, size: 3 },
    ];
  } else if (name === 'salvage') {
    const wreck = W.wrecks.find((w) => w.name === 'KESTREL-9');
    wreck.scanned = true;
    wreck.known = '3 fuel cells + crew log';
    setShip(G, wreck.x + 34, wreck.y + 10, 0, 0, Math.PI);
    // Frame the dock cleanly: shift the camera so no planet is clipped at
    // the left edge and no label sits against the log panel.
    G.camera.x = G.ship.x + 70;
    G.camera.y = G.ship.y - 30;
    G.docked = { kind: 'wreck', wreck };
    G.ship.fuel = 48;
    G.ship.hull = 92;
    G.ship.credits = 40;
    G.ship.cargo = 0;
    G.ship.fragments = 0;
    G.ship.totalSalvage = 0;
    setLog(G, [
      'Docked KESTREL-9 — hold SPACE to salvage',
      'Scanned KESTREL-9: 3 fuel cells + crew log',
    ]);
    G.banner = {
      text: 'DISCOVERED: KESTREL-9 — 3 FUEL CELLS + CREW LOG',
      sub: 'Hold SPACE to salvage the wreck',
      until: 9999,
    };
    G.radio = { text: "Mara: 'Kestrel's tanks are still half full. Take them. Fly home.'", until: 9999 };
  } else if (name === 'shop') {
    const s = W.station;
    setShip(G, s.x + 30, s.y, 0, 0, Math.PI);
    G.docked = { kind: 'station' };
    G.shopOpen = true;
    G.ship.fuel = 40;
    G.ship.hull = 76;
    G.ship.credits = 120;
    G.ship.cargo = 0;
    G.ship.fragments = 1;
    G.ship.totalSalvage = 160;
    G.ship.upgrades.tank = 1;
    // Staged log salvaged MERIDIAN — stage it so the (hidden) state stays truthful.
    const meridian = W.wrecks.find((w) => w.name === 'MERIDIAN');
    meridian.scanned = true;
    meridian.salvaged = true;
    setLog(G, [
      'Sold salvage at Harborlight: +160 credits',
      'Salvaged MERIDIAN: +60 salvage, crew log recovered',
      'Scanned MERIDIAN: 60 salvage parts + crew log',
    ]);
    G.radio = { text: "Mara: 'Back in one piece. Spend it well — the outer ring won't wait.'", until: 9999 };
  } else if (name === 'ark') {
    const ark = W.ark;
    setShip(G, ark.x - 260, ark.y + 180, 60, -40, -0.5);
    G.ship.fuel = 58;
    G.ship.hull = 64;
    G.ship.credits = 210;
    G.ship.cargo = 0;
    G.ship.fragments = 3;
    G.ship.totalSalvage = 540;
    W.ark.open = true;
    // Staged log salvaged all three key wrecks — stage them salvaged +
    // scanned so OBJECTIVES (3/12, ARK KEY 3/3) agrees with the log.
    for (const name of ['SABLE', "WIDOW'S WALK", 'HOLLOW SAINT']) {
      const w = W.wrecks.find((r) => r.name === name);
      w.scanned = true;
      w.salvaged = true;
    }
    G.navTarget = { x: ark.x, y: ark.y };
    setLog(G, [
      'Salvaged HOLLOW SAINT: ARK KEY 3/3 — the Ark is open',
      'Salvaged SABLE: ARK KEY 2/3',
      "Salvaged WIDOW'S WALK: ARK KEY 1/3",
    ]);
    G.banner = {
      text: 'ARK KEY 3/3 — DOCKING CLEARANCE GRANTED',
      sub: 'Plot a course to the Ark. The storm is behind you now.',
      until: 9999,
    };
    G.radio = { text: "Mara: 'Three fragments. The Ark is open to you. Go on, MOTH.'", until: 9999 };
    G.thrusting = true;
  }
  // Camera: cover + ark keep the ship centered; salvage + shop frame the scene.
  G.camera.zoom = 1;
  // The ring label in the HUD reads from the ship's real position.
  G.ring = ringOf(G.ship.x, G.ship.y);
  return true;
}

export const SHOT_NAMES = ['cover', 'salvage', 'shop', 'ark'];
