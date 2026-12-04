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

function setLog(G, entries) {
  G.log = [];
  entries.forEach((text, i) => {
    G.log.unshift({ t: 60 + i * 47, text });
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
      'Scanned TUMBLEWEED: 3 fuel cells + 30 salvage parts',
      'Salvaged KESTREL-9: +54 fuel, crew log recovered',
      'Scanned KESTREL-9: 3 fuel cells + crew log',
    ]);
    G.radio = { text: "Mara: 'Slingshot looks clean, MOTH. Ember will do the rest — save your fuel.'", until: 9999 };
    // A wreck ahead with its beacon on, and a nav target beyond it.
    const wreck = W.wrecks.find((w) => w.name === 'TUMBLEWEED');
    G.navTarget = { x: wreck.x, y: wreck.y };
    G.thrusting = true;
  } else if (name === 'salvage') {
    const wreck = W.wrecks.find((w) => w.name === 'KESTREL-9');
    wreck.scanned = true;
    wreck.known = '3 fuel cells + crew log';
    setShip(G, wreck.x + 34, wreck.y + 10, 0, 0, Math.PI);
    G.docked = { kind: 'wreck', wreck };
    G.ship.fuel = 48;
    G.ship.hull = 92;
    G.ship.credits = 40;
    G.ship.cargo = 0;
    G.ship.fragments = 0;
    G.ship.totalSalvage = 0;
    setLog(G, [
      'Scanned KESTREL-9: 3 fuel cells + crew log',
      'Docked KESTREL-9 — hold SPACE to salvage',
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
