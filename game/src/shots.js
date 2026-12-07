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
  // v5 streak: staged per scene below, honest against the scene's log —
  // the streak counts the consecutive scan/salvage successes the log shows,
  // and the gain is the resources those salvages banked (fuel cells x18,
  // parts 1:1). Default is a cold start (no streak yet).
  G.streak = 0;
  G.streakGain = 0;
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
      'Salvaged KESTREL-9: +54 fuel',
      'Scanned KESTREL-9: 3 fuel cells',
      'Scanned TUMBLEWEED: 3 fuel cells',
    ]);
    // Streak x3, +54: scanned KESTREL-9 (x1), salvaged it (x2, +54 fuel
    // from 3 cells x 18), scanned TUMBLEWEED (x3) — no break since.
    G.streak = 3;
    G.streakGain = 54;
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
    // v6: the scan of KESTREL-9 is IN PROGRESS — the wreck stays unscanned
    // (scanned=false, no known contents yet), so nothing in the scene may
    // claim the scan already finished. Staging the ring on another wreck is
    // not possible here: the nearest unscanned wreck, TUMBLEWEED, sits 364px
    // from the docked ship, outside the 230px scan range (scan caps at
    // range + radius = 252px), so the running scan IS the KESTREL-9 scan.
    // Scanning while docked at a wreck is legal in real play: updateScan
    // only blocks docked-at-station.
    G.scan = { wreck, progress: 0.45 };
    G.scanPulse = 0.45;
    setShip(G, wreck.x + 34, wreck.y + 10, 0, 0, Math.PI);
    // Frame the dock cleanly: shift the camera so no planet is clipped at
    // the left edge and no label sits against the log panel — and, in v6,
    // down 100px so the scan ring (pulse 0.45 x 230 = 104px) and its
    // SCANNING… label clear the center banner (bottom edge y=220):
    // wreck lands at screen y=330, pulse top at 226, label at 286.
    G.camera.x = G.ship.x + 70;
    G.camera.y = G.ship.y - 100;
    G.docked = { kind: 'wreck', wreck };
    G.ship.fuel = 48;
    G.ship.hull = 92;
    G.ship.credits = 40;
    G.ship.cargo = 0;
    G.ship.fragments = 0;
    G.ship.totalSalvage = 0;
    setLog(G, [
      'Docked KESTREL-9 — scanning…',
      'Departed Harborlight',
    ]);
    // Streak x0, +0: the KESTREL-9 scan is still running — no completed
    // scan/salvage success yet, so there is no streak to show.
    G.streak = 0;
    G.streakGain = 0;
    G.banner = {
      text: 'SCANNING: KESTREL-9',
      sub: 'The scanner is reading the wreck',
      until: 9999,
    };
    G.radio = { text: "Mara: 'Easy, MOTH. Let the scanner finish before you touch anything.'", until: 9999 };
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
      'Sold salvage: +160 credits',
      'Salvaged MERIDIAN: +60 salvage',
      'Scanned MERIDIAN: 60 salvage parts',
    ]);
    // Streak x2, +60: scanned MERIDIAN (x1), salvaged it (x2, +60 parts).
    // Selling the cargo at the dock does not break or add to the streak.
    G.streak = 2;
    G.streakGain = 60;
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
      'Salvaged HOLLOW SAINT: ARK KEY 3/3',
      'Salvaged SABLE: ARK KEY 2/3',
      "Salvaged WIDOW'S WALK: ARK KEY 1/3",
    ]);
    // Streak x3, +198: three key-wreck salvages in a row — SABLE +36 fuel
    // (2 cells x 18), WIDOW'S WALK +72 (4 cells), HOLLOW SAINT +90
    // (5 cells). No damage taken since, so the streak stands.
    G.streak = 3;
    G.streakGain = 198;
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
