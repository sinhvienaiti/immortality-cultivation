// xa87: rebaseline after the approved 6 m -> 11 m radius in 0c5514c; see ../xa87-evidence.md.
import { describe, expect, it } from "vitest";
import { matchRulesHash } from "../../src/app/app";
import { BEASTS } from "../../src/content/data/beasts";
import { FROST_LANCE } from "../../src/content/data/frost-lance";
import type { Element, SkillEffect, World } from "../../src/content/types";
import { rngState } from "../../src/kit/platform/rng";
import { clampToArena, insideArena } from "../../src/sim/arena";
import { scaleHit, wHpOf } from "../../src/sim/combat";
import { dist2, mToU, mmToU, msToTicks, mulDiv } from "../../src/sim/fixed";
import { resolveFrostLance, stepFrostLances, type FrostCast } from "../../src/sim/frost-lance";
import { HASH_SKIP, hashedFloats, hashWorldHex } from "../../src/sim/hash";
import { holdAllowance } from "../../src/sim/mechanisms";
import { onField, resolveCast, stepSkills } from "../../src/sim/skills";
import { createWorld, step } from "../../src/sim/world";
import { addBeast, advance, at, castOf, KeepSink, makeWorld, setTamNhan, testHeader, THANH_THACH_AI } from "./combat-fixture";

const effect = FROST_LANCE.effect as Extract<SkillEffect, { kind: "frost-lance" }>;
const oldRing = [900, 2468, 3712, 4700, 5484, 6106, 6600, 6992, 7303, 7550, 7746, 7902, 8025, 8123, 8201, 8263, 8311, 8350, 8381, 8406, 8425, 8441, 8453, 8463, 8470, 8476, 8481, 8485, 8488, 8491, 8500];
function fixture(seed = 7, mode?: "survival") {
  const fx = makeWorld({ seed, mode });
  fx.world.seats[0]!.loadout = { guard: "ward", tamPhap: "kiem-tam", slot4: "frost-lance" };
  setTamNhan(fx.world, false);
  return fx;
}
function fire(world: World, aim = at(0, -10), origin = at(0, 0)) {
  expect(resolveCast(world, castOf(world, 4, { aim, origin, actionId: 1001, quality: "good" }))).toBe(true);
  return world.skills.frostLances![0]!;
}
/** Isolate one ring's combat rules from scatter/coverage; its aim is 10 m from its caster. */
function ring(world: World) {
  const state = fire(world, at(0, -20), at(0, -10));
  state.blocks.splice(1);
  return state;
}
function bounded(state: FrostCast, origin = at(0, 0), explicit?: { x: number; z: number }) {
  expect(state.blocks).toHaveLength(5); spaced(state);
  for (const b of state.blocks) {
    if (b === state.blocks[0] && explicit) { expect(b.at).toEqual(explicit); continue; }
    const d2 = dist2(origin.x, origin.z, b.at.x, b.at.z);
    expect(d2).toBeGreaterThanOrEqual(mmToU(6000) ** 2);
    expect(d2).toBeLessThanOrEqual(mmToU(14000) ** 2);
    expect(b.at.z).toBeLessThanOrEqual(origin.z + mmToU(1000));
  }
}
function finish(world: World, state: FrostCast) {
  advance(world, state.blocks.at(-1)!.impactTick + effect.ringMm.length - world.tick, [stepFrostLances]);
}
function victim(world: World, mm: number, cluster = -1, z = -20) {
  const b = addBeast(world, "nham-vien", { z, cluster });
  b.x = mmToU(mm); b.hp = b.hpMax = 10000; b.bornAt = -600;
  return b;
}
function spaced(state: FrostCast) {
  for (let i = 0; i < state.blocks.length; i++) for (let j = 0; j < i; j++) {
    const a = state.blocks[i]!.at, b = state.blocks[j]!.at;
    expect(dist2(a.x, a.z, b.x, b.z)).toBeGreaterThanOrEqual(mmToU(5000) ** 2);
  }
}

describe("Frost rain authoritative xa2", () => {
  it("scales all 31 authored ring samples to 5 m and replaces flight speed with fixed fall timing", () => {
    expect(effect.ringMm).toEqual(oldRing.map(r => Math.round(r * 5000 / 8500)));
    expect(effect.ringMm.at(-1)).toBe(5000);
    expect(effect).toMatchObject({ chargeTicks: 30, falls: 5, fallTicks: 24, staggerTicks: 20, spacingMm: 5000, jitterMm: 500, rangeMm: 14000, radiusMm: 5000 });
    for (const key of ["speedMmPerS", "minFlightTicks", "maxFlightTicks"]) expect(effect).not.toHaveProperty(key);
    expect(FROST_LANCE).toMatchObject({ element: "thuy", cooldownMs: 12000, slot: 4 });
  });

  it("fixes five seed-deterministic points at cast time, spaced after jitter, without consuming ANY RNG stream", () => {
    const run = (seed: number) => {
      const { world, of } = fixture(seed);
      for (const [x, z] of [[-6, -5], [0, -9], [6, -5], [-6, 2], [6, 2]]) addBeast(world, "nham-vien", { x, z });
      const rng = rngState(world.rng), state = fire(world, at(0, -9));
      expect(rngState(world.rng)).toEqual(rng);
      expect(state.blocks).toHaveLength(5); spaced(state);
      expect(state.blocks[0]!.at).toEqual(at(0, -9));
      const centres = state.blocks.map(b => ({ ...b.at }));
      for (const b of state.blocks) {
        expect(onField(world, b.at)).toBe(true);
        expect(dist2(0, 0, b.at.x, b.at.z)).toBeLessThanOrEqual(mmToU(14000) ** 2);
      }
      expect(of("skill-fx")).toHaveLength(1);
      expect(of("skill-fx")[0]!.frost!.blocks).toEqual(state.blocks.map(b => ({ x: b.at.x / 60000, z: b.at.z / 60000, impactTick: b.impactTick, radiusMm: 5000 })));
      for (const b of world.beasts.list) { b.x = 0; b.z = 0; b.alive = false; }
      finish(world, state);
      expect(state.blocks.map(b => b.at)).toEqual(centres);
      expect(rngState(world.rng)).toEqual(rng);
      return centres;
    };
    expect(run(7)).toEqual(run(7));
    expect(run(8)).not.toEqual(run(7));
  });

  it("extends only Frost survival acquisition to 14 m and covers three separate clusters", () => {
    const { world } = fixture(7, "survival");
    const groups = [[-10, -3], [0, -12], [10, -3]] as const;
    const beasts = groups.flatMap(([x, z], cluster) => Array.from({ length: 4 }, (_, i) => {
      const b = addBeast(world, "nham-vien", { x: x + i * .1, z, cluster }); b.speedPm = 0; return b;
    }));
    const state = fire(world, at(0, -12)); bounded(state);
    for (const b of beasts) expect(state.blocks.some(p => dist2(p.at.x, p.at.z, b.x, b.z) <= mmToU(5000) ** 2)).toBe(true);
    expect(state.blocks.some(b => dist2(0, 0, b.at.x, b.at.z) > mmToU(10000) ** 2)).toBe(true);
  });

  it("keeps five bounded points at arena edges and rejects an impossible field without a partial cast", () => {
    for (const [arena, seed, edge] of [["fan", 8, at(0, 0)], ["open", 51, at(80, 35)]] as const) {
      const header = { ...testHeader({ mode: "survival", seed }), arena };
      const world = createWorld(THANH_THACH_AI, seed, header), origin = clampToArena(edge.x, edge.z, undefined, arena);
      expect(resolveFrostLance(world, castOf(world, 4, { aim: origin, origin }), FROST_LANCE)).toBe(true);
      const state = world.skills.frostLances![0]!; bounded(state, origin, origin);
      for (const b of state.blocks) expect(insideArena(b.at.x, b.at.z, arena)).toBe(true);
    }
    const stage = { ...THANH_THACH_AI, field: { ...THANH_THACH_AI.field, minXMm: -500, maxXMm: 500, minZMm: -500, maxZMm: 500 } };
    const world = makeWorld({ stage }).world, before = hashWorldHex(world);
    expect(resolveFrostLance(world, castOf(world, 4, { aim: at(0, 0) }), FROST_LANCE)).toBe(false);
    expect(hashWorldHex(world)).toBe(before);
  });

  it("uses uncovered coverage before spread, then permits empty ground instead of repeating a compact group", () => {
    const { world } = fixture();
    const dense = Array.from({ length: 8 }, (_, i) => addBeast(world, "nham-vien", { x: -7 + i * .05, z: -7 }));
    const other = addBeast(world, "nham-vien", { x: 9, z: -6 });
    expect(resolveCast(world, castOf(world, 4))).toBe(true);
    const state = world.skills.frostLances![0]!; bounded(state);
    expect(dense.every(b => dist2(state.at.x, state.at.z, b.x, b.z) <= mmToU(5000) ** 2)).toBe(true);
    expect(state.blocks.some(p => dist2(p.at.x, p.at.z, other.x, other.z) <= mmToU(5000) ** 2)).toBe(true);
    expect(state.blocks.filter(p => dense.some(b => dist2(p.at.x, p.at.z, b.x, b.z) <= mmToU(5000) ** 2)).length).toBeLessThanOrEqual(2);
  });

  it("xa12: covers a ten-foe heart lane with at least three productive falls", () => {
    for (const seed of [1,7,51,99]) {
      const { world, of } = fixture(seed);
      for(let i=0;i<10;i++) {const b=addBeast(world,"nham-vien",{x:0,z:-6-i*10/9});b.hp=b.hpMax=1000000;}
      const state=fire(world);bounded(state);finish(world,state);
      const hits=Array.from({length:5},(_,k)=>of("skill-fx").filter(e=>e.stage==="frost-hit"&&e.frost?.block===k).length);
      expect(hits.filter(n=>n>0).length).toBeGreaterThanOrEqual(3);
    }
  });

  it("xa12: wastes at most one fall on three survival clusters", () => {
    for (const seed of [1,7,51,99]) {
      const { world, of }=fixture(seed,"survival");
      for(const [x,z] of [[-10,-3],[0,-12],[10,-3]])for(let i=0;i<4;i++) {
        const b=addBeast(world,"nham-vien",{x:x!+i*0.1,z:z!});b.hp=b.hpMax=1000000;b.speedPm=0;
      }
      const state=fire(world,at(0,-12));bounded(state);finish(world,state);
      const hits=Array.from({length:5},(_,k)=>of("skill-fx").filter(e=>e.stage==="frost-hit"&&e.frost?.block===k).length);
      expect(hits.filter(n=>n===0).length).toBeLessThanOrEqual(1);
    }
  });

  it("xa10: twelve foes beside the hero cannot collapse five falls, across seeds and both arenas", () => {
    for (const arena of ["fan", "open"] as const) for (const seed of [1, 7, 51, 99]) {
      const header = { ...testHeader({ mode: "survival", seed }), arena };
      const world = createWorld(THANH_THACH_AI, seed, header), origin = clampToArena(0, 0, undefined, arena);
      for (let i = 0; i < 12; i++) { const b = addBeast(world, "nham-vien"); b.x = origin.x + mmToU((i % 4) * 150); b.z = origin.z - mmToU(1500 + Math.floor(i / 4) * 150); }
      const before = rngState(world.rng);
      expect(resolveFrostLance(world, castOf(world, 4, { origin, aim: { x: origin.x, z: origin.z - mmToU(1500) } }), FROST_LANCE)).toBe(true);
      bounded(world.skills.frostLances![0]!, origin, { x: origin.x, z: origin.z - mmToU(1500) });
      expect(rngState(world.rng)).toEqual(before);
    }
  });

  it("preserves explicit near and southern aims; out-of-range aims fall back to the bounded scatter", () => {
    for (const aim of [at(1, 0), at(0, -20), at(0, 7)]) {
      const { world } = fixture(7, "survival");
      for (let i = 0; i < 12; i++) addBeast(world, "nham-vien", { x: i * .1, z: 8 });
      const state = fire(world, aim);
      bounded(state, at(0, 0), aim.z === -mToU(20) ? undefined : aim);
    }
  });

  it("xa12: leads walking survival foes, keeps centres 6 m clear, and wastes at most one block", () => {
    const { world, of } = fixture(7, "survival");
    const species = ["thach-thu", "nham-vien", "thach-thu"] as const;
    // 21 foes in seven groups of three on the northern arc, 6-10 m out, walking in at their species' real speed.
    const groups = [[-8, -4], [-5, -8], [0, -9.5], [5, -8], [8, -4], [-2.5, -6.5], [2.5, -6.5]] as const;
    const beasts = groups.flatMap(([gx, gz], g) => species.map((sp, i) => {
      const b = addBeast(world, sp, { x: gx + (i - 1) * 0.6, z: gz + (i === 1 ? 0.5 : 0), cluster: g });
      b.hp = b.hpMax = 1_000_000; b.bornAt = -600;
      return b;
    }));
    expect(beasts.every(b => b.speedPm > 0)).toBe(true);
    expect(beasts.every(b => dist2(0, 0, b.x, b.z) >= mmToU(6000) ** 2 && dist2(0, 0, b.x, b.z) <= mmToU(10000) ** 2)).toBe(true);
    const state = fire(world, at(0, -9.5));
    expect(state.blocks).toHaveLength(5); spaced(state);
    for (const b of state.blocks.slice(1)) expect(dist2(0, 0, b.at.x, b.at.z)).toBeGreaterThanOrEqual(mmToU(6000) ** 2);
    for (let t = 0; t < 200 && world.skills.frostLances!.length; t++) step(world, []);
    const hits = [0, 1, 2, 3, 4].map(k => new Set(of("skill-fx").filter(e => e.stage === "frost-hit" && e.frost!.block === k).map(e => e.frost!.beast!.serial)).size);
    expect(hits.filter(n => n === 0).length).toBeLessThanOrEqual(1);
    expect(hits.reduce((sum,n) => sum+n,0)).toBeGreaterThanOrEqual(21);
  });

  it("emits one charge/legacy launch, five falls/impacts at exact ticks, and one end after the last ring", () => {
    const { world, of } = fixture(); world.tick = 17;
    const state = fire(world); finish(world, state);
    const fx = of("skill-fx");
    expect(fx.filter(e => e.stage === "frost-charge").map(e => e.tick)).toEqual([17]);
    expect(fx.filter(e => e.stage === "frost-launch").map(e => e.tick)).toEqual([47]);
    expect(fx.filter(e => e.stage === "frost-fall").map(e => [e.frost!.block, e.tick])).toEqual([0, 1, 2, 3, 4].map(k => [k, 47 + k * 20]));
    expect(fx.filter(e => e.stage === "frost-impact").map(e => [e.frost!.block, e.tick])).toEqual([0, 1, 2, 3, 4].map(k => [k, 71 + k * 20]));
    expect(fx.filter(e => e.stage === "frost-end").map(e => e.tick)).toEqual([181]);
    for (const e of fx) {
      expect(e.frost).toMatchObject({ castTick: 17, launchTick: 47, impactTick: 71, radiusMm: 5000 });
      if (e.stage !== "frost-charge") expect(e.frost).not.toHaveProperty("blocks");
    }
    expect(world.skills.frostLances).toEqual([]);
  });

  it("locks the ring's victim snapshot at impact, hits exact 5 m at +30, and excludes 5001 mm", () => {
    const { world, of } = fixture();
    const distances = [0, effect.ringMm[0]!, effect.ringMm[1]! + 1, 3000, 4995, 5000, 5001];
    const beasts = distances.map(d => victim(world, d));
    const outside = JSON.stringify(beasts.at(-1));
    // Aim outside the scatter acquisition disk isolates this ring from the other four falls.
    const state = ring(world);
    advance(world, state.impactTick + 1, [stepFrostLances]);
    expect(state.blocks[0]!.victims.map(v => v.hitTick)).toEqual(distances.slice(0, -1).map(d => state.impactTick + effect.ringMm.findIndex(r => r >= d)));
    beasts[4]!.x = mmToU(9000); // Crossing after impact must not retarget the snapshot.
    finish(world, state);
    expect(of("skill-fx").filter(e => e.stage === "frost-hit" && e.frost!.block === 0).map(e => [e.frost!.beast!.serial, e.tick - state.impactTick]))
      .toEqual(distances.slice(0, -1).map((d, i) => [beasts[i]!.serial, effect.ringMm.findIndex(r => r >= d)]));
    expect(JSON.stringify(beasts.at(-1))).toBe(outside);
  });

  it("never hits a victim outside any block's 5 m impact snapshot and schedules every contact on its own ring", () => {
    const { world, of } = fixture(); const state = fire(world);
    for (let x = -12; x <= 12; x += 3) for (let z = -15; z <= 6; z += 3) victim(world, x * 1000, -1, z);
    const starts = world.beasts.list.map(b => ({ x: b.x, z: b.z }));
    const far = victim(world, 22000, -1, -40), before = JSON.stringify(far);
    const expected = new Map<string, { tick: number; d2: number }>();
    const end = state.blocks.at(-1)!.impactTick + 31;
    for (; world.tick < end; world.tick++) {
      for (const block of state.blocks) if (block.impactTick === world.tick) for (const b of world.beasts.list) {
        const d2 = dist2(b.x, b.z, block.at.x, block.at.z);
        if (d2 <= mmToU(5000) ** 2) expected.set(block.k + ":" + b.serial, { d2, tick: block.impactTick + effect.ringMm.findIndex(r => mmToU(r) ** 2 >= d2) });
      }
      stepFrostLances(world);
      starts.forEach((p, i) => Object.assign(world.beasts.list[i]!, p));
    }
    const hits = of("skill-fx").filter(e => e.stage === "frost-hit");
    expect(hits.length).toBeGreaterThan(0);
    expect(new Set(hits.map(e => e.frost!.block)).size).toBe(5);
    for (const e of hits) {
      const contact = expected.get(e.frost!.block + ":" + e.frost!.beast!.serial);
      expect(contact).toBeDefined(); expect(e.tick).toBe(contact!.tick);
      expect(contact!.d2).toBeLessThanOrEqual(mmToU(5000) ** 2);
    }
    expect(JSON.stringify(far)).toBe(before);
    const damage = world.beasts.list.reduce((sum, b) => sum + 10000 - b.hp, 0);
    expect(damage).toBe(state.dealt);
    expect(damage).toBeLessThanOrEqual(wHpOf(world, effect.castCapW100));
  });

  it("limits each serial to two blocks even when it stands at every impact centre", () => {
    const { world, of } = fixture(); const state = fire(world);
    const b = victim(world, 0);
    for (; world.tick <= state.blocks.at(-1)!.impactTick + 30; world.tick++) {
      const block = state.blocks.find(b => b.impactTick === world.tick);
      if (block) Object.assign(b, block.at);
      stepFrostLances(world);
    }
    expect(state.hitsBySerial[b.serial]).toBe(2);
    expect(of("skill-fx").filter(e => e.stage === "frost-hit").map(e => e.frost!.block)).toEqual([0, 1]);
    expect(10000 - b.hp).toBe(2 * wHpOf(world, effect.w100));
    expect(state.blocks.slice(2).flatMap(b => b.victims)).toEqual([]);
  });

  it("uses remaining cast HP to divide each explosion and shares ONE 60% cluster budget across all five", () => {
    const { world } = fixture(); const state = fire(world);
    const a = victim(world, 0), d = victim(world, 0), b = victim(world, 22000, -1, -40), c = victim(world, 22000, -1, -40);
    Object.assign(a, state.blocks[0]!.at); Object.assign(d, state.blocks[0]!.at);
    advance(world, state.blocks[0]!.impactTick + 1, [stepFrostLances]);
    const remaining = wHpOf(world, effect.castCapW100) - state.dealt;
    Object.assign(a, at(22, -40)); Object.assign(d, at(22, -40));
    Object.assign(b, state.blocks[1]!.at); Object.assign(c, state.blocks[1]!.at);
    advance(world, state.blocks[1]!.impactTick - world.tick + 1, [stepFrostLances]);
    expect(state.blocks[1]!.share).toBe(Math.min(wHpOf(world, effect.w100), Math.floor(remaining / state.blocks[1]!.victims.length)));
    finish(world, state);
    expect(state.dealt).toBeLessThanOrEqual(wHpOf(world, effect.castCapW100));
    const fx = fixture(7, "survival"), s = fire(fx.world);
    const mates = Array.from({ length: 6 }, () => { const b = victim(fx.world, 0, 0); b.hp = b.hpMax = 100; Object.assign(b, s.at); return b; });
    for (; fx.world.tick <= s.blocks.at(-1)!.impactTick + 30; fx.world.tick++) {
      const block = s.blocks.find(b => b.impactTick === fx.world.tick);
      if (block) for (const b of mates) if (b.alive) Object.assign(b, block.at);
      stepFrostLances(fx.world);
    }
    expect(mates.reduce((sum, b) => sum + 100 - b.hp, 0)).toBe(360);
    expect(s.dealt).toBe(360); expect(s.area).toEqual({ clusters: [0], left: [0] });
    expect(s.blocks.slice(1).some(b => b.victims.length > 0)).toBe(true);
  });

  it("clips each block AFTER elemental scaling, keeping the thuy counters", () => {
    expect(scaleHit(fixture().world, 0, 100, null, "slot4", "hoa", undefined, undefined, "thuy")).toBe(130);
    expect(scaleHit(fixture().world, 0, 100, null, "slot4", "tho", undefined, undefined, "thuy")).toBe(80);
    const row = BEASTS["nham-vien"] as { element: Element | null }, old = row.element;
    try {
      row.element = "hoa";
      const { world } = fixture(); const b = victim(world, 0);
      const state = ring(world); finish(world, state);
      expect(10000 - b.hp).toBe(wHpOf(world, effect.w100));
    } finally { row.element = old; }
  });

  it("xa12: holds young victims for 120 ticks, never shortens an existing freeze, and pushes from the block centre", () => {
    const { world, of } = fixture(); const b = victim(world, 3000); b.bornAt = 0;
    const state = ring(world), k = effect.ringMm.findIndex(r => r >= 3000);
    advance(world, state.impactTick + k, [stepFrostLances]);
    expect(holdAllowance(world, b, msToTicks(effect.freezeMs))).toBeLessThan(90);
    const hold = msToTicks(effect.freezeMs);
    expect(hold).toBe(120);
    stepFrostLances(world);
    expect(b.hardUntil).toBe(world.tick + 1 + hold);
    expect(b.slows).toContainEqual({ source: "frost-lance", pct: 30, until: world.tick + hold + 120 });
    expect([b.x, b.z]).toEqual([mmToU(4500), at(0, -20).z]);
    expect(of("skill-fx").find(e => e.stage === "frost-hit")!.frost).toMatchObject({ block: 0, holdTicks: hold });
    const next = fixture(), held = victim(next.world, 0); held.hardUntil = 1000;
    const s = ring(next.world); advance(next.world, s.impactTick + 1, [stepFrostLances]);
    expect(held.hardUntil).toBe(1000);
  });

  it("deals damage without pushing, freezing or slowing bosses and generals", () => {
    const { world, of } = fixture();
    const targets = (["lang-dau-dan", "thiet-boi-lang-vuong"] as const).map(species => {
      const b = addBeast(world, species, { x: 1, z: -20 }); b.hp = b.hpMax = 10000;
      return { b, x: b.x, z: b.z, hard: b.hardUntil };
    });
    const state = ring(world); finish(world, state);
    for (const { b, x, z, hard } of targets) {
      expect(b.hp).toBeLessThan(10000); expect([b.x, b.z, b.hardUntil, b.slows]).toEqual([x, z, hard, []]);
    }
    expect(of("skill-fx").filter(e => e.stage === "frost-hit").map(e => e.frost!.holdTicks)).toEqual([0, 0]);
  });

  it("keeps graded casts at five widened survival falls, rejects invalid aim without mutation, and identifies strikes per block", () => {
    const header = { ...testHeader({ mode: "survival" }), skillMode: "talisman" as const };
    const world = createWorld(THANH_THACH_AI, header.seed, header); world.phase = "wave"; world.phaseEndsAt = -1;
    const sink = new KeepSink(); Object.assign(world, { events: sink }); setTamNhan(world, false);
    const cast = castOf(world, 4, { aim: at(100, 100), gradeDamagePm: 1200, gradeSizePm: 1500, quality: "good" });
    const before = hashWorldHex(world);
    expect(resolveFrostLance(world, cast, FROST_LANCE)).toBe(false); expect(hashWorldHex(world)).toBe(before);
    expect(resolveFrostLance(world, { ...cast, aim: at(0, -10) }, FROST_LANCE)).toBe(true);
    const state = world.skills.frostLances![0]!; expect(state.blocks).toHaveLength(5);
    expect(state.at).toEqual(at(0, -10)); expect(state.radiusMm).toBe(7500); spaced(state);
    const b = victim(world, 0);
    for (; world.tick <= state.blocks.at(-1)!.impactTick + 30; world.tick++) {
      const block = state.blocks.find(b => b.impactTick === world.tick); if (block) Object.assign(b, block.at);
      stepFrostLances(world);
    }
    const keys = Object.keys(world.talismans!.strikeSnapshot).filter(k => k.startsWith("frost:"));
    expect(keys).toEqual(["frost:" + state.id + ":0:" + b.serial, "frost:" + state.id + ":1:" + b.serial]);
    const cap = mulDiv(mulDiv(wHpOf(world, effect.castCapW100), effect.survivalDamagePm, 1000), 1200, 1000);
    expect(state.dealt).toBeLessThanOrEqual(cap);
  });

  it("starts the 12-second cooldown only after finding a valid first point", () => {
    const { world } = fixture(); const before = hashWorldHex(world);
    expect(resolveCast(world, castOf(world, 4))).toBe(false); expect(hashWorldHex(world)).toBe(before);
    const state = fire(world);
    expect(world.skills.seats[0]!.cooldownUntil[4]).toBe(720);
    expect(resolveCast(world, castOf(world, 4, { aim: at(0, -10) }))).toBe(false);
    expect(world.skills.frostLances).toEqual([state]);
  });

  it("keeps integer state throughout a reproducible 600-tick match and scales survival outside SURVIVAL", () => {
    const run = () => {
      const { world } = fixture(); victim(world, 1000); fire(world);
      for (let k = 0; k < 600; k++) { step(world, []); expect(hashedFloats(world, HASH_SKIP, "world")).toEqual([]); }
      return hashWorldHex(world);
    };
    expect(run()).toBe(run());
    const { world } = fixture(7, "survival"); const b = victim(world, 0), state = ring(world);
    finish(world, state);
    expect(10000 - b.hp).toBe(mulDiv(wHpOf(world, effect.w100), effect.survivalDamagePm, 1000));
  });

  it("pins xa85 survival hashes and never adds frostLances on the default heart path", () => {
    expect(matchRulesHash(THANH_THACH_AI, { arena: "open", mode: "survival" })).toBe("d88355c3");
    expect(matchRulesHash(THANH_THACH_AI, { arena: "open", mode: "survival", skillMode: "talisman" })).toBe("0ed3e9ba");
    expect(matchRulesHash(THANH_THACH_AI)).toBe("b3cb2ecb");
    expect(matchRulesHash(THANH_THACH_AI, { mode: "survival" })).toBe("0c7fcd26");
    expect(matchRulesHash(THANH_THACH_AI, { skillMode: "talisman" })).toBe("b3cb2ecb");
    expect(matchRulesHash(THANH_THACH_AI, { mode: "survival", skillMode: "talisman" })).toBe("208fb8c5");
    const { world } = makeWorld(); advance(world, 600, [stepSkills]);
    expect(hashWorldHex(world)).toBe("da0b894d");
    expect(Object.keys(world.skills)).not.toContain("frostLances");
  });
});
