import { beginFilm, cancelFilm } from "./skill-films";
/**
 * Skills whose blows are written down beforehand (content/data/forge.ts): the
 * word picks a centre, every blow then lands on its tick at its place round
 * that centre, wherever the beasts have gone. The view draws the same clock
 * from `forge-cast` alone and never looks for foes; `forge-strike` tells it
 * and the sound that a blow has landed. A fallen hero does not stop a cast,
 * the end of the match does.
 *
 * Damage is planned in thousandths of an HP before quality, element and cards,
 * as in van-kiem.ts: a blow's cap is shared evenly over its beasts, none takes
 * more than its own limit, a boss no more than its part of the whole cast.
 */
import { evenContacts } from "../content/even-hits";
import { HIT_AREA } from "../content/hit-area";
import { STRENGTH } from "../content/rules";
import { skillById } from "../content/data/skill-registry";
import type { BeastState, CardWordEffect, Cast, ForgeEffect, ForgeFx, ForgeStrike, Grade, PointU, SkillDef, SkillId, World } from "../content/types";
import { EARTH_DOME } from "../content/data/earthsplitter";
import { whaleStrikes } from "../content/data/forge";
import { swordRainStrikes } from "../content/data/sword-rain";
import { holdAllowance } from "./mechanisms";
import { addSlow, clusterHits, createAreaHit, damageBeast, scaleHit, type AreaHit } from "./combat";
import { emit } from "./events";
import { dist2, isqrt, mmToU, mulDiv, mulDivSym, U_PER_MM, uToM, within } from "./fixed";
import { postureHit } from "./posture";
import { groundPoint } from "./skills";
import { pushBeast } from "./survival-seek";
import { primeGradedArea, speciesDef } from "./targeting";
import { bellAge, createBellWall, wearBell, type BellWall } from "./bell-wall";
import { bellUntil } from "./wards";

export interface ForgeCast {
  readonly pressure?: ForgeEffect["pressure"];
  readonly finishHitRadiusMm?: number;
  readonly id: number;
  readonly castTick: number;
  readonly seat: number;
  readonly skill: SkillId;
  readonly grade: Grade;
  readonly card?: CardWordEffect;
  readonly slotDamagePm?: number;
  readonly origin: PointU;
  readonly centre: PointU;
  /** Unit heading × 1e6. */
  readonly dirX1e6: number;
  readonly dirZ1e6: number;
  readonly bossSpent: Record<number, number>;
  readonly area: AreaHit;
  /** Keyed by spawn serial so a reused beast slot never inherits a pin or a wave hit. */
  pins?: Record<number, { hardUntil: number; previous?: number }>;
  strokeHits?: Record<number, Record<number, true>>;
  waveHits?: Record<number, true>;
  readonly blows?: readonly ForgeStrike[];
  /** Mirror Selves repeat the blows at their own positions, never the hero's protection. */
  readonly bellGuard?: true;
  /** Its wall and armour (bell-wall.ts). */
  readonly wall?: BellWall;
}
declare module "../content/types" {
  interface SkillsState { forge?: ForgeCast[] }
}

const mmOf = (u: number): number => Math.round(u / U_PER_MM) + 0;
const effectOf = (skill: SkillId): ForgeEffect => {
  const { effect } = skillById(skill).def;
  if (effect.kind !== "forge") throw new Error("forge: " + skill);
  return effect;
};

function heroNow(world: World, seat: number, origin: PointU): PointU {
  const hero = world.heroes?.[world.seats.findIndex((row) => row.seat === seat)] ?? origin;
  return { x: hero.x, z: hero.z };
}

function tell(world: World, state: ForgeCast, from: PointU, to: PointU, forge: ForgeFx, count = 0): void {
  emit(world, { type: "skill-fx", seat: state.seat, skill: state.skill, stage: forge.stage, x: uToM(from.x), z: uToM(from.z), toX: uToM(to.x), toZ: uToM(to.z), count, forge });
}

export function resolveForge(world: World, cast: Cast, def: SkillDef): boolean {
  if (def.effect.kind !== "forge") return false;
  // One bell a seat (cast-skill.ts castRefusal tells why); the ready skill and the bar are kept.
  if (def.id === "chuong-ho-the" && cast.echo === undefined && bellUntil(world, cast.seat) > 0) return false;
  const { effect } = def, { echo } = cast, hero = heroNow(world, cast.seat, cast.origin), origin = echo === undefined ? hero : { x: hero.x + echo.dx, z: hero.z + echo.dz };
  const aim = effect.maxMm === 0 ? origin : groundPoint(world, cast.aim, origin, mmToU(effect.maxMm + effect.clusterMm), mmToU(effect.clusterMm));
  if (aim === null && echo === undefined) return false;
  let dx = (aim?.x ?? origin.x) - origin.x, dz = (aim?.z ?? origin.z - 1000) - origin.z;
  if (def.id === "phi-kinh" || effect.north) { dx = 0; dz = -1; }
  if (dx === 0 && dz === 0) dz = -1;
  const reach = isqrt(dx * dx + dz * dz) || 1, far = Math.max(mmToU(effect.minMm), Math.min(mmToU(effect.maxMm), reach));
  const dirX1e6 = mulDivSym(dx, 1_000_000, reach), dirZ1e6 = mulDivSym(dz, 1_000_000, reach);
  const id = world.skills.nextId++;
  const state: ForgeCast = {
    ...(effect.pressure ? { pressure: effect.pressure } : {}),
    ...(def.id === "chuong-ho-the" && echo === undefined ? { bellGuard: true as const, wall: createBellWall(world) } : {}),
    ...(world.header.hitArea === 1 && def.id === "ngu-kiem-giang" ? { finishHitRadiusMm: HIT_AREA.bladefallFinishMm } : {}),
    ...(def.id === "phi-kinh" ? { blows: whaleStrikes(id) } : {}),
    ...(def.id === "mua-kiem" ? { blows: swordRainStrikes(id) } : {}),
    id, castTick: world.tick, seat: cast.seat, skill: def.id as SkillId, grade: cast.quality, ...(cast.card ? { card: cast.card } : {}),
    ...(cast.slotDamagePm !== undefined ? { slotDamagePm: cast.slotDamagePm } : {}),
    origin, centre: { x: origin.x + mulDivSym(dirX1e6, far, 1_000_000), z: origin.z + mulDivSym(dirZ1e6, far, 1_000_000) }, dirX1e6, dirZ1e6, bossSpent: {}, area: createAreaHit(),
  };
  (world.skills.forge ??= []).push(state);
  if (echo === undefined) beginFilm(world, state.seat, state.id, state.skill);
  if (state.pressure) holdUnderPalm(world, state);
  tell(world, state, origin, state.centre, { stage: "forge-cast", castId: state.id, castTick: state.castTick, ...(echo !== undefined ? { echo: echo.i } : {}), x: mmOf(origin.x), z: mmOf(origin.z), toX: mmOf(state.centre.x), toZ: mmOf(state.centre.z) }, state.blows?.length ?? effect.strikes.length);
  return true;
}

/** `w100` in mHP before quality, element and cards. */
const milli = (world: World, state: ForgeCast, effect: ForgeEffect, w100: number): number =>
  mulDiv(mulDiv(mulDiv(w100 * STRENGTH.wHp, world.gPm, 100), world.survival ? effect.survivalDamagePm : 1000, 1000), state.slotDamagePm ?? 1000, 1000);

/** Where a disc lies, or the hero's place for a line. */
function placeOf(state: ForgeCast, blow: Pick<ForgeStrike, "alongMm" | "acrossMm" | "lengthMm">): PointU {
  const from = blow.lengthMm === undefined ? state.centre : state.origin, a = mmToU(blow.alongMm), c = mmToU(blow.acrossMm);
  return { x: from.x + mulDivSym(state.dirX1e6, a, 1_000_000) - mulDivSym(state.dirZ1e6, c, 1_000_000), z: from.z + mulDivSym(state.dirZ1e6, a, 1_000_000) + mulDivSym(state.dirX1e6, c, 1_000_000) };
}

function met(state: ForgeCast, blow: ForgeStrike, at: PointU, beast: BeastState): boolean {
  if (blow.once !== undefined && state.strokeHits?.[blow.once]?.[beast.serial]) return false;
  if (blow.innerMm !== undefined) {
    if (state.waveHits?.[beast.serial]) return false;
    if (blow.spots) {
      // A point inside any inner disc is outside this band, even if another disc reaches it.
      const x = beast.x - at.x, z = beast.z - at.z;
      const along = mulDivSym(x * state.dirX1e6 + z * state.dirZ1e6, 1, 1_000_000);
      const across = mulDivSym(z * state.dirX1e6 - x * state.dirZ1e6, 1, 1_000_000);
      let inside = false;
      for (const spot of blow.spots) {
        const d2 = dist2(across, along, mmToU(spot.acrossMm), mmToU(spot.alongMm));
        const inner = mmToU(spot.halfMm + blow.innerMm), outer = mmToU(spot.halfMm + blow.radiusMm);
        if (blow.innerMm > 0 && d2 <= inner * inner) return false;
        if (d2 <= outer * outer) inside = true;
      }
      return inside;
    }
    if (blow.innerMm > 0 && within(beast.x, beast.z, at.x, at.z, mmToU(blow.innerMm))) return false;
  }
  if (blow.lengthMm === undefined) {
    const radius = blow.great ? state.finishHitRadiusMm ?? blow.radiusMm : blow.radiusMm;
    return within(beast.x, beast.z, at.x, at.z, mmToU(radius));
  }
  const x = beast.x - at.x, z = beast.z - at.z, along = mulDivSym(x * state.dirX1e6 + z * state.dirZ1e6, 1, 1_000_000), across = mulDivSym(z * state.dirX1e6 - x * state.dirZ1e6, 1, 1_000_000);
  return along >= 0 && along <= mmToU(blow.lengthMm) && Math.abs(across) <= mmToU(blow.radiusMm);
}

function pinBeast(world: World, state: ForgeCast, beast: BeastState, release: number): void {
  const remaining = state.castTick + release - world.tick;
  const hold = state.pressure ? remaining : holdAllowance(world, beast, remaining);
  const hardUntil = world.tick + hold, serial = beast.serial;
  if (!hold || hardUntil <= (state.pins?.[serial]?.hardUntil ?? -1)) return;
  const pins = state.pins ??= {};
  // Even a shorter pin blocks the wave, but only the owner of a hold can undo it.
  if (hardUntil <= beast.hardUntil) {
    pins[serial] = { hardUntil };
    return;
  }
  // Several spears or simultaneous casts may extend the same hold. Save its original expiry.
  let previous = beast.hardUntil;
  for (const cast of world.skills.forge ?? []) {
    const pin = cast.pins?.[serial];
    if (pin?.hardUntil === beast.hardUntil && pin.previous !== undefined) previous = pin.previous;
  }
  pins[serial] = { hardUntil, previous };
  beast.hardUntil = hardUntil;
}

// Movement precedes strikes. Keep the press tick itself pinned, including
// newcomers and reused slots. A pre-existing warning still resolves at its original tick.
function holdUnderPalm(world: World, state: ForgeCast): void {
  const p = state.pressure;
  if (!p || world.tick > state.castTick + p.press) return;
  for (const b of world.beasts.list) {
    if (!b.alive || b.boss || b.general || b.tier === "general" || state.pins?.[b.serial]) continue;
    if (within(b.x, b.z, state.centre.x, state.centre.z, mmToU(p.radiusMm))) pinBeast(world, state, b, p.press + 1);
  }
}

export function stepForgePressure(world: World): void {
  for (const state of world.skills.forge ?? []) if (state.pressure) holdUnderPalm(world, state);
}

function land(world: World, state: ForgeCast, effect: ForgeEffect, blow: ForgeStrike, k: number): void {
  // The bell goes with him: its blows go out from where he stands, as its shield does (wards.ts bellGuards).
  const at = state.bellGuard ? heroNow(world, state.seat, state.origin) : placeOf(state, blow), source = skillById(state.skill).source;
  const victims = world.beasts.list.filter((beast) => beast.alive && met(state, blow, at, beast)).sort((a, b) => dist2(a.x, a.z, at.x, at.z) - dist2(b.x, b.z, at.x, at.z) || a.serial - b.serial);
  tell(world, state, state.origin, at, { stage: "forge-strike", castId: state.id, castTick: state.castTick, k, x: mmOf(at.x), z: mmOf(at.z), ...(blow.great ? { great: true as const } : {}) }, victims.length);
  const each = milli(world, state, effect, blow.w100), bossCap = milli(world, state, effect, effect.bossCapW100);
  const room = (beast: BeastState): number => beast.boss ? Math.min(each, Math.max(0, bossCap - (state.bossSpent[beast.serial] ?? 0))) : each;
  let left = milli(world, state, effect, blow.capW100);
  const takers = victims.filter((beast) => room(beast) > 0);
  const even = evenContacts(world.header.evenHits, state.skill);
  // All blows in this recipe share one cluster cap. Count future contacts
  // at current positions, including only one pass of each wave/stroke.
  const future = new Map<number, number>();
  const laterByBeast = new Map<number, number>();
  if (even && takers.some(b => b.cluster >= 0)) {
    const blows = state.blows ?? effect.strikes;
    for (const b of world.beasts.list) {
      if (!b.alive || b.cluster < 0) continue;
      const seen = new Set<number>();
      if (takers.includes(b) && blow.once !== undefined) seen.add(blow.once);
      let pulled = false;
      let wave = takers.includes(b) && blow.innerMm !== undefined;
      for (let j = k + 1; j < blows.length; j++) {
        const next = blows[j]!;
        // A pull to the cast centre can bring this body into the closing
        // discs. An off-centre pull does not predict the separate spear hits.
        if (next.pullMm && !next.alongMm && !next.acrossMm && met(state, next, state.centre, b)) pulled = true;
        // A line pushes each side outwards before the next line lands.
        if (blow.lengthMm !== undefined && next.lengthMm !== undefined && takers.includes(b) &&
          blow.pushMm > next.radiusMm && next.acrossMm === blow.acrossMm) continue;
        if (!next.w100 || !next.capW100 || (next.innerMm !== undefined && wave) ||
          (next.once !== undefined && seen.has(next.once)) || (!pulled && !met(state, next, state.bellGuard ? at : placeOf(state, next), b))) continue;
        if (next.once !== undefined) seen.add(next.once);
        if (next.innerMm !== undefined) wave = true;
        laterByBeast.set(b.serial, (laterByBeast.get(b.serial) ?? 0) + 1);
        future.set(b.cluster, (future.get(b.cluster) ?? 0) + 1);
      }
    }
  }
  takers.forEach((beast, i) => {
    if (!beast.alive || left <= 0) return;
    const share = Math.min(room(beast), Math.ceil(left / (takers.length - i))), full = scaleHit(world, state.seat, share, state.grade, source, speciesDef(beast.species).element, state.card, beast);
    const amount = Math.max(1, Math.floor(full / 1000));
    primeGradedArea(world, state.area, beast, state.slotDamagePm);
    const contacts = even ? clusterHits(takers, i) : 1;
    damageBeast(world, beast, amount, "typed", { clusterHits: contacts, later: laterByBeast.get(beast.serial), clusterReserve: future.get(beast.cluster), seat: state.seat, source, skill: state.skill, grade: state.grade, scaled: true, preScaledCrit: (state.card?.critPm ?? 1000) > 1000, area: state.area });
    left -= share;
    if (beast.boss) state.bossSpent[beast.serial] = (state.bossSpent[beast.serial] ?? 0) + share;
  });
  // Only the boss cap can exclude a taker. A pin or a push with no damage budget is not a blow.
  if (even && each > 0 && blow.capW100 > 0) {
    for (const beast of victims) {
      if (!beast.alive || !beast.boss || takers.includes(beast)) continue;
      const full = scaleHit(world, state.seat, each, state.grade, source, speciesDef(beast.species).element, state.card, beast);
      damageBeast(world, beast, Math.max(1, Math.floor(full / 1000)), "typed", {
        seat: state.seat, source, skill: state.skill, grade: state.grade, scaled: true, preScaledCrit: (state.card?.critPm ?? 1000) > 1000, area: state.area, limit: 0,
      });
    }
  }
  for (const beast of victims) {
    if (blow.once !== undefined) {
      const groups = state.strokeHits ??= {};
      (groups[blow.once] ??= {})[beast.serial] = true;
    }
    if (blow.innerMm !== undefined) (state.waveHits ??= {})[beast.serial] = true;
    if (blow.great) postureHit(world, beast, effect.posture, source);
    if (!beast.alive || beast.boss || beast.tier === "general" || (state.pressure && beast.general)) continue;
    if (blow.pin !== undefined && beast.elite === null) pinBeast(world, state, beast, blow.pin);
    if (blow.pullMm !== undefined) {
      // Never through the middle: they stop 1.5 m short of it.
      const way = Math.min(mmToU(blow.pullMm), isqrt(dist2(beast.x, beast.z, at.x, at.z)) - mmToU(1500));
      if (way > 0) pushBeast(world, beast, { x: 2 * beast.x - at.x, z: 2 * beast.z - at.z }, way);
    }
    if (blow.pushMm <= 0) continue;
    // Those the bell comes down among are carried out by its wall over 0.4 s, not thrown in one tick.
    if (state.wall && k === 0 && world.survival) continue;
    if (blow.innerMm !== undefined && world.skills.forge?.some(c => (c.pins?.[beast.serial]?.hardUntil ?? -1) > world.tick)) continue;
    if (blow.great) {
      if (state.skill === "loi-long") {
        const hold = world.survival && beast.posture !== null ? holdAllowance(world, beast, 18) : 18;
        if (hold > 0) beast.hardUntil = Math.max(beast.hardUntil, world.tick + 1 + hold);
      }
      if (state.skill === "thuy-long") addSlow(world, beast, state.skill, 22, 60);
      if (state.skill === "doc-long") addSlow(world, beast, state.skill, 12, 120);
    }
    // Away from the blow's middle; a line throws to its own side.
    let from: PointU = at;
    if (blow.way) {
      from = { x: beast.x - blow.way.dx, z: beast.z - blow.way.dz };
    } else if (blow.aside) {
      const { dx, dz } = blow.aside;
      const cross = dx * (beast.z - at.z) - dz * (beast.x - at.x);
      const side = cross < 0 || (cross === 0 && beast.serial % 2 === 1) ? -1 : 1;
      from = { x: beast.x + side * dz, z: beast.z - side * dx };
    } else if (blow.lengthMm !== undefined || (beast.x === at.x && beast.z === at.z)) {
      const x = beast.x - state.origin.x, z = beast.z - state.origin.z, side = z * state.dirX1e6 - x * state.dirZ1e6 < 0 ? -1 : 1;
      from = { x: beast.x + side * mulDivSym(state.dirZ1e6, 1000, 1_000_000), z: beast.z - side * mulDivSym(state.dirX1e6, 1000, 1_000_000) };
    }
    if (state.pressure && blow.great) {
      // Leave two integer units for the rounded length and components.
      const room = mmToU(blow.radiusMm) - isqrt(dist2(beast.x, beast.z, at.x, at.z)) - 2;
      pushBeast(world, beast, from, Math.min(room, mmToU(blow.pushMm)), true);
    } else pushBeast(world, beast, from, mmToU(blow.pushMm));
  }
}

/** One catch at SLAM, no damage or pull. BURST is the exclusive end of this hold. */
function closeDome(world: World, state: ForgeCast): void {
  const at = placeOf(state, EARTH_DOME), radius = mmToU(EARTH_DOME.radiusMm);
  for (const beast of world.beasts.list) {
    if (!beast.alive || beast.boss || beast.tier === "general" || !within(beast.x, beast.z, at.x, at.z, radius)) continue;
    const hold = holdAllowance(world, beast, EARTH_DOME.holdTicks);
    if (hold > 0) beast.hardUntil = Math.max(beast.hardUntil, world.tick + hold);
  }
}

export function stepForge(world: World): void {
  const casts = world.skills.forge;
  if (casts === undefined) return;
  let keep = 0;
  for (const state of casts) {
    if (state.pressure) holdUnderPalm(world, state);
    if (state.wall) wearBell(world, state);
    const age = bellAge(state, world.tick), effect = effectOf(state.skill);
    if (state.skill === "kiem-tho" && age === EARTH_DOME.tick) closeDome(world, state);
    (state.blows ?? effect.strikes).forEach((blow, k) => { if (blow.tick === age) land(world, state, effect, blow, k); });
    if (age >= effect.endTick) tell(world, state, state.origin, state.centre, { stage: "forge-end", castId: state.id, castTick: state.castTick });
    else casts[keep++] = state;
  }
  casts.length = keep;
}

/** Match over: what has not landed never will. After the last blow the view keeps its aftermath. */
export function cancelForge(world: World): void {
  const casts = world.skills.forge;
  if (casts === undefined) return;
  for (const state of casts) {
    cancelFilm(world, state.id);
    if (state.pins) for (const beast of world.beasts.list) {
      const pin = state.pins[beast.serial];
      if (pin?.previous !== undefined && pin.hardUntil > world.tick && beast.hardUntil === pin.hardUntil) beast.hardUntil = pin.previous;
    }
    if (bellAge(state, world.tick) < (state.blows ?? effectOf(state.skill).strikes).at(-1)!.tick)
      tell(world, state, state.origin, state.centre, { stage: "forge-end", castId: state.id, castTick: state.castTick, cancelled: true });
  }
  casts.length = 0;
}
