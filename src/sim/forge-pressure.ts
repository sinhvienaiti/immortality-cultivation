import type { BeastState, World } from "../content/types";
import { mmToU, mulDiv, within } from "./fixed";

/** The pin also resists crowd separation and other pushes. */
export function pressureHeld(world: World, beast: BeastState): boolean {
  if (beast.hardUntil <= world.tick) return false;
  return world.skills?.forge?.some(c => c.pressure && (c.pins?.[beast.serial]?.hardUntil ?? -1) > world.tick) ?? false;
}

/** Applied to the actual chase speed (survival bosses override normal speed).
 * No lingering slow to undo on exit, cancellation or a second overlapping cast. */
export function pressureSpeed(world: World, beast: BeastState, speed: number): number {
  if (!beast.boss && !beast.general && beast.tier !== "general") return speed;
  let slow = 0;
  for (const c of world.skills?.forge ?? []) {
    const p = c.pressure;
    if (p && world.tick - c.castTick < p.touch && within(beast.x, beast.z, c.centre.x, c.centre.z, mmToU(p.radiusMm)))
      slow = Math.max(slow, p.slowPct);
  }
  return slow ? mulDiv(speed, 100 - slow, 100) : speed;
}
