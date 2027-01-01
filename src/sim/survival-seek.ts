import { filmSafe } from "./skill-films";
import { pressureHeld } from "./forge-pressure";
import { survivalRest } from "./survival-rest";
/** Survival S3: hero seek, six-cell melee rings and bounded integer separation. */
import { arenaBounds, clampToArena, clampToField } from "./arena";
import { SURVIVAL } from "../content/rules";
import type { BeastActDef, BeastState, HeroPos, PointU, World } from "../content/types";
import { insideField, stepToward } from "./beasts";
import { dist2, isqrt, mmToU, msToTicks } from "./fixed";
import { isBroken } from "./posture";
import { speciesDef } from "./targeting";
import { wallBefore, walkToWall } from "./bell-wall";

const SEEK = SURVIVAL.seek;
// Unit vectors in millionths: 0°, 60°, …; no runtime trigonometry.
const RING_X = [1_000_000, 500_000, -500_000, -1_000_000, -500_000, 500_000];
const RING_Z = [0, 866_025, 866_025, 0, -866_025, -866_025];
const point = { x: 0, z: 0 };
// Scratch only. Every entry used is rebuilt from this world's hashed state.
const nearest: number[] = [];
const distances: number[] = [];
const candidates: BeastState[] = [];
const heads: number[] = [];
const next: number[] = [];
const neighbours: number[] = [];
const contacts: number[] = [];
const radii: number[] = [];
const pairA: number[] = [];
const pairB: number[] = [];
const slid: number[] = [];
const previousSlots: number[][] = [];

/** Push straight away, clamped to the field; distant ring owners release their cells immediately. */
export function pushBeast(world: World, beast: BeastState, fromPoint: PointU, distanceU: number, palmImpact = false): void {
  if (!palmImpact && pressureHeld(world, beast)) return;
  if (survivalRest(world)) return;
  if (!beast.alive || beast.boss || distanceU <= 0) return;
  let dx = beast.x - fromPoint.x;
  let dz = beast.z - fromPoint.z;
  if (dx === 0 && dz === 0) dx = beast.serial % 2 === 0 ? 1 : -1;
  const length = isqrt(dx * dx + dz * dz) || 1;
  insideField(world, beast.x + Math.round(dx * distanceU / length), beast.z + Math.round(dz * distanceU / length), beast);
  beast.cell = -1;
  const state = world.survival;
  const claim = state?.claims[beast.slot];
  const hero = claim && world.heroes?.[claim.hero];
  const release = mmToU(SEEK.outerRingMm + 1000);
  if (!state || !claim || claim.serial !== beast.serial || !hero || dist2(beast.x, beast.z, hero.x, hero.z) <= release * release) return;
  const slots = state.slots[claim.hero]!;
  for (let s = 0; s < slots.length; s += 1) if (slots[s] === beast.serial) {
    slots[s] = -1;
    state.biteAt[claim.hero]![s] = -1;
  }
  claim.hero = -1;
  claim.slot = -1;
}

export function survivalSpeedMm(beast: BeastState): number {
  switch (beast.species) {
    case "thach-thu": return SURVIVAL.beasts.thachThu.speedMmPerS;
    case "phong-lang": return SURVIVAL.beasts.phongLang.speedMmPerS;
    case "hoa-nha": return SURVIVAL.beasts.hoaNha.speedMmPerS;
    case "nham-vien": return SURVIVAL.beasts.nhamVien.speedMmPerS;
    case "thiet-giap-tru": return SURVIVAL.beasts.thietGiapTru.speedMmPerS;
    default: return speciesDef(beast.species).speedMm;
  }
}

function ownerOf(world: World, serial: number): BeastState | null {
  for (const beast of world.beasts.list) if (beast.alive && beast.serial === serial) return beast;
  return null;
}

function compareCandidates(a: BeastState, b: BeastState): number {
  return distances[a.slot]! - distances[b.slot]! || a.serial - b.serial;
}

function ground(beast: BeastState): boolean {
  return beast.alive && !beast.boss && !speciesDef(beast.species).flying;
}

export function nearestHero(world: World, beast: BeastState, attacking = false): number {
  const heroes = world.heroes;
  if (!heroes) return -1;
  let best = -1;
  let bestD = Infinity;
  for (let h = 0; h < heroes.length; h += 1) {
    if (world.seats[h]!.downUntil > world.tick || (attacking && filmSafe(world, world.seats[h]!.seat, world.tick, beast))) continue;
    const hero = heroes[h]!;
    const d = dist2(beast.x, beast.z, hero.x, hero.z);
    if (d < bestD || (d === bestD && world.seats[h]!.seat < world.seats[best]!.seat)) {
      best = h;
      bestD = d;
    }
  }
  return best;
}

function melee(beast: BeastState): boolean {
  return !beast.boss && !speciesDef(beast.species).flying && beast.species !== "nham-vien";
}

function width(beast: BeastState): number {
  return beast.tier === "medium" || beast.tier === "general" ? SEEK.mediumSlots : 1;
}

function slotPoint(hero: HeroPos, slot: number, world: World): void {
  const radius = mmToU(SEEK.innerRingMm);
  point.x = hero.x + Math.round((RING_X[slot]! * radius) / 1_000_000);
  point.z = hero.z + Math.round((RING_Z[slot]! * radius) / 1_000_000);
  if (world.arena) clampToArena(point.x, point.z, point, world.arena);
  else clampToField(point, world.stage.field);
}

/** One assignment pass, before any controlled/roaring/winding-up beast can skip movement. */
export function prepareSurvivalSeek(world: World): void {
  const state = world.survival;
  const heroes = world.heroes;
  if (!state || !heroes) return;
  candidates.length = 0;
  const release = mmToU(SEEK.outerRingMm + 1000);
  for (let h = 0; h < state.slots.length; h += 1) {
    const slots = state.slots[h]!;
    const previous = previousSlots[h] ?? (previousSlots[h] = []);
    for (let s = 0; s < slots.length; s += 1) previous[s] = slots[s]!;
    slots.fill(-1);
  }
  for (const beast of world.beasts.list) {
    const index = beast.slot;
    let claim = state.claims[index];
    if (!claim) {
      claim = { serial: beast.serial, hero: -1, slot: -1 };
      state.claims[index] = claim;
    }
    if (claim.serial !== beast.serial) {
      claim.serial = beast.serial;
      claim.hero = -1;
      claim.slot = -1;
    }
    const h = beast.alive && !beast.boss ? nearestHero(world, beast) : -1;
    nearest[index] = h;
    const hero = heroes[h];
    const d = hero ? dist2(beast.x, beast.z, hero.x, hero.z) : Infinity;
    distances[index] = d;
    const eligible = h >= 0 && melee(beast) && beast.hardUntil <= world.tick && !isBroken(world, beast) && d <= release * release;
    if (!eligible || claim.hero !== h) {
      claim.hero = -1;
      claim.slot = -1;
    }
    if (!eligible) continue;
    if (claim.slot < 0) {
      candidates.push(beast);
      continue;
    }
    const slots = state.slots[h]!;
    for (let offset = 0; offset < width(beast); offset += 1) {
      const cell = (claim.slot + offset) % SEEK.innerSlots;
      if (slots[cell] === -1 || slots[cell]! > beast.serial) slots[cell] = beast.serial;
    }
  }
  candidates.sort(compareCandidates);
  for (const beast of candidates) {
    const h = nearest[beast.slot]!;
    const hero = heroes[h]!;
    const slots = state.slots[h]!;
    let clusterSlots = 0;
    let bestShared = -1;
    let sharedD = Infinity;
    if (beast.tier === "swarm" && beast.cluster >= 0) {
      // Count distinct cells, not members; representative serials come from live pool entries.
      for (let otherHero = 0; otherHero < state.slots.length; otherHero += 1) {
        const cells = state.slots[otherHero]!;
        for (let s = 0; s < cells.length; s += 1) {
          const serial = cells[s]!;
          if (serial < 0) continue;
          const owner = ownerOf(world, serial);
          if (!owner || owner.tier !== "swarm" || owner.cluster !== beast.cluster) continue;
          clusterSlots += 1;
          if (otherHero !== h) continue;
          slotPoint(hero, s, world);
          const d = dist2(beast.x, beast.z, point.x, point.z);
          if (d < sharedD) { bestShared = s; sharedD = d; }
        }
      }
    }
    let best = -1;
    let bestD = Infinity;
    if (clusterSlots < SEEK.swarmSharedSlots || beast.tier !== "swarm" || beast.cluster < 0) {
      for (let s = 0; s < SEEK.innerSlots; s += 1) {
        let free = true;
        for (let offset = 0; offset < width(beast); offset += 1) {
          if (slots[(s + offset) % SEEK.innerSlots] !== -1) { free = false; break; }
        }
        if (!free) continue;
        slotPoint(hero, s, world);
        const d = dist2(beast.x, beast.z, point.x, point.z);
        if (d < bestD) { best = s; bestD = d; }
      }
    }
    if (best < 0) best = bestShared;
    if (best < 0) continue;
    const claim = state.claims[beast.slot]!;
    claim.hero = h;
    claim.slot = best;
    for (let offset = 0; offset < width(beast); offset += 1) {
      const cell = (best + offset) % SEEK.innerSlots;
      if (slots[cell] === -1) slots[cell] = beast.serial;
    }
  }
  for (let h = 0; h < state.slots.length; h += 1) {
    const slots = state.slots[h]!;
    for (let s = 0; s < slots.length; s += 1) {
      if (slots[s] !== previousSlots[h]![s]) state.biteAt[h]![s] = -1;
    }
  }
}

function retreat(world: World, beast: BeastState, hero: HeroPos, step: number, d: number): void {
  const dx = d === 0 ? (beast.serial % 2 === 0 ? 1 : -1) : beast.x - hero.x;
  const dz = d === 0 ? 0 : beast.z - hero.z;
  const len = d || 1;
  insideField(world, beast.x + Math.round((dx * step) / len), beast.z + Math.round((dz * step) / len), point);
  beast.x = point.x;
  beast.z = point.z;
  beast.cell = -1;
  beast.mode = "leave";
}

export function moveSurvivalBeast(world: World, beast: BeastState, act: BeastActDef): void {
  const h = nearest[beast.slot] ?? -1;
  const hero = world.heroes?.[h];
  if (!hero) return;
  // TargetRef still describes legacy formation targets; survival never consults it.
  beast.target = null;
  const step = Math.round(beast.speedPm / 1000);
  const d = isqrt(dist2(beast.x, beast.z, hero.x, hero.z));
  const flying = speciesDef(beast.species).flying, wall = beast.species === "nham-vien" ? null : wallBefore(world, beast, hero);
  if (wall) return walkToWall(world, beast, wall, step, flying ? "dive" : "bite");
  if (flying) {
    beast.mode = stepToward(beast, hero, step, mmToU(act.rangeMm)) ? "dive" : "walk";
    if (beast.mode === "dive") beast.speedPm = 0;
    if (world.arena) insideField(world, beast.x, beast.z, beast);
    return;
  }
  if (beast.species === "nham-vien") {
    const rule = SURVIVAL.beasts.nhamVien;
    if (beast.mode === "leave" && beast.modeUntil > world.tick) {
      retreat(world, beast, hero, step, d);
    } else if (d < mmToU(rule.retreatUnderMm)) {
      beast.modeUntil = world.tick + msToTicks(rule.retreatMs);
      retreat(world, beast, hero, step, d);
    } else if (d > mmToU(rule.keepMaxMm)) {
      stepToward(beast, hero, step, mmToU(rule.keepMaxMm));
      beast.mode = "walk";
    } else if (d < mmToU(rule.keepMinMm)) {
      retreat(world, beast, hero, Math.min(step, mmToU(rule.keepMinMm) - d), d);
    } else {
      beast.mode = "throw";
      beast.speedPm = 0;
    }
    if (world.arena) insideField(world, beast.x, beast.z, beast);
    return;
  }
  const claim = world.survival?.claims[beast.slot];
  if (claim && claim.slot >= 0) {
    slotPoint(hero, claim.slot, world);
    beast.mode = stepToward(beast, point, step, 0) ? "bite" : "walk";
    if (beast.mode === "bite") beast.speedPm = 0;
    if (world.arena) insideField(world, beast.x, beast.z, beast);
    return;
  }
  const radius = mmToU(SEEK.outerRingMm);
  beast.mode = "walk";
  if (d > radius + step) {
    stepToward(beast, hero, step, radius);
  } else if (d < radius - step) {
    retreat(world, beast, hero, step, d);
    beast.mode = "walk";
  } else {
    // Slow tangential orbit, projected back onto the outer circle every tick.
    const dx = d === 0 ? 1 : beast.x - hero.x;
    const dz = d === 0 ? 0 : beast.z - hero.z;
    const len = d || 1;
    const tangent = Math.round(step / 4) * (beast.serial % 2 === 0 ? 1 : -1);
    const x = Math.round((dx * radius - dz * tangent) / len);
    const z = Math.round((dz * radius + dx * tangent) / len);
    const ringD = isqrt(x * x + z * z) || 1;
    beast.x = hero.x + Math.round((x * radius) / ringD);
    beast.z = hero.z + Math.round((z * radius) / ringD);
    beast.cell = -1;
  }
  insideField(world, beast.x, beast.z, beast);
}

export function separationRadiusU(beast: BeastState): number {
  return mmToU(beast.tier === "swarm" ? SEEK.separationMm.swarm : beast.tier === "small" ? SEEK.separationMm.small : SEEK.separationMm.medium);
}

function sharesCell(world: World, a: BeastState, b: BeastState): boolean {
  if (a.tier !== "swarm" || b.tier !== "swarm" || a.cluster < 0 || a.cluster !== b.cluster) return false;
  const ca = world.survival!.claims[a.slot]!;
  const cb = world.survival!.claims[b.slot]!;
  return ca.slot >= 0 && ca.hero === cb.hero && ca.slot === cb.slot;
}

function pinned(world: World, beast: BeastState): boolean {
  if (pressureHeld(world, beast)) return true;
  if (beast.mode !== "bite") return false;
  const claim = world.survival!.claims[beast.slot]!;
  const hero = world.heroes?.[claim.hero];
  if (!hero || claim.slot < 0) return false;
  slotPoint(hero, claim.slot, world);
  return beast.x === point.x && beast.z === point.z;
}

/** A ring owner blocked by a settled bite slides toward its cell around the hero. */
function slideOwner(world: World, beast: BeastState, pass: number): void {
  const claim = world.survival!.claims[beast.slot]!;
  if (claim.slot < 0 || beast.speedPm <= 0 || slid[beast.slot] === pass) return;
  const hero = world.heroes![claim.hero]!;
  slotPoint(hero, claim.slot, world);
  const dx = beast.x - hero.x;
  const dz = beast.z - hero.z;
  const d = isqrt(dx * dx + dz * dz);
  if (d === 0) return;
  const cross = dx * (point.z - hero.z) - dz * (point.x - hero.x);
  const direction = cross === 0 ? (beast.serial % 2 === 0 ? 1 : -1) : cross > 0 ? 1 : -1;
  const move = Math.round(beast.speedPm / 2000) * direction;
  insideField(world, beast.x - Math.round((dz * move) / d), beast.z + Math.round((dx * move) / d), beast);
  slid[beast.slot] = pass;
}

/** At most eight distinct neighbours per beast; relax the same contact graph four times. */
export function separateSurvivalBeasts(world: World): void {
  if (!world.survival) return;
  const list = world.beasts.list;
  const cell = mmToU(SEEK.gridCellMm);
  const field = arenaBounds(world.stage);
  const minX = mmToU(field.minXMm);
  const minZ = mmToU(field.minZMm);
  const columns = Math.floor(mmToU(field.maxXMm - field.minXMm) / cell) + 1;
  const rows = Math.floor(mmToU(field.maxZMm - field.minZMm) / cell) + 1;
  heads.length = columns * rows;
  heads.fill(-1);
  contacts.length = list.length;
  contacts.fill(0);
  slid.length = list.length;
  slid.fill(-1);
  // Keep the backing stores. Only the prefixes written this tick are read.
  let pairs = 0;
  // Reverse insertion makes every bucket traverse increasing pool slot.
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const b = list[i]!;
    radii[i] = ground(b) ? separationRadiusU(b) : 0;
    if (radii[i] === 0) continue;
    const x = Math.floor((b.x - minX) / cell);
    const z = Math.floor((b.z - minZ) / cell);
    const bucket = z * columns + x;
    next[i] = heads[bucket]!;
    heads[bucket] = i;
  }
  for (const a of list) {
    if (radii[a.slot] === 0) continue;
    const gx = Math.floor((a.x - minX) / cell);
    const gz = Math.floor((a.z - minZ) / cell);
    // The list and each bucket advance in slot order. Pop this slot even
    // if its contacts are full: later slots only consider higher ones.
    heads[gz * columns + gx] = next[a.slot]!;
    if (contacts[a.slot]! >= SEEK.maxNeighbours) continue;
    let count = 0;
    for (let z = Math.max(0, gz - 1); z <= Math.min(rows - 1, gz + 1); z += 1) {
      for (let x = Math.max(0, gx - 1); x <= Math.min(columns - 1, gx + 1); x += 1) {
        for (let j = heads[z * columns + x]!; j >= 0; j = next[j]!) {
          // Buckets are slot-ordered. Later entries cannot displace our eight lowest slots.
          if (count === SEEK.maxNeighbours && j >= neighbours[count - 1]!) break;
          if (contacts[j]! >= SEEK.maxNeighbours) continue;
          const b = list[j]!;
          if (sharesCell(world, a, b)) continue;
          const radius = radii[a.slot]! + radii[b.slot]!;
          if (dist2(a.x, a.z, b.x, b.z) >= radius * radius) continue;
          // Keep only the first eight slots across all nine buckets.
          let at = 0;
          while (at < count && neighbours[at]! < j) at += 1;
          if (at >= SEEK.maxNeighbours) continue;
          const end = Math.min(count, SEEK.maxNeighbours - 1);
          for (let k = end; k > at; k -= 1) neighbours[k] = neighbours[k - 1]!;
          neighbours[at] = j;
          if (count < SEEK.maxNeighbours) count += 1;
        }
      }
    }
    for (let k = 0; k < count; k += 1) {
      const j = neighbours[k]!;
      if (contacts[a.slot]! >= SEEK.maxNeighbours) break;
      pairA[pairs] = a.slot;
      pairB[pairs] = j;
      pairs += 1;
      contacts[a.slot] = contacts[a.slot]! + 1;
      contacts[j] = contacts[j]! + 1;
    }
  }
  for (let pass = 0; pass < 4; pass += 1) {
    for (let i = 0; i < pairs; i += 1) {
      const a = list[pairA[i]!]!;
      const b = list[pairB[i]!]!;
      let dx = b.x - a.x;
      let dz = b.z - a.z;
      const distance = isqrt(dx * dx + dz * dz);
      let d = distance;
      const radius = radii[a.slot]! + radii[b.slot]!;
      if (d >= radius) continue;
      const fixedA = pinned(world, a);
      const fixedB = pinned(world, b);
      if (fixedA && fixedB) continue;
      if (d === 0) {
        const direction = (a.serial + b.serial) % SEEK.innerSlots;
        dx = RING_X[direction]!;
        dz = RING_Z[direction]!;
        d = isqrt(dx * dx + dz * dz);
      }
      const overlap = radius - distance + 2;
      const hasA = world.survival.claims[a.slot]!.slot >= 0;
      const hasB = world.survival.claims[b.slot]!.slot >= 0;
      // Waiting beasts yield to an approaching ring owner; a settled bite always stays fixed.
      const yieldB = fixedA || (!fixedB && hasA && !hasB);
      const yieldA = fixedB || (!fixedA && hasB && !hasA);
      const pushA = yieldB ? 0 : yieldA ? overlap : Math.floor(overlap / 2);
      const pushB = yieldA ? 0 : overlap - pushA;
      if (pushA > 0) {
        insideField(world, a.x - Math.round((dx * pushA) / d), a.z - Math.round((dz * pushA) / d), a);
        a.cell = -1;
      }
      if (pushB > 0) {
        insideField(world, b.x + Math.round((dx * pushB) / d), b.z + Math.round((dz * pushB) / d), b);
        b.cell = -1;
      }
      if (fixedA) slideOwner(world, b, pass);
      if (fixedB) slideOwner(world, a, pass);
    }
  }
}
