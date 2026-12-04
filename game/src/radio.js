// Radio: MARA VOSS at Harborlight + crew logs from the dead.
// One job: the human voices. Every line is original, written for this game.
import { CREW_LOGS } from './world.js';

export const MARA_LINES = {
  start: "Mara: 'MOTH, this is Harborlight. Twelve wrecks, one Ark, one tank of fuel. Make it count.'",
  firstScan: "Mara: 'Scanner's singing. Whatever's in there, it's yours if you can dock it.'",
  firstSalvage: "Mara: 'First salvage on the board. Bring it home and we'll make you rich, kid.'",
  lowFuel: "Mara: 'MOTH, your tank is nearly dry. Plot home NOW, or I send the tug after you.'",
  cantMakeItHome: "Mara: 'MOTH — you cannot make it home on that fuel. Find a fuel cell or call the rescue.'",
  outerRing: "Mara: 'You're in the storm now. Radiation eats hull. Keep it quick, keep it moving.'",
  fragment: "Mara: 'An Ark Key fragment! That's one of three. The Ark is real, MOTH. It's really out there.'",
  arkReady: "Mara: 'Three fragments. The Ark is open to you. Go on — the whole First Fleet is watching.'",
  stranded: "Mara: 'Rescue tug is on its way. Half your salvage stays out here. That's the price of empty.'",
  win: "Mara: 'MOTH... you did it. The Ark is ours. Harborlight is cheering so loud I can't hear myself.'",
  debris: "Mara: 'Debris field ahead — those rocks are tumbling. Mind the spin.'",
  firstWave: "Mara: 'Contacts — Reaper drones, still flying the old war. Guns free, MOTH.'",
  firstKill: "Mara: 'One down. Their scrap is good salvage. Keep shooting.'",
};

export function crewLogText(wreckName) {
  return CREW_LOGS[wreckName] || null;
}

// Pick a radio line for an event; returns null when nothing fits.
export function radioFor(event) {
  return MARA_LINES[event] || null;
}
