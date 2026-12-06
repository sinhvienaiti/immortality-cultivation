import { describe, expect, it } from "vitest";
import { SIM } from "../../src/content/rules";
import { DRAGON_RETURN as R } from "../../src/content/data/dragon-return";
import { speciesDef } from "../../src/sim/targeting";
import { TWIN_PEARL } from "../../src/content/data/twin-pearl";
import { buildDragonReturn, dragonHurtboxMm, createDragonLedger, dragonHeadAt, dragonDistance, dragonVolumesAt, inDragonBody, stepDragonHits, type DragonTarget, type DragonPlan } from "../../src/sim/dragon-return";

const target = (id: number, x: number, z: number, extra: Partial<DragonTarget> = {}): DragonTarget => ({ id, x, z, y: 0, hp: 100000, hurtboxMm: 300, cluster: -1, ...extra });
const origin = { x: 0, z: 0 };
const direction = { x: 0, z: 1000 };
function run(plan: DragonPlan, input: readonly DragonTarget[]) {
  let ledger = createDragonLedger(plan, 100000);
  let beasts = input.map(b => ({ ...b }));
  const hits = [];
  for (let t = 0; t <= plan.rules.endTick; t++) {
    const result = stepDragonHits(plan, ledger, beasts, t, 100000, 10000);
    ledger = result.ledger; hits.push(...result.hits);
    beasts = beasts.map(b => ({ ...b, hp: b.hp - result.hits.filter(h => h.id === b.id).reduce((s, h) => s + h.hp, 0) }));
  }
  return { ledger, hits, beasts: beasts.sort((a, b) => a.id - b.id) };
}

describe("Returning Dragons isolated sim", () => {
  it("converts the approved milliseconds at SIM.tickHz and inherits xa104 limits", () => {
    const ticks = (ms: number) => Math.round(ms * SIM.tickHz / 1000);
    expect(R.flight).toEqual({ fromTick: ticks(400), toTick: ticks(3000) });
    expect(R.endTick).toBe(ticks(3500));
    expect(R.launchTicks).toEqual([0, ticks(150)]);
    expect(R.rehitTicks).toBe(TWIN_PEARL.rehitTicks);
    expect(R.maxHits).toBe(3); expect(R.bossCapW100).toBe(150);
    expect(R.impactRadiusMm).toBe(4000);
    expect(dragonHurtboxMm("phong-lang")).toBe(Math.round(speciesDef("phong-lang").placeholder.widthMm / 2));
  });

  it("hits six scattered foes with the shockwave only at the dive tick", () => {
    const foes = [target(1, -3000, 1500), target(2, 3000, 1500), target(3, -1800, 3500), target(4, 1800, 3500), target(5, -1000, 4500), target(6, 1000, 4500)];
    const plan = buildDragonReturn(origin, direction, foes);
    for (let t = 0; t < R.impactTick; t++) for (const b of foes) expect(dragonVolumesAt(plan, b, t).some(v => v.kind === "impact")).toBe(false);
    const { hits } = run(plan, foes);
    const waves = hits.filter(h => h.kind === "impact");
    expect(new Set(waves.map(h => h.id)).size).toBeGreaterThanOrEqual(5);
    expect(waves.every(h => h.tick === R.impactTick)).toBe(true);
    expect(hits.every(h => h.tick <= R.impactTick)).toBe(true);
  });

  it("sweeps foes across the 13 m path; every head step is smaller than its radius", () => {
    const foes = [target(1, 0, 4300), target(2, 0, 8700), target(3, 0, 13000)];
    const plan = buildDragonReturn(origin, direction, foes);
    const hits = run(plan, foes).hits;
    for (const b of foes) expect(hits.some(h => h.id === b.id && h.kind === "body" && h.tick >= R.flight.fromTick && h.tick < R.flight.toTick)).toBe(true);
    for (const route of plan.dragons) {
      for (let t = route.fromTick + 1; t <= route.toTick; t++) expect(dragonDistance(dragonHeadAt(route, t - 1), dragonHeadAt(route, t))).toBeLessThan(R.bodyRadiusMm);
      expect(dragonHeadAt(route, route.toTick)).toEqual(route.impact);
      for (const p of route.points) { expect(Number.isInteger(p.x)).toBe(true); expect(Number.isInteger(p.z)).toBe(true); }
    }
  });

  it("uses the occupied body, hurtbox and live ground positions, not the full route", () => {
    const plan = buildDragonReturn(origin, direction, []), d = plan.dragons[0]!;
    const early = R.flight.fromTick;
    expect(inDragonBody(d, target(1, 0, 13000), early, R)).toBe(false);
    expect(inDragonBody(d, target(1, 1000, -1000, { hurtboxMm: 0 }), early, R)).toBe(false);
    expect(inDragonBody(d, target(1, 1000, -1000), early, R)).toBe(true);
    expect(inDragonBody(d, target(1, 0, -1000, { y: 1501 }), early, R)).toBe(false);
    expect(inDragonBody(d, target(1, 0, -1000), R.impactTick, R)).toBe(false);
    expect(dragonVolumesAt(plan, target(1, 0, 1500), R.impactTick + 1)).toEqual([]);
  });

  it("touches the thrust target by F1, breaking equal distances by id", () => {
    const foes = [target(8, 0, 5000), target(3, 0, 5000), target(1, 0, -5000)];
    const plan = buildDragonReturn(origin, direction, foes);
    expect(plan.dragons[0]!.targetId).toBe(3);
    const hits = run(plan, foes).hits;
    expect(hits[0]!.tick).toBe(1);
    expect(hits.some(h => h.id === 1 && h.kind === "touch")).toBe(false);
  });

  it("shares rehit, kind, boss, cluster and damage budgets across both dragons", () => {
    const foes = [target(1, 0, 1500, { boss: true }), target(2, 100, 1500, { cluster: 4, hp: 101 }), target(3, -100, 1500, { cluster: 4, hp: 101 })];
    const plan = buildDragonReturn(origin, direction, foes);
    let ledger = createDragonLedger(plan, 100);
    const hits = [];
    for (let t = 0; t <= R.endTick; t++) {
      const result = stepDragonHits(plan, ledger, foes, t, 100, 10000);
      ledger = result.ledger; hits.push(...result.hits);
    }
    expect(ledger.bossDealt).toBeLessThanOrEqual(150);
    expect(hits.filter(h => h.id !== 1).reduce((s, h) => s + h.hp, 0)).toBeLessThanOrEqual(121);
    for (const b of foes) {
      const own = hits.filter(h => h.id === b.id);
      expect(own.length).toBeLessThanOrEqual(3);
      expect(new Set(own.map(h => h.kind)).size).toBe(own.length);
      for (let i = 1; i < own.length; i++) expect(own[i]!.tick - own[i - 1]!.tick).toBeGreaterThanOrEqual(20);
    }
    expect(ledger.pool.every(p => Object.values(p).every(n => Number.isInteger(n) && n >= 0))).toBe(true);
  });

  it("enforces the exact 20-tick boundary without reserving or delaying impact damage", () => {
    const foe = target(1, 0, 1500), plan = buildDragonReturn(origin, direction, [foe]);
    const fresh = createDragonLedger(plan, 100000);
    const previousBody = (last: number) => ({ ...fresh, tick: last,
      victims: [{ id: 1, last, kinds: 2, hits: 1, factorPm: 1000, side: 0, dealt: 100 }] });
    expect(stepDragonHits(plan, previousBody(R.impactTick - 19), [foe], R.impactTick, 100000, 1000).hits).toEqual([]);
    expect(stepDragonHits(plan, previousBody(R.impactTick - 20), [foe], R.impactTick, 100000, 1000).hits).toHaveLength(1);
    expect(() => stepDragonHits(plan, fresh, [foe], -1, 100000, 1000)).toThrow();
  });

  it("keeps circular outbound lobes, three crossings and a mirrored return", () => {
    const plan = buildDragonReturn(origin, direction, []), [a, b] = plan.dragons;
    expect(a!.points.length).toBe(b!.points.length);
    for (let i = 0; i < a!.points.length; i++) {
      expect(a!.points[i]!.x + b!.points[i]!.x).toBe(0);
      expect(a!.points[i]!.z).toBe(b!.points[i]!.z);
    }
    for (const z of [4333, 8667, 13000]) expect(a!.points.some(p => p.x === 0 && p.z === z)).toBe(true);
    const born = a!.points.findIndex(p => p.x === 0 && p.z === 0);
    const tip = a!.points.findIndex(p => p.x === 0 && p.z === 13000);
    const outbound = a!.points.slice(born, tip + 1);
    for (const p of outbound) {
      const lobe = Math.min(2, Math.floor(p.z * 3 / 13000));
      const start = Math.round(13000 * lobe / 3), end = Math.round(13000 * (lobe + 1) / 3);
      const half = Math.floor((end - start) / 2), base = Math.floor(Math.sqrt(3250 * 3250 - half * half));
      const circleCentre = { x: (lobe % 2 ? -1 : 1) * base, z: start + half };
      expect(Math.abs(dragonDistance(p, circleCentre) - R.outboundRadiusMm)).toBeLessThanOrEqual(2);
    }
  });

  it("falls off by distance, includes the rim and excludes outside it", () => {
    const plan = buildDragonReturn(origin, direction, []);
    const factor = (x: number) => dragonVolumesAt(plan, target(1, x, 1500), R.impactTick)[0]?.factorPm ?? 0;
    expect(factor(0)).toBe(1000); expect(factor(2000)).toBe(750); expect(factor(4000)).toBe(500); expect(factor(4001)).toBe(0);
  });

  it("replays a seeded fixture exactly, independent of input order, without mutation", () => {
    const fixture = (seed: number) => Array.from({ length: 24 }, (_, id) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return target(id, seed % 8000 - 4000, (seed >>> 8) % 14000); });
    const a = fixture(106), b = fixture(106), before = JSON.stringify(a);
    expect(run(buildDragonReturn(origin, direction, a), a)).toEqual(run(buildDragonReturn(origin, direction, b.reverse()), b));
    expect(JSON.stringify(a)).toBe(before);
  });
});
