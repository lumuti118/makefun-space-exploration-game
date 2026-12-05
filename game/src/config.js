// GRAVEYARD ORBIT — tuning constants. One job: every number the game balances on.
// Fuel and time make a route a decision; the map rewards going further.
export const CONFIG = {
  seed: 1337,
  // Ship
  thrustAccel: 150, // px/s^2 at level 0 — fighter-responsive, dogfight feel
  thrustFuelPerSec: 2.4,
  maxSpeed: 320,
  shipRadius: 10,
  fuelMax: 100,
  hullMax: 100,
  cargoMax: 100,
  // Fuel-to-return estimate: fuel per pixel of distance home + safety margin.
  fuelPerPixelHome: 0.05,
  fuelHomeMargin: 10,
  // Gravity: acceleration = gm / max(dist^2, softening)
  starGM: 1200000,
  starRadius: 70,
  starSoftening: 20000,
  planetGM: 150000,
  planetSoftening: 2500,
  // Rings (distance from Ember)
  innerRing: 520,
  midRing: 980,
  outerRing: 1600,
  stationOrbit: 240,
  // Scanner
  scanRange: 230,
  scanSeconds: 2.5,
  // Salvage
  salvageSeconds: 2.0,
  dockRadius: 46,
  dockMaxSpeed: 30,
  fuelCellValue: 18, // fuel per cell
  fuelCellCreditOverflow: 4, // credits when tank is full
  // Hazards
  debrisDamage: 10, // was 12: same lesson as drone-knock — 140 knock + 12 dmg
  debrisKnock: 80, // was 140: two hits launched the ship out of the system
  radiationDrainPerSec: 2.0,
  collisionDamage: 25,
  // Rescue
  rescueFuel: 40,
  rescueCargoKept: 0.5,
  // Shop: 8 upgrades. name, desc, base price, max level, effect per level.
  upgrades: [
    { id: 'tank', name: 'TANK', desc: '+40 max fuel', price: 60, max: 3 },
    { id: 'thrusters', name: 'THRUSTERS', desc: '+25% thrust', price: 50, max: 3 },
    { id: 'scanRange', name: 'SCANNER RANGE', desc: '+50% scan range', price: 45, max: 3 },
    { id: 'scanSpeed', name: 'SCANNER SPEED', desc: '+40% scan speed', price: 40, max: 3 },
    { id: 'hull', name: 'HULL PLATING', desc: '+30 max hull', price: 55, max: 3 },
    { id: 'cargo', name: 'CARGO RACKS', desc: '+50% cargo', price: 35, max: 3 },
    { id: 'autopilot', name: 'AUTOPILOT', desc: 'Press F: auto-fly to target', price: 70, max: 1 },
    { id: 'guns', name: 'GUNS', desc: '+1 damage, +15% fire rate', price: 55, max: 3 },
  ],
  // Combat (REAPER drones): every combat number lives here, never hardcoded.
  combat: {
    firstWaveAt: 35, // seconds: first hostile wave — one salvage cycle first
    waveInterval: 24, // seconds between waves — breathing room
    waveSize: { inner: 2, mid: 3, outer: 4 },
    waveCap: 6, // max live drones
    spawnDistMin: 520,
    spawnDistMax: 680,
    droneSpeed: { inner: 120, mid: 135, outer: 150 },
    droneHp: { inner: 2, mid: 2, outer: 3 },
    droneRadius: 12,
    droneTurn: 2.4, // rad/s max turn rate
    droneFireRange: 340,
    droneFireInterval: 2.6,
    enemyBoltSpeed: 260,
    enemyBoltDamage: 5, // was 6: a passive ship vs 2 drones lasts ~10s, not ~8s
    enemyBoltLife: 2.5,
    droneCollideDamage: 8, // was 10: ramming is softer; knock stays 60
    droneCollideKnock: 60, // was 140: two simultaneous hits launched the ship
    // out of the fight at 320 px/s, faster than any drone could chase.
    gunRange: 420,
    gunFireInterval: 0.25,
    gunBoltSpeed: 540,
    gunBoltLife: 1.2,
    killScrap: 8,
    killBounty: 5,
    killScore: 25,
  },
  arkFragmentsNeeded: 3,
  // Win: time bonus on top of salvage value.
  winBaseScore: 1000,
  timeBonusMax: 900,
  timeBonusWindowSec: 1800,
  // Rendering
  viewW: 1280,
  viewH: 720,
  shotW: 1280,
  shotH: 480,
  trajectorySteps: 200,
  trajectoryDt: 0.12,
};
