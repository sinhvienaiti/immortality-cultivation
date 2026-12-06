import { describe, expect, it } from "vitest";
import { mulDivSym } from "../../src/sim/fixed";
import { SIM } from "../../src/content/rules";
import { DRAGON_PATROL as R } from "../../src/content/data/dragon-patrol";
import { buildDragonPatrol, dragonPatrolSector, selectDragonPatrolTargets } from "../../src/sim/dragon-patrol";
import { createDragonLedger, dragonCircle, dragonDistance, dragonHeadAt, dragonVolumesAt, stepDragonHits, type DragonTarget } from "../../src/sim/dragon-return";
const centre = { x: 0, z: 0 };
const target = (id: number, x: number, z: number, extra: Partial<DragonTarget> = {}): DragonTarget => ({ id, x, z, y: 0, hp: 100000, hurtboxMm: 300, cluster: -1, ...extra });
const clusters = () => [0, 1, 2].flatMap(sector => {
  const p = dragonCircle(centre, 9000, sector * 120);
  return [target(sector * 10, p.x, p.z, { cluster: sector }), target(sector * 10 + 1, p.x + mulDivSym(p.x, 2500, 9000), p.z + mulDivSym(p.z, 2500, 9000), { cluster: sector })];
});
function run(foes: DragonTarget[]) {
  const plan = buildDragonPatrol(centre, centre, foes);
  let ledger = createDragonLedger(plan, 100000);
  const hits = [];
  for (let t = 0; t <= R.endTick; t++) {
    const result = stepDragonHits(plan, ledger, foes, t, 100000, 1000);
    ledger = result.ledger; hits.push(...result.hits);
  }
  return { plan, ledger, hits };
}
describe("Patrol Dragons isolated sim", () => {
  it("derives reveal, flight, column and aftermath ticks from SIM.tickHz", () => {
    const ticks = (ms: number) => Math.round(ms * SIM.tickHz / 1000);
    expect(R.launchTicks).toEqual([0, ticks(250), ticks(500)]);
    expect(R.flight).toEqual({ fromTick: ticks(1200), toTick: ticks(4000) });
    expect(R.pillarTicks).toEqual([ticks(4000), ticks(4100), ticks(4200)]);
    expect(R.endTick).toBe(ticks(5200));
    expect(R.impactRadiusMm).toBe(3000);
  });
  it("gives each of three clusters its own column, six ticks apart", () => {
    const foes = clusters(), { plan, hits } = run(foes);
    expect(new Set(plan.dragons.map(d => d.targetId)).size).toBe(3);
    for (let i = 0; i < 3; i++) {
      const own = hits.filter(h => Math.floor(h.id / 10) === i && h.kind === "impact");
      expect(own.length).toBeGreaterThan(0);
      expect(own.every(h => h.dragon === i && h.tick === R.pillarTicks[i])).toBe(true);
    }
    expect(R.pillarTicks[1] - R.pillarTicks[0]).toBe(6);
    expect(R.pillarTicks[2] - R.pillarTicks[1]).toBe(6);
    for (const b of foes) for (let t = 0; t < R.pillarTicks[0]; t++) expect(dragonVolumesAt(plan, b, t).some(v => v.kind === "impact")).toBe(false);
  });
  it("has only F1 touch before ground contact; aftermath is harmless", () => {
    const { plan, hits } = run(clusters());
    expect(hits[0]!.tick).toBe(1);
    expect(hits.filter(h => h.tick < R.groundTick).every(h => h.kind === "touch" && h.tick === 1)).toBe(true);
    expect(hits.every(h => h.tick <= R.pillarTicks[2])).toBe(true);
    for (const b of clusters()) expect(dragonVolumesAt(plan, b, R.endTick)).toEqual([]);
  });
  it("selects nearest then id, never assigns a boundary cluster twice, and has empty-sector centres", () => {
    const selected = selectDragonPatrolTargets(centre, [target(9, 8000, 0), target(2, 8000, 0), target(1, 3000, 0, { immune: true })]);
    expect(selected[0]!.targetId).toBe(2);
    expect(selected[1]).toEqual({ centre: dragonCircle(centre, 7500, 120), targetId: null });
    expect(selected[2]).toEqual({ centre: dragonCircle(centre, 7500, 240), targetId: null });
    const crossed = selectDragonPatrolTargets(centre, [target(1, -8000, 1, { cluster: 3 }), target(2, -8000, -1, { cluster: 3 })]);
    expect(crossed.filter(t => t.targetId !== null)).toHaveLength(1);
    expect(dragonPatrolSector({ x: -8000, z: 0 }, centre)).toBe(1);
    expect(dragonPatrolSector({ x: -8000, z: -1 }, centre)).toBe(2);
  });
  it("coils 1.5 turns from R5000 to R2500 then reaches each centre with safe integer steps", () => {
    const { plan } = run(clusters());
    for (const d of plan.dragons) {
      expect(Math.abs(dragonDistance(dragonHeadAt(d, d.fromTick), d.impact) - 5000)).toBeLessThanOrEqual(1);
      expect(dragonHeadAt(d, d.toTick)).toEqual(d.impact);
      for (let t = d.fromTick + 1; t <= d.toTick; t++) expect(dragonDistance(dragonHeadAt(d, t - 1), dragonHeadAt(d, t))).toBeLessThan(R.bodyRadiusMm);
      expect(d.points.every(p => Number.isInteger(p.x) && Number.isInteger(p.z))).toBe(true);
      // Count crossings of the horizontal axis around the centre, excluding the plunge.
      const coil = d.points.filter((_, i) => d.arc[i]! >= d.bornMm && dragonDistance(d.points[i]!, d.impact) >= 2499);
      let crossings = 0;
      for (let i = 1; i < coil.length; i++) if ((coil[i - 1]!.z < d.impact.z) !== (coil[i]!.z < d.impact.z)) crossings++;
      // Starts/ends on the axis for dragon 0: the last endpoint adds its third crossing.
      expect(crossings + (coil[0]!.z === d.impact.z && coil.at(-1)!.z === d.impact.z ? 1 : 0)).toBe(3);
    }
  });
  it("repeats the same seed exactly and is invariant under snapshot order", () => {
    const fixture = (seed: number) => clusters().map(b => ({ ...b, hp: b.hp + ((seed + b.id) % 17) }));
    const a = fixture(106), b = fixture(106);
    const before = JSON.stringify(a);
    expect(run(a)).toEqual(run(b.reverse()));
    expect(JSON.stringify(a)).toBe(before);
  });
});
