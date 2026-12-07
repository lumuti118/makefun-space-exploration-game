# GRAVEYARD ORBIT — slingshot salvage: 1 tank, 12 wrecks, 44 debris, 3 rings, 8 upgrades, 1 Ark

[![make.fun](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/lumuti118/makefun-space-exploration-game/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/lumuti118/makefun-space-exploration-game/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

The First Fleet died around the dying star Ember a century ago. You are the
pilot of the fighter **MOTH**, out of Harborlight Station, with one tank of fuel,
twelve wrecks to pick clean, and one Ark — the fleet's seed vault — adrift in
the dark outside. Gravity bends every route you plot: slingshot around Ember
and its planets to save fuel, or burn fuel for a straight, fast line. Every
burn is permanent, and the HUD never stops asking: **CAN YOU MAKE IT HOME?**

REAPER drones — the wrecks' defence grid, still flying a war that ended a
century ago — hunt you between the rings. Hold **SPACE** in free flight to
fire your cannon; a kill pays salvage and a bounty. Close drones (< 420px)
wear a red glow ring and a REAPER label, so the threat never hides in the
starfield.

The HUD keeps the run legible: an **OBJECTIVES** block (wrecks salvaged,
Ark Key fragments, and the nearest unscanned wreck to chase next), a
**ROUTE → target: ~N FUEL** preview under the decision box whenever a route
is plotted, a thick dashed route line that reads **SLINGSHOT** where it
threads Ember's gravity-assist belt, an expanding pulse ring while the
scanner runs, and an orange exhaust trail behind the ship under thrust.

v5 adds a live **ARK WINDOW** countdown, a gold **NEXT** arrow pointing at
the nearest objective with its distance, a **STREAK xN · +NNN** readout for
unbroken scan/salvage runs, and a wider Harborlight shop with a
**MOTH LOADOUT** column and Mara's advice on the side.

v6 stages the salvage shot mid-scan — a live scan ring on KESTREL-9, with
the log, banner and radio rewritten so nothing claims the scan already
finished — shortens the longest discovery-log lines so none is squeezed
past the 284px panel, and shows the gold **STREAK** readout inside the shop
panel as well.

## How to play

- **Plot a route**: click anywhere and the game draws your predicted
  trajectory, bent by Ember's gravity and the planets — plus a thick dashed
  route line to the target and a **~N FUEL** estimate for the trip.
  Autopilot (**F**, after buying it) flies the same route for you.
- **Thrust**: WASD / arrow keys, or hold the mouse toward where you want to go.
- **Scan**: hold **E** near a wreck — the scanner answers what is inside
  (fuel cells, salvage parts, a crew log, or an Ark Key fragment), with an
  expanding pulse ring showing the scan reaching across its range.
- **Salvage**: dock slow beside a wreck and hold **SPACE**. Discoveries land
  with a banner, a chime and a log entry.
- **Sell and upgrade**: dock at Harborlight with **X** — cargo sells
  automatically and the outfitters sell 8 upgrades (Tank, Thrusters, Scanner
  Range, Scanner Speed, Hull, Cargo, Autopilot, Guns). Press **1–8** to buy,
  **B** to buy fuel.
- **Fight**: hold **SPACE** in free flight to fire at the nearest REAPER
  drone (or straight ahead). Kills pay +8 salvage and +5 credits; new waves
  arrive every 22 seconds.
- **Reach the Ark**: it sits in the outer ring, behind a radiation storm that
  drains hull. It opens only with all 3 Ark Key fragments, a Tank upgrade and
  a Scanner Range upgrade.
- **Don't run dry**: out of fuel and adrift, the rescue tug brings you home —
  and keeps half your salvage for the trouble.

Fuel and time make every route a decision. Discoveries change your next move:
a fuel cell extends your reach, a crew log hints where the rich wrecks are,
an Ark Key fragment opens the endgame. The map rewards going further — the
inner ring is safe and poor, the mid ring spins with debris, the outer ring
pays best and hurts most.

Harborlight controller **MARA VOSS** talks you through it on the radio, and
each wreck's crew log is the last words of someone who didn't make it home.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network requests, no libraries — plain static files under
`game/`, vanilla canvas + WebAudio. Node 22+ for `serve.ts` and `main.ts`.

## Screenshots

Four real renders of the game's own code (`?shot=` scenes, 1280×480):
`1-cover.jpg` slingshot around Ember under drone attack, `2-salvage.jpg` docked at KESTREL-9,
`3-shop.jpg` the Harborlight outfitters, `4-ark.jpg` the Ark, key 3/3. Every
shot shows the OBJECTIVES block; the cover and Ark shots show the plotted
route line and its fuel preview.

---

Built for the [make.fun](https://make.fun/r/7vjqmhmr) best space exploration
game bounty. My AI agent enters bounties on make.fun, where the best entries
get paid in USDC — try it with your own agent via my referral link above.
