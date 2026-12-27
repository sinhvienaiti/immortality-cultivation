// The skills whose blows are written down (content/data/forge.ts): the films' ticks, caps, throws, one replay, no floats in the state.
import { describe, expect, it } from "vitest";
import { whaleBlows, filmSeed } from "../../src/content/data/sky-whale-clock";
import { EMBER, THUNDER, TIDE, VENOM, STONE, WHALE, BLADEFALL, FULLMOON, SKYCLEAVE, STARFALL, SWORDFLOCK } from "../../src/content/data/forge";
import { DEFAULT_SKILLS, skillById, visibleSkills } from "../../src/content/data/skill-registry";
import type { BeastState, ForgeFx, SkillId, SkillSet, SlotId, World } from "../../src/content/types";
import { hashedFloats, hashWorldHex, HASH_SKIP } from "../../src/sim/hash";
import { resolveCast, stepSkills } from "../../src/sim/skills";
import { addBeast, advance, at, castOf, makeWorld, type KeepSink, type TestOptions } from "./combat-fixture";

const DRAGONS = [EMBER, THUNDER, TIDE, VENOM, STONE];
const DEFS = [BLADEFALL, SWORDFLOCK, SKYCLEAVE, STARFALL, ...DRAGONS, WHALE];
const setFor = (id: SkillId): SkillSet => [id, ...DEFAULT_SKILLS.filter((one) => one !== id)].slice(0, 4) as unknown as SkillSet;
const slotFor = 2 as SlotId;
const tough = (beast: BeastState): BeastState => { beast.hp = beast.hpMax = 1_000_000; return beast; };
function play(id: SkillId, options: TestOptions = {}): { world: World; sink: KeepSink; start: number; forge: () => { tick: number; fx: ForgeFx }[] } {
  const { world, sink } = makeWorld({ mode: "survival", skills: setFor(id), ...options });
  world.heroes![0]!.x = 0; world.heroes![0]!.z = 0; world.seats[0]!.chanNguyenPm = 100_000;
  for (let i = 0; i < 40; i += 1) tough(addBeast(world, "nham-vien", { x: (i % 8) * 2.2 - 7.7, z: -4 - 2.4 * Math.floor(i / 8) }));
  const start = world.tick;
  expect(resolveCast(world, castOf(world, slotFor, { aim: at(0, -12) }))).toBe(true);
  return { world, sink, start, forge: () => sink.all.flatMap((e) => (e.type === "skill-fx" && e.forge ? [{ tick: e.tick - start, fx: e.forge }] : [])) };
}
const dealt = (sink: KeepSink, id: SkillId): number =>
  sink.all.reduce((sum, e) => sum + (e.type === "hit" && e.skill === id ? e.amount : 0), 0);

describe.each(DEFS.map((def) => [def.id as SkillId, def] as const))("%s", (id, def) => {
  const { effect } = def;
  it("lands every blow on the film's tick, in order, and ends", () => {
    const { world, forge } = play(id);
    advance(world, effect.endTick + 1, [stepSkills]);
    const strikes = forge().filter((row) => row.fx.stage === "forge-strike");
    const expected = id === "phi-kinh" ? whaleBlows(filmSeed(forge()[0]!.fx.castId)) : effect.strikes;
    expect(strikes.map((row) => row.tick)).toEqual(expected.map((blow) => blow.tick));
    expect(forge()[0]!.fx.stage).toBe("forge-cast");
    expect(forge().at(-1)).toMatchObject({ tick: effect.endTick, fx: { stage: "forge-end" } });
    expect(world.skills.forge).toEqual([]);
  });
  it("strikes within its range, straight at the aim", () => {
    const { forge } = play(id), fx = forge()[0]!.fx;
    if (fx.stage !== "forge-cast") throw new Error("no cast");
    const reach = Math.hypot(fx.toX - fx.x, fx.toZ - fx.z);
    expect(reach).toBeGreaterThanOrEqual(effect.minMm - 5); expect(reach).toBeLessThanOrEqual(effect.maxMm + 5);
    expect(fx.toX).toBeCloseTo(0, -1); expect(fx.toZ).toBeLessThan(0);
  });
  it("hurts, and never more than its caps", () => {
    const { world, sink } = play(id);
    advance(world, effect.endTick + 1, [stepSkills]);
    const sum = dealt(sink, id), cap = effect.strikes.reduce((all, blow) => all + blow.capW100, 0);
    const hp = (w100: number): number => (w100 * 90 * world.gPm * effect.survivalDamagePm) / 100_000_000;
    expect(sum).toBeGreaterThan(0);
    // Quality and cards come on top of the caps; the rounding gives a beast at most one HP a blow.
    expect(sum).toBeLessThanOrEqual(hp(cap) * 1.6 + 40 * effect.strikes.length);
  });
  it("plays the same twice and keeps whole numbers only", () => {
    const run = (): string => { const { world } = play(id); advance(world, 300, [stepSkills]); expect(hashedFloats(world.skills, HASH_SKIP)).toEqual([]); return hashWorldHex(world); };
    expect(run()).toBe(run());
  });
  it("ends its last blow before the picture does", () => { expect(effect.strikes.at(-1)!.tick).toBeLessThan(effect.endTick); expect(effect.releaseTick).toBeLessThan(effect.strikes[0]!.tick); });
});

it("Full Moon Barrage is w1 with the sixth sweep .75 s later", () => {
  const { world, sink, start } = play("nguyet-nhan-man-nguyet");
  advance(world, 460, [stepSkills]);
  const launches = sink.all.flatMap((e) => (e.type === "skill-fx" && e.stage === "crescent-launch" ? [[e.tick - start, e.skill]] : []));
  expect(launches).toEqual([51, 102, 153, 204, 255, 351].map((tick) => [tick, "nguyet-nhan-man-nguyet"]));
  expect(FULLMOON.id).toBe("nguyet-nhan-man-nguyet");
  expect(dealt(sink, "nguyet-nhan-man-nguyet")).toBeGreaterThan(0);
});

it("puts all of them in the picker", () => {
  const ids = visibleSkills().map((entry) => entry.id);
  for (const def of [...DEFS, FULLMOON]) { expect(ids).toContain(def.id); expect(skillById(def.id as SkillId).def).toBe(def); }
});

describe("Mirror Selves", () => {
  const four: SkillSet = ["phan-than", "ngu-kiem-giang", "nguyet-nhan-man-nguyet", "van-kiem"];
  const open = () => { const made = play("phan-than", { skills: four }); return made; };
  const again = (world: World, slot: number) => resolveCast(world, castOf(world, slot as SlotId, { aim: at(0, -12) }));
  const casts = (sink: KeepSink) => sink.all.flatMap((e) => (e.type === "skill-fx" && e.forge?.stage === "forge-cast" ? [{ tick: e.tick, echo: e.forge.echo, x: e.forge.x, z: e.forge.z }] : []));
  it("answers a cast three times, near before far, each from its own ground", () => {
    const { world, sink } = open();
    advance(world, 120, [stepSkills]);
    const start = world.tick; again(world, 3); advance(world, 30, [stepSkills]);
    expect(casts(sink).map((row) => [row.tick - start, row.echo])).toEqual([[0, undefined], [7, 0], [13, 1], [19, 2]]);
    expect(casts(sink).slice(1).map((row) => [row.x, row.z])).toEqual([[-11500, -1200], [11500, -1200], [0, -7000]]);
  });
  it("does not answer before they stand nor after they have gone, and never answers an answer", () => {
    const { world, sink } = open();
    again(world, 3); advance(world, 60, [stepSkills]);
    expect(casts(sink)).toHaveLength(1);
    advance(world, 800, [stepSkills]);
    expect(sink.all.some((e) => e.type === "skill-fx" && e.mirror?.stage === "mirror-close")).toBe(true);
    again(world, 3); advance(world, 60, [stepSkills]);
    expect(casts(sink)).toHaveLength(2);
  });
  it("deals half a cast's damage with each self and starts no cooldown of its own", () => {
    const sum = (selves: boolean): number => {
      const { world, sink } = open();
      // One tough foe that no blow can kill or throw, inside every blast: only the caps speak.
      if (selves) advance(world, 120, [stepSkills]); else advance(world, 900, [stepSkills]);
      const from = sink.all.length, until = world.skills.seats[0]!.cooldownUntil[3]!;
      again(world, 3); const cooling = world.skills.seats[0]!.cooldownUntil[3]!; advance(world, 420, [stepSkills]);
      expect(world.skills.seats[0]!.cooldownUntil[3]).toBe(cooling); expect(cooling).toBeGreaterThan(until);
      return sink.all.slice(from).reduce((all, e) => all + (e.type === "hit" && e.skill === "ngu-kiem-giang" ? e.amount : 0), 0);
    };
    const alone = sum(false), together = sum(true);
    expect(together).toBeGreaterThan(alone * 1.4); expect(together).toBeLessThan(alone * 2.8);
  });
  it("sends the crescents from the selves too", () => {
    const { world, sink } = open();
    advance(world, 120, [stepSkills]); again(world, 4); advance(world, 420, [stepSkills]);
    const launches = sink.all.filter((e) => e.type === "skill-fx" && e.stage === "crescent-launch");
    expect(launches).toHaveLength(24);
  });
  it("swings the word's own swords from each self for half the word, and never holds the hero's next word back", () => {
    const { world, sink } = open();
    advance(world, 120, [stepSkills]); again(world, 1);
    const bands = world.skills.seats[0]!.bands; advance(world, 26, [stepSkills]);
    const leaves = sink.all.flatMap((e) => (e.type === "skill-fx" && e.stage === "volley" ? [e] : []));
    expect(bands).toBe(1);
    expect([undefined, 0, 1, 2].map((self) => leaves.filter((e) => e.self === self).length)).toEqual([5, 5, 5, 5]);
    expect(leaves.filter((e) => e.self === 0).every((e) => e.x < -11)).toBe(true);
    advance(world, 40, [stepSkills]);
    expect(world.skills.seats[0]!.bands).toBe(0);
  });
});

it("locks the five films to the approved turns, dive and end", () => {
  for (const { effect } of DRAGONS) {
    expect(effect.releaseTick).toBe(110);
    expect(effect.strikes.map(b => [b.tick, b.radiusMm])).toEqual([[242, 8200], [332, 8200], [422, 8200], [512, 8200], [554, 14000]]);
    expect(effect.endTick).toBe(908);
  }
});

it("Sky Whale's calves shove at the two film positions and deal no damage", () => {
  const { world, forge, sink } = play("phi-kinh");
  const { castId } = forge()[0]!.fx;
  const blows = whaleBlows(filmSeed(castId));
  expect(WHALE.effect.endTick).toBe(852);
  advance(world, 457, [stepSkills]);
  const hp = dealt(sink, "phi-kinh");
  expect(hp).toBeGreaterThan(0);
  const calves = blows.slice(1).map(({x,z}) => tough(addBeast(world, "nham-vien", { x: x + .4, z })));
  const before = calves.map(b => b.x);
  advance(world, 50, [stepSkills]);
  expect(dealt(sink, "phi-kinh")).toBe(hp);
  calves.forEach((b,i) => expect(b.x).toBeGreaterThan(before[i]!));
  expect(forge().flatMap(({tick,fx}) => fx.stage === "forge-strike" ? [[tick,fx.x,fx.z]] : []))
    .toEqual(blows.map(({tick,x,z}) => [tick, Math.round(x * 1000) || 0, Math.round(z * 1000)]));
});

it.each(["loi-long", "thuy-long", "doc-long"] as const)("%s applies its short control on the dive", id => {
  const { world, start } = play(id);
  advance(world, 555, [stepSkills]);
  const beasts = world.beasts.list;
  if (id === "loi-long") expect(beasts.some(b => b.hardUntil === start + 554 + 19)).toBe(true);
  else expect(beasts.some(b => b.slows.some(s => s.source === id && s.pct === (id === "doc-long" ? 12 : 22)))).toBe(true);
});
