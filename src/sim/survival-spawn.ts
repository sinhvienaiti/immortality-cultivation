/** Integer ellipse placement; all constraints apply to every member of the translated group. */
import { OPEN_ARENA } from "../content/open-arena";
import { FAN_ARENA } from "../content/fan-arena";
import { arenaSpawnPoints, clampToArena } from "./arena";
import { FIELD, SURVIVAL } from "../content/rules";
import type { PointU, SpeciesId, WaveGroupDef, World } from "../content/types";
import { clamp, dist2, mmToU, mulDiv } from "./fixed";

// sin(0..90 degrees), every 5 degrees, in permille; reflected across quadrants.
const SIN_PM = [0, 87, 174, 259, 342, 423, 500, 574, 643, 707, 766, 819, 866, 906, 940, 966, 985, 996, 1000] as const;

/** 647p: scale the camera and approach together; even a 4 m/s walk takes over 8 s to the disc. */
export const FRONT_APPROACH_PM = 1425;
export const FRONT_SPAWN_BAND = {
  minXMm: mulDiv(OPEN_ARENA.frame[0].xMm, FRONT_APPROACH_PM, 1000),
  maxXMm: mulDiv(OPEN_ARENA.frame[1].xMm, FRONT_APPROACH_PM, 1000),
  minZMm: OPEN_ARENA.hero.zMm + mulDiv(OPEN_ARENA.front.minZMm - OPEN_ARENA.hero.zMm, FRONT_APPROACH_PM, 1000),
  maxZMm: OPEN_ARENA.hero.zMm + mulDiv(OPEN_ARENA.front.maxZMm - OPEN_ARENA.hero.zMm, FRONT_APPROACH_PM, 1000),
} as const;

/** Field/frame intersection used by loot; deliberately has no spawn-distance floor. */
export function clampToPlayfield(world: World, x: number, z: number): PointU {
  if (world.arena) return clampToArena(x, z, undefined, world.arena);
  const hero = world.heroes![0]!;
  const field = world.stage.field;
  const rule = SURVIVAL.spawn;
  const frameX = mmToU(20_000 - rule.frameMarginMm);
  const frameZ = mmToU(13_000 - rule.frameMarginMm);
  return {
    x: clamp(x, Math.max(mmToU(field.minXMm + 1000), hero.x - frameX), Math.min(mmToU(field.maxXMm - 1000), hero.x + frameX)),
    z: clamp(z, Math.max(mmToU(field.minZMm + 1000), hero.z - frameZ), Math.min(mmToU(field.maxZMm - 1000), hero.z + Math.min(frameZ, mmToU(rule.hudSouthLimitMm)))),
  };
}
export function sinPm(degrees: number): number {
  const angle = ((degrees % 360) + 360) % 360;
  const half = angle > 180 ? angle - 180 : angle;
  const quarter = half > 90 ? 180 - half : half;
  const index = Math.floor(quarter / 5);
  const value = SIN_PM[index]! + mulDiv((SIN_PM[index + 1] ?? SIN_PM[index]!) - SIN_PM[index]!, quarter % 5, 5);
  return angle > 180 ? -value : value;
}

export interface SurvivalPlacement {
  readonly source?: "arc" | "wall" | "top" | "left" | "right" | "front";
  readonly x: number;
  readonly z: number;
  readonly points: PointU[];
  /** Used the deterministic arc/boundary search after eight random candidates. */
  readonly fallback: boolean;
}

/** Draws the fan once, then retries centres without changing the group's relative positions. */
export function selectSurvivalSpawn(world: World, group: Pick<WaveGroupDef, "count" | "gate" | "cluster"> & { readonly species: SpeciesId }): SurvivalPlacement {
  if (world.arena === "open") return world.header.spawn === "ring" ? selectOpenSpawn(world, group) : selectFrontSpawn(world, group);
  if (world.arena) return selectFanSpawn(world, group);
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

/** Fan placement never uses the legacy frame/HUD fitting or its retry loop. */
function selectFanSpawn(world: World, group: Pick<WaveGroupDef, "count" | "cluster">): SurvivalPlacement {
  const rng = world.rng.spawn;
  const spread = mmToU(group.cluster === true ? FIELD.clusterSpreadMm : FIELD.packSpreadMm);
  const offsets = Array.from({ length: group.count }, () => group.count > 1 ? { x: rng.int(-spread, spread), z: rng.int(0, spread) } : { x: 0, z: 0 });
  const table = arenaSpawnPoints();
  const floor = mmToU(SURVIVAL.spawn.minDistMm);
  const nearest = (p: PointU): number => {
    let score = Number.MAX_SAFE_INTEGER;
    for (const hero of world.heroes!) score = Math.min(score, dist2(p.x, p.z, hero.x, hero.z));
    return score;
  };
  const members = (p: PointU): PointU[] => offsets.map(o => clampToArena(p.x + o.x, p.z + o.z));
  const valid = (p: PointU): boolean => nearest(p) >= floor * floor && members(p).every(at => nearest(at) >= floor * floor);
  const arc = table.arc.filter(valid), walls = [...table.left, ...table.right].filter(valid);
  const weights = FAN_ARENA.spawnWeight;
  const wantWall = rng.int(1, weights.arc + weights.wall) > weights.arc;
  const choices = wantWall && walls.length > 0 ? walls : arc;
  let source: "arc" | "wall" = wantWall && walls.length > 0 ? "wall" : "arc";
  let at: PointU;
  let fallback = false;
  if (choices.length > 0) at = choices[rng.int(0, choices.length - 1)]!;
  else {
    // Bounded 8-point fallback: maximize distance to the nearest hero, ties keep table order.
    // If the arc is unavailable but a legal wall remains, use it before relaxing the floor.
    if (walls.length > 0) { at = walls[rng.int(0, walls.length - 1)]!; source = "wall"; }
    else {
      at = table.arc[0]!;
      for (const p of table.arc) if (nearest(p) > nearest(at)) at = p;
      fallback = true;
    }
  }
  at = clampToArena(at.x, at.z);
  return { x: at.x, z: at.z, points: members(at), fallback, source };
}

/** Translate the entire group into the north strip at the camera's far ground edge. */
function selectFrontSpawn(world: World, group: Pick<WaveGroupDef, "count" | "cluster" | "gate">): SurvivalPlacement {
  const rng = world.rng.spawn;
  // The pass has two approaches in the existing front band, including the side switch in wave four.
  const band = !world.stage.battle || group.gate === "sky" ? FRONT_SPAWN_BAND : {
    ...FRONT_SPAWN_BAND, minXMm: group.gate === "A" ? -30000 : 8000, maxXMm: group.gate === "A" ? -8000 : 30000,
  };
  const spread = mmToU(group.cluster === true ? FIELD.clusterSpreadMm : FIELD.packSpreadMm);
  const offsets = Array.from({ length: group.count }, () => group.count > 1 ? { x: rng.int(-spread, spread), z: rng.int(0, spread) } : { x: 0, z: 0 });
  const left = mmToU(band.minXMm) - Math.min(0, ...offsets.map(p => p.x));
  const right = mmToU(band.maxXMm) - Math.max(0, ...offsets.map(p => p.x));
  const top = mmToU(band.minZMm);
  const bottom = mmToU(band.maxZMm) - Math.max(0, ...offsets.map(p => p.z));
  const floor = mmToU(SURVIVAL.spawn.minDistMm);
  const score = (at: PointU): number => {
    let nearest = Number.MAX_SAFE_INTEGER;
    for (const p of offsets) for (const hero of world.heroes!) nearest = Math.min(nearest, dist2(at.x + p.x, at.z + p.z, hero.x, hero.z));
    return nearest;
  };
  const result = (at: PointU, fallback: boolean): SurvivalPlacement => ({ ...at, points: offsets.map(p => ({ x: at.x + p.x, z: at.z + p.z })), fallback, source: "front" });
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const at = { x: rng.int(left, right), z: rng.int(top, bottom) };
    if (score(at) >= floor * floor) return result(at, false);
  }
  // Finite fallback stays in front even when heroes occupy every entry.
  let best = { x: left, z: top }, bestScore = -1;
  for (let i = 0; i <= 16; i += 1) for (const z of [top, bottom]) {
    const at = { x: left + mulDiv(right - left, i, 16), z }, distance = score(at);
    if (distance > bestScore) { best = at; bestScore = distance; }
  }
  return result(best, true);
}

/** Ring opt-in: previous weighted perimeter groups and farthest-top fallback. */
function selectOpenSpawn(world: World, group: Pick<WaveGroupDef, "count" | "cluster">): SurvivalPlacement {
  const rng = world.rng.spawn;
  const spread = mmToU(group.cluster === true ? FIELD.clusterSpreadMm : FIELD.packSpreadMm);
  const offsets = Array.from({ length: group.count }, () => group.count > 1 ? { x: rng.int(-spread, spread), z: rng.int(0, spread) } : { x: 0, z: 0 });
  const points = arenaSpawnPoints("open");
  const table = { top: points.arc, left: points.left, right: points.right };
  const floor = mmToU(SURVIVAL.spawn.minDistMm);
  const nearest = (p: PointU): number => {
    let score = Number.MAX_SAFE_INTEGER;
    for (const hero of world.heroes!) score = Math.min(score, dist2(p.x, p.z, hero.x, hero.z));
    return score;
  };
  const members = (p: PointU): PointU[] => offsets.map(o => clampToArena(p.x + o.x, p.z + o.z, undefined, "open"));
  const valid = (p: PointU): boolean => nearest(p) >= floor * floor && members(p).every(at => nearest(at) >= floor * floor);
  const groups = (["top", "left", "right"] as const).map(source => ({ source, points: table[source].filter(valid), weight: OPEN_ARENA.spawnWeight[source] })).filter(g => g.points.length > 0);
  let at: PointU, source: "top" | "left" | "right", fallback = false;
  if (groups.length > 0) {
    let draw = rng.int(1, groups.reduce((n, g) => n + g.weight, 0));
    let selected = groups[0]!;
    for (const g of groups) { draw -= g.weight; if (draw <= 0) { selected = g; break; } }
    source = selected.source;
    at = selected.points[rng.int(0, selected.points.length - 1)]!;
  } else {
    source = "top"; fallback = true; at = table.top[0]!;
    for (const p of table.top) if (nearest(p) > nearest(at)) at = p;
  }
  return { x: at.x, z: at.z, points: members(at), fallback, source };
}
