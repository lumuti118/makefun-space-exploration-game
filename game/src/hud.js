// HUD: everything drawn on canvas so screenshots stay dense and readable.
// Fuel + hull bars, the CAN YOU MAKE IT HOME decision box, mission clock, score,
// discovery log panel, Mara radio line, banners, shop overlay, title/win/stranded.
import { CONFIG } from './config.js';
import { fmtClock } from './random.js';
import { fuelToGoHome, canMakeItHome, fuelMaxOf, hullMaxOf, cargoMaxOf, upgradePrice, scoreOf, scoreBreakdown } from './salvage.js';
import { crewLogText } from './radio.js';

function bar(ctx, x, y, w, h, frac, fill, label, text) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x + 1, y + 1, Math.max(0, (w - 2) * Math.min(1, Math.max(0, frac))), h - 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 5, y + h - 4);
  ctx.textAlign = 'right';
  ctx.fillText(text, x + w - 5, y + h - 4);
}

// Objectives: what the run has banked, and the nearest unscanned wreck.
// THE ARK once all 3 key fragments are held.
// Exported: the screenshot path in main.js needs objectives BEFORE the first
// render (drawNextArrow reads them), and drawHUD only sets them after.
export function objectivesOf(G) {
  const wrecks = G.world.wrecks;
  const wrecksSalvaged = wrecks.filter((w) => w.salvaged).length;
  const fragments = G.ship.fragments;
  let next = 'THE ARK';
  if (fragments < CONFIG.arkFragmentsNeeded) {
    let best = null;
    let bestD = Infinity;
    for (const w of wrecks) {
      if (w.scanned || w.salvaged) continue;
      const d = Math.hypot(w.x - G.ship.x, w.y - G.ship.y);
      if (d < bestD) { bestD = d; best = w; }
    }
    if (!best) {
      for (const w of wrecks) {
        if (w.salvaged) continue;
        const d = Math.hypot(w.x - G.ship.x, w.y - G.ship.y);
        if (d < bestD) { bestD = d; best = w; }
      }
    }
    if (best) next = best.name;
  }
  return { wrecksSalvaged, fragments, next };
}

// Name the nav target from the nearest named body (wreck / station / Ark).
function navTargetName(G) {
  const t = G.navTarget;
  let best = 'WAYPOINT';
  let bestD = 90;
  for (const w of G.world.wrecks) {
    const d = Math.hypot(t.x - w.x, t.y - w.y);
    if (d < bestD) { bestD = d; best = w.name; }
  }
  const ds = Math.hypot(t.x - G.world.station.x, t.y - G.world.station.y);
  if (ds < bestD) { bestD = ds; best = 'HARBORLIGHT'; }
  const da = Math.hypot(t.x - G.world.ark.x, t.y - G.world.ark.y);
  if (da < bestD) { best = 'THE ARK'; }
  return best;
}

// Route fuel preview — calibrated from measured autopilot burns. The
// autopilot accelerates to cruise min(200, d*0.5) px/s and brakes to a stop;
// each px/s of delta-v costs thrustFuelPerSec / thrustAccel fuel
// (2.4 / 150 = 0.016). Measured: 660px to TUMBLEWEED cost 6–7 fuel in v3,
// 8 in v4 — the +1 covers mid-course corrections. Gravity assist is free,
// so this is a "~" estimate, not a promise.
function routeFuelEstimate(G) {
  const d = Math.hypot(G.navTarget.x - G.ship.x, G.navTarget.y - G.ship.y);
  const cruise = Math.min(200, d * 0.5);
  return Math.max(1, Math.ceil((CONFIG.thrustFuelPerSec / CONFIG.thrustAccel) * 2 * cruise) + 1);
}

function routePreviewOf(G) {
  return { name: navTargetName(G), fuel: routeFuelEstimate(G) };
}

export function drawHUD(G, ctx) {
  const ship = G.ship;
  const W = G.viewW;
  const H = G.viewH;
  ctx.save();
  ctx.textBaseline = 'alphabetic';

  // Objectives + route data: fresh every HUD frame (also feeds
  // window.__game.objectives / .routePreview for the play-test).
  G.objectives = objectivesOf(G);
  G.routePreview = G.navTarget ? routePreviewOf(G) : null;

  // Shop open: draw ONLY the shop on an opaque backdrop — the background
  // HUD stays hidden so nothing bleeds through or collides with the panel.
  if (G.shopOpen) {
    drawShop(G, ctx);
    ctx.restore();
    return;
  }

  // Top-left: fuel + hull + credits + cargo.
  bar(ctx, 12, 12, 230, 18, ship.fuel / fuelMaxOf(ship), ship.fuel < 25 ? '#ff5a3c' : '#ffb347', 'FUEL', `${Math.ceil(ship.fuel)} / ${fuelMaxOf(ship)}`);
  bar(ctx, 12, 34, 230, 18, ship.hull / hullMaxOf(ship), ship.hull < 30 ? '#ff5a3c' : '#7fd4a8', 'HULL', `${Math.ceil(ship.hull)} / ${hullMaxOf(ship)}`);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`CREDITS ${ship.credits}`, 14, 70);
  ctx.fillText(`CARGO ${Math.floor(ship.cargo)} / ${cargoMaxOf(ship)}`, 14, 88);
  ctx.fillStyle = '#ffd76a';
  ctx.fillText(`ARK KEY ${ship.fragments} / ${CONFIG.arkFragmentsNeeded}`, 14, 106);

  // Top-center: the decision box. Live fuel-vs-home math.
  const home = canMakeItHome(G);
  const need = fuelToGoHome(G);
  const boxW = 340;
  const boxX = W / 2 - boxW / 2;
  ctx.fillStyle = home >= 0 ? 'rgba(20, 60, 30, 0.72)' : 'rgba(90, 15, 10, 0.8)';
  ctx.fillRect(boxX, 10, boxW, 40);
  ctx.strokeStyle = home >= 0 ? '#7fd4a8' : '#ff5a3c';
  ctx.lineWidth = 2;
  ctx.strokeRect(boxX + 1, 11, boxW - 2, 38);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('CAN YOU MAKE IT HOME?', W / 2, 27);
  ctx.fillStyle = home >= 0 ? '#9fe8b8' : '#ff9a8a';
  ctx.font = 'bold 13px monospace';
  ctx.fillText(
    home >= 0 ? `YES — ${Math.floor(home)} FUEL LEFT` : `NO — NEED ${Math.abs(Math.floor(home))} MORE FUEL`,
    W / 2, 44,
  );

  // Top-right: mission clock + score + kills + ring.
  G.arkWindow = Math.max(0, CONFIG.timeBonusWindowSec - G.time);
  const streak = G.streak || 0;
  const streakGain = G.streakGain || 0;
  G.streakShown = streak >= 2;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px monospace';
  ctx.textAlign = 'right';
  ctx.fillText(`ARK WINDOW ${fmtClock(G.arkWindow)}`, W - 14, 26);
  ctx.fillText(`SCORE ${scoreOf(G)} · KILLS ${ship.kills || 0}`, W - 14, G.streakShown ? 40 : 44);
  if (G.streakShown) {
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 13px monospace';
    ctx.fillText(`STREAK x${streak} · +${streakGain}`, W - 14, 56);
  }
  ctx.fillStyle = '#9fb4c9';
  ctx.font = '12px monospace';
  ctx.fillText(`RING: ${G.ring.toUpperCase()}`, W - 14, G.streakShown ? 72 : 62);

  // Route fuel preview: what the plotted route costs, under the decision box.
  if (G.navTarget && G.routePreview) {
    ctx.fillStyle = '#7fd4ff';
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`ROUTE → ${G.routePreview.name}: ~${G.routePreview.fuel} FUEL`, W / 2, 66);
  }

  // Hostiles inbound: red count under the decision box, only when drones live.
  // Drops a line when the route preview occupies y=66.
  if ((G.drones || []).length > 0) {
    ctx.fillStyle = '#ff5a3c';
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`HOSTILES ${G.drones.length}`, W / 2, G.navTarget ? 84 : 66);
  }

  // Right: discovery log panel.
  const logW = 300;
  const logX = W - logW - 12;
  const logY = 78;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(logX, logY, logW, 132);
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.strokeRect(logX + 0.5, logY + 0.5, logW, 132);
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 12px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('DISCOVERY LOG', logX + 8, logY + 16);
  ctx.font = '11px monospace';
  ctx.fillStyle = '#dfe9ff';
  G.log.slice(0, 6).forEach((e, i) => {
    ctx.fillText(`${fmtClock(e.t)} — ${e.text}`, logX + 8, logY + 34 + i * 16, logW - 16);
  });

  // Bottom: Mara radio line.
  if (G.radio && G.time < G.radio.until) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    const rw = Math.min(W - 24, 760);
    ctx.fillRect(W / 2 - rw / 2, H - 58, rw, 26);
    ctx.fillStyle = '#bfe9ff';
    ctx.font = '12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(G.radio.text, W / 2, H - 40, rw - 16);
  }

  // Bottom-left: objectives block, above the controls hint.
  // Narrow (240px) so it never touches the centered radio line (starts x=260).
  const obj = G.objectives;
  const obX = 12;
  const obW = 240;
  const obH = 76;
  const obY = H - 28 - obH;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(obX, obY, obW, obH);
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.strokeRect(obX + 0.5, obY + 0.5, obW, obH);
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 12px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('OBJECTIVES', obX + 8, obY + 16);
  ctx.fillStyle = '#dfe9ff';
  ctx.font = '11px monospace';
  ctx.fillText(`WRECKS ${obj.wrecksSalvaged} / ${G.world.wrecks.length} SALVAGED`, obX + 8, obY + 34);
  ctx.fillText(`ARK KEY ${obj.fragments} / ${CONFIG.arkFragmentsNeeded}`, obX + 8, obY + 50);
  ctx.fillText(`NEXT: ${obj.next}`, obX + 8, obY + 66);

  // Bottom-left: controls hint.
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.font = '11px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('WASD thrust · CLICK plot route · E scan · SPACE fire / salvage · X dock · F autopilot · P pause · M mute', 12, H - 12);

  // Context prompt: what to do right here.
  if (G.prompt) {
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(G.prompt, W / 2, H - 78);
  }

  // Center banner (discovery lands).
  if (G.banner && G.time < G.banner.until) {
    const a = Math.min(1, (G.banner.until - G.time) / 0.6);
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    const bw = 620;
    ctx.fillRect(W / 2 - bw / 2, H / 2 - 84, bw, 64);
    ctx.strokeStyle = '#ffd76a';
    ctx.lineWidth = 2;
    ctx.strokeRect(W / 2 - bw / 2 + 1, H / 2 - 83, bw - 2, 62);
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(G.banner.text, W / 2, H / 2 - 58);
    if (G.banner.sub) {
      ctx.fillStyle = '#ffffff';
      ctx.font = '13px monospace';
      ctx.fillText(G.banner.sub, W / 2, H / 2 - 36);
    }
    ctx.globalAlpha = 1;
  }

  // Crew log card (after salvaging a log).
  if (G.crewCard && G.time < G.crewCard.until) {
    const text = crewLogText(G.crewCard.wreck);
    if (text) {
      ctx.fillStyle = 'rgba(10, 16, 30, 0.85)';
      const cw = 640;
      ctx.fillRect(W / 2 - cw / 2, H - 150, cw, 56);
      ctx.strokeStyle = '#9fd4ff';
      ctx.strokeRect(W / 2 - cw / 2 + 1, H - 149, cw - 2, 54);
      ctx.fillStyle = '#9fd4ff';
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`CREW LOG — ${G.crewCard.wreck}`, W / 2, H - 128);
      ctx.fillStyle = '#ffffff';
      ctx.font = '12px monospace';
      ctx.fillText(text, W / 2, H - 108, cw - 24);
    }
  }

  if (G.shopOpen) drawShop(G, ctx);
  ctx.restore();
}

function drawShop(G, ctx) {
  const W = G.viewW;
  const H = G.viewH;
  const ship = G.ship;
  // Opaque backdrop: nothing behind the shop may show through.
  ctx.fillStyle = 'rgb(2, 6, 16)';
  ctx.fillRect(0, 0, W, H);
  const w = 1120;
  const h = 470;
  G.shopW = w;
  G.shopH = h;
  const x = W / 2 - w / 2;
  const y = H / 2 - h / 2;
  ctx.fillStyle = '#0b1526';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#7fd4ff';
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  ctx.fillStyle = '#7fd4ff';
  ctx.font = 'bold 22px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('HARBORLIGHT OUTFITTERS', W / 2, y + 36);
  ctx.fillStyle = '#ffffff';
  ctx.font = '13px monospace';
  ctx.fillText(`CREDITS ${ship.credits}    FUEL ${Math.ceil(ship.fuel)} / ${fuelMaxOf(ship)}    HULL ${Math.ceil(ship.hull)} / ${hullMaxOf(ship)}`, W / 2, y + 60);
  // v6: the streak readout lives inside the shop too — drawHUD returns
  // early while the shop is open, so the top-right STREAK line never
  // renders there. Same gold style, one small line under the stats; the
  // hint + headers + rows below shift down to make room for it.
  G.streakShown = (G.streak || 0) >= 2;
  if (G.streakShown) {
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 13px monospace';
    ctx.fillText(`STREAK x${G.streak} · +${G.streakGain || 0}`, W / 2, y + 78);
  }
  ctx.fillStyle = '#9fd4ff';
  ctx.font = '12px monospace';
  ctx.fillText('Press 1-8 to buy · FUEL 1cr each: press B to buy 20 · X to undock', W / 2, y + 96);

  // Column headers share the y + 112 baseline; content starts at y + 130.
  // Left column: MOTH LOADOUT (x + 16, width 180).
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 12px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('MOTH LOADOUT', x + 16, y + 112);
  const owned = CONFIG.upgrades.filter((u) => (ship.upgrades[u.id] || 0) >= 1);
  ctx.font = '12px monospace';
  if (owned.length === 0) {
    ctx.fillStyle = '#9fb4c9';
    ctx.fillText('STOCK LOADOUT', x + 16, y + 130);
  } else {
    owned.forEach((u, i) => {
      const level = ship.upgrades[u.id] || 0;
      const pips = '●'.repeat(level) + '○'.repeat(u.max - level);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`${u.name} ${pips}`, x + 16, y + 130 + i * 20);
    });
  }
  // Divider: left column | center column.
  ctx.strokeStyle = 'rgba(255,255,255,0.15)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + 204, y + 108);
  ctx.lineTo(x + 204, y + h - 40);
  ctx.stroke();

  // Center column: the 8 upgrade rows (x + 212, width 540).
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 12px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('UPGRADES', x + 212, y + 112);
  CONFIG.upgrades.forEach((u, i) => {
    const rowY = y + 130 + i * 38;
    const level = ship.upgrades[u.id] || 0;
    const price = upgradePrice(ship, u);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.0)';
    ctx.fillRect(x + 212, rowY, 540, 38);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}. ${u.name}`, x + 226, rowY + 15);
    ctx.fillStyle = '#9fb4c9';
    ctx.font = '12px monospace';
    ctx.fillText(u.desc, x + 226, rowY + 30);
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'right';
    const pips = '●'.repeat(level) + '○'.repeat(u.max - level);
    ctx.fillText(pips, x + 212 + 540 - 104, rowY + 15);
    ctx.fillStyle = price === null ? '#5a7a92' : ship.credits >= price ? '#7fd4a8' : '#ff8a7a';
    ctx.fillText(price === null ? 'MAXED' : `${price} cr`, x + 212 + 540 - 14, rowY + 15);
    ctx.fillStyle = '#9fb4c9';
    ctx.font = '11px monospace';
    ctx.fillText(price === null ? '' : `next: ${price} cr`, x + 212 + 540 - 14, rowY + 30);
  });
  // Divider: center column | right column.
  ctx.strokeStyle = 'rgba(255,255,255,0.15)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + 760, y + 108);
  ctx.lineTo(x + 760, y + h - 40);
  ctx.stroke();

  // Right column: MARA SAYS (x + 768, width 336) — one squeezed line.
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 12px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('MARA SAYS', x + 768, y + 112);
  ctx.fillStyle = '#bfe9ff';
  ctx.font = '10px monospace';
  const quote = G.radio ? G.radio.text : "Mara: 'Spend it well.'";
  ctx.fillText(quote, x + 768, y + 130, 320);

  ctx.fillStyle = '#9fb4c9';
  ctx.font = '12px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('Sell cargo first if you need credits — docking at Harborlight sells automatically.', W / 2, y + h - 16);
}

export function drawTitle(G, ctx) {
  const W = G.viewW;
  const H = G.viewH;
  ctx.fillStyle = 'rgba(2, 6, 16, 0.72)';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 54px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('GRAVEYARD ORBIT', W / 2, H / 2 - 120);
  ctx.fillStyle = '#7fd4ff';
  ctx.font = 'bold 18px monospace';
  ctx.fillText('SLINGSHOT SALVAGE — 1 TANK · 12 WRECKS · 44 DEBRIS · 1 ARK', W / 2, H / 2 - 88);
  ctx.fillStyle = '#ffffff';
  ctx.font = '15px monospace';
  ctx.fillText('The First Fleet died around the dying star Ember a century ago.', W / 2, H / 2 - 48);
  ctx.fillText('You are the tug MOTH, out of Harborlight. Slingshot around Ember,', W / 2, H / 2 - 26);
  ctx.fillText('scan the wrecks, salvage what they hold — and reach the Ark.', W / 2, H / 2 - 4);
  ctx.fillStyle = '#9fd4ff';
  ctx.font = '13px monospace';
  ctx.fillText('WASD / arrows thrust · CLICK plot a route · E scan (hold) · SPACE fire your cannon (hold) / salvage', W / 2, H / 2 + 34);
  ctx.fillText('X dock at Harborlight · F autopilot · P pause · M mute · R restart', W / 2, H / 2 + 56);
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 16px monospace';
  const blink = 0.5 + 0.5 * Math.sin(G.time * 3);
  ctx.globalAlpha = 0.6 + 0.4 * blink;
  ctx.fillText('CLICK OR PRESS ENTER TO FLY', W / 2, H / 2 + 100);
  ctx.globalAlpha = 1;
}

export function drawEnd(G, ctx, kind) {
  const W = G.viewW;
  const H = G.viewH;
  ctx.fillStyle = 'rgba(2, 6, 16, 0.8)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  if (kind === 'win') {
    const bd = scoreBreakdown(G);
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 44px monospace';
    ctx.fillText('THE ARK IS YOURS', W / 2, H / 2 - 60);
    ctx.fillStyle = '#ffffff';
    ctx.font = '16px monospace';
    ctx.fillText('The seed vault of the First Fleet opens. Harborlight will live another century.', W / 2, H / 2 - 20);
    ctx.fillText(`MISSION TIME ${fmtClock(G.time)}`, W / 2, H / 2 + 12);
    ctx.fillStyle = '#9fe8b8';
    ctx.font = '15px monospace';
    ctx.fillText(`SALVAGE ${bd.salvage}   ·   KILLS ${G.ship.kills || 0} ×25 = ${bd.kills}`, W / 2, H / 2 + 38);
    ctx.fillText(`ARK KEYS ${G.ship.fragments} ×500 = ${bd.fragments}   ·   TIME BONUS +${bd.base + bd.timeBonus}`, W / 2, H / 2 + 62);
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 18px monospace';
    ctx.fillText(`TOTAL SCORE ${bd.total}`, W / 2, H / 2 + 90);
  } else {
    ctx.fillStyle = '#ff8a7a';
    ctx.font = 'bold 44px monospace';
    ctx.fillText('STRANDED', W / 2, H / 2 - 60);
    ctx.fillStyle = '#ffffff';
    ctx.font = '16px monospace';
    ctx.fillText('Out of fuel, out in the dark. The rescue tug brings you home —', W / 2, H / 2 - 20);
    ctx.fillText('and keeps half your salvage for the trouble.', W / 2, H / 2 + 4);
    ctx.fillText(`SCORE ${scoreOf(G)}`, W / 2, H / 2 + 36);
  }
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 15px monospace';
  ctx.fillText('PRESS ENTER OR R TO FLY AGAIN', W / 2, H / 2 + 80);
}
