// World generation for the Ember system. One job: build the map from the seed.
// Ember (dying star) at 0,0. 5 planets. Harborlight station. 12 wrecks in 3 rings.
// 3 wrecks hold Ark Key fragments. The Ark waits in the dark outside.
import { CONFIG } from './config.js';
import { mulberry32, range } from './random.js';

const PLANETS = [
  { name: 'VESK', orbit: 330, radius: 26, color: '#c98a4b', gm: 135000, speed: 0.020, phase: 0.4 },
  { name: 'TALLOW', orbit: 470, radius: 20, color: '#d8cfa8', gm: 105000, speed: -0.014, phase: 2.1 },
  { name: 'BRINE', orbit: 640, radius: 30, color: '#4b8ac9', gm: 165000, speed: 0.011, phase: 4.0 },
  { name: 'OSSA', orbit: 830, radius: 22, color: '#8a6bc9', gm: 120000, speed: -0.009, phase: 1.2 },
  { name: 'PYRE', orbit: 1120, radius: 34, color: '#c94b4b', gm: 195000, speed: 0.007, phase: 5.3 },
];

// name, ring, angle, orbit radius, fuel cells, parts value, crew log?, ark fragment?
const WRECKS = [
  { name: 'KESTREL-9', ring: 'inner', angle: 0.9, orbit: 300, fuel: 3, parts: 0, log: true, key: false },
  { name: 'VAGABOND', ring: 'inner', angle: 2.6, orbit: 380, fuel: 0, parts: 40, log: true, key: false },
  { name: 'IRON CHOIR', ring: 'inner', angle: 4.1, orbit: 290, fuel: 2, parts: 25, log: false, key: false },
  { name: 'MERIDIAN', ring: 'inner', angle: 5.5, orbit: 430, fuel: 0, parts: 60, log: true, key: false },
  { name: 'TUMBLEWEED', ring: 'mid', angle: 0.3, orbit: 600, fuel: 3, parts: 30, log: false, key: false },
  { name: 'GHOST LIGHT', ring: 'mid', angle: 1.7, orbit: 720, fuel: 0, parts: 80, log: true, key: false },
  { name: 'SABLE', ring: 'mid', angle: 3.0, orbit: 560, fuel: 2, parts: 0, log: false, key: true },
  { name: 'CARRION CROWN', ring: 'mid', angle: 4.4, orbit: 800, fuel: 0, parts: 100, log: true, key: false },
  { name: "WIDOW'S WALK", ring: 'mid', angle: 5.8, orbit: 660, fuel: 4, parts: 0, log: false, key: true },
  { name: 'LAST PSALM', ring: 'outer', angle: 1.1, orbit: 1150, fuel: 0, parts: 120, log: true, key: false },
  { name: 'HOLLOW SAINT', ring: 'outer', angle: 3.4, orbit: 1300, fuel: 5, parts: 0, log: false, key: true },
  { name: 'DREADNOUGHT', ring: 'outer', angle: 5.0, orbit: 1050, fuel: 3, parts: 150, log: false, key: false },
];

export const CREW_LOGS = {
  'KESTREL-9': '“If you\'re reading this, the Kestrel\'s tanks are still half full. Take them. Fly home.” — Capt. Ilya Rook',
  VAGABOND: '“We came for the Ark and found only weather. Rich pickings drift outward, past the debris field.” — Eng. S. Odu',
  'IRON CHOIR': '“The choir sang when the hull gave way. Don\'t trust the quiet ones.” — Choirmaster Vell',
  MERIDIAN: '“Meridian ran the outer lanes for a decade. The Saint knows the way. Follow its light.” — Nav. P. Anand',
  'GHOST LIGHT': '“It wasn\'t a wreck when we found it. It was waiting.” — Lt. M. Ferreira',
  'CARRION CROWN': '“Crown\'s hold is full of parts nobody will ever claim. Claim them.” — Bosun K. Ade',
  'LAST PSALM': '“We saw the Ark once, through the storm. It was singing. It still is.” — Rev. D. Marsh',
};

export function buildWorld(seed) {
  const rng = mulberry32(seed);
  const star = { x: 0, y: 0, radius: CONFIG.starRadius, name: 'EMBER' };
  const planets = PLANETS.map((p) => ({ ...p }));
  const station = {
    name: 'HARBORLIGHT',
    orbit: CONFIG.stationOrbit,
    angle: 1.9,
    radius: 24,
    x: 0,
    y: 0,
  };
  station.x = Math.cos(station.angle) * station.orbit;
  station.y = Math.sin(station.angle) * station.orbit;
  const wrecks = WRECKS.map((w) => {
    const jitter = range(rng, -24, 24);
    const x = Math.cos(w.angle) * (w.orbit + jitter);
    const y = Math.sin(w.angle) * (w.orbit + jitter);
    return {
      ...w,
      x, y,
      radius: 22,
      spin: range(rng, -0.15, 0.15),
      rot: range(rng, 0, Math.PI * 2),
      scanned: false,
      salvaged: false,
      known: null, // scan result, filled on scan
    };
  });
  const ark = {
    name: 'THE ARK', x: Math.cos(5.6) * 1420, y: Math.sin(5.6) * 1420, radius: 34, open: false,
  };
  // Mid-ring rotating debris (hazard). Angle advances with mission time.
  const debris = [];
  for (let i = 0; i < 34; i++) {
    debris.push({
      angle: rng() * Math.PI * 2,
      orbit: range(rng, 560, 940),
      radius: range(rng, 4, 9),
      speed: range(rng, 0.05, 0.12) * (rng() < 0.5 ? 1 : -1),
      spin: range(rng, -1, 1),
    });
  }
  // Outer-ring debris (new in v3): the outer lanes were radiation-only.
  for (let i = 0; i < 10; i++) {
    debris.push({
      angle: rng() * Math.PI * 2,
      orbit: range(rng, 1050, 1480),
      radius: range(rng, 4, 9),
      speed: range(rng, 0.05, 0.12) * (rng() < 0.5 ? 1 : -1),
      spin: range(rng, -1, 1),
    });
  }
  // Starfield: 3 parallax layers, fixed by seed.
  const stars = [];
  for (let layer = 0; layer < 3; layer++) {
    for (let i = 0; i < 130; i++) {
      stars.push({
        x: range(rng, -2200, 2200),
        y: range(rng, -2200, 2200),
        r: range(rng, 0.5, 1.6 + layer * 0.5),
        layer,
        tw: range(rng, 0, Math.PI * 2),
      });
    }
  }
  return { star, planets, station, wrecks, ark, debris, stars, rng };
}

export function planetPos(p, time) {
  const a = p.phase + p.speed * time;
  return { x: Math.cos(a) * p.orbit, y: Math.sin(a) * p.orbit };
}

export function debrisPos(d, time) {
  const a = d.angle + d.speed * time;
  return { x: Math.cos(a) * d.orbit, y: Math.sin(a) * d.orbit };
}

export function ringOf(x, y) {
  const d = Math.hypot(x, y);
  if (d < CONFIG.midRing) return 'inner';
  if (d < CONFIG.outerRing) return 'mid';
  return 'outer';
}
