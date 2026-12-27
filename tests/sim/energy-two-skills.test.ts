// One Chân Nguyên bar, any slot, one or two energy skills (energy.ts, owner 22/12/2026).
import { describe, expect, it } from "vitest";
import type { SkillSet, SlotId, World } from "../../src/content/types";
import { clearUltimate, prepareUltimate } from "../../src/sim/cast";
import { energySlots, energyWordOpen, isEnergySlot } from "../../src/sim/energy";
import { resolveCast } from "../../src/sim/skills";
import { slotEntry, typeKey } from "../../src/sim/words";
import { applyCommand, step } from "../../src/sim/world";
import { addBeast, at, castOf, makeWorld } from "./combat-fixture";

const FULL = 100_000;
/** Sword Rain in ô 2, Myriad Swords in ô 4. */
const TWO: SkillSet = ["thien-ha-kiem-vu", "hoi-kiem-ho-than", "van-kiem", "frost-lance"];
const space = (world: World): void => applyCommand(world, { type: "ultimate", seat: 0, origin: at(0, 0), aim: at(0, -6) });
const state = (world: World, slot: SlotId) => slotEntry(world, 0, slot)!.state;
function type(world: World, slot: SlotId): void {
  const text = slotEntry(world, 0, slot)!.text;
  expect(text.length).toBeGreaterThan(0);
  for (const letter of text) {
    typeKey(world, { type: "key", seat: 0, letter: letter.charCodeAt(0) - 97, ms: world.tick * 16, origin: at(0, 0), aim: at(0, -6) });
    world.tick += 4;
  }
}
/** Energy slots are asked one at a time; the live-word cap may hold the second back a while. */
function fill(world: World): void {
  world.seats[0]!.chanNguyenPm = FULL;
  for (let n = 0; n < 3; n += 1) step(world);
}

describe("energy skills in any slot", () => {
  it("knows its slots, in new and older loadouts", () => {
    const { world } = makeWorld({ skills: TWO });
    expect(energySlots(world, 0)).toEqual([2, 4]);
    expect([1, 2, 3, 4, 5].map((slot) => isEnergySlot(world, 0, slot as SlotId))).toEqual([false, true, false, true, false]);
    expect(energySlots(makeWorld().world, 0)).toEqual([5]);
  });

  it("holds both words back until the bar is full, then opens them", () => {
    const { world } = makeWorld({ skills: TWO });
    for (let n = 0; n < 60; n += 1) step(world);
    expect([state(world, 2), state(world, 4)]).toEqual(["cooldown", "cooldown"]);
    expect(state(world, 5)).toBe("ready");
    fill(world);
    expect(energyWordOpen(world, 0)).toBe(true);
    for (const slot of [2, 4] as const) expect(["ready", "waiting"]).toContain(state(world, slot));
    expect([state(world, 2), state(world, 4)]).toContain("ready");
  });

  it("the first finished word is ready for Space; the other goes back and is not dealt again until the next full bar", () => {
    const { world, of } = makeWorld({ skills: TWO });
    fill(world);
    if (state(world, 2) !== "ready") throw new Error("ô 2 has no word");
    type(world, 2);
    expect(world.casts.prepared[0]).toMatchObject({ slot: 2 });
    expect(energyWordOpen(world, 0)).toBe(false);
    expect(slotEntry(world, 0, 4)).toMatchObject({ state: "cooldown", kitSlot: -1, until: -1, next: -1 });
    for (let n = 0; n < 30; n += 1) step(world);
    expect(state(world, 4)).toBe("cooldown");
    expect(world.seats[0]!.chanNguyenPm).toBe(FULL);

    addBeast(world, "phong-lang", { x: 0, z: -6 });
    space(world);
    expect(of("cast").filter((e) => e.state === "resolved" && e.slot === 2)).toMatchObject([{ skill: "thien-ha-kiem-vu" }]);
    expect(world.seats[0]!.chanNguyenPm).toBeLessThan(FULL);
    expect(world.casts.prepared[0]).toBeNull();
    for (let n = 0; n < 5; n += 1) step(world);
    expect([state(world, 2), state(world, 4)]).toEqual(["cooldown", "cooldown"]);
    fill(world);
    expect([state(world, 2), state(world, 4)]).toContain("ready");
  });

  it("a second finished energy word never replaces the first nor hangs its slot", () => {
    const { world } = makeWorld({ skills: TWO });
    fill(world);
    const first = castOf(world, 2);
    prepareUltimate(world, first);
    slotEntry(world, 0, 4)!.state = "held";
    prepareUltimate(world, castOf(world, 4));
    expect(world.casts.prepared[0]).toBe(first);
    expect(slotEntry(world, 0, 4)).toMatchObject({ state: "cooldown", until: -1 });
  });

  it("losing the ready skill (death) frees its own slot and keeps the bar", () => {
    const { world } = makeWorld({ skills: TWO });
    fill(world);
    type(world, 2);
    clearUltimate(world, 0);
    expect(world.casts.prepared[0]).toBeNull();
    expect(state(world, 2)).toBe("cooldown");
    expect(world.seats[0]!.chanNguyenPm).toBe(FULL);
    for (let n = 0; n < 3; n += 1) step(world);
    expect([state(world, 2), state(world, 4)]).toContain("ready");
  });

  it("spends the bar only for the energy skill, whatever its slot", () => {
    const { world } = makeWorld({ skills: TWO });
    addBeast(world, "phong-lang", { x: 0, z: -6 });
    expect(resolveCast(world, castOf(world, 2, { aim: at(0, -6) }))).toBe(false);
    world.seats[0]!.chanNguyenPm = FULL;
    expect(resolveCast(world, castOf(world, 5, { aim: at(0, -6) }))).toBe(true);
    expect(world.seats[0]!.chanNguyenPm).toBe(FULL);
    expect(resolveCast(world, castOf(world, 2, { aim: at(0, -6) }))).toBe(true);
    expect(world.seats[0]!.chanNguyenPm).toBe(0);
  });
});
