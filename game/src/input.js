// Input: keyboard + mouse, desktop only. One job: turn keys and pointer into intent.
// WASD/arrows thrust. Mouse click sets a nav target; hold mouse thrusts toward cursor.
// E scan (hold), SPACE salvage (hold), X dock, F autopilot, P pause, M mute, R restart.
export function createInput(canvas, G) {
  const input = {
    keys: new Set(),
    mouse: { x: 0, y: 0, down: false, downAt: 0, downX: 0, downY: 0 },
  };

  function key(e) {
    return e.key.toLowerCase();
  }

  window.addEventListener('keydown', (e) => {
    const k = key(e);
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    if (e.repeat) return;
    input.keys.add(k);
    G.audio?.resume();
    if (k === 'p') G.togglePause?.();
    if (k === 'm') G.toggleMute?.();
    if (k === 'r') G.restart?.();
    if (k === 'x') G.tryDock?.();
    if (k === 'f') G.toggleAutopilot?.();
    if (k === 'escape') G.closeOverlays?.();
    // Number keys buy upgrades in the shop (1-8); B buys 20 fuel.
    if (G.shopOpen && ['1', '2', '3', '4', '5', '6', '7', '8'].includes(k)) {
      G.buyUpgradeKey?.(Number(k) - 1);
    }
    if (G.shopOpen && k === 'b') G.buyFuelKey?.();
    if (k === 'enter' && G.state === 'title') G.startGame?.();
    if (k === 'enter' && (G.state === 'win' || G.state === 'stranded')) G.restart?.();
  });
  window.addEventListener('keyup', (e) => {
    input.keys.delete(key(e));
  });
  window.addEventListener('blur', () => input.keys.clear());

  function canvasPos(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * canvas.width,
      y: ((e.clientY - r.top) / r.height) * canvas.height,
    };
  }

  canvas.addEventListener('mousedown', (e) => {
    const p = canvasPos(e);
    input.mouse.down = true;
    input.mouse.downAt = performance.now();
    input.mouse.downX = p.x;
    input.mouse.downY = p.y;
    input.mouse.x = p.x;
    input.mouse.y = p.y;
    G.audio?.resume();
    if (G.state === 'title') G.startGame?.();
  });
  window.addEventListener('mouseup', (e) => {
    if (!input.mouse.down) return;
    input.mouse.down = false;
    const held = performance.now() - input.mouse.downAt;
    const p = canvasPos(e);
    // Quick click (not a hold): set nav target.
    if (held < 220 && G.state === 'play' && !G.shopOpen) {
      G.setNavTarget?.(p.x, p.y);
    }
  });
  canvas.addEventListener('mousemove', (e) => {
    const p = canvasPos(e);
    input.mouse.x = p.x;
    input.mouse.y = p.y;
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // Thrust vector for this frame: keys first, then held mouse toward cursor.
  input.thrustVector = () => {
    let x = 0;
    let y = 0;
    if (input.keys.has('w') || input.keys.has('arrowup')) y -= 1;
    if (input.keys.has('s') || input.keys.has('arrowdown')) y += 1;
    if (input.keys.has('a') || input.keys.has('arrowleft')) x -= 1;
    if (input.keys.has('d') || input.keys.has('arrowright')) x += 1;
    if (x !== 0 || y !== 0) {
      const m = Math.hypot(x, y);
      return { x: x / m, y: y / m };
    }
    if (input.mouse.down && G.state === 'play' && !G.shopOpen) {
      const held = performance.now() - input.mouse.downAt;
      if (held >= 220) {
        // Thrust toward the cursor, in screen space (ship faces the cursor).
        const cx = G.viewW / 2;
        const cy = G.viewH / 2;
        const dx = input.mouse.x - cx;
        const dy = input.mouse.y - cy;
        const m = Math.hypot(dx, dy);
        if (m > 24) return { x: dx / m, y: dy / m };
      }
    }
    return null;
  };

  input.scanHeld = () => input.keys.has('e');
  input.salvageHeld = () => input.keys.has(' ');
  return input;
}
