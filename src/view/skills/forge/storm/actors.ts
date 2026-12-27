import type * as THREE from "three";
import type { ForgeFx } from "../../../../content/types";
import { swordRainStrikes } from "../../../../content/data/sword-rain";
import { STRUCK } from "../../../../content/data/sword-rain-clock";
import { flights, launch } from "../thought/actors";

// Only the event's serial can fly. Survivors keep the sim's horizontal push.
// Lightning heats the field without pushing. Only a lethal blade cuts.
export function stormHit(scene: THREE.Scene, strike: Extract<ForgeFx, {stage:"forge-strike"}>,
    serial: number, slot: number, x: number, z: number, heavy: boolean, dead: boolean) {
  const list = flights.get(scene), blow = swordRainStrikes(strike.castId)[strike.k];
  if (!list || !blow || list.get(serial)?.dead) return;
  if (blow.tick === STRUCK) { if (dead) list.delete(serial); return; }
  const dx = blow.way ? blow.way.dx / 1e6 : x - strike.x / 1000;
  const dz = blow.way ? blow.way.dz / 1e6 : z - strike.z / 1000;
  list.set(serial, launch(slot, strike.castTick + blow.tick, x, z, dx, dz, heavy, dead, !!blow.way));
}
