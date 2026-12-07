// GRAVEYARD ORBIT — main loop and state machine. One job: run the game.
// States: title → play → (shop overlay) → win / stranded → restart.
// Wires input, physics, scan, salvage, radio, audio, render and HUD together.
import { CONFIG } from './config.js';
import { buildWorld, ringOf } from './world.js';
import { stepShip, addLog, gravityAt } from './physics.js';
import { updateScan, nearestWreckInRange } from './scan.js';
import {
  updateSalvage, dockableWreck, nearStation, sellCargo, buyFuel, buyUpgrade,
  fuelMaxOf, hullMaxOf, canReachArk, scoreOf,
} from './salvage.js';
import { radioFor, crewLogText } from './radio.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { createRenderer } from './render.js';
import { drawHUD, drawTitle, drawEnd, objectivesOf } from './hud.js';
import { applyShot } from './shots.js';
import { initCombat, stepCombat, spawnWave } from './combat.js';
import { mulberry32 } from './random.js';

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number(params.get('seed'));
const SEED = Number.isFinite(seedParam) && seedParam > 0 ? seedParam : CONFIG.seed;

function newShip(G) {
  // Start parked beside Harborlight, drifting slowly along its orbit so the
  // ship feels alive instead of falling straight at Ember.
  const a = G.world.station.angle;
  const tx = -Math.sin(a);
  const ty = Math.cos(a);
  return {
    x: G.world.station.x + 40,
    y: G.world.station.y + 20,
    vx: tx * 25, vy: ty * 25,
    angle: -Math.PI / 2,
    fuel: CONFIG.fuelMax,
    fuelMax: CONFIG.fuelMax,
    hull: CONFIG.hullMax,
    hullMax: CONFIG.hullMax,
    cargo: 0,
    credits: 0,
    fragments: 0,
    kills: 0,
    totalSalvage: 0,
    upgrades: { tank: 0, thrusters: 0, scanRange: 0, scanSpeed: 0, hull: 0, cargo: 0, autopilot: 0, guns: 0 },
  };
}

function createGame(canvas) {
  const G = {
    viewW: shotName ? CONFIG.shotW : CONFIG.viewW,
    viewH: shotName ? CONFIG.shotH : CONFIG.viewH,
    state: 'title',
    time: 0,
    world: buildWorld(SEED),
    ship: null,
    camera: { x: 0, y: 0, zoom: 1 },
    log: [],
    particles: [],
    shake: 0,
    thrust: null,
    thrusting: false,
    scanKey: false,
    salvageKey: false,
    docked: null,
    shopOpen: false,
    navTarget: null,
    autopilot: false,
    banner: null,
    radio: null,
    crewCard: null,
    prompt: null,
    ring: 'inner',
    flags: {},
    rescued: false,
    // v4 HUD/render state (fresh every frame by drawHUD / render / updateScan).
    // v5 streak: display-only counter, incremented on scan/salvage success,
    // reset when the hull takes damage (see update()).
    streak: 0,
    streakGain: 0,
    objectives: null,
    routePreview: null,
    routeDrawn: false,
    reaperNear: 0,
    scanPulse: 0,
    exhaustRng: mulberry32(SEED ^ 0x51ab),
    audio: createAudio(),
  };
  initCombat(G);
  G.ship = newShip(G);
  G.camera.x = G.ship.x;
  G.camera.y = G.ship.y;
  return G;
}

const canvas = document.getElementById('game');
const G = createGame(canvas);
canvas.width = G.viewW;
canvas.height = G.viewH;
const ctx = canvas.getContext('2d');
const renderer = createRenderer(canvas);
const input = createInput(canvas, G);
G.audio.muted = false;

function setRadio(G, text, seconds = 7) {
  G.radio = { text, until: G.time + seconds };
}

function setBanner(G, text, sub, seconds = 4) {
  G.banner = { text, sub: sub || null, until: G.time + seconds };
}

function startGame() {
  if (G.state !== 'title') return;
  G.state = 'play';
  G.time = 0;
  G.ship = newShip(G);
  G.world = buildWorld(SEED);
  initCombat(G);
  G.log = [];
  G.particles = [];
  G.flags = {};
  G.rescued = false;
  G.objectives = null;
  G.routePreview = null;
  G.routeDrawn = false;
  G.reaperNear = 0;
  G.scanPulse = 0;
  G.streak = 0;
  G.streakGain = 0;
  addLog(G, 'Departed Harborlight — 12 wrecks, 1 Ark, 1 tank of fuel');
  setRadio(G, radioFor('start'), 8);
}

function restart() {
  if (G.state === 'stranded' && G.rescued) {
    // Rescue already brought the MOTH home; just fly again.
    G.state = 'play';
    G.rescued = false;
    return;
  }
  G.state = 'title';
  G.time = 0;
  G.ship = newShip(G);
  G.world = buildWorld(SEED);
  initCombat(G);
  G.log = [];
  G.particles = [];
  G.docked = null;
  G.shopOpen = false;
  G.navTarget = null;
  G.autopilot = false;
  G.banner = null;
  G.crewCard = null;
  G.flags = {};
  G.rescued = false;
  G.objectives = null;
  G.routePreview = null;
  G.routeDrawn = false;
  G.reaperNear = 0;
  G.scanPulse = 0;
  G.streak = 0;
  G.streakGain = 0;
  startGame();
}

function rescue(G) {
  const ship = G.ship;
  const lostCargo = Math.floor(ship.cargo / 2);
  ship.cargo -= lostCargo;
  ship.credits = Math.floor(ship.credits / 2);
  ship.fuel = CONFIG.rescueFuel;
  ship.hull = hullMaxOf(ship);
  ship.x = G.world.station.x + 40;
  ship.y = G.world.station.y + 20;
  ship.vx = 0;
  ship.vy = 0;
  ship.angle = -Math.PI / 2;
  G.docked = null;
  G.shopOpen = false;
  G.navTarget = null;
  G.autopilot = false;
  G.rescued = true;
  G.state = 'stranded';
  addLog(G, `Rescue tug recovered MOTH — lost ${lostCargo} salvage`);
  setRadio(G, radioFor('stranded'), 8);
}

function tryDock() {
  if (G.state !== 'play') return;
  if (G.docked) {
    G.docked = null;
    G.shopOpen = false;
    G.salvage = null;
    return;
  }
  if (nearStation(G)) {
    G.docked = { kind: 'station' };
    G.autopilot = false; // docking disengages autopilot
    const sold = sellCargo(G);
    if (sold > 0) setBanner(G, `SOLD SALVAGE — +${sold} CREDITS`, 'Harborlight pays on the barrelhead', 3);
    G.shopOpen = true;
    G.audio?.chime();
    return;
  }
  const wreck = dockableWreck(G);
  if (wreck) {
    G.docked = { kind: 'wreck', wreck };
    G.autopilot = false; // docking disengages autopilot
    setBanner(G, `DOCKED — ${wreck.name}`, wreck.scanned ? 'Hold SPACE to salvage' : 'Hold E to scan first', 3);
  }
}

function toggleAutopilot() {
  if (G.state !== 'play') return;
  if (!G.ship.upgrades.autopilot) {
    setRadio(G, "Mara: 'No autopilot installed, MOTH. Buy it at Harborlight.'", 5);
    return;
  }
  G.autopilot = !G.autopilot;
  if (G.autopilot && !G.navTarget) {
    setRadio(G, "Mara: 'Autopilot on. Click a destination to fly there.'", 4);
  }
}

// Acceleration controller with gravity feedforward: thrust only when the
// velocity error is worth correcting, so the autopilot coasts instead of
// burning fuel on every frame. Never thrusts while docked or shopping.
function autopilotThrust(G) {
  if (!G.autopilot || !G.navTarget) return null;
  if (G.docked || G.shopOpen) return null;
  const ship = G.ship;
  const dx = G.navTarget.x - ship.x;
  const dy = G.navTarget.y - ship.y;
  const d = Math.hypot(dx, dy);
  if (d < 30) {
    // Arrived: brake to a stop, then disengage.
    const sp = Math.hypot(ship.vx, ship.vy);
    if (sp < 8) {
      G.autopilot = false;
      G.navTarget = null;
      return null;
    }
    return { x: -ship.vx / sp, y: -ship.vy / sp };
  }
  const desiredSpeed = Math.min(200, d * 0.5);
  let ux = dx / d;
  let uy = dy / d;
  // Star-avoidance: Ember sits at 0,0. If it is within 300px and the
  // desired heading points at it, steer tangentially and orbit the star
  // until the direct path is clear again. (Measured in test-play: the
  // 260px trigger let the ship dip to 122px from the star — 300px buys
  // a wider margin over the 80px hit radius.)
  const ds = Math.hypot(ship.x, ship.y);
  if (ds < 300 && ds > 0.01) {
    const toStarX = -ship.x / ds;
    const toStarY = -ship.y / ds;
    if (ux * toStarX + uy * toStarY > 0.3) {
      const tx = -ship.y / ds;
      const ty = ship.x / ds;
      const side = (tx * ux + ty * uy) >= 0 ? 1 : -1;
      ux = tx * side;
      uy = ty * side;
    }
  }
  const g = gravityAt(G.world, G.time, ship.x, ship.y);
  const ax = ((ux * desiredSpeed) - ship.vx) / 0.6 - g.ax;
  const ay = ((uy * desiredSpeed) - ship.vy) / 0.6 - g.ay;
  const m = Math.hypot(ax, ay);
  if (m < 12) return null; // close to the desired velocity: coast, save fuel
  return { x: ax / m, y: ay / m };
}

function update(G, dt) {
  if (G.state !== 'play') return;
  G.time += dt;
  G.ring = ringOf(G.ship.x, G.ship.y);

  // Input → thrust (manual beats autopilot).
  const manual = input.thrustVector();
  G.thrust = manual || autopilotThrust(G);
  G.scanKey = input.scanHeld();
  G.salvageKey = input.salvageHeld();

  const events = stepShip(G, dt);
  for (const ev of events) {
    if (ev === 'stranded') rescue(G);
    if (ev === 'hull-zero') {
      addLog(G, 'HULL BREACH — MOTH is coming apart');
      G.streak = 0;
      G.streakGain = 0;
      rescue(G);
    }
    if (ev === 'debris-hit') {
      G.streak = 0;
      G.streakGain = 0;
      G.audio?.thud();
      if (!G.flags.debris) {
        G.flags.debris = true;
        setRadio(G, radioFor('debris'), 6);
      }
    }
    if (ev === 'star-hit' || ev === 'planet-hit') {
      G.streak = 0;
      G.streakGain = 0;
      G.audio?.thud();
    }
  }
  if (G.state !== 'play') return;

  // Combat: waves, drones, bolts, player cannon (SPACE in free flight).
  const combatEvents = stepCombat(G, dt);
  for (const ev of combatEvents) {
    if (ev.type === 'wave') {
      setBanner(G, `HOSTILE WAVE — ${ev.count} REAPERS INBOUND`, null, 3);
      if (!G.flags.firstWave) {
        G.flags.firstWave = true;
        setRadio(G, radioFor('firstWave'), 7);
      }
    }
    if (ev.type === 'kill') {
      G.audio?.explosion();
      if (!G.flags.firstKill) {
        G.flags.firstKill = true;
        setRadio(G, radioFor('firstKill'), 6);
        setBanner(G, 'REAPER DOWN', '+8 salvage, +5 credits', 3);
      }
    }
    if (ev.type === 'hull-hit') {
      G.streak = 0;
      G.streakGain = 0;
      G.audio?.thud();
    }
  }

  // Thrust audio.
  if (G.thrusting) G.audio?.startThrust();
  else G.audio?.stopThrust();

  // Scan + salvage.
  const discovery = updateScan(G, dt);
  if (discovery) {
    G.streak += 1;
    if (!G.flags.firstScan) {
      G.flags.firstScan = true;
      setRadio(G, radioFor('firstScan'), 6);
    }
    setBanner(G, `SCANNED: ${discovery.wreck.name}`, discovery.summary, 4);
  }
  const before = { fuel: G.ship.fuel, parts: G.ship.totalSalvage, credits: G.ship.credits };
  const salvaged = updateSalvage(G, dt);
  if (salvaged) {
    G.streak += 1;
    G.streakGain += Math.max(0, Math.round(G.ship.fuel - before.fuel))
      + (G.ship.totalSalvage - before.parts)
      + Math.max(0, G.ship.credits - before.credits);
    G.audio?.chime();
    setBanner(G, salvaged.text, null, 5);
    if (!G.flags.firstSalvage) {
      G.flags.firstSalvage = true;
      setRadio(G, radioFor('firstSalvage'), 6);
    }
    if (salvaged.wreck.log) {
      G.crewCard = { wreck: salvaged.wreck.name, until: G.time + 9 };
    }
    if (salvaged.wreck.key) {
      setRadio(G, G.ship.fragments >= CONFIG.arkFragmentsNeeded ? radioFor('arkReady') : radioFor('fragment'), 7);
    }
  }
  if (G.pendingLog) {
    const text = crewLogText(G.pendingLog);
    if (text) G.crewCard = { wreck: G.pendingLog, until: G.time + 9 };
    G.pendingLog = null;
  }

  // Ark arrival.
  const ark = G.world.ark;
  const dArk = Math.hypot(G.ship.x - ark.x, G.ship.y - ark.y);
  if (dArk < ark.radius + 50) {
    if (canReachArk(G)) {
      G.state = 'win';
      G.audio?.chime();
      setRadio(G, radioFor('win'), 8);
    } else if (!G.flags.arkLocked) {
      G.flags.arkLocked = true;
      const need = [];
      if (G.ship.fragments < CONFIG.arkFragmentsNeeded) need.push(`${CONFIG.arkFragmentsNeeded - G.ship.fragments} more Ark Key fragment(s)`);
      if (G.ship.upgrades.tank < 1) need.push('a Tank upgrade');
      if (G.ship.upgrades.scanRange < 1) need.push('a Scanner Range upgrade');
      setBanner(G, 'THE ARK IS LOCKED', `You need: ${need.join(', ')}`, 6);
    }
  }

  // Radio triggers: low fuel, cannot make it home, outer ring.
  if (G.ship.fuel < 25 && !G.flags.lowFuel) {
    G.flags.lowFuel = true;
    setRadio(G, radioFor('lowFuel'), 7);
    G.audio?.alarm();
  }
  const home = G.ship.fuel - (Math.hypot(G.ship.x - G.world.station.x, G.ship.y - G.world.station.y) * CONFIG.fuelPerPixelHome + CONFIG.fuelHomeMargin);
  if (home < 0 && !G.flags.cantHome) {
    G.flags.cantHome = true;
    setRadio(G, radioFor('cantMakeItHome'), 7);
    G.audio?.alarm();
  }
  if (home >= 0) G.flags.cantHome = false;
  if (G.ring === 'outer' && !G.flags.outer) {
    G.flags.outer = true;
    setRadio(G, radioFor('outerRing'), 7);
  }

  // Context prompt.
  G.prompt = null;
  if (!G.docked) {
    if (nearStation(G)) G.prompt = 'Press X to dock at Harborlight';
    else {
      const wreck = dockableWreck(G);
      if (wreck) G.prompt = wreck.scanned ? 'Hold SPACE to salvage' : 'Hold E to scan — then SPACE to salvage';
      else if (nearestWreckInRange(G)) G.prompt = 'Hold E to scan the wreck';
    }
  } else if (G.docked.kind === 'wreck') {
    G.prompt = 'Hold SPACE to salvage · X to undock';
  } else if (G.docked.kind === 'station') {
    G.prompt = 'Shop open — press 1-8 to buy, B for fuel, X to undock';
  }

  // Particles.
  for (let i = G.particles.length - 1; i >= 0; i--) {
    const p = G.particles[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.life <= 0) G.particles.splice(i, 1);
  }
  if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 30);

  // Camera follows the ship.
  const cam = G.camera;
  cam.x += (G.ship.x - cam.x) * Math.min(1, dt * 4);
  cam.y += (G.ship.y - cam.y) * Math.min(1, dt * 4);
}

function frame(t) {
  const dt = Math.min(1 / 30, (t - (frame.last || t)) / 1000 || 0.016);
  frame.last = t;
  update(G, dt);
  renderer.render(G);
  if (G.state === 'play' || G.shopOpen) drawHUD(G, ctx);
  // Next-target arrow last: on top of the banner + HUD, never under them.
  renderer.drawNextArrow(G);
  if (G.state === 'title') drawTitle(G, ctx);
  if (G.state === 'win') drawEnd(G, ctx, 'win');
  if (G.state === 'stranded') drawEnd(G, ctx, 'stranded');
  if (G.state === 'title') {
    // Title screen shows the system behind it; drift the camera slowly.
    G.camera.x = G.world.station.x + Math.cos(G.time * 0.02) * 120;
    G.camera.y = G.world.station.y + Math.sin(G.time * 0.02) * 120;
    G.time += dt;
  }
  requestAnimationFrame(frame);
}

// Actions the input layer calls.
G.startGame = startGame;
G.restart = restart;
G.togglePause = () => {
  if (G.state === 'play') {
    G.state = 'paused';
    G.audio?.stopThrust();
    G.pausedBanner = true;
  } else if (G.state === 'paused') {
    G.state = 'play';
  }
};
G.toggleMute = () => {
  G.audio?.setMuted(!G.audio.muted);
};
G.tryDock = tryDock;
G.toggleAutopilot = toggleAutopilot;
G.closeOverlays = () => {
  if (G.shopOpen) {
    G.shopOpen = false;
    G.docked = null;
  }
};
G.setNavTarget = (sx, sy) => {
  G.navTarget = {
    x: G.camera.x + (sx - G.viewW / 2) / G.camera.zoom,
    y: G.camera.y + (sy - G.viewH / 2) / G.camera.zoom,
  };
};
G.buyUpgradeKey = (i) => {
  const def = CONFIG.upgrades[i];
  if (!def || !G.shopOpen) return;
  if (buyUpgrade(G, def.id)) G.audio?.chime();
};
G.buyFuelKey = () => {
  if (!G.shopOpen) return;
  const bought = buyFuel(G, 20);
  if (bought > 0) G.audio?.chime();
};

// Pause overlay text is drawn here (state 'paused' keeps the last frame + veil).
const _render = renderer.render;
renderer.render = (g) => {
  _render(g);
  if (g.state === 'paused') {
    ctx.fillStyle = 'rgba(2, 6, 16, 0.6)';
    ctx.fillRect(0, 0, g.viewW, g.viewH);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 32px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED — press P to resume', g.viewW / 2, g.viewH / 2);
  }
};

// Test + debug hooks (read-only inspection for the scripted play-test).
window.__game = G;
window.__debug = {
  state: () => G.state,
  setFuel: (v) => { G.ship.fuel = v; },
  setHull: (v) => { G.ship.hull = v; },
  giveCredits: (v) => { G.ship.credits += v; },
  spawnWave: () => spawnWave(G),
  drones: () => G.drones.length,
  kills: () => G.ship.kills,
  giveFragments: (n) => {
    G.ship.fragments = n;
    if (n >= CONFIG.arkFragmentsNeeded) G.world.ark.open = true;
  },
  teleport: (x, y) => {
    G.ship.x = x; G.ship.y = y; G.ship.vx = 0; G.ship.vy = 0;
    G.camera.x = x; G.camera.y = y;
    G.docked = null; G.shopOpen = false; G.salvage = null; G.scan = null;
  },
  dockAt: (name) => {
    const w = G.world.wrecks.find((r) => r.name === name);
    if (!w) return false;
    G.ship.x = w.x + 34; G.ship.y = w.y + 10; G.ship.vx = 0; G.ship.vy = 0;
    G.camera.x = G.ship.x; G.camera.y = G.ship.y;
    G.docked = { kind: 'wreck', wreck: w };
    return true;
  },
  dockStation: () => {
    const s = G.world.station;
    G.docked = null; G.shopOpen = false; G.salvage = null; G.scan = null;
    G.ship.x = s.x + 30; G.ship.y = s.y; G.ship.vx = 0; G.ship.vy = 0;
    G.camera.x = G.ship.x; G.camera.y = G.ship.y;
    tryDock();
    return true;
  },
  snapshot: () => ({
    state: G.state,
    time: Math.round(G.time),
    fuel: Math.round(G.ship.fuel),
    hull: Math.round(G.ship.hull),
    credits: G.ship.credits,
    cargo: Math.round(G.ship.cargo),
    fragments: G.ship.fragments,
    kills: G.ship.kills,
    drones: G.drones.length,
    score: scoreOf(G),
    docked: G.docked ? G.docked.kind : null,
    shopOpen: G.shopOpen,
    // v4 HUD/render state, for the play-test to read without scraping canvas.
    objectives: G.objectives ? { ...G.objectives } : null,
    routePreview: G.routePreview ? { ...G.routePreview } : null,
    routeDrawn: G.routeDrawn,
    reaperNear: G.reaperNear,
    scanPulse: Math.round((G.scanPulse || 0) * 100) / 100,
    // v6: the live scan itself (staged in shot mode, set by updateScan in
    // play), so the play-test can assert which wreck is being scanned.
    scan: G.scan ? { wreck: G.scan.wreck.name, progress: Math.round(G.scan.progress * 100) / 100 } : null,
    // v5 fields: streak (set by update), arkWindow + streakShown (set by
    // drawHUD, or by drawShop while the shop is open), shopW (set by
    // drawShop), nextArrow (set by render).
    streak: G.streak,
    streakGain: G.streakGain,
    streakShown: !!G.streakShown,
    arkWindow: G.arkWindow,
    shopW: G.shopW,
    nextArrow: G.nextArrow ? { ...G.nextArrow } : null,
    log: G.log.slice(0, 3).map((e) => e.text),
    upgrades: { ...G.ship.upgrades },
  }),
};

// Screenshot mode: stage one fixed scene, render it once, signal readiness.
if (shotName) {
  applyShot(G, shotName);
  // REVISE (v5, from measured screenshots): the renderer runs BEFORE drawHUD
  // here, so G.objectives was still null and drawNextArrow bailed — the NEXT
  // arrow never appeared in any screenshot. Compute objectives first; drawHUD
  // recomputes the same values right after.
  G.objectives = objectivesOf(G);
  renderer.render(G);
  drawHUD(G, ctx);
  // Arrow after the HUD: in the ark shot the banner used to paint over the
  // "NEXT: THE ARK ..." label, ghosting both lines.
  renderer.drawNextArrow(G);
  window.__shotReady = true;
} else {
  requestAnimationFrame(frame);
}
