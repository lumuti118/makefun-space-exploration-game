// GRAVEYARD ORBIT — tuning constants. One job: every number the game balances on.
// Fuel and time make a route a decision; the map rewards going further.
export const CONFIG = {
  seed: 1337,
  // Ship
  thrustAccel: 95, // px/s^2 at level 0
  thrustFuelPerSec: 2.4,
  maxSpeed: 280,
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
  debrisDamage: 12,
  debrisKnock: 140,
  radiationDrainPerSec: 2.0,
  collisionDamage: 25,
  // Rescue
  rescueFuel: 40,
  rescueCargoKept: 0.5,
  // Shop: 7 upgrades. name, desc, base price, max level, effect per level.
  upgrades: [
    { id: 'tank', name: 'TANK', desc: '+40 max fuel', price: 60, max: 3 },
    { id: 'thrusters', name: 'THRUSTERS', desc: '+25% thrust', price: 50, max: 3 },
    { id: 'scanRange', name: 'SCANNER RANGE', desc: '+50% scan range', price: 45, max: 3 },
    { id: 'scanSpeed', name: 'SCANNER SPEED', desc: '+40% scan speed', price: 40, max: 3 },
    { id: 'hull', name: 'HULL PLATING', desc: '+30 max hull', price: 55, max: 3 },
    { id: 'cargo', name: 'CARGO RACKS', desc: '+50% cargo', price: 35, max: 3 },
    { id: 'autopilot', name: 'AUTOPILOT', desc: 'Press F: auto-fly to target', price: 70, max: 1 },
  ],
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
