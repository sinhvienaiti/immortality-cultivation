/** Integer ellipse placement; all constraints apply to every member of the translated group. */
import { FIELD, SURVIVAL } from "../content/rules";
import type { PointU, SpeciesId, WaveGroupDef, World } from "../content/types";
import { clamp, dist2, mmToU, mulDiv } from "./fixed";

// sin(0..90 degrees), every 5 degrees, in permille; reflected across quadrants.
const SIN_PM = [0, 87, 174, 259, 342, 423, 500, 574, 643, 707, 766, 819, 866, 906, 940, 966, 985, 996, 1000] as const;
export function sinPm(degrees: number): number {
  const angle = ((degrees % 360) + 360) % 360;
  const half = angle > 180 ? angle - 180 : angle;
  const quarter = half > 90 ? 180 - half : half;
  const index = Math.floor(quarter / 5);
  const value = SIN_PM[index]! + mulDiv((SIN_PM[index + 1] ?? SIN_PM[index]!) - SIN_PM[index]!, quarter % 5, 5);
  return angle > 180 ? -value : value;
}

export interface SurvivalPlacement {
  readonly x: number;
  readonly z: number;
  readonly points: PointU[];
  /** Used the deterministic arc/boundary search after eight random candidates. */
  readonly fallback: boolean;
}

/** Draws the fan once, then retries centres without changing the group's relative positions. */
export function selectSurvivalSpawn(world: World, group: Pick<WaveGroupDef, "count" | "gate" | "cluster"> & { readonly species: SpeciesId }): SurvivalPlacement {
  const hero = world.heroes![0]!;
  const state = world.survival!;
  const rng = world.rng.spawn;
  const rule = SURVIVAL.spawn;
  if (state.spawnWave !== world.waves.index) {
    state.spawnWave = world.waves.index;
    state.spawnArcs = rng.int(rule.arcsMin, rule.arcsMax);
  }
  const offsets: PointU[] = [];
  const spread = mmToU(group.cluster === true ? FIELD.clusterSpreadMm : FIELD.packSpreadMm);
  let minX = 0, maxX = 0, minZ = 0, maxZ = 0;
  for (let i = 0; i < group.count; i += 1) {
    const point = group.count > 1 ? { x: rng.int(-spread, spread), z: rng.int(0, spread) } : { x: 0, z: 0 };
    offsets.push(point);
    minX = Math.min(minX, point.x); maxX = Math.max(maxX, point.x);
    minZ = Math.min(minZ, point.z); maxZ = Math.max(maxZ, point.z);
  }
  const field = world.stage.field;
  const frameX = mmToU(20_000 - rule.frameMarginMm);
  const frameZ = mmToU(13_000 - rule.frameMarginMm);
  // Inset the intersection by the fan's extents, so clamping translates the whole group.
  const left = Math.max(mmToU(field.minXMm + 1000), hero.x - frameX) - minX;
  const right = Math.min(mmToU(field.maxXMm - 1000), hero.x + frameX) - maxX;
  const top = Math.max(mmToU(field.minZMm + 1000), hero.z - frameZ) - minZ;
  const bottom = Math.min(mmToU(field.maxZMm - 1000), hero.z + Math.min(frameZ, mmToU(rule.hudSouthLimitMm))) - maxZ;
  const floor = mmToU(rule.minDistMm);
  const score = (x: number, z: number): number => {
    let nearest = Number.MAX_SAFE_INTEGER;
    for (const offset of offsets) nearest = Math.min(nearest, dist2(x + offset.x, z + offset.z, hero.x, hero.z));
    return nearest;
  };
  const fit = (x: number, z: number): PointU | null => {
    if (left > right || top > bottom) return null;
    x = clamp(x, left, right); z = clamp(z, top, bottom);
    if (score(x, z) >= floor * floor) return { x, z };
    // Move the entire fan away along its current ray, up to the intersected boundary.
    const dx = x - hero.x, dz = z - hero.z;
    if (dx === 0 && dz === 0) return null;
    let scale = Number.MAX_SAFE_INTEGER;
    if (dx !== 0) scale = Math.min(scale, Math.floor(((dx > 0 ? right : left) - hero.x) * 1000 / dx));
    if (dz !== 0) scale = Math.min(scale, Math.floor(((dz > 0 ? bottom : top) - hero.z) * 1000 / dz));
    const farX = clamp(hero.x + mulDiv(dx, scale, 1000), left, right);
    const farZ = clamp(hero.z + mulDiv(dz, scale, 1000), top, bottom);
    if (score(farX, farZ) < floor * floor) return null;
    let low = 1000, high = scale;
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      const px = clamp(hero.x + mulDiv(dx, mid, 1000), left, right);
      const pz = clamp(hero.z + mulDiv(dz, mid, 1000), top, bottom);
      if (score(px, pz) >= floor * floor) high = mid;
      else low = mid + 1;
    }
    return { x: clamp(hero.x + mulDiv(dx, high, 1000), left, right), z: clamp(hero.z + mulDiv(dz, high, 1000), top, bottom) };
  };
  const result = (at: PointU, fallback: boolean): SurvivalPlacement => ({
    x: at.x, z: at.z, points: offsets.map((p) => ({ x: at.x + p.x, z: at.z + p.z })), fallback,
  });
  const ellipse = (angle: number, rx: number, rz: number): PointU | null => fit(
    hero.x + mulDiv(rx, sinPm(angle + 90), 1000),
    hero.z + mulDiv(rz, sinPm(angle), 1000),
  );
  if (group.gate === "sky" || group.species === "hoa-nha") {
    // The upper frame edge is clamped north-to-south only by the mandatory field inset.
    // Near the north boundary, preserve that edge and move the whole fan sideways for the floor.
    const sky = (rawX: number): PointU | null => {
      if (left > right || top > bottom) return null;
      const x = clamp(rawX, left, right);
      if (score(x, top) >= floor * floor) return { x, z: top };
      const target = rawX >= hero.x ? right : left;
      if (score(target, top) < floor * floor) return null;
      const sign = target >= x ? 1 : -1;
      let low = 0, high = Math.abs(target - x);
      while (low < high) {
        const mid = Math.floor((low + high) / 2);
        if (score(x + sign * mid, top) >= floor * floor) high = mid;
        else low = mid + 1;
      }
      return { x: x + sign * high, z: top };
    };
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const at = sky(hero.x + rng.int(-frameX, frameX));
      if (at) return result(at, false);
    }
    const a = sky(left), b = sky(right);
    const best = a && b ? score(a.x, a.z) >= score(b.x, b.z) ? a : b : a ?? b;
    if (!best) throw new Error("survival spawn: no legal sky entry in the field/frame intersection");
    return result(best, true);
  }
  let arc = 0;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    arc = rng.int(0, state.spawnArcs - 1);
    const start = Math.floor(arc * 360 / state.spawnArcs);
    const end = Math.floor((arc + 1) * 360 / state.spawnArcs) - 1;
    const rx = mmToU(rng.int(rule.ellipse.rxMinMm, rule.ellipse.rxMaxMm));
    const rz = mmToU(rng.int(rule.ellipse.rzMinMm, rule.ellipse.rzMaxMm));
    const at = ellipse(rng.int(start, end), rx, rz);
    if (at) return result(at, false);
  }
  // Visit subsequent arcs in order; keep the farthest valid fan, ties keep the first candidate.
  let best: PointU | null = null;
  let bestScore = -1;
  for (let next = 1; next <= state.spawnArcs; next += 1) {
    const index = (arc + next) % state.spawnArcs;
    const start = Math.floor(index * 360 / state.spawnArcs);
    const end = Math.floor((index + 1) * 360 / state.spawnArcs);
    for (let angle = start; angle < end; angle += 1) {
      const at = ellipse(angle, mmToU(rule.ellipse.rxMaxMm), mmToU(rule.ellipse.rzMaxMm));
      if (at && score(at.x, at.z) > bestScore) { best = at; bestScore = score(at.x, at.z); }
    }
  }
  if (!best) throw new Error("survival spawn: no legal group position in the field/frame intersection");
  return result(best, true);
}
