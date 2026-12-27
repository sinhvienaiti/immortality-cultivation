/**
 * Sword Ward r16 (lab build approved 13/12/2026, in game 20/12/2026): on top
 * of the ward (wards.ts, unchanged), three orbiting swords stab the densest
 * cluster 8–16 m away, one every 5 s. The sim owns where each sword aims and
 * whom its blast hits; the view draws the lab's picture on the same ticks.
 * Integer port of the lab's planBearing, re-aim and strike
 * (games/.wt-ic-lab-all/src/lab/sword-guard-claude.ts @deb5902).
 * Plan: docs/work/tasks/sword-guard-r16-ingame.md.
 */
import { skillById } from "../content/data/skill-registry";
import type { AegisDef, CardWordEffect, Cast, Grade, PointU, World } from "../content/types";
import { reserveFront, clusterHits, splitLimit, areaVictims, createAreaHit, damageBeast, wHpOf } from "./combat";
import { emit } from "./events";
import { U_PER_M, dist2, isqrt, mmToU, mulDiv, mulDivSym, uToM, within } from "./fixed";
import { pushBeast } from "./survival-seek";
import { primeGradedArea } from "./targeting";

type Stage = "aegis-open" | "aegis-plan" | "aegis-charge" | "aegis-aim" | "aegis-strike" | "aegis-hit" | "aegis-cancel";
export interface AegisCast {
  legacyDealt?: number;
  readonly slotDamagePm?: number;
  readonly slotSizePm?: number;
  readonly gradeDamagePm?: number;
  readonly gradeSizePm?: number;
  readonly card?: CardWordEffect;
  readonly id: number;
  readonly tick: number;
  readonly seat: number;
  readonly grade: Grade;
  /** Scales the blast rings only; 1000 = the lab's size. */
  readonly sizePm: number;
  /** Where the word was cast; survival aims from the hero instead. */
  readonly origin: PointU;
  readonly targets: PointU[];
  readonly lands: (PointU | null)[];
  /** Swords below this index still fire; a cancel lowers it. */
  limit: number;
  dealt: number;
}
declare module "../content/types" {
  interface SkillsState { aegis?: AegisCast[] }
}

const SKILL = "hoi-kiem-ho-than" as const;

/** The approved timing and numbers (data/school-kiem.ts). */
export function aegisDef(): AegisDef {
  const effect = skillById("hoi-kiem-ho-than").def.effect;
  if (effect.kind !== "ward" || effect.aegis === undefined) throw new Error("sword-aegis: effect");
  return effect.aegis;
}

/** The seat's hero now (survival), else where the word was cast. */
function originOf(world: World, state: AegisCast): PointU {
  const hero = world.survival ? world.heroes?.[world.seats.findIndex((row) => row.seat === state.seat)] : undefined;
  return hero ? { x: hero.x, z: hero.z } : state.origin;
}

function fx(world: World, state: AegisCast, stage: Stage, k: number, to: PointU, extra: { hits?: number; beast?: { slot: number; serial: number }; powerPm?: number; pushMm?: number; lift?: true } = {}, at?: PointU, radiusU?: number): void {
  const o = originOf(world, state);
  const from = at ?? o;
  emit(world, {
    type: "skill-fx", seat: state.seat, skill: SKILL, stage, x: uToM(from.x), z: uToM(from.z), toX: uToM(to.x), toZ: uToM(to.z), count: extra.hits ?? 1,
    ...(radiusU !== undefined ? { radiusM: uToM(radiusU) } : {}),
    aegis: { castId: state.id, castTick: state.tick, k, ...(world.survival ? { follow: true as const } : {}), ...extra },
  });
}

/** Lab planBearing: the best cluster 8–16 m away (more foes within 5 m, near 11 m), away from earlier land points. */
export function planAegis(world: World, state: AegisCast, def: AegisDef, k: number): PointU {
  const o = originOf(world, state);
  let out: PointU = { x: o.x + mmToU(def.defaultXMm[k]!), z: o.z + mmToU(def.defaultZMm[k]!) };
  const lo = mmToU(def.searchMinMm), hi = mmToU(def.searchMaxMm), prefer = mmToU(def.preferMm);
  const cluster = mmToU(def.clusterMm), repeat = mmToU(def.repeatMm);
  let best = -Infinity;
  const list = world.beasts.list;
  for (const beast of list) {
    if (!beast.alive) continue;
    const d = isqrt(dist2(beast.x, beast.z, o.x, o.z));
    if (d < lo || d > hi) continue;
    let n = 0;
    for (const mate of list) if (mate.alive && within(mate.x, mate.z, beast.x, beast.z, cluster)) n += 1;
    let score = 1000 * n - mulDiv(Math.abs(d - prefer), 300, U_PER_M);
    for (let j = 0; j < k; j += 1) {
      const land = state.lands[j];
      if (land && within(beast.x, beast.z, land.x, land.z, repeat)) score -= 3000;
    }
    if (score > best) { best = score; out = { x: beast.x, z: beast.z }; }
  }
  state.targets[k] = out;
  return out;
}

/** Lab re-aim 0.3 s before the shot: the live foes within 3 m of the point, kept ≥ 8.5 m from the hero. */
export function aimAegis(world: World, state: AegisCast, def: AegisDef, k: number): PointU {
  const o = originOf(world, state);
  let g = state.targets[k]!;
  const reach = mmToU(def.aimMm);
  let n = 0, sx = 0, sz = 0;
  for (const beast of world.beasts.list) {
    if (!beast.alive || !within(beast.x, beast.z, g.x, g.z, reach)) continue;
    n += 1; sx += beast.x; sz += beast.z;
  }
  if (n) g = { x: Math.floor(sx / n), z: Math.floor(sz / n) };
  const dx = g.x - o.x, dz = g.z - o.z, min = mmToU(def.minRangeMm), d = isqrt(dx * dx + dz * dz);
  if (d < min) g = d ? { x: o.x + mulDivSym(dx, min, d), z: o.z + mulDivSym(dz, min, d) } : { x: o.x, z: o.z - min };
  state.targets[k] = g;
  return g;
}

/** HP of `w100` after the cast's own damage factor, before quality, element and cards. */
const castHp = (world: World, state: AegisCast, w100: number): number => mulDiv(wHpOf(world, w100), state.gradeDamagePm ?? state.slotDamagePm ?? 1000, 1000);

/** The blast of sword k: every foe in the ring, power falling to 48 % at its edge; survival throws them out. */
function strike(world: World, state: AegisCast, def: AegisDef, k: number): void {
  const g = state.targets[k]!;
  const radius = mulDiv(mmToU(def.ringMm[k]!), state.sizePm, 1000);
  const area = createAreaHit();
  const lift = mmToU(def.liftMm);
  const full = castHp(world, state, def.w100[k]!);
  const cap = castHp(world, state, def.capW100);
  let hits = 0;
  const victims = areaVictims(world, g.x, g.z, radius);
  const even = world.header.evenHits === 1 && world.beasts.list.filter(b => b.alive).length > 1;
  let remaining = victims.length;
  if (even && remaining && k + 1 < state.limit) {
    // Future aims are estimates only. Keep the actual targets and the film untouched.
    const preview = { ...state, targets: state.targets.slice(), lands: state.lands.slice() };
    preview.lands[k] = g;
    for (let j = k + 1; j < state.limit; j++) {
      planAegis(world, preview, def, j);
      const centre = aimAegis(world, preview, def, j);
      preview.lands[j] = centre;
      const reach = mulDiv(mmToU(def.ringMm[j]!), state.sizePm, 1000);
      remaining += areaVictims(world, centre.x, centre.z, reach).length;
    }
  }
  if (even) reserveFront(world, area, victims, cap - (state.legacyDealt ?? 0), state, "slot3",
    b => mulDiv(full, 1000 - mulDiv(def.falloffPm, isqrt(dist2(b.x, b.z, g.x, g.z)), radius), 1000));
  for (const [i, beast] of victims.entries()) {
    const r = isqrt(dist2(beast.x, beast.z, g.x, g.z));
    const powerPm = 1000 - mulDiv(def.falloffPm, r, radius);
    const at = { x: beast.x, z: beast.z };
    const left = cap - state.dealt;
    let dealt = 0;
    if (left > 0 || world.header.evenHits === 1) {
      primeGradedArea(world, area, beast, state.gradeDamagePm ?? state.slotDamagePm);
      const legacy = world.header.evenHits === 1 ? { limit: cap - (state.legacyDealt ?? 0), dealt: 0 } : undefined;
      const n = clusterHits(victims, i);
      const fronts = area.floorRoom?.[beast.cluster] === undefined ? 0 : state.limit - k - 1;
      dealt = damageBeast(world, beast, mulDiv(full, powerPm, 1000), "typed", {
        seat: state.seat, source: "slot3", skill: SKILL, grade: state.grade, area, legacy, limit: even ? splitLimit(SKILL, cap, left, remaining--) : left, clusterHits: n * (1 + fronts), card: state.card,
        strikeId: world.talismans ? `aegis:${state.id}:${k}` : undefined, talisman: state.gradeDamagePm !== undefined,
      });
      if (legacy) state.legacyDealt = (state.legacyDealt ?? 0) + legacy.dealt;
    }
    if (dealt > 0) { state.dealt += dealt; hits += 1; }
    const pushMm = world.survival && !beast.boss ? mulDiv(def.pushMm[k]!, powerPm, 1000) : 0;
    const lifted = !beast.boss && beast.tier !== "general" && r < lift;
    fx(world, state, "aegis-hit", k, g, { beast: { slot: beast.slot, serial: beast.serial }, powerPm, pushMm, ...(lifted ? { lift: true as const } : {}) }, at);
    if (pushMm > 0) pushBeast(world, beast, g, mmToU(pushMm));
  }
  state.lands[k] = { x: g.x, z: g.z };
  fx(world, state, "aegis-strike", k, g, { hits }, undefined, radius);
}

/** Swords from `from` on will never fire (recast, the seat fell, the match ended); the view lets them fade. */
function cancelFrom(world: World, state: AegisCast, from: number): void {
  if (from >= state.limit) return;
  state.limit = from;
  fx(world, state, "aegis-cancel", from, state.targets[from] ?? originOf(world, state));
}

const unreleased = (world: World, state: AegisCast, def: AegisDef): number => {
  let k = 0;
  while (k < def.releaseTicks.length && world.tick >= state.tick + def.releaseTicks[k]!) k += 1;
  return k;
};

/** Ô 3 with the ward loadout: opens the three stabs; a running cast of the seat keeps only its swords already shot. */
export function resolveAegis(world: World, cast: Cast, def: AegisDef): AegisCast {
  const list = (world.skills.aegis ??= []);
  for (const old of list) if (old.seat === cast.seat) cancelFrom(world, old, unreleased(world, old, def));
  const graded = cast.gradeDamagePm !== undefined && cast.gradeSizePm !== undefined;
  const growPm = graded ? cast.gradeSizePm! : cast.slotSizePm;
  const state: AegisCast = {
    ...(cast.slotDamagePm !== undefined ? { slotDamagePm: cast.slotDamagePm, slotSizePm: cast.slotSizePm } : {}),
    ...(graded ? { gradeDamagePm: cast.gradeDamagePm, gradeSizePm: cast.gradeSizePm } : {}),
    ...(cast.card ? { card: cast.card } : {}),
    id: world.skills.nextId++, tick: world.tick, seat: cast.seat, grade: cast.quality,
    sizePm: mulDiv(cast.card?.areaPm ?? 1000, growPm ?? 1000, 1000),
    origin: { x: cast.origin.x, z: cast.origin.z }, targets: [], lands: [null, null, null], limit: def.contactTicks.length, dealt: 0,
  };
  list.push(state);
  fx(world, state, "aegis-open", 0, planAegis(world, state, def, 0));
  return state;
}

const seatFell = (world: World, seat: number): boolean => world.survival?.heroDown === true || (world.seats.find((row) => row.seat === seat)?.downUntil ?? -1) > world.tick;

/** The match is over: nothing left fires. */
export function cancelAegis(world: World): void {
  const list = world.skills.aegis;
  if (list === undefined) return;
  const def = aegisDef();
  for (const state of list) {
    let k = 0;
    while (k < state.limit && world.tick >= state.tick + def.contactTicks[k]!) k += 1;
    cancelFrom(world, state, k);
  }
  list.length = 0;
}

/** Plans, re-aims and lands each sword on the lab's tick (after the ward and strikes of this tick's skills). */
export function stepAegis(world: World): void {
  const list = world.skills.aegis;
  if (list === undefined || list.length === 0) return;
  const def = aegisDef();
  let keep = 0;
  for (const state of list) {
    if (seatFell(world, state.seat)) cancelFrom(world, state, unreleased(world, state, def));
    const age = world.tick - state.tick;
    for (let k = 0; k < state.limit; k += 1) {
      if (k > 0 && age === def.planTicks[k - 1]) fx(world, state, "aegis-plan", k, planAegis(world, state, def, k));
      if (age === def.chargeTicks[k]) fx(world, state, "aegis-charge", k, planAegis(world, state, def, k));
      if (age === def.aimTicks[k]) fx(world, state, "aegis-aim", k, aimAegis(world, state, def, k));
      if (age === def.contactTicks[k]) strike(world, state, def, k);
    }
    if (state.limit > 0 && age < def.contactTicks[state.limit - 1]!) list[keep++] = state;
  }
  list.length = keep;
}
