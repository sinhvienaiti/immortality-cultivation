// Ice meteor rain, lab v13 (owner approved 22/12/2026): docs/work/tasks/ice-meteor-v13-ingame.md sections C, D and E.
import { describe, expect, it } from "vitest";
import { matchRulesHash } from "../../src/app/app";
import { BEASTS } from "../../src/content/data/beasts";
import { FROST_LANCE } from "../../src/content/data/frost-lance";
import type { Element, FrostFx, PointU, SpeciesId, World } from "../../src/content/types";
import { rngState } from "../../src/kit/platform/rng";
import { clampToArena, insideArena } from "../../src/sim/arena";
import { scaleHit, wHpOf } from "../../src/sim/combat";
import { mToU, mmToU, msToTicks, mulDiv } from "../../src/sim/fixed";
import { cancelFrostLances, FROST_FINISH_K, resolveFrostLance, stepFrostLances, type FrostCast } from "../../src/sim/frost-lance";
import { HASH_SKIP, hashedFloats, hashWorldHex } from "../../src/sim/hash";
import { createPosture } from "../../src/sim/posture";
import { resolveCast, stepSkills } from "../../src/sim/skills";
import { createWorld, step } from "../../src/sim/world";
import { addBeast, advance, at, castOf, KeepSink, makeWorld, setTamNhan, testHeader, THANH_THACH_AI } from "./combat-fixture";

const effect = FROST_LANCE.effect;
const LEAD_HITS = [117, 157, 194, 228, 259];
const last = effect.finishRingMm.length - 1;
type Fx = ReturnType<typeof makeWorld>;
function fixture(seed = 7, mode?: "survival"): Fx {
  const fx = makeWorld({ seed, mode });
  fx.world.seats[0]!.loadout = { guard: "ward", tamPhap: "kiem-tam", slot4: "frost-lance" };
  setTamNhan(fx.world, false);
  return fx;
}
function fire(world: World, aim: PointU | null = at(0, -10), origin = at(0, 0)): FrostCast {
  expect(resolveCast(world, castOf(world, 4, { aim, origin, actionId: 1001, quality: "good" }))).toBe(true);
  return world.skills.frostLances!.at(-1)!;
}
type Stage<S extends FrostFx["stage"]> = Extract<FrostFx, { stage: S }> & { tick: number };
const stages = <S extends FrostFx["stage"]>(fx: Pick<Fx, "of">, stage: S): Stage<S>[] =>
  fx.of("skill-fx").flatMap(e => e.frost?.stage === stage ? [{ ...e.frost, tick: e.tick } as Stage<S>] : []);
const hitTick = (state: FrostCast, k: number): number => state.castTick
  + (k === FROST_FINISH_K ? effect.finishTick : [...LEAD_HITS, 0, ...effect.rain.filter((_, i) => i % 4 !== 0 || i >= 20).map(r => r[0] + effect.fallTicks)][k]!);
function through(world: World, tick: number): void { advance(world, tick + 1 - world.tick, [stepFrostLances]); }
/** Runs the cast to its end while `pin` puts the bodies where a test wants them each tick. */
function finish(world: World, state: FrostCast, pin: (age: number) => void = () => undefined): void {
  while (world.skills.frostLances!.includes(state)) { pin(world.tick - state.castTick); advance(world, 1, [stepFrostLances]); }
}
function foe(world: World, p: PointU, over: { species?: SpeciesId; hp?: number; cluster?: number } = {}) {
  const b = addBeast(world, over.species ?? "nham-vien", { cluster: over.cluster ?? -1 });
  b.x = p.x; b.z = p.z; b.hp = b.hpMax = over.hp ?? 1_000_000; b.bornAt = -6000;
  return b;
}
/** Beyond every wave of a cast centred near the origin. */
const AWAY = at(30, 30);
const beside = (p: PointU, mm: number): PointU => ({ x: p.x + mmToU(mm), z: p.z });

describe("ice meteor rain v13: plan", () => {
  it("carries the lab's schedule, grid, rings and caps", () => {
    expect(effect).toMatchObject({ releaseTick: 69, fallTicks: 48, finishLaunch: 420, finishCue: 448, finishTick: 494, endTick: 671,
      colMm: 3800, rowMm: 6000, z0Mm: 3000, jitterXMm: 860, jitterZMm: 800, rainRadiusMm: 3100, finishRadiusMm: 16000,
      rainCapW100: 180, finishCapW100: 180, beastCastCapW100: 240, pushLeadMm: 1035, pushRainMm: 915, pushFinishMm: 1763, rainSlow: { pm: 300, ticks: 60 } });
    expect(effect.rain).toHaveLength(40);
    expect(effect.rain[0]![0]).toBe(effect.releaseTick);
    expect(Math.max(...effect.rain.map(r => r[0]))).toBe(371);
    const curve = (radius: number, seconds: number, n: number) => Array.from({ length: n }, (_, k) => Math.round(radius * (0.09 + 0.91 * (1 - (1 - Math.min(1, k / 60 / seconds)) ** 3))));
    expect(effect.rainRingMm).toEqual(curve(3100, 0.23, 15));
    expect(effect.finishRingMm).toEqual(curve(16000, 0.42, 26));
    expect(effect.rainRingMm.at(-1)).toBe(3100); expect(effect.finishRingMm.at(-1)).toBe(16000);
    expect(effect.rainW100).toBeLessThanOrEqual(effect.rainCapW100); expect(effect.finishW100).toBeLessThanOrEqual(effect.finishCapW100);
    expect(FROST_LANCE).toMatchObject({ element: "thuy", cooldownMs: 12000, slot: 4 });
  });

  it("announces 41 blows with absolute ticks, mm and the lab's numbering, on the unturned grid", () => {
    const fx = fixture(); fx.world.tick = 17;
    const state = fire(fx.world, at(2, -11));
    const [charge] = stages(fx, "frost-charge");
    expect(charge).toMatchObject({ tick: 17, castTick: 17, x: 0, z: 0, centreX: 2000, centreZ: -11000 });
    expect(charge!.strikes.map(s => s.k)).toEqual(Array.from({ length: 41 }, (_, k) => k));
    expect(charge!.strikes.slice(0, 5).map(s => s.hitTick - 17)).toEqual(LEAD_HITS);
    expect(charge!.strikes[5]).toMatchObject({ launchTick: 17 + 420, hitTick: 17 + 494, radiusMm: 16000 });
    const rest = effect.rain.map((r, i) => ({ r, i })).filter(({ i }) => i % 4 !== 0 || i >= 20);
    expect(charge!.strikes.slice(6).map(s => [s.launchTick - 17, s.hitTick - 17, s.flower])).toEqual(rest.map(({ r }) => [r[0], r[0] + 48, r[1]]));
    const rows = [0, 4, 8, 12, 16].map(i => effect.rain[i]!).concat([[0, 0, 0, 0]], rest.map(({ r }) => r));
    for (const s of charge!.strikes) {
      expect(state.strikes[s.k]!.at).toEqual({ x: mmToU(s.x), z: mmToU(s.z) });
      const [dx, dz] = [s.x - 2000, s.z + 11000];
      if (s.k === FROST_FINISH_K) { expect(Math.abs(dx)).toBeLessThanOrEqual(520); expect(Math.abs(dz + 300)).toBeLessThanOrEqual(360); continue; }
      const [, , col, row] = rows[s.k]!;
      expect(s.radiusMm).toBe(3100);
      expect(Math.abs(dx - (col - 2.5) * 3800)).toBeLessThanOrEqual(860);
      expect(Math.abs(dz - (1 - row) * 6000)).toBeLessThanOrEqual(800);
    }
  });

  it("fixes seed-deterministic points at cast time without consuming ANY RNG stream", () => {
    const run = (seed: number) => {
      const { world } = fixture(seed);
      for (const [x, z] of [[-6, -5], [0, -9], [6, -5]] as const) addBeast(world, "nham-vien", { x, z });
      const rng = rngState(world.rng), state = fire(world, null), points = state.strikes.map(s => ({ ...s.at }));
      for (const b of world.beasts.list) { b.x = 0; b.z = 0; b.alive = false; }
      finish(world, state);
      expect(rngState(world.rng)).toEqual(rng);
      expect(state.strikes.map(s => s.at)).toEqual(points);
      return points;
    };
    expect(run(7)).toEqual(run(7)); expect(run(8)).not.toEqual(run(7));
  });

  it("emits one impact per blow in hit-tick order and one end at 671, even with nobody left alive", () => {
    const fx = fixture(); fx.world.tick = 17;
    const state = fire(fx.world); finish(fx.world, state);
    const impacts = stages(fx, "frost-impact");
    expect(impacts).toHaveLength(41);
    for (const e of impacts) expect(e.tick).toBe(hitTick(state, e.k));
    expect(impacts.map(e => [e.tick, e.k])).toEqual([...impacts].sort((a, b) => a.tick - b.tick || a.k - b.k).map(e => [e.tick, e.k]));
    expect(impacts.at(-1)).toMatchObject({ k: 5, tick: 17 + 494, radiusMm: 16000 });
    expect(stages(fx, "frost-end")).toEqual([{ stage: "frost-end", castId: state.id, castTick: 17, tick: 17 + 671 }]);
    expect(fx.of("skill-fx").some(e => e.stage === "frost-launch" || e.stage === "frost-fall")).toBe(false);
    expect(fx.world.skills.frostLances).toEqual([]);
  });
});

describe("ice meteor rain v13: centre", () => {
  it("(a) takes the cursor as it is, behind the caster and beside a boss included", () => {
    for (const aim of [at(1, 0), at(0, 7), at(13, -4)]) {
      const { world } = fixture(7, "survival");
      foe(world, at(0, -12), { species: "tuong-lieu" });
      expect(fire(world, aim).at).toEqual(aim);
    }
  });

  it("(a) falls through to the boss, then the crowd, when the cursor is out of range", () => {
    const { world } = fixture(7, "survival");
    foe(world, at(5, -10)).speedPm = 0;
    expect(fire(world, at(0, -20)).at).toEqual(at(5, -10));
    const other = fixture(7, "survival").world;
    foe(other, at(5, -10)); foe(other, at(-3, 8), { species: "tuong-lieu" });
    expect(fire(other, at(0, -20)).at).toEqual(at(-3, 8));
  });

  it("(a) refuses a graded cursor off the field without touching the world", () => {
    const header = { ...testHeader({ mode: "survival" }), skillMode: "talisman" as const };
    const world = createWorld(THANH_THACH_AI, header.seed, header); world.phase = "wave"; world.phaseEndsAt = -1;
    foe(world, at(0, -8));
    const cast = castOf(world, 4, { aim: at(100, 100), gradeDamagePm: 1200, gradeSizePm: 1500, quality: "good" }), before = hashWorldHex(world);
    expect(resolveFrostLance(world, cast, FROST_LANCE)).toBe(false); expect(hashWorldHex(world)).toBe(before);
    expect(resolveFrostLance(world, { ...cast, aim: at(0, -10) }, FROST_LANCE)).toBe(true);
    expect(world.skills.frostLances![0]!.at).toEqual(at(0, -10));
  });

  it("(b) without a cursor centres on the boss in range, also behind the caster", () => {
    for (const z of [-12, 12]) {
      const { world } = fixture(7, "survival");
      for (let i = 0; i < 8; i++) foe(world, at(-6, -5));
      foe(world, at(0, z), { species: "tuong-lieu" });
      expect(fire(world, null).at).toEqual(at(0, z));
    }
  });

  it("(c) without a boss picks the densest crowd where it will stand at tick 228, never nearer than 9 m north", () => {
    const { world } = fixture(7, "survival");
    for (let i = 0; i < 6; i++) { const b = foe(world, at(-11 + i * 0.1, -8)); b.speedPm = 0; }
    const far = foe(world, at(13, -4)); far.speedPm = 0;
    const state = fire(world, null);
    expect(state.at.x).toBeGreaterThanOrEqual(at(-11, 0).x); expect(state.at.x).toBeLessThanOrEqual(at(-10, 0).x);
    expect(state.at.z).toBe(at(0, -9).z);
    // The same crowd walking in is met where it will be, not where it stands.
    const walking = fixture(7, "survival").world;
    for (let i = 0; i < 6; i++) foe(walking, at(-11 + i * 0.1, -8)).speedPm = 1_600_000;
    const met = fire(walking, null);
    expect(met.at.x).toBeGreaterThan(at(-9, 0).x); expect(met.at.z).toBe(at(0, -9).z);
  });

  it("(c) keeps the centre within 14 m for foes met at the edge of its 21.5 m reach", () => {
    const { world } = fixture(7, "survival");
    foe(world, at(0, -20)).speedPm = 0;
    expect(fire(world, null).at).toEqual(at(0, -14));
  });

  it("(d) refuses with nobody in reach and no cursor, without spending the cooldown", () => {
    for (const mode of [undefined, "survival"] as const) for (const species of [null, "tuong-lieu"] as const) {
      const { world } = fixture(7, mode);
      if (species) foe(world, at(0, -30), { species });
      const before = hashWorldHex(world);
      expect(resolveCast(world, castOf(world, 4))).toBe(false); expect(hashWorldHex(world)).toBe(before);
    }
    const { world } = fixture(), state = fire(world);
    expect(world.skills.seats[0]!.cooldownUntil[4]).toBe(720);
    expect(resolveCast(world, castOf(world, 4, { aim: at(0, -10) }))).toBe(false);
    expect(world.skills.frostLances).toEqual([state]);
  });

  it("(e) clamps only the centre to the arena; meteors past the edge are still announced", () => {
    for (const [arena, edge] of [["fan", at(0, 0)], ["open", at(80, 35)]] as const) {
      const header = { ...testHeader({ mode: "survival", seed: 8 }), arena };
      const world = createWorld(THANH_THACH_AI, 8, header), sink = new KeepSink(); Object.assign(world, { events: sink });
      const origin = clampToArena(edge.x, edge.z, undefined, arena);
      expect(resolveFrostLance(world, castOf(world, 4, { aim: { x: origin.x + mToU(6), z: origin.z + mToU(6) }, origin }), FROST_LANCE)).toBe(true);
      const state = world.skills.frostLances![0]!;
      expect(insideArena(state.at.x, state.at.z, arena)).toBe(true);
      const outside = state.strikes.filter(s => !insideArena(s.at.x, s.at.z, arena));
      expect(outside.length).toBeGreaterThan(0);
      const [charge] = stages({ of: type => sink.all.filter(e => e.type === type) as never }, "frost-charge");
      expect(charge!.strikes).toHaveLength(41);
    }
  });

  // The lab's five lead meteors open the outer columns (4, 0, 0, 4, 5) between ticks 117 and 259, while walkers already
  // close in on the caster: no fixed, unturned centre lands three of them reliably. So the whole rain is what is held here.
  it("(f) meets 21 walking foes: a dozen meteors land on some, twice each on average, and the finish reaches the whole crowd", () => {
    for (const seed of [1, 7, 51, 99]) for (const aim of [null, at(0, -9.5)]) {
      const fx = fixture(seed, "survival"), { world } = fx;
      const groups = [[-8, -4], [-5, -8], [0, -9.5], [5, -8], [8, -4], [-2.5, -6.5], [2.5, -6.5]] as const;
      const beasts = groups.flatMap(([gx, gz], g) => (["thach-thu", "nham-vien", "thach-thu"] as const).map((species, i) =>
        foe(world, at(gx + (i - 1) * 0.6, gz + (i === 1 ? 0.5 : 0)), { species, cluster: g })));
      expect(beasts.every(b => b.speedPm > 0)).toBe(true);
      const state = fire(world, aim);
      for (let t = 0; t < 700 && world.skills.frostLances!.includes(state); t++) step(world, []);
      const hits = stages(fx, "frost-hit"), rain = hits.filter(h => h.k !== 5);
      expect(new Set(rain.map(h => h.k)).size).toBeGreaterThanOrEqual(12);
      expect(rain.length).toBeGreaterThanOrEqual(2 * beasts.length);
      expect(new Set(hits.filter(h => h.k === 5).map(h => h.beast.serial))).toEqual(new Set(beasts.map(b => b.serial)));
      expect(state.dealtFinish).toBeGreaterThan(0);
    }
  });
});

describe("ice meteor rain v13: waves and damage", () => {
  it("reads live bodies on every tick of a wave and touches each at most once", () => {
    const fx = fixture(), { world } = fx, state = fire(world), k = 0, c = state.strikes[k]!.at, t0 = hitTick(state, k);
    const distances = [0, 279, 280, 2000, 3100];
    const still = distances.map(mm => foe(world, beside(c, mm))), past = foe(world, beside(c, 3101)), late = foe(world, AWAY), gone = foe(world, beside(c, 3000));
    const home = [...still, past].map(b => ({ b, x: b.x, z: b.z }));
    for (; world.tick <= t0 + 14; advance(world, 1, [stepFrostLances])) {
      const age = world.tick - t0;
      for (const { b, x, z } of home) { b.x = x; b.z = z; }
      if (age === 4) Object.assign(gone, AWAY); // Steps out before the front arrives.
      if (age === 9) Object.assign(late, c); // Walks into a wave already open.
    }
    const hits = stages(fx, "frost-hit").filter(h => h.k === k);
    expect(hits.map(h => [h.beast.serial, h.tick - t0])).toEqual([
      ...distances.map((mm, i) => [still[i]!.serial, effect.rainRingMm.findIndex(r => r >= mm)] as const).filter(([, a]) => a < 9),
      [late.serial, 9],
      [still[4]!.serial, 14],
    ]);
    expect(state.strikes[k]!.struck).not.toContain(past.serial); expect(state.strikes[k]!.struck).not.toContain(gone.serial);
  });

  it("orders blows that share a tick by k, then distance, then serial", () => {
    const fx = fixture(), { world } = fx, state = fire(world), c = state.strikes[FROST_FINISH_K]!.at;
    const [far, near, twin] = [foe(world, beside(c, 1200)), foe(world, beside(c, 200)), foe(world, beside(c, 200))];
    const pins = [far, near, twin].map(b => ({ b, x: b.x, z: b.z }));
    finish(world, state, () => { for (const { b, x, z } of pins) { b.x = x; b.z = z; } });
    expect(stages(fx, "frost-hit").filter(h => h.k === 5).map(h => h.beast.serial)).toEqual([near.serial, twin.serial, far.serial]);
    const order = stages(fx, "frost-hit").map(h => [h.tick, h.k] as const);
    expect(order).toEqual([...order].sort((a, b) => a[0] - b[0] || (hitTick(state, a[1]) - hitTick(state, b[1])) || a[1] - b[1]));
  });

  it("keeps 3.1 m and 16 m final in survival: no hero area, in the event as in the damage", () => {
    const fx = fixture(7, "survival"), { world } = fx, state = fire(world);
    for (const k of [0, FROST_FINISH_K]) {
      const r = k === FROST_FINISH_K ? 16000 : 3100, c = state.strikes[k]!.at;
      const inside = foe(world, beside(c, r)), outside = foe(world, beside(c, r + 1));
      through(world, hitTick(state, k) - 1);
      Object.assign(inside, beside(c, r)); Object.assign(outside, beside(c, r + 1));
      const before = [inside.hp, outside.hp];
      for (let i = 0; i <= last; i++) { if (!state.strikes[k]!.struck.includes(inside.serial)) Object.assign(inside, beside(c, r)); Object.assign(outside, beside(c, r + 1)); advance(world, 1, [stepFrostLances]); }
      expect(state.strikes[k]!.struck).toContain(inside.serial); expect(state.strikes[k]!.struck).not.toContain(outside.serial);
      expect(inside.hp).toBeLessThan(before[0]!);
      Object.assign(inside, AWAY); Object.assign(outside, AWAY);
    }
    expect(stages(fx, "frost-impact").filter(e => e.k === 0 || e.k === 5).map(e => e.radiusMm)).toEqual([3100, 16000]);
  });

  it("90 tough foes: the rain pool runs dry, the finish still lands and the cast stays under 360", () => {
    for (const mode of [undefined, "survival"] as const) {
      const { world } = fixture(7, mode), state = fire(world), scale = mode ? effect.survivalDamagePm : 1000;
      const cap = (w: number) => mulDiv(wHpOf(world, w), scale, 1000);
      const beasts = Array.from({ length: 90 }, (_, i) => foe(world, at(-9 + (i % 10) * 2, -16 + Math.floor(i / 10) * 1.5)));
      const home = beasts.map(b => ({ x: b.x, z: b.z }));
      finish(world, state, () => beasts.forEach((b, i) => Object.assign(b, home[i]!)));
      expect(state.dealtRain).toBe(cap(effect.rainCapW100));
      expect(state.finishShare).toBe(Math.min(cap(effect.finishW100), Math.floor(cap(effect.finishCapW100) / 90)));
      expect(state.dealtFinish).toBe(state.finishShare * 90); expect(state.dealtFinish).toBeGreaterThan(0);
      expect(state.dealtRain + state.dealtFinish).toBeLessThanOrEqual(cap(360));
      expect(beasts.reduce((sum, b) => sum + b.hpMax - b.hp, 0)).toBe(state.dealtRain + state.dealtFinish);
    }
  });

  it("caps one body at 240 a cast however many meteors find it; a blow past the cap still reacts", () => {
    const fx = fixture(), { world } = fx, state = fire(world), b = foe(world, at(0, -10));
    finish(world, state, age => {
      const strike = state.strikes.find(s => hitTick(state, s.k) - state.castTick === age);
      Object.assign(b, strike ? strike.at : AWAY);
    });
    const hits = stages(fx, "frost-hit"), rain = Math.min(wHpOf(world, effect.rainCapW100), wHpOf(world, effect.beastCastCapW100));
    expect(hits.length).toBe(41); expect(new Set(hits.map(h => h.k)).size).toBe(41);
    expect(state.dealtRain).toBe(rain);
    expect(b.hpMax - b.hp).toBe(wHpOf(world, effect.beastCastCapW100)); expect(state.dealtBySerial[b.serial]).toBe(b.hpMax - b.hp);
    expect(fx.of("hit").length).toBeLessThan(hits.length);
  });

  it("splits a cluster's 60 % in two when it is first met, so the rain cannot eat the finish's half", () => {
    for (const gradeDamagePm of [undefined, 1500]) {
      const { world } = fixture(7, "survival");
      const grade = gradeDamagePm === undefined ? {} : { gradeDamagePm, gradeSizePm: 1000 };
      expect(resolveFrostLance(world, castOf(world, 4, { aim: at(0, -10), quality: "good", ...grade }), FROST_LANCE)).toBe(true);
      const state = world.skills.frostLances![0]!;
      const mates = Array.from({ length: 6 }, () => foe(world, at(0, -10), { hp: 100, cluster: 4 }));
      const whole = mulDiv(360, gradeDamagePm ?? 1000, 1000);
      through(world, hitTick(state, 0) - 1);
      for (const b of mates) Object.assign(b, state.strikes[0]!.at);
      advance(world, 1, [stepFrostLances]);
      expect(state.rainArea.clusters).toEqual([4]); expect(state.finishArea).toEqual({ clusters: [4], left: [whole / 2] });
      finish(world, state, age => { const s = state.strikes.find(s => hitTick(state, s.k) - state.castTick === age); if (s) for (const b of mates) if (b.alive) Object.assign(b, s.at); });
      expect(state.dealtRain).toBeLessThanOrEqual(whole / 2);
      expect(state.dealtFinish).toBeGreaterThan(0); expect(state.dealtFinish).toBeLessThanOrEqual(whole / 2);
    }
  });

  it("scales caps with the talisman grade and names every strike", () => {
    const header = { ...testHeader({ mode: "survival" }), skillMode: "talisman" as const };
    const world = createWorld(THANH_THACH_AI, header.seed, header); world.phase = "wave"; world.phaseEndsAt = -1;
    Object.assign(world, { events: new KeepSink() }); setTamNhan(world, false);
    expect(resolveFrostLance(world, castOf(world, 4, { aim: at(0, -10), gradeDamagePm: 1200, gradeSizePm: 1500, quality: "good" }), FROST_LANCE)).toBe(true);
    const state = world.skills.frostLances![0]!, b = foe(world, AWAY);
    finish(world, state, age => { const s = state.strikes.find(s => hitTick(state, s.k) - state.castTick === age); Object.assign(b, s && (s.k === 0 || s.k === 5) ? s.at : AWAY); });
    expect(Object.keys(world.talismans!.strikeSnapshot).filter(key => key.startsWith("frost:"))).toEqual([0, 5].map(k => "frost:" + state.id + ":" + k + ":" + b.serial));
    const scaled = (w: number) => mulDiv(mulDiv(wHpOf(world, w), effect.survivalDamagePm, 1000), 1200, 1000);
    expect(state.dealtRain).toBe(scaled(effect.rainW100)); expect(state.dealtFinish).toBe(scaled(effect.finishW100));
  });

  it("clips each blow AFTER elemental scaling, keeping the thuy counters", () => {
    expect(scaleHit(fixture().world, 0, 100, null, "slot4", "hoa", undefined, undefined, "thuy")).toBe(130);
    expect(scaleHit(fixture().world, 0, 100, null, "slot4", "tho", undefined, undefined, "thuy")).toBe(80);
    const row = BEASTS["nham-vien"] as { element: Element | null }, old = row.element;
    try {
      for (const [element, pm] of [["hoa", 1000], ["tho", 800]] as const) {
        row.element = element;
        const { world } = fixture(), state = fire(world), b = foe(world, state.strikes[0]!.at);
        through(world, hitTick(state, 0));
        expect(b.hpMax - b.hp).toBe(mulDiv(wHpOf(world, effect.rainW100), pm, 1000));
      }
    } finally { row.element = old; }
  });

  it("keeps falling after the crowd dies and the finish takes the next wave that walks in", () => {
    const fx = fixture(), { world } = fx, state = fire(world), first = foe(world, state.strikes[0]!.at, { hp: 1 });
    through(world, 300);
    expect(first.alive).toBe(false);
    const next = foe(world, at(5, -8)); next.bornAt = world.tick;
    finish(world, state);
    expect(next.hp).toBeLessThan(next.hpMax); expect(stages(fx, "frost-end")).toHaveLength(1);
  });
});

describe("ice meteor rain v13: control", () => {
  it("rain throws 1035 or 915 mm and slows 30 % for a second without freezing; only the finish freezes, at 1763 mm", () => {
    const fx = fixture(), { world } = fx, state = fire(world), b = foe(world, AWAY); b.bornAt = world.tick;
    for (const [k, push] of [[0, 1035], [6, 915], [5, 1763]] as const) {
      const c = state.strikes[k]!.at;
      through(world, hitTick(state, k) - 1);
      Object.assign(b, c); b.slows.length = 0; b.hardUntil = 0;
      Object.assign(b, beside(c, 100)); const tick = world.tick;
      advance(world, 1, [stepFrostLances]);
      const hit = stages(fx, "frost-hit").at(-1)!, hold = k === 5 ? msToTicks(effect.freezeMs) : 0;
      expect(hit).toMatchObject({ k, tick, pushMm: push, holdTicks: hold, x: c.x / 60 + 100, z: c.z / 60, toX: c.x / 60 + 100 + push, toZ: c.z / 60 });
      expect([b.x, b.z]).toEqual([c.x + mmToU(100 + push), c.z]);
      expect(b.hardUntil).toBe(k === 5 ? tick + 1 + hold : 0);
      expect(b.slows).toEqual([{ source: "frost-lance", pct: 30, until: tick + (k === 5 ? hold + 120 : 60) }]);
      Object.assign(b, AWAY);
    }
    expect(msToTicks(effect.freezeMs)).toBe(120);
  });

  it("never shortens an existing freeze", () => {
    const { world } = fixture(), state = fire(world), b = foe(world, AWAY); b.hardUntil = 5000;
    through(world, hitTick(state, 5) - 1); Object.assign(b, state.strikes[5]!.at); advance(world, 1, [stepFrostLances]);
    expect(b.hardUntil).toBe(5000);
  });

  it("shares an elite's 35 % hard-control budget with its posture break; ordinary foes and heart mode keep the whole freeze", () => {
    for (const [mode, elite, hardTicks, want] of [["survival", true, 175, 0], ["survival", true, 140, 53], ["survival", true, 0, 120], ["survival", false, 175, 120], [undefined, true, 175, 120]] as const) {
      const fx = fixture(7, mode), { world } = fx, state = fire(world), b = foe(world, AWAY);
      if (elite) b.posture = createPosture(40);
      through(world, hitTick(state, 5) - 1);
      Object.assign(b, state.strikes[5]!.at); b.hardUntil = -1; b.slows.length = 0; b.bornAt = world.tick - 500; b.hardTicks = hardTicks;
      const tick = world.tick; advance(world, 1, [stepFrostLances]);
      expect(stages(fx, "frost-hit").at(-1)).toMatchObject({ k: 5, holdTicks: want });
      expect(b.hardUntil).toBe(want > 0 ? tick + 1 + want : -1);
      expect(b.slows).toEqual([{ source: "frost-lance", pct: 30, until: tick + want + 120 }]);
      if (elite && mode) expect((hardTicks + want) * 100).toBeLessThanOrEqual(35 * (500 + want));
    }
  });

  it("damages bosses and generals without pushing, freezing or slowing them", () => {
    const fx = fixture(), { world } = fx, state = fire(world);
    const targets = (["lang-dau-dan", "thiet-boi-lang-vuong"] as const).map(species => {
      const b = addBeast(world, species, {}); Object.assign(b, state.strikes[0]!.at); b.hp = b.hpMax = 1_000_000;
      return { b, x: b.x, z: b.z, hard: b.hardUntil };
    });
    finish(world, state);
    for (const { b, x, z, hard } of targets) { expect(b.hp).toBeLessThan(b.hpMax); expect([b.x, b.z, b.hardUntil, b.slows]).toEqual([x, z, hard, []]); }
    const hits = stages(fx, "frost-hit");
    expect(hits.length).toBeGreaterThan(2);
    expect(hits.every(h => h.pushMm === 0 && h.holdTicks === 0 && h.toX === h.x && h.toZ === h.z)).toBe(true);
  });
});

describe("ice meteor rain v13: match", () => {
  it("stops with the match: a cast still falling deals nothing more", () => {
    // The hero falls between the rain and the finish: step() itself must drop the cast on the tick it ends the match.
    const fx = fixture(7, "survival"), lost = fx.world, state = fire(lost), b = foe(lost, state.strikes[5]!.at);
    through(lost, 460);
    expect(lost.skills.frostLances).toEqual([state]); expect(b.alive).toBe(true);
    lost.survival!.heroDown = true;
    step(lost, []);
    expect(lost.phase).toBe("defeat"); expect(lost.skills.frostLances).toEqual([]);
    const hp = b.hp, told = stages(fx, "frost-impact").length;
    for (let i = 0; i < 300; i++) step(lost, []);
    expect(b.hp).toBe(hp); expect(stages(fx, "frost-impact")).toHaveLength(told); expect(stages(fx, "frost-end")).toEqual([]);
  });

  it("ends with the finishing blow that wins: contact, death and victory on tick 494, then nothing", () => {
    const fx = fixture(7, "survival"), { world } = fx, state = fire(world);
    through(world, 490);
    const boss = foe(world, state.strikes[5]!.at, { hp: 1 });
    world.phase = "boss"; world.waves.index = world.waves.total; world.waves.bossStarted = true;
    while (fx.of("victory").length === 0 && world.tick < 600) { boss.x = state.strikes[5]!.at.x; boss.z = state.strikes[5]!.at.z; step(world, []); }
    expect(world.phase).toBe("victory"); expect(world.tick).toBe(495);
    expect(stages(fx, "frost-impact").at(-1)).toMatchObject({ k: FROST_FINISH_K, tick: 494 });
    expect([fx.of("death").at(-1)!.tick, fx.of("victory")[0]!.tick]).toEqual([494, 494]);
    expect(world.skills.frostLances).toEqual([]);
    for (let i = 0; i < 300; i++) step(world, []);
    expect(stages(fx, "frost-end")).toEqual([]); expect(fx.of("victory")).toHaveLength(1);
  });

  it("cancels without leaving a trace on a world that never cast", () => {
    const { world } = fixture(); fire(world);
    const fx = world.skills.frostLances!; cancelFrostLances(world); expect(fx).toEqual([]);
    const idle = fixture().world; cancelFrostLances(idle); expect(Object.keys(idle.skills)).not.toContain("frostLances");
  });

  it("lets two casts overlap at the shortest talisman cooldown", () => {
    const fx = fixture(), { world } = fx, a = fire(world);
    through(world, 453);
    world.skills.seats[0]!.cooldownUntil[4] = 0;
    const b = fire(world); finish(world, b);
    expect(stages(fx, "frost-end").map(e => [e.castId, e.tick])).toEqual([[a.id, 671], [b.id, 454 + 671]]);
  });

  it("keeps integer state throughout a reproducible 700-tick match", () => {
    const run = () => {
      const { world } = fixture(7, "survival"); foe(world, at(1, -8)); fire(world);
      for (let k = 0; k < 700; k++) { step(world, []); expect(hashedFloats(world, HASH_SKIP, "world")).toEqual([]); }
      return hashWorldHex(world);
    };
    expect(run()).toBe(run());
  });

  it("pins xa166 survival hashes and never adds frostLances on the default heart path", () => {
    expect(matchRulesHash(THANH_THACH_AI, { arena: "open", mode: "survival" })).toBe("6d37353d");
    expect(matchRulesHash(THANH_THACH_AI, { arena: "open", mode: "survival", skillMode: "talisman" })).toBe("820a3800");
    expect(matchRulesHash(THANH_THACH_AI)).toBe("6b6e80f0");
    expect(matchRulesHash(THANH_THACH_AI, { mode: "survival" })).toBe("60619d38");
    expect(matchRulesHash(THANH_THACH_AI, { skillMode: "talisman" })).toBe("6b6e80f0");
    expect(matchRulesHash(THANH_THACH_AI, { mode: "survival", skillMode: "talisman" })).toBe("a895022f");
    const { world } = makeWorld(); advance(world, 600, [stepSkills]);
    expect(hashWorldHex(world)).toBe("da0b894d");
    expect(Object.keys(world.skills)).not.toContain("frostLances");
  });
});
