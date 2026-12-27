// Myriad Swords in the sim: the film's ticks, aim, caps that follow quality and cards, throws, refusals, bots.
import { describe, expect, it } from "vitest";
import { bringsNew, setName, slotRole, ultimateTarget, wardSlot } from "../../scripts/balance/bot-skills";
import { runSurvival } from "../../scripts/balance/survival-bot";
import { evaluate, key, matrix } from "../../scripts/balance/survival-gates";
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry";
import { VAN_KIEM } from "../../src/content/data/van-kiem";
import { GRADE } from "../../src/content/rules";
import type { BeastState, Grade, SimEvent, SkillSet, VanFx, World } from "../../src/content/types";
import { hashedFloats, hashWorldHex, HASH_SKIP } from "../../src/sim/hash";
import { mToU } from "../../src/sim/fixed";
import { stepSkills } from "../../src/sim/skills";
import { VAN_GREAT_K } from "../../src/sim/van-kiem";
import { applyCommand, step } from "../../src/sim/world";
import { addBeast, addCluster, advance, at, castOf, makeWorld, type KeepSink, type TestOptions } from "./combat-fixture";

const E = VAN_KIEM.effect;
const FULL = 100_000;
/** W in whole HP at gPm 1000; survival scales the whole cast, caps included (locked at ×2 on 22/12/2026). */
const hpOf = (world: World, w100: number): number => (w100 * 90 * world.gPm * (world.survival ? E.survivalDamagePm / 1000 : 1)) / 100_000;
const space = (world: World): void => applyCommand(world, { type: "ultimate", seat: 0, origin: at(0, 0), aim: null });

interface Match { world: World; sink: KeepSink; van: <S extends VanFx["stage"]>(stage: S) => Extract<VanFx, { stage: S }>[] }
function setup(options: TestOptions = {}): Match {
  const { world, sink } = makeWorld({ mode: "survival", skills: DEFAULT_SKILLS, ...options });
  const van = (stage: VanFx["stage"]) => sink.all.flatMap((e) => (e.type === "skill-fx" && e.van?.stage === stage ? [e.van] : []));
  world.heroes![0]!.x = 0; world.heroes![0]!.z = 0;
  return { world, sink, van: van as Match["van"] };
}
function cast(world: World, quality: Grade = "ok"): void {
  world.seats[0]!.chanNguyenPm = FULL;
  world.casts.prepared[0] = castOf(world, 5, { quality, actionId: 900 + world.tick });
  space(world);
}
/** Unkillable foes: every HP dealt is counted. */
const tough = (beast: BeastState): BeastState => { beast.hp = beast.hpMax = 1_000_000; return beast; };
const herd = (world: World): BeastState[] => Array.from({ length: 40 }, (_, i) => tough(addBeast(world, "nham-vien", { x: (i % 8) * 2.4 - 8.4, z: -5 - 2.2 * Math.floor(i / 8) })));
const run = (world: World, ticks = E.endTick + 1): void => advance(world, ticks, [stepSkills]);
const dealt = (sink: KeepSink, keep: (e: Extract<SimEvent, { type: "hit" }>) => boolean = () => true): number =>
  sink.all.reduce((sum, e) => sum + (e.type === "hit" && e.skill === "van-kiem" && keep(e) ? e.amount : 0), 0);

describe("the film's clock", () => {
  it("draws, shoots and lands all 26 swords, merges and drops the great one on the exact ticks", () => {
    const { world, sink, van } = setup();
    herd(world);
    const start = world.tick;
    cast(world);
    run(world);
    const ticks = (stage: VanFx["stage"]) => sink.all.flatMap((e) => (e.type === "skill-fx" && e.van?.stage === stage ? [e.tick - start] : []));
    expect(ticks("van-charge")).toEqual([0]);
    expect(ticks("van-pull")).toEqual(E.swords.map((s) => s[0]));
    expect(ticks("van-fire")).toEqual(E.swords.map((s) => s[1]));
    expect(ticks("van-impact")).toEqual([...E.swords.map((s) => s[2]), 315]);
    expect(ticks("van-merge")).toEqual([251]);
    expect(ticks("van-end")).toEqual([474]);
    expect(van("van-impact").map((v) => v.k)).toEqual([...Array(27).keys()]);
    expect(new Set(van("van-impact").map((v) => v.radiusMm))).toEqual(new Set([3000, 11_000]));
    expect(world.skills.vanKiem).toEqual([]);
    for (const e of sink.all) if (e.type === "hit" && e.skill === "van-kiem") expect(e.source).toBe("slot5");
    // A shot never turns: it lands where van-fire said.
    for (const fire of van("van-fire")) {
      expect(van("van-impact")[fire.k]).toMatchObject({ x: fire.x, z: fire.z });
      expect(Math.hypot(fire.dirX1e6, fire.dirZ1e6)).toBeCloseTo(1e6, -1);
    }
  });

  it("works in heart mode at the same size, from the point of the cast", () => {
    const { world, van } = (() => { const m = makeWorld({ skills: DEFAULT_SKILLS }); return { world: m.world, van: m.sink }; })();
    tough(addBeast(world, "phong-lang", { x: 0, z: -9 }));
    cast(world);
    run(world);
    const impacts = van.all.flatMap((e) => (e.type === "skill-fx" && e.van?.stage === "van-impact" ? [e.van.radiusMm] : []));
    expect(impacts).toEqual([...Array(26).fill(3000), 11_000]);
    expect(van.all.some((e) => e.type === "hit" && e.skill === "van-kiem")).toBe(true);
  });

  it("creates no state before the first cast and keeps only whole numbers in it", () => {
    const { world } = setup();
    herd(world);
    expect("vanKiem" in world.skills).toBe(false);
    cast(world);
    run(world, 300);
    expect(world.skills.vanKiem).toHaveLength(1);
    expect(hashedFloats(world.skills, HASH_SKIP)).toEqual([]);
  });

  it("plays the same twice from the same seed, another way from another seed", () => {
    const play = (seed: number): string => {
      const { world, van } = setup({ seed });
      herd(world);
      cast(world);
      const marks: string[] = [];
      for (let n = 0; n < 480; n += 1) { step(world); if (n % 40 === 0) marks.push(hashWorldHex(world)); }
      return marks.join() + van("van-fire").map((v) => v.x + ":" + v.z).join();
    };
    expect(play(7)).toBe(play(7));
    expect(play(7)).not.toBe(play(8));
  });
});

describe("aim", () => {
  it("spreads over the zone in front: 6–17 m away, 3 m north, the thick parts first", () => {
    const { world, van } = setup();
    herd(world);
    tough(addBeast(world, "nham-vien", { x: 0, z: 9 }));
    cast(world);
    run(world, 250);
    for (const v of van("van-pull")) {
      const mm = Math.hypot(v.x, v.z);
      expect(mm).toBeGreaterThanOrEqual(5990);
      expect(mm).toBeLessThanOrEqual(17_010);
      expect(v.z).toBeLessThanOrEqual(-3000);
    }
    expect(world.skills.vanKiem![0]!.swords.every((s) => s.aim === 0)).toBe(true);
    expect(new Set(van("van-pull").map((v) => Math.round(v.x / 3000) + ":" + Math.round(v.z / 3000))).size).toBeGreaterThan(8);
  });

  it("falls back to the nearest foe on any side, then to the film's own points", () => {
    const { world, van } = setup();
    const behind = tough(addBeast(world, "nham-vien", { x: 2, z: 7 }));
    tough(addBeast(world, "nham-vien", { x: 6, z: 7 }));
    cast(world);
    run(world, 84);
    expect(van("van-pull")).toMatchObject([{ k: 0, x: 2000, z: 7000 }]);
    expect(world.skills.vanKiem![0]!.swords[0]!.aim).toBe(1);
    for (const beast of world.beasts.list) beast.alive = false;
    expect(behind.alive).toBe(false);
    run(world, 40);
    expect(van("van-pull")[1]).toMatchObject({ k: 1, x: 6371, z: -11_830 });
    expect(world.skills.vanKiem![0]!.swords[1]!.aim).toBe(2);
  });

  it("closes on a walking foe until the shot, then lets it go", () => {
    const { world, van } = setup();
    const beast = tough(addBeast(world, "nham-vien", { x: 0, z: -12 }));
    cast(world);
    // 2 m/s to the east, from the draw of sword 0 (83) to its landing (126).
    advance(world, 127, [(w) => { if (w.tick > 83) beast.x += 2000; }, stepSkills]);
    const fire = van("van-fire")[0]!, walked = (beast.x - 0) / 60;
    expect(fire.x).toBeGreaterThan(1200);
    expect(Math.abs(fire.x - walked)).toBeLessThan(400);
    expect(van("van-hit").some((v) => v.k === 0)).toBe(true);
  });

  it("the great sword picks once at 251: the thickest crowd 7–9.6 m away, else that far towards who is left, else 8.4 m ahead", () => {
    const merge = (left: (beast: BeastState) => void): { x: number; z: number } => {
      const { world, van } = setup();
      const beast = tough(addBeast(world, "nham-vien", { x: 0, z: -16 }));
      cast(world);
      run(world, 251);
      left(beast);
      run(world, 1);
      return van("van-merge")[0]!;
    };
    expect(merge((b) => { b.alive = false; })).toMatchObject({ x: 0, z: -8400 });
    expect(merge((b) => { b.x = mToU(30); b.z = 0; })).toMatchObject({ x: 0, z: -8400 });
    expect(merge((b) => { b.x = mToU(18); b.z = 0; })).toMatchObject({ x: 9600, z: 0 });
    expect(merge((b) => { b.x = 0; b.z = mToU(3); })).toMatchObject({ x: 0, z: 7000 });

    const { world, van } = setup();
    const lone = tough(addBeast(world, "nham-vien", { x: 0, z: -8 }));
    cast(world);
    run(world, 251);
    for (const beast of world.beasts.list) beast.alive = false;
    for (let i = 0; i < 6; i += 1) tough(addBeast(world, "nham-vien", { x: 7 + i * 0.4, z: -4.5 }));
    lone.alive = true; lone.x = 0; lone.z = mToU(-8);
    run(world, 1);
    const point = van("van-merge")[0]!;
    expect(point.x).toBeGreaterThan(6500);
    for (const beast of world.beasts.list) beast.x -= mToU(5);
    run(world, 70);
    expect(van("van-impact").at(-1)).toMatchObject({ k: VAN_GREAT_K, x: point.x, z: point.z });
  });
});

describe("damage", () => {
  const total = (quality: Grade, setupWorld: (world: World) => void = () => {}, foes: (world: World) => unknown = herd): number => {
    const { world, sink } = setup();
    foes(world);
    setupWorld(world);
    cast(world, quality);
    run(world);
    return dealt(sink);
  };

  it("a better word deals more, caps included: flash > good > sloppy", () => {
    for (const foes of [herd, (world: World) => tough(addBeast(world, "phong-lang", { x: 0, z: -9 }))]) {
      const flash = total("flash", undefined, foes), good = total("good", undefined, foes), sloppy = total("sloppy", undefined, foes);
      expect(flash).toBeGreaterThan(good);
      expect(good).toBeGreaterThan(sloppy);
      expect(flash / good).toBeCloseTo(1.25, 1);
      expect(sloppy / good).toBeCloseTo(0.6, 1);
    }
  });

  it("Heaven Seal adds its 15 % on top of the caps", () => {
    const one = (world: World) => tough(addBeast(world, "phong-lang", { x: 0, z: -9 }));
    for (const foes of [herd, one]) {
      const plain = total("good", undefined, foes), sealed = total("good", (world) => { (world.cards!.owned as string[]).push("heaven-seal"); }, foes);
      // Same bucket as Tâm nhãn's 8 %: (1 + .08 + .15) / 1.08.
      expect(sealed / plain).toBeGreaterThan(1.1);
      expect(sealed / plain).toBeLessThan(1.18);
    }
  });

  it("the whole cast stays under 4 W for the small swords and 6 W for the great one, and every sword that finds foes hurts", () => {
    const { world, sink, van } = setup();
    herd(world);
    world.formation.nodes[0]!.on = false;
    cast(world, "good");
    const start = world.tick;
    run(world);
    const node = 1.08;
    const small = dealt(sink, (e) => e.tick < start + 315), great = dealt(sink, (e) => e.tick === start + 315);
    expect(small).toBeLessThanOrEqual(hpOf(world, E.smallCapW100) * node);
    expect(small).toBeGreaterThan(hpOf(world, E.smallCapW100) * 0.8);
    expect(great).toBeLessThanOrEqual(hpOf(world, E.bigCapW100) * node);
    expect(great).toBeGreaterThan(hpOf(world, E.bigCapW100) * 0.8);
    const hurt = new Set(sink.all.flatMap((e) => (e.type === "hit" && e.skill === "van-kiem" ? [e.tick - start] : [])));
    for (const v of van("van-impact")) if (van("van-hit").some((h) => h.k === v.k)) expect(hurt.has(v.k === VAN_GREAT_K ? 315 : E.swords[v.k]![2]), "sword " + v.k).toBe(true);
  });

  it("no boss takes more than 2.5 W × the word's quality, nor more than 1 W from the small swords", () => {
    for (const quality of ["flash", "good", "sloppy"] as const) {
      const { world, sink } = setup();
      const boss = tough(addBeast(world, "phong-lang", { x: 0, z: -9 }));
      (boss as { boss: boolean }).boss = true;
      cast(world, quality);
      const start = world.tick;
      run(world);
      const factor = (GRADE.mqPm[quality] / 1000) * 1.08;
      expect(dealt(sink)).toBeLessThanOrEqual(hpOf(world, E.bossCapW100) * factor);
      expect(dealt(sink)).toBeGreaterThan(hpOf(world, E.bossCapW100) * factor * 0.9);
      expect(dealt(sink, (e) => e.tick < start + 315)).toBeLessThanOrEqual(hpOf(world, E.smallBossCapW100) * factor);
      expect([boss.x, boss.z]).toEqual([0, mToU(-9)]);
    }
  });

  it("a swarm cluster loses at most 60 % of its HP, 40 : 60 between the small swords and the great one", () => {
    const { world, sink } = setup();
    const foes = addCluster(world, 6, 0, -9);
    const before = foes.reduce((sum, b) => sum + b.hp, 0);
    const home = foes.map((b) => ({ x: b.x, z: b.z }));
    cast(world, "flash");
    const start = world.tick;
    // Held in place: 26 throws in a row would carry a lone cluster off the field.
    advance(world, 316, [(w) => foes.forEach((b, i) => { if (w.tick < start + 315) { b.x = home[i]!.x; b.z = home[i]!.z; } }), stepSkills]);
    expect(dealt(sink)).toBeLessThanOrEqual(Math.floor(before * 0.6));
    expect(dealt(sink, (e) => e.tick < start + 315)).toBeLessThanOrEqual(Math.floor(Math.floor(before * 0.6) * 0.4));
    expect(dealt(sink, (e) => e.tick === start + 315)).toBeGreaterThan(0);
  });

  it("the great sword takes 40 Thế, the small ones only what their damage does", () => {
    const { world, sink } = setup();
    const elite = tough(addBeast(world, "phong-lang", { x: 0, z: -9, elite: "cuong" }));
    elite.posture = { value: 90, max: 90, brokenUntil: -1, immuneUntil: -1, typedHp: 0 };
    cast(world, "good");
    const start = world.tick;
    advance(world, 315, [(w) => { if (w.tick <= start + 315) { elite.x = 0; elite.z = mToU(-9); } }, stepSkills]);
    elite.x = 0; elite.z = mToU(-9);
    // 4 W from the small swords at most, at survival's scale: 1 Thế a whole W, and one for the rounding.
    expect(elite.posture.value).toBeGreaterThanOrEqual(90 - (E.smallCapW100 / 100) * (E.survivalDamagePm / 1000) - 1);
    run(world, 1);
    const last = sink.all.flatMap((e) => (e.type === "posture" && e.stage === "change" && e.tick === start + 315 ? [e.value] : []));
    expect(last.length).toBeGreaterThan(0);
    expect((last.at(-2) ?? 90) - last.at(-1)!).toBeGreaterThanOrEqual(38);
  });
});

describe("throws", () => {
  it("never carry a foe through the hero or nearer than 4 m, and clear the ground round him", () => {
    const { world, van } = setup();
    for (let i = 0; i < 24; i += 1) { const a = i * 0.7854, r = 1.5 + (i % 6) * 1.5; tough(addBeast(world, "nham-vien", { x: Math.cos(a) * r, z: Math.sin(a) * r })); }
    cast(world);
    const seen: { from: number; to: number; side: number }[] = [];
    for (let n = 0; n <= 316; n += 1) {
      const before = world.beasts.list.map((b) => ({ x: b.x, z: b.z }));
      run(world, 1);
      world.beasts.list.forEach((b, i) => {
        const a = before[i]!;
        if (a.x === b.x && a.z === b.z) return;
        seen.push({ from: Math.hypot(a.x, a.z) / 60_000, to: Math.hypot(b.x, b.z) / 60_000, side: a.x * b.x + a.z * b.z });
      });
    }
    expect(seen.length).toBeGreaterThan(10);
    for (const { from, to, side } of seen) {
      expect(side).toBeGreaterThan(0);
      expect(to).toBeGreaterThan(Math.min(from, 4) - 0.001);
    }
    for (const b of world.beasts.list) expect(Math.hypot(b.x, b.z) / 60_000).toBeGreaterThan(4);
    for (const hit of van("van-hit")) expect(hit.pushMm).toBeLessThanOrEqual(hit.k === VAN_GREAT_K ? 8000 : 2100);
  });

  it("the small swords throw along the flight, the great one outward; bosses and generals stand", () => {
    const { world, van } = setup();
    const foe = tough(addBeast(world, "nham-vien", { x: 0, z: -9 }));
    cast(world);
    run(world, 127);
    const first = van("van-hit")[0]!;
    expect(first).toMatchObject({ k: 0, x: 0, z: -9000, toX: 0, toZ: -11_100, pushMm: 2100 });
    (foe as { tier: string }).tier = "general";
    const stood = { x: foe.x, z: foe.z };
    run(world, 200);
    expect({ x: foe.x, z: foe.z }).toEqual(stood);
    expect(van("van-hit").at(-1)).toMatchObject({ pushMm: 0 });
  });
});

describe("refusals and ends", () => {
  it("no foe within 17 m: the word stays ready, the bar full", () => {
    const { world, sink } = setup();
    addBeast(world, "phong-lang", { x: 0, z: -18 });
    cast(world);
    expect(sink.all.filter((e) => e.type === "rejected")).toMatchObject([{ command: "ultimate", reason: "target" }]);
    expect(world.seats[0]!.chanNguyenPm).toBe(FULL);
    expect(world.casts.prepared[0]).not.toBeNull();
  });

  it("a second cast before tick 474 is busy and costs nothing; from 474 on it goes", () => {
    const { world, sink } = setup();
    herd(world);
    cast(world);
    expect(world.seats[0]!.chanNguyenPm).toBeLessThan(FULL);
    run(world, 473);
    cast(world);
    expect(sink.all.filter((e) => e.type === "rejected")).toMatchObject([{ command: "ultimate", reason: "busy" }]);
    expect(world.seats[0]!.chanNguyenPm).toBe(FULL);
    expect(world.casts.prepared[0]).not.toBeNull();
    run(world, 2);
    space(world);
    expect(world.casts.prepared[0]).toBeNull();
    expect(world.skills.vanKiem).toHaveLength(1);
  });

  it("the lone hero's fall ends it and says so; before the great blow nothing more lands", () => {
    const { world, van, sink } = setup();
    herd(world);
    cast(world);
    for (let n = 0; n < 150; n += 1) step(world);
    applyCommand(world, { type: "down", seat: 0 } as never);
    step(world);
    expect(world.phase).toBe("defeat");
    expect(van("van-end")).toMatchObject([{ cancelled: true }]);
    expect(world.skills.vanKiem).toEqual([]);
    const count = sink.all.length;
    for (let n = 0; n < 50; n += 1) step(world);
    expect(sink.all.length).toBe(count);
  });

  it("with two players it plays on when one falls, and each has his own", () => {
    const { world, van } = setup({ seats: 2 });
    herd(world);
    cast(world);
    world.seats[1]!.chanNguyenPm = FULL;
    world.casts.prepared[1] = castOf(world, 5, { seat: 1, actionId: 2 ** 20 + 5 });
    applyCommand(world, { type: "ultimate", seat: 1, origin: at(0, 0), aim: null });
    expect(world.skills.vanKiem!.map((c) => c.seat)).toEqual([0, 1]);
    run(world, 100);
    world.seats[0]!.downUntil = world.tick + 1000;
    run(world, 400);
    expect(van("van-impact").filter((v) => v.k === VAN_GREAT_K)).toHaveLength(2);
    expect(van("van-end").every((v) => v.cancelled === undefined)).toBe(true);
  });
});

describe("bots read roles, not slot numbers", () => {
  const MIXED: SkillSet = ["van-kiem", "frost-lance", "hoi-kiem-ho-than", "thien-ha-kiem-vu"];
  it("roles, wards, fresh lanes and targets in any order; older loadouts as before", () => {
    const { world } = setup({ skills: MIXED });
    expect([1, 2, 3, 4, 5].map((slot) => slotRole(world, 0, slot as never))).toEqual(["stream", "energy", "attack", "guard", "energy"]);
    expect([2, 3, 4, 5].map((slot) => wardSlot(world, 0, slot as never))).toEqual([false, false, true, false]);
    expect([1, 2, 3, 4, 5].map((slot) => bringsNew(world.seats[0]!.loadout, slot as never))).toEqual([false, false, true, false, false]);
    expect([1, 2, 3, 4, 5].map((slot) => bringsNew({ guard: "ward", tamPhap: "kiem-tam" }, slot as never))).toEqual([false, false, false, true, false]);
    expect(wardSlot(makeWorld({ guard: "dash" }).world, 0, 3)).toBe(false);
    world.casts.prepared[0] = castOf(world, 2);
    expect(ultimateTarget(world, 0, at(0, 0))).toBe(false);
    addBeast(world, "phong-lang", { x: 0, z: 16 });
    expect(ultimateTarget(world, 0, at(0, 0))).toBe(true);
  });

  it("gate keys and filters tell the sets apart and keep the old names", () => {
    const row = { seed: 1, preset: "balanced", bot: "standard", policy: "stand" } as const;
    expect(key(row)).toBe("lac-kiem-tran:balanced:standard:stand:greedy-damage:1");
    expect(key({ ...row, slot4: "frost-lance" })).toBe("frost-lance:balanced:standard:stand:greedy-damage:1");
    expect(key({ ...row, skills: DEFAULT_SKILLS })).toBe(setName(DEFAULT_SKILLS) + ":balanced:standard:stand:greedy-damage:1");
    expect(matrix(1, DEFAULT_SKILLS).every((o) => o.skills === DEFAULT_SKILLS && o.slot4 === undefined)).toBe(true);
    expect(evaluate([], 1, DEFAULT_SKILLS).length).toBe(evaluate([], 1).length);
  });

  it("the survival bot casts it, twice the same", () => {
    const options = { seed: 3, preset: "balanced", bot: "fast", policy: "stand", skills: DEFAULT_SKILLS, maxTicks: 9000 } as const;
    const a = runSurvival(options), b = runSurvival(options);
    expect(a.checkpoints).toEqual(b.checkpoints);
    expect(a.stats.ultimates).toBeGreaterThan(0);
    expect(a.stats.rejected["ultimate:skill"]).toBeUndefined();
    expect(a.damage.typedBySlot[5]).toBeGreaterThan(0);
  }, 60_000);
});
