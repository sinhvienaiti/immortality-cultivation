/** Three disjoint 120-degree sectors, fixed from the release snapshot. */
import { DRAGON_PATROL as RULE } from "../content/data/dragon-patrol";
import { dist2, mulDiv } from "./fixed";
import { damageableDragonTarget, dragonCircle, dragonRoute, type DragonPlan, type DragonPoint, type DragonTarget } from "./dragon-return";

/** Half-open sectors centred at 0, 120, 240 degrees. Boundaries belong once;
 * integer cross-products with sqrt(3) in millionths avoid runtime angles. */
export function dragonPatrolSector(point: DragonPoint, centre: DragonPoint): number {
  const x = point.x - centre.x, z = point.z - centre.z;
  if (x >= 0 && z * 1_000_000 >= -x * 1_732_051 && z * 1_000_000 < x * 1_732_051) return 0;
  if (x === 0 && z === 0) return 0;
  return z >= 0 ? 1 : 2;
}

export function selectDragonPatrolTargets(centre: DragonPoint, targets: readonly DragonTarget[]): { centre: DragonPoint; targetId: number | null }[] {
  // A swarm cluster belongs to its nearest eligible member's sector, so even a
  // cluster straddling a boundary cannot be assigned to two dragons.
  const sorted = targets.filter(b => damageableDragonTarget(b)).slice().sort((a, b) => dist2(a.x, a.z, centre.x, centre.z) - dist2(b.x, b.z, centre.x, centre.z) || a.id - b.id);
  const representatives: DragonTarget[] = [];
  for (const b of sorted) if (b.cluster < 0 || !representatives.some(r => r.cluster === b.cluster)) representatives.push(b);
  return [0, 1, 2].map(sector => {
    const target = representatives.find(b => dragonPatrolSector(b, centre) === sector);
    return { centre: target ? { x: target.x, z: target.z } : dragonCircle(centre, RULE.emptyCentreMm, sector * 120), targetId: target?.id ?? null };
  });
}

export function buildDragonPatrol(origin: DragonPoint, fieldCentre: DragonPoint, targets: readonly DragonTarget[]): DragonPlan {
  const selected = selectDragonPatrolTargets(fieldCentre, targets);
  const first = targets.filter(b => damageableDragonTarget(b)).slice().sort((a, b) => dist2(a.x, a.z, origin.x, origin.z) - dist2(b.x, b.z, origin.x, origin.z) || a.id - b.id)[0];
  const dragons = selected.map((target, index) => {
    const start = dragonCircle(target.centre, RULE.orbitStartMm, index * 120);
    // Hidden birth line is consumed by the reveal; no body damage during descent.
    const p: DragonPoint[] = [{ x: start.x, z: start.z - RULE.bodyLengthMm }, start];
    for (let degree = 1; degree <= RULE.orbitDegrees; degree++) {
      const radius = RULE.orbitStartMm - mulDiv(RULE.orbitStartMm - RULE.orbitEndMm, degree, RULE.orbitDegrees);
      p.push(dragonCircle(target.centre, radius, index * 120 + degree));
    }
    // Final plunge into the centre is part of flight, never an early column.
    p.push(target.centre);
    return dragonRoute(p, { bornMm: RULE.bodyLengthMm, launchTick: RULE.launchTicks[index]!,
      fromTick: RULE.groundTick, toTick: RULE.flight.toTick, impactTick: RULE.pillarTicks[index]!, impact: target.centre,
      touch: index === 0 && first ? { x: first.x, z: first.z } : null, targetId: target.targetId });
  });
  return { origin: { ...origin }, rules: RULE, dragons };
}
