/** Approved Crescent Barrage v13: integer straight sweeps; the view owns cosmetic bend and jitter. */
import { kiemSkill } from "../content/data/school-kiem";
import { heroArea } from "./skill-area";
import { SURVIVAL } from "../content/rules";
import type { BeastState, CardWordEffect, Cast, Grade, PointU, SkillEffect, World } from "../content/types";
import { createAreaHit, damageBeast, scaleHit, wHpOf, type AreaHit } from "./combat";
import { emit } from "./events";
import { isqrt, mmToU, mulDiv, mulDivSym, uToM } from "./fixed";
import { primeGradedArea, speciesDef } from "./targeting";

type Effect = Extract<SkillEffect, { kind: "crescent-barrage" }>;
interface Blade {
  readonly index: number;
  readonly wave: number;
  readonly angleMdeg: number;
  readonly launchTick: number;
  readonly at: PointU;
  readonly to: PointU;
  readonly widthMm: number;
  readonly w100: number;
  launched: boolean;
  distanceU: number;
  readonly victims: number[];
}
export interface CrescentCast {
  readonly slotDamagePm?: number;
  readonly slotSizePm?: number;
  readonly gradeDamagePm?: number;
  readonly gradeSizePm?: number;
  readonly card?: CardWordEffect;
  readonly id: number;
  readonly tick: number;
  readonly seat: number;
  readonly grade: Grade;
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
  0: [1000000, 0], 9: [987688, 156434], 15: [965926, 258819], 18: [951057, 309017],
  22: [927184, 374607], 24: [913545, 406737], 27: [891007, 453990], 33: [838671, 544639],
  38: [788011, 615661], 44: [719340, 694658], 47: [681998, 731354], 52: [615661, 788011],
  62: [469472, 882948], 66: [406737, 913545], 70: [342020, 939693], 71: [325568, 945519],
  75: [258819, 965926],
};

/** Quadratic easeOut sampled at the upper half-tick: inverse contact times round to the nearest tick. */
export function crescentReachU(ageTicks: number, rangeU: number, flightTicks = 45): number {
  if (ageTicks < 0) return -1;
  if (ageTicks >= flightTicks) return rangeU;
  const t = ageTicks * 2 + 1;
  const full = flightTicks * 2;
  // Exclude an exact half-tick boundary: round-half-up assigns that contact to the following tick.
  return Math.floor((rangeU * t * (full * 2 - t) - 1) / (full * full));
}

export function resolveCrescent(world: World, cast: Cast, aim: PointU, effect: Effect, clusterAim = false): boolean {
  if (world.survival && clusterAim) {
    // The first wave's mean is -23.5°; the approved +24° table entry leaves only +0.5°.
    const [cs, sn] = ROTATIONS[24]!;
    const x = aim.x - cast.origin.x;
    const z = aim.z - cast.origin.z;
    aim = { x: cast.origin.x + mulDivSym(x * cs - z * sn, 1, 1_000_000), z: cast.origin.z + mulDivSym(z * cs + x * sn, 1, 1_000_000) };
  }
  let dx = aim.x - cast.origin.x;
  let dz = aim.z - cast.origin.z;
  if (dx === 0 && dz === 0) dz = -1;
  const length = isqrt(dx * dx + dz * dz) || 1;
  dx = mulDivSym(dx, 1_000_000, length);
  dz = mulDivSym(dz, 1_000_000, length);
  const graded = cast.gradeDamagePm !== undefined && cast.gradeSizePm !== undefined;
  const damagePm = graded ? cast.gradeDamagePm! : cast.slotDamagePm;
  const sizePm = graded ? cast.gradeSizePm! : cast.slotSizePm;
  const state: CrescentCast = { ...(cast.slotDamagePm !== undefined ? { slotDamagePm: damagePm, slotSizePm: sizePm } : {}), ...(graded ? { gradeDamagePm: cast.gradeDamagePm, gradeSizePm: cast.gradeSizePm } : {}), ...(cast.card ? { card: cast.card } : {}), id: world.skills.nextId++, tick: world.tick, seat: cast.seat, grade: cast.quality, blades: [], beasts: [], beastHp: [], area: createAreaHit(), dealt: 0 };
  const range = sizePm !== undefined ? mulDiv(mmToU(effect.rangeMm), sizePm, 1000) : mmToU(effect.rangeMm);
  for (let wave = 0; wave < effect.waves.length; wave += 1) {
    const w = effect.waves[wave]!;
    for (let j = 0; j < w.anglesMdeg.length; j += 1) {
      const angleMdeg = w.anglesMdeg[j]!;
      const rot = ROTATIONS[Math.abs(angleMdeg) / 1000];
      if (rot === undefined) throw new Error("crescent: unauthored angle");
      const sn = angleMdeg < 0 ? -rot[1] : rot[1];
      const hx = mulDivSym(dx * rot[0] - dz * sn, 1, 1_000_000);
      const hz = mulDivSym(dz * rot[0] + dx * sn, 1, 1_000_000);
      const sideU = w.cross ? mmToU(angleMdeg < 0 ? 1100 : -1100) : 0;
      const forward = mmToU(w.cross ? 600 : 400);
      const at = {
        x: cast.origin.x + mulDivSym(-dz * sideU + dx * forward + hx * mmToU(800), 1, 1_000_000),
        z: cast.origin.z + mulDivSym(dx * sideU + dz * forward + hz * mmToU(800), 1, 1_000_000),
      };
      state.blades.push({ index: state.blades.length, wave, angleMdeg, launchTick: world.tick + w.launchTicks[j]!, at,
        to: { x: at.x + mulDivSym(hx, range, 1_000_000), z: at.z + mulDivSym(hz, range, 1_000_000) },
        widthMm: heroArea(world, mulDiv(mulDiv(w.heavy ? effect.heavyWidthMm : effect.widthMm, cast.card?.areaPm ?? 1000, 1000), sizePm ?? 1000, 1000)), w100: w.heavy ? effect.heavyW100 : effect.w100,
        launched: false, distanceU: -1, victims: [],
      });
    }
  }
  (world.skills.crescents ??= []).push(state);
  emit(world, { type: "skill-fx", seat: cast.seat, skill: "nguyet-nhan-lien-hoan", stage: "crescent-charge", x: uToM(cast.origin.x), z: uToM(cast.origin.z), toX: uToM(aim.x), toZ: uToM(aim.z), count: 20,
    crescent: { castId: state.id, castTick: state.tick, shot: -1, wave: -1, angleMdeg: 0, launchTick: world.tick + effect.chargeTicks, widthMm: effect.widthMm } });
  return true;
}

type Victims = (world: World, a: PointU, b: PointU, halfU: number) => BeastState[];
export function stepCrescents(world: World, lineVictims: Victims): void {
  const casts = world.skills.crescents;
  if (casts === undefined) return;
  const effect = kiemSkill(4, "ward", "nguyet-nhan-lien-hoan").effect;
  if (effect.kind !== "crescent-barrage") return;
  const damagePm = world.survival ? SURVIVAL.skillDamagePm.crescent : 1000;
  let keep = 0;
  for (const state of casts) {
    const castCap = mulDiv(mulDiv(wHpOf(world, effect.castCapW100), damagePm, 1000), state.gradeDamagePm ?? state.slotDamagePm ?? 1000, 1000);
    const beastCap = mulDiv(mulDiv(wHpOf(world, effect.beastCapW100), damagePm, 1000), state.gradeDamagePm ?? state.slotDamagePm ?? 1000, 1000);
    const sizePm = state.gradeSizePm ?? state.slotSizePm;
    const rangeU = sizePm === undefined ? mmToU(effect.rangeMm) : mulDiv(mmToU(effect.rangeMm), sizePm, 1000);
    let pending = false;
    for (const blade of state.blades) {
      const age = world.tick - blade.launchTick;
      if (age < 0) { pending = true; continue; }
      const meta = { castId: state.id, castTick: state.tick, shot: blade.index, wave: blade.wave, angleMdeg: blade.angleMdeg, launchTick: blade.launchTick, widthMm: blade.widthMm };
      const base = { type: "skill-fx" as const, seat: state.seat, skill: "nguyet-nhan-lien-hoan", x: uToM(blade.at.x), z: uToM(blade.at.z), toX: uToM(blade.to.x), toZ: uToM(blade.to.z), count: 1 };
      if (!blade.launched) {
        blade.launched = true;
        emit(world, { ...base, stage: "crescent-launch", crescent: meta });
      }
      if (blade.distanceU >= rangeU) continue;
      const reach = crescentReachU(age, rangeU, effect.flightTicks);
      const dx = blade.to.x - blade.at.x;
      const dz = blade.to.z - blade.at.z;
      const len = isqrt(dx * dx + dz * dz) || 1;
      const victims = lineVictims(world, blade.at, blade.to, mmToU(blade.widthMm) / 2);
      for (const beast of victims) {
        if (blade.victims.length >= effect.pierce) break;
        const along = mulDiv((beast.x - blade.at.x) * dx + (beast.z - blade.at.z) * dz, 1, len);
        if (along <= blade.distanceU || along > reach || blade.victims.includes(beast.serial)) continue;
        const pierce = blade.victims.length;
        blade.victims.push(beast.serial);
        let index = state.beasts.indexOf(beast.serial);
        if (index < 0) { index = state.beasts.length; state.beasts.push(beast.serial); state.beastHp.push(0); }
        const left = Math.min(castCap - state.dealt, beastCap - state.beastHp[index]!);
        const factorPm = Math.max(effect.floorPct, 100 - effect.falloffPct * pierce) * 10;
        const amount = scaleHit(world, state.seat, mulDiv(mulDiv(wHpOf(world, blade.w100), damagePm, 1000), state.gradeDamagePm ?? state.slotDamagePm ?? 1000, 1000), state.grade, "slot4", speciesDef(beast.species).element, state.card, beast);
        primeGradedArea(world, state.area, beast, state.gradeDamagePm ?? state.slotDamagePm);
        const dealt = damageBeast(world, beast, amount, "typed", { seat: state.seat, source: "slot4", grade: state.grade, scaled: true, factorPm, area: state.area, limit: Math.max(0, left), card: state.card, strikeId: world.talismans ? `crescent:${state.id}:${blade.index}` : undefined, talisman: state.gradeDamagePm !== undefined });
        state.dealt += dealt;
        state.beastHp[index] = state.beastHp[index]! + dealt;
        emit(world, { ...base, stage: "crescent-hit", toX: uToM(beast.x), toZ: uToM(beast.z), crescent: { ...meta, beast: { slot: beast.slot, serial: beast.serial }, pierce: pierce + 1 } });
      }
      blade.distanceU = reach;
      if (age >= effect.flightTicks) emit(world, { ...base, stage: "crescent-end", crescent: meta });
      else pending = true;
    }
    if (pending) casts[keep++] = state;
  }
  casts.length = keep;
}
