// Survival S2: real sim, replayed local movement, and unchanged legacy heart hashes.
import { describe, expect, it } from "vitest";
import { createMatchRunner } from "../../src/app/match";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import { matchMode } from "../../src/content/rules";
import type { LocalInput, ReplayEntry, ReplayHeader, SimCommand } from "../../src/content/types";
import { createLocal, stepLocal } from "../../src/local/index";
import { heroStart } from "../../src/local/player";
import { mToU, mmToU } from "../../src/sim/fixed";
import { HASH_SKIP, LOCAL_HASH_SKIP, hashedFloats, hashLocalHex, hashWorldHex } from "../../src/sim/hash";
import { createWorld, heroPos, runLog, stepMatch } from "../../src/sim/world";
import { testHeader } from "../local/fakes";

function setup(header: ReplayHeader = testHeader({ mode: "survival" })) {
  const world = createWorld(THANH_THACH_AI, header.seed, header);
  const local = createLocal(header.seats[0]!.seat, THANH_THACH_AI, world.gPm, matchMode(header));
  return { world, local };
}

/** The first 300 ticks are also the fixed pre-S2 heart baseline. */
function inputsAt(tick: number): LocalInput[] {
  switch (tick) {
    case 10: return [{ type: "arrows", mask: 8 }];
    case 200: return [{ type: "arrows", mask: 0 }];
    case 320: return [{ type: "move-to", point: { x: mToU(-4), z: mToU(4) } }];
    case 440: return [{ type: "arrows", mask: 5 }];
    case 520: return [{ type: "arrows", mask: 0 }];
    case 550: return [{ type: "move-to", point: { x: mToU(-3), z: mToU(2) } }];
    default: return [];
  }
}

const commandsAt = (tick: number): SimCommand[] => tick === 0 ? [{ type: "start" }] : [];

describe("survival hero positions (S2)", () => {
  it.each(["legacy", "heart"] as const)("keeps %s heart key shape and the pre-S2 world/local hashes", (mode) => {
    const header = mode === "legacy" ? testHeader() : testHeader({ mode: "heart" });
    const { world, local } = setup(header);
    expect("heroes" in world).toBe(false);
    expect(heroPos(world, 0)).toBeNull();
    for (let tick = 0; tick < 300; tick += 1) stepMatch(world, local, inputsAt(tick), commandsAt(tick));
    expect("heroes" in world).toBe(false);
    expect(heroPos(world, 0)).toBeNull();
    // Measured before any S2 source changes: seed 7, start at 0, right on [10, 200).
    expect(hashWorldHex(world)).toBe("168f1f6e");
    expect(hashLocalHex(local)).toBe("f6e272f8");
  });

  it("starts every hero at the local spawn, in header seat order, after boss in the hash", () => {
    const first = testHeader().seats[0]!;
    const header = testHeader({ mode: "survival", seats: [{ ...first, seat: 7 }, { ...first, seat: 2 }] });
    const { world, local } = setup(header);
    // Survival starts at the open field's centre (Claude 24/11), not on the Tâm nhãn by the south edge.
    const start = heroStart(THANH_THACH_AI, "survival");
    const f = THANH_THACH_AI.field;
    expect(start).toEqual({ x: mmToU(Math.trunc((f.minXMm + f.maxXMm) / 2)), z: mmToU(Math.trunc((f.minZMm + f.maxZMm) / 2)) });
    expect(world.seats.map((seat) => seat.seat)).toEqual([7, 2]);
    expect(world.heroes).toEqual([start, start]);
    expect(world.heroes![0]).not.toBe(world.heroes![1]);
    expect(world.heroes![0]).toEqual({ x: local.x, z: local.z });
    expect(heroPos(world, 7)).toBe(world.heroes![0]);
    expect(heroPos(world, 2)).toBe(world.heroes![1]);
    expect(heroPos(world, 0)).toBeNull();
    const keys = Object.keys(world);
    expect(keys.indexOf("cards")).toBe(keys.indexOf("boss") + 1);
    expect(keys.indexOf("heroes")).toBe(keys.indexOf("cards") + 1);
    expect(keys.indexOf("survival")).toBe(keys.indexOf("heroes") + 1);
    expect(keys.indexOf("stats")).toBe(keys.indexOf("survival") + 1);
  });

  it("shares the origin fallback with createLocal when a stage has no nodes", () => {
    const stage = { ...THANH_THACH_AI, field: { ...THANH_THACH_AI.field, nodes: [] } };
    expect(heroStart(stage)).toEqual({ x: 0, z: 0 });
    const local = createLocal(0, stage, 1000);
    expect({ x: local.x, z: local.z }).toEqual(heroStart(stage));
  });

  it("mirrors right-arrow movement at every tick without replacing the hero object", () => {
    const { world, local } = setup();
    const heroes = world.heroes!;
    const hero = heroes[0]!;
    const startX = hero.x;
    for (let tick = 0; tick < 60; tick += 1) {
      stepMatch(world, local, tick === 0 ? [{ type: "arrows", mask: 8 }] : [], []);
      expect(world.heroes).toBe(heroes);
      expect(world.heroes![0]).toBe(hero);
      expect(heroPos(world, 0)).toEqual({ x: local.x, z: local.z });
    }
    expect(hero.x).toBeGreaterThan(startX);
  });

  it("hashes both position coordinates for every seat", () => {
    const first = testHeader().seats[0]!;
    const header = testHeader({ mode: "survival", seats: [first, { ...first, seat: 1 }] });
    const { world } = setup(header);
    const original = hashWorldHex(world);
    for (const hero of world.heroes!) {
      for (const axis of ["x", "z"] as const) {
        hero[axis] += 1;
        expect(hashWorldHex(world)).not.toBe(original);
        hero[axis] -= 1;
        expect(hashWorldHex(world)).toBe(original);
      }
    }
  });

  it("rebuilds 600 real ticks identically through runLog and the app match runner", () => {
    const header = testHeader({ mode: "survival" });
    const { world, local } = setup(header);
    const log: ReplayEntry[] = [];
    const runner = createMatchRunner(header);
    for (let tick = 0; tick < 600; tick += 1) {
      const inputs = inputsAt(tick);
      const commands = commandsAt(tick);
      stepMatch(world, local, inputs, commands, log);
      for (const input of inputs) runner.input(input);
      for (const command of commands) expect(runner.send(command)).toBe(true);
      runner.tick();
    }
    const replayed = runLog(header, log, 600);
    for (const copy of [replayed, runner]) {
      expect(copy.world.tick).toBe(600);
      expect(hashWorldHex(copy.world)).toBe(hashWorldHex(world));
      expect(hashLocalHex(copy.local)).toBe(hashLocalHex(local));
      expect(copy.world.heroes).toEqual(world.heroes);
      expect(heroPos(copy.world, 0)).toEqual({ x: copy.local.x, z: copy.local.z });
    }
    expect(log.some((entry) => "local" in entry && entry.local.type === "move-to")).toBe(true);
    expect(runner.log).toEqual(log);
    expect(runner.tail).toEqual([{ tick: 600, world: hashWorldHex(world), local: hashLocalHex(local) }]);
  });

  it("updates the matching seat number rather than its array index", () => {
    const first = testHeader().seats[0]!;
    const header = testHeader({ mode: "survival", seats: [{ ...first, seat: 7 }, { ...first, seat: 2 }] });
    const { world } = setup(header);
    const local = createLocal(2, THANH_THACH_AI, world.gPm, matchMode(header));
    const start = { ...world.heroes![0]! };
    const hero = world.heroes![1]!;
    stepLocal(local, world, [{ type: "arrows", mask: 8 }]);
    expect(world.heroes![0]).toEqual(start);
    expect(heroPos(world, 2)).toBe(hero);
    expect(hero).toEqual({ x: local.x, z: local.z });
    expect(hero.x).toBeGreaterThan(start.x);
  });

  it("ignores a local seat absent from the header", () => {
    const { world } = setup();
    const before = hashWorldHex(world);
    const local = createLocal(99, THANH_THACH_AI, world.gPm, matchMode(world.header));
    stepLocal(local, world, [{ type: "arrows", mask: 8 }]);
    expect(hashWorldHex(world)).toBe(before);
    expect(heroPos(world, 99)).toBeNull();
  });

  it("keeps the fallen survival hero's final position without standing up", () => {
    const { world, local } = setup();
    const position = { x: local.x, z: local.z };
    local.down = true;
    local.downUntil = 0;
    stepLocal(local, world, []);
    expect(local.down).toBe(true);
    expect(heroPos(world, 0)).toEqual(position);
    expect(heroPos(world, 0)).toEqual({ x: local.x, z: local.z });
  });

  it("keeps heroes and the hashed real world/local state integer-only", () => {
    const { world, local } = setup();
    // Held diagonal arrows reach the field edge; then pathing and another diagonal run.
    for (let tick = 0; tick < 1200; tick += 1) {
      const inputs: LocalInput[] = tick === 0 ? [{ type: "arrows", mask: 9 }]
        : tick === 600 ? [{ type: "arrows", mask: 0 }, { type: "move-to", point: { x: mToU(-4), z: mToU(3) } }]
        : tick === 900 ? [{ type: "arrows", mask: 6 }] : [];
      stepMatch(world, local, inputs, commandsAt(tick));
      const hero = world.heroes![0]!;
      expect(Number.isSafeInteger(hero.x)).toBe(true);
      expect(Number.isSafeInteger(hero.z)).toBe(true);
      expect(hero).toEqual({ x: local.x, z: local.z });
    }
    expect(hashedFloats(world, HASH_SKIP)).toEqual([]);
    expect(hashedFloats(local, LOCAL_HASH_SKIP)).toEqual([]);
  });
});

describe("survival right-click path (Claude 24/11)", () => {
  it("ignores the old Trận Trụ cells in survival and keeps them in heart", async () => {
    const { createNavGrid } = await import("../../src/local/nav");
    const heart = createNavGrid(THANH_THACH_AI);
    const open = createNavGrid(THANH_THACH_AI, true);
    const blocked = (g: { blocked: Uint8Array }) => g.blocked.reduce((n, v) => n + v, 0);
    expect(THANH_THACH_AI.field.pillars.length).toBeGreaterThan(0);
    expect(blocked(open)).toBeLessThan(blocked(heart));
    expect(createNavGrid(THANH_THACH_AI)).toBe(heart);
  });
});
