/** Pure xa106 geometry and hit accounting. Coordinates are integer millimetres,
 * never game u. Callers convert at the boundary; nothing here mutates World. */
import type { SpeciesId } from "../content/types";
import { speciesDef } from "./targeting";
import { DAMAGE } from "../content/rules";
import { DRAGON_RETURN as RULE, DRAGON_SIN } from "../content/data/dragon-return";
import { clamp, dist2, isqrt, mulDiv, mulDivSym, unitPm } from "./fixed";
import { distSegment2 } from "./twin-pearl";

export interface DragonPoint { readonly x: number; readonly z: number }
export interface DragonTarget extends DragonPoint {
  /** Stable lifetime id (the game's serial), not a reusable slot. */
  readonly id: number;
  readonly y: number;
  readonly hp: number;
  /** speciesDef(species).placeholder.widthMm / 2, rounded as in xa104. */
  readonly hurtboxMm: number;
  readonly cluster: number;
  readonly boss?: boolean;
  readonly immune?: boolean;
}
/** Same species-derived half-width used by xa104, before its mm -> u conversion. */
export const dragonHurtboxMm = (species: SpeciesId): number => Math.round(speciesDef(species).placeholder.widthMm / 2);

export type DragonHitKind = "touch" | "body" | "impact";
export interface DragonRoute {
  readonly points: readonly DragonPoint[];
  readonly arc: readonly number[];
  readonly bornMm: number;
  readonly launchTick: number;
  readonly fromTick: number;
  readonly toTick: number;
  readonly impactTick: number;
  readonly impact: DragonPoint;
  readonly touch: DragonPoint | null;
  readonly targetId: number | null;
}
export interface DragonRules {
  readonly touchTick: number;
  readonly endTick: number;
  readonly revealTicks: number;
  readonly bodyLengthMm: number;
  readonly bodyRadiusMm: number;
  readonly touchRadiusMm: number;
  readonly impactRadiusMm: number;
  readonly groundTopMm: number;
  readonly rehitTicks: number;
  readonly maxHits: number;
  readonly bossCapW100: number;
  readonly sideW100: number;
  readonly sharesPct: Readonly<Record<DragonHitKind, number>>;
}
export interface DragonPlan {
  readonly origin: DragonPoint;
  readonly rules: DragonRules;
  readonly dragons: readonly DragonRoute[];
}

/** Fixed integer circle lookup, degrees; endpoints and mirrors are exact. */
export function dragonSin(degrees: number): number {
  const a = ((degrees % 360) + 360) % 360;
  const h = a > 180 ? a - 180 : a;
  return (a > 180 ? -1 : 1) * DRAGON_SIN[h > 90 ? 180 - h : h]!;
}
export function dragonCircle(centre: DragonPoint, radius: number, degrees: number): DragonPoint {
  return { x: centre.x + mulDivSym(radius, dragonSin(degrees + 90), 1_000_000), z: centre.z + mulDivSym(radius, dragonSin(degrees), 1_000_000) };
}
export const dragonDistance = (a: DragonPoint, b: DragonPoint): number => isqrt(dist2(a.x, a.z, b.x, b.z));
export const damageableDragonTarget = (b: DragonTarget, top: number = RULE.groundTopMm): boolean => b.hp > 0 && !b.immune && b.y >= 0 && b.y <= top;

/** Split every source segment to <=250 mm, including connectors and birth. */
export function dragonRoute(points: readonly DragonPoint[], timing: Omit<DragonRoute, "points" | "arc">): DragonRoute {
  const sampled: DragonPoint[] = [{ ...points[0]! }];
  const arc = [0];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!, b = points[i]!;
    const n = Math.max(1, Math.ceil(dragonDistance(a, b) / RULE.sampleMm));
    for (let j = 1; j <= n; j++) {
      const p = { x: a.x + mulDivSym(b.x - a.x, j, n), z: a.z + mulDivSym(b.z - a.z, j, n) };
      const length = dragonDistance(sampled[sampled.length - 1]!, p);
      if (length === 0) continue;
      sampled.push(p); arc.push(arc[arc.length - 1]! + length);
    }
  }
  const result = { ...timing, points: sampled, arc };
  // Timing is authoritative. Refuse an unsafe route rather than silently skip foes.
  if (Math.ceil((arc[arc.length - 1]! - timing.bornMm) / (timing.toTick - timing.fromTick)) >= RULE.bodyRadiusMm - 2) {
    throw new Error("Dragon route exceeds the per-tick body radius");
  }
  return result;
}

export function dragonPointAt(route: DragonRoute, distanceMm: number): DragonPoint {
  const d = clamp(distanceMm, 0, route.arc[route.arc.length - 1]!);
  let i = 1;
  while (i < route.arc.length - 1 && route.arc[i]! < d) i++;
  const a = route.points[i - 1]!, b = route.points[i]!;
  const length = route.arc[i]! - route.arc[i - 1]!;
  return { x: a.x + mulDivSym(b.x - a.x, d - route.arc[i - 1]!, length), z: a.z + mulDivSym(b.z - a.z, d - route.arc[i - 1]!, length) };
}
export function dragonHeadDistance(route: DragonRoute, tick: number): number {
  return route.bornMm + mulDiv(route.arc[route.arc.length - 1]! - route.bornMm,
    clamp(tick - route.fromTick, 0, route.toTick - route.fromTick), route.toTick - route.fromTick);
}
export const dragonHeadAt = (route: DragonRoute, tick: number): DragonPoint => dragonPointAt(route, dragonHeadDistance(route, tick));

/** Exact occupied interval of the sampled body, including fractional end segments. */
export function inDragonBody(route: DragonRoute, target: DragonTarget, tick: number, rules: DragonRules): boolean {
  if (tick < route.fromTick || tick >= route.toTick || !damageableDragonTarget(target, rules.groundTopMm)) return false;
  const head = dragonHeadDistance(route, tick);
  const visible = mulDiv(rules.bodyLengthMm, clamp(tick - route.launchTick, 0, rules.revealTicks), rules.revealTicks);
  if (visible === 0) return false;
  const tail = Math.max(0, head - visible);
  const radius = rules.bodyRadiusMm + target.hurtboxMm;
  let a = dragonPointAt(route, tail);
  for (let i = 1; i < route.arc.length; i++) {
    if (route.arc[i]! <= tail) continue;
    const end = Math.min(route.arc[i]!, head);
    const b = end === route.arc[i] ? route.points[i]! : dragonPointAt(route, end);
    if (distSegment2(target.x, target.z, a.x, a.z, b.x, b.z) <= radius * radius) return true;
    if (end === head) break;
    a = b;
  }
  return false;
}

/** Integer permille, full at centre and 50% at the impact rim. */
export function dragonImpactFactor(route: DragonRoute, target: DragonTarget, tick: number, rules: DragonRules): number {
  if (tick !== route.impactTick || !damageableDragonTarget(target, rules.groundTopMm)) return 0;
  const d = dragonDistance(target, route.impact);
  return d > rules.impactRadiusMm ? 0 : 1000 - mulDiv(d, 500, rules.impactRadiusMm);
}
export function dragonVolumesAt(plan: DragonPlan, target: DragonTarget, tick: number): { dragon: number; kind: DragonHitKind; factorPm: number }[] {
  if (!damageableDragonTarget(target, plan.rules.groundTopMm) || tick < 0 || tick > plan.rules.endTick) return [];
  const out: { dragon: number; kind: DragonHitKind; factorPm: number }[] = [];
  plan.dragons.forEach((d, dragon) => {
    if (tick === plan.rules.touchTick && d.touch && dragonDistance(d.touch, target) <= plan.rules.touchRadiusMm) out.push({ dragon, kind: "touch", factorPm: 1000 });
    if (inDragonBody(d, target, tick, plan.rules)) out.push({ dragon, kind: "body", factorPm: 1000 });
    const factorPm = dragonImpactFactor(d, target, tick, plan.rules);
    if (factorPm) out.push({ dragon, kind: "impact", factorPm });
  });
  return out;
}

/** Forward 13 m sweep, mirrored circular lobes R3250 and R4500 returns.
 * F0 fixes the thrust frame and touch target; live positions are tested later. */
export function buildDragonReturn(origin: DragonPoint, direction: DragonPoint, targets: readonly DragonTarget[]): DragonPlan {
  const f = { x: 0, z: 0 }; unitPm(direction.x, direction.z, f);
  if (f.x === 0 && f.z === 0) f.z = -1000;
  const world = (p: DragonPoint): DragonPoint => ({ x: origin.x + mulDivSym(p.z * f.x - p.x * f.z, 1, 1000), z: origin.z + mulDivSym(p.z * f.z + p.x * f.x, 1, 1000) });
  const along = (b: DragonTarget): number => mulDivSym((b.x - origin.x) * f.x + (b.z - origin.z) * f.z, 1, 1000);
  const lateral = (b: DragonTarget): number => mulDivSym(-(b.x - origin.x) * f.z + (b.z - origin.z) * f.x, 1, 1000);
  const first = targets.filter(b => damageableDragonTarget(b) && along(b) >= 0 && along(b) <= RULE.reachMm && Math.abs(lateral(b)) <= RULE.bodyRadiusMm + b.hurtboxMm)
    .sort((a, b) => dist2(a.x, a.z, origin.x, origin.z) - dist2(b.x, b.z, origin.x, origin.z) || a.id - b.id)[0];
  const impact = world({ x: 0, z: RULE.impactForwardMm });
  const dragons = [1, -1].map((side, index) => {
    const p: DragonPoint[] = [{ x: 0, z: -RULE.bodyLengthMm }, { x: 0, z: 0 }];
    for (let lobe = 0; lobe < 3; lobe++) {
      const start = mulDiv(RULE.reachMm, lobe, 3), end = mulDiv(RULE.reachMm, lobe + 1, 3);
      const half = Math.floor((end - start) / 2), radius = RULE.outboundRadiusMm;
      const base = isqrt(radius * radius - half * half);
      for (let j = 1; j <= 60; j++) {
        const z = start + mulDiv(end - start, j, 60), local = z - start - half;
        const x = j === 60 ? 0 : (isqrt(radius * radius - local * local) - base) * side * (lobe % 2 ? -1 : 1);
        p.push({ x, z });
      }
    }
    // Two semicircles joined by their common tangent; mirror makes the figure eight.
    const r = RULE.returnRadiusMm;
    for (let a = 179; a >= 0; a--) {
      const q = dragonCircle({ x: r, z: RULE.reachMm }, r, a); p.push({ x: side * q.x, z: q.z });
    }
    p.push({ x: side * 2 * r, z: RULE.impactForwardMm });
    for (let a = 1; a <= 180; a++) {
      const q = dragonCircle({ x: r, z: RULE.impactForwardMm }, r, -a); p.push({ x: side * q.x, z: q.z });
    }
    return dragonRoute(p.map(world), {
      bornMm: RULE.bodyLengthMm, launchTick: RULE.launchTicks[index]!,
      fromTick: RULE.flight.fromTick + RULE.launchTicks[index]!, toTick: RULE.impactTick,
      impactTick: RULE.impactTick, impact, touch: index === 0 && first ? { x: first.x, z: first.z } : null,
      targetId: first?.id ?? null,
    });
  });
  return { origin: { ...origin }, rules: RULE, dragons };
}

const BITS: Record<DragonHitKind, number> = { touch: 1, body: 2, impact: 4 };
export interface DragonHit { readonly tick: number; readonly dragon: number; readonly id: number; readonly kind: DragonHitKind; readonly hp: number }
export interface DragonLedger {
  readonly tick: number;
  readonly bossDealt: number;
  readonly pool: readonly Readonly<Record<DragonHitKind, number>>[];
  readonly sideVictims: readonly number[];
  readonly victims: readonly { id: number; last: number; kinds: number; hits: number; factorPm: number; side: number; dealt: number }[];
  readonly clusters: readonly { id: number; left: number }[];
}
/** wHp and baseHp are caller-supplied scaled HP; no invented school balance. */
export function createDragonLedger(plan: DragonPlan, wHp: number): DragonLedger {
  return { tick: -1, bossDealt: 0, victims: [], clusters: [], sideVictims: plan.dragons.map(() => 0),
    pool: plan.dragons.map(() => ({ touch: mulDiv(mulDiv(wHp, plan.rules.sideW100, 100), plan.rules.sharesPct.touch, 100), body: mulDiv(mulDiv(wHp, plan.rules.sideW100, 100), plan.rules.sharesPct.body, 100), impact: mulDiv(mulDiv(wHp, plan.rules.sideW100, 100), plan.rules.sharesPct.impact, 100) })) };
}

/** Pure one-tick reducer. Targets carry live HP/positions; returns effective HP
 * events for the caller to apply. One shared boss/cluster book across all dragons. */
export function stepDragonHits(plan: DragonPlan, prior: DragonLedger, targets: readonly DragonTarget[], tick: number, wHp: number, baseHp: number): { ledger: DragonLedger; hits: DragonHit[] } {
  if (tick <= prior.tick || !Number.isInteger(tick)) throw new Error("Dragon ticks must advance");
  const pool = prior.pool.map(p => ({ ...p })), victims = prior.victims.map(v => ({ ...v }));
  const clusters = prior.clusters.map(c => ({ ...c })), sideVictims = [...prior.sideVictims];
  let bossDealt = prior.bossDealt;
  const hits: DragonHit[] = [];
  const candidates = targets.flatMap(target => dragonVolumesAt(plan, target, tick).map(v => ({ ...v, target })));
  candidates.sort((a, b) => BITS[a.kind] - BITS[b.kind] || dist2(a.target.x, a.target.z, plan.origin.x, plan.origin.z) - dist2(b.target.x, b.target.z, plan.origin.x, plan.origin.z) || a.target.id - b.target.id || a.dragon - b.dragon);
  for (const c of candidates) {
    const b = c.target;
    let v = victims.find(v => v.id === b.id);
    if (v && (v.hits >= plan.rules.maxHits || (v.kinds & BITS[c.kind]) !== 0 || tick - v.last < plan.rules.rehitTicks)) continue;
    const side = v?.side ?? c.dragon;
    const factorPm = v?.factorPm ?? Math.max(400, 1000 - 150 * sideVictims[side]!);
    let cluster = clusters.find(c => c.id === b.cluster);
    if (b.cluster >= 0 && !cluster) {
      cluster = { id: b.cluster, left: Math.floor(targets.filter(t => t.cluster === b.cluster && t.hp > 0).reduce((s, t) => s + t.hp, 0) * DAMAGE.clusterCapPct / 100) };
      clusters.push(cluster);
    }
    const amount = mulDiv(mulDiv(baseHp, plan.rules.sharesPct[c.kind], 100), mulDiv(factorPm, c.factorPm, 1000), 1000);
    const hp = Math.max(0, Math.min(amount, b.hp, pool[side]![c.kind], cluster?.left ?? amount,
      b.boss ? mulDiv(wHp, plan.rules.bossCapW100, 100) - bossDealt : amount));
    if (hp === 0) continue;
    if (!v) {
      v = { id: b.id, last: -1, hits: 0, kinds: 0, factorPm, side, dealt: 0 };
      victims.push(v); sideVictims[side] = sideVictims[side]! + 1;
    }
    v.last = tick; v.hits++; v.kinds |= BITS[c.kind]; v.dealt += hp;
    pool[side]![c.kind] -= hp;
    if (cluster) cluster.left -= hp;
    if (b.boss) bossDealt += hp;
    hits.push({ tick, dragon: c.dragon, id: b.id, kind: c.kind, hp });
  }
  return { ledger: { tick, bossDealt, pool, sideVictims, victims, clusters }, hits };
}
