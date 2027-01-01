import { describe, expect, it } from "vitest";
import { kiemSkill } from "../../src/content/data/school-kiem";
import { SURVIVAL } from "../../src/content/rules";
import type { BeastState, Grade, MatchMode, SpeciesId, World } from "../../src/content/types";
import { wHpOf } from "../../src/sim/combat";
import { cancelCrescents, crescentReach, crescentSagU, type CrescentCast } from "../../src/sim/crescent-barrage";
import { mulDiv } from "../../src/sim/fixed";
import { HASH_SKIP, hashWorldHex, hashedFloats } from "../../src/sim/hash";
import { resolveCast, stepSkills } from "../../src/sim/skills";
import { step } from "../../src/sim/world";
import { addBeast, advance, at, castOf, makeWorld, setTamNhan } from "./combat-fixture";

const ID = "nguyet-nhan-lien-hoan";
const effect = (() => {
  const e = kiemSkill(4, "ward", ID).effect;
  if (e.kind !== "crescent-barrage") throw new Error("effect");
  return e;
})();
const LAUNCH = [51, 102, 153, 204, 255, 306];
const ANGLES = [-8, 6, -4, 8, -6, 0];
const M = 60_000;

// The lab's own formulas (crescent-barrage-v7.ts, cv=w1), in metres and seconds.
const sat = (x: number) => Math.max(0, Math.min(1, x));
const travel = (s: number) => 24 * s + 1.3 * (1 - (1 - sat(s / 0.2)) ** 4);
const finalRun = (s: number) => 36 * s + 1.68 * (1 - (1 - sat(s / 0.24)) ** 4);
const widthAt = (s: number, giant: boolean) => giant ? 41.6 - 35.8 * (1 - sat(finalRun(s) / 20)) ** 2 : 25 * (0.1 + 0.9 * (1 - (1 - sat(travel(s) / 15)) ** 3));
const sag = (x: number) => (0.368 * (1 - Math.sqrt(Math.max(0, 1 - 0.932 * x * x)))) / 0.739;
const edgeAt = (s: number, giant: boolean, x: number, size = 1) => size * (0.5 + (giant ? finalRun(s) : travel(s)) - widthAt(s, giant) * sag(2 * x / size / widthAt(s, giant)));
/** The first tick of the flight at which the drawn edge has passed (along, x), in metres. */
function passTick(giant: boolean, along: number, x: number, size = 1): number {
  for (let t = 0; t <= (giant ? 85 : 71); t += 1) if (2 * Math.abs(x) <= size * widthAt(t / 60, giant) && edgeAt(t / 60, giant, x, size) >= along) return t;
  return -1;
}

function setup(mode: MatchMode = "survival", seats = 1) {
  const fx = makeWorld({ mode, seats });
  for (const seat of fx.world.seats) seat.loadout = { guard: "ward", tamPhap: "kiem-tam", slot4: ID };
  for (const hero of fx.world.heroes ?? []) { hero.x = 0; hero.z = 0; }
  setTamNhan(fx.world, false);
  return { ...fx, fxOf: (stage: string) => fx.of("skill-fx").filter((e) => e.stage === stage) };
}
function fire(world: World, quality: Grade = "good", seat = 0): CrescentCast {
  expect(resolveCast(world, castOf(world, 4, { seat, aim: at(0, -10), actionId: 530, quality }))).toBe(true);
  return world.skills.crescents!.at(-1)!;
}
/** Keeps one sweep of the cast. */
function only(state: CrescentCast, index: number): void {
  state.blades.splice(0, state.blades.length, state.blades[index]!);
}
function tough(world: World, x: number, z: number, hp = 1e8, species: SpeciesId = "lang-dau-dan"): BeastState {
  const beast = addBeast(world, species, { x, z });
  beast.hp = beast.hpMax = hp;
  return beast;
}
/** A beast at (along, side) metres in sweep `index`'s own axes, from a hero at the centre aiming at −Z. */
function inSweep(world: World, index: number, along: number, side: number): BeastState {
  const a = ANGLES[index]! * Math.PI / 180;
  return tough(world, along * Math.sin(a) + side * Math.cos(a), -along * Math.cos(a) + side * Math.sin(a));
}
const capHp = (world: World, w100: number) => mulDiv(wHpOf(world, w100), world.survival ? SURVIVAL.skillDamagePm.crescent : 1000, 1000);

describe("Crescent Barrage w1", () => {
  it("keeps its integer curve within 5 cm of the lab's formulas at every flight tick", () => {
    let worst = 0;
    for (const giant of [false, true]) for (let t = 0; t <= (giant ? 85 : 71); t += 1) {
      const { apexU, widthU } = crescentReach(effect, giant, 1000, t);
      expect(Number.isSafeInteger(apexU) && Number.isSafeInteger(widthU)).toBe(true);
      worst = Math.max(worst, Math.abs(widthU / M - widthAt(t / 60, giant)));
      for (let k = -50; k <= 50; k += 1) {
        const x = k / 50.5 * widthAt(t / 60, giant) / 2;
        worst = Math.max(worst, Math.abs((apexU - crescentSagU(widthU, Math.round(x * M))) / M - edgeAt(t / 60, giant, x)));
      }
    }
    expect(worst).toBeLessThan(0.05);
  });

  it("launches six sweeps on the lab's beats and headings, each ending after its own flight", () => {
    const { world, fxOf } = setup();
    const state = fire(world);
    expect(fxOf("crescent-charge")[0]).toMatchObject({ count: 6, crescent: { castId: state.id, shot: -1, launchTick: 51, widthMm: 25_000, sizePm: 1000, dirX1e6: 0, dirZ1e6: -1_000_000 } });
    advance(world, 400, [stepSkills]);
    const launched = fxOf("crescent-launch");
    expect(launched.map((e) => e.tick)).toEqual(LAUNCH);
    expect(launched.map((e) => e.crescent!.launchTick)).toEqual(LAUNCH);
    expect(launched.map((e) => [e.crescent!.shot, e.crescent!.wave, e.crescent!.angleMdeg / 1000])).toEqual(ANGLES.map((a, i) => [i, i, a]));
    expect(launched.map((e) => e.crescent!.widthMm)).toEqual([25_000, 25_000, 25_000, 25_000, 25_000, 41_600]);
    launched.forEach((e, i) => {
      expect(e.crescent!.dirX1e6 / 1e6).toBeCloseTo(Math.sin(ANGLES[i]! * Math.PI / 180), 5);
      expect(e.crescent!.dirZ1e6 / 1e6).toBeCloseTo(-Math.cos(ANGLES[i]! * Math.PI / 180), 5);
    });
    expect(fxOf("crescent-end").map((e) => e.tick)).toEqual(LAUNCH.map((t, i) => t + (i === 5 ? 85 : 71)));
    expect(fxOf("crescent-end").some((e) => e.crescent!.cancelled)).toBe(false);
    expect(world.skills.crescents).toEqual([]);
  });

  it.each([["survival", 1], ["heart", 0.667]] as const)("hits at the tick the drawn edge passes, at the middle and at both horns (%s)", (mode, size) => {
    for (const index of [0, 3, 5]) {
      const giant = index === 5;
      const { world, fxOf } = setup(mode);
      const spots = (giant ? [[4, 0], [20, 0], [40, 0.5], [8, 18], [8, -18], [25, 20.4], [25, -20.4]] : [[3, 0], [14, 0], [27, 0.5], [4, 10], [4, -10], [12, 12.2], [12, -12.2]])
        .map(([along, side]) => [along! * size, side! * size] as const);
      // The cluster's cap does not matter here: one sweep, no swarm.
      const beasts = spots.map(([along, side]) => inSweep(world, index, along, side));
      const state = fire(world);
      expect(state.sizePm).toBe(mode === "survival" ? 1000 : 667);
      only(state, index);
      advance(world, 400, [stepSkills]);
      const ticks = beasts.map((b) => fxOf("crescent-hit").filter((e) => e.crescent!.beast!.serial === b.serial).map((e) => e.tick - LAUNCH[index]!));
      expect(ticks).toEqual(spots.map(([along, side]) => [passTick(giant, along, side, size)]));
      expect(ticks.flat().every((t) => t >= 0)).toBe(true);
    }
  });

  it("reaches nobody behind the hero or outside the horns", () => {
    const { world, of } = setup();
    for (const [x, z] of [[0, 1], [3, 3], [-12, 4], [22, -20], [-22, -20]] as const) tough(world, x, z);
    fire(world);
    advance(world, 400, [stepSkills]);
    expect(of("hit")).toEqual([]);
  });

  it("hits each beast once a sweep, with no pierce limit, in order of distance then serial", () => {
    const { world, fxOf } = setup();
    for (let i = 0; i < 40; i += 1) tough(world, (i % 8) - 3.5, -4 - Math.floor(i / 8) * 2);
    fire(world);
    advance(world, 400, [stepSkills]);
    const hits = fxOf("crescent-hit");
    for (let shot = 0; shot < 6; shot += 1) {
      const serials = hits.filter((e) => e.crescent!.shot === shot).map((e) => e.crescent!.beast!.serial);
      expect(new Set(serials).size).toBe(40);
      expect(serials).toHaveLength(40);
    }
    // Two beasts on one spot fall in serial order.
    const twin = setup();
    const pair = [tough(twin.world, 0, -5), tough(twin.world, 0, -5)].map((b) => b.serial);
    only(fire(twin.world), 5);
    advance(twin.world, 400, [stepSkills]);
    expect(twin.fxOf("crescent-hit").map((e) => e.crescent!.beast!.serial)).toEqual(pair);
  });

  it("launches every sweep from where the hero stands at that tick, on the heading of the cast", () => {
    const { world, fxOf } = setup();
    const hero = world.heroes![0]!;
    const side = tough(world, 6 + 20.2, -25); // only the giant, thrown from x = 6.12, can reach it
    fire(world);
    advance(world, 400, [stepSkills, (w) => { hero.x = w.tick * 1200; }]);
    const launched = fxOf("crescent-launch");
    expect(launched.map((e) => Math.round(e.x * M))).toEqual(LAUNCH.map((t) => (t - 1) * 1200));
    expect(launched.at(-1)!.crescent).toMatchObject({ dirX1e6: 0, dirZ1e6: -1_000_000 });
    const hits = fxOf("crescent-hit").filter((e) => e.crescent!.beast!.serial === side.serial);
    expect(hits.map((e) => e.crescent!.shot)).toEqual([5]);
    // The launch point stays put while the hero walks on.
    expect(hits[0]!.x).toBe(launched.at(-1)!.x);
  });

  it("keeps heart mode's launch point at the cast's origin", () => {
    const { world, fxOf } = setup("heart");
    expect(resolveCast(world, castOf(world, 4, { origin: at(1, 2), aim: at(1, -8), actionId: 530 }))).toBe(true);
    advance(world, 400, [stepSkills]);
    expect(fxOf("crescent-launch").every((e) => e.x === 1 && e.z === 2)).toBe(true);
  });

  it.each(["heart", "survival"] as const)("spends the cast cap in the six cumulative shares and never more (%s)", (mode) => {
    const { world, fxOf, of } = setup(mode);
    const scale = mode === "heart" ? 0.667 : 1;
    for (let i = 0; i < 60; i += 1) tough(world, ((i % 10) - 4.5) * scale, (-4 - Math.floor(i / 10)) * scale);
    fire(world, "flash");
    advance(world, 400, [stepSkills]);
    const cap = capHp(world, effect.castCapW100);
    const shot = new Map<number, number>();
    const hits = of("hit"), marks = fxOf("crescent-hit");
    expect(marks).toHaveLength(hits.length);
    hits.forEach((h, i) => shot.set(marks[i]!.crescent!.shot, (shot.get(marks[i]!.crescent!.shot) ?? 0) + h.amount));
    let total = 0;
    for (let i = 0; i < 6; i += 1) {
      total += shot.get(i) ?? 0;
      expect(total).toBe(mulDiv(cap, effect.budgetPm[i]!, 1000));
    }
    expect(total).toBe(cap);
    expect(of("hit").every((h) => h.amount > 0 && h.damageType === "typed" && h.source === "slot4")).toBe(true);
  });

  it("splits a sweep's share over those it will meet, and counts an overlapping sweep's unspent part", () => {
    const { world } = setup();
    for (let i = 0; i < 12; i += 1) tough(world, i - 5.5, -24); // met near the end of each flight, after the next launch
    const state = fire(world);
    const cap = capHp(world, effect.castCapW100);
    advance(world, 103, [stepSkills]);
    const [first, second] = state.blades;
    expect(state.dealt).toBe(0);
    expect(first!.pool).toBe(mulDiv(cap, 125, 1000));
    expect(first!.share * 12 + first!.extra).toBe(first!.pool);
    expect(second!.pool).toBe(mulDiv(cap, 250, 1000) - first!.pool);
  });

  it("stops at the beast cap and gives a boss its own smaller one", () => {
    for (const boss of [false, true]) {
      const { world, of } = setup();
      const beast = tough(world, 0, -8, 1e8, boss ? "thiet-boi-lang-vuong" : "lang-dau-dan");
      expect(beast.boss).toBe(boss);
      fire(world, "flash");
      advance(world, 400, [stepSkills]);
      expect(beast.hpMax - beast.hp).toBe(capHp(world, boss ? effect.bossCapW100 : effect.beastCapW100));
      expect(of("hit").every((h) => h.amount > 0)).toBe(true);
    }
  });

  it("deals a boss the same at every range it can be aimed at", () => {
    const dealt = [4, 6, 10, 14].map((distance) => {
      const { world } = setup();
      const boss = tough(world, 0, -distance, 1e8, "thiet-boi-lang-vuong");
      fire(world);
      advance(world, 400, [stepSkills]);
      expect(boss.z).toBe(-distance * M);
      return boss.hpMax - boss.hp;
    });
    expect(new Set(dealt).size).toBe(1);
  });

  it("gives a late comer what the sweep has left, and nothing once it is spent", () => {
    for (const spent of [false, true]) {
      const { world, fxOf } = setup();
      const state = fire(world);
      only(state, 0);
      if (!spent) tough(world, 0, -20); // alone at launch, capped by its own base damage: some budget stays
      else for (let i = 0; i < 40; i += 1) tough(world, i / 10 - 2, -5);
      advance(world, 70, [stepSkills]);
      const late = tough(world, 1, -22);
      advance(world, 100, [stepSkills]);
      expect(fxOf("crescent-hit").some((e) => e.crescent!.beast!.serial === late.serial)).toBe(!spent);
    }
  });

  it("uses one 60 % swarm-cluster budget for the whole cast", () => {
    const { world, of } = setup();
    for (let i = 0; i < 7; i += 1) {
      const beast = tough(world, i * 0.2, -5, 100);
      beast.cluster = 530;
    }
    fire(world);
    advance(world, 400, [stepSkills]);
    const total = of("hit").reduce((sum, h) => sum + h.amount, 0);
    expect(total).toBe(420);
  });

  it("marks the killing hit and keeps quiet about hits that deal nothing", () => {
    const { world, fxOf, of } = setup();
    const weak = tough(world, 0, -6, 10);
    fire(world);
    advance(world, 400, [stepSkills]);
    expect(fxOf("crescent-hit").map((e) => [e.crescent!.beast!.serial, e.crescent!.killed])).toEqual([[weak.serial, true]]);
    expect(of("hit")).toHaveLength(1);
  });

  it("catches a beast that walks through the edge between two ticks", () => {
    const { world, fxOf } = setup();
    only(fire(world), 0);
    const runners = Array.from({ length: 12 }, (_, i) => inSweep(world, 0, 10 + i * 0.1, 0));
    advance(world, 200, [(w) => { for (const b of runners) if (w.tick > 51) b.z += 12_000; }, stepSkills]); // 12 m/s at the hero
    expect(fxOf("crescent-hit")).toHaveLength(12);
  });

  it("pushes along the giant's heading in survival only, never a boss", () => {
    for (const mode of ["survival", "heart"] as const) {
      const { world, fxOf } = setup(mode);
      const pack = [tough(world, 5, -6), tough(world, -5, -6)];
      const boss = tough(world, 0, -9, 1e8, "thiet-boi-lang-vuong");
      const before = pack.map((b) => [b.x, b.z]);
      fire(world);
      advance(world, 306, [stepSkills]);
      expect(pack.map((b) => [b.x, b.z])).toEqual(before);
      advance(world, 90, [stepSkills]);
      expect(pack.map((b) => [b.x, b.z])).toEqual(before.map(([x, z]) => [x, z! - (mode === "survival" ? effect.pushMm * 60 : 0)]));
      expect([boss.x, boss.z]).toEqual([0, -9 * M]);
      for (const b of pack) expect(fxOf("crescent-hit").filter((e) => e.crescent!.shot === 5 && e.crescent!.beast!.serial === b.serial)).toHaveLength(1);
    }
  });

  it("drops the sweeps a fallen seat has not launched, at once and once each, while one in flight goes on", () => {
    const { world, fxOf } = setup("survival", 2);
    const beast = tough(world, 0, -24);
    fire(world);
    fire(world, "good", 1);
    advance(world, 110, [stepSkills]);
    world.seats[0]!.downUntil = 1000;
    advance(world, 300, [stepSkills]);
    const mine = (stage: string) => fxOf(stage).filter((e) => e.seat === 0);
    expect(mine("crescent-launch").map((e) => e.crescent!.shot)).toEqual([0, 1]);
    expect(mine("crescent-end").filter((e) => e.crescent!.cancelled).map((e) => [e.tick, e.crescent!.shot]).sort()).toEqual([2, 3, 4, 5].map((shot) => [110, shot]));
    expect(mine("crescent-end").filter((e) => !e.crescent!.cancelled).map((e) => e.tick)).toEqual([122, 173]);
    expect(mine("crescent-hit").map((e) => e.crescent!.shot)).toEqual([0, 1]);
    expect(beast.alive).toBe(true);
    // The other seat's cast is untouched.
    expect(fxOf("crescent-launch").filter((e) => e.seat === 1)).toHaveLength(6);
  });

  it("tells the view once when the match is won in the middle of a cast, and stays silent without one", () => {
    for (const casting of [true, false]) {
      const { world, fxOf } = setup();
      if (casting) fire(world);
      for (let i = 0; i < 60; i += 1) step(world);
      expect(world.phase).toBe("wave");
      // The boss phase with nothing left alive or waiting: this step's cleanup wins the match.
      Object.assign(world.waves, { index: world.waves.total, endedThrough: world.waves.total, bossStarted: true });
      world.phase = "boss";
      for (let i = 0; i < 300; i += 1) step(world);
      expect(world.phase).toBe("victory");
      const cancelled = fxOf("crescent-end").filter((e) => e.crescent!.cancelled);
      expect(cancelled.map((e) => [e.tick, e.crescent!.shot]).sort()).toEqual(casting ? [1, 2, 3, 4, 5].map((shot) => [60, shot]) : []);
      expect(fxOf("crescent-launch")).toHaveLength(casting ? 1 : 0);
      expect(world.skills.crescents === undefined).toBe(!casting);
      if (casting) expect(world.skills.crescents![0]!.blades).toHaveLength(1);
      cancelCrescents(world);
      expect(fxOf("crescent-end").filter((e) => e.crescent!.cancelled)).toHaveLength(cancelled.length);
    }
  });

  it("drops the empty barrage on victory before launch (xg75, Hunt seed 2857092226)", () => {
    const { world, of } = makeWorld({ mode: "survival", seed: 2857092226, preset: "learn" });
    world.seats[0]!.loadout = { guard: "ward", tamPhap: "kiem-tam", slot4: ID };
    fire(world);
    Object.assign(world.waves, { index: world.waves.total, endedThrough: world.waves.total, bossStarted: true });
    world.phase = "boss";
    step(world);
    expect(world.phase).toBe("victory");
    expect(of("skill-fx").filter(e => e.crescent?.cancelled)).toHaveLength(6);
    expect(world.skills.crescents).toEqual([]);
  });

  it("drops them in the same tick as a lone survivor's defeat", () => {
    const { world, fxOf } = setup();
    fire(world);
    for (let i = 0; i < 60; i += 1) step(world);
    step(world, [{ type: "down", seat: 0 } as never]);
    for (let i = 0; i < 300; i += 1) step(world);
    expect(world.phase).toBe("defeat");
    expect(fxOf("crescent-end").filter((e) => e.crescent!.cancelled).map((e) => e.tick)).toEqual([60, 60, 60, 60, 60]);
    expect(fxOf("crescent-launch")).toHaveLength(1);
  });

  it("replays to the same hash and events with whole numbers only, at every tick", () => {
    const run = () => {
      const { world, sink } = setup();
      for (let i = 0; i < 50; i += 1) tough(world, (i * 37 % 41) / 2 - 10, -(i * 53 % 47) / 2 - 1, 4000 + i * 97);
      expect(resolveCast(world, castOf(world, 4, { aim: at(3.3, -7.7), actionId: 530, quality: "good" }))).toBe(true);
      const hashes: string[] = [];
      for (let i = 0; i < 400; i += 1) {
        advance(world, 1, [stepSkills]);
        hashes.push(hashWorldHex(world));
        if (i % 10 === 0) expect(hashedFloats(world, HASH_SKIP, "world")).toEqual([]);
      }
      return { hashes, events: sink.all };
    };
    const first = run();
    expect(run()).toEqual(first);
    expect(first.events.filter((e) => e.type === "hit").length).toBeGreaterThan(50);
  });

  it("blocks a second cast for exactly 11 seconds", () => {
    const { world } = setup("heart"); fire(world);
    expect(world.skills.seats[0]!.cooldownUntil[4]).toBe(660);
    world.tick = 659;
    const before = hashWorldHex(world);
    expect(resolveCast(world, castOf(world, 4, { aim: at(0, -18) }))).toBe(false);
    expect(hashWorldHex(world)).toBe(before);
    world.tick = 660;
    expect(resolveCast(world, castOf(world, 4, { aim: at(0, -18) }))).toBe(true);
  });

  it("retains Swordfall Formation as the default with the r7 zone timing and damage", () => {
    const { world, of } = makeWorld();
    expect(world.seats[0]!.loadout.slot4).toBeUndefined();
    expect(kiemSkill(4).id).toBe("lac-kiem-tran");
    const beast = addBeast(world, "nham-vien");
    expect(resolveCast(world, castOf(world, 4, { aim: at(0, -6) }))).toBe(true);
    advance(world, 97, [stepSkills]);
    expect(world.skills.crescents).toBeUndefined();
    expect(of("skill-fx").find(e => e.stage === "zone-open")?.tick).toBe(0);
    expect(world.skills.zones).toHaveLength(1);
    expect(beast.hp).toBeLessThan(beast.hpMax);
    expect(world.skills.seats[0]!.cooldownUntil[4]).toBe(720);
  });
});
