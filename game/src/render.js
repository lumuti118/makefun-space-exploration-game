// Render: draw the Ember system on canvas. One job: make space read as places.
// Starfield parallax, glowing Ember, banded planets, tumbling wrecks, the MOTH tug,
// thrust particles, scan rings, the bending trajectory line. All canvas, no images.
import { CONFIG } from './config.js';
import { planetPos, debrisPos, ringOf } from './world.js';
import { predictTrajectory } from './physics.js';
import { scanRangeOf } from './scan.js';
import { mulberry32 } from './random.js';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let emberSprite = null;

  function makeEmberSprite() {
    const s = document.createElement('canvas');
    s.width = 320;
    s.height = 320;
    const c = s.getContext('2d');
    const g = c.createRadialGradient(160, 160, 10, 160, 160, 160);
    g.addColorStop(0, '#fff6d8');
    g.addColorStop(0.25, '#ffd76a');
    g.addColorStop(0.5, '#ff9a3d');
    g.addColorStop(0.75, 'rgba(255, 80, 30, 0.45)');
    g.addColorStop(1, 'rgba(255, 60, 20, 0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 320, 320);
    return s;
  }

  function worldToScreen(G, x, y) {
    return {
      x: (x - G.camera.x) * G.camera.zoom + G.viewW / 2,
      y: (y - G.camera.y) * G.camera.zoom + G.viewH / 2,
    };
  }

  // Skip a name label when its anchor falls inside a HUD panel rect —
  // the body is still drawn, only the text is dropped. Keeps labels from
  // colliding with the log panel, the decision box or the top-left bars.
  // Also skips labels whose text would be clipped by a screen edge.
  function labelBlocked(G, sx, sy, text) {
    const W = G.viewW;
    const H = G.viewH;
    const inRect = (x0, y0, x1, y1) => sx >= x0 && sx <= x1 && sy >= y0 && sy <= y1;
    if (inRect(W - 312, 78, W - 12, 210)) return true; // discovery log panel
    if (inRect(W / 2 - 170, 10, W / 2 + 170, 50)) return true; // decision box
    if (inRect(12, 12, 242, 52)) return true; // top-left fuel/hull bars
    // v6: the center banner (hud.js — rect W/2±310, H/2-84..H/2-20) is
    // painted by drawHUD AFTER render, so a world label under it ghosts
    // through its 0.65-alpha background — in the salvage shot the EMBER
    // label showed inside the SCANNING banner. Skip labels under a live
    // banner the same way as under the other HUD panels; in live play a
    // banner only lasts a few seconds, so the label just blinks out briefly.
    if (G.banner && G.time < G.banner.until
      && inRect(W / 2 - 310, H / 2 - 84, W / 2 + 310, H / 2 - 20)) return true;
    if (text) {
      const halfW = ctx.measureText(text).width / 2;
      if (sx - halfW < 8 || sx + halfW > W - 8) return true;
      if (sy < 12 || sy > H - 8) return true;
    }
    return false;
  }

  function drawStarfield(G) {
    const t = G.time;
    for (const s of G.world.stars) {
      const par = 1 - s.layer * 0.25;
      const sx = (s.x - G.camera.x * par) % 2600;
      const sy = (s.y - G.camera.y * par) % 2600;
      const x = ((sx + 2600) % 2600) - 1300 + G.viewW / 2;
      const y = ((sy + 2600) % 2600) - 1300 + G.viewH / 2;
      if (x < -4 || x > G.viewW + 4 || y < -4 || y > G.viewH + 4) continue;
      const tw = 0.5 + 0.5 * Math.sin(t * 1.5 + s.tw);
      ctx.globalAlpha = 0.35 + 0.55 * tw * (1 - s.layer * 0.2);
      ctx.fillStyle = s.layer === 2 ? '#cfe4ff' : '#ffffff';
      ctx.fillRect(x, y, s.r, s.r);
    }
    ctx.globalAlpha = 1;
  }

  function drawRings(G) {
    // Radiation storm edge: outer ring boundary.
    const c = worldToScreen(G, 0, 0);
    ctx.save();
    ctx.strokeStyle = 'rgba(150, 80, 255, 0.20)';
    ctx.lineWidth = 26;
    ctx.beginPath();
    ctx.arc(c.x, c.y, CONFIG.outerRing * G.camera.zoom, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(150, 80, 255, 0.10)';
    ctx.lineWidth = 70;
    ctx.beginPath();
    ctx.arc(c.x, c.y, (CONFIG.outerRing + 45) * G.camera.zoom, 0, Math.PI * 2);
    ctx.stroke();
    // Mid ring guide (faint).
    ctx.strokeStyle = 'rgba(120, 180, 255, 0.07)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(c.x, c.y, CONFIG.midRing * G.camera.zoom, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawEmber(G) {
    if (!emberSprite) emberSprite = makeEmberSprite();
    const c = worldToScreen(G, 0, 0);
    const r = CONFIG.starRadius * G.camera.zoom;
    const glow = r * 4.6;
    ctx.drawImage(emberSprite, c.x - glow / 2, c.y - glow / 2, glow, glow);
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath();
    ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff6d8';
    ctx.beginPath();
    ctx.arc(c.x, c.y, r * 0.62, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffb347';
    ctx.font = `bold ${Math.max(11, 13 * G.camera.zoom)}px monospace`;
    ctx.textAlign = 'center';
    if (!labelBlocked(G, c.x, c.y + r + 18, 'EMBER')) ctx.fillText('EMBER', c.x, c.y + r + 18);
  }

  function drawPlanets(G) {
    for (const p of G.world.planets) {
      const pp = planetPos(p, G.time);
      const c = worldToScreen(G, pp.x, pp.y);
      const r = p.radius * G.camera.zoom;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
      ctx.fill();
      // Bands.
      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(c.x, c.y - r * 0.3, r * 0.8, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(c.x, c.y + r * 0.35, r * 0.7, 1.15 * Math.PI, 1.85 * Math.PI);
      ctx.stroke();
      ctx.fillStyle = '#dfe9ff';
      ctx.font = `bold ${Math.max(10, 12 * G.camera.zoom)}px monospace`;
      ctx.textAlign = 'center';
      if (!labelBlocked(G, c.x, c.y + r + 16, p.name)) ctx.fillText(p.name, c.x, c.y + r + 16);
    }
  }

  function drawStation(G) {
    const s = G.world.station;
    const c = worldToScreen(G, s.x, s.y);
    const r = s.radius * G.camera.zoom;
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(G.time * 0.15);
    ctx.strokeStyle = '#7fd4ff';
    ctx.lineWidth = 2;
    ctx.strokeRect(-r, -r * 0.35, r * 2, r * 0.7);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#7fd4ff';
    ctx.beginPath();
    ctx.arc(c.x, c.y, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#bfe9ff';
    ctx.font = `bold ${Math.max(10, 12 * G.camera.zoom)}px monospace`;
    ctx.textAlign = 'center';
    if (!labelBlocked(G, c.x, c.y + r + 16, 'HARBORLIGHT')) ctx.fillText('HARBORLIGHT', c.x, c.y + r + 16);
  }

  function drawWreck(G, w) {
    const c = worldToScreen(G, w.x, w.y);
    const r = w.radius * G.camera.zoom;
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(w.rot + G.time * w.spin);
    ctx.fillStyle = w.salvaged ? '#4a4a52' : '#9a8f7a';
    ctx.beginPath();
    ctx.moveTo(-r, -r * 0.4);
    ctx.lineTo(-r * 0.3, -r * 0.9);
    ctx.lineTo(r * 0.7, -r * 0.5);
    ctx.lineTo(r, r * 0.2);
    ctx.lineTo(r * 0.2, r * 0.8);
    ctx.lineTo(-r * 0.6, r * 0.6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = w.salvaged ? '#333' : '#ff5a3c';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
    // Blinking beacon on unscanned wrecks.
    if (!w.scanned && !w.salvaged) {
      const blink = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(G.time * 3 + w.angle));
      ctx.globalAlpha = blink;
      ctx.fillStyle = '#ffcf3d';
      ctx.beginPath();
      ctx.arc(c.x, c.y - r - 6, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    if (!w.salvaged) {
      ctx.fillStyle = w.scanned ? '#9fd4ff' : '#d8d2c4';
      ctx.font = `${Math.max(10, 11 * G.camera.zoom)}px monospace`;
      ctx.textAlign = 'center';
      if (!labelBlocked(G, c.x, c.y + r + 14, w.name)) ctx.fillText(w.name, c.x, c.y + r + 14);
    }
  }

  function drawArk(G) {
    const a = G.world.ark;
    const c = worldToScreen(G, a.x, a.y);
    const r = a.radius * G.camera.zoom;
    const pulse = 0.6 + 0.4 * Math.sin(G.time * 1.2);
    const glow = ctx.createRadialGradient(c.x, c.y, 4, c.x, c.y, r * 3);
    glow.addColorStop(0, `rgba(180, 230, 255, ${0.55 * pulse})`);
    glow.addColorStop(1, 'rgba(180, 230, 255, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(c.x - r * 3, c.y - r * 3, r * 6, r * 6);
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = a.open ? '#cfeeff' : '#5a7a92';
    ctx.fillRect(-r * 0.7, -r * 0.7, r * 1.4, r * 1.4);
    ctx.strokeStyle = '#e8f6ff';
    ctx.lineWidth = 2;
    ctx.strokeRect(-r * 0.7, -r * 0.7, r * 1.4, r * 1.4);
    ctx.restore();
    ctx.fillStyle = '#cfeeff';
    ctx.font = `bold ${Math.max(11, 13 * G.camera.zoom)}px monospace`;
    ctx.textAlign = 'center';
    const arkLabel = a.open ? 'THE ARK — OPEN' : 'THE ARK — LOCKED';
    if (!labelBlocked(G, c.x, c.y + r + 18, arkLabel)) ctx.fillText(arkLabel, c.x, c.y + r + 18);
  }

  function drawDebris(G) {
    ctx.fillStyle = '#6a6a72';
    for (const d of G.world.debris) {
      const p = debrisPos(d, G.time);
      const c = worldToScreen(G, p.x, p.y);
      if (c.x < -20 || c.x > G.viewW + 20 || c.y < -20 || c.y > G.viewH + 20) continue;
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(d.spin * G.time);
      ctx.fillRect(-d.radius, -d.radius * 0.6, d.radius * 2, d.radius * 1.2);
      ctx.restore();
    }
  }

  function drawTrajectory(G) {
    if (G.state !== 'play' || G.shopOpen) return;
    const pts = predictTrajectory(G.world, G.time, G.ship, CONFIG.trajectorySteps, CONFIG.trajectoryDt);
    if (pts.length < 2) return;
    ctx.save();
    ctx.setLineDash([4, 8]);
    ctx.strokeStyle = 'rgba(140, 220, 255, 0.75)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    pts.forEach((p, i) => {
      const s = worldToScreen(G, p.x, p.y);
      if (i === 0) ctx.moveTo(s.x, s.y);
      else ctx.lineTo(s.x, s.y);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    // Nav target marker.
    if (G.navTarget) {
      const s = worldToScreen(G, G.navTarget.x, G.navTarget.y);
      ctx.strokeStyle = '#ffd76a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(s.x - 14, s.y);
      ctx.lineTo(s.x + 14, s.y);
      ctx.moveTo(s.x, s.y - 14);
      ctx.lineTo(s.x, s.y + 14);
      ctx.stroke();
    }
    // Route line: thick dashed line from the ship straight to the nav target.
    if (G.navTarget) {
      const from = worldToScreen(G, G.ship.x, G.ship.y);
      const to = worldToScreen(G, G.navTarget.x, G.navTarget.y);
      ctx.save();
      ctx.setLineDash([10, 6]);
      ctx.strokeStyle = '#7fd4ff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      G.routeDrawn = true;
      // Slingshot: if the straight route passes through Ember's
      // gravity-assist belt (within 300px of the star), label the
      // closest-approach point on the segment.
      const dx = G.navTarget.x - G.ship.x;
      const dy = G.navTarget.y - G.ship.y;
      const len2 = dx * dx + dy * dy;
      if (len2 > 0) {
        const t = Math.max(0, Math.min(1, (-(G.ship.x * dx + G.ship.y * dy)) / len2));
        const cx = G.ship.x + dx * t;
        const cy = G.ship.y + dy * t;
        if (Math.hypot(cx, cy) < 300) {
          const s = worldToScreen(G, cx, cy);
          ctx.fillStyle = '#ffd76a';
          ctx.font = 'bold 11px monospace';
          ctx.textAlign = 'center';
          if (!labelBlocked(G, s.x, s.y - 8, 'SLINGSHOT')) ctx.fillText('SLINGSHOT', s.x, s.y - 8);
        }
      }
    }
    ctx.restore();
  }

  function drawNextArrow(G) {
  G.nextArrow = null;
  if (G.state !== 'play' || G.shopOpen || !G.objectives) {
    return;
  }

  const name = G.objectives.next;
  let target;
  if (name === 'THE ARK') {
    target = G.world.ark;
  } else {
    target = G.world.wrecks.find((wreck) => wreck.name === name);
    if (!target || target.salvaged) {
      return;
    }
  }

  const dx = target.x - G.ship.x;
  const dy = target.y - G.ship.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 60) {
    return;
  }

  const angle = Math.atan2(dy, dx);
  const roundedDist = Math.round(dist);
  G.nextArrow = { name, dist: roundedDist, angle };

  const S = worldToScreen(G, G.ship.x, G.ship.y);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const chevronX = S.x + cos * 52;
  const chevronY = S.y + sin * 52;

  ctx.save();
  ctx.translate(chevronX, chevronY);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(7, 0);
  ctx.lineTo(-7, -8);
  ctx.lineTo(-7, 8);
  ctx.closePath();
  ctx.fillStyle = '#ffd76a';
  ctx.fill();
  ctx.strokeStyle = '#6b4f16';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();

  let textX = Math.max(90, Math.min(G.viewW - 90, S.x + cos * 78));
  let textY = Math.max(24, Math.min(G.viewH - 12, S.y + sin * 78));
  ctx.save();
  ctx.font = 'bold 12px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd76a';
  // Banner dodge: the center banner (hud.js — rect W/2±310, H/2-84..H/2-20)
  // is drawn UNDER this label (drawNextArrow runs after drawHUD), so a label
  // landing on it sits on top of the banner text — in the Ark shot the gold
  // NEXT label fell exactly on the banner sub-line. If the label box really
  // overlaps the live banner, drop it just below the banner's bottom edge:
  // still gold, still next to the chevron, now readable. Fires only on a
  // real overlap, so every other shot is untouched.
  if (G.banner && G.time < G.banner.until) {
    const labelText = `NEXT: ${name} ${roundedDist}m`;
    const halfW = ctx.measureText(labelText).width / 2;
    const bx0 = G.viewW / 2 - 310;
    const bx1 = G.viewW / 2 + 310;
    const by0 = G.viewH / 2 - 84;
    const by1 = G.viewH / 2 - 20;
    const overlaps = textX + halfW + 4 > bx0 && textX - halfW - 4 < bx1
      && textY + 12 > by0 && textY - 12 < by1;
    if (overlaps) {
      textY = Math.min(G.viewH - 12, by1 + 14);
    }
  }
  ctx.fillText(`NEXT: ${name} ${roundedDist}m`, textX, textY);
  ctx.restore();
}

function drawShip(G) {
    const ship = G.ship;
    const c = worldToScreen(G, ship.x, ship.y);
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(ship.angle);
    // Fighter silhouette: sharp nose, swept-back wings, nose cannon.
    ctx.fillStyle = '#e8e4d8';
    ctx.beginPath();
    ctx.moveTo(17, 0);
    ctx.lineTo(-10, -11);
    ctx.lineTo(-5, 0);
    ctx.lineTo(-10, 11);
    ctx.closePath();
    ctx.fill();
    // Nose cannon.
    ctx.fillStyle = '#ff9a3d';
    ctx.fillRect(10, -1.5, 7, 3);
    // Cockpit glint.
    ctx.fillStyle = '#7fd4ff';
    ctx.beginPath();
    ctx.arc(5, 0, 2.5, 0, Math.PI * 2);
    ctx.fill();
    // Thrust flame.
    if (G.thrusting) {
      ctx.fillStyle = '#ffcf3d';
      ctx.beginPath();
      ctx.moveTo(-10, -4);
      ctx.lineTo(-22 - Math.random() * 8, 0);
      ctx.lineTo(-10, 4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    // Exhaust trail: 3 fading orange particles behind the ship each frame
    // while thrusting. Deterministic: seeded RNG on G, never Math.random.
    if (G.thrusting) {
      if (!G.exhaustRng) G.exhaustRng = mulberry32(CONFIG.seed + 777);
      const rng = G.exhaustRng;
      const bx = Math.cos(ship.angle);
      const by = Math.sin(ship.angle);
      const px = -by;
      const py = bx;
      for (let i = 0; i < 3; i++) {
        if (G.particles.length > 380) break;
        const off = (rng() - 0.5) * 8;
        G.particles.push({
          kind: 'thrust',
          x: ship.x - bx * 14 + px * off,
          y: ship.y - by * 14 + py * off,
          vx: -bx * 60 + (rng() - 0.5) * 30,
          vy: -by * 60 + (rng() - 0.5) * 30,
          life: 0.35,
          max: 0.35,
          size: 2 + rng() * 2,
        });
      }
    }
  }

  function drawCombat(G) {
    // Enemy drones: red angular darts with a glow.
    let near = 0;
    for (const d of G.drones || []) {
      const c = worldToScreen(G, d.x, d.y);
      if (c.x < -30 || c.x > G.viewW + 30 || c.y < -30 || c.y > G.viewH + 30) continue;
      ctx.save();
      ctx.translate(c.x, c.y);
      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 26);
      glow.addColorStop(0, 'rgba(255, 60, 60, 0.5)');
      glow.addColorStop(1, 'rgba(255, 60, 60, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(-26, -26, 52, 52);
      ctx.rotate(d.angle);
      ctx.fillStyle = '#ff4d4d';
      ctx.beginPath();
      ctx.moveTo(13, 0);
      ctx.lineTo(-9, -8);
      ctx.lineTo(-5, 0);
      ctx.lineTo(-9, 8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffd2d2';
      ctx.beginPath();
      ctx.arc(2, 0, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      // Close drone (<420px from the ship): red glow ring + REAPER label
      // so the threat reads at a glance instead of hiding in the starfield.
      if (Math.hypot(d.x - G.ship.x, d.y - G.ship.y) < 420) {
        near++;
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 90, 60, 0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(c.x, c.y, 20 * G.camera.zoom, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#ff5a3c';
        ctx.font = '9px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('REAPER', c.x, c.y - 24 * G.camera.zoom);
        ctx.restore();
      }
    }
    G.reaperNear = near;
    // Player bolts: cyan streaks along their velocity.
    ctx.save();
    ctx.strokeStyle = '#7df3ff';
    ctx.lineWidth = 2.5;
    for (const b of G.bolts || []) {
      const c = worldToScreen(G, b.x, b.y);
      const m = Math.hypot(b.vx, b.vy) || 1;
      const tx = (b.vx / m) * 12;
      const ty = (b.vy / m) * 12;
      ctx.beginPath();
      ctx.moveTo(c.x - tx, c.y - ty);
      ctx.lineTo(c.x, c.y);
      ctx.stroke();
    }
    // Enemy bolts: red orbs.
    ctx.fillStyle = '#ff5a3c';
    for (const b of G.eBolts || []) {
      const c = worldToScreen(G, b.x, b.y);
      ctx.beginPath();
      ctx.arc(c.x, c.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawParticles(G) {
    for (const p of G.particles) {
      const c = worldToScreen(G, p.x, p.y);
      const a = Math.max(0, p.life / p.max);
      if (p.kind === 'boom') {
        // Expanding ring + fading orange core (explosion). Big booms
        // draw a thick ring so the blast reads at a glance.
        const r = p.size * (1 - a * 0.6);
        ctx.strokeStyle = `rgba(255, 200, 80, ${a})`;
        ctx.lineWidth = Math.max(3, p.size / 8);
        ctx.beginPath();
        ctx.arc(c.x, c.y, Math.max(1, r), 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = `rgba(255, 140, 40, ${a * 0.8})`;
        ctx.beginPath();
        ctx.arc(c.x, c.y, Math.max(1, p.size * 0.45 * a), 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'ping') {
        ctx.strokeStyle = `rgba(120, 220, 255, ${a})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(c.x, c.y, p.size * (1 - a * 0.4) * G.camera.zoom, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === 'spark') {
        ctx.fillStyle = `rgba(255, 220, 120, ${a})`;
        ctx.fillRect(c.x - p.size / 2, c.y - p.size / 2, p.size, p.size);
      } else {
        ctx.fillStyle = `rgba(255, ${140 + Math.floor(80 * a)}, 60, ${a})`;
        ctx.beginPath();
        ctx.arc(c.x, c.y, p.size * a, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawScanProgress(G) {
    if (!G.scan) return;
    const w = G.scan.wreck;
    const c = worldToScreen(G, w.x, w.y);
    const r = (w.radius + 14) * G.camera.zoom;
    ctx.save();
    // Expanding pulse ring: radius grows with progress across the full scan
    // range, alpha fading as the scan completes.
    const pulseR = G.scan.progress * scanRangeOf(G.ship) * G.camera.zoom;
    ctx.strokeStyle = `rgba(159, 212, 255, ${(0.75 * (1 - G.scan.progress)).toFixed(3)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(c.x, c.y, Math.max(1, pulseR), 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(120, 220, 255, 0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(c.x, c.y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * G.scan.progress);
    ctx.stroke();
    ctx.fillStyle = '#bfe9ff';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('SCANNING…', c.x, c.y - r - 8);
    ctx.restore();
  }

  function drawSalvageProgress(G) {
    if (!G.salvage) return;
    const w = G.salvage.wreck;
    const c = worldToScreen(G, w.x, w.y);
    const r = (w.radius + 14) * G.camera.zoom;
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 200, 60, 0.95)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(c.x, c.y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * G.salvage.progress);
    ctx.stroke();
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('SALVAGING…', c.x, c.y - r - 8);
    ctx.restore();
  }

  function render(G) {
    // Per-frame render flags: set fresh every frame by the draw calls below.
    G.routeDrawn = false;
    const shakeX = G.shake > 0 ? (Math.random() - 0.5) * G.shake : 0;
    const shakeY = G.shake > 0 ? (Math.random() - 0.5) * G.shake : 0;
    ctx.save();
    ctx.translate(shakeX, shakeY);
    // Deep space background.
    const bg = ctx.createLinearGradient(0, 0, 0, G.viewH);
    bg.addColorStop(0, '#05070f');
    bg.addColorStop(0.6, '#0a0d1d');
    bg.addColorStop(1, '#120a24');
    ctx.fillStyle = bg;
    ctx.fillRect(-20, -20, G.viewW + 40, G.viewH + 40);
    drawStarfield(G);
    drawRings(G);
    drawEmber(G);
    drawPlanets(G);
    drawStation(G);
    for (const w of G.world.wrecks) drawWreck(G, w);
    drawArk(G);
    drawDebris(G);
    drawTrajectory(G);
    drawShip(G);
    drawCombat(G);
    drawParticles(G);
    drawScanProgress(G);
    drawSalvageProgress(G);
    ctx.restore();
  }

  // drawNextArrow is exposed (not called inside render): main.js calls it
  // AFTER drawHUD, so the chevron + NEXT label sit on top of the banner and
  // HUD panels instead of being painted over by them.
  return { render, worldToScreen, drawNextArrow };
}
