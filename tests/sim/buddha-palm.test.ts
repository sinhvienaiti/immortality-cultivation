import { describe, expect, it } from "vitest";
import { rebuildSurvival, runSurvival } from "../../scripts/balance/survival-bot";
import { BUDDHA_PALM, END, PRESS, TOUCH } from "../../src/content/data/buddha-palm";
import { visibleSkills } from "../../src/content/data/skill-registry";
import type { SkillSet, World } from "../../src/content/types";
import { effectiveSpeedPm, stepBeasts } from "../../src/sim/beasts";
import { stepFoes } from "../../src/sim/foes";
import { cancelForge, stepForge, stepForgePressure } from "../../src/sim/forge";
import { mToU } from "../../src/sim/fixed";
import { controlled, stepBeastAttacks } from "../../src/sim/pressure";
import { resolveCast } from "../../src/sim/skills";
import { pushBeast } from "../../src/sim/survival-seek";
import { applyCommand } from "../../src/sim/world";
import { addBeast, addCluster, advance, at, castOf, makeWorld, THANH_THACH_AI } from "./combat-fixture";

const skills: SkillSet = ["nguyet-nhan-lien-hoan", "hoi-kiem-ho-than", "frost-lance", "nhu-lai"];
const effect = BUDDHA_PALM.effect;
function setup() {
  const match = makeWorld({ mode: "survival", skills, stage: { ...THANH_THACH_AI, arena: "open" } });
  const { world } = match;
  Object.assign(world.heroes![0]!, at(0, 0));
  Object.assign(world.header, { evenHits: 1, hitArea: 1, arena: "open" });
  Object.assign(world, { arena: "open" });
  const cast = () => {
    world.seats[0]!.chanNguyenPm = 100_000;
    world.casts.prepared[0] = castOf(world, 5);
    applyCommand(world, { type: "ultimate", seat: 0, origin: at(1, 2), aim: at(3, -7) });
    expect(world.casts.prepared[0]).toBeNull();
    expect(world.seats[0]!.chanNguyenPm).toBeLessThan(100_000);
  };
  return { ...match, cast };
}
function target(world: World, x: number, z = 0) {
  const b = addBeast(world, "nham-vien", { x, z });
  b.hp = b.hpMax = 100_000;
  return b;
}

describe("Buddha Palm r17", () => {
  it("finishes the final 2.2 film frames of pressure as the fingers start to lift", () => {
    // Independent integration of sutra12w RATE from CUTD + 2.92; low26's go = max(0, k - 20.6).
    let k = 2.92, rest = 0;
    for (let frame = 364; frame <= 560; frame++) {
      if (frame === 431 || frame === 551) expect(k).toBeCloseTo(18.36224, 5);
      if (frame === 559) expect(k).toBeLessThan(20.6);
      if (frame === 560) expect(k).toBeGreaterThan(20.6);
      if (k >= 18.3 && rest < 120) { rest++; continue; }
      const u = k < 18 ? (k - 2) / 16 : (k - 18) / 6;
      k += (k < 18 ? .22 : .24) + (k < 18 ? .02 : .20) * u * u * (3 - 2 * u);
    }
    expect([TOUCH, PRESS, END]).toEqual([364, 560, 846]);
    expect(effect.strikes.map(s => [s.tick, s.once, s.great ?? false, s.innerMm, s.radiusMm])).toEqual([
      [364, 1, true, undefined, 26000], [364, 1, false, 26000, 32000], [560, 2, false, undefined, 26000],
    ]);
    for (const key of ["w100", "capW100"] as const)
      expect(effect.strikes.map(s => s[key] / effect.strikes[1]![key])).toEqual([6, 1, 3]);
  });

  it("catches arrivals before movement, stops bites and lets the announced dive land", () => {
    const { world, of, cast } = setup();
    const bird = addBeast(world, "hoa-nha", { z: -3 });
    stepBeastAttacks(world);
    expect(bird.telegraph).toBeGreaterThanOrEqual(0);
    const wolf = addBeast(world, "phong-lang", { z: -1 });
    const outside = target(world, 26.001);
    cast();
    expect(controlled(world, outside)).toBe(false);
    expect(controlled(world, wolf)).toBe(true);
    const late = target(world, 0, -1);
    world.foeWaves = {};
    late.foeTells = [{ rule: "echo", due: 1, resolved: false }];
    advance(world, TOUCH, [stepForgePressure, stepFoes, stepBeasts, stepForge, stepBeastAttacks]);
    expect(of("foe-tell").map(e => e.stage)).toEqual(["cancel"]);
    expect(wolf).toMatchObject(at(0, -1));
    expect(late).toMatchObject(at(0, -1));
    expect(bird).toMatchObject(at(0, -3));
    expect(of("hero-strike")).toHaveLength(0);
    expect(of("telegraph").filter(e => e.source?.serial === bird.serial).map(e => e.stage)).toEqual(["start", "strike"]);
    expect(of("hit")).toHaveLength(0);
  });

  it("uses pre-push distances, throws once, retains survivors through the press and then releases", () => {
    const { world, of, cast } = setup();
    const bodies = [0, 3, 25.999, 26, 26.001, 32, 32.001].map(x => target(world, x));
    const diagonal = target(world, -15, -21);
    cast();
    Object.assign(world.heroes![0]!, at(5, 4));
    world.tick = TOUCH;
    stepForge(world);
    const hits = () => of("hit").map(e => e.beast.serial);
    expect(hits().sort()).toEqual([...bodies.slice(0, 6), diagonal].map(b => b.serial).sort());
    expect(bodies[0]!.x).not.toBe(0);
    expect(bodies[1]!.x).toBe(mToU(7.2));
    expect(bodies[2]!.x).toBeGreaterThan(mToU(25.999));
    for (const b of [...bodies.slice(0, 4), diagonal]) expect(Math.hypot(b.x, b.z)).toBeLessThanOrEqual(mToU(26));
    expect(bodies[4]).toMatchObject(at(26.001, 0));
    const x = bodies[1]!.x;
    pushBeast(world, bodies[1]!, at(0, 0), mToU(24));
    expect(resolveCast(world, castOf(world, 3))).toBe(true);
    world.tick++;
    advance(world, PRESS - TOUCH - 1, [stepForge]);
    expect(hits()).toHaveLength(7);
    expect(bodies[1]!.x).toBe(x);
    expect(controlled(world, bodies[1]!)).toBe(true);
    stepForge(world);
    expect(hits().slice(7).sort()).toEqual([...bodies.slice(0, 4), diagonal].map(b => b.serial).sort());
    world.tick++;
    expect(controlled(world, bodies[1]!)).toBe(false);
    advance(world, END - PRESS, [stepForge]);
    expect(hits()).toHaveLength(12);
    expect(world.skills.forge).toEqual([]);
  });

  it("halves actual boss and general chase speed only during descent, and breaks the most posture", () => {
    const { world, cast } = setup();
    const boss = addBeast(world, "thiet-boi-lang-vuong", { z: -19 });
    const general = addBeast(world, "lang-dau-dan", { x: 18, z: 0 });
    const far = addBeast(world, "lang-dau-dan", { x: 27, z: 0 });
    const outsideSpeed = effectiveSpeedPm(world, far);
    stepBeasts(world);
    const speeds = [boss.speedPm, general.speedPm];
    expect(Math.min(...speeds)).toBeGreaterThan(0);
    cast();
    stepBeasts(world);
    expect([boss.speedPm * 2, general.speedPm * 2]).toEqual(speeds);
    expect(effectiveSpeedPm(world, far)).toBe(outsideSpeed);
    expect([boss.hardUntil, general.hardUntil]).toEqual([-1, -1]);
    world.tick = TOUCH;
    stepBeasts(world);
    expect([boss.speedPm, general.speedPm]).toEqual(speeds);
    const positions = [boss.z, general.x], before = boss.posture!.value;
    stepForge(world);
    expect([boss.z, general.x]).toEqual(positions);
    const prior = Math.max(...visibleSkills().map(s => s.role === "energy" && s.id !== "nhu-lai" &&
      "posture" in s.def.effect ? s.def.effect.posture : 0));
    expect(effect.posture).toBeGreaterThan(prior);
    expect(effect.posture).toBeLessThanOrEqual(prior * 1.25);
    expect(before - boss.posture!.value).toBeGreaterThanOrEqual(effect.posture);
  });

  it.each([100, 450])("restores other holds and abandons remaining blows on cancellation at %i", age => {
    const { world, of, cast } = setup();
    const b = target(world, 3), general = addBeast(world, "lang-dau-dan", { z: -10 });
    world.tick = 1000;
    b.hardUntil = 1010;
    const speed = effectiveSpeedPm(world, general);
    cast();
    advance(world, age, [stepForge]);
    cancelForge(world);
    expect(b.hardUntil).toBe(1010);
    expect(effectiveSpeedPm(world, general)).toBe(speed);
    expect(of("skill-fx").at(-1)?.forge).toMatchObject({ stage: "forge-end", cancelled: true });
    advance(world, END, [stepForge]);
    expect(of("skill-fx").filter(e => e.stage === "forge-strike")).toHaveLength(age < TOUCH ? 0 : 2);
  });

  it.each([undefined, 1] as const)("pays every contact with a depleted swarm cap, evenHits=%s", evenHits => {
    const { world, cast, of } = setup();
    Object.assign(world.header, { evenHits });
    const swarm = addCluster(world, 16);
    cast();
    const area = world.skills.forge![0]!.area;
    area.clusters.push(swarm[0]!.cluster);
    area.left.push(0);
    advance(world, PRESS + 1, [stepForge]);
    for (const b of swarm) {
      const hits = of("hit").filter(e => e.beast.serial === b.serial);
      expect(hits.map(e => e.tick)).toEqual([TOUCH, PRESS]);
      expect(hits.map(e => e.amount)).toEqual([1, 1]);
      expect(b.hpMax - b.hp).toBe(hits[0]!.amount + hits[1]!.amount);
    }
  });

  it("keeps typing and casting during a real equipped cast and replays the press", () => {
    let typed = false, other = false, pressed = false;
    const run = runSurvival({ seed: 1, preset: "balanced", bot: "standard", policy: "stand", arena: "open", skills,
      evenHits: 1, hitArea: 1, iceRain: "lotus", recordLog: true, maxTicks: 15000 }, w => {
      if (w.skills.forge?.some(c => c.skill === "nhu-lai" && w.tick > c.castTick + 1)) {
        for (const e of w.events.lastTick()) {
          if (e.type === "word-complete") typed = true;
          if (e.type === "cast" && e.state === "resolved" && e.slot !== 5) other = true;
          if (e.type === "skill-fx" && e.skill === "nhu-lai" && e.forge?.stage === "forge-strike" && e.forge.k === 2) pressed = true;
        }
      }
      return pressed && typed && other;
    });
    expect({ typed, other, pressed }).toEqual({ typed: true, other: true, pressed: true });
    expect(rebuildSurvival(run)).toEqual(run.checkpoints.at(-1));
  });
});
