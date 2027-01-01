import { describe, expect, it } from "vitest";
import { rebuildSurvival, runSurvival } from "../../scripts/balance/survival-bot";
import { BEATS, BREAK, BURST, CUTS, END, GLINT, GO, HUSH, MEND, SHAKE, SILVER, TEAR, THROB, WAVE, tickOf } from "../../src/content/data/blood-moon-clock";
import { BLOOD_MOON, blows } from "../../src/content/data/blood-moon";
import { cancelForge } from "../../src/sim/forge";
import { holdAllowance } from "../../src/sim/mechanisms";
import type { SkillSet } from "../../src/content/types";
import { stepSkills } from "../../src/sim/skills";
import { applyCommand, step } from "../../src/sim/world";
import { addBeast, advance, at, castOf, makeWorld } from "./combat-fixture";

const skills: SkillSet = ["nguyet-nhan-lien-hoan", "hoi-kiem-ho-than", "frost-lance", "tram-huyet-nguyet"];
function cast(start = 0) {
  const match = makeWorld({ mode: "survival", skills }), { world } = match;
  world.tick = start;
  Object.assign(world.heroes![0]!, at(0, 0));
  world.seats[0]!.chanNguyenPm = 100_000;
  world.casts.prepared[0] = castOf(world, 5);
  applyCommand(world, { type: "ultimate", seat: 0, origin: at(3, -7), aim: at(9, 3) });
  expect(world.casts.prepared[0]).toBeNull();
  return match;
}

const { strikes, releaseTick, endTick } = BLOOD_MOON.effect;
const spears = strikes.filter(s => s.pin !== undefined);
const first = { x: 6.76, z: -8.84 };

describe("Blood Moon", () => {
  it("follows the r4 film, including the nine cuts that only hit the moon", () => {
    expect([...BEATS, HUSH, GLINT, GO, TEAR, BURST, WAVE, THROB, BREAK, SILVER, MEND, SHAKE, END].map(tickOf))
      .toEqual([55, 90, 124, 156, 160, 174, 247, 276, 292, 377, 394, 421, 465, 477, 546]);
    expect(tickOf(BURST) + 18).toBe(294);
    expect(CUTS.map(tickOf)).toEqual([174, 196, 206, 214, 220, 225, 229, 232, 239]);
    expect([releaseTick, endTick]).toEqual([174, 546]);
    expect(strikes).toHaveLength(96);
    expect(strikes.every((s, i) => !i || s.tick >= strikes[i - 1]!.tick)).toBe(true);
    expect(strikes.filter(s => s.pullMm).map(s => s.tick)).toEqual([55, 90, 124]);
    expect(strikes.filter(s => s.pushMm).map(s => [s.tick, s.innerMm, s.radiusMm]))
      .toEqual([[286, 0, 10400], [299, 10400, 20800], [311, 20800, 31200]]);
    expect(strikes.filter(s => s.great).map(s => s.tick)).toEqual([286]);
    expect(spears.filter(s => s.radiusMm === 2600)).toHaveLength(11);
    expect(spears.filter(s => s.radiusMm === 1690)).toHaveLength(34);
    expect(strikes.at(-1)?.tick).toBe(417);
  });

  it("leaves the moon north of the cast, pulls only on the three beats and ends after the last shatter", () => {
    const start = 37, { world, of } = cast(start);
    expect(of("skill-fx")[0]?.forge).toMatchObject({ stage: "forge-cast", x: 0, z: 0, toX: 0, toZ: -7020 });
    Object.assign(world.heroes![0]!, at(9, 3));
    const foe = addBeast(world, "nham-vien", { x: 6, z: -11.18 });
    foe.hp = foe.hpMax = 1_000_000;
    for (const [t, x] of [[55, 5.4], [90, 4.8], [124, 4.2], [285, 4.2]] as const) {
      advance(world, start + t + 1 - world.tick, [stepSkills]);
      expect(foe).toMatchObject(at(x, -11.18));
    }
    expect(of("hit").map(e => e.tick - start)).toEqual([55, 90, 124]);
    advance(world, start + endTick + 1 - world.tick, [stepSkills]);
    expect(of("skill-fx").flatMap(e => e.forge?.stage === "forge-strike" ? [[e.tick - start, e.forge.x, e.forge.z]] : []))
      .toEqual(strikes.map(b => [b.tick, b.acrossMm, -7020 - b.alongMm]));
    expect(of("skill-fx").at(-1)).toMatchObject({ tick: start + endTick, stage: "forge-end" });
    expect(world.skills.forge).toHaveLength(0);
  });

  it("hits each pressure band once, including a foe pushed across the next inner rim", () => {
    for (const [radius, tick] of [[10.4, 286], [10.401, 299], [20.8, 299], [20.801, 311], [31.2, 311], [31.201, null]] as const) {
      const { world, of } = cast();
      world.tick = 286;
      const foe = addBeast(world, "nham-vien", { x: 0, z: radius - 7.02 });
      foe.hp = foe.hpMax = 1_000_000;
      // The south wall would clamp a push beyond z=7. Use immovable targets there.
      foe.boss = radius > 11;
      Object.assign(foe, at(0, radius - 7.02));
      advance(world, 26, [stepSkills]);
      expect(of("hit").map(e => e.tick)).toEqual(tick ? [tick] : []);
      expect(foe.z).toBe(at(0, radius - 7.02 + (tick && !foe.boss ? 1.5 : 0)).z);
    }
  });

  it("places all 45 spear hits and releases on their own second bursts", () => {
    expect(blows).toHaveLength(45);
    for (const [seconds, x, z, length] of blows) {
      const start = 17, { world, of } = cast(start);
      const tick = tickOf(seconds), pin = tickOf(BREAK + .022 * Math.hypot(x, z + 2.4));
      const acrossMm = Math.round(x * 1300), alongMm = Math.round(-(z + 2.4) * 1300);
      const same = strikes.filter(b => b.acrossMm === acrossMm && b.alongMm === alongMm);
      expect(same).toMatchObject([{ tick, pin, radiusMm: length >= 5.5 ? 2600 : 1690 }, { tick: pin, radiusMm: 1950 }]);
      const spot = { x: acrossMm / 1000, z: (-7020 - alongMm) / 1000 };
      const foe = addBeast(world, "nham-vien", spot);
      foe.hp = foe.hpMax = 1_000_000;
      world.tick = start + tick;
      advance(world, 1, [stepSkills]);
      expect(foe.hardUntil).toBe(start + pin);
      expect(foe).toMatchObject(at(spot.x, spot.z));
      expect(of("hit").some(e => e.tick === start + tick)).toBe(true);
      world.tick = start + pin;
      advance(world, 1, [stepSkills]);
      expect(of("hit").some(e => e.tick === start + pin)).toBe(true);
    }
  });

  it("never damages a foe outside all spear circles except for the single pressure hit", () => {
    const { world, of } = cast();
    world.tick = 286;
    const foe = addBeast(world, "nham-vien", { x: 0, z: 6 });
    foe.hp = foe.hpMax = 1_000_000;
    advance(world, 261, [stepSkills]);
    expect(of("hit").map(e => e.tick)).toEqual([299]);
    expect(foe.hardUntil).toBe(-1);
  });

  it("holds through the pressure hit, respecting the exact allowance and the three immunities", () => {
    const { world } = cast();
    const spawn = () => addBeast(world, "nham-vien", first);
    const held = spawn(), limited = spawn(), spent = spawn(), boss = spawn(), general = spawn();
    const elite = addBeast(world, "nham-vien", { ...first, elite: "cuong" });
    boss.boss = true;
    general.tier = "general";
    for (const foe of world.beasts.list) foe.hp = foe.hpMax = 1_000_000;
    world.tick = 286;
    limited.bornAt = world.tick - 13;
    spent.bornAt = world.tick;
    const allowance = holdAllowance(world, limited, 115);
    expect(allowance).toBe(7);
    advance(world, 1, [stepSkills]);
    expect(held).toMatchObject({ ...at(first.x, first.z), hardUntil: 401 });
    expect(limited).toMatchObject({ ...at(first.x, first.z), hardUntil: 286 + allowance });
    for (const foe of [spent, boss, general, elite]) expect(foe.hardUntil).toBe(-1);
    advance(world, 114, [stepSkills]);
    expect(world.tick).toBe(held.hardUntil);
    const hp = held.hp;
    advance(world, 1, [stepSkills]);
    expect(held.hp).toBeLessThan(hp);
  });

  it("releases its own pins on defeat, preserving other holds", () => {
    const { world, of } = cast();
    const foes = Array.from({ length: 4 }, () => addBeast(world, "nham-vien", first));
    for (const foe of foes) foe.hp = foe.hpMax = 1_000_000;
    foes[2]!.hardUntil = 350;
    world.tick = 286;
    advance(world, 1, [stepSkills]);
    expect(foes.map(f => f.hardUntil)).toEqual([401, 401, 401, 401]);
    foes[3]!.hardUntil = 444;
    step(world, [{ type: "down", seat: 0, origin: at(0, 0) }]);
    expect(world.phase).toBe("defeat");
    expect(of("skill-fx").at(-1)?.forge).toMatchObject({ stage: "forge-end", cancelled: true });
    expect(foes.map(f => f.hardUntil)).toEqual([-1, -1, 350, 444]);
    const count = of("skill-fx").length;
    advance(world, 300, [stepSkills]);
    expect(of("skill-fx")).toHaveLength(count);
  });

  it("pins through a longer existing stun without claiming it on cancellation", () => {
    const { world } = cast();
    const foe = addBeast(world, "nham-vien", first);
    foe.hp = foe.hpMax = 1_000_000;
    foe.hardUntil = 450;
    world.tick = 286;
    advance(world, 1, [stepSkills]);
    expect(foe).toMatchObject({ ...at(first.x, first.z), hardUntil: 450 });
    cancelForge(world);
    expect(foe.hardUntil).toBe(450);
  });

  it("does not clear another beast's hold in a reused slot", () => {
    const { world } = cast();
    const foe = addBeast(world, "nham-vien", first);
    foe.hp = foe.hpMax = 1_000_000;
    world.tick = 286;
    advance(world, 1, [stepSkills]);
    foe.serial++;
    cancelForge(world);
    expect(foe.hardUntil).toBe(401);
  });

  it("replays a real cast through the last shatter with identical world and local hashes", () => {
    let landed = false;
    const run = runSurvival({ seed: 1, preset: "balanced", bot: "standard", policy: "stand", arena: "open", skills,
      iceRain: "lotus", recordLog: true, maxTicks: 15_000 }, world => {
      landed = world.events.lastTick().some(e => e.type === "skill-fx" && e.skill === "tram-huyet-nguyet" && e.forge?.stage === "forge-strike" && e.forge.k === strikes.length - 1);
      return landed;
    });
    expect(landed).toBe(true);
    expect(rebuildSurvival(run)).toEqual(run.checkpoints.at(-1));
  });
});
