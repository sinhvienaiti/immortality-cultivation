import { beginFilm, cancelFilm } from "./skill-films";
/**
 * Myriad Swords (lab v13 round 1, approved 22/12/2026): a wheel of swords fills behind the hero, 26 of them leave it one by
 * one, the rest merge into one great sword that lands at tick 315. The sim owns who each sword goes for and what it does; the
 * view draws from the `van-*` events only. Every tick and size is the film's, in every mode: no card or mode scales the radii.
 *
 * Damage is planned before quality, element and cards, in thousandths of an HP (one sword's part for one foe is a few HP), and
 * charged to the pools in the same unit, so a better typed word or a card raises the caps with the blow (like landVolley). Only
 * the 60 % swarm-cluster rule is an absolute HP limit; the small swords may use 40 % of it and the great one the rest.
 */
import { VAN_KIEM } from "../content/data/van-kiem";
import { STRENGTH } from "../content/rules";
import type { BeastRef, BeastState, CardWordEffect, Cast, Grade, PointU, SkillDef, VanFx, World } from "../content/types";
import { areaClusterLeft, areaVictims, beastByRef, createAreaHit, clusterHits, splitLimit, damageBeast, scaleHit, type AreaHit } from "./combat";
import { emit } from "./events";
import { dist2, isqrt, mmToU, mulDiv, mulDivSym, U_PER_MM, uToM, within } from "./fixed";
import { postureHit } from "./posture";
import { pushBeast } from "./survival-seek";
import { speciesDef } from "./targeting";

const EFFECT = VAN_KIEM.effect;
/** The great sword's `k` in the events; the small ones are 0–25. */
export const VAN_GREAT_K = EFFECT.swords.length;
/** The small swords' part of a cluster's 60 %. */
const SMALL_CLUSTER_PCT = 40;
/** Faster than this (mm/s = u a tick) is a shove or a leap, not a walk: the aim does not lead it. */
const LEAD_MAX_U = 5000;
/** The score of an aim point is the lab's × 20 000 (metres become mm); the repeat penalty is heavier for the last six swords. */
const RECENT = 6;

/** What a sword aimed at: a foe of the lab's zone, else the nearest on any side, else the default point. */
export const VAN_AIM = { zone: 0, nearest: 1, none: 2 } as const;

export interface VanSword {
  readonly foe: BeastRef | null;
  readonly aim: 0 | 1 | 2;
  /** Follows the foe until the sword is shot, then fixed. */
  at: PointU;
  /** Where the foe stood a tick ago. */
  seen: PointU;
  /** Unit heading × 1e6, set when it is shot. */
  dirX1e6: number;
  dirZ1e6: number;
}
export interface VanCast {
  legacy?: { spent: number; bossSpent: Record<number, number> };
  readonly id: number;
  readonly castTick: number;
  readonly seat: number;
  readonly grade: Grade;
  readonly card?: CardWordEffect;
  readonly origin: PointU;
  /** swords[k]: small sword k, from its draw tick on. */
  readonly swords: VanSword[];
  /** The great sword's point, from the merge tick on. */
  great: PointU | null;
  /** Spent before quality and cards, mHP: by the small swords, and by the whole cast on each boss. */
  spent: number;
  readonly bossSpent: Record<number, number>;
  /** HP deferred on each swarm member when small blades fund floor contacts. */
  deferred?: Record<number, number>;
  paid?: Record<number, number>;
  readonly smallArea: AreaHit;
  readonly greatArea: AreaHit;
}
declare module "../content/types" {
  interface SkillsState { vanKiem?: VanCast[] }
}

const mmOf = (u: number): number => Math.round(u / U_PER_MM) + 0;

/** Its own integer hash: never advances the combat, ai or crit streams. */
function vanHash(seed: number, castId: number, k: number, serial: number): number {
  let h = (seed ^ 0x76616e6b) >>> 0;
  for (const n of [castId, k, serial]) {
    h = Math.imul(h ^ n, 0x85ebca6b) >>> 0;
    h = (h ^ (h >>> 13)) >>> 0;
  }
  h = Math.imul(h ^ (h >>> 16), 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

/** The hero now (survival), else where the word was cast. */
function heroNow(world: World, seat: number, origin: PointU): PointU {
  const hero = world.heroes?.[world.seats.findIndex((row) => row.seat === seat)] ?? origin;
  return { x: hero.x, z: hero.z };
}

function vanEvent(world: World, state: VanCast, from: PointU, to: PointU, van: VanFx, count = 0): void {
  emit(world, { type: "skill-fx", seat: state.seat, skill: VAN_KIEM.id, stage: van.stage, x: uToM(from.x), z: uToM(from.z), toX: uToM(to.x), toZ: uToM(to.z), count, van });
}

/** The seat's swords are still out: a second cast is refused as "busy" (cast-skill.ts). */
export const vanKiemBusy = (world: World, seat: number): boolean => world.skills.vanKiem?.some((cast) => cast.seat === seat) === true;

/** The seat is free and a foe stands within 17 m of the hero. */
export function canCastVanKiem(world: World, seat: number, origin: PointU): boolean {
  const hero = heroNow(world, seat, origin);
  return !vanKiemBusy(world, seat) && areaVictims(world, hero.x, hero.z, mmToU(EFFECT.acquireMm)).length > 0;
}

export function resolveVanKiem(world: World, cast: Cast, def: SkillDef): boolean {
  if (def.effect.kind !== "van-kiem" || !canCastVanKiem(world, cast.seat, cast.origin)) return false;
  const origin = heroNow(world, cast.seat, cast.origin);
  const state: VanCast = {
    id: world.skills.nextId++, castTick: world.tick, seat: cast.seat, grade: cast.quality, ...(cast.card ? { card: cast.card } : {}),
    origin, swords: [], great: null, spent: 0, bossSpent: {}, smallArea: createAreaHit(), greatArea: createAreaHit(),
  };
  (world.skills.vanKiem ??= []).push(state);
  beginFilm(world, state.seat, state.id, "van-kiem");
  vanEvent(world, state, origin, origin, { stage: "van-charge", castId: state.id, castTick: state.castTick, x: mmOf(origin.x), z: mmOf(origin.z) }, VAN_GREAT_K);
  return true;
}

// ── Aim ────────────────────────────────────────────────────────────────────

/** Small sword k picks its foe at its draw tick. */
function aimSmall(world: World, state: VanCast, k: number, hero: PointU): VanSword {
  const [, , , side, dxMm, dzMm] = EFFECT.swords[k]!;
  const live = world.beasts.list.filter((beast) => beast.alive);
  const crowdU = mmToU(EFFECT.aimClusterMm), northU = hero.z - mmToU(EFFECT.aimNorthMm);
  let best: BeastState | null = null, bestScore = 0, near: BeastState | null = null, nearMm = 0;
  for (const beast of live) {
    const d = isqrt(dist2(beast.x, beast.z, hero.x, hero.z)), mm = mmOf(d);
    if (mm >= EFFECT.aimAnyMinMm && mm <= EFFECT.aimMaxMm && (near === null || mm < nearMm || (mm === nearMm && beast.serial < near.serial))) { near = beast; nearMm = mm; }
    if (mm < EFFECT.aimMinMm || mm > EFFECT.aimMaxMm || beast.z > northU) continue;
    let crowd = 0;
    for (const other of live) if (within(other.x, other.z, beast.x, beast.z, crowdU)) crowd += 1;
    const x = mmOf(beast.x - hero.x);
    let score = 32_000 * crowd - 5 * Math.abs(mm - EFFECT.aimPreferMm) - (side === 0 ? 16 * Math.abs(x) : 44 * Math.max(0, 3500 - side * x))
      + vanHash(world.seed, state.id, k, beast.serial) % 40_001;
    for (let j = 0; j < k; j += 1) {
      const other = state.swords[j]!.at, gap = mmOf(isqrt(dist2(beast.x, beast.z, other.x, other.z)));
      if (gap < EFFECT.aimRepeatMm) score -= (EFFECT.aimRepeatMm - gap) * (k - j < RECENT ? 44 : 18);
    }
    if (best === null || score > bestScore || (score === bestScore && beast.serial < best.serial)) { best = beast; bestScore = score; }
  }
  const foe = best ?? near;
  const at = foe === null ? { x: hero.x + mmToU(dxMm), z: hero.z + mmToU(dzMm) } : { x: foe.x, z: foe.z };
  return { foe: foe === null ? null : { slot: foe.slot, serial: foe.serial }, aim: best !== null ? VAN_AIM.zone : near !== null ? VAN_AIM.nearest : VAN_AIM.none, at, seen: { ...at }, dirX1e6: 0, dirZ1e6: 0 };
}

/** Until it is shot the aim closes on where the foe will stand when the sword lands, 30 % of the way a tick. */
function follow(world: World, sword: VanSword, ticksLeft: number): void {
  const beast = sword.foe === null ? null : beastByRef(world, sword.foe);
  if (beast === null) return;
  const vx = beast.x - sword.seen.x, vz = beast.z - sword.seen.z;
  sword.seen = { x: beast.x, z: beast.z };
  if (vx * vx + vz * vz > LEAD_MAX_U * LEAD_MAX_U) return;
  sword.at = { x: sword.at.x + mulDivSym(beast.x + vx * ticksLeft - sword.at.x, EFFECT.followPm, 1000), z: sword.at.z + mulDivSym(beast.z + vz * ticksLeft - sword.at.z, EFFECT.followPm, 1000) };
}

/**
 * The great sword picks once: the thickest crowd of the ring 7–9.6 m round the hero; between equals the lab's score
 * (near the middle, near 8.4 m). The small swords throw most foes out of that ring (measured: it was empty in nearly every
 * cast of the bots), so with nobody in it the sword still lands 7–9.6 m away, on the side where its blast catches most foes,
 * a boss before any crowd. No foe in reach at all: straight ahead.
 */
function aimGreat(world: World, hero: PointU): PointU {
  const crowdU = mmToU(EFFECT.bigClusterMm), blastU = mmToU(EFFECT.bigRadiusMm);
  let best: PointU | null = null, bestScore = 0, bestSerial = 0, bestInRing = false;
  for (const beast of world.beasts.list) {
    if (!beast.alive) continue;
    const dx = beast.x - hero.x, dz = beast.z - hero.z, d = isqrt(dx * dx + dz * dz), mm = mmOf(d);
    const inRing = mm >= EFFECT.bigMinMm && mm <= EFFECT.bigMaxMm;
    if (d === 0 || (bestInRing && !inRing) || mm > EFFECT.bigMaxMm + EFFECT.bigRadiusMm) continue;
    const reach = mm < EFFECT.bigMinMm ? EFFECT.bigMinMm : EFFECT.bigMaxMm;
    const at = inRing ? { x: beast.x, z: beast.z } : { x: hero.x + mulDivSym(dx, mmToU(reach), d), z: hero.z + mulDivSym(dz, mmToU(reach), d) };
    // Only the score matters here. Sort actual victims once, on impact.
    const radius = inRing ? crowdU : blastU;
    let count = 0, hasBoss = false;
    for (const foe of world.beasts.list) {
      if (!foe.alive || !within(foe.x, foe.z, at.x, at.z, radius)) continue;
      count += 1;
      if (foe.boss) hasBoss = true;
    }
    const score = 1_000_000 * (count + (!inRing && hasBoss ? 1000 : 0)) - 9 * Math.abs(mmOf(at.x - hero.x)) - 7 * Math.abs((inRing ? mm : reach) - EFFECT.bigDefaultMm);
    if (best !== null && inRing === bestInRing && (score < bestScore || (score === bestScore && beast.serial >= bestSerial))) continue;
    best = at; bestScore = score; bestSerial = beast.serial; bestInRing = inRing;
  }
  return best ?? { x: hero.x, z: hero.z - mmToU(EFFECT.bigDefaultMm) };
}

// ── Blows ──────────────────────────────────────────────────────────────────

/** `w100` in mHP before quality, element and cards. */
const milli = (world: World, w100: number): number => mulDiv(mulDiv(w100 * STRENGTH.wHp, world.gPm, 100), world.survival ? EFFECT.survivalDamagePm : 1000, 1000);

/** First contact with a cluster by either blow: its 60 % now, 40 for the small swords and 60 for the great one. */
function primeCluster(world: World, state: VanCast, beast: BeastState): void {
  if (beast.cluster < 0 || state.smallArea.clusters.includes(beast.cluster)) return;
  const whole = areaClusterLeft(world, createAreaHit(), beast.cluster), small = Math.floor(whole * SMALL_CLUSTER_PCT / 100);
  state.smallArea.clusters.push(beast.cluster); state.smallArea.left.push(small);
  state.greatArea.clusters.push(beast.cluster); state.greatArea.left.push(whole - small);
}

/** The body can be thrown. */
const movable = (beast: BeastState): boolean => beast.alive && !beast.boss && beast.tier !== "general";

/** Throws a foe along (dx, dz), never into the hero's own 4 m nor through him; returns the way asked for, mm. */
function throwAlong(world: World, beast: BeastState, dx: number, dz: number, pushMm: number, hero: PointU): number {
  const length = isqrt(dx * dx + dz * dz);
  if (length === 0) return 0;
  let push = mmToU(pushMm);
  const hx = hero.x - beast.x, hz = hero.z - beast.z, along = mulDivSym(hx * dx + hz * dz, 1, length);
  if (along > 0) {
    const ring = mmToU(EFFECT.clearWithinMm), aside2 = Math.max(0, hx * hx + hz * hz - along * along);
    if (aside2 < ring * ring) push = Math.max(0, Math.min(push, along - isqrt(ring * ring - aside2)));
  }
  if (push > 0) pushBeast(world, beast, { x: beast.x - dx, z: beast.z - dz }, push);
  return mmOf(push);
}

/** Damage of one blow over `victims`, nearest first; `pool` mHP shared evenly, what one foe cannot take goes to the next. Returns what it spent. */
function strike(world: World, state: VanCast, victims: readonly BeastState[], great: boolean, pool: number, k = VAN_GREAT_K): number {
  const each = milli(world, great ? EFFECT.bigW100 : EFFECT.smallW100), bossCap = milli(world, great ? EFFECT.bossCapW100 : Math.min(EFFECT.smallBossCapW100, EFFECT.bossCapW100));
  const even = world.header.evenHits === 1;
  const old = even ? state.legacy ??= { spent: 0, bossSpent: {} } : undefined;
  const room = (beast: BeastState, legacy = false): number => {
    if (!beast.boss) return each;
    const left = Math.max(0, bossCap - ((legacy ? old! : state).bossSpent[beast.serial] ?? 0));
    if (legacy || !even || great) return Math.min(each, left);
    // Count swords already in the air at their actual aim. Undrawn swords
    // will still seek a lone boss, but may seek the surrounding crowd instead.
    let contacts = 1;
    for (let j = k + 1; j < VAN_GREAT_K; j++) {
      const at = state.swords[j]?.at;
      if (at ? within(beast.x, beast.z, at.x, at.z, mmToU(EFFECT.smallRadiusMm))
        : !world.beasts.list.some(b => b.alive && !b.boss)) contacts++;
    }
    return Math.min(each, splitLimit("van-kiem", bossCap, left, contacts));
  };
  const takers = even ? victims : victims.filter((beast) => room(beast) > 0);
  let left = pool;
  // A sword unlocks the same fraction of the old pool regardless of the
  // new boss split. Exhausted bosses did not count in the old divisor.
  let oldLeft = old && !great ? Math.max(0, pool + state.spent - old.spent) : pool;
  let oldCount = old ? victims.filter(b => room(b, true) > 0).length : 0;
  const future = new Map<number, number>();
  if (even && !great) for (const b of world.beasts.list) {
    if (!b.alive || b.cluster < 0 || !victims.some(v => v.cluster === b.cluster)) continue;
    // Each shove moves the swarm out of acquisition range. Reserve the
    // remaining small sword contacts up to the outer edge of the last disc.
    const distance = mmOf(isqrt(dist2(b.x, b.z, state.origin.x, state.origin.z)));
    const more = Math.max(0, Math.ceil((EFFECT.aimMaxMm + EFFECT.smallRadiusMm - distance) / EFFECT.smallPushMm));
    // Already released blades can still reach a cluster as it crosses a
    // disc. Allow one final contact for each shove across its diameter.
    const crossing = Math.ceil(2 * EFFECT.smallRadiusMm / EFFECT.smallPushMm);
    future.set(b.cluster, (future.get(b.cluster) ?? 0) + Math.min(more + crossing, VAN_GREAT_K - k - 1));
  }
  if (great && state.paid && state.deferred) {
    // The large blade has its own allowance, but unused HP on a survivor
    // can already have paid for small contacts on other members. Bound
    // the final front by what the original swarm could still give.
    const room = state.greatArea.floorRoom ??= {};
    const old = new Map<number, number>();
    for (const b of world.beasts.list) {
      if (b.cluster < 0 || state.paid[b.cluster] === undefined) continue;
      const saved = state.deferred[b.serial] ?? 0;
      old.set(b.cluster, (old.get(b.cluster) ?? state.paid[b.cluster]!) + saved +
        (takers.includes(b) ? Math.max(0, b.hp - saved) : 0));
    }
    for (const [cluster, potential] of old)
      room[cluster] = Math.max(0, Math.floor(potential * 6 / 5) - state.paid[cluster]!);
  }
  for (let i = 0; i < takers.length && (even || left > 0); i += 1) {
    const beast = takers[i]!;
    if (!beast.alive) continue; // A card effect of an earlier body took it down.
    const element = speciesDef(beast.species).element;
    const scaled = (p: number): number => scaleHit(world, state.seat, p, state.grade, "slot5", element, state.card, beast);
    const oldRoom = old ? room(beast, true) : 0;
    const oldShare = oldRoom ? Math.min(oldRoom, Math.ceil(oldLeft / oldCount--)) : 0;
    const oldFull = oldShare ? scaled(oldShare) : 0;
    const deferred = state.deferred?.[beast.serial] ?? 0;
    const legacy = old ? { dealt: 0, limit: deferred > 0 ? Math.max(0, beast.hp - deferred) : undefined, amount: Math.floor(oldFull / 1000) ||
      (oldRoom && scaled(Math.min(oldRoom, oldLeft)) >= 1000 ? 1 : 0) } : undefined;
    const share = Math.min(room(beast), Math.ceil(left / (takers.length - i))), full = scaled(share);
    let amount = Math.floor(full / 1000);
    // A share under 1 HP still lands as 1 while the pool and the boss's allowance hold one.
    if (amount === 0) amount = scaled(Math.min(room(beast), left)) >= 1000 ? 1 : 0;
    if (amount === 0 && !even) continue;
    primeCluster(world, state, beast);
    const dealt = damageBeast(world, beast, amount || Math.max(1, Math.floor(scaled(each) / 1000)), "typed", {
      legacy, limit: amount ? undefined : 0, clusterHits: clusterHits(takers, i), clusterReserve: future.get(beast.cluster), seat: state.seat, source: "slot5", skill: "van-kiem", grade: state.grade, scaled: true, area: great ? state.greatArea : state.smallArea, card: state.card });
    if (!great && legacy && beast.cluster >= 0) {
      const paid = state.paid ??= {};
      paid[beast.cluster] = (paid[beast.cluster] ?? 0) + dealt;
      if (legacy.dealt !== dealt) (state.deferred ??= {})[beast.serial] = deferred + legacy.dealt - dealt;
    }
    if (old && legacy && legacy.dealt > 0) {
      const cost = Math.min(oldLeft, Math.ceil(oldShare * Math.min(legacy.dealt, legacy.amount) * 1000 / oldFull));
      oldLeft -= cost;
      if (!great) old.spent += cost;
      if (beast.boss) old.bossSpent[beast.serial] = (old.bossSpent[beast.serial] ?? 0) + cost;
    }
    if (!amount) continue;
    // Charged by what the blow really took; a broken foe's × 1.5 comes on top of the caps, as for every skill.
    const spent = Math.min(left, Math.ceil(share * Math.min(dealt, amount) * 1000 / full));
    left -= spent;
    if (beast.boss) state.bossSpent[beast.serial] = (state.bossSpent[beast.serial] ?? 0) + spent;
  }
  return pool - left;
}

interface Shoved { readonly beast: BeastState; readonly from: PointU; pushMm: number }

function hitEvents(world: World, state: VanCast, k: number, shoved: readonly Shoved[]): void {
  for (const { beast, from, pushMm } of shoved) vanEvent(world, state, from, beast, { stage: "van-hit", castId: state.id, castTick: state.castTick, k,
    beast: { slot: beast.slot, serial: beast.serial }, x: mmOf(from.x), z: mmOf(from.z), toX: mmOf(beast.x), toZ: mmOf(beast.z), pushMm });
}

function landSmall(world: World, state: VanCast, k: number, hero: PointU): void {
  const sword = state.swords[k]!, { at } = sword;
  const victims = areaVictims(world, at.x, at.z, mmToU(EFFECT.smallRadiusMm));
  vanEvent(world, state, hero, at, { stage: "van-impact", castId: state.id, castTick: state.castTick, k, x: mmOf(at.x), z: mmOf(at.z), radiusMm: EFFECT.smallRadiusMm }, victims.length);
  // Each sword opens 1/26 more of the pool, so a crowd at the first swords never leaves the later ones empty.
  const open = Math.floor(milli(world, EFFECT.smallCapW100) * (k + 1) / VAN_GREAT_K) - state.spent;
  state.spent += strike(world, state, victims, false, Math.max(0, open), k);
  const shoved = victims.map((beast): Shoved => ({ beast, from: { x: beast.x, z: beast.z }, pushMm: 0 }));
  for (const row of shoved) if (movable(row.beast)) row.pushMm = throwAlong(world, row.beast, sword.dirX1e6, sword.dirZ1e6, EFFECT.smallPushMm, hero);
  hitEvents(world, state, k, shoved);
}

function landGreat(world: World, state: VanCast, hero: PointU): void {
  const at = state.great!, victims = areaVictims(world, at.x, at.z, mmToU(EFFECT.bigRadiusMm));
  vanEvent(world, state, hero, at, { stage: "van-impact", castId: state.id, castTick: state.castTick, k: VAN_GREAT_K, x: mmOf(at.x), z: mmOf(at.z), radiusMm: EFFECT.bigRadiusMm }, victims.length);
  strike(world, state, victims, true, milli(world, EFFECT.bigCapW100), VAN_GREAT_K);
  const shoved = victims.map((beast): Shoved => ({ beast, from: { x: beast.x, z: beast.z }, pushMm: 0 }));
  for (const row of shoved) {
    const { beast } = row;
    postureHit(world, beast, EFFECT.posture, "slot5");
    if (!movable(beast)) continue;
    let dx = beast.x - at.x, dz = beast.z - at.z;
    if (dx === 0 && dz === 0) { dx = at.x - hero.x; dz = at.z - hero.z; }
    row.pushMm = throwAlong(world, beast, dx, dz, EFFECT.bigPushMm, hero);
  }
  // Then the ground round the hero, whoever stands there.
  for (const beast of world.beasts.list) {
    if (!movable(beast) || !within(beast.x, beast.z, hero.x, hero.z, mmToU(EFFECT.clearWithinMm))) continue;
    pushBeast(world, beast, hero, mmToU(EFFECT.clearPushMm));
    const row = shoved.find((item) => item.beast === beast);
    if (row !== undefined) row.pushMm += EFFECT.clearPushMm;
  }
  hitEvents(world, state, VAN_GREAT_K, shoved);
}

/** One tick of every cast. A fallen hero does not stop the swords; the end of the match does (cancelVanKiem). */
export function stepVanKiem(world: World): void {
  const casts = world.skills.vanKiem;
  if (casts === undefined) return;
  let keep = 0;
  for (const state of casts) {
    const age = world.tick - state.castTick, hero = heroNow(world, state.seat, state.origin), id = { castId: state.id, castTick: state.castTick };
    for (let k = 0; k < VAN_GREAT_K; k += 1) {
      const [draw, fire, hit] = EFFECT.swords[k]!;
      if (age < draw) break; // Drawn in the order of the table.
      if (age === draw) {
        const sword = state.swords[k] = aimSmall(world, state, k, hero);
        vanEvent(world, state, hero, sword.at, { stage: "van-pull", ...id, k, x: mmOf(sword.at.x), z: mmOf(sword.at.z) });
      } else if (age < fire) follow(world, state.swords[k]!, hit - age);
      else if (age === fire) {
        const sword = state.swords[k]!, dx = sword.at.x - hero.x, dz = sword.at.z - hero.z, length = isqrt(dx * dx + dz * dz);
        sword.dirX1e6 = length === 0 ? 0 : mulDivSym(dx, 1_000_000, length);
        sword.dirZ1e6 = length === 0 ? -1_000_000 : mulDivSym(dz, 1_000_000, length);
        vanEvent(world, state, hero, sword.at, { stage: "van-fire", ...id, k, x: mmOf(sword.at.x), z: mmOf(sword.at.z), dirX1e6: sword.dirX1e6, dirZ1e6: sword.dirZ1e6 });
      } else if (age === hit) landSmall(world, state, k, hero);
    }
    if (age === EFFECT.mergeTick) {
      state.great = aimGreat(world, hero);
      vanEvent(world, state, hero, state.great, { stage: "van-merge", ...id, x: mmOf(state.great.x), z: mmOf(state.great.z) });
    }
    if (age === EFFECT.hitTick) landGreat(world, state, hero);
    if (age >= EFFECT.endTick) vanEvent(world, state, hero, state.great!, { stage: "van-end", ...id });
    else casts[keep++] = state;
  }
  casts.length = keep;
}

/** Match over. What has not landed never will and says so; after the great blow the view keeps its aftermath (no event). */
export function cancelVanKiem(world: World): void {
  const casts = world.skills.vanKiem;
  if (casts === undefined) return;
  for (const state of casts) cancelFilm(world, state.id);
  for (const state of casts) if (world.tick - state.castTick < EFFECT.hitTick)
    vanEvent(world, state, state.origin, state.great ?? state.origin, { stage: "van-end", castId: state.id, castTick: state.castTick, cancelled: true });
  casts.length = 0;
}
