import { describe, expect, it } from "vitest";
import { rebuildSurvival, runSurvival } from "../../scripts/balance/survival-bot";
import { BURST_AT, END_AT, HOLD, HOME_AT, LANCE, LAND, SHEAR_AT, STAND, STAY, TOLLS, filmOf, tickOf } from "../../src/content/data/bell-clock";
import { HEAVEN_BELL } from "../../src/content/data/heaven-bell";
import type { SkillSet, World } from "../../src/content/types";
import { createLocal } from "../../src/local/player";
import { strikePlayer } from "../../src/local/zones";
import { stepSkills } from "../../src/sim/skills";
import { resolveForge } from "../../src/sim/forge";
import { energyWordOpen, slotBusyUntil } from "../../src/sim/energy";
import { stepBellWalls } from "../../src/sim/bell-wall";
import { bellGuards, bellUntil, blockHeroMelee, createWard } from "../../src/sim/wards";
import { slotEntry } from "../../src/sim/words";
import { banQuyetView } from "../../src/ui/ban-quyet";
import { applyCommand, step } from "../../src/sim/world";
import { addBeast, advance, at, castOf, makeWorld } from "./combat-fixture";

const skills: SkillSet = ["nguyet-nhan-lien-hoan", "hoi-kiem-ho-than", "frost-lance", "chuong-ho-the"];
function setup(seats = 1) {
  const match = makeWorld({ mode: "survival", skills, seats });
  Object.assign(match.world.heroes![0]!, at(0, 0));
  return match;
}
function cast(world: World, seat = 0) {
  world.seats[seat]!.chanNguyenPm = 100_000;
  world.casts.prepared[seat] = castOf(world, 5, { seat });
  applyCommand(world, { type: "ultimate", seat, origin: at(3, -7), aim: null });
  expect(world.casts.prepared[seat]).toBeNull();
}

describe("Heaven Bell", () => {
  it("stands a minute between the two halves of the film, which keep their own lengths", () => {
    expect([STAND.from, STAND.warn, STAND.to, STAND.go, BURST_AT].map(tickOf)).toEqual([150, 3134, 3374, 3420, 3600]);
    expect(tickOf(STAND.to) - tickOf(STAY)).toBe(tickOf(LANCE.begin));
    for (const s of [0, 1, 2.5, HOLD]) expect(filmOf(s)).toBe(s);
    expect(filmOf(30)).toBe(HOLD); expect(tickOf(filmOf(BURST_AT))).toBe(366); expect(tickOf(filmOf(END_AT))).toBe(574);
    expect(TOLLS.map(tickOf)).toEqual([750, 1350, 1950, 2550]);
  });

  it("lives once for each player: a second call is refused as busy and spends nothing, until the first is home", () => {
    const { world, of } = setup(2);
    cast(world);
    const call = (tick: number, seat = 0) => {
      world.tick = tick; world.seats[seat]!.chanNguyenPm = 100_000; world.casts.prepared[seat] = castOf(world, 5, { seat });
      applyCommand(world, { type: "ultimate", seat, origin: at(0, 0), aim: null });
      return world.casts.prepared[seat] === null;
    };
    expect(call(1200)).toBe(false);
    expect(world.seats[0]!.chanNguyenPm).toBe(100_000);
    expect(of("rejected").at(-1)).toMatchObject({ command: "ultimate", reason: "busy" });
    expect(call(1200, 1)).toBe(true);
    expect(call(3700)).toBe(false);
    world.tick = 3808; stepSkills(world);
    expect(bellUntil(world, 0)).toBe(0);
    expect(call(3809)).toBe(true);
    expect(world.skills.forge!.filter(c => c.bellGuard).map(c => c.seat)).toEqual([1, 0]);
  });

  it("keeps the word of its slot back while it stands and counts it down, the bar fills behind it", () => {
    const { world } = setup();
    cast(world);
    world.seats[0]!.chanNguyenPm = 100_000; world.tick = 600;
    expect([energyWordOpen(world, 0), energyWordOpen(world, 0, 5)]).toEqual([true, false]);
    expect(slotBusyUntil(world, 0, 5)).toBe(3808); expect(slotBusyUntil(world, 0, 4)).toBe(0);
    const entry = slotEntry(world, 0, 5)!; Object.assign(entry, { state: "cooldown", until: -1 });
    const cell = banQuyetView(world, 0).slots.find(c => c.key === "slot-5")!;
    expect(cell.note).toBe("Cooldown 54 s"); expect(cell.cool).toBeCloseTo(3208 / 3808, 3);
    // Changed for another skill between waves: the bell that stands stays to its end, the new skill is free at once.
    world.seats[0]!.loadout = { ...world.seats[0]!.loadout, skills: ["nguyet-nhan-lien-hoan", "hoi-kiem-ho-than", "frost-lance", "kiem-khong"] };
    expect(energyWordOpen(world, 0, 5)).toBe(true);
    expect(blockHeroMelee(world, 0)).toBe(true);
    world.tick = 3808; stepSkills(world);
    expect(bellGuards(world, 0)).toBe(false);
  });

  it("tells the picture and the sound which foe it stopped, and nothing when no foe is named", () => {
    const { world, of } = setup(), foe = addBeast(world, "nham-vien", { x: 3, z: -1 });
    cast(world);
    world.tick = 900;
    expect(blockHeroMelee(world, 0, foe)).toBe(true); expect(blockHeroMelee(world, 0)).toBe(true);
    expect(of("skill-fx").filter(e => e.stage === "forge-block").map(e => e.forge)).toEqual([{ stage: "forge-block", castId: expect.any(Number), castTick: 0, x: 3000, z: -1000 }]);
  });

  it("stands on through the preparation between two waves", () => {
    const { world } = setup();
    cast(world);
    world.phase = "prep";
    advance(world, 1000, [stepSkills]);
    expect(bellGuards(world, 0)).toBe(true);
  });

  it("casts on its owner even on an empty field, without a target", () => {
    const { world, of } = setup();
    Object.assign(world.heroes![0]!, at(-2, -4));
    cast(world);
    expect(of("skill-fx")[0]?.forge).toMatchObject({ stage: "forge-cast", x: -2000, z: -4000, toX: -2000, toZ: -4000 });
    expect(world.seats[0]!.chanNguyenPm).toBeLessThan(100_000);
  });

  it("pushes out on the three film ticks only, with no hits during the return", () => {
    const { world, of } = setup();
    const foe = addBeast(world, "nham-vien", { x: 1, z: -1 });
    foe.hp = foe.hpMax = 1_000_000;
    const outside = addBeast(world, "nham-vien", { x: 0, z: -29.901 });
    const hp = outside.hp;
    cast(world);
    expect([LAND, SHEAR_AT, BURST_AT, HOME_AT, END_AT].map(tickOf)).toEqual([150, 3496, 3600, 3670, 3808]);
    expect(HEAVEN_BELL.effect.strikes.map(b => b.radiusMm)).toEqual([5655, 14300, 29900]);
    for (const tick of [150, 3496, 3600]) {
      const x = foe.x;
      advance(world, tick + 1 - world.tick, [stepSkills, stepBellWalls]);
      expect(foe.x).toBeGreaterThan(x);
    }
    advance(world, 3809 - world.tick, [stepSkills]);
    expect(of("hit").filter(e => e.skill === "chuong-ho-the").map(e => e.tick)).toEqual([150, 3496, 3600]);
    expect(outside.hp).toBe(hp);
    expect(of("skill-fx").flatMap(e => e.forge?.stage === "forge-strike" ? [[e.tick, !!e.forge.great]] : []))
      .toEqual([[150, false], [3496, false], [3600, true]]);
    expect(of("skill-fx").at(-1)).toMatchObject({ tick: 3808, stage: "forge-end" });
  });

  it("strikes from where he stands, as it shields him wherever he goes", () => {
    const { world, of } = setup(), near = addBeast(world, "nham-vien", { x: 10, z: -2 }), left = addBeast(world, "nham-vien", { x: -4, z: 0 });
    near.hp = near.hpMax = left.hp = left.hpMax = 1_000_000;
    cast(world);
    advance(world, 100, [stepSkills]);
    Object.assign(world.heroes![0]!, at(9, 0));
    const x = left.x;
    advance(world, 51, [stepSkills]);
    expect(of("hit").map(e => e.beast.serial)).toEqual([near.serial]);
    expect(left.x).toBe(x);
    expect(of("skill-fx").find(e => e.forge?.stage === "forge-strike")?.forge).toMatchObject({ x: 9000, z: 0 });
  });

  it("blocks every melee hit from LAND up to but excluding BURST, ahead of Sword Ward", () => {
    const { world } = setup();
    world.tick = 37;
    cast(world);
    world.tick += 149;
    expect(blockHeroMelee(world, 0)).toBe(false);
    const ward = createWard(world, 0, at(0, 0), 3);
    for (world.tick++; world.tick < 37 + 3600; world.tick++) {
      expect(blockHeroMelee(world, 0)).toBe(true);
      expect(blockHeroMelee(world, 0)).toBe(true);
    }
    expect(ward.charges).toBe(3);
    expect(world.survival!.wardLastBlockTick).toBeUndefined();
    const late = createWard(world, 0, at(0, 0), 3);
    expect(blockHeroMelee(world, 0)).toBe(true);
    expect(late.charges).toBe(2);
    expect(blockHeroMelee(world, 0)).toBe(false);
  });

  it("uses strike time for local hits even when read a tick later, without sending ward-use", () => {
    const { world } = setup();
    cast(world);
    const local = createLocal(0, world.stage, world.gPm, "survival");
    local.x = local.z = 0;
    const strike = (tick: number) => {
      local.tick = world.tick = tick + 1;
      strikePlayer(local, world, [{ type: "telegraph", stage: "strike", id: tick, def: "nham-vien-throw-heart",
        shape: "circle", x: 0, z: -5, toX: 0, toZ: 0, reachM: 2, widthM: 4, strikeTick: tick, answers: [], source: null, tick }]);
    };
    strike(149);
    expect(local.hp).toBeLessThan(local.hpMax);
    const hp = local.hp, ward = createWard(world, 0, at(0, 0));
    strike(150); strike(1800); strike(3599);
    expect(local.hp).toBe(hp);
    // The bell takes on its armour what he would have lost.
    expect(local.outbox).toEqual([150, 1800, 3599].map(() => ({ type: "bell-hit", seat: 0, hp: 1000 - hp }))); expect(ward.charges).toBeGreaterThan(0);
    local.outbox.length = 0;
    world.tick = 3590; const late = createWard(world, 0, at(0, 0));
    strike(3600);
    expect(local.outbox).toEqual([{ type: "ward-use", seat: 0, wardId: late.id }]);
  });

  it("guards each seat on its own clock and never extends the interval with an echo", () => {
    const { world } = setup(2);
    cast(world);
    world.tick = 17;
    expect(resolveForge(world, castOf(world, 5, { echo: { i: 0, dx: 1000, dz: 0 }, slotDamagePm: 300 }), HEAVEN_BELL)).toBe(true);
    world.tick = 50;
    cast(world, 1);
    world.tick = 150;
    expect([0, 1].map(i => blockHeroMelee(world, i))).toEqual([true, false]);
    world.tick = 3600;
    expect([0, 1].map(i => blockHeroMelee(world, i))).toEqual([false, true]);
  });

  it("cancels protection and pending blows when the match ends", () => {
    const { world, of } = setup();
    cast(world);
    advance(world, 160, [stepSkills]);
    expect(bellGuards(world, 0)).toBe(true);
    step(world, [{ type: "down", seat: 0, origin: at(0, 0) }]);
    expect(world.phase).toBe("defeat");
    expect(of("skill-fx").at(-1)?.forge).toMatchObject({ stage: "forge-end", cancelled: true });
    expect(bellGuards(world, 0)).toBe(false);
    advance(world, 3700, [stepSkills]);
    expect(of("skill-fx").filter(e => e.stage === "forge-strike")).toHaveLength(1);
  });

  it("replays a real cast from the same seed and commands with identical world and local hashes", () => {
    let burst = false;
    const run = runSurvival({ seed: 1, preset: "balanced", bot: "standard", policy: "stand", arena: "open", skills,
      iceRain: "lotus", recordLog: true, maxTicks: 20_000 }, world => {
      burst = world.events.lastTick().some(e => e.type === "skill-fx" && e.skill === "chuong-ho-the" && e.forge?.stage === "forge-strike" && e.forge.great);
      return burst;
    });
    expect(burst).toBe(true);
    expect(rebuildSurvival(run)).toEqual(run.checkpoints.at(-1));
  });
});
