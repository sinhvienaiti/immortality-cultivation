/** Rooted boss relocation uses fixed ticks and integer positions; the view only replays the entrance. */
import type { BeastState, BossActDef, PointU, World } from "../content/types";
import { arenaBounds, insideArena } from "./arena";
import { mmToU, msToTicks, within } from "./fixed";
import { nearestHero } from "./survival-seek";

export function placeBossNearHero(world: World, beast: BeastState, distanceMm: number): void {
  const hero = world.heroes?.[nearestHero(world, beast)];
  if (!hero) return;
  const radius = mmToU(distanceMm), field = arenaBounds(world.stage);
  const directions = [[0, -1000], [-707, -707], [707, -707], [-1000, 0], [1000, 0], [0, 1000], [-707, 707], [707, 707]];
  for (const [dx, dz] of directions) {
    const p: PointU = { x: hero.x + Math.trunc(radius * dx! / 1000), z: hero.z + Math.trunc(radius * dz! / 1000) };
    if (world.arena ? !insideArena(p.x, p.z, world.arena)
      : p.x < mmToU(field.minXMm) || p.x > mmToU(field.maxXMm) || p.z < mmToU(field.minZMm) || p.z > mmToU(field.maxZMm)) continue;
    beast.x = p.x; beast.z = p.z; beast.cell = -1;
    return;
  }
}

/** True for the entire sink/rise, including the last tick: no attack starts underground. */
export function stepBossBurrow(world: World, beast: BeastState, act: BossActDef): boolean {
  const rule = act.burrow;
  if (!world.survival || !rule) return false;
  const state = world.boss;
  let burrow = state.burrow;
  if (burrow?.serial === beast.serial) {
    if (!burrow.moved && world.tick >= burrow.moveTick) {
      placeBossNearHero(world, beast, rule.distanceMm);
      burrow.moved = true;
    }
    if (world.tick >= burrow.endTick) delete state.burrow;
    return true;
  }
  const hero = world.heroes?.[nearestHero(world, beast)];
  if (!hero || beast.telegraph >= 0 || world.tick < beast.attackAt || within(beast.x, beast.z, hero.x, hero.z, mmToU(rule.triggerMm))) return false;
  const moveTick = world.tick + msToTicks(rule.sinkMs);
  burrow = { serial: beast.serial, startTick: world.tick, moveTick, endTick: moveTick + msToTicks(rule.riseMs), moved: false };
  state.burrow = burrow;
  beast.attackAt = burrow.endTick;
  return true;
}
