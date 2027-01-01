/**
 * Kiếm skills (canon §12.1, data/school-kiem.ts). `resolveCast` (Lane 3's
 * cast.ts asks it) looks for a target and, only when there is one, schedules
 * the hits and sets the slot's `cooldownUntil`; with no target it changes
 * nothing and answers false (the Cast stays held 3 s and asks every tick).
 *
 * - Ô 1: a word split over five swords (+6/+10/+14/+18/+22), ≤ 2 bands.
 *   Each sword hits every beast on the 14 × 1 m line fixed at Cast, with falloff.
 *   Kiếm Tâm: a Chớp adds a sword of 1/3 of the word on the last hit (once per 3 s).
 * - Ô 2: a 14 × 1.2 m line towards the soft target or the beast nearest the
 *   heart in 14 m, +72: 8 W on the first beast, −15 % each next (floor 40 %), Thế −20.
 * - Ô 3: Hộ thân makes a `ward` (wards.ts); thân pháp is `local`'s (dash.ts).
 * - Ô 4: a zone r 7 m at the cursor (on the field) or the densest cluster in
 *   14 m. Six stakes, ten beats, slow 20 %, then collapse. One cap per cast.
 * - Ô 5: needs a full Chân Nguyên and spends it; 3 volleys +30/+75/+120 in
 *   r 6 m: 10 W shared evenly, ≤ 2.5 W a beast, cluster cap 60 %, Thế −40.
 * - Myriad Swords (energy, any slot): van-kiem.ts.
 * - Ấn: its Thế is cast.ts's; Tẩy relights a captured node (formation.ts).
 * - Trial, off by default: a header with `swordKey2: "twin-pearl"` sends ô 2 to
 *   twin-pearl.ts (Twin Dragons, One Burning Pearl) instead of the line.
 * - The numbers above are the canon's slots. `resolveCast` goes by what the
 *   slot holds (skill-registry.ts `skillIn`) and its `effect.kind`; the cooldown
 *   lands on the physical slot, cards and damage shares follow the skill's family.
 * Ground skills use the last key's `aim` when it is on the field, else the
 * densest cluster in range (targeting.ts, canon §23.3 ties). Tích Kiếm: −8 % in
 * wave 1, +4 % a wave held, ≤ +24 % (combat.ts bucket).
 * Owner: Lane 4.
 */
import { clampToArena, insideArena } from "./arena";
import { cardProc, onCardResolve, stepCardEffects, talismanSlotCard } from "./card-word";
import { spreadPct } from "../content/even-hits";
import { soulSwordPm } from "../content/data/souls";
import { MIRROR } from "../content/data/forge";
import { SCHOOL_KIEM, TAM_PHAP } from "../content/data/school-kiem";
import { skillById, skillCooldownMs } from "../content/data/skill-registry";
import { CHAN_NGUYEN, DAMAGE, SIM, SURVIVAL, TALISMAN_RULES, matchMode } from "../content/rules";
import type { BeastState, Cast, Grade, PendingStrike, PointU, SeatSkills, SeatState, SkillDef, SkillId, SkillZone, SkillsState, SlotId, World, WorldInit } from "../content/types";
import { GRADES, TALISMANS } from "../content/data/talismans";
import { spendChanNguyen } from "./chan-nguyen";
import { skillOfCast } from "./cast-skill";
import { energySlots, energyWordOpen } from "./energy";
import { addSlow, reserveFront, clusterHits, evenShare, areaVictims, beastByRef, bucketPm, createAreaHit, damageBeast, queueStrike, scaleHit, splitWord, wHpOf, wordDamage } from "./combat";
import { cardDamagePm, cardParam, cardValue } from "./card-effects";
import { emit } from "./events";
import { isqrt, mmToU, msToTicks, mulDiv, mulDivSym, uToM, within } from "./fixed";
import { cleanseNode } from "./formation";
import { postureHit } from "./posture";
import { bossInRange, densestPoint, nearestToHeart, nearestToHero, primeGradedArea, speciesDef } from "./targeting";
import { heroArea } from "./skill-area";
import { pushBeast } from "./survival-seek";
import { createTwinPearlState, resolveTwinPearl, stepTwinPearl } from "./twin-pearl";
import { resolveFrostLance, stepFrostLances } from "./frost-lance";
import { resolveCrescent, stepCrescents } from "./crescent-barrage";
import { arrayCentre, arrayStakes } from "./sword-array";
import { createWard } from "./wards";
import { resolveAegis, stepAegis } from "./sword-aegis";
import { slotUpgradeFactors } from "./talismans";
import { resolveVanKiem, stepVanKiem } from "./van-kiem";
import { resolveForge, stepForge } from "./forge";
import { echoCast, resolveMirror, stepMirrors } from "./mirror";
import { dealSlotWord } from "./words";

// Lane 4 fields on its own state (reported for Lane 2 to fold into types.ts).
declare module "../content/types" {
  interface SeatSkills {
    /** Tick the seat's last ô 1 band lands its last sword; the next band follows it (canon §12.1). */
    bandEnd: number;
    /** Đánh nền may come again from this tick (the school's rate, combat.ts applyAuto). */
    autoReadyAt: number;
  }
  interface PendingStrike {
    /** auto (đánh nền), line-sword (ô 1), line (ô 2), zone (ô 4 opens), volley (ô 5). */
    readonly kind: "auto" | "line-sword" | "line" | "zone" | "volley";
    /** The sword leaves at this tick; all paths are fixed when queued. */
    readonly launchTick: number;
    /** Line swords emit their release once, even when a step starts after launchTick. */
    launched?: boolean;
    /** Where it goes: the line's end, the zone or volley centre. */
    to: PointU;
    /** The last strike of an ô 1 band: the seat's band count drops when it is done. */
    readonly bandLast: boolean;
    /** Sword or volley index in its Cast. */
    readonly part: number;
    readonly echoFactorPm?: number;
    /** Non-card part already applied to a soul sword at cast time. */
    readonly swordBucketPm?: number;
    readonly slotDamagePm?: number;
    readonly slotSizePm?: number;
    readonly gradeDamagePm?: number;
    readonly gradeSizePm?: number;
    readonly talisman?: Cast["talisman"];
    readonly splashAt?: PointU;
    /** A self of the hero swings it (sim/mirror.ts), 0–2. */
    readonly echo?: number;
  }
  interface SkillZone {
    /** One beat's P on each beast (0.60 W × g(K)), before M_q, and the Cast's grade. */
    readonly beatHp: number;
    readonly grade: Grade;
    readonly slotDamagePm?: number;
    readonly slotSizePm?: number;
    readonly gradeDamagePm?: number;
  }
}

export function createSkillsState(init: WorldInit): SkillsState {
  const seats: SeatSkills[] = [];
  for (let seat = 0; seat < Math.max(1, init.seats); seat += 1) {
    seats.push({ cooldownUntil: [0, 0, 0, 0, 0, 0], bands: 0, kiemTamReadyAt: 0, tichKiemPm: 0, bandEnd: -1, autoReadyAt: 0 });
  }
  const state: SkillsState = { seats, strikes: [], zones: [], nextId: 1 };
  // Trial key 2 (off by default): only a header that asks for it gets the key, so the default world is unchanged.
  if (init.header.swordKey2 === "twin-pearl") state.twinPearl = createTwinPearlState();
  return state;
}

// ── Aiming ─────────────────────────────────────────────────────────────────

/** The seat's soft target when it lives and stands within `rangeU` of `from`, else the beast nearest the heart there. */
export function skillTarget(world: World, seat: number, from: PointU, rangeU: number): BeastState | null {
  const boss = bossInRange(world, from, rangeU);
  if (boss !== null) return boss;
  const soft = world.seats[seat]?.softTarget ?? null;
  if (soft !== null) {
    const beast = beastByRef(world, soft);
    if (beast !== null && within(beast.x, beast.z, from.x, from.z, rangeU)) return beast;
  }
  return matchMode(world.header) === "survival" ? bossInRange(world, from, rangeU) ?? nearestToHero(world, seat, from, rangeU) : nearestToHeart(world, from, rangeU);
}

/** `point` lies on the field (the cursor of a ground skill, canon §5.1). */
export function onField(world: World, point: PointU): boolean {
  if (world.arena) return insideArena(point.x, point.z, world.arena);
  const field = world.stage.field;
  return point.x >= mmToU(field.minXMm) && point.x <= mmToU(field.maxXMm) && point.z >= mmToU(field.minZMm) && point.z <= mmToU(field.maxZMm);
}

/** A ground skill's point: the key's `aim` on the field, else the densest cluster within `rangeU` (canon §23.3), else null. */
export function groundPoint(world: World, aim: PointU | null, origin: PointU, rangeU: number, radiusU: number): PointU | null {
  if (world.arena && aim !== null) return clampToArena(aim.x, aim.z, undefined, world.arena);
  if (aim !== null && onField(world, aim)) return { x: aim.x, z: aim.z };
  const boss = bossInRange(world, origin, rangeU);
  return boss ? { x: boss.x, z: boss.z } : densestPoint(world, origin, rangeU, radiusU);
}

// ── Resolving a Cast ───────────────────────────────────────────────────────

const graded = (cast: Pick<Cast, "gradeDamagePm" | "gradeSizePm">): boolean => cast.gradeDamagePm !== undefined && cast.gradeSizePm !== undefined;
type Scaling = Pick<Cast, "gradeDamagePm" | "gradeSizePm" | "slotDamagePm" | "slotSizePm">;
const gradeFields = (cast: Cast) => ({
  ...(graded(cast) ? { gradeDamagePm: cast.gradeDamagePm, gradeSizePm: cast.gradeSizePm, talisman: cast.talisman } : {}),
  ...(cast.slotDamagePm !== undefined ? { slotDamagePm: cast.slotDamagePm, slotSizePm: cast.slotSizePm } : {}),
});
const gradeDamage = (value: number, cast: Scaling): number => graded(cast) ? mulDiv(value, cast.gradeDamagePm!, 1000)
  : cast.slotDamagePm !== undefined ? mulDiv(value, cast.slotDamagePm, 1000) : value;
const gradeSize = (value: number, cast: Scaling): number => graded(cast) ? mulDiv(value, cast.gradeSizePm!, 1000)
  : cast.slotSizePm !== undefined ? mulDiv(value, cast.slotSizePm, 1000) : value;

/** Skills other systems ask for by name: ô 1's band, the line of Cloudpiercer (and of the Echo cards), the array, the sword rain. */
const VOLLEY = skillById("ngu-kiem-quyet").def;
const LINE = skillById("nhat-tuyen-xuyen-van").def;
const ZONE = skillById("lac-kiem-tran").def;
const RAIN = skillById("thien-ha-kiem-vu").def;

function lineHalfWidth(world: World, cast: Scaling & Pick<Cast, "card">): number {
  const effect = LINE.effect;
  return effect.kind === "line" ? heroArea(world, gradeSize(mulDiv(mmToU(effect.widthMm), cast.card?.areaPm ?? 1000, 2000), cast)) : 0;
}

const strike = (fields: Omit<PendingStrike, "id">): Omit<PendingStrike, "id"> => fields;

/** A self's crescents sweep the way the hero's crowd lies from its own ground. */
function echoCrescent(world: World, cast: Cast, def: SkillDef): void {
  if (def.effect.kind !== "crescent-barrage" || cast.echo === undefined) return;
  const from = { x: cast.origin.x + cast.echo.dx, z: cast.origin.z + cast.echo.dz };
  resolveCrescent(world, { ...cast, origin: from }, groundPoint(world, null, from, mmToU(def.effect.aimRangeMm), mmToU(def.effect.aimRadiusMm)) ?? { x: from.x, z: from.z - mmToU(9000) }, def.effect, def.id as SkillId);
}

function swordCard(world: World, cast: Cast) {
  if (!cast.card) return {};
  return world.souls ? { card: cast.card, swordBucketPm: bucketPm(world, cast.seat, "slot1") } : { card: cast.card };
}

function volleyWidth(world: World, seat: number, base: number): number {
  const width = cardParam(world, "wide-sky-volley", "widthU", seat) || base;
  return world.talismans && world.tick < (world.cards?.counters.afterglowUntil ?? 0)
    ? mulDiv(width, 1000 + cardParam(world, "afterglow-blades", "widthBonusPm", seat), 1000) : width;
}

/** A self's five swords, from its own ground at the foes before it: a share of the same word, and none of the hero's two bands. */
function echoVolley(world: World, cast: Cast, def: SkillDef): void {
  const effect = def.effect;
  if (effect.kind !== "line-volley" || cast.echo === undefined) return;
  const from = { x: cast.origin.x + cast.echo.dx, z: cast.origin.z + cast.echo.dz }, range = mmToU(effect.rangeMm), target = skillTarget(world, cast.seat, from, range);
  const point = bossInRange(world, from, range) ?? densestPoint(world, from, mmToU(SURVIVAL.pushes.slot1.clusterRangeMm), volleyWidth(world, cast.seat, mmToU(effect.widthMm)) / 2) ?? target;
  if (point === null) return;
  const total = mulDiv(mulDiv(wordDamage(world, cast.seat, cast.quality, target === null ? undefined : speciesDef(target.species).element), effect.wordPct, 100), cast.slotDamagePm ?? 1000, 1000);
  const dx = point.x - from.x, dz = point.z - from.z || (point.x === from.x ? -1 : 0), d = isqrt(dx * dx + dz * dz) || 1, lengthU = mmToU(effect.lengthMm);
  const to = { x: from.x + mulDivSym(dx, lengthU, d), z: from.z + mulDivSym(dz, lengthU, d) };
  splitWord(total, effect.swords).forEach((amount, k) => {
    const hit = world.tick + effect.firstHitTick + k * effect.staggerTicks;
    queueStrike(world, strike({
      tick: hit, seat: cast.seat, skill: def.id, source: "slot1", actionId: cast.actionId, ...swordCard(world, cast), target: null, at: from,
      ...(world.survival ? { splashAt: { x: point.x, z: point.z } } : {}),
      amount, grade: cast.quality, posture: 0, kind: "line-sword", launchTick: hit - effect.firstHitTick, launched: false, to, bandLast: false, part: k, echo: cast.echo!.i,
    }));
  });
}

function resolveVolley(world: World, cast: Cast, seat: SeatState, skills: SeatSkills, def: SkillDef): boolean {
  const effect = def.effect;
  if (effect.kind !== "line-volley") return false;
  // ≤ 2 bands unfinished: the next word waits (held) until one is done.
  if (!world.souls && skills.bands >= effect.maxBands) return false;
  const widthU = volleyWidth(world, cast.seat, mmToU(effect.widthMm));
  const target = world.souls ? nearestToHero(world, cast.seat, cast.origin)
    : skillTarget(world, cast.seat, cast.origin, mmToU(effect.rangeMm));
  let point: PointU | null = target;
  if (world.survival && !world.souls) {
    const soft = seat.softTarget === null ? null : beastByRef(world, seat.softTarget);
    const inRange = soft !== null && within(soft.x, soft.z, cast.origin.x, cast.origin.z, mmToU(effect.rangeMm));
    point = cast.aim !== null && onField(world, cast.aim) ? cast.aim
      : bossInRange(world, cast.origin, mmToU(effect.rangeMm)) ?? (inRange ? soft : null) ?? densestPoint(world, cast.origin, mmToU(SURVIVAL.pushes.slot1.clusterRangeMm), widthU / 2) ?? target;
  }
  if (point === null) return false;
  const total = mulDiv(wordDamage(world, cast.seat, cast.quality, target === null ? undefined : speciesDef(target.species).element), effect.wordPct, 100);
  const shares = world.souls ? [mulDiv(total, soulSwordPm(world.header.seats[cast.seat]!.profile.e), 1000)] : splitWord(total, effect.swords);
  let dx = point.x - cast.origin.x;
  let dz = point.z - cast.origin.z;
  if (dx === 0 && dz === 0) dz = -1;
  const d = isqrt(dx * dx + dz * dz) || 1;
  const reach = cardParam(world, "wide-sky-volley", "lengthBonusU", cast.seat);
  const lengthU = (world.souls ? d : mmToU(effect.lengthMm)) + reach;
  const to = world.souls && !reach ? { x: point.x, z: point.z }
    : { x: cast.origin.x + mulDivSym(dx, lengthU, d), z: cast.origin.z + mulDivSym(dz, lengthU, d) };
  const base = !world.souls && skills.bandEnd > world.tick ? skills.bandEnd : world.tick;
  const end = base + effect.firstHitTick + (shares.length - 1) * effect.staggerTicks;
  let extra = 0;
  const tamPhap = TAM_PHAP[seat.loadout.tamPhap];
  if (!world.souls && seat.loadout.tamPhap === "kiem-tam" && cast.quality === "flash" && world.tick >= skills.kiemTamReadyAt) {
    extra = mulDiv(total, 1, tamPhap.extraShareDiv ?? 3);
    skills.kiemTamReadyAt = world.tick + msToTicks(tamPhap.extraEveryMs ?? 0);
  }
  for (let k = 0; k < shares.length; k += 1) {
    const hit = base + effect.firstHitTick + k * effect.staggerTicks;
    queueStrike(world, strike({
      tick: hit, seat: cast.seat, skill: def.id, source: "slot1", actionId: cast.actionId, ...swordCard(world, cast), target: null, at: { x: cast.origin.x, z: cast.origin.z },
      ...(world.survival ? { splashAt: { x: point.x, z: point.z } } : {}),
      amount: shares[k]!, grade: cast.quality, posture: 0, kind: "line-sword", launchTick: hit - effect.firstHitTick, launched: false, to, bandLast: extra === 0 && k === shares.length - 1, part: k,
    }));
  }
  if (extra > 0) {
    // Kiếm Tâm's sword flies with the band's last one (đề xuất: canon gives it no tick).
    const hit = end;
    queueStrike(world, strike({
      tick: hit, seat: cast.seat, skill: def.id, source: "slot1", actionId: cast.actionId, ...swordCard(world, cast), target: null, at: { x: cast.origin.x, z: cast.origin.z },
      ...(world.survival ? { splashAt: { x: point.x, z: point.z } } : {}),
      amount: extra, grade: cast.quality, posture: 0, kind: "line-sword", launchTick: hit - effect.firstHitTick, launched: false, to, bandLast: true, part: shares.length,
    }));
  }
  skills.bands += 1;
  skills.bandEnd = end;
  return true;
}

function resolveLine(world: World, cast: Cast, def: SkillDef, delay = 0, factorPm = 1000): boolean {
  const effect = def.effect;
  if (effect.kind !== "line") return false;
  const lengthU = gradeSize(mmToU(effect.lengthMm) + cardParam(world, "piercing-thread", "rangeBonusU", cast.seat), cast);
  const target = skillTarget(world, cast.seat, cast.origin, lengthU);
  const point = (world.survival || graded(cast)) && cast.aim !== null && onField(world, cast.aim) ? cast.aim : graded(cast) && cast.aim !== null ? null : target;
  if (point === null) return false;
  let dx = point.x - cast.origin.x;
  let dz = point.z - cast.origin.z;
  // On top of the target: the line goes north, towards the gates.
  if (dx === 0 && dz === 0) dz = -1;
  const d = isqrt(dx * dx + dz * dz) || 1;
  const to = { x: cast.origin.x + mulDivSym(dx, lengthU, d), z: cast.origin.z + mulDivSym(dz, lengthU, d) };
  queueStrike(world, strike({
    ...gradeFields(cast), tick: world.tick + effect.hitTick + delay, seat: cast.seat, skill: def.id, source: "slot2", actionId: cast.actionId, ...(cast.card ? { card: cast.card } : {}), target: null, at: { x: cast.origin.x, z: cast.origin.z },
    amount: gradeDamage(mulDiv(wHpOf(world, effect.w100), world.survival ? SURVIVAL.skillDamagePm.slot2 : 1000, 1000), cast),
    ...(factorPm !== 1000 ? { echoFactorPm: factorPm } : {}), grade: cast.quality, posture: effect.posture, kind: "line", launchTick: world.tick + delay, to, bandLast: false, part: delay > 0 ? 1 : 0,
  }));
  if (delay === 0) emit(world, { type: "skill-fx", seat: cast.seat, skill: def.id, stage: "line", x: uToM(cast.origin.x), z: uToM(cast.origin.z), toX: uToM(to.x), toZ: uToM(to.z), count: 1,
    ...(world.survival ? { widthM: uToM(2 * lineHalfWidth(world, cast)) } : {}) });
  return true;
}

function resolveZone(world: World, cast: Cast, def: SkillDef): boolean {
  const effect = def.effect;
  if (effect.kind !== "zone") return false;
  const rangeMm = world.survival ? Math.max(effect.rangeMm, SURVIVAL.pushes.slot4.clusterRangeMm) : effect.rangeMm;
  const range = mmToU(rangeMm);
  const point = bossInRange(world, cast.origin, range) ?? (graded(cast) && cast.aim !== null
    ? (onField(world, cast.aim) ? cast.aim : null) : groundPoint(world, cast.aim, cast.origin, range, mmToU(effect.radiusMm)));
  if (point === null) return false;
  const centre = arrayCentre(cast.origin, point, mmToU(effect.rangeMm));
  // One beat: W/s × beat length (1.2 W/s × 30 ticks / 60 Hz = 0.60 W).
  const beatW100 = mulDiv(effect.w100PerS, effect.beatTicks, SIM.tickHz);
  queueStrike(world, strike({
    ...gradeFields(cast), tick: world.tick + effect.openTick, seat: cast.seat, skill: def.id, source: "slot4", actionId: cast.actionId, ...(cast.card ? { card: cast.card } : {}), target: null, at: { x: cast.origin.x, z: cast.origin.z },
    amount: gradeDamage(mulDiv(wHpOf(world, beatW100), world.survival ? SURVIVAL.skillDamagePm.slot4 : 1000, 1000), cast), grade: cast.quality, posture: 0, kind: "zone", launchTick: world.tick, to: centre, bandLast: false, part: 0,
  }));
  return true;
}

/** Ô 5 of the canon; resolveCast checks and spends the full bar. */
function resolveUltimate(world: World, cast: Cast, def: SkillDef): boolean {
  const effect = def.effect;
  if (effect.kind !== "ultimate") return false;
  const rangeMm = world.survival ? SURVIVAL.pushes.ultimate.clusterRangeMm : effect.rangeMm;
  const radiusU = heroArea(world, gradeSize(mulDiv(mmToU(effect.radiusMm) + cardParam(world, "heaven-seal", "radiusBonusU", cast.seat), cast.card?.areaPm ?? 1000, 1000), cast));
  const point = graded(cast) ? (cast.aim !== null ? (onField(world, cast.aim) ? cast.aim : null) : groundPoint(world, null, cast.origin, mmToU(rangeMm), mmToU(effect.radiusMm))) : groundPoint(world, cast.aim, cast.origin, mmToU(rangeMm), radiusU);
  if (point === null || (!graded(cast) && areaVictims(world, point.x, point.z, radiusU).length === 0)) return false;
  const volleys = effect.hitTicks.length;
  const pool = splitWord(gradeDamage(wHpOf(world, graded(cast) ? TALISMAN_RULES.celestialCapW100 : effect.totalW100), cast), volleys);
  const posture = splitWord(effect.posture, volleys);
  for (let k = 0; k < volleys; k += 1) {
    queueStrike(world, strike({
      ...gradeFields(cast), tick: world.tick + effect.hitTicks[k]!, seat: cast.seat, skill: def.id, source: "slot5", actionId: cast.actionId, ...(cast.card ? { card: cast.card } : {}), target: null, at: { x: cast.origin.x, z: cast.origin.z },
      amount: pool[k]!, grade: cast.quality, posture: posture[k]!, kind: "volley", launchTick: world.tick, to: point, bandLast: false, part: k,
    }));
  }
  return true;
}

function echoThread(world: World, cast: Cast): void {
  const factor = cardValue(world, "echo-thread", "echoDamagePm", cast.seat);
  if (!factor) return;
  const fired = resolveLine(world, cast, LINE, msToTicks(cardValue(world, "echo-thread", "delayMs", cast.seat)), factor);
  if (fired || !world.souls) cardProc(world, cast.seat, "echo-thread", cast.origin);
}

/** A soul word (including a seal) owns its counters. Spending its souls never repeats them. */
function resolveSoulWord(world: World, cast: Cast): void {
  const min = cardValue(world, "scholars-echo", "minLetters", cast.seat);
  if (min && cast.card && cast.card.letters >= min) {
    const target = nearestToHero(world, cast.seat, cast.origin);
    if (target && resolveLine(world, { ...cast, aim: target }, LINE, 0, cardValue(world, "scholars-echo", "echoDamagePm", cast.seat)))
      cardProc(world, cast.seat, "scholars-echo", cast.origin);
  }
  onCardResolve(world, { ...cast, slot: 2 });
}

/**
 * Finds the Cast's target and schedules its hits; false when there is no valid
 * target (the Cast stays held). Never changes the world when it answers false.
 * On resolve: the slot's cooldown starts (`cooldownUntil`, read by words.ts).
 */
export function resolveCast(world: World, cast: Cast): boolean {
  const seat = world.seats[cast.seat];
  const skills = world.skills.seats[cast.seat];
  if (seat === undefined || skills === undefined || seat.downUntil > world.tick) return false;
  if (world.phase === "victory" || world.phase === "defeat") return false;
  // An Ấn's Thế (−35 / √seats) is cast.ts's; it needs its beast alive.
  if (cast.slot === "seal") {
    if (cast.target === null || beastByRef(world, cast.target) === null) return false;
    if (world.souls && cast.card) resolveSoulWord(world, cast);
    return true;
  }
  if (cast.slot === "cleanse") return cast.node !== null && cleanseNode(world, cast.node);
  const slot: SlotId = cast.slot;
  if (world.talismans && !graded(cast) && (slot === 5 || !world.talismans.slotState[cast.seat]?.[slot]?.unlocked
    || world.tick < (skills.cooldownUntil[slot] ?? 0))) return false;
  const upgrade = slotUpgradeFactors(world, cast.seat, slot);
  if (!graded(cast) && world.talismans && world.talismans.slotState[cast.seat]?.[slot]?.level)
    cast = { ...cast, slotDamagePm: upgrade.damagePm, slotSizePm: upgrade.sizePm };
  if (!graded(cast) && world.talismans && slot >= 2 && slot <= 4) {
    const card = talismanSlotCard(world, cast);
    const buff = world.cards?.slotBuffs?.[cast.seat]?.[slot];
    const sizePm = buff && world.tick < buff.untilTick ? buff.sizePm : 1000;
    cast = { ...cast, ...(card ? { card } : {}), slotDamagePm: upgrade.damagePm,
      slotSizePm: Math.min(1000 + TALISMAN_RULES.slotUpgradeCap.sizePm, mulDiv(upgrade.sizePm, sizePm, 1000)) };
  }
  const def = skillOfCast(world, cast)!;
  const entry = skillById(def.id)!;
  // An energy skill needs the full bar whatever slot holds it; a talisman opens its own for free.
  if (world.souls && entry.role === "attack" && !world.beasts.list.some(b => b.alive)) return false;
  const paid = !world.souls && !graded(cast) && entry.role === "energy";
  if (paid && seat.chanNguyenPm < CHAN_NGUYEN.full * 1000) return false;
  if (!world.souls && !graded(cast) && (def.effect.kind === "crescent-barrage" || def.effect.kind === "frost-lance") && world.tick < (skills.cooldownUntil[slot] ?? 0)) return false;
  let done = false;
  switch (def.effect.kind) {
    case "line-volley":
      done = resolveVolley(world, cast, seat, skills, def);
      break;
    case "line":
      done = !graded(cast) && world.skills.twinPearl !== undefined ? resolveTwinPearl(world, cast) : resolveLine(world, cast, def);
      break;
    case "ward": {
      // Hộ thân: a ward at the Cast's origin.
      const row = graded(cast) ? Object.values(GRADES).find(g => g.damagePm === cast.gradeDamagePm && g.sizePm === cast.gradeSizePm) : undefined;
      const ward = createWard(world, cast.seat, cast.origin, row ? TALISMAN_RULES.guard.swordWardBlocks[row.id]
        + (world.talismans && cast.talisman === "sword-ward" ? cardParam(world, "lotus-ward", "blocksBonus", cast.seat) : 0)
        : world.talismans ? Math.min(cardValue(world, "lotus-ward", "blocksMax", cast.seat) || 6,
          SURVIVAL.ward.blocks + cardParam(world, "lotus-ward", "blocksBonus", cast.seat)) : undefined);
      if (cast.slotSizePm !== undefined) world.wards.list[world.wards.list.length - 1] = { ...ward, radiusU: gradeSize(ward.radiusU, cast) };
      // Lab r16 (owner 13/12, in game 20/12): the three orbiting swords also stab clusters 8–16 m away (sword-aegis.ts).
      if (def.effect.aegis) resolveAegis(world, cast, def.effect.aegis);
      done = true;
      break;
    }
    case "dash":
      // Thân pháp: `local` glides on its own `cast resolved`.
      done = true;
      break;
    case "frost-lance":
      done = resolveFrostLance(world, cast, def);
      break;
    case "crescent-barrage": {
      const rangeMm = world.survival ? Math.max(def.effect.aimRangeMm, SURVIVAL.pushes.slot4.clusterRangeMm) : def.effect.aimRangeMm;
      const aim = graded(cast) && cast.aim !== null ? (onField(world, cast.aim) ? cast.aim : null) : groundPoint(world, cast.aim, cast.origin, mmToU(rangeMm), mmToU(def.effect.aimRadiusMm));
      done = aim !== null && resolveCrescent(world, cast, aim, def.effect, def.id as SkillId);
      break;
    }
    case "zone":
      done = resolveZone(world, cast, def);
      break;
    case "ultimate":
      done = resolveUltimate(world, cast, def);
      break;
    case "van-kiem":
      done = resolveVanKiem(world, cast, def);
      break;
    case "forge":
      done = resolveForge(world, cast, def);
      break;
    case "mirror":
      done = resolveMirror(world, cast, def);
      break;
  }
  if (done) {
    if (paid) spendChanNguyen(world, cast.seat);
    if (world.skills.mirrors !== undefined) echoCast(world, cast, def.effect.kind, MIRROR);
    let cooldownMs = skillCooldownMs(entry, world.survival !== undefined);
    if (entry.source === "slot4") {
      const reduction = cardParam(world, "tide-crescent", "cooldownReductionMs", cast.seat);
      if (reduction > 0) cooldownMs = Math.max(cardValue(world, "tide-crescent", "cooldownFloorMs", cast.seat), cooldownMs - reduction);
    }
    if (!world.souls && !graded(cast)) {
      cooldownMs = cast.slotDamagePm !== undefined ? mulDiv(cooldownMs, upgrade.cooldownPm, 1000) : cooldownMs;
      if (world.talismans && (slot === 2 || slot === 3 || slot === 4)) cooldownMs = mulDiv(cooldownMs, TALISMAN_RULES.slotCooldownPm[slot], 1000);
      skills.cooldownUntil[slot] = world.tick + msToTicks(cooldownMs);
    }
    if (world.souls) {
      if (slot === 1 && cast.card) resolveSoulWord(world, cast);
      if (def.effect.kind === "line") echoThread(world, cast);
    } else if (cast.card) {
      onCardResolve(world, cast);
      if (world.talismans ? cast.talisman === "cloudpiercer" || (!graded(cast) && entry.source === "slot2") : entry.source === "slot2") {
        echoThread(world, cast);
      }
      const letters = cast.card.letters;
      if (!world.talismans && !graded(cast) && slot >= 2 && cardValue(world, "scholars-echo", "minLetters", cast.seat) > 0 && letters >= cardValue(world, "scholars-echo", "minLetters", cast.seat)) {
        resolveLine(world, cast, LINE, 0, cardValue(world, "scholars-echo", "echoDamagePm", cast.seat));
        cardProc(world, cast.seat, "scholars-echo", cast.origin);
      }
    }
  }
  return done;
}

// ── Landing ────────────────────────────────────────────────────────────────

function bandDone(world: World, strike: PendingStrike): void {
  if (!strike.bandLast) return;
  const skills = world.skills.seats[strike.seat];
  if (skills !== undefined && skills.bands > 0) skills.bands -= 1;
}

/** Beasts inside the line a→b of half width `halfU`, along the line's order (ties: smaller beastId). */
function lineVictims(world: World, a: PointU, b: PointU, halfU: number): BeastState[] {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const length = isqrt(dx * dx + dz * dz);
  const out: { beast: BeastState; along: number }[] = [];
  if (length === 0) return [];
  for (const beast of world.beasts.list) {
    if (!beast.alive) continue;
    const vx = beast.x - a.x;
    const vz = beast.z - a.z;
    // along = |v| |d| cos, across = |v| |d| sin; inside: 0 ≤ along ≤ |d|², across ≤ half × |d|.
    const along = vx * dx + vz * dz;
    if (along < 0 || along > length * length) continue;
    if (Math.abs(vx * dz - vz * dx) > halfU * length) continue;
    out.push({ beast, along });
  }
  out.sort((p, q) => p.along - q.along || p.beast.serial - q.beast.serial);
  return out.map((item) => item.beast);
}

/** One line sword: already scaled word share; one cluster cap per sword. */
function landLineSword(world: World, strike: PendingStrike): void {
  const effect = VOLLEY.effect;
  if (effect.kind !== "line-volley") return;
  const word = world.souls ? strike.card : undefined;
  const size = word?.areaPm ?? 1000;
  const widthU = mulDiv(volleyWidth(world, strike.seat, mmToU(world.survival ? SURVIVAL.slot1HitWidthMm : effect.widthMm)), size, 1000);
  const victims = lineVictims(world, strike.at, strike.to, widthU / 2);
  if (strike.splashAt) {
    const splash = strike.splashAt;
    const radius = mulDiv(mmToU(SURVIVAL.slot1SplashMm), size, 1000);
    // Wide Sky reaches beyond the locked beast. Keep its original splash and hit each beast once.
    const extended = word && strike.echo === undefined && (strike.to.x !== splash.x || strike.to.z !== splash.z);
    for (const centre of extended ? [splash, strike.to] : [splash]) {
      for (const beast of areaVictims(world, centre.x, centre.z, radius)) if (!victims.includes(beast)) victims.push(beast);
    }
    emit(world, { type: "skill-fx", seat: strike.seat, skill: strike.skill, stage: "splash", x: uToM(strike.at.x), z: uToM(strike.at.z),
      toX: uToM(splash.x), toZ: uToM(splash.z), radiusM: uToM(radius), count: victims.length });
  }
  const area = createAreaHit();
  const state = world.survival;
  const gap = msToTicks(SURVIVAL.pushes.slot1.perBeastGapMs);
  const pushes = state ? (state.slot1Pushes ??= []) : null;
  if (pushes) {
    let keep = 0;
    for (const pair of pushes) if (world.tick - pair[1] < gap) pushes[keep++] = pair;
    pushes.length = keep;
  }
  for (let i = 0; i < victims.length; i += 1) {
    const factor = 1000 - effect.falloffPct * 10 * i;
    const factorPm = factor > effect.floorPct * 10 ? factor : effect.floorPct * 10;
    const beast = victims[i]!;
    // The share already includes the launch bucket. Add cards within that same cap,
    // evaluating Cull the Weak per victim without repeating quality, element or chain.
    let amount = strike.amount;
    if (word) {
      const base = strike.swordBucketPm ?? 0;
      const total = Math.min(DAMAGE.bucketCapPct * 10, base + cardDamagePm(world, strike.seat, "slot1", word, beast));
      amount = mulDiv(mulDiv(amount, 1000 + total, 1000 + base), word.critPm, 1000);
    }
    damageBeast(world, beast, amount, "typed", { seat: strike.seat, source: "slot1", skill: "ngu-kiem-quyet", grade: strike.grade, scaled: true, card: word, factorPm, area, clusterHits: clusterHits(victims, i), strikeId: world.talismans ? `slot1:${strike.seat}:${strike.actionId}` : undefined });
    const hero = world.heroes?.[strike.seat];
    if (pushes && hero && beast.alive && (beast.tier === "small" || beast.tier === "swarm") && !pushes.some((pair) => pair[0] === beast.serial)) {
      pushBeast(world, beast, hero, mmToU(SURVIVAL.pushes.slot1.pushMm));
      pushes.push([beast.serial, world.tick]);
    }
  }
}

function landLine(world: World, strike: PendingStrike): void {
  const def = LINE;
  if (def.effect.kind !== "line") return;
  const effect = def.effect;
  const victims = lineVictims(world, strike.at, strike.to, lineHalfWidth(world, strike));
  const area = createAreaHit();
  for (let i = 0; i < victims.length; i += 1) {
    const beast = victims[i]!;
    // First 100 %, −15 % each next, floor 40 %.
    const factor = 1000 - effect.falloffPct * 10 * i;
    const factorPm = factor > effect.floorPct * 10 ? factor : effect.floorPct * 10;
    primeGradedArea(world, area, beast, strike.gradeDamagePm ?? strike.slotDamagePm);
    damageBeast(world, beast, strike.amount, "typed", { seat: strike.seat, source: strike.source, skill: "nhat-tuyen-xuyen-van", grade: strike.grade, cleave: { launchTick: strike.launchTick, powerPm: factorPm }, factorPm: mulDiv(factorPm, strike.echoFactorPm ?? 1000, 1000), area, clusterHits: clusterHits(victims, i), card: strike.card, strikeId: world.talismans ? `skill:${strike.id}` : undefined, talisman: graded(strike) });
    if (strike.posture > 0) postureHit(world, beast, strike.posture, strike.source);
    if (world.survival) {
      const dx = strike.to.x - strike.at.x, dz = strike.to.z - strike.at.z;
      const cross = dx * (beast.z - strike.at.z) - dz * (beast.x - strike.at.x);
      const side = cross === 0 ? (beast.serial % 2 ? -1 : 1) : Math.sign(cross);
      // Local +X is right (-dz, dx), local -Z is forward. Keep squared lengths safe for boosted ranges.
      const length = isqrt(dx * dx + dz * dz);
      const from = {
        x: beast.x - mulDivSym(24 * dx - 97 * side * dz, 10000, length),
        z: beast.z - mulDivSym(24 * dz + 97 * side * dx, 10000, length),
      };
      pushBeast(world, beast, from, mulDiv(mmToU(SURVIVAL.pushes.slot2.pushMm), factorPm, 1000));
    }
  }
}

function openZone(world: World, strike: PendingStrike): void {
  const def = ZONE;
  if (def.effect.kind !== "zone") return;
  const effect = def.effect;
  const bonus = world.talismans ? cardParam(world, "heaven-seal", "radiusBonusU", strike.seat) : 0;
  const radius = (mm: number) => gradeSize(mulDiv(mmToU(mm) + bonus, strike.card?.areaPm ?? 1000, 1000), strike);
  const hp = (w100: number) => gradeDamage(mulDiv(wHpOf(world, w100), world.survival ? SURVIVAL.skillDamagePm.slot4 : 1000, 1000), strike);
  const zone: SkillZone = {
    id: strike.id, seat: strike.seat, skill: def.id, at: strike.to, castTick: strike.launchTick,
    stakes: arrayStakes(strike.to, world.seed, strike.id),
    radiusU: radius(effect.radiusMm), stakeRadiusU: radius(effect.stakeRadiusMm), fallRadiusU: radius(effect.fallRadiusMm),
    stakeHp: hp(effect.stakeW100), fallHp: hp(effect.fallW100),
    ...(graded(strike) ? { gradeDamagePm: strike.gradeDamagePm } : {}),
    ...(strike.slotDamagePm !== undefined ? { slotDamagePm: strike.slotDamagePm } : {}),
    ...(strike.card ? { card: strike.card } : {}),
    untilTick: strike.launchTick + effect.fallTick,
    nextBeat: strike.launchTick + effect.firstBeatTick,
    dealt: 0,
    cap: hp(graded(strike) ? TALISMAN_RULES.swordfallCapW100 : effect.capW100),
    beatHp: strike.amount,
    grade: strike.grade ?? "ok",
  };
  world.skills.zones.push(zone);
  emit(world, { type: "skill-fx", seat: strike.seat, skill: def.id, stage: "zone-open",
    array: { castId: zone.id, castTick: zone.castTick, stakes: zone.stakes }, radiusM: uToM(zone.radiusU), x: uToM(strike.at.x), z: uToM(strike.at.z), toX: uToM(zone.at.x), toZ: uToM(zone.at.z), count: 0 });
}

function landVolley(world: World, strike: PendingStrike): void {
  const def = RAIN;
  if (def.effect.kind !== "ultimate") return;
  const effect = def.effect;
  const radiusU = heroArea(world, gradeSize(mulDiv(mmToU(effect.radiusMm) + cardParam(world, "heaven-seal", "radiusBonusU", strike.seat), strike.card?.areaPm ?? 1000, 1000), strike));
  const victims = areaVictims(world, strike.to.x, strike.to.z, radiusU);
  emit(world, { type: "skill-fx", seat: strike.seat, skill: def.id, stage: "ultimate", ...(world.survival ? { radiusM: uToM(radiusU) } : {}), x: uToM(strike.at.x), z: uToM(strike.at.z), toX: uToM(strike.to.x), toZ: uToM(strike.to.z), count: victims.length });
  if (victims.length === 0 && !world.survival) return;
  // This volley's share of P, evenly; ≤ its share of the 2.5 W a beast (the cap is on P, before M_q).
  const capShares = splitWord(gradeDamage(wHpOf(world, effect.perBeastCapW100), strike), effect.hitTicks.length);
  const cap = capShares[strike.part] ?? 0;
  const each = victims.length > 0 ? mulDiv(strike.amount, 1, victims.length) : 0;
  const p = each < cap ? each : cap;
  const area = createAreaHit();
  for (const [i, beast] of victims.entries()) {
    primeGradedArea(world, area, beast, strike.gradeDamagePm ?? strike.slotDamagePm);
    if (world.survival) {
      const element = speciesDef(beast.species).element;
      const amount = scaleHit(world, strike.seat, each, strike.grade, "slot5", element, strike.card, beast);
      // Slot 1 has the same canon bucket but no card part: cards cannot raise this P cap.
      const ceiling = scaleHit(world, strike.seat, cap, strike.grade, "slot1", element);
      damageBeast(world, beast, Math.min(amount, ceiling), "typed", { seat: strike.seat, source: strike.source, skill: "thien-ha-kiem-vu", grade: strike.grade, scaled: true, area, clusterHits: clusterHits(victims, i), card: strike.card, strikeId: world.talismans ? `skill:${strike.id}` : undefined, talisman: graded(strike) });
    } else damageBeast(world, beast, p, "typed", { seat: strike.seat, source: strike.source, skill: "thien-ha-kiem-vu", grade: strike.grade, area, clusterHits: clusterHits(victims, i), strikeId: world.talismans ? `skill:${strike.id}` : undefined, talisman: graded(strike) });
    if (strike.posture > 0) postureHit(world, beast, strike.posture, strike.source);
  }
  // Clear the hero's surroundings after the final damage, even with an empty aimed zone.
  if (world.survival && strike.part === effect.hitTicks.length - 1) {
    const hero = world.heroes?.[strike.seat];
    if (hero) for (const beast of world.beasts.list) {
      if (beast.alive && within(beast.x, beast.z, hero.x, hero.z, mmToU(SURVIVAL.pushes.ultimate.pushWithinMm))) {
        pushBeast(world, beast, hero, mmToU(SURVIVAL.pushes.ultimate.pushMm));
      }
    }
  }
}

function arrayHit(world: World, zone: SkillZone, kind: "stake" | "pulse" | "fall", at: PointU, radius: number, hp: number, pushMm: number): void {
  const area = createAreaHit();
  const victims = areaVictims(world, at.x, at.z, radius);
  const even = world.header.evenHits === 1 && world.beasts.list.filter(b => b.alive).length > 1;
  let remaining = victims.length;
  const effect = ZONE.effect;
  if (even && remaining && kind !== "fall" && effect.kind === "zone") {
    const age = world.tick - zone.castTick;
    const beats = Math.max(0, Math.ceil((Math.min(effect.fallTick, effect.firstBeatTick + msToTicks(effect.durationMs)) -
      (zone.nextBeat - zone.castTick)) / effect.beatTicks));
    for (const b of world.beasts.list) if (b.alive) {
      for (const [i, stake] of zone.stakes.entries())
        if (effect.stakeTick + i * effect.staggerTicks > age && within(b.x,b.z,stake.x,stake.z,zone.stakeRadiusU)) remaining++;
      if (within(b.x,b.z,zone.at.x,zone.at.z,zone.radiusU)) remaining += beats;
      if (within(b.x,b.z,zone.at.x,zone.at.z,zone.fallRadiusU)) remaining++;
    }
  }
  if (even) reserveFront(world, area, victims, zone.cap - (zone.legacyDealt ?? 0), zone, "slot4", () => hp);
  for (const [i, beast] of victims.entries()) {
    const left = zone.cap - zone.dealt;
    if (left <= 0 && world.header.evenHits !== 1) break;
    primeGradedArea(world, area, beast, zone.gradeDamagePm ?? zone.slotDamagePm);
    const legacy = world.header.evenHits === 1 ? { limit: zone.cap - (zone.legacyDealt ?? 0), dealt: 0 } : undefined;
    // Scale the priority hit as well as its pool. Spending full single hits
    // would burn the whole pool before a second pulse can finish anyone.
    let limit = left, first = 0;
    if (even) {
      const pct = spreadPct("lac-kiem-tran");
      const reserve = Math.floor(zone.cap * pct / 100);
      const focus = Math.max(0, zone.cap - reserve - (zone.focusPaid ?? 0));
      const single = scaleHit(world, zone.seat, hp, zone.grade, "slot4", speciesDef(beast.species).element, zone.card, beast);
      first = Math.min(focus, Math.ceil(single * (100 - pct) / 100));
      limit = Math.min(left, first + evenShare(left - focus, remaining--));
    }
    const dealt = damageBeast(world, beast, hp, "typed", { legacy, seat: zone.seat, source: "slot4", skill: "lac-kiem-tran", grade: zone.grade, area, limit, clusterHits: clusterHits(victims, i),
      // Every pulse opens its own area budget: later pulses must not reserve from this one, or a hurt swarm lives on.
      card: zone.card, strikeId: world.talismans ? `zone:${zone.id}:${world.tick}` : undefined, talisman: zone.gradeDamagePm !== undefined });
    if (legacy) zone.legacyDealt = (zone.legacyDealt ?? 0) + legacy.dealt;
    if (!dealt) continue;
    if (legacy) zone.focusPaid = (zone.focusPaid ?? 0) + (even ? Math.min(first, dealt) : dealt);
    zone.dealt += dealt;
    emit(world, { type: "skill-fx", seat: zone.seat, skill: zone.skill, stage: "zone-hit", count: 1,
      array: { castId: zone.id, castTick: zone.castTick, kind, beast: { slot: beast.slot, serial: beast.serial }, pushMm: world.survival ? pushMm : 0 },
      x: uToM(beast.x), z: uToM(beast.z), toX: uToM(at.x), toZ: uToM(at.z) });
    if (world.survival && pushMm > 0) pushBeast(world, beast, at, mmToU(pushMm));
  }
}

function stepZones(world: World): void {
  const zones = world.skills.zones;
  const def = ZONE;
  if (def.effect.kind !== "zone") return;
  const effect = def.effect;
  let keep = 0;
  for (let index = 0; index < zones.length; index += 1) {
    const zone = zones[index]!;
    const age = world.tick - zone.castTick;
    if (world.tick >= zone.untilTick) {
      if (world.tick === zone.untilTick) arrayHit(world, zone, "fall", zone.at, zone.fallRadiusU, zone.fallHp, effect.fallPushMm);
      emit(world, { type: "skill-fx", seat: zone.seat, skill: zone.skill, stage: "zone-close", x: uToM(zone.at.x), z: uToM(zone.at.z), toX: uToM(zone.at.x), toZ: uToM(zone.at.z), count: 0 });
      continue;
    }
    const elapsed = age - effect.stakeTick;
    const i = Math.floor(elapsed / effect.staggerTicks);
    if (i >= 0 && i < zone.stakes.length && elapsed % effect.staggerTicks === 0)
      arrayHit(world, zone, "stake", zone.stakes[i]!, zone.stakeRadiusU, zone.stakeHp, effect.stakePushMm);
    if (age >= effect.firstBeatTick) {
      for (const beast of world.beasts.list) if (beast.alive && within(beast.x, beast.z, zone.at.x, zone.at.z, zone.radiusU)) addSlow(world, beast, def.id, effect.slowPct);
      if (world.tick === zone.nextBeat && age < effect.firstBeatTick + msToTicks(effect.durationMs)) {
        zone.nextBeat += effect.beatTicks;
        arrayHit(world, zone, "pulse", zone.at, zone.radiusU, zone.beatHp, 0);
      }
    }
    zones[keep] = zone;
    keep += 1;
  }
  zones.length = keep;
}

/** Tích Kiếm: −8 % in wave 1, +4 % for each wave held, ≤ +24 % (canon §12.1), ‰. */
export function tichKiemPmFor(world: World): number {
  const def = TAM_PHAP["tich-kiem"];
  const pct = (def.firstWavePct ?? 0) + (def.perWavePct ?? 0) * world.waves.endedThrough;
  const cap = def.capPct ?? 0;
  return (pct > cap ? cap : pct) * 10;
}

/** Launches line swords once and lands strikes due this tick, beats zones, keeps Tích Kiếm, asks the energy slots for their word. */
export function stepSkills(world: World): void {
  if (world.phase === "victory" || world.phase === "defeat") return;
  const tich = tichKiemPmFor(world);
  for (let seat = 0; seat < world.skills.seats.length; seat += 1) {
    const skills = world.skills.seats[seat]!;
    skills.tichKiemPm = world.seats[seat]?.loadout.tamPhap === "tich-kiem" ? tich : 0;
  }
  const strikes = world.skills.strikes;
  let keep = 0;
  for (let index = 0; index < strikes.length; index += 1) {
    const item = strikes[index]!;
    if (item.kind === "auto") {
      strikes[keep] = item;
      keep += 1;
      continue;
    }
    if (item.kind === "line" && item.part === 1 && world.tick === item.launchTick) emit(world, { type: "skill-fx", seat: item.seat, skill: item.skill, stage: "line", x: uToM(item.at.x), z: uToM(item.at.z), toX: uToM(item.to.x), toZ: uToM(item.to.z), count: 1,
      ...(world.survival ? { widthM: uToM(2 * lineHalfWidth(world, item)) } : {}) });
    if (item.kind === "line-sword" && world.tick >= item.launchTick && !item.launched) {
      emit(world, { type: "skill-fx", seat: item.seat, skill: item.skill, stage: "volley", x: uToM(item.at.x), z: uToM(item.at.z), toX: uToM(item.to.x), toZ: uToM(item.to.z), count: 1, ...(item.echo !== undefined ? { self: item.echo } : {}) });
      item.launched = true;
    }
    if (item.tick > world.tick) {
      strikes[keep] = item;
      keep += 1;
      continue;
    }
    if (item.kind === "line-sword") {
      landLineSword(world, item);
      bandDone(world, item);
    } else if (item.kind === "line") landLine(world, item);
    else if (item.kind === "zone") openZone(world, item);
    else landVolley(world, item);
  }
  strikes.length = keep;
  stepCrescents(world);
  stepAegis(world);
  stepFrostLances(world);
  stepVanKiem(world);
  stepMirrors(world, (cast) => { const def = skillOfCast(world, cast)!; if (def.effect.kind === "forge") resolveForge(world, cast, def); else if (def.effect.kind === "crescent-barrage") echoCrescent(world, cast, def); else echoVolley(world, cast, def); });
  stepForge(world);
  stepZones(world);
  stepTwinPearl(world);
  stepCardEffects(world);
  // A full bar asks every energy slot for its word the same tick (canon §6.6; words.ts would on the next).
  if (!world.souls && !world.talismans) for (const seat of world.seats) if (energyWordOpen(world, seat.seat)) for (const slot of energySlots(world, seat.seat)) if (energyWordOpen(world, seat.seat, slot)) dealSlotWord(world, seat.seat, slot);
}
