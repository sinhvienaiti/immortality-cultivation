/** Frost rain: cast-time integer scatter, five independent ring snapshots and one shared damage budget. */
import { FROST_LANCE } from "../content/data/frost-lance";
import { SURVIVAL } from "../content/rules";
import type { BeastRef, CardWordEffect, Cast, Grade, PointU, SkillDef, SkillEffect, World } from "../content/types";
import { clampToArena } from "./arena";
import { addSlow, areaVictims, beastByRef, createAreaHit, damageBeast, scaleHit, wHpOf, type AreaHit } from "./combat";
import { emit } from "./events";
import { dist2, isqrt, mmToU, msToTicks, mulDiv, mulDivSym, uToM } from "./fixed";
import { heroArea } from "./skill-area";
import { groundPoint, onField } from "./skills";
import { pushBeast } from "./survival-seek";
import { bossInRange, primeGradedArea, speciesDef } from "./targeting";

type FrostEffect = Extract<SkillEffect, { kind: "frost-lance" }>;
/** The camera looks north from +z; the hero's dais remains outside every centre. */
const HERO_CLEAR_MM = 6000;
const FRONT_MM = 1000;
interface FrostBlock {
  readonly k: number;
  readonly at: PointU;
  readonly launchTick: number;
  readonly impactTick: number;
  readonly victims: { readonly beast: BeastRef; readonly hitTick: number; hit: boolean }[];
  launched: boolean;
  impacted: boolean;
  share: number;
}
export interface FrostCast {
  readonly id: number;
  readonly castTick: number;
  readonly launchTick: number;
  readonly impactTick: number;
  readonly origin: PointU;
  readonly at: PointU;
  readonly radiusMm: number;
  readonly seat: number;
  readonly grade: Grade;
  readonly slotDamagePm?: number;
  readonly gradeDamagePm?: number;
  readonly card?: CardWordEffect;
  readonly area: AreaHit;
  readonly blocks: FrostBlock[];
  readonly hitsBySerial: Record<number, number>;
  dealt: number;
}
declare module "../content/types" {
  interface SkillsState { frostLances?: FrostCast[] }
}

/** Stateless Frost-only scatter: never advances combat, ai, props or crit streams. */
function frostScatterHash(seed: number, castId: number, castTick: number, k: number, attempt: number, channel: number): number {
  let h = (seed ^ 0x66726f73) >>> 0;
  for (const n of [castId, castTick, k, attempt, channel]) {
    h = Math.imul(h ^ n, 0x85ebca6b) >>> 0;
    h = (h ^ (h >>> 13)) >>> 0;
  }
  h = Math.imul(h ^ (h >>> 16), 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

/** Score a whole forward annulus, including empty ground; a compact swarm cannot pull all five falls together. */
function scatter(world: World, cast: Cast, effect: FrostEffect, first: PointU | null, id: number, rangeMm: number): { k: number; at: PointU }[] | null {
  const points: { k: number; at: PointU }[] = [];
  const range = mmToU(rangeMm), near = mmToU(HERO_CLEAR_MM), radius = mmToU(heroArea(world, effect.radiusMm));
  const beasts = areaVictims(world, cast.origin.x, cast.origin.z, range + radius).sort((a, b) => a.serial - b.serial);
  if (first === null && beasts.length === 0) return null;
  const bounded = (p: PointU): PointU | null => {
    const at = world.arena ? clampToArena(p.x, p.z, undefined, world.arena) : p;
    const d2 = dist2(cast.origin.x, cast.origin.z, at.x, at.z);
    return onField(world, at) && at.z <= cast.origin.z + mmToU(FRONT_MM) && d2 >= near * near && d2 <= range * range ? at : null;
  };
  const ground: PointU[] = [];
  // Integer grid guarantees alternatives even with no distant foes; hash jitter varies the silhouette per cast.
  for (let x = -rangeMm; x <= rangeMm; x += 1000) for (let z = -rangeMm; z <= FRONT_MM; z += 1000) {
    const at = bounded({ x: cast.origin.x + mmToU(x), z: cast.origin.z + mmToU(z) });
    if (at !== null) ground.push(at);
  }
  for (let k = 0; k < effect.falls; k++) {
    const lead = beasts.map(beast => {
      if (!world.survival) return { x: beast.x, z: beast.z };
      const d = isqrt(dist2(beast.x, beast.z, cast.origin.x, cast.origin.z));
      const covered = points.some(p => dist2(p.at.x, p.at.z, beast.x, beast.z) <= radius * radius);
      const ticks = effect.chargeTicks + effect.fallTicks + (covered ? 0 : k * effect.staggerTicks);
      const move = Math.min(d - mmToU(1500), Math.round(beast.speedPm / 1000) * ticks);
      return move <= 0 || d <= 0 ? { x: beast.x, z: beast.z }
        : { x: beast.x + mulDivSym(cast.origin.x - beast.x, move, d), z: beast.z + mulDivSym(cast.origin.z - beast.z, move, d) };
    });
    const candidates = [...ground];
    for (let i = 0; i < lead.length; i++) {
      const b = lead[i]!, serial = beasts[i]!.serial;
      const jx = frostScatterHash(world.seed, id, world.tick, k, serial, 1) % (2 * effect.jitterMm + 1) - effect.jitterMm;
      const jz = frostScatterHash(world.seed, id, world.tick, k, serial, 2) % (2 * effect.jitterMm + 1) - effect.jitterMm;
      for (const [dx, dz] of [[0, 0], [jx, jz], [-4000, 0], [4000, 0], [0, -4000], [0, 4000]]) {
        const at = bounded({ x: b.x + mmToU(dx!), z: b.z + mmToU(dz!) });
        if (at !== null) candidates.push(at);
      }
    }
    // Explicit aim survives only inside the same annulus and forward half-plane as every other fall.
    const preferredBoss = world.survival && cast.aim === null ? bossInRange(world, cast.origin, range) : null;
    const explicit = cast.aim !== null && first !== null && onField(world, first) && dist2(first.x, first.z, cast.origin.x, cast.origin.z) <= range * range;
    const aimed = k === 0 && first !== null ? (preferredBoss || explicit ? first : bounded(first)) : null;
    let chosen: PointU | null = aimed;
    const coverage = lead.map(b => points.filter(p => dist2(p.at.x, p.at.z, b.x, b.z) <= radius * radius).length);
    for (const spacingMm of [effect.spacingMm, 4000, 3000]) {
      if (chosen !== null) break;
      const spacing = mmToU(spacingMm);
      let best = -Infinity, tie = -1;
      for (let i = 0; i < candidates.length; i++) {
        const at = candidates[i]!;
        let nearest = range;
        for (const p of points) nearest = Math.min(nearest, isqrt(dist2(p.at.x, p.at.z, at.x, at.z)));
        if (nearest < spacing) continue;
        let fresh = 0, once = 0;
        for (let j = 0; j < lead.length; j++) if (dist2(at.x, at.z, lead[j]!.x, lead[j]!.z) <= radius * radius) {
          if (coverage[j] === 0) fresh++;
          else if (coverage[j] === 1) once++;
        }
        // New victims lead, then a permitted second hit; empty ground loses to either.
        const score = fresh * 20000 + once * 7000 + Math.floor(nearest / 60) - (fresh + once === 0 ? 15000 : 0);
        const roll = frostScatterHash(world.seed, id, world.tick, k, i, 0);
        if (score > best || score === best && roll > tie) { best = score; tie = roll; chosen = at; }
      }
    }
    if (chosen === null) {
      // Integer 8 m pentagon (72 degrees); projection must still respect the hero and camera bounds.
      const ring = [[0,-8000],[7608,-2472],[4702,6472],[-4702,6472],[-7608,-2472]] as const;
      const offset = frostScatterHash(world.seed,id,world.tick,k,0,9) % ring.length;
      for(let i=0;i<ring.length;i++) {
        const [dx,dz]=ring[(i+offset)%ring.length]!;
        const at=bounded({x:cast.origin.x+mmToU(dx),z:cast.origin.z+mmToU(dz)});
        if(at && points.every(p=>dist2(p.at.x,p.at.z,at.x,at.z)>=mmToU(3000)*mmToU(3000))) {chosen=at;break;}
      }
    }
    if (chosen === null) return null; // Impossible geometry never starts a partial or overlapping cast.
    points.push({ k, at: chosen });
  }
  return points;
}

export function resolveFrostLance(world: World, cast: Cast, def: SkillDef): boolean {
  const effect = def.effect;
  if (effect.kind !== "frost-lance") return false;
  const range = world.survival ? Math.max(14000, SURVIVAL.pushes.slot4.clusterRangeMm) : effect.rangeMm;
  const graded = cast.gradeDamagePm !== undefined && cast.gradeSizePm !== undefined;
  const point = cast.aim === null ? bossInRange(world, cast.origin, mmToU(range)) : graded ? (onField(world, cast.aim) ? { ...cast.aim } : null)
    : groundPoint(world, cast.aim, cast.origin, mmToU(range), mmToU(effect.radiusMm));
  if (graded && point === null) return false;
  const first = point === null ? null : world.arena ? clampToArena(point.x, point.z, undefined, world.arena) : { x: point.x, z: point.z };
  if (first !== null && !onField(world, first)) return false;
  const id = world.skills.nextId, launchTick = world.tick + effect.chargeTicks;
  const points = scatter(world, cast, effect, first, id, range);
  if (points === null) return false;
  const blocks = points.map(({ k, at }): FrostBlock => ({
    k, at, launchTick: launchTick + k * effect.staggerTicks, impactTick: launchTick + effect.fallTicks + k * effect.staggerTicks,
    victims: [], launched: false, impacted: false, share: 0,
  }));
  const state: FrostCast = {
    id: world.skills.nextId++, castTick: world.tick, launchTick, impactTick: launchTick + effect.fallTicks,
    origin: { ...cast.origin }, at: points[0]!.at, radiusMm: heroArea(world, effect.radiusMm), seat: cast.seat, grade: cast.quality,
    ...(cast.slotDamagePm !== undefined ? { slotDamagePm: cast.slotDamagePm } : {}),
    ...(graded ? { gradeDamagePm: cast.gradeDamagePm } : {}), ...(cast.card ? { card: cast.card } : {}),
    area: createAreaHit(), blocks, hitsBySerial: {}, dealt: 0,
  };
  (world.skills.frostLances ??= []).push(state);
  frostEvent(world, state, "frost-charge");
  return true;
}

type FrostStage = "frost-charge" | "frost-launch" | "frost-fall" | "frost-impact" | "frost-hit" | "frost-end";
function frostEvent(world: World, state: FrostCast, stage: FrostStage, block?: FrostBlock, beast?: BeastRef, holdTicks?: number): void {
  const at = block?.at ?? state.at;
  emit(world, { type: "skill-fx", seat: state.seat, skill: FROST_LANCE.id, stage,
    x: uToM(state.origin.x), z: uToM(state.origin.z), toX: uToM(at.x), toZ: uToM(at.z), count: block?.victims.length ?? 0,
    frost: { castId: state.id, castTick: state.castTick, launchTick: state.launchTick, impactTick: state.impactTick, radiusMm: state.radiusMm,
      ...(stage === "frost-charge" ? { blocks: state.blocks.map(b => ({ x: uToM(b.at.x), z: uToM(b.at.z), impactTick: b.impactTick, radiusMm: state.radiusMm })) } : {}),
      ...(block ? { block: block.k } : {}), ...(beast ? { beast, holdTicks } : {}) },
  });
}

export function stepFrostLances(world: World): void {
  const casts = world.skills.frostLances;
  if (casts === undefined) return;
  const effect = FROST_LANCE.effect;
  if (effect.kind !== "frost-lance") return;
  let keep = 0;
  for (const state of casts) {
    const damagePm = world.survival ? effect.survivalDamagePm : 1000;
    const pm = state.gradeDamagePm ?? state.slotDamagePm ?? 1000;
    const castCap = mulDiv(mulDiv(wHpOf(world, effect.castCapW100), damagePm, 1000), pm, 1000);
    const beastCap = mulDiv(mulDiv(wHpOf(world, effect.w100), damagePm, 1000), pm, 1000);
    for (const block of state.blocks) {
      if (world.tick >= block.launchTick && !block.launched) {
        block.launched = true;
        frostEvent(world, state, "frost-fall", block);
        if (block.k === 0) frostEvent(world, state, "frost-launch", block);
      }
      if (world.tick >= block.impactTick && !block.impacted) {
        block.impacted = true;
        frostEvent(world, state, "frost-impact", block);
        for (const beast of areaVictims(world, block.at.x, block.at.z, mmToU(state.radiusMm), b => (state.hitsBySerial[b.serial] ?? 0) < 2)) {
          const d2 = dist2(beast.x, beast.z, block.at.x, block.at.z);
          let k = 0;
          while (k < effect.ringMm.length - 1) {
            const r = mmToU(mulDiv(effect.ringMm[k]!, state.radiusMm, effect.radiusMm));
            if (r * r >= d2) break;
            k += 1;
          }
          block.victims.push({ beast: { slot: beast.slot, serial: beast.serial }, hitTick: block.impactTick + k, hit: false });
        }
        const n = block.victims.length;
        block.share = n > 0 ? Math.min(beastCap, Math.floor((castCap - state.dealt) / n)) : 0;
      }
      for (const victim of block.victims) {
        if (victim.hit || world.tick < victim.hitTick) continue;
        victim.hit = true;
        const beast = beastByRef(world, victim.beast);
        if (beast === null || (state.hitsBySerial[beast.serial] ?? 0) >= 2) continue;
        state.hitsBySerial[beast.serial] = (state.hitsBySerial[beast.serial] ?? 0) + 1;
        const limit = Math.max(0, Math.min(block.share, castCap - state.dealt));
        const amount = scaleHit(world, state.seat, beastCap, state.grade, "slot4", speciesDef(beast.species).element, state.card, beast, FROST_LANCE.element);
        primeGradedArea(world, state.area, beast, state.gradeDamagePm ?? state.slotDamagePm);
        state.dealt += damageBeast(world, beast, amount, "typed", { seat: state.seat, source: "slot4", grade: state.grade, scaled: true,
          area: state.area, limit, card: state.card, strikeId: world.talismans ? "frost:" + state.id + ":" + block.k + ":" + beast.serial : undefined,
          talisman: state.gradeDamagePm !== undefined });
        let hold = 0;
        if (beast.alive && !beast.boss && beast.tier !== "general") {
          pushBeast(world, beast, block.at, mmToU(effect.pushMm));
          // xa10: each ordinary Frost victim remains frozen for the authored 1.5 s, including newly spawned foes.
          hold = msToTicks(effect.freezeMs);
          beast.hardUntil = Math.max(beast.hardUntil, world.tick + 1 + hold);
          addSlow(world, beast, "frost-lance", effect.slowPct, hold + msToTicks(effect.slowMs));
        }
        frostEvent(world, state, "frost-hit", block, victim.beast, hold);
      }
    }
    if (world.tick >= state.blocks[state.blocks.length - 1]!.impactTick + effect.ringMm.length - 1) frostEvent(world, state, "frost-end");
    else casts[keep++] = state;
  }
  casts.length = keep;
}
