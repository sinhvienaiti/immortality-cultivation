// The slower lotus rain (lab v16s1, owner approved 22/12/2026): a rules variant in the header; older matches keep their ticks.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LOTUS_CASES, LOTUS_PATH, fourEntry, type FourEntry } from "../../scripts/balance/four-skills-golden";
import { matchRulesHash } from "../../src/app/app";
import { FROST_LANCE, LOTUS_RAIN } from "../../src/content/data/frost-lance";
import type { FrostFx, World } from "../../src/content/types";
import { labPlan } from "../../src/lab/ice-meteor-v13";
import { FROST_FINISH_K, stepFrostLances } from "../../src/sim/frost-lance";
import { resolveCast } from "../../src/sim/skills";
import { Rand } from "../../src/view/skills/fxkit";
import { FINISH } from "../../src/view/skills/ice-meteor-v13/meteor";
import { paced } from "../../src/view/skills/ice-meteor-v13/tempo";
import { addBeast, advance, at, castOf, makeWorld, setTamNhan, THANH_THACH_AI } from "./combat-fixture";

const effect = FROST_LANCE.effect;
function fixture(iceRain?: "lotus", seed = 7) {
  const fx = makeWorld({ seed, mode: "survival" });
  fx.world.seats[0]!.loadout = { guard: "ward", tamPhap: "kiem-tam", slot4: "frost-lance" };
  (fx.world as { header: unknown }).header = { ...fx.world.header, ...(iceRain ? { iceRain } : {}) };
  setTamNhan(fx.world, false);
  return fx;
}
type Fx = ReturnType<typeof fixture>;
type Stage<S extends FrostFx["stage"]> = Extract<FrostFx, { stage: S }> & { tick: number };
const stages = <S extends FrostFx["stage"]>(fx: Pick<Fx, "of">, stage: S): Stage<S>[] =>
  fx.of("skill-fx").flatMap(e => e.frost?.stage === stage ? [{ ...e.frost, tick: e.tick } as Stage<S>] : []);
function cast(world: World, pin?: () => void): void {
  expect(resolveCast(world, castOf(world, 4, { aim: at(0, -9), origin: at(0, 0), actionId: 1001, quality: "good" }))).toBe(true);
  while (world.skills.frostLances!.length > 0) { pin?.(); advance(world, 1, [stepFrostLances]); }
}

describe("lotus rain: the approved schedule", () => {
  it("is the approved film's own cast: the lab's third plan of its stream, paced 1.2", () => {
    const rng = new Rand(191); labPlan(rng); labPlan(rng);
    const film = paced(labPlan(rng), 1.2, FINISH), tick = (s: number) => Math.round(s * 60), rain = film.slice(1);
    expect(LOTUS_RAIN.rain.map(r => [r[0], r[1], r[4]])).toEqual(rain.map(s => [tick(s.start), s.flower, s.k]));
    for (const [i, s] of rain.entries()) {
      const [, , col, row] = LOTUS_RAIN.rain[i]!;
      expect(tick(s.hit - s.start)).toBe(LOTUS_RAIN.fallTicks);
      expect(Math.abs(s.x - (col - 2.5) * 3.8)).toBeLessThanOrEqual(.861); // The grid square under the lab's jittered place.
      expect(LOTUS_RAIN.rain.filter(r => r[2] === col && r[3] === row).length).toBeLessThanOrEqual(3);
    }
    expect([tick(film[0]!.start), tick(film[0]!.hit)]).toEqual([LOTUS_RAIN.finishLaunch, LOTUS_RAIN.finishTick]);
  });

  it("first contact at 2.12 s, 7.00 s of rain, 12.35 s in all, the older numbering of the strikes and the same ground under each", () => {
    const hits = LOTUS_RAIN.rain.map(r => r[0] + LOTUS_RAIN.fallTicks);
    expect(LOTUS_RAIN.rain[0]![0]).toBe(effect.releaseTick);
    expect([Math.min(...hits), Math.max(...hits)]).toEqual([127, 489]);
    expect(Math.max(...hits) - effect.releaseTick).toBe(420);
    expect(LOTUS_RAIN).toMatchObject({ fallTicks: 58, finishLaunch: 490, finishCue: 518, finishTick: 564, endTick: 741 });
    expect(LOTUS_RAIN.endTick - LOTUS_RAIN.finishTick).toBe(effect.endTick - effect.finishTick);
    let extra = 6;
    const places = (rows: readonly (readonly [number, number, number])[]) => [...rows].sort((a, b) => a[0] - b[0]);
    const old = effect.rain.map((r, i) => [i % 4 === 0 && i < 20 ? i / 4 : extra++, r[2], r[3]] as [number, number, number]);
    expect(places(LOTUS_RAIN.rain.map(r => [r[4], r[2], r[3]] as [number, number, number]))).toEqual(places(old));
    // Two blows of one moment are never on the same or the next square.
    for (const [i, a] of LOTUS_RAIN.rain.entries()) for (const b of LOTUS_RAIN.rain.slice(i + 1)) if (b[0] - a[0] < 12) expect(Math.hypot((a[2] - b[2]) * 3.8, (a[3] - b[3]) * 6)).toBeGreaterThan(5.9);
  });

  it("falls on those ticks only in a match whose header asks for it", () => {
    for (const [iceRain, first, last, finish, end] of [["lotus", 127, 489, 564, 741], [undefined, 117, 419, 494, 671]] as const) {
      const fx = fixture(iceRain); cast(fx.world);
      const impacts = stages(fx, "frost-impact"), rain = impacts.filter(i => i.k !== FROST_FINISH_K).map(i => i.tick);
      expect(impacts).toHaveLength(41);
      expect([Math.min(...rain), Math.max(...rain), impacts.find(i => i.k === FROST_FINISH_K)!.tick, stages(fx, "frost-end")[0]!.tick]).toEqual([first, last, finish, end]);
      for (const s of stages(fx, "frost-charge")[0]!.strikes) expect(impacts.find(i => i.k === s.k)!.tick).toBe(s.hitTick);
    }
  });

  it("puts every strike of one seed on the older rain's own spot", () => {
    const places = (["lotus", undefined] as const).map(v => { const fx = fixture(v); cast(fx.world); return stages(fx, "frost-charge")[0]!.strikes.map(s => [s.k, s.x, s.z, s.radiusMm]); });
    expect(places[0]).toEqual(places[1]);
  });
});

describe("lotus rain: damage and throws", () => {
  /** Foes that never move: only the schedule could change what they take. */
  const total = (iceRain?: "lotus") => {
    const fx = fixture(iceRain), foes = Array.from({ length: 24 }, (_, i) => { const b = addBeast(fx.world, "nham-vien", { x: (i % 6 - 2.5) * 3.8, z: -3 - 6 * Math.floor(i / 6) }); b.hp = b.hpMax = 1e7; return { b, x: b.x, z: b.z }; });
    cast(fx.world, () => { for (const f of foes) { f.b.x = f.x; f.b.z = f.z; } });
    return { each: foes.map(f => f.b.hpMax - f.b.hp), hits: stages(fx, "frost-hit") };
  };

  it("deals in all exactly what the older rain does: one shared pool, the same blows, the same caps", () => {
    const now = total("lotus"), old = total(), sum = (d: number[]) => d.reduce((a, b) => a + b, 0);
    expect(sum(now.each)).toBe(sum(old.each)); expect(sum(now.each)).toBeGreaterThan(0);
    // Who takes a share of the pool follows the order of the blows; no foe takes more than before.
    expect(Math.max(...now.each)).toBeLessThanOrEqual(Math.max(...old.each));
    expect(now.hits).toHaveLength(old.hits.length);
  });

  it("throws harder by the weight of the blow, the finish as before", () => {
    const pushes = (iceRain?: "lotus") => { const by = new Map<number, number>(); for (const h of total(iceRain).hits) by.set(h.k, Math.max(by.get(h.k) ?? 0, h.pushMm)); return by; };
    const now = pushes("lotus"), old = pushes();
    expect(now.get(FROST_FINISH_K)).toBe(old.get(FROST_FINISH_K));
    LOTUS_RAIN.rain.forEach(([, , , , k], i) => {
      const push = now.get(k); if (!push) return;
      expect(push, "k" + k).toBe(k < 5 ? LOTUS_RAIN.pushLeadMm : LOTUS_RAIN.pushRainMm[i % 4 === 0 ? 2 : i % 4 === 2 ? 1 : 0]);
    });
    expect(old.get(0)).toBe(effect.pushLeadMm);
  });
});

it("has its own rules hash and leaves the older ones alone", () => {
  const plain = matchRulesHash(THANH_THACH_AI, { fourSkills: true }), lotus = matchRulesHash(THANH_THACH_AI, { fourSkills: true, iceRain: "lotus" });
  expect(lotus).not.toBe(plain); expect(matchRulesHash(THANH_THACH_AI, { fourSkills: true, iceRain: undefined })).toBe(plain);
});

it("replays its locked match: the first 3600 ticks", () => {
  const want = (JSON.parse(readFileSync(LOTUS_PATH, "utf8")) as { cases: { run: FourEntry }[] }).cases[0]!.run, now = fourEntry(LOTUS_CASES[0]!, 3600);
  expect(want.header.iceRain).toBe("lotus"); expect(now.header).toEqual(want.header);
  expect(now.checkpoints).toHaveLength(6); expect(now.checkpoints).toEqual(want.checkpoints.filter((p) => p.tick <= 3600));
}, 60_000);
