/**
 * Crescent Barrage w1 (lab build approved 16/12/2026): six wide curved sweeps,
 * the sixth a giant. The sim owns when each sweep launches, where from and
 * whom its curved edge passes; the view draws the same curve from the same
 * clock. Runs and widths are integer tables of the lab's formulas at 60 Hz
 * (tests/sim/crescent-barrage.test.ts checks them against the formulas).
 */
import { spreadPct } from "../content/even-hits";
import { skillById } from "../content/data/skill-registry";
import { SURVIVAL } from "../content/rules";
import type { BeastState, CardWordEffect, Cast, Grade, PointU, SimEvent, SkillEffect, SkillId, World } from "../content/types";
import { areaClusterLeft, createAreaHit, evenShare, damageBeast, scaleHit, wHpOf, type AreaHit } from "./combat";
import { emit } from "./events";
import { isqrt, mmToU, mulDiv, mulDivSym, uToM } from "./fixed";
import { pushBeast } from "./survival-seek";
import { primeGradedArea, speciesDef } from "./targeting";

const W1: SkillId = "nguyet-nhan-lien-hoan";
type Effect = Extract<SkillEffect, { kind: "crescent-barrage" }>;
type FxCrescent = NonNullable<Extract<SimEvent, { type: "skill-fx" }>["crescent"]>;
interface Blade {
  focus?: { pool: number; share: number; extra: number };
  legacy?: { pool: number; share: number; extra: number };
  readonly index: number;
  readonly heavy: boolean;
  readonly angleMdeg: number;
  readonly launchTick: number;
  /** Unit heading × 1e6, fixed at the cast. */
  readonly dirX1e6: number;
  readonly dirZ1e6: number;
  readonly widthMm: number;
  /** The hero's place at the launch tick; null until then. */
  at: PointU | null;
  /** Flight age (ticks) of the last step, −1 before the first. */
  age: number;
  /** HP this sweep may still deal, the most one beast takes from it, and how many beasts take the odd HP on top. */
  pool: number;
  share: number;
  extra: number;
  readonly victims: number[];
}
export interface CrescentCast {
  legacy?: { dealt: number; hp: Record<number, number> };
  /** A self of the hero casts it (mirror.ts): which, and where it stands from him. */
  readonly echo?: Cast["echo"];
  /** Absent: Crescent Barrage w1. */
  readonly skill?: SkillId;
  readonly slotDamagePm?: number;
  readonly slotSizePm?: number;
  readonly gradeDamagePm?: number;
  readonly gradeSizePm?: number;
  readonly card?: CardWordEffect;
  readonly id: number;
  readonly tick: number;
  readonly seat: number;
  readonly grade: Grade;
  /** One uniform scale of the whole picture; 1000 = the lab's size. */
  readonly sizePm: number;
  readonly origin: PointU;
  readonly blades: Blade[];
  readonly beasts: number[];
  readonly beastHp: number[];
  readonly area: AreaHit;
  dealt: number;
}
declare module "../content/types" {
  interface SkillsState { crescents?: CrescentCast[] }
}

/** Unit rotations × 1e6 of the approved angles. No runtime trig enters the deterministic core. */
const ROTATIONS: Readonly<Record<number, readonly [number, number]>> = {
  0: [1000000, 0], 4: [997564, 69756], 6: [994522, 104528], 8: [990268, 139173],
};

// Generated from the lab's travel, finalRun, span, Wave.widthAt and sag.
/** Apex run in mm at each flight tick. */
const RUN_MM: readonly number[] = [
  0, 782, 1473, 2089, 2643, 3149, 3619, 4061, 4484, 4895, 5299, 5700, 6100, 6500,
  6900, 7300, 7700, 8100, 8500, 8900, 9300, 9700, 10100, 10500, 10900, 11300, 11700, 12100,
  12500, 12900, 13300, 13700, 14100, 14500, 14900, 15300, 15700, 16100, 16500, 16900, 17300, 17700,
  18100, 18500, 18900, 19300, 19700, 20100, 20500, 20900, 21300, 21700, 22100, 22500, 22900, 23300,
  23700, 24100, 24500, 24900, 25300, 25700, 26100, 26500, 26900, 27300, 27700, 28100, 28500, 28900,
  29300, 29700,
];
const HEAVY_RUN_MM: readonly number[] = [
  0, 1020, 1956, 2820, 3623, 4375, 5085, 5763, 6414, 7047, 7665, 8275, 8879, 9480,
  10080, 10680, 11280, 11880, 12480, 13080, 13680, 14280, 14880, 15480, 16080, 16680, 17280, 17880,
  18480, 19080, 19680, 20280, 20880, 21480, 22080, 22680, 23280, 23880, 24480, 25080, 25680, 26280,
  26880, 27480, 28080, 28680, 29280, 29880, 30480, 31080, 31680, 32280, 32880, 33480, 34080, 34680,
  35280, 35880, 36480, 37080, 37680, 38280, 38880, 39480, 40080, 40680, 41280, 41880, 42480, 43080,
  43680, 44280, 44880, 45480, 46080, 46680, 47280, 47880, 48480, 49080, 49680, 50280, 50880, 51480,
  52080, 52680,
];
/** Width at each flight tick, × 1e-5 of the full width. */
const SPREAD: readonly number[] = [
  10000, 23357, 33997, 42604, 49686, 55621, 60687, 65092, 68988, 72484, 75655, 78550, 81201, 83623,
  85828, 87826, 89626, 91240, 92677, 93947, 95062, 96030, 96863, 97570, 98162, 98649, 99042, 99350,
  99583, 99753, 99869, 99941, 99981, 99997, 100000, 100000, 100000, 100000, 100000, 100000, 100000, 100000,
  100000, 100000, 100000, 100000, 100000, 100000, 100000, 100000, 100000, 100000, 100000, 100000, 100000, 100000,
  100000, 100000, 100000, 100000, 100000, 100000, 100000, 100000, 100000, 100000, 100000, 100000, 100000, 100000,
  100000, 100000,
];
const HEAVY_SPREAD: readonly number[] = [
  13942, 22499, 29954, 36500, 42296, 47474, 52143, 56391, 60291, 63902, 67267, 70422, 73390, 76189,
  78828, 81312, 83641, 85815, 87834, 89698, 91407, 92961, 94360, 95605, 96694, 97629, 98408, 99033,
  99503, 99818, 99978, 100000, 100000, 100000, 100000, 100000, 100000, 100000, 100000, 100000, 100000, 100000,
  100000, 100000, 100000, 100000, 100000, 100000, 100000, 100000, 100000, 100000, 100000, 100000, 100000, 100000,
  100000, 100000, 100000, 100000, 100000, 100000, 100000, 100000, 100000, 100000, 100000, 100000, 100000, 100000,
  100000, 100000, 100000, 100000, 100000, 100000, 100000, 100000, 100000, 100000, 100000, 100000, 100000, 100000,
  100000, 100000,
];
/** How far the edge trails the apex at 0, 1 … 100 % of the half width, × 1e-6 of the width. */
const SAG: readonly number[] = [
  0, 23, 93, 209, 371, 580, 836, 1138, 1487, 1883, 2326, 2816, 3353, 3937,
  4569, 5249, 5976, 6752, 7576, 8449, 9370, 10341, 11361, 12431, 13551, 14721, 15942, 17214,
  18538, 19914, 21342, 22823, 24358, 25947, 27590, 29288, 31042, 32852, 34719, 36644, 38627, 40669,
  42771, 44934, 47159, 49446, 51796, 54212, 56692, 59240, 61855, 64540, 67294, 70121, 73021, 75995,
  79046, 82175, 85383, 88673, 92047, 95506, 99053, 102691, 106421, 110247, 114171, 118196, 122327, 126565,
  130915, 135381, 139968, 144679, 149520, 154497, 159615, 164882, 170303, 175887, 181643, 187581, 193710, 200042,
  206591, 213373, 220402, 227701, 235290, 243195, 251447, 260083, 269145, 278686, 288772, 299487, 310937, 323268,
  336681, 351473, 368115,
];

/** Lets the edge catch a beast that walked through it between two ticks (18 m/s, above any beast's speed). */
const WALK_SLACK_U = mmToU(300);

const atAge = (table: readonly number[], age: number): number => table[age < table.length ? age : table.length - 1]!;

/** The edge's apex ahead of the launch point and its width, in u, `age` ticks into the flight. */
export function crescentReach(effect: Effect, heavy: boolean, sizePm: number, age: number): { apexU: number; widthU: number } {
  if (age < 0) return { apexU: 0, widthU: 0 };
  return {
    apexU: mulDiv(mmToU(effect.apexMm + atAge(heavy ? HEAVY_RUN_MM : RUN_MM, age)), sizePm, 1000),
    widthU: mulDiv(mulDiv(mmToU(heavy ? effect.heavyWidthMm : effect.widthMm), sizePm, 1000), atAge(heavy ? HEAVY_SPREAD : SPREAD, age), 100_000),
  };
}

/** How far the edge trails its apex `acrossU` to the side; the horn tip's value beyond it. */
export function crescentSagU(widthU: number, acrossU: number): number {
  const scaled = 200 * Math.abs(acrossU);
  if (scaled >= 100 * widthU) return mulDiv(widthU, SAG[100]!, 1_000_000);
  const cell = Math.floor(scaled / widthU);
  const part = mulDiv(SAG[cell + 1]! - SAG[cell]!, scaled - cell * widthU, widthU);
  return mulDiv(widthU, SAG[cell]! + part, 1_000_000);
}

/** The curved edge passes a point (along, across) in the flight ticks after `from`, up to `to`. */
function crosses(old: ReturnType<typeof crescentReach>, now: ReturnType<typeof crescentReach>, along: number, across: number): boolean {
  if (2 * Math.abs(across) > now.widthU || along > now.apexU - crescentSagU(now.widthU, across)) return false;
  let back = old.apexU - crescentSagU(old.widthU, across);
  // Newly covered by a widening edge: a horn may open backwards faster than it flies.
  if (2 * Math.abs(across) > old.widthU) back = Math.min(back, now.apexU - crescentSagU(now.widthU, now.widthU));
  return along > back - WALK_SLACK_U;
}

/** A beast's place in the sweep's own axes: ahead of the launch point, and to the side. */
function placeOf(blade: Blade, at: PointU, beast: BeastState): { along: number; across: number } {
  const x = beast.x - at.x;
  const z = beast.z - at.z;
  return { along: mulDivSym(x * blade.dirX1e6 + z * blade.dirZ1e6, 1, 1_000_000), across: mulDivSym(x * blade.dirZ1e6 - z * blade.dirX1e6, 1, 1_000_000) };
}

const flightOf = (effect: Effect, heavy: boolean): number => (heavy ? effect.heavyFlightTicks : effect.flightTicks);

/** The seat's hero now (survival), else where the word was cast. */
function launchPoint(world: World, state: CrescentCast): PointU {
  const hero = world.heroes?.[world.seats.findIndex((row) => row.seat === state.seat)] ?? state.origin;
  return { x: hero.x + (state.echo?.dx ?? 0), z: hero.z + (state.echo?.dz ?? 0) };
}

function bladeFx(world: World, state: CrescentCast, effect: Effect, blade: Blade, stage: "crescent-launch" | "crescent-hit" | "crescent-end", extra: Partial<FxCrescent> = {}, to?: PointU): void {
  const at = blade.at ?? launchPoint(world, state);
  const reach = crescentReach(effect, blade.heavy, state.sizePm, flightOf(effect, blade.heavy)).apexU;
  const end = to ?? { x: at.x + mulDivSym(blade.dirX1e6, reach, 1_000_000), z: at.z + mulDivSym(blade.dirZ1e6, reach, 1_000_000) };
  emit(world, {
    type: "skill-fx", seat: state.seat, skill: state.skill ?? W1, stage, x: uToM(at.x), z: uToM(at.z), toX: uToM(end.x), toZ: uToM(end.z), count: 1,
    crescent: { castId: state.id, castTick: state.tick, shot: blade.index, wave: blade.index, angleMdeg: blade.angleMdeg, launchTick: blade.launchTick,
      widthMm: blade.widthMm, sizePm: state.sizePm, dirX1e6: blade.dirX1e6, dirZ1e6: blade.dirZ1e6, ...extra },
  });
}

export function resolveCrescent(world: World, cast: Cast, aim: PointU, effect: Effect, id: SkillId = W1): boolean {
  let dx = aim.x - cast.origin.x;
  let dz = aim.z - cast.origin.z;
  if (dx === 0 && dz === 0) dz = -1;
  // A near aim has too few units for a 1e-6 heading: enlarge it before the integer root.
  if (Math.abs(dx) < 60_000 && Math.abs(dz) < 60_000) { dx *= 1000; dz *= 1000; }
  const length = isqrt(dx * dx + dz * dz);
  dx = mulDivSym(dx, 1_000_000, length);
  dz = mulDivSym(dz, 1_000_000, length);
  const graded = cast.gradeDamagePm !== undefined && cast.gradeSizePm !== undefined;
  const damagePm = graded ? cast.gradeDamagePm! : cast.slotDamagePm;
  const growPm = graded ? cast.gradeSizePm! : cast.slotSizePm;
  // The lab's size is survival's; heart mode keeps the hero-area ratio between the two.
  const basePm = world.survival ? 1000 : mulDiv(1000, 1000, SURVIVAL.heroAreaPm);
  const sizePm = mulDiv(mulDiv(basePm, cast.card?.areaPm ?? 1000, 1000), growPm ?? 1000, 1000);
  const blades = effect.launchTicks.map((launch, index): Blade => {
    const angleMdeg = effect.anglesMdeg[index]!;
    const rot = ROTATIONS[Math.abs(angleMdeg) / 1000];
    if (rot === undefined) throw new Error("crescent: unauthored angle");
    const sn = angleMdeg < 0 ? -rot[1] : rot[1];
    const heavy = index === effect.launchTicks.length - 1;
    return {
      index, heavy, angleMdeg, launchTick: world.tick + launch,
      dirX1e6: mulDivSym(dx * rot[0] - dz * sn, 1, 1_000_000), dirZ1e6: mulDivSym(dz * rot[0] + dx * sn, 1, 1_000_000),
      widthMm: mulDiv(heavy ? effect.heavyWidthMm : effect.widthMm, sizePm, 1000), at: null, age: -1, pool: 0, share: 0, extra: 0, victims: [],
    };
  });
  const state: CrescentCast = {
    ...(id !== W1 ? { skill: id } : {}),
    ...(cast.echo !== undefined ? { echo: cast.echo } : {}),
    ...(cast.slotDamagePm !== undefined ? { slotDamagePm: damagePm, slotSizePm: growPm } : {}),
    ...(graded ? { gradeDamagePm: cast.gradeDamagePm, gradeSizePm: cast.gradeSizePm } : {}),
    ...(cast.card ? { card: cast.card } : {}),
    id: world.skills.nextId++, tick: world.tick, seat: cast.seat, grade: cast.quality, sizePm, origin: { x: cast.origin.x, z: cast.origin.z },
    blades, beasts: [], beastHp: [], area: createAreaHit(), dealt: 0,
  };
  (world.skills.crescents ??= []).push(state);
  emit(world, {
    type: "skill-fx", seat: cast.seat, skill: id, stage: "crescent-charge", x: uToM(cast.origin.x), z: uToM(cast.origin.z), toX: uToM(aim.x), toZ: uToM(aim.z), count: blades.length,
    crescent: { castId: state.id, castTick: state.tick, ...(cast.echo !== undefined ? { echo: cast.echo.i } : {}), shot: -1, wave: -1, angleMdeg: 0, launchTick: blades[0]!.launchTick, widthMm: blades[0]!.widthMm, sizePm, dirX1e6: dx, dirZ1e6: dz },
  });
  return true;
}

const effectNow = (id: SkillId = W1): Effect => {
  const effect = skillById(id).def.effect;
  if (effect.kind !== "crescent-barrage") throw new Error("crescent: effect");
  return effect;
};

/** Drops every sweep still on the hand (its seat fell, the match ended), telling the view at once; sweeps in flight go on. */
function cancelUnlaunched(world: World, state: CrescentCast, effect: Effect): void {
  for (const blade of state.blades) if (blade.at === null) bladeFx(world, state, effect, blade, "crescent-end", { cancelled: true });
  state.blades.splice(0, state.blades.length, ...state.blades.filter((blade) => blade.at !== null));
}

/** The match is over: no later step will launch what is left. */
export function cancelCrescents(world: World): void {
  const casts = world.skills.crescents;
  if (!casts) return;
  let keep = 0;
  for (const state of casts) {
    cancelUnlaunched(world, state, effectNow(state.skill));
    if (state.blades.length) casts[keep++] = state;
  }
  casts.length = keep;
}

const seatFell = (world: World, seat: number): boolean => world.survival?.heroDown === true || (world.seats.find((row) => row.seat === seat)?.downUntil ?? -1) > world.tick;

export function stepCrescents(world: World): void {
  const casts = world.skills.crescents;
  if (casts === undefined) return;
  let keep = 0;
  for (const state of casts) {
    const effect = effectNow(state.skill);
    if (seatFell(world, state.seat)) cancelUnlaunched(world, state, effect);
    let ended = 0;
    for (const blade of state.blades) {
      if (world.tick < blade.launchTick) continue;
      if (blade.at === null) launch(world, state, effect, blade);
      sweep(world, state, effect, blade);
      if (blade.age < flightOf(effect, blade.heavy)) continue;
      blade.pool = 0;
      if (blade.legacy) blade.legacy.pool = 0;
      ended += 1;
      bladeFx(world, state, effect, blade, "crescent-end");
    }
    // Sweeps end in launch order but for the giant, which is last anyway.
    if (ended > 0) state.blades.splice(0, ended);
    if (state.blades.length > 0) casts[keep++] = state;
  }
  casts.length = keep;
}

/** HP of `w100` after the mode's and the cast's own damage factors, before quality, element and cards. */
function castHp(world: World, state: CrescentCast, w100: number): number {
  return mulDiv(mulDiv(wHpOf(world, w100), world.survival ? SURVIVAL.skillDamagePm.crescent : 1000, 1000), state.gradeDamagePm ?? state.slotDamagePm ?? 1000, 1000);
}

/** What this cast may still take from `beast`. */
function beastLeft(world: World, state: CrescentCast, effect: Effect, beast: BeastState): number {
  const index = state.beasts.indexOf(beast.serial);
  return Math.max(0, castHp(world, state, beast.boss ? effect.bossCapW100 : effect.beastCapW100) - (index < 0 ? 0 : state.beastHp[index]!));
}

/**
 * Opens the sweep's budget: the cumulative share of the cast cap, less what was
 * dealt and what sweeps still in flight hold, split over the beasts it will meet.
 */
function launch(world: World, state: CrescentCast, effect: Effect, blade: Blade): void {
  blade.at = launchPoint(world, state);
  bladeFx(world, state, effect, blade, "crescent-launch");
  let held = state.dealt;
  for (const other of state.blades) held += other.pool;
  blade.pool = Math.max(0, mulDiv(castHp(world, state, effect.castCapW100), effect.budgetPm[blade.index]!, 1000) - held);
  const old = world.header.evenHits === 1 ? state.legacy ??= { dealt: 0, hp: {} } : undefined;
  let targets = 0, oldTargets = 0;
  const flight = flightOf(effect, blade.heavy);
  // All targets see the same flight. Index zero is the edge before launch.
  const path = [{ apexU: 0, widthU: crescentReach(effect, blade.heavy, state.sizePm, 0).widthU }];
  for (let age = 0; age <= flight; age += 1) path.push(crescentReach(effect, blade.heavy, state.sizePm, age));
  for (const beast of world.beasts.list) {
    if (!beast.alive) continue;
    const left = beast.cluster < 0 ? Infinity : areaClusterLeft(world, state.area, beast.cluster);
    const eligible = beastLeft(world, state, effect, beast) > 0 && left > 0;
    const oldEligible = old && (state.area.legacyLeft?.[beast.cluster] ?? left) > 0 &&
      (old.hp[beast.serial] ?? 0) < castHp(world, state, beast.boss ? effect.bossCapW100 : effect.beastCapW100);
    if (!eligible && !oldEligible) continue;
    const { along, across } = placeOf(blade, blade.at, beast);
    for (let age = 0; age <= flight; age += 1) if (crosses(path[age]!, path[age + 1]!, along, across)) { if (eligible) targets++; if (oldEligible) oldTargets++; break; }
  }
  if (old) {
    const held = state.blades.reduce((sum, b) => sum + (b.legacy?.pool ?? 0), old.dealt);
    const pool = Math.max(0, mulDiv(castHp(world, state, effect.castCapW100), effect.budgetPm[blade.index]!, 1000) - held);
    const count = Math.max(1, oldTargets);
    blade.legacy = { pool, share: Math.floor(pool / count), extra: pool % count };
  }
  targets = Math.max(1, targets);
  blade.share = Math.floor(blade.pool / targets);
  blade.extra = blade.pool - blade.share * targets;
  if (old) {
    const pool = blade.pool - Math.floor(blade.pool * spreadPct(state.skill ?? W1) / 100);
    const count = Math.max(1, oldTargets);
    blade.focus = { pool, share: Math.floor(pool / count), extra: pool % count };
  }
}

/** Hits each beast the edge passed since the last step, nearest first, once a sweep. */
function sweep(world: World, state: CrescentCast, effect: Effect, blade: Blade): void {
  const flight = flightOf(effect, blade.heavy);
  const age = Math.min(flight, world.tick - blade.launchTick);
  const now = crescentReach(effect, blade.heavy, state.sizePm, age);
  const old = crescentReach(effect, blade.heavy, state.sizePm, Math.max(0, blade.age));
  if (blade.age < 0) old.apexU = 0;
  const met: { beast: BeastState; along: number }[] = [];
  for (const beast of world.beasts.list) {
    if (!beast.alive || blade.victims.includes(beast.serial)) continue;
    const { along, across } = placeOf(blade, blade.at!, beast);
    if (crosses(old, now, along, across)) met.push({ beast, along });
  }
  met.sort((a, b) => a.along - b.along || a.beast.serial - b.beast.serial);
  const even = world.header.evenHits === 1 && world.beasts.list.filter(b => b.alive).length > 1;
  let remaining = met.length;
  const clusters = new Map<number, number>();
  if (even && met.length) {
    // Re-evaluate only on a contact tick. Late arrivals can join the rest
    // of this blade's flight, without changing the original launch bearing.
    const path = [now];
    for (let t = age + 1; t <= flight; t++) path.push(crescentReach(effect, blade.heavy, state.sizePm, t));
    for (const b of world.beasts.list) {
      if (!b.alive || blade.victims.includes(b.serial)) continue;
      if (!met.some(row => row.beast === b)) {
        const { along, across } = placeOf(blade, blade.at!, b);
        if (!path.some((p, i) => i > 0 && crosses(path[i-1]!, p, along, across))) continue;
        remaining++;
      }
      if (b.cluster >= 0) clusters.set(b.cluster, (clusters.get(b.cluster) ?? 0) + 1);
    }
  }
  for (const { beast } of met) {
    if (!beast.alive) continue;
    blade.victims.push(beast.serial);
    const w100 = beast.boss ? (blade.heavy ? effect.bossHeavyW100 : effect.bossW100) : blade.heavy ? effect.heavyW100 : effect.w100;
    const amount = scaleHit(world, state.seat, castHp(world, state, w100), state.grade, "slot4", speciesDef(beast.species).element, state.card, beast);
    primeGradedArea(world, state.area, beast, state.gradeDamagePm ?? state.slotDamagePm);
    const clusterHits = clusters.get(beast.cluster);
    // Subsequent sweeps draw on the same area, not a fresh 60% each.
    const later = clusterHits ? state.blades.filter(b => b.index > blade.index).length *
      world.beasts.list.filter(b => b.alive && b.cluster === beast.cluster).length : 0;
    if (clusterHits) clusters.set(beast.cluster, clusterHits - 1);
    const focus = blade.focus;
    const funded = beast.cluster < 0 || (state.area.legacyLeft?.[beast.cluster] ?? 1) > 0;
    const first = focus && funded ? Math.min(focus.pool, focus.share + Number(focus.extra > 0)) : 0;
    const single = blade.share + Number(blade.extra > 0);
    const share = even && focus ? Math.min(single, first + evenShare(blade.pool - focus.pool, remaining--)) : single;
    const prev = blade.legacy;
    const legacy = prev ? { dealt: 0, limit: Math.min(prev.share + Number(prev.extra > 0), prev.pool,
      castHp(world, state, beast.boss ? effect.bossCapW100 : effect.beastCapW100) - (state.legacy!.hp[beast.serial] ?? 0)) } : undefined;
    const dealt = damageBeast(world, beast, amount, "typed", {
      seat: state.seat, source: "slot4", skill: state.skill ?? W1, grade: state.grade, scaled: true, area: state.area, legacy, clusterHits: clusterHits && clusterHits + later, limit: Math.min(share, blade.pool, beastLeft(world, state, effect, beast)), card: state.card,
      strikeId: world.talismans ? `crescent:${state.id}:${blade.index}` : undefined, talisman: state.gradeDamagePm !== undefined,
    });
    if (prev && legacy && legacy.dealt > 0) {
      if (legacy.dealt > prev.share) prev.extra--;
      prev.pool -= legacy.dealt;
      state.legacy!.dealt += legacy.dealt;
      const hp = state.legacy!.hp;
      hp[beast.serial] = (hp[beast.serial] ?? 0) + legacy.dealt;
    }
    if (dealt > 0) {
      if (focus) {
        const used = Math.min(first, dealt);
        if (used > focus.share) focus.extra--;
        focus.pool = Math.min(focus.pool - used, Math.max(0, blade.pool - dealt));
      }
      if (dealt > blade.share) blade.extra -= 1;
      let index = state.beasts.indexOf(beast.serial);
      if (index < 0) { index = state.beasts.push(beast.serial) - 1; state.beastHp.push(0); }
      state.beastHp[index] = state.beastHp[index]! + dealt;
      state.dealt += dealt;
      blade.pool = Math.max(0, blade.pool - dealt);
      bladeFx(world, state, effect, blade, "crescent-hit", { beast: { slot: beast.slot, serial: beast.serial }, pierce: blade.victims.length, ...(beast.alive ? {} : { killed: true as const }) }, { x: beast.x, z: beast.z });
    }
    // A point behind the beast makes pushBeast follow the sweep's heading; bosses never move.
    if (blade.heavy && world.survival) pushBeast(world, beast, { x: beast.x - blade.dirX1e6, z: beast.z - blade.dirZ1e6 }, mmToU(effect.pushMm));
  }
  blade.age = age;
}
