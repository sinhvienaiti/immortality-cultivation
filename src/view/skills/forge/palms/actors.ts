/** A foe the rules have struck is thrown off the palm, as in the approved r6 (`hurl`): up more than out. The event owns the victim; no distance is tested a second time. */
import * as THREE from "three";
import { TEMPEST_PALMS, TEMPEST_PALMS_SCALE as SCALE } from "../../../../content/data/tempest-palms";
import { HIT, PRESS } from "../../../../content/data/tempest-palms-clock";
import type { ForgeFx } from "../../../../content/types";
import { flights, launch } from "../thought/actors";
import { RUN } from "./gale6-plan";

const hash = (n: number) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
export function palmHit(scene: THREE.Scene, strike: Extract<ForgeFx, { stage: "forge-strike" }>, serial: number, slot: number, x: number, z: number, heavy: boolean, dead: boolean) {
  const list = flights.get(scene), blow = TEMPEST_PALMS.effect.strikes[strike.k]; if (!list || !blow) return;
  const was = list.get(serial); if (was?.dead || was && !dead && blow.tick < HIT) return;
  // The strike's own point is the cast's; its middle lies across and along from it. North is -z.
  const px = strike.x / 1000 + blow.acrossMm / 1000, pz = strike.z / 1000 - blow.alongMm / 1000, dx = x - px, dz = z - pz, d = Math.hypot(dx, dz);
  const last = blow.tick >= HIT, late = blow.tick === HIT ? Math.max(0, d / SCALE - 9) / RUN * 60 : 0, o = launch(slot, strike.castTick + blow.tick + late, x, z, dx, dz, heavy, dead, false);
  // r6: 11 + 17 h² under one palm, 21 to 34 before the wave of the pair; the press lifts a little. Seventeen metres a second carry one 13 m up here, so the great ones are held inside the picture.
  const up = blow.tick === PRESS ? 7 + 4 * hash(slot) : last ? 13 + 9 * hash(slot * 3.1) : 9 + 9 * hash(slot * 1.7 + strike.k) ** 2, k = heavy ? .6 : 1; o.vy = up * k; o.land = o.vy / 11;
  if (last) { o.vx *= 1.15; o.vz *= 1.15; } else { o.vx *= .7; o.vz *= .7; }
  list.set(serial, o);
}
