/**
 * Ice meteor rain (lab v13): 40 meteors on the lab's fixed grid, then the four-way finishing blow at tick 494; with
 * `header.iceRain: "lotus"` the same rain on lab v16s1's slower ticks, the finish at tick 564 (data/frost-lance.ts LOTUS_RAIN).
 * The grid is planned once at cast time with integer hash jitter and never turns. Every wave front reads the
 * LIVE bodies each tick, like the lab's `reached`, and one blow touches a body at most once.
 */
import { HIT_AREA } from "../content/hit-area";
import { FROST_LANCE, LOTUS_RAIN } from "../content/data/frost-lance";
import { SURVIVAL } from "../content/rules";
import type { BeastState, CardWordEffect, Cast, FrostFx, Grade, PointU, SkillDef, World } from "../content/types";
import { clampToArena } from "./arena";
import { addSlow, areaClusterLeft, areaVictims, createAreaHit, damageBeast, splitLimit, scaleHit, wHpOf, type AreaHit } from "./combat";
import { emit } from "./events";
import { dist2, isqrt, mmToU, msToTicks, mulDiv, mulDivSym, U_PER_MM, uToM } from "./fixed";
import { holdAllowance } from "./mechanisms";
import { onField } from "./skills";
import { pushBeast } from "./survival-seek";
import { bossInRange, primeGradedArea, speciesDef, speciesW100 } from "./targeting";

const EFFECT = FROST_LANCE.effect;
/** Lab index of the finishing blow; 0–4 lead the volleys and 6–40 are the other meteors. */
export const FROST_FINISH_K = 5;
/** The automatic aim leads walkers to where they stand when the middle of the rain lands. */
const LEAD_TICKS = 228;
/** A walker stops this far from the caster (as the five-fall rain led it). */
const STOP_MM = 1500;

interface FrostPlan { readonly k: number; readonly launch: number; readonly hit: number; readonly flower: number; readonly col: number; readonly row: number; readonly pushMm: number }
interface FrostRain {
  /** plan[k].k === k. */
  readonly plan: readonly FrostPlan[];
  /** Same-tick order: hit tick, then k (then distance and serial, from areaVictims). */
  readonly order: readonly number[];
  readonly endTick: number;
  readonly leadTicks: number;
}
const rainOf = (strikes: readonly FrostPlan[], endTick: number, leadTicks: number): FrostRain => {
  const plan = [...strikes].sort((a, b) => a.k - b.k);
  return { plan, order: plan.map(p => p.k).sort((a, b) => plan[a]!.hit - plan[b]!.hit || a - b), endTick, leadTicks };
};
const finishPlan = (launch: number, hit: number): FrostPlan => ({ k: FROST_FINISH_K, launch, hit, flower: 0, col: 0, row: 0, pushMm: EFFECT.pushFinishMm });
/** The lab's own numbering: every fourth row of the table leads a volley (k 0–4), the rest count on from 6. */
const METEORS: FrostRain = (() => {
  let extra = FROST_FINISH_K + 1;
  return rainOf([...EFFECT.rain.map(([launch, flower, col, row], i) => {
    const volley = Math.floor(i / 4), k = i % 4 === 0 && volley < FROST_FINISH_K ? volley : extra++;
    return { k, launch, hit: launch + EFFECT.fallTicks, flower, col, row, pushMm: k < FROST_FINISH_K ? EFFECT.pushLeadMm : EFFECT.pushRainMm };
  }), finishPlan(EFFECT.finishLaunch, EFFECT.finishTick)], EFFECT.endTick, LEAD_TICKS);
})();
const LOTUSES: FrostRain = rainOf([...LOTUS_RAIN.rain.map(([launch, flower, col, row, k], i) => ({ k, launch, hit: launch + LOTUS_RAIN.fallTicks, flower, col, row,
  pushMm: k < FROST_FINISH_K ? LOTUS_RAIN.pushLeadMm : LOTUS_RAIN.pushRainMm[i % 4 === 0 ? 2 : i % 4 === 2 ? 1 : 0]! })),
  finishPlan(LOTUS_RAIN.finishLaunch, LOTUS_RAIN.finishTick)], LOTUS_RAIN.endTick, LOTUS_RAIN.leadTicks);
/** The match's rain, from its header: a replay always falls as it was played. */
const rainIn = (world: World): FrostRain => world.header?.iceRain === "lotus" ? LOTUSES : METEORS;

export interface FrostStrike {
  readonly k: number;
  readonly hitRadiusMm?: number;
  readonly at: PointU;
  /** Serials this blow has already touched. */
  readonly struck: number[];
}
export interface FrostCast {
  legacy?: { rain: number; finish: number; bySerial: Record<number, number> };
  readonly id: number;
  readonly castTick: number;
  readonly origin: PointU;
  /** Middle of the grid, the lab's (0, −9 m). */
  readonly at: PointU;
  readonly seat: number;
  readonly grade: Grade;
  readonly slotDamagePm?: number;
  readonly gradeDamagePm?: number;
  readonly card?: CardWordEffect;
  /** The 60 % cluster allowance, split between the rain and the finish when either first meets the cluster. */
  readonly rainArea: AreaHit;
  readonly finishArea: AreaHit;
  /** strikes[k].k === k. */
  readonly strikes: readonly FrostStrike[];
  readonly dealtBySerial: Record<number, number>;
  dealtRain: number;
  dealtFinish: number;
  /** The finish pool over the bodies inside its circle at the hit tick. */
  finishShare: number;
}
declare module "../content/types" {
  interface SkillsState { frostLances?: FrostCast[] }
}

/** Stateless Frost-only jitter: never advances combat, ai, props or crit streams. */
function frostScatterHash(seed: number, castId: number, castTick: number, k: number, attempt: number, channel: number): number {
  let h = (seed ^ 0x66726f73) >>> 0;
  for (const n of [castId, castTick, k, attempt, channel]) {
    h = Math.imul(h ^ n, 0x85ebca6b) >>> 0;
    h = (h ^ (h >>> 13)) >>> 0;
  }
  h = Math.imul(h ^ (h >>> 16), 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

const clampCentre = (world: World, p: PointU): PointU => world.arena ? clampToArena(p.x, p.z, undefined, world.arena) : p;

/** Where a walking foe will stand in the middle of the rain. */
function lead(world: World, beast: BeastState, origin: PointU): PointU {
  if (!world.survival) return { x: beast.x, z: beast.z };
  const d = isqrt(dist2(beast.x, beast.z, origin.x, origin.z));
  const move = Math.min(d - mmToU(STOP_MM), Math.round(beast.speedPm / 1000) * rainIn(world).leadTicks);
  return move <= 0 || d <= 0 ? { x: beast.x, z: beast.z }
    : { x: beast.x + mulDivSym(origin.x - beast.x, move, d), z: beast.z + mulDivSym(origin.z - beast.z, move, d) };
}

/**
 * The densest led crowd under the rain's own rectangle; the nearest row stays 3 m north of the caster, as in the lab.
 * Score = W covered; ties: nearer the caster, then serial. Foes farther than `rangeU` pull the centre to its edge only.
 */
function densestLed(world: World, origin: PointU, rangeU: number): PointU | null {
  const foes = areaVictims(world, origin.x, origin.z, mmToU(EFFECT.acquireMm));
  if (foes.length === 0) return null;
  const led = foes.map(b => {
    const p = lead(world, b, origin), d = isqrt(dist2(p.x, p.z, origin.x, origin.z));
    return d <= rangeU ? p : { x: origin.x + mulDivSym(p.x - origin.x, rangeU, d), z: origin.z + mulDivSym(p.z - origin.z, rangeU, d) };
  });
  const weight = foes.map(b => speciesW100(b.species, b.elite));
  const halfX = mmToU(EFFECT.colMm * 5 / 2 + EFFECT.rainRadiusMm), halfZ = mmToU(EFFECT.rowMm + EFFECT.rainRadiusMm);
  const north = origin.z - mmToU(EFFECT.z0Mm + EFFECT.rowMm);
  let best: PointU | null = null, bestScore = -1, bestD = 0, bestSerial = 0;
  for (let i = 0; i < foes.length; i++) {
    const at = clampCentre(world, { x: led[i]!.x, z: Math.min(led[i]!.z, north) });
    if (!onField(world, at)) continue;
    let score = 0;
    for (let j = 0; j < led.length; j++) if (Math.abs(led[j]!.x - at.x) <= halfX && Math.abs(led[j]!.z - at.z) <= halfZ) score += weight[j]!;
    const d = dist2(led[i]!.x, led[i]!.z, origin.x, origin.z), serial = foes[i]!.serial;
    if (score > bestScore || score === bestScore && (d < bestD || d === bestD && serial < bestSerial)) {
      best = at; bestScore = score; bestD = d; bestSerial = serial;
    }
  }
  return best;
}

/** The cursor in range as it is; else the boss in range; else the densest led crowd; else null. Never turns the grid. */
function frostCentre(world: World, cast: Cast, rangeU: number): PointU | null {
  if (cast.aim !== null) {
    const aim = clampCentre(world, cast.aim);
    if (onField(world, aim) && dist2(aim.x, aim.z, cast.origin.x, cast.origin.z) <= rangeU * rangeU) return { x: aim.x, z: aim.z };
  }
  const boss = bossInRange(world, cast.origin, rangeU);
  if (boss !== null) return { ...clampCentre(world, { x: boss.x, z: boss.z }) };
  return densestLed(world, cast.origin, rangeU);
}

export function resolveFrostLance(world: World, cast: Cast, def: SkillDef): boolean {
  if (def.effect.kind !== "frost-lance") return false;
  const graded = cast.gradeDamagePm !== undefined && cast.gradeSizePm !== undefined;
  if (graded && cast.aim !== null && !onField(world, cast.aim)) return false;
  const range = world.survival ? Math.max(EFFECT.rangeMm, SURVIVAL.pushes.slot4.clusterRangeMm) : EFFECT.rangeMm;
  const at = frostCentre(world, cast, mmToU(range));
  if (at === null) return false;
  const id = world.skills.nextId++, { plan } = rainIn(world);
  const jitter = (k: number, channel: number, mm: number): number => frostScatterHash(world.seed, id, world.tick, k, 0, channel) % (2 * mm + 1) - mm;
  const radii: Readonly<Partial<Record<number, number>>> | undefined = world.header.hitArea === 1
    ? (world.header.iceRain === "lotus" ? HIT_AREA.lotusMm : HIT_AREA.classicMm) : undefined;
  const state: FrostCast = {
    id, castTick: world.tick, origin: { ...cast.origin }, at, seat: cast.seat, grade: cast.quality,
    ...(cast.slotDamagePm !== undefined ? { slotDamagePm: cast.slotDamagePm } : {}),
    ...(graded ? { gradeDamagePm: cast.gradeDamagePm } : {}), ...(cast.card ? { card: cast.card } : {}),
    rainArea: createAreaHit(), finishArea: createAreaHit(),
    // A meteor may fall outside the arena: it still flies and bursts, it only finds nobody there.
    strikes: plan.map(({ k, col, row }) => ({ k, struck: [],
      ...(radii?.[k] !== undefined ? { hitRadiusMm: radii[k] } : {}),
      at: k === FROST_FINISH_K
      ? { x: at.x + mmToU(jitter(k, 1, EFFECT.finishJitterXMm)), z: at.z + mmToU(jitter(k, 2, EFFECT.finishJitterZMm) - EFFECT.finishZMm) }
      : { x: at.x + mmToU((2 * col - 5) * EFFECT.colMm / 2 + jitter(k, 1, EFFECT.jitterXMm)), z: at.z + mmToU((1 - row) * EFFECT.rowMm + jitter(k, 2, EFFECT.jitterZMm)) } })),
    dealtBySerial: {}, dealtRain: 0, dealtFinish: 0, finishShare: 0,
  };
  (world.skills.frostLances ??= []).push(state);
  frostEvent(world, state, at, {
    stage: "frost-charge", castId: id, castTick: state.castTick, x: uToMm(state.origin.x), z: uToMm(state.origin.z), centreX: uToMm(at.x), centreZ: uToMm(at.z),
    strikes: state.strikes.map(s => ({ k: s.k, launchTick: state.castTick + plan[s.k]!.launch, hitTick: state.castTick + plan[s.k]!.hit,
      flower: plan[s.k]!.flower, x: uToMm(s.at.x), z: uToMm(s.at.z), radiusMm: radiusOf(s.k) })),
  });
  return true;
}

const uToMm = (u: number): number => Math.round(u / U_PER_MM) + 0;
const radiusOf = (k: number): number => k === FROST_FINISH_K ? EFFECT.finishRadiusMm : EFFECT.rainRadiusMm;

/** `frost` carries mm for the view; the event's own x/z (caster, or the body) and toX/toZ stay metres like every skill-fx. */
function frostEvent(world: World, state: FrostCast, to: PointU, frost: FrostFx, from: PointU = state.origin): void {
  emit(world, { type: "skill-fx", seat: state.seat, skill: FROST_LANCE.id, stage: frost.stage,
    x: uToM(from.x), z: uToM(from.z), toX: uToM(to.x), toZ: uToM(to.z), count: frost.stage === "frost-charge" ? frost.strikes.length : 0, frost });
}

/** First contact with a cluster by either pool: snapshot its 60 % (talisman factor included) and give each pool half. */
function primeCluster(world: World, state: FrostCast, beast: BeastState): void {
  if (beast.cluster < 0 || state.rainArea.clusters.includes(beast.cluster)) return;
  const whole = createAreaHit();
  primeGradedArea(world, whole, beast, state.gradeDamagePm ?? state.slotDamagePm);
  const left = areaClusterLeft(world, whole, beast.cluster), rain = Math.floor(left / 2);
  state.rainArea.clusters.push(beast.cluster); state.rainArea.left.push(rain);
  state.finishArea.clusters.push(beast.cluster); state.finishArea.left.push(left - rain);
}

export function stepFrostLances(world: World): void {
  const casts = world.skills.frostLances;
  if (casts === undefined) return;
  const { plan, order, endTick } = rainIn(world);
  let keep = 0;
  for (const state of casts) {
    const age = world.tick - state.castTick;
    for (const k of order) {
      const ring = k === FROST_FINISH_K ? EFFECT.finishRingMm : EFFECT.rainRingMm;
      const wave = age - plan[k]!.hit;
      if (wave < 0) break; // `order` is sorted by hit tick.
      if (wave < ring.length) blow(world, state, state.strikes[k]!, wave, ring[wave]!, plan[k]!.pushMm);
    }
    if (age >= endTick) frostEvent(world, state, state.at, { stage: "frost-end", castId: state.id, castTick: state.castTick });
    else casts[keep++] = state;
  }
  casts.length = keep;
}

/** One tick of one wave front: every live body it has reached and not touched yet. */
function blow(world: World, state: FrostCast, strike: FrostStrike, wave: number, ringMm: number, throwMm: number): void {
  const { k, at, struck } = strike, finish = k === FROST_FINISH_K;
  const pm = state.gradeDamagePm ?? state.slotDamagePm ?? 1000;
  const hp = (w100: number): number => mulDiv(mulDiv(wHpOf(world, w100), world.survival ? EFFECT.survivalDamagePm : 1000, 1000), pm, 1000);
  const each = hp(finish ? EFFECT.finishW100 : EFFECT.rainW100), pool = hp(finish ? EFFECT.finishCapW100 : EFFECT.rainCapW100);
  const beastCap = hp(EFFECT.beastCastCapW100);
  if (wave === 0) {
    frostEvent(world, state, at, { stage: "frost-impact", castId: state.id, castTick: state.castTick, k, x: uToMm(at.x), z: uToMm(at.z), radiusMm: radiusOf(k) });
    if (finish) state.finishShare = Math.min(each, Math.floor(pool / Math.max(1, areaVictims(world, at.x, at.z, mmToU(strike.hitRadiusMm ?? EFFECT.finishRadiusMm)).length)));
  }
  const front = strike.hitRadiusMm === undefined ? ringMm : mulDiv(ringMm, strike.hitRadiusMm, radiusOf(k));
  const victims = areaVictims(world, at.x, at.z, mmToU(front), b => !struck.includes(b.serial));
  if (!victims.length) return;
  const even = world.header.evenHits === 1 && world.beasts.list.filter(b => b.alive).length > 1;
  let remaining = 0;
  const clusters = new Map<number, number>();
  if (even) {
    const age = world.tick - state.castTick, { plan } = rainIn(world);
    const duration = (finish ? EFFECT.finishRingMm : EFFECT.rainRingMm).length;
    // Count unspent fronts against current positions, including late arrivals.
    for (const next of state.strikes) {
      if ((next.k === FROST_FINISH_K) !== finish || age >= plan[next.k]!.hit + duration) continue;
      const radius = mmToU(next.hitRadiusMm ?? radiusOf(next.k));
      for (const b of world.beasts.list) {
        if (!b.alive || next.struck.includes(b.serial) || dist2(b.x,b.z,next.at.x,next.at.z) > radius * radius) continue;
        remaining++;
        if (b.cluster >= 0) clusters.set(b.cluster, (clusters.get(b.cluster) ?? 0) + 1);
      }
    }
  }
  for (const beast of victims) {
    if (!beast.alive) continue; // An earlier body in this same front may have taken it down (card effects).
    struck.push(beast.serial);
    const ref = { slot: beast.slot, serial: beast.serial }, from = { x: beast.x, z: beast.z };
    const old = world.header.evenHits === 1 ? state.legacy ??= { rain: 0, finish: 0, bySerial: {} } : undefined;
    const phase = finish ? "finish" : "rain";
    const legacy = old ? { dealt: 0, limit: Math.min(finish ? state.finishShare : each,
      pool - old[phase], beastCap - (old.bySerial[beast.serial] ?? 0)) } : undefined;
    const taken = state.dealtBySerial[beast.serial] ?? 0;
    const left = pool - (finish ? state.dealtFinish : state.dealtRain);
    const limit = even ? Math.min(finish ? state.finishShare : each, splitLimit("frost-lance", pool, left, remaining--), Math.max(0, beastCap - taken))
      : Math.max(0, Math.min(finish ? state.finishShare : each, left, beastCap - taken));
    const clusterHits = clusters.get(beast.cluster);
    if (clusterHits) clusters.set(beast.cluster, clusterHits - 1);
    const amount = scaleHit(world, state.seat, each, state.grade, "slot4", speciesDef(beast.species).element, state.card, beast, FROST_LANCE.element);
    primeCluster(world, state, beast);
    // The two area caps belong to one cast. Carry the rain's extra
    // payments into the final front before reserving its remaining floors.
    if (finish && even && beast.cluster >= 0) {
      const id = beast.cluster;
      const room = state.finishArea.floorRoom ??= {};
      if (room[id] === undefined) {
        const rain = areaClusterLeft(world, state.rainArea, id);
        const extra = (state.rainArea.legacyLeft?.[id] ?? rain) - rain;
        const cap = areaClusterLeft(world, state.finishArea, id);
        room[id] = Math.max(0, Math.floor(cap * 120 / 100) - Math.max(0, extra));
      }
    }
    const dealt = damageBeast(world, beast, amount, "typed", { seat: state.seat, source: "slot4", skill: "frost-lance", grade: state.grade, scaled: true,
      area: finish ? state.finishArea : state.rainArea, limit, legacy, clusterHits, card: state.card,
      strikeId: world.talismans ? "frost:" + state.id + ":" + k + ":" + beast.serial : undefined,
      talisman: state.gradeDamagePm !== undefined });
    if (old && legacy) {
      old[phase] += legacy.dealt;
      old.bySerial[beast.serial] = (old.bySerial[beast.serial] ?? 0) + legacy.dealt;
    }
    if (dealt > 0) {
      state.dealtBySerial[beast.serial] = taken + dealt;
      if (finish) state.dealtFinish += dealt;
      else state.dealtRain += dealt;
    }
    let hold = 0, pushMm = 0;
    if (beast.alive && !beast.boss && beast.tier !== "general") {
      pushMm = throwMm;
      pushBeast(world, beast, at, mmToU(pushMm));
      if (finish) {
        // xa10: an ordinary victim stays frozen for the authored time, newly spawned foes included. An elite's freeze shares
        // the survival hard-control budget with its posture break (mechanisms.ts), so the two never add up past 35 % of its life.
        const want = msToTicks(EFFECT.freezeMs);
        hold = world.survival && beast.posture !== null ? holdAllowance(world, beast, want) : want;
        if (hold > 0) beast.hardUntil = Math.max(beast.hardUntil, world.tick + 1 + hold);
        addSlow(world, beast, "frost-lance", EFFECT.slowPct, hold + msToTicks(EFFECT.slowMs));
      } else addSlow(world, beast, "frost-lance", EFFECT.rainSlow.pm / 10, EFFECT.rainSlow.ticks);
    }
    frostEvent(world, state, beast, { stage: "frost-hit", castId: state.id, castTick: state.castTick, k, beast: ref,
      x: uToMm(from.x), z: uToMm(from.z), toX: uToMm(beast.x), toZ: uToMm(beast.z), pushMm, holdTicks: hold }, from);
  }
}

/** Match over: a rain still falling never lands. No frost-end, so a victory after the finish keeps its aftermath on screen. */
export function cancelFrostLances(world: World): void {
  if (world.skills.frostLances !== undefined) world.skills.frostLances.length = 0;
}
